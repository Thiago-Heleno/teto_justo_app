import os
import secrets
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import bcrypt
from dotenv import load_dotenv
from fastapi.testclient import TestClient

load_dotenv()
os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "unit-test-placeholder")

from core.database import get_supabase  # noqa: E402
from main import app as app_principal  # noqa: E402
from services.sessao import hash_token_sessao  # noqa: E402


class _ConsultaFalsa:
    def __init__(self, banco, tabela: str):
        self.banco = banco
        self.tabela = tabela
        self.filtros = []
        self.negacoes = []
        self.limite = None
        self.operacao = "select"
        self.novos_dados = None

    def select(self, _campos):
        self.operacao = "select"
        return self

    def update(self, dados):
        self.operacao = "update"
        self.novos_dados = dados
        return self

    def delete(self):
        self.operacao = "delete"
        return self

    def eq(self, campo, valor):
        self.filtros.append((campo, valor))
        return self

    def neq(self, campo, valor):
        self.negacoes.append((campo, valor))
        return self

    def limit(self, quantidade):
        self.limite = quantidade
        return self

    def _combina(self, registro: dict) -> bool:
        return all(str(registro.get(c)) == str(v) for c, v in self.filtros) and all(
            str(registro.get(c)) != str(v) for c, v in self.negacoes
        )

    def execute(self):
        registros = self.banco.tabelas[self.tabela]
        if self.operacao == "select":
            filtrados = [dict(r) for r in registros if self._combina(r)]
            if self.limite is not None:
                filtrados = filtrados[: self.limite]
            return SimpleNamespace(data=filtrados)
        if self.operacao == "update":
            atualizados = []
            for r in registros:
                if self._combina(r):
                    r.update(self.novos_dados)
                    atualizados.append(dict(r))
            return SimpleNamespace(data=atualizados)
        if self.operacao == "delete":
            removidos = [r for r in registros if self._combina(r)]
            self.banco.tabelas[self.tabela] = [r for r in registros if not self._combina(r)]
            return SimpleNamespace(data=removidos)
        return SimpleNamespace(data=[])


class _BancoFalso:
    def __init__(self, usuario: dict, sessoes: list[dict]):
        self.tabelas = {"usuario": [usuario], "sessao": list(sessoes)}

    def table(self, nome: str):
        return _ConsultaFalsa(self, nome)


def _cliente_com_banco(banco: _BancoFalso):
    app_principal.dependency_overrides[get_supabase] = lambda: banco
    return TestClient(app_principal)


def _cenario():
    usuario_id = str(uuid4())
    senha_atual = secrets.token_urlsafe(16)
    hash_atual = bcrypt.hashpw(
        senha_atual.encode("utf-8"), bcrypt.gensalt(rounds=4)
    ).decode("utf-8")
    usuario = {
        "id": usuario_id,
        "nome": "Morador",
        "email": "morador@example.com",
        "telefone": None,
        "usuario_tipo": 0,
        "data_criacao": datetime.now(timezone.utc).isoformat(),
        "senha_hash": hash_atual,
    }
    token_atual = secrets.token_urlsafe(24)
    token_outro = secrets.token_urlsafe(24)
    expira = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    sessoes = [
        {"token": hash_token_sessao(token_atual), "fk_usuario_id": usuario_id, "expira_em": expira},
        {"token": hash_token_sessao(token_outro), "fk_usuario_id": usuario_id, "expira_em": expira},
    ]
    return _BancoFalso(usuario, sessoes), usuario, senha_atual, token_atual, token_outro


def test_alterar_senha_atualiza_hash_e_mantem_apenas_sessao_atual():
    banco, usuario, senha_atual, token_atual, token_outro = _cenario()
    nova_senha = secrets.token_urlsafe(18)

    try:
        cliente = _cliente_com_banco(banco)
        resposta = cliente.patch(
            "/usuarios/eu/senha",
            headers={"Authorization": f"Bearer {token_atual}"},
            json={"senha_atual": senha_atual, "nova_senha": nova_senha},
        )
    finally:
        app_principal.dependency_overrides.clear()

    assert resposta.status_code == 204
    assert bcrypt.checkpw(nova_senha.encode("utf-8"), usuario["senha_hash"].encode("utf-8"))
    tokens_restantes = [s["token"] for s in banco.tabelas["sessao"]]
    assert tokens_restantes == [hash_token_sessao(token_atual)]
    assert hash_token_sessao(token_outro) not in tokens_restantes


def test_alterar_senha_com_senha_atual_incorreta_retorna_400_sem_revogar_sessoes():
    banco, usuario, _senha_atual, token_atual, _token_outro = _cenario()
    hash_inicial = usuario["senha_hash"]

    try:
        cliente = _cliente_com_banco(banco)
        resposta = cliente.patch(
            "/usuarios/eu/senha",
            headers={"Authorization": f"Bearer {token_atual}"},
            json={"senha_atual": "errada", "nova_senha": secrets.token_urlsafe(16)},
        )
    finally:
        app_principal.dependency_overrides.clear()

    assert resposta.status_code == 400
    assert resposta.json()["detail"] == "Senha atual incorreta."
    assert usuario["senha_hash"] == hash_inicial
    assert len(banco.tabelas["sessao"]) == 2


def test_alterar_senha_rejeita_nova_senha_igual_a_atual():
    banco, usuario, senha_atual, token_atual, _token_outro = _cenario()

    try:
        cliente = _cliente_com_banco(banco)
        resposta = cliente.patch(
            "/usuarios/eu/senha",
            headers={"Authorization": f"Bearer {token_atual}"},
            json={"senha_atual": senha_atual, "nova_senha": senha_atual},
        )
    finally:
        app_principal.dependency_overrides.clear()

    assert resposta.status_code == 400
    assert resposta.json()["detail"] == "A nova senha deve ser diferente da senha atual."


def test_alterar_senha_valida_tamanho_e_autenticacao():
    banco, _usuario, senha_atual, token_atual, _token_outro = _cenario()

    try:
        cliente = _cliente_com_banco(banco)
        sem_token = cliente.patch(
            "/usuarios/eu/senha",
            json={"senha_atual": senha_atual, "nova_senha": "nova"},
        )
        vazia = cliente.patch(
            "/usuarios/eu/senha",
            headers={"Authorization": f"Bearer {token_atual}"},
            json={"senha_atual": senha_atual, "nova_senha": ""},
        )
        longa = cliente.patch(
            "/usuarios/eu/senha",
            headers={"Authorization": f"Bearer {token_atual}"},
            json={"senha_atual": senha_atual, "nova_senha": "a" * 73},
        )
    finally:
        app_principal.dependency_overrides.clear()

    assert sem_token.status_code == 401
    assert vazia.status_code == 422
    assert longa.status_code == 422
