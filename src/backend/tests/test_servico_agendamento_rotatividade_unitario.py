from copy import deepcopy
from datetime import date, datetime, time, timedelta, timezone
from operator import ge, lt
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException

from schemas.rotatividade import RotatividadeCriar
from services.rotatividade_agendamento import (
    ServicoAgendamentoRotatividade,
    data_local_ocorrencia,
    datas_ocorrencias,
)


def test_datas_ocorrencias_respeitam_dia_inicial_e_intervalo_de_semanas():
    configuracao = {
        "semana_ancora": "2026-09-30",
        "dias_semana": [1, 3, 5],
        "intervalo_semanas": 2,
    }

    assert datas_ocorrencias(configuracao, date(2026, 9, 28), date(2026, 10, 14)) == [
        date(2026, 9, 30),
        date(2026, 10, 2),
        date(2026, 10, 12),
        date(2026, 10, 14),
    ]


def test_datas_ocorrencias_preservam_a_cadencia_ao_recortar_uma_regra_antiga():
    configuracao = {
        "semana_ancora": "2025-10-01",
        "dias_semana": [1, 3, 5],
        "intervalo_semanas": 2,
    }

    assert datas_ocorrencias(configuracao, date(2026, 10, 7), date(2026, 10, 16)) == [
        date(2026, 10, 12),
        date(2026, 10, 14),
        date(2026, 10, 16),
    ]


def test_datas_ocorrencias_de_ancora_apos_o_horizonte_sao_vazias():
    configuracao = {
        "semana_ancora": "2026-12-15",
        "dias_semana": [1, 2, 3, 4, 5, 6, 7],
        "intervalo_semanas": 1,
    }

    assert datas_ocorrencias(configuracao, date(2026, 10, 14), date(2026, 12, 13)) == []


def test_data_de_ocorrencia_sem_fuso_e_interpretada_como_utc():
    assert data_local_ocorrencia(
        "2026-10-01T02:00:00",
        ZoneInfo("America/Sao_Paulo"),
    ) == date(2026, 9, 30)


@pytest.mark.parametrize(
    "fuso_casa,fuso_regra", [("America/Sao_Paulo", "America/Sao_Paulo"), (None, "UTC")]
)
def test_cria_configuracao_e_participantes_com_escritas_diretas(monkeypatch, fuso_casa, fuso_regra):
    id_casa = uuid4()
    id_admin = uuid4()
    participantes = [uuid4(), uuid4()]
    configuracao = {
        "id": str(uuid4()),
        "fk_casa_id": str(id_casa),
        "nome": "Limpar cozinha",
        "ativa": True,
    }
    consulta = MagicMock()
    consulta.select.return_value = consulta
    consulta.eq.return_value = consulta
    consulta.insert.return_value = consulta
    consulta.execute.side_effect = [
        SimpleNamespace(data=[{"timezone": fuso_casa}]),
        SimpleNamespace(data=[configuracao]),
        SimpleNamespace(data=[{}, {}]),
    ]
    banco = MagicMock()
    banco.table.return_value = consulta

    class AutorizacaoFalsa:
        def __init__(self, _supabase):
            pass

        def garantir_administrador_da_casa(self, *_args):
            return id_admin

        def garantir_responsaveis_da_casa(self, *_args, **_kwargs):
            return None

    monkeypatch.setattr(
        "services.rotatividade_agendamento.ServicoAutorizacaoCasa",
        AutorizacaoFalsa,
    )
    processar_configuracao = MagicMock(return_value=0)
    monkeypatch.setattr(
        ServicoAgendamentoRotatividade,
        "_processar_configuracao",
        processar_configuracao,
    )
    dados = RotatividadeCriar(
        fk_casa_id=id_casa,
        nome="Limpar cozinha",
        peso=2,
        prazo_dias=3,
        atraso_maximo=2,
        participantes=participantes,
        dias_semana=[1],
        intervalo_semanas=1,
    )

    resultado = ServicoAgendamentoRotatividade(banco).criar_rotatividade(
        dados,
        id_admin,
    )

    assert resultado == configuracao
    processar_configuracao.assert_called_once()
    assert processar_configuracao.call_args.args[0] == configuracao
    configuracao_gravada = consulta.insert.call_args_list[0].args[0]
    participantes_gravados = consulta.insert.call_args_list[1].args[0]
    assert configuracao_gravada["fk_usuario_id"] == str(id_admin)
    assert configuracao_gravada["timezone"] == fuso_regra
    assert participantes_gravados == [
        {
            "fk_rotatividade_id": configuracao["id"],
            "fk_usuario_id": str(usuario_id),
            "ordem": ordem,
        }
        for ordem, usuario_id in enumerate(participantes, start=1)
    ]
    banco.rpc.assert_not_called()


