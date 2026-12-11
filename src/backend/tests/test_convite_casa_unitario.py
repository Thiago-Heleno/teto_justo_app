"""Testes do convite assinado para entrada em uma casa."""

import base64
import json
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi import HTTPException

import services.convite_casa as modulo_convite
from services.convite_casa import ServicoConviteCasa


_SEGREDO = "chave-de-testes-com-mais-de-trinta-e-dois-bytes"


def _fixar_relogio(monkeypatch, instante):
    class Relogio(datetime):
        @classmethod
        def now(cls, tz=None):
            return instante.astimezone(tz) if tz else instante.replace(tzinfo=None)

    monkeypatch.setattr(modulo_convite, "datetime", Relogio)


def test_emitir_e_verificar_preservam_ids_e_expiracao_utc(monkeypatch):
    monkeypatch.setenv("CASA_CONVITE_SECRET", _SEGREDO)
    agora = datetime(2026, 10, 4, 15, 30, tzinfo=timezone.utc)
    _fixar_relogio(monkeypatch, agora)
    id_casa, id_administrador = uuid4(), uuid4()
    servico = ServicoConviteCasa()

    resposta = servico.emitir(id_casa, id_administrador)

    assert resposta["expira_em"] == agora + timedelta(hours=24)
    assert servico.verificar(resposta["convite"]) == (id_casa, id_administrador)
    assert resposta["convite"].count(".") == 1


def test_convite_com_casa_alterada_sem_nova_assinatura_recebe_400(monkeypatch):
    monkeypatch.setenv("CASA_CONVITE_SECRET", _SEGREDO)
    servico = ServicoConviteCasa()
    convite = servico.emitir(uuid4(), uuid4())["convite"]
    parte_dados, assinatura = convite.split(".")
    dados = json.loads(base64.urlsafe_b64decode(parte_dados + "=="))
    dados["casa_id"] = str(uuid4())
    conteudo_alterado = json.dumps(dados, sort_keys=True, separators=(",", ":")).encode()
    parte_alterada = base64.urlsafe_b64encode(conteudo_alterado).rstrip(b"=").decode()

    with pytest.raises(HTTPException) as erro:
        servico.verificar(f"{parte_alterada}.{assinatura}")

    assert erro.value.status_code == 400
    assert erro.value.detail == "Convite inválido ou expirado."


def test_convite_expirado_recebe_400(monkeypatch):
    monkeypatch.setenv("CASA_CONVITE_SECRET", _SEGREDO)
    agora = datetime(2026, 10, 4, 15, 30, tzinfo=timezone.utc)
    _fixar_relogio(monkeypatch, agora)
    servico = ServicoConviteCasa()
    convite = servico.emitir(uuid4(), uuid4())["convite"]

    _fixar_relogio(monkeypatch, agora + timedelta(hours=24))
    with pytest.raises(HTTPException) as erro:
        servico.verificar(convite)

    assert erro.value.status_code == 400
    assert erro.value.detail == "Convite inválido ou expirado."


def test_rotacao_do_segredo_invalida_convite(monkeypatch):
    monkeypatch.setenv("CASA_CONVITE_SECRET", _SEGREDO)
    servico = ServicoConviteCasa()
    convite = servico.emitir(uuid4(), uuid4())["convite"]
    monkeypatch.setenv("CASA_CONVITE_SECRET", "outro-segredo-longo-com-mais-de-trinta-e-dois-bytes")

    with pytest.raises(HTTPException) as erro:
        servico.verificar(convite)

    assert erro.value.status_code == 400


@pytest.mark.parametrize("segredo", [None, "curto"])
def test_segredo_ausente_ou_curto_desabilita_emissao_e_verificacao(monkeypatch, segredo):
    if segredo is None:
        monkeypatch.delenv("CASA_CONVITE_SECRET", raising=False)
    else:
        monkeypatch.setenv("CASA_CONVITE_SECRET", segredo)
    servico = ServicoConviteCasa()

    for operacao in (
        lambda: servico.emitir(uuid4(), uuid4()),
        lambda: servico.verificar("convite.invalido"),
    ):
        with pytest.raises(HTTPException) as erro:
            operacao()
        assert erro.value.status_code == 503
        assert erro.value.detail == "Serviço de convites indisponível."


