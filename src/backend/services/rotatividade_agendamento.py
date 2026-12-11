import logging
from datetime import date, datetime, time, timedelta, timezone
from threading import Lock
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from postgrest.exceptions import APIError

from core.fuso import FUSO_UTC, fuso_armazenado

from schemas.rotatividade import RotatividadeAtualizar, RotatividadeCriar
from services.autorizacao import ServicoAutorizacaoCasa
from services.ciclo_vida_tarefa import instante_utc, janela_dia_fixo
from services.roleta_rotatividade import JANELA_ROLETA, ServicoRoletaRotatividade, resumir_roleta
from services.rotatividade import TarefaDistribuicao, distribuir_tarefas
from services.score import ServicoScore
from services.tarefa import sortear_responsavel

_LOGGER = logging.getLogger(__name__)
_TAMANHO_PAGINA = 500
_LOCK_PROCESSAMENTO = Lock()
_HORIZONTE_DIAS = 60


class _ParticipantesEmFeriasError(Exception):
    pass


def datas_ocorrencias(configuracao: dict, de: date, ate: date) -> list[date]:
    ancora = date.fromisoformat(str(configuracao["semana_ancora"])[:10])
    inicio_semana = ancora - timedelta(days=ancora.weekday())
    dias_semana = set(configuracao["dias_semana"])
    intervalo = configuracao["intervalo_semanas"]
    datas = []

    dia = max(ancora, de)
    while dia <= ate:
        semanas_desde_ancora = (dia - inicio_semana).days // 7
        if dia.isoweekday() in dias_semana and semanas_desde_ancora % intervalo == 0:
            datas.append(dia)
        dia += timedelta(days=1)
    return datas


def data_local_ocorrencia(valor: str, fuso: ZoneInfo) -> date:
    return instante_utc(valor).astimezone(fuso).date()