class ConsultaFalsa:
    def __init__(self, banco, tabela):
        self.banco = banco
        self.tabela = tabela
        self.filtros = {}
        self.limites = []
        self.dados_insercao = None

    def select(self, _campos):
        return self

    def eq(self, campo, valor):
        self.filtros[campo] = valor
        return self

    def in_(self, campo, valores):
        self.filtros[campo] = set(valores)
        return self

    def gte(self, campo, valor):
        self.limites.append((ge, campo, valor))
        return self

    def lt(self, campo, valor):
        self.limites.append((lt, campo, valor))
        return self

    def order(self, _campo):
        return self

    def range(self, _inicio, _fim):
        return self

    def insert(self, dados):
        self.dados_insercao = dados
        return self

    def execute(self):
        registros = self.banco.registros[self.tabela]
        if self.dados_insercao is not None:
            dados = self.dados_insercao
            if isinstance(dados, dict):
                dados = [dados]
            inseridos = []
            for entrada in dados:
                registro = dict(entrada)
                registro.setdefault("id", str(uuid4()))
                registros.append(registro)
                inseridos.append(registro)
            return SimpleNamespace(data=inseridos)
        encontrados = [
            registro
            for registro in registros
            if all(
                registro.get(campo) in valor
                if isinstance(valor, set)
                else str(registro.get(campo)) == str(valor)
                for campo, valor in self.filtros.items()
            )
            and all(
                comparar(datetime.fromisoformat(registro[campo]), datetime.fromisoformat(valor))
                for comparar, campo, valor in self.limites
            )
        ]
        return SimpleNamespace(data=encontrados)


class BancoFalso:
    def __init__(self):
        self.registros = {"tarefa": [], "atribuida": []}

    def table(self, tabela):
        return ConsultaFalsa(self, tabela)

    def rpc(self, *_args, **_kwargs):
        raise AssertionError("O serviço não deve chamar funções do banco.")


def test_janela_da_roleta_tem_24_horas_reais_ao_atravessar_mudanca_de_fuso():
    banco = BancoFalso()
    configuracao = {
        "id": str(uuid4()),
        "fk_casa_id": str(uuid4()),
        "fk_usuario_id": str(uuid4()),
        "timezone": "America/New_York",
        "nome": "Limpar cozinha",
        "dificuldade": 2,
        "pontuacao": 25,
        "prazo_dias": 1,
        "atraso_maximo": 1,
        "modo_prazo": "dia_fixo",
        "usar_roleta": True,
        "criado_em": "2026-03-01T16:00:00+00:00",
    }
    ServicoAgendamentoRotatividade(banco)._registrar_ocorrencia(configuracao, date(2026, 3, 8), ())

    tarefa = banco.registros["tarefa"][0]
    assert tarefa["ocorrencia_em"] == "2026-03-08T05:00:00+00:00"
    assert tarefa["roleta_expira_em"] == "2026-03-09T05:00:00+00:00"
    assert banco.registros["atribuida"] == []


@pytest.mark.parametrize("vinculo", ["ausente", "inativo"])
def test_administrador_sem_vinculo_ativo_nao_e_elegivel_para_rodizio(vinculo):
    banco = BancoFalso()
    id_administrador, id_casa, id_rotatividade = str(uuid4()), str(uuid4()), str(uuid4())
    configuracao = {"id": id_rotatividade, "fk_casa_id": id_casa, "fk_usuario_id": id_administrador}
    banco.registros.update(
        {
            "casa": [{"id": id_casa, "fk_usuario_id": id_administrador}],
            "rotatividade_participante": [
                {
                    "fk_rotatividade_id": id_rotatividade,
                    "fk_usuario_id": id_administrador,
                    "ordem": 1,
                }
            ],
            "pertencer": []
            if vinculo == "ausente"
            else [
                {
                    "fk_casa_id": id_casa,
                    "fk_usuario_id": id_administrador,
                    "ativo": False,
                }
            ],
        }
    )

    with pytest.raises(HTTPException) as erro:
        ServicoAgendamentoRotatividade(banco)._membros_elegiveis(configuracao)

    assert erro.value.status_code == 409
    assert erro.value.detail == "O rodízio não possui participantes vinculados à casa."