def _banco_convites():
    from copy import deepcopy
    from types import SimpleNamespace

    registros = []

    class Consulta:
        def __init__(self):
            self.acao = "select"
            self.filtros = []
            self.dados = None

        def select(self, *_):
            return self

        def eq(self, campo, valor):
            self.filtros.append((campo, str(valor)))
            return self

        def limit(self, _):
            return self

        def insert(self, dados):
            self.acao = "insert"
            self.dados = dados
            return self

        def execute(self):
            if self.acao == "insert":
                novo = deepcopy(self.dados)
                registros.append(novo)
                return SimpleNamespace(data=[deepcopy(novo)])
            achados = [
                deepcopy(item)
                for item in registros
                if all(str(item.get(campo)) == valor for campo, valor in self.filtros)
            ]
            return SimpleNamespace(data=achados)

    class Banco:
        def __init__(self):
            self.registros = registros

        def table(self, nome):
            assert nome == "convite_casa"
            return Consulta()

    return Banco()


def test_emitir_com_supabase_gera_codigo_curto_e_link(monkeypatch):
    monkeypatch.setenv("WEB_APP_URL", "https://tetojusto.vercel.app/")
    agora = datetime(2026, 10, 4, 15, 30, tzinfo=timezone.utc)
    _fixar_relogio(monkeypatch, agora)
    banco = _banco_convites()
    id_casa, id_emissor = uuid4(), uuid4()
    servico = ServicoConviteCasa(banco)

    resposta = servico.emitir(id_casa, id_emissor)

    codigo = resposta["convite"]
    assert len(codigo) == 9
    assert codigo[4] == "-"
    assert set(codigo.replace("-", "")) <= set("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")
    assert resposta["expira_em"] == agora + timedelta(hours=24)
    assert resposta["link"] == f"https://tetojusto.vercel.app/convite?codigo={codigo}"
    assert len(banco.registros) == 1
    assert servico.verificar(codigo) == (id_casa, id_emissor)
    assert servico.verificar(codigo.lower().replace("-", "")) == (id_casa, id_emissor)
    assert servico.verificar(f"https://tetojusto.vercel.app/convite?codigo={codigo.lower()}") == (
        id_casa,
        id_emissor,
    )


def test_emitir_sem_web_app_url_retorna_link_none(monkeypatch):
    monkeypatch.delenv("WEB_APP_URL", raising=False)
    banco = _banco_convites()
    resposta = ServicoConviteCasa(banco).emitir(uuid4(), uuid4())
    assert resposta["link"] is None


def test_verificar_codigo_curto_expirado_ou_inexistente_recebe_400(monkeypatch):
    agora = datetime(2026, 10, 4, 15, 30, tzinfo=timezone.utc)
    _fixar_relogio(monkeypatch, agora)
    banco = _banco_convites()
    servico = ServicoConviteCasa(banco)
    codigo = servico.emitir(uuid4(), uuid4())["convite"]

    with pytest.raises(HTTPException) as inexistente:
        servico.verificar("AAAA-BBBB")
    assert inexistente.value.status_code == 400

    _fixar_relogio(monkeypatch, agora + timedelta(hours=24))
    with pytest.raises(HTTPException) as expirado:
        servico.verificar(codigo)
    assert expirado.value.status_code == 400


def test_emitir_tenta_novamente_em_colisao_de_codigo(monkeypatch):
    from types import SimpleNamespace
    from postgrest.exceptions import APIError

    tentativas = {"n": 0}

    class Consulta:
        def insert(self, dados):
            self.dados = dados
            return self

        def execute(self):
            tentativas["n"] += 1
            if tentativas["n"] == 1:
                raise APIError({"code": "23505", "message": "duplicate key"})
            return SimpleNamespace(data=[self.dados])

    class Banco:
        def table(self, _):
            return Consulta()

    resposta = ServicoConviteCasa(Banco()).emitir(uuid4(), uuid4())
    assert tentativas["n"] == 2
    assert len(resposta["convite"]) == 9
