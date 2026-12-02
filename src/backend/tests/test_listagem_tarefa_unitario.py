from datetime import datetime, timezone
from unittest.mock import Mock
from uuid import UUID

import pytest

from services.autorizacao import ServicoAutorizacaoCasa
from services.tarefa import ServicoTarefa
from test_contrato_casa_router_unitario import ConsultaEmMemoria, SupabaseEmMemoria


@pytest.fixture
def cenario(monkeypatch):
    agora = datetime(2030, 1, 10, 12, tzinfo=timezone.utc)

    class Relogio(datetime):
        @classmethod
        def now(cls, tz=None):
            return agora

    monkeypatch.setattr("services.tarefa.datetime", Relogio)
    usuario = str(UUID(int=100))
    casas = [str(UUID(int=i)) for i in range(1, 4)]
    tarefas = [
        {
            "id": str(UUID(int=1000 + i)),
            "nome": f"Tarefa {i}",
            "fk_casa_id": casas[i % 3],
            "fk_usuario_id": usuario,
            "estado_atual": "pendente",
            "dificuldade": 2,
            "pontuacao": 25,
            "atraso_maximo": 2,
            "data_fim": "2030-01-12T01:00:00+00:00",
            "reaberturas": i % 2,
        }
        for i in range(30)
    ]
    banco = SupabaseEmMemoria(
        {
            "casa": [
                {
                    "id": casa,
                    "fk_usuario_id": usuario,
                    "politica_reclamacao": "votacao",
                    "timezone": "America/Sao_Paulo",
                }
                for casa in casas
            ],
            "pertencer": [],
            "tarefa": list(reversed(tarefas)),
            "atribuida": [
                {"fk_tarefa_id": tarefa["id"], "fk_usuario_id": str(UUID(int=2000 + i))}
                for i, tarefa in enumerate(tarefas)
            ],
            "reclamacao_tarefa": [
                {
                    "fk_tarefa_id": tarefa["id"],
                    "fk_usuario_id": (
                        usuario if ciclo == tarefa["reaberturas"] else str(UUID(int=200))
                    ),
                    "ciclo": ciclo,
                }
                for tarefa in tarefas
                for ciclo in (0, 1)
            ],
        }
    )
    consultas = []
    executar = ConsultaEmMemoria.execute

    def registrar(consulta):
        resposta = executar(consulta)
        consultas.append((consulta, resposta.data))
        return resposta

    monkeypatch.setattr(ConsultaEmMemoria, "execute", registrar)
    servico = ServicoTarefa(banco, id_usuario_atual=UUID(usuario))
    return servico, banco, UUID(usuario), tarefas, consultas


def test_pagina_busca_apenas_intervalo_solicitado_no_supabase(cenario):
    servico, _, usuario, tarefas, consultas = cenario

    resposta = servico.listar_tarefas_acessiveis(usuario, inicio=3, limite=4)

    assert [t["id"] for t in resposta] == [t["id"] for t in tarefas[3:7]]
    leituras = [(q, dados) for q, dados in consultas if q.tabela == "tarefa"]
    assert len(leituras) == 1
    consulta, dados = leituras[0]
    assert consulta.intervalo == (3, 6)
    assert len(dados) == 4


@pytest.mark.parametrize("inicio,limite", [(0, 5), (3, 7), (28, 5), (30, 3)])
@pytest.mark.parametrize("tamanho_lote", [2, 100])
def test_paginacao_preserva_ordem_global_entre_lotes_e_paginas(
    cenario, monkeypatch, inicio, limite, tamanho_lote
):
    servico, _, usuario, tarefas, consultas = cenario
    monkeypatch.setattr(ServicoAutorizacaoCasa, "TAMANHO_LOTE", tamanho_lote)
    monkeypatch.setattr(ServicoAutorizacaoCasa, "TAMANHO_PAGINA", 2)

    resposta = servico.listar_tarefas_acessiveis(usuario, inicio, limite)

    assert [t["id"] for t in resposta] == [t["id"] for t in tarefas[inicio : inicio + limite]]
    assert all(len(dados) <= 2 for q, dados in consultas if q.tabela == "tarefa")
    if not resposta:
        assert not any(q.tabela in ("atribuida", "reclamacao_tarefa") for q, _ in consultas)