@pytest.mark.parametrize("modo_prazo", ["intervalo", "dia_fixo"])
def test_ocorrencia_atribui_sem_duplicar_e_repara_responsavel_ausente(modo_prazo):
    banco = BancoFalso()
    servico = ServicoAgendamentoRotatividade(banco)
    membros = (uuid4(), uuid4())
    configuracao = {
        "id": str(uuid4()),
        "fk_casa_id": str(uuid4()),
        "fk_usuario_id": str(uuid4()),
        "timezone": "UTC",
        "nome": "Limpar cozinha",
        "descricao": None,
        "dificuldade": 2,
        "pontuacao": 25,
        "prazo_dias": 3,
        "atraso_maximo": 2,
        "modo_prazo": modo_prazo,
    }

    servico._registrar_ocorrencia(configuracao, date(2026, 10, 1), membros)

    tarefa = banco.registros["tarefa"][0]
    atribuicao = banco.registros["atribuida"][0]
    assert tarefa["tipo"] == "rotativa"
    assert tarefa["rotatividade_id"] == configuracao["id"]
    assert tarefa["data_inicio"] == "2026-10-01T00:00:00+00:00"
    assert atribuicao["fk_tarefa_id"] == tarefa["id"]
    assert UUID(atribuicao["fk_usuario_id"]) == membros[0]

    servico._registrar_ocorrencia(configuracao, date(2026, 10, 1), membros)

    assert len(banco.registros["tarefa"]) == 1
    assert len(banco.registros["atribuida"]) == 1

    banco.registros["atribuida"].clear()
    servico._registrar_ocorrencia(configuracao, date(2026, 10, 1), membros)

    assert len(banco.registros["tarefa"]) == 1
    assert len(banco.registros["atribuida"]) == 1
    assert banco.registros["atribuida"][0]["fk_tarefa_id"] == tarefa["id"]
    assert UUID(banco.registros["atribuida"][0]["fk_usuario_id"]) == membros[0]


@pytest.mark.parametrize(
    "processamento_global", [False, True], ids=["configuracao-isolada", "job-global"]
)
def test_processamento_respeita_escopo_e_nao_duplica_ocorrencias(processamento_global):
    banco = BancoFalso()
    configuracoes = [
        {
            "id": str(uuid4()),
            "fk_casa_id": str(uuid4()),
            "fk_usuario_id": str(uuid4()),
            "timezone": "UTC",
            "nome": "Limpar cozinha",
            "dificuldade": 2,
            "pontuacao": 25,
            "prazo_dias": 3,
            "atraso_maximo": 2,
            "modo_prazo": "intervalo",
            "semana_ancora": "2026-10-01",
            "dias_semana": [4],
            "intervalo_semanas": 1,
            "ativa": ativa,
        }
        for ativa in [True, True, False]
    ]
    banco.registros.update(
        {
            "rotatividade": configuracoes,
            "rotatividade_participante": [
                {
                    "fk_rotatividade_id": configuracao["id"],
                    "fk_usuario_id": configuracao["fk_usuario_id"],
                    "ordem": 1,
                }
                for configuracao in configuracoes
            ],
            "pertencer": [
                {
                    "fk_casa_id": configuracao["fk_casa_id"],
                    "fk_usuario_id": configuracao["fk_usuario_id"],
                    "ativo": True,
                }
                for configuracao in configuracoes
            ],
        }
    )
    servico = ServicoAgendamentoRotatividade(banco)
    instante = datetime(2026, 10, 1, 12, tzinfo=timezone.utc)

    if processamento_global:
        assert servico.processar_ocorrencias(instante) == {
            "rotatividades_analisadas": 2,
            "ocorrencias_processadas": 18,
        }
    else:
        assert servico._processar_configuracao(configuracoes[0], instante) == 9

    esperadas = configuracoes[:2] if processamento_global else configuracoes[:1]
    assert {tarefa["rotatividade_id"] for tarefa in banco.registros["tarefa"]} == {
        configuracao["id"] for configuracao in esperadas
    }
    assert len(banco.registros["atribuida"]) == 9 * len(esperadas)
    registros_antes = deepcopy(banco.registros)

    if processamento_global:
        assert servico.processar_ocorrencias(instante) == {
            "rotatividades_analisadas": 2,
            "ocorrencias_processadas": 0,
        }
    else:
        assert servico._processar_configuracao(configuracoes[0], instante) == 0

    assert banco.registros == registros_antes


