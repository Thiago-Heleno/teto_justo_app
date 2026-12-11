"""Testes unitários de cargo e autorização por casa."""

from types import SimpleNamespace
from unittest.mock import MagicMock, call
from uuid import uuid4

import pytest
from fastapi import HTTPException

from services.autorizacao import ServicoAutorizacaoCasa, papel_na_casa


@pytest.mark.parametrize(
    "usuario_texto,administrador_texto",
    [
        (False, False),
        (False, True),
        (True, False),
        (True, True),
    ],
)
@pytest.mark.parametrize(
    "administrador,vinculo_ativo,esperado",
    [
        (True, True, "administrador"),
        (True, False, "administrador"),
        (False, True, "morador"),
        (False, False, "nenhum"),
    ],
)
def test_papel_depende_do_administrador_e_do_vinculo_ativo(
    usuario_texto,
    administrador_texto,
    administrador,
    vinculo_ativo,
    esperado,
):
    id_usuario = uuid4()
    id_administrador = id_usuario if administrador else uuid4()

    assert (
        papel_na_casa(
            str(id_usuario) if usuario_texto else id_usuario,
            str(id_administrador) if administrador_texto else id_administrador,
            vinculo_ativo,
        )
        == esperado
    )


@pytest.fixture
def consulta():
    consulta = MagicMock()
    consulta.select.return_value = consulta
    consulta.eq.return_value = consulta
    consulta.limit.return_value = consulta
    return consulta


@pytest.fixture
def servico(consulta):
    banco = MagicMock()
    banco.table.return_value = consulta
    return ServicoAutorizacaoCasa(banco)


def test_identifica_administrador_da_casa(servico, consulta):
    id_casa = uuid4()
    id_usuario = uuid4()
    consulta.execute.return_value = SimpleNamespace(data=[{"fk_usuario_id": str(id_usuario)}])

    resultado = servico.garantir_administrador_da_casa(id_casa, id_usuario)

    assert resultado == str(id_usuario)
    consulta.select.assert_called_once_with("fk_usuario_id")
    consulta.eq.assert_called_once_with("id", str(id_casa))


def test_morador_recebe_403(servico, consulta):
    consulta.execute.return_value = SimpleNamespace(data=[{"fk_usuario_id": str(uuid4())}])

    with pytest.raises(HTTPException) as erro:
        servico.garantir_administrador_da_casa(uuid4(), uuid4())

    assert erro.value.status_code == 403
    assert erro.value.detail == ("Permissão de administrador necessária para esta casa.")


@pytest.mark.parametrize("operacao", ["garantir_acesso", "garantir_administrador_da_casa"])
def test_casa_inexistente_recebe_404(servico, consulta, operacao):
    consulta.execute.return_value = SimpleNamespace(data=[])

    with pytest.raises(HTTPException) as erro:
        getattr(servico, operacao)(uuid4(), uuid4())

    assert erro.value.status_code == 404
    assert erro.value.detail == "Casa não encontrada."


def test_administrador_acessa_sem_consultar_vinculo(servico, consulta):
    id_usuario = uuid4()
    consulta.execute.return_value = SimpleNamespace(data=[{"fk_usuario_id": str(id_usuario)}])

    assert servico.garantir_acesso(uuid4(), id_usuario) == str(id_usuario)

    consulta.execute.assert_called_once()
    servico.supabase.table.assert_called_once_with("casa")


def test_morador_acessa_somente_com_vinculo_ativo_na_casa(servico, consulta):
    id_casa, id_usuario = uuid4(), uuid4()
    administrador = str(uuid4())
    consulta.execute.side_effect = [
        SimpleNamespace(data=[{"fk_usuario_id": administrador}]),
        SimpleNamespace(data=[{"fk_usuario_id": str(id_usuario)}]),
    ]

    assert servico.garantir_acesso(id_casa, id_usuario) == administrador

    assert servico.supabase.table.call_args_list == [call("casa"), call("pertencer")]
    assert consulta.eq.call_args_list == [
        call("id", str(id_casa)),
        call("fk_casa_id", str(id_casa)),
        call("fk_usuario_id", str(id_usuario)),
        call("ativo", True),
    ]


def test_usuario_sem_vinculo_ativo_recebe_403(servico, consulta):
    consulta.execute.side_effect = [
        SimpleNamespace(data=[{"fk_usuario_id": str(uuid4())}]),
        SimpleNamespace(data=[]),
    ]

    with pytest.raises(HTTPException) as erro:
        servico.garantir_acesso(uuid4(), uuid4())

    assert erro.value.status_code == 403
    assert erro.value.detail == "Acesso restrito aos moradores da casa."


def test_sorteio_considera_administrador_e_apenas_vinculos_ativos(servico, consulta):
    casa = uuid4()
    administrador = str(uuid4())
    morador_ativo = str(uuid4())
    consulta.in_.return_value = consulta
    consulta.order.return_value = consulta
    consulta.range.return_value = consulta
    consulta.execute.return_value = SimpleNamespace(
        data=[{"fk_usuario_id": morador_ativo}, {"fk_usuario_id": administrador}]
    )

    resultado = servico.listar_responsaveis_elegiveis(casa, administrador)

    assert resultado == sorted([administrador, morador_ativo])
    consulta.in_.assert_called_once_with("fk_casa_id", [str(casa)])
    consulta.eq.assert_called_once_with("ativo", True)


def test_elegiveis_exclui_moradores_e_administrador_em_ferias(servico, consulta):
    casa = uuid4()
    administrador = str(uuid4())
    disponivel = str(uuid4())
    em_ferias = str(uuid4())
    consulta.in_.return_value = consulta
    consulta.order.return_value = consulta
    consulta.range.return_value = consulta
    consulta.execute.return_value = SimpleNamespace(
        data=[
            {"fk_usuario_id": disponivel, "em_ferias": False},
            {"fk_usuario_id": em_ferias, "em_ferias": True},
            {"fk_usuario_id": administrador, "em_ferias": True},
        ]
    )

    assert servico.listar_responsaveis_elegiveis(casa, administrador) == [disponivel]
    assert servico.listar_responsaveis_elegiveis(
        casa, administrador, excluir_ferias=False
    ) == sorted([administrador, disponivel, em_ferias])


def test_garantir_responsaveis_rejeita_em_ferias_exceto_permitidos(servico, consulta):
    casa = uuid4()
    admin = str(uuid4())
    ferias = str(uuid4())
    consulta.execute.side_effect = [
        SimpleNamespace(data=[{"fk_usuario_id": admin}]),
        SimpleNamespace(
            data=[
                {"fk_usuario_id": admin, "em_ferias": False},
                {"fk_usuario_id": ferias, "em_ferias": True},
            ]
        ),
        SimpleNamespace(data=[{"fk_usuario_id": admin}]),
        SimpleNamespace(
            data=[
                {"fk_usuario_id": admin, "em_ferias": False},
                {"fk_usuario_id": ferias, "em_ferias": True},
            ]
        ),
    ]

    with pytest.raises(HTTPException) as erro:
        servico.garantir_responsaveis_da_casa(casa, [ferias], excluir_ferias=True)
    assert erro.value.status_code == 422

    servico.garantir_responsaveis_da_casa(
        casa,
        [ferias],
        excluir_ferias=True,
        permitir_ids_em_ferias={ferias},
    )
