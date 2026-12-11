from base64 import b64encode
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from core.autenticacao import obter_usuario_atual
from core.database import get_supabase
from main import app
from schemas.casa import MoradorResposta
from schemas.usuario import UsuarioResposta


@pytest.mark.parametrize("modelo", [UsuarioResposta, MoradorResposta])
@pytest.mark.parametrize("como_texto", [False, True], ids=["binario", "base64-legado"])
def test_foto_salva_e_exibida_em_base64(modelo, como_texto):
    imagem = b"\x89PNG\r\n\x1a\n"
    esperado = b64encode(imagem)
    salvo = esperado if como_texto else imagem
    resposta = modelo(
        id=uuid4(), nome="Ana", email="ana@example.com", score=0, foto="\\x" + salvo.hex()
    )

    assert resposta.model_dump(mode="json")["foto"] == esperado.decode("ascii")


def test_buscar_usuario_atual_retorna_foto_mesmo_quando_sessao_nao_carrega():
    usuario_id = uuid4()
    imagem = b"\x89PNG\r\n\x1a\n"
    usuario_sem_foto = UsuarioResposta(
        id=usuario_id,
        nome="Ana",
        email="ana@example.com",
        foto=None,
    )
    consulta = MagicMock()
    for metodo in ("select", "eq"):
        getattr(consulta, metodo).return_value = consulta
    consulta.execute.return_value = SimpleNamespace(
        data=[
            {
                "id": str(usuario_id),
                "nome": "Ana",
                "email": "ana@example.com",
                "telefone": None,
                "foto": "\\x" + imagem.hex(),
                "usuario_tipo": 0,
                "data_criacao": None,
            }
        ]
    )
    banco = MagicMock()
    banco.table.return_value = consulta

    app.dependency_overrides[obter_usuario_atual] = lambda: usuario_sem_foto
    app.dependency_overrides[get_supabase] = lambda: banco
    try:
        with TestClient(app) as cliente:
            resposta = cliente.get("/usuarios/eu")
    finally:
        app.dependency_overrides.clear()

    assert resposta.status_code == 200
    assert resposta.json()["foto"] == b64encode(imagem).decode("ascii")