def test_falha_em_um_rodizio_nao_impede_o_processamento_dos_demais(monkeypatch):
    servico = ServicoAgendamentoRotatividade(MagicMock())
    configuracoes = [{"id": "com-erro"}, {"id": "ok"}]
    monkeypatch.setattr(servico, "_listar", lambda *_args: configuracoes)

    def processar(configuracao, _instante):
        if configuracao["id"] == "com-erro":
            raise HTTPException(status_code=409, detail="sem participantes")
        return 5

    monkeypatch.setattr(servico, "_processar_configuracao", processar)

    assert servico.processar_ocorrencias(datetime(2026, 10, 1, tzinfo=timezone.utc)) == {
        "rotatividades_analisadas": 2,
        "ocorrencias_processadas": 5,
    }


@pytest.mark.parametrize("com_tarefas_pontuadas", [False, True])
def test_rodizio_sem_participantes_elegiveis_e_apagado_sem_abortar_o_job(
    monkeypatch, com_tarefas_pontuadas
):
    servico = ServicoAgendamentoRotatividade(MagicMock())
    configuracao = {
        "id": str(uuid4()),
        "timezone": "UTC",
        "semana_ancora": "2026-10-01",
        "dias_semana": [4],
        "intervalo_semanas": 1,
    }
    apagados = []

    def apagar(id_rotatividade):
        apagados.append(id_rotatividade)
        if com_tarefas_pontuadas:
            raise HTTPException(status_code=409, detail="Pause-o.")
        return True

    monkeypatch.setattr(servico, "_listar", lambda *_args: [])
    monkeypatch.setattr(
        servico,
        "_membros_elegiveis",
        MagicMock(side_effect=HTTPException(status_code=409, detail="sem participantes")),
    )
    monkeypatch.setattr(servico, "_apagar_rotatividade", apagar)

    resultado = servico._processar_configuracao(
        configuracao, datetime(2026, 10, 1, tzinfo=timezone.utc)
    )

    assert resultado == 0
    assert apagados == [configuracao["id"]]


def test_processamento_gera_ocorrencias_ate_o_horizonte():
    banco = BancoFalso()
    id_usuario = str(uuid4())
    configuracao = {
        "id": str(uuid4()),
        "fk_casa_id": str(uuid4()),
        "fk_usuario_id": id_usuario,
        "timezone": "UTC",
        "nome": "Limpar cozinha",
        "dificuldade": 2,
        "pontuacao": 25,
        "prazo_dias": 3,
        "atraso_maximo": 2,
        "modo_prazo": "intervalo",
        "semana_ancora": "2026-10-14",
        "dias_semana": [3],
        "intervalo_semanas": 1,
        "ativa": True,
    }
    banco.registros.update(
        {
            "rotatividade_participante": [
                {"fk_rotatividade_id": configuracao["id"], "fk_usuario_id": id_usuario, "ordem": 1}
            ],
            "pertencer": [
                {
                    "fk_casa_id": configuracao["fk_casa_id"],
                    "fk_usuario_id": id_usuario,
                    "ativo": True,
                }
            ],
        }
    )
    servico = ServicoAgendamentoRotatividade(banco)
    instante = datetime(2026, 10, 14, 12, tzinfo=timezone.utc)

    assert servico._processar_configuracao(configuracao, instante) == 9

    ocorrencias = sorted(t["ocorrencia_em"] for t in banco.registros["tarefa"])
    assert ocorrencias[0] == "2026-10-14T00:00:00+00:00"
    assert ocorrencias[-1] == "2026-12-09T00:00:00+00:00"
    assert servico._processar_configuracao(configuracao, instante) == 0