class ServicoAgendamentoRotatividade:
    def __init__(self, supabase, tarefas_fundo=None):
        self.supabase = supabase
        self.roleta = ServicoRoletaRotatividade(supabase, tarefas_fundo)

    def criar_rotatividade(
        self,
        dados: RotatividadeCriar,
        id_usuario_atual: UUID,
    ) -> dict:
        autorizacao = ServicoAutorizacaoCasa(self.supabase)
        id_administrador = autorizacao.garantir_administrador_da_casa(
            dados.fk_casa_id,
            id_usuario_atual,
        )
        autorizacao.garantir_responsaveis_da_casa(
            dados.fk_casa_id,
            dados.participantes,
            excluir_ferias=False,
        )
        if dados.usar_roleta:
            ativos = self._moradores_ativos(dados.fk_casa_id)
            if len(ativos.intersection(map(str, dados.participantes))) < 2:
                raise HTTPException(
                    status_code=422, detail="A roleta exige pelo menos dois participantes ativos."
                )
        resposta_casa = (
            self.supabase.table("casa").select("timezone").eq("id", str(dados.fk_casa_id)).execute()
        )
        if not resposta_casa.data:
            raise HTTPException(status_code=404, detail="Casa não encontrada.")

        fuso = fuso_armazenado(resposta_casa.data[0].get("timezone")) or FUSO_UTC
        agora_local = datetime.now(fuso)
        payload = {
            "fk_casa_id": str(dados.fk_casa_id),
            "fk_usuario_id": str(id_administrador),
            "timezone": fuso.key,
            "nome": dados.nome,
            "descricao": dados.descricao,
            "dificuldade": dados.peso,
            "pontuacao": ServicoScore.pontos_por_peso(dados.peso),
            "prazo_dias": dados.prazo_dias,
            "atraso_maximo": dados.atraso_maximo,
            "modo_prazo": dados.modo_prazo,
            "dias_semana": dados.dias_semana,
            "intervalo_semanas": dados.intervalo_semanas,
            "semana_ancora": agora_local.date().isoformat(),
        }
        if dados.usar_roleta:
            payload.update(usar_roleta=True, criado_em=agora_local.isoformat())
        resposta = self.supabase.table("rotatividade").insert(payload).execute()
        if not resposta.data:
            raise HTTPException(
                status_code=500,
                detail="Erro ao criar a configuração do rodízio.",
            )
        configuracao = resposta.data[0]
        participantes = [
            {
                "fk_rotatividade_id": str(configuracao["id"]),
                "fk_usuario_id": str(usuario_id),
                "ordem": ordem,
            }
            for ordem, usuario_id in enumerate(dados.participantes, start=1)
        ]
        try:
            resposta_participantes = (
                self.supabase.table("rotatividade_participante").insert(participantes).execute()
            )
        except APIError:
            self._remover_configuracao_incompleta(str(configuracao["id"]))
            raise
        if len(resposta_participantes.data or []) != len(participantes):
            self._remover_configuracao_incompleta(str(configuracao["id"]))
            raise HTTPException(
                status_code=500,
                detail="Não foi possível salvar todos os participantes do rodízio.",
            )
        try:
            self._processar_configuracao(configuracao, datetime.now(timezone.utc))
        except (APIError, HTTPException):
            pass  # o job diário repara a ocorrência na próxima execução
        return configuracao

    def _remover_configuracao_incompleta(self, id_rotatividade: str) -> None:
        (
            self.supabase.table("rotatividade_participante")
            .delete()
            .eq("fk_rotatividade_id", id_rotatividade)
            .execute()
        )
        (self.supabase.table("rotatividade").delete().eq("id", id_rotatividade).execute())

    def _buscar_configuracao(self, id_rotatividade: UUID) -> dict:
        resposta = (
            self.supabase.table("rotatividade").select("*").eq("id", str(id_rotatividade)).execute()
        )
        if not resposta.data:
            raise HTTPException(status_code=404, detail="Rodízio não encontrado.")
        return resposta.data[0]

    def listar_rotatividades(self, id_casa: UUID, id_usuario_atual: UUID) -> list[dict]:
        ServicoAutorizacaoCasa(self.supabase).garantir_acesso(
            id_casa,
            id_usuario_atual,
        )
        return self._listar("rotatividade", "*", (("eq", "fk_casa_id", str(id_casa)),))

    def atualizar_rotatividade(
        self,
        id_rotatividade: UUID,
        dados: RotatividadeAtualizar,
        id_usuario_atual: UUID,
    ) -> dict:
        configuracao = self._buscar_configuracao(id_rotatividade)
        ServicoAutorizacaoCasa(self.supabase).garantir_administrador_da_casa(
            configuracao["fk_casa_id"],
            id_usuario_atual,
        )
        alteracoes = dados.model_dump(exclude_none=True)
        if not alteracoes:
            raise HTTPException(status_code=400, detail="Nenhum dado para atualização.")
        if alteracoes.get("ativa") and not configuracao["ativa"]:
            fuso = ZoneInfo(configuracao["timezone"])
            alteracoes["semana_ancora"] = datetime.now(fuso).date().isoformat()
        resposta = (
            self.supabase.table("rotatividade")
            .update(alteracoes)
            .eq("id", str(id_rotatividade))
            .execute()
        )
        if not resposta.data:
            raise HTTPException(status_code=404, detail="Rodízio não encontrado.")
        return resposta.data[0]

    def excluir_rotatividade(self, id_rotatividade: UUID, id_usuario_atual: UUID) -> bool:
        configuracao = self._buscar_configuracao(id_rotatividade)
        ServicoAutorizacaoCasa(self.supabase).garantir_administrador_da_casa(
            configuracao["fk_casa_id"],
            id_usuario_atual,
        )
        return self._apagar_rotatividade(id_rotatividade)

    def _apagar_rotatividade(self, id_rotatividade: UUID | str) -> bool:
        conflito = HTTPException(
            status_code=409,
            detail="Rodízio com tarefas já pontuadas não pode ser excluído. Pause-o.",
        )
        # Pausa antes de apagar: se algo falhar no meio, o job ignora o rodízio.
        self.supabase.table("rotatividade").update({"ativa": False}).eq(
            "id", str(id_rotatividade)
        ).execute()
        try:
            (
                self.supabase.table("tarefa")
                .delete()
                .eq("rotatividade_id", str(id_rotatividade))
                .execute()
            )
            (
                self.supabase.table("rotatividade_participante")
                .delete()
                .eq("fk_rotatividade_id", str(id_rotatividade))
                .execute()
            )
            resposta = (
                self.supabase.table("rotatividade")
                .delete()
                .eq("id", str(id_rotatividade))
                .execute()
            )
        except APIError as erro:
            if erro.code == "23503":
                raise conflito from erro
            raise
        if not resposta.data:
            raise HTTPException(status_code=404, detail="Rodízio não encontrado.")
        return True

    def _listar(self, tabela: str, selecao: str, filtros: tuple | None = None) -> list[dict]:
        registros = []
        inicio = 0
        while True:
            consulta = self.supabase.table(tabela).select(selecao)
            if filtros:
                for metodo, campo, valor in filtros:
                    consulta = getattr(consulta, metodo)(campo, valor)
            pagina = (
                consulta.order("id").range(inicio, inicio + _TAMANHO_PAGINA - 1).execute()
            ).data
            registros.extend(pagina)
            if len(pagina) < _TAMANHO_PAGINA:
                return registros
            inicio += _TAMANHO_PAGINA

    def _pontuacao_anterior(
        self,
        id_rotatividade: str,
        membros: tuple[UUID, ...],
    ) -> dict[UUID, int]:
        totais = dict.fromkeys(membros, 0)
        tarefas = self._listar(
            "tarefa",
            "id,pontuacao",
            (("eq", "rotatividade_id", id_rotatividade),),
        )
        ids_tarefas = [str(tarefa["id"]) for tarefa in tarefas]
        for inicio in range(0, len(ids_tarefas), _TAMANHO_PAGINA):
            lote = ids_tarefas[inicio : inicio + _TAMANHO_PAGINA]
            atribuicoes = (
                self.supabase.table("atribuida")
                .select("fk_usuario_id,fk_tarefa_id")
                .in_("fk_tarefa_id", lote)
                .execute()
            ).data
            pontuacoes = {
                str(tarefa["id"]): tarefa["pontuacao"]
                for tarefa in tarefas
                if str(tarefa["id"]) in lote
            }
            for atribuicao in atribuicoes:
                usuario_id = UUID(str(atribuicao["fk_usuario_id"]))
                if usuario_id in totais:
                    totais[usuario_id] += pontuacoes[str(atribuicao["fk_tarefa_id"])]
        return totais

    def _buscar_tarefa_ocorrencia(
        self,
        id_rotatividade: str,
        ocorrencia_em: str,
    ) -> dict | None:
        tarefas = (
            self.supabase.table("tarefa")
            .select("*")
            .eq("rotatividade_id", id_rotatividade)
            .eq("ocorrencia_em", ocorrencia_em)
            .execute()
        ).data
        return tarefas[0] if tarefas else None

    def _garantir_atribuicao(
        self,
        tarefa: dict,
        configuracao: dict,
        membros: tuple[UUID, ...],
    ) -> None:
        atribuicoes_existentes = (
            self.supabase.table("atribuida")
            .select("fk_usuario_id")
            .eq("fk_tarefa_id", str(tarefa["id"]))
            .execute()
        ).data
        if atribuicoes_existentes:
            return

        usuario_id = self._balancear_ocorrencia(tarefa, configuracao, membros)
        try:
            self.supabase.table("atribuida").insert(
                {
                    "fk_usuario_id": str(usuario_id),
                    "fk_tarefa_id": str(tarefa["id"]),
                }
            ).execute()
        except APIError as erro:
            if erro.code != "23505":
                raise
            atribuicoes_existentes = (
                self.supabase.table("atribuida")
                .select("fk_usuario_id")
                .eq("fk_tarefa_id", str(tarefa["id"]))
                .execute()
            ).data
            if not atribuicoes_existentes:
                raise

    def _balancear_ocorrencia(
        self, tarefa: dict, configuracao: dict, membros: tuple[UUID, ...]
    ) -> UUID:
        totais = self._pontuacao_anterior(str(configuracao["id"]), membros)
        distribuicao = distribuir_tarefas(
            [
                TarefaDistribuicao(
                    id=UUID(str(tarefa["id"])),
                    pontuacao_potencial=tarefa["pontuacao"],
                    usuarios_elegiveis=membros,
                )
            ],
            membros,
            totais,
        )
        return distribuicao.atribuicoes[0].usuario_id

    def _moradores_ativos_detalhes(self, id_casa: UUID | str) -> tuple[set[str], set[str]]:
        vinculos = (
            self.supabase.table("pertencer")
            .select("fk_usuario_id,em_ferias")
            .eq("fk_casa_id", str(id_casa))
            .eq("ativo", True)
            .execute()
        ).data
        ativos = {str(vinculo["fk_usuario_id"]) for vinculo in vinculos}
        disponiveis = {
            str(vinculo["fk_usuario_id"])
            for vinculo in vinculos
            if not bool(vinculo.get("em_ferias", False))
        }
        return ativos, disponiveis

    def _moradores_ativos(self, id_casa: UUID | str) -> set[str]:
        ativos, _ = self._moradores_ativos_detalhes(id_casa)
        return ativos

    def _membros_elegiveis(self, configuracao: dict, *, exigir: bool = True) -> tuple[UUID, ...]:
        participantes = (
            self.supabase.table("rotatividade_participante")
            .select("fk_usuario_id,ordem")
            .eq("fk_rotatividade_id", str(configuracao["id"]))
            .order("ordem")
            .execute()
        ).data
        ativos_da_casa, disponiveis_da_casa = self._moradores_ativos_detalhes(
            configuracao["fk_casa_id"]
        )
        membros_ativos = tuple(
            UUID(str(participante["fk_usuario_id"]))
            for participante in participantes
            if str(participante["fk_usuario_id"]) in ativos_da_casa
        )
        membros = tuple(
            UUID(str(participante["fk_usuario_id"]))
            for participante in participantes
            if str(participante["fk_usuario_id"]) in disponiveis_da_casa
        )
        if exigir and not membros:
            if membros_ativos:
                raise _ParticipantesEmFeriasError()
            raise HTTPException(
                status_code=409,
                detail="O rodízio não possui participantes vinculados à casa.",
            )
        return membros

    def _consultar_roleta(self, id_tarefa: UUID, id_usuario: UUID) -> tuple[dict, list[str]]:
        tarefa = self.roleta.buscar_tarefa(str(id_tarefa))
        ServicoAutorizacaoCasa(self.supabase).garantir_acesso(tarefa["fk_casa_id"], id_usuario)
        if tarefa.get("roleta_expira_em") is None:
            raise HTTPException(status_code=409, detail="A tarefa não usa a roleta do rodízio.")
        candidatos = self._membros_elegiveis(
            {"id": tarefa["rotatividade_id"], "fk_casa_id": tarefa["fk_casa_id"]}, exigir=False
        )
        return tarefa, [str(candidato) for candidato in candidatos]

    def consultar_roleta(self, id_tarefa: UUID, id_usuario: UUID) -> dict:
        tarefa, candidatos = self._consultar_roleta(id_tarefa, id_usuario)
        resumo = resumir_roleta(tarefa, datetime.now(timezone.utc))
        return {
            **resumo,
            "candidatos": candidatos,
            "pode_girar": str(id_usuario) in candidatos and resumo["estado"] == "aberta",
        }

    def girar_roleta(self, id_tarefa: UUID, id_usuario: UUID) -> dict:
        tarefa, candidatos = self._consultar_roleta(id_tarefa, id_usuario)
        if str(id_usuario) not in candidatos:
            raise HTTPException(status_code=403, detail="Apenas participantes ativos podem girar.")
        agora = datetime.now(timezone.utc)
        if not tarefa.get("roleta_responsavel_id"):
            if resumir_roleta(tarefa, agora)["estado"] != "aberta":
                raise HTTPException(status_code=409, detail="A roleta está fora da janela de giro.")
            tarefa = self.roleta.decidir(tarefa, sortear_responsavel(candidatos), "giro", agora)
        atribuida = self.roleta.atribuir(tarefa)
        return {**resumir_roleta(atribuida, agora), "candidatos": candidatos, "pode_girar": False}

    def _registrar_ocorrencia(
        self,
        configuracao: dict,
        dia: date,
        membros: tuple[UUID, ...],
    ) -> None:
        id_rotatividade = str(configuracao["id"])
        id_casa = str(configuracao["fk_casa_id"])
        fuso = ZoneInfo(configuracao["timezone"])
        ocorrencia_local = datetime.combine(dia, time.min, tzinfo=fuso)

        if configuracao["modo_prazo"] == "dia_fixo":
            data_inicio, data_fim = janela_dia_fixo(dia, fuso)
        else:
            data_inicio = ocorrencia_local.astimezone(timezone.utc)
            data_fim = datetime.combine(
                dia + timedelta(days=configuracao["prazo_dias"] - 1),
                time.max,
                tzinfo=fuso,
            ).astimezone(timezone.utc)

        ocorrencia_em = ocorrencia_local.astimezone(timezone.utc).isoformat()
        tarefa = self._buscar_tarefa_ocorrencia(id_rotatividade, ocorrencia_em)
        if tarefa is None:
            registro = {
                "nome": configuracao["nome"],
                "descricao": configuracao.get("descricao"),
                "estado_atual": "pendente",
                "dificuldade": configuracao["dificuldade"],
                "pontuacao": configuracao["pontuacao"],
                "prazo_dias": configuracao["prazo_dias"],
                "atraso_maximo": configuracao["atraso_maximo"],
                "modo_prazo": configuracao["modo_prazo"],
                "tipo": "rotativa",
                "referencia_inicio": "ocorrencia",
                "data_inicio": data_inicio.isoformat(),
                "data_fim": data_fim.isoformat(),
                "fk_casa_id": id_casa,
                "fk_usuario_id": str(configuracao["fk_usuario_id"]),
                "rotatividade_id": id_rotatividade,
                "ocorrencia_em": ocorrencia_em,
                "timezone": configuracao["timezone"],
            }
            if configuracao.get("usar_roleta"):
                abre_em = max(data_inicio, instante_utc(configuracao["criado_em"]))
                registro["roleta_expira_em"] = (abre_em + JANELA_ROLETA).isoformat()
            try:
                resposta = self.supabase.table("tarefa").insert(registro).execute()
            except APIError as erro:
                if erro.code != "23505":
                    raise
                tarefa = self._buscar_tarefa_ocorrencia(id_rotatividade, ocorrencia_em)
                if tarefa is None:
                    raise
            else:
                if not resposta.data:
                    tarefa = self._buscar_tarefa_ocorrencia(
                        id_rotatividade,
                        ocorrencia_em,
                    )
                    if tarefa is None:
                        raise HTTPException(
                            status_code=500,
                            detail="Erro ao criar a ocorrência do rodízio.",
                        )
                else:
                    tarefa = resposta.data[0]

            if tarefa is None:
                raise HTTPException(
                    status_code=500,
                    detail="Não foi possível localizar a ocorrência criada.",
                )
        if not configuracao.get("usar_roleta"):
            self._garantir_atribuicao(tarefa, configuracao, membros)

    def processar_ocorrencias(self, agora: datetime | None = None) -> dict[str, int]:
        if not _LOCK_PROCESSAMENTO.acquire(blocking=False):
            raise HTTPException(
                status_code=409,
                detail="O processamento de rodízios já está em andamento.",
            )
        try:
            return self._processar_ocorrencias(agora)
        finally:
            _LOCK_PROCESSAMENTO.release()

    def _processar_configuracao(self, configuracao: dict, instante: datetime) -> int:
        fuso = ZoneInfo(configuracao["timezone"])
        hoje = instante.astimezone(fuso).date()
        horizonte = hoje + timedelta(days=_HORIZONTE_DIAS)
        datas_previstas = datas_ocorrencias(configuracao, hoje, horizonte)
        if not datas_previstas:
            return 0

        inicio_utc = datetime.combine(hoje, time.min, fuso).astimezone(timezone.utc)
        fim_utc = datetime.combine(horizonte + timedelta(days=1), time.min, fuso).astimezone(
            timezone.utc
        )
        tarefas_existentes = self._listar(
            "tarefa",
            "id,ocorrencia_em,pontuacao",
            (
                ("eq", "rotatividade_id", str(configuracao["id"])),
                ("gte", "ocorrencia_em", inicio_utc.isoformat()),
                ("lt", "ocorrencia_em", fim_utc.isoformat()),
            ),
        )
        datas_existentes = {
            data_local_ocorrencia(str(tarefa["ocorrencia_em"]), fuso)
            for tarefa in tarefas_existentes
        }
        try:
            membros = self._membros_elegiveis(configuracao)
        except _ParticipantesEmFeriasError:
            return 0
        except HTTPException:
            if not configuracao.get("usar_roleta"):
                try:
                    self._apagar_rotatividade(configuracao["id"])
                except HTTPException:
                    # Tem tarefas já pontuadas: _apagar_rotatividade já a deixou pausada.
                    pass
            return 0

        processadas = 0
        for dia in datas_previstas:
            self._registrar_ocorrencia(configuracao, dia, membros)
            if dia not in datas_existentes:
                processadas += 1
        return processadas

    def _processar_roletas(self, configuracao: dict, instante: datetime) -> None:
        filtros = (
            ("eq", "rotatividade_id", str(configuracao["id"])),
            ("is_", "roleta_atribuida_em", "null"),
        )
        pendentes = {}
        for campo in ("roleta_expira_em", "roleta_decidida_em"):
            for tarefa in self._listar(
                "tarefa", "*", (*filtros, ("lte", campo, instante.isoformat()))
            ):
                pendentes[tarefa["id"]] = tarefa
        if not pendentes:
            return
        membros = self._membros_elegiveis(configuracao, exigir=False)
        avisar_sem_elegiveis = False
        for tarefa in sorted(
            pendentes.values(), key=lambda tarefa: instante_utc(tarefa["roleta_expira_em"])
        ):
            try:
                if not tarefa.get("roleta_responsavel_id"):
                    if not membros:
                        avisar_sem_elegiveis = True
                        continue
                    responsavel = self._balancear_ocorrencia(tarefa, configuracao, membros)
                    tarefa = self.roleta.decidir(
                        tarefa, str(responsavel), "balanceamento", instante
                    )
                self.roleta.atribuir(tarefa)
            except Exception:
                _LOGGER.exception("Falha ao atribuir a ocorrência %s da roleta.", tarefa["id"])
        if avisar_sem_elegiveis:
            _LOGGER.warning(
                "Rodízio %s tem roletas vencidas sem participantes.", configuracao["id"]
            )

    def _processar_ocorrencias(self, agora: datetime | None = None) -> dict[str, int]:
        instante = agora or datetime.now(timezone.utc)
        if instante.tzinfo is None or instante.utcoffset() is None:
            raise ValueError("O instante do processamento deve conter fuso horário.")
        instante = instante.astimezone(timezone.utc)
        configuracoes = self._listar(
            "rotatividade",
            "*",
            (("eq", "ativa", True),),
        )
        processadas = 0
        for configuracao in configuracoes:
            try:
                processadas += self._processar_configuracao(configuracao, instante)
            except Exception:
                _LOGGER.exception("Falha ao processar o rodízio %s", configuracao["id"])
        for configuracao in self._listar("rotatividade", "*", (("eq", "usar_roleta", True),)):
            try:
                self._processar_roletas(configuracao, instante)
            except Exception:
                _LOGGER.exception("Falha ao processar as roletas do rodízio %s", configuracao["id"])
        return {
            "rotatividades_analisadas": len(configuracoes),
            "ocorrencias_processadas": processadas,
        }
