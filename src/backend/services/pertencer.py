import logging
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException
from postgrest.exceptions import APIError

from schemas.pertencer import PertencerCriar
from services.autorizacao import ServicoAutorizacaoCasa, papel_na_casa
from services.ciclo_vida_tarefa import instante_utc

logger = logging.getLogger(__name__)


class ServicoPertencer:
    def __init__(self, supabase_client):
        self.supabase = supabase_client

    def criar_pertencer(self, dados: PertencerCriar):
        existente = (
            self.supabase.table("pertencer")
            .select("*")
            .eq("fk_usuario_id", str(dados.fk_usuario_id))
            .eq("fk_casa_id", str(dados.fk_casa_id))
            .execute()
        )

        if existente.data:
            if existente.data[0]["ativo"]:
                raise HTTPException(
                    status_code=400,
                    detail="Usuário já pertence a esta casa.",
                )
            resposta = (
                self.supabase.table("pertencer")
                .update({"ativo": True, "em_ferias": False})
                .eq("fk_usuario_id", str(dados.fk_usuario_id))
                .eq("fk_casa_id", str(dados.fk_casa_id))
                .eq("ativo", False)
                .execute()
            )
            if not resposta.data:
                raise HTTPException(status_code=409, detail="O vínculo mudou. Tente novamente.")
            return resposta.data[0]

        resposta = self.supabase.table("pertencer").insert(dados.model_dump(mode="json")).execute()

        if not resposta.data:
            raise HTTPException(
                status_code=500,
                detail="Erro ao criar vínculo no banco.",
            )

        return resposta.data[0]

    def buscar_pertencer(self, fk_usuario_id: UUID, fk_casa_id: UUID):
        resposta = (
            self.supabase.table("pertencer")
            .select("*")
            .eq("fk_usuario_id", str(fk_usuario_id))
            .eq("fk_casa_id", str(fk_casa_id))
            .eq("ativo", True)
            .execute()
        )

        if not resposta.data:
            raise HTTPException(status_code=404, detail="Vínculo não encontrado.")

        return resposta.data[0]

    def listar_pertencer(self, inicio: int = 0, limite: int = 100):
        resposta = (
            self.supabase.table("pertencer")
            .select("*")
            .eq("ativo", True)
            .range(inicio, inicio + limite - 1)
            .execute()
        )
        return resposta.data

    def listar_pertencer_acessiveis(self, id_usuario: UUID, inicio: int = 0, limite: int = 100):
        autorizacao = ServicoAutorizacaoCasa(self.supabase)
        ids_casas = autorizacao.ids_casas_acessiveis(id_usuario)
        registros = autorizacao.registros_por_ids(
            "pertencer",
            "fk_casa_id",
            ids_casas,
            "*",
            ("fk_casa_id", "fk_usuario_id"),
            ativo=True,
        )
        return sorted(
            registros,
            key=lambda vinculo: (str(vinculo["fk_casa_id"]), str(vinculo["fk_usuario_id"])),
        )[inicio : inicio + limite]

    def deletar_pertencer(
        self,
        fk_usuario_id: UUID,
        fk_casa_id: UUID,
        novo_administrador_id: UUID | None = None,
    ):
        casa = (
            self.supabase.table("casa")
            .select("fk_usuario_id, rotacao_versao")
            .eq("id", str(fk_casa_id))
            .execute()
        ).data
        if not casa:
            raise HTTPException(
                status_code=404,
                detail="Vínculo não encontrado ou já deletado.",
            )
        eh_admin = papel_na_casa(fk_usuario_id, casa[0]["fk_usuario_id"], False) == "administrador"
        if eh_admin:
            ativos = (
                self.supabase.table("pertencer")
                .select("fk_usuario_id")
                .eq("fk_casa_id", str(fk_casa_id))
                .eq("ativo", True)
                .execute()
            ).data or []
            outros_ativos = [
                str(registro["fk_usuario_id"])
                for registro in ativos
                if str(registro["fk_usuario_id"]) != str(fk_usuario_id)
            ]
            if not outros_ativos:
                raise HTTPException(
                    status_code=409,
                    detail="Você é o único morador ativo desta casa. Exclua a casa para sair.",
                )
            if novo_administrador_id is None:
                raise HTTPException(
                    status_code=409,
                    detail="Escolha outro morador para assumir como administrador antes de sair.",
                )
            if str(novo_administrador_id) not in outros_ativos:
                raise HTTPException(
                    status_code=422,
                    detail="O novo administrador precisa ser outro morador ativo da casa.",
                )

        vinculo = (
            self.supabase.table("pertencer")
            .select("fk_usuario_id")
            .eq("fk_usuario_id", str(fk_usuario_id))
            .eq("fk_casa_id", str(fk_casa_id))
            .eq("ativo", True)
            .execute()
        )
        if not vinculo.data and not eh_admin:
            raise HTTPException(
                status_code=404,
                detail="Vínculo não encontrado ou já deletado.",
            )
        ids_tarefas = [
            registro["fk_tarefa_id"]
            for registro in (
                self.supabase.table("atribuida")
                .select("fk_tarefa_id")
                .eq("fk_usuario_id", str(fk_usuario_id))
                .execute()
            ).data
        ]
        tarefas_abertas = []
        if ids_tarefas:
            tarefas_abertas = (
                self.supabase.table("tarefa")
                .select("id,rotatividade_id,roleta_expira_em")
                .in_("id", ids_tarefas)
                .eq("fk_casa_id", str(fk_casa_id))
                .in_("estado_atual", ["pendente", "atrasada"])
                .execute()
            ).data
        if any(
            tarefa.get("rotatividade_id") is None or tarefa.get("roleta_expira_em") is not None
            for tarefa in tarefas_abertas
        ):
            raise HTTPException(
                status_code=409,
                detail="O morador possui tarefas abertas nesta casa.",
            )

        if eh_admin:
            self.supabase.table("casa").update(
                {"fk_usuario_id": str(novo_administrador_id)}
            ).eq("id", str(fk_casa_id)).execute()

        # Tarefas abertas de rodízio saem junto; o job recria as futuras sem o morador.
        rotatividades = (
            self.supabase.table("rotatividade")
            .select("id,usar_roleta")
            .eq("fk_casa_id", str(fk_casa_id))
            .execute()
        ).data
        com_roleta = any(registro.get("usar_roleta") for registro in rotatividades)
        if com_roleta and vinculo.data:
            # A FK decide a corrida entre o giro e a saída antes de remover participações.
            self._desativar_vinculo(fk_usuario_id, fk_casa_id)
        try:
            self._limpar_rodizios_apos_saida(fk_usuario_id, rotatividades, tarefas_abertas)
        except (APIError, httpx.RequestError):
            if com_roleta and vinculo.data:
                (
                    self.supabase.table("pertencer")
                    .update({"ativo": True})
                    .eq("fk_usuario_id", str(fk_usuario_id))
                    .eq("fk_casa_id", str(fk_casa_id))
                    .eq("ativo", False)
                    .execute()
                )
            raise
        if not com_roleta and vinculo.data:
            self._desativar_vinculo(fk_usuario_id, fk_casa_id)
        self.supabase.table("casa").update({"rotacao_versao": casa[0]["rotacao_versao"] + 1}).eq(
            "id", str(fk_casa_id)
        ).execute()

        return True

    def _limpar_rodizios_apos_saida(
        self, fk_usuario_id: UUID, rotatividades: list[dict], tarefas_abertas: list[dict]
    ) -> None:
        ids_rotatividades = [registro["id"] for registro in rotatividades]
        if ids_rotatividades:
            (
                self.supabase.table("rotatividade_participante")
                .delete()
                .eq("fk_usuario_id", str(fk_usuario_id))
                .in_("fk_rotatividade_id", ids_rotatividades)
                .execute()
            )
        if tarefas_abertas:
            (
                self.supabase.table("tarefa")
                .delete()
                .in_("id", [tarefa["id"] for tarefa in tarefas_abertas])
                .execute()
            )

    def _desativar_vinculo(self, fk_usuario_id: UUID, fk_casa_id: UUID) -> None:
        try:
            resposta = (
                self.supabase.table("pertencer")
                .update({"ativo": False})
                .eq("fk_usuario_id", str(fk_usuario_id))
                .eq("fk_casa_id", str(fk_casa_id))
                .eq("ativo", True)
                .execute()
            )
        except APIError as erro:
            if erro.code == "23503":
                raise HTTPException(
                    status_code=409, detail="O morador possui tarefas abertas nesta casa."
                ) from erro
            raise
        if not resposta.data:
            raise HTTPException(status_code=404, detail="Vínculo não encontrado ou já deletado.")

    def atualizar_ferias(
        self,
        fk_usuario_id: UUID,
        fk_casa_id: UUID,
        em_ferias: bool,
        id_usuario_atual: UUID,
    ) -> dict:
        casa = (
            self.supabase.table("casa")
            .select("fk_usuario_id, rotacao_versao")
            .eq("id", str(fk_casa_id))
            .execute()
        ).data
        if not casa:
            raise HTTPException(status_code=404, detail="Casa não encontrada.")

        vinculo = (
            self.supabase.table("pertencer")
            .select("*")
            .eq("fk_usuario_id", str(fk_usuario_id))
            .eq("fk_casa_id", str(fk_casa_id))
            .eq("ativo", True)
            .execute()
        ).data
        if not vinculo:
            raise HTTPException(status_code=404, detail="Vínculo não encontrado.")

        eh_admin = (
            papel_na_casa(id_usuario_atual, casa[0]["fk_usuario_id"], False) == "administrador"
        )
        if str(id_usuario_atual) != str(fk_usuario_id) and not eh_admin:
            raise HTTPException(
                status_code=403,
                detail="Apenas o próprio morador ou o administrador pode alterar o modo férias.",
            )

        resposta = (
            self.supabase.table("pertencer")
            .update({"em_ferias": em_ferias})
            .eq("fk_usuario_id", str(fk_usuario_id))
            .eq("fk_casa_id", str(fk_casa_id))
            .eq("ativo", True)
            .execute()
        )
        atualizado = (resposta.data or vinculo)[0]
        atualizado = {**atualizado, "em_ferias": em_ferias}

        agora = datetime.now(timezone.utc)
        ids_tarefas = [
            registro["fk_tarefa_id"]
            for registro in (
                self.supabase.table("atribuida")
                .select("fk_tarefa_id")
                .eq("fk_usuario_id", str(fk_usuario_id))
                .execute()
            ).data
        ]
        tarefas_abertas = []
        if ids_tarefas:
            tarefas_abertas = (
                self.supabase.table("tarefa")
                .select("id,rotatividade_id,roleta_expira_em,data_inicio,estado_atual")
                .in_("id", ids_tarefas)
                .eq("fk_casa_id", str(fk_casa_id))
                .in_("estado_atual", ["pendente", "atrasada"])
                .execute()
            ).data

        futuras_rodizio = []
        if em_ferias:
            for tarefa in tarefas_abertas:
                if (
                    tarefa.get("rotatividade_id") is not None
                    and tarefa.get("roleta_expira_em") is None
                    and tarefa.get("estado_atual") == "pendente"
                    and tarefa.get("data_inicio")
                    and instante_utc(tarefa["data_inicio"]) > agora
                ):
                    futuras_rodizio.append(tarefa["id"])

            if futuras_rodizio:
                (
                    self.supabase.table("atribuida")
                    .delete()
                    .in_("fk_tarefa_id", futuras_rodizio)
                    .execute()
                )
                (
                    self.supabase.table("tarefa")
                    .delete()
                    .in_("id", futuras_rodizio)
                    .execute()
                )

        rotatividades_afetadas = (
            self.supabase.table("rotatividade")
            .select("*")
            .eq("fk_casa_id", str(fk_casa_id))
            .eq("ativa", True)
            .execute()
        ).data or []
        if rotatividades_afetadas and (not em_ferias or futuras_rodizio):
            from services.rotatividade_agendamento import ServicoAgendamentoRotatividade

            agendamento = ServicoAgendamentoRotatividade(self.supabase)
            for configuracao in rotatividades_afetadas:
                try:
                    agendamento._processar_configuracao(configuracao, agora)
                except Exception:
                    logger.warning(
                        "Falha ao reprocessar rotatividade %s após alteração de férias.",
                        configuracao.get("id"),
                        exc_info=True,
                    )

        if casa[0].get("rotacao_versao") is not None:
            self.supabase.table("casa").update(
                {"rotacao_versao": casa[0]["rotacao_versao"] + 1}
            ).eq("id", str(fk_casa_id)).execute()

        return {
            **atualizado,
            "tarefas_abertas_em_andamento": len(tarefas_abertas) - len(futuras_rodizio),
            "ocorrencias_redistribuidas": len(futuras_rodizio),
        }