def test_rodizio_antigo_processa_61_dias_locais_e_repara_lacunas_da_janela(monkeypatch):
    banco = BancoFalso()
    servico = ServicoAgendamentoRotatividade(banco)
    registrar = MagicMock(wraps=servico._registrar_ocorrencia)
    listar = MagicMock(wraps=servico._listar)
    monkeypatch.setattr(servico, "_registrar_ocorrencia", registrar)
    monkeypatch.setattr(servico, "_listar", listar)
    fuso = ZoneInfo("America/New_York")
    instante = datetime(2026, 11, 1, 2, tzinfo=timezone.utc)
    hoje = date(2026, 10, 31)
    ancora = date(2025, 10, 31)
    horizonte = hoje + timedelta(days=60)
    lacuna_passada = hoje - timedelta(days=1)
    lacuna_atual = hoje + timedelta(days=2)
    id_usuario = str(uuid4())
    configuracao = {
        "id": str(uuid4()),
        "fk_casa_id": str(uuid4()),
        "fk_usuario_id": id_usuario,
        "timezone": fuso.key,
        "nome": "Limpar cozinha",
        "dificuldade": 1,
        "pontuacao": 10,
        "prazo_dias": 1,
        "atraso_maximo": 1,
        "modo_prazo": "intervalo",
        "semana_ancora": ancora.isoformat(),
        "dias_semana": [1, 2, 3, 4, 5, 6, 7],
        "intervalo_semanas": 1,
    }
    banco.registros["rotatividade_participante"] = [
        {"fk_rotatividade_id": configuracao["id"], "fk_usuario_id": id_usuario, "ordem": 1}
    ]
    banco.registros["pertencer"] = [
        {"fk_casa_id": configuracao["fk_casa_id"], "fk_usuario_id": id_usuario, "ativo": True}
    ]
    tarefas_por_data = {}
    for deslocamento in range((horizonte - ancora).days + 1):
        dia = ancora + timedelta(days=deslocamento)
        if dia in (lacuna_passada, lacuna_atual, horizonte):
            continue
        ocorrencia = datetime.combine(dia, time.min, fuso).astimezone(timezone.utc)
        tarefa = {
            "id": str(uuid4()),
            "rotatividade_id": configuracao["id"],
            "ocorrencia_em": ocorrencia.isoformat(),
            "pontuacao": 10,
        }
        tarefas_por_data[dia] = tarefa
        banco.registros["tarefa"].append(tarefa)
        if dia not in (ancora, hoje):
            banco.registros["atribuida"].append(
                {"fk_tarefa_id": tarefa["id"], "fk_usuario_id": id_usuario}
            )

    assert servico._processar_configuracao(configuracao, instante) == 2
    assert [chamada.args[1] for chamada in registrar.call_args_list] == [
        hoje + timedelta(days=deslocamento) for deslocamento in range(61)
    ]
    assert listar.call_args_list[0].args[2] == (
        ("eq", "rotatividade_id", configuracao["id"]),
        ("gte", "ocorrencia_em", "2026-10-31T04:00:00+00:00"),
        ("lt", "ocorrencia_em", "2026-12-31T05:00:00+00:00"),
    )
    datas = {
        data_local_ocorrencia(tarefa["ocorrencia_em"], fuso) for tarefa in banco.registros["tarefa"]
    }
    assert {lacuna_atual, horizonte} <= datas
    assert lacuna_passada not in datas
    ids_atribuidos = {atribuicao["fk_tarefa_id"] for atribuicao in banco.registros["atribuida"]}
    assert tarefas_por_data[hoje]["id"] in ids_atribuidos
    assert tarefas_por_data[ancora]["id"] not in ids_atribuidos

    registros_antes = deepcopy(banco.registros)
    assert servico._processar_configuracao(configuracao, instante) == 0
    assert banco.registros == registros_antes


def test_rodizio_pula_morador_em_ferias_e_nao_apaga_quando_todos_estao_em_ferias():
    banco = BancoFalso()
    morador_a = str(uuid4())
    morador_b = str(uuid4())
    configuracao = {
        "id": str(uuid4()),
        "fk_casa_id": str(uuid4()),
        "fk_usuario_id": morador_a,
        "timezone": "UTC",
        "nome": "Lavar louça",
        "dificuldade": 1,
        "pontuacao": 10,
        "prazo_dias": 1,
        "atraso_maximo": 1,
        "modo_prazo": "intervalo",
        "semana_ancora": "2026-10-14",
        "dias_semana": [3],
        "intervalo_semanas": 1,
        "ativa": True,
        "usar_roleta": False,
    }
    banco.registros["rotatividade"] = [configuracao]
    banco.registros["rotatividade_participante"] = [
        {"fk_rotatividade_id": configuracao["id"], "fk_usuario_id": morador_a, "ordem": 1},
        {"fk_rotatividade_id": configuracao["id"], "fk_usuario_id": morador_b, "ordem": 2},
    ]
    banco.registros["pertencer"] = [
        {
            "fk_casa_id": configuracao["fk_casa_id"],
            "fk_usuario_id": morador_a,
            "ativo": True,
            "em_ferias": True,
        },
        {
            "fk_casa_id": configuracao["fk_casa_id"],
            "fk_usuario_id": morador_b,
            "ativo": True,
            "em_ferias": False,
        },
    ]
    servico = ServicoAgendamentoRotatividade(banco)
    instante = datetime(2026, 10, 14, 12, tzinfo=timezone.utc)

    assert servico._membros_elegiveis(configuracao) == (UUID(morador_b),)

    # Quando todos os participantes ativos estão em férias, não deve apagar a rotatividade.
    banco.registros["pertencer"][1]["em_ferias"] = True
    assert servico._processar_configuracao(configuracao, instante) == 0
    assert len(banco.registros["rotatividade"]) == 1
    assert configuracao["ativa"] is True