def test_listagem_busca_relacoes_apenas_da_pagina_em_lote_por_casa(cenario):
    servico, _, usuario, tarefas, consultas = cenario

    resposta = servico.listar_tarefas_acessiveis(usuario, inicio=3, limite=6)

    assert [t["usuarios_atribuidos"] for t in resposta] == [
        [str(UUID(int=2000 + i))] for i in range(3, 9)
    ]
    assert all(t["reclamacoes_count"] == 1 and t["usuario_reclamou"] for t in resposta)
    for tabela in ("atribuida", "reclamacao_tarefa"):
        leituras = [(q, dados) for q, dados in consultas if q.tabela == tabela]
        assert len(leituras) == 3
        assert {r["fk_tarefa_id"] for _, dados in leituras for r in dados} == {
            t["id"] for t in tarefas[3:9]
        }


@pytest.mark.parametrize("tamanho_lote", [1, 100])
def test_pagina_filtra_proprietario_e_morador_ativo_antes_do_recorte(
    cenario, monkeypatch, tamanho_lote
):
    servico, banco, usuario, tarefas, _ = cenario
    monkeypatch.setattr(ServicoAutorizacaoCasa, "TAMANHO_LOTE", tamanho_lote)
    for indice, ativo in ((0, False), (1, True)):
        casa = banco.registros["casa"][indice]
        casa["fk_usuario_id"] = str(UUID(int=300))
        banco.registros["pertencer"].append(
            {"fk_casa_id": casa["id"], "fk_usuario_id": str(usuario), "ativo": ativo}
        )

    resposta = servico.listar_tarefas_acessiveis(usuario, inicio=1, limite=3)

    assert [t["id"] for t in resposta] == [tarefas[i]["id"] for i in (2, 4, 5)]


@pytest.mark.parametrize("fuso", [None, "America/Invalido"])
def test_listagem_reutiliza_fuso_da_casa_e_respeita_fuso_proprio(cenario, fuso):
    servico, banco, usuario, _, consultas = cenario
    tarefas = sorted(banco.registros["tarefa"], key=lambda t: t["id"])
    banco.registros["tarefa"] = [tarefas[0], tarefas[3], tarefas[6]]
    for tarefa in banco.registros["tarefa"]:
        tarefa.update(modo_prazo="dia_fixo", timezone=fuso)
    tarefas[6]["timezone"] = "Asia/Tokyo"

    resposta = servico.listar_tarefas_acessiveis(usuario)

    assert [t["data_fixa"] for t in resposta] == ["2030-01-11", "2030-01-11", "2030-01-12"]
    fusos = [q for q, _ in consultas if q.tabela == "casa" and q.campos == "timezone"]
    assert len(fusos) == 1
    banco.registros["casa"][0]["timezone"] = "UTC"
    outra_requisicao = ServicoTarefa(banco, id_usuario_atual=usuario)
    assert outra_requisicao.listar_tarefas_acessiveis(usuario)[0]["data_fixa"] == "2030-01-12"


def test_usuario_sem_casas_nao_consulta_tarefas_ou_relacoes(cenario):
    servico, _, _, _, consultas = cenario

    assert servico.listar_tarefas_acessiveis(UUID(int=999)) == []

    assert not any(q.tabela in ("tarefa", "atribuida", "reclamacao_tarefa") for q, _ in consultas)


def test_listagem_descarta_relacoes_precarregadas_apos_mudanca_concorrente(cenario, monkeypatch):
    servico, banco, usuario, tarefas, _ = cenario
    novo_responsavel = str(UUID(int=200))

    def sincronizar(tarefa, agora):
        banco.registros["atribuida"][0]["fk_usuario_id"] = novo_responsavel
        return {**tarefa, "estado_atual": "finalizado", "reaberturas": 1}

    monkeypatch.setattr(servico.ciclo_vida, "sincronizar_estado", sincronizar)

    resposta = servico.listar_tarefas_acessiveis(usuario, limite=1)

    assert resposta[0]["id"] == tarefas[0]["id"]
    assert resposta[0]["estado_atual"] == "finalizado"
    assert resposta[0]["usuarios_atribuidos"] == [novo_responsavel]
    assert resposta[0]["reclamacoes_count"] == 1
    assert resposta[0]["usuario_reclamou"] is False


def test_listagem_preserva_encerramento_e_notificacao_de_tarefa_expirada(cenario):
    servico, banco, usuario, tarefas, _ = cenario
    expirada = next(t for t in banco.registros["tarefa"] if t["id"] == tarefas[0]["id"])
    expirada["data_fim"] = "2030-01-01T00:00:00+00:00"
    servico.notificacoes.notificar_tarefa = Mock()

    resposta = servico.listar_tarefas_acessiveis(usuario, limite=1)

    assert resposta[0]["estado_atual"] == "nao_feito"
    assert expirada["estado_atual"] == "nao_feito"
    servico.notificacoes.notificar_tarefa.assert_called_once_with("prazo_encerrado", expirada)
