"""Testes unitários do serviço de pertencer."""

import unittest
from types import SimpleNamespace
from uuid import uuid4

from fastapi import HTTPException
from pydantic import ValidationError

from schemas.pertencer import PertencerCriar
from services.pertencer import ServicoPertencer


# Banco falso em memória, usado no lugar do Supabase real para os testes
# unitários do ServicoPertencer não dependerem de rede/infra externa.
class BancoMemoria:
    def __init__(self):
        self.vinculos = {}  # dict: (fk_usuario_id, fk_casa_id) -> dict com os campos do vínculo
        self.resultados_vazios = set()
        self.eventos = []
        self.administrador = None
        self.rotacao_versao = 0
        self.atribuidas = []  # lista de {"fk_usuario_id":..., "fk_tarefa_id":...}
        self.tarefas = {}  # dict: id (str) -> dict com os campos da tarefa
        self.rotatividades = []  # lista de {"id":..., "fk_casa_id":...}
        self.participantes = []  # lista de {"fk_rotatividade_id":..., "fk_usuario_id":...}

    def table(self, nome):
        if nome not in {
            "pertencer",
            "casa",
            "score_event",
            "atribuida",
            "tarefa",
            "rotatividade",
            "rotatividade_participante",
        }:
            raise AssertionError(f"Tabela inesperada: {nome}")
        return Consulta(self, nome)


# Imita a interface fluente do client do Supabase (table().select().eq().execute()),
# armazenando a operação e os filtros pedidos até o execute() ser chamado.
class Consulta:
    def __init__(self, banco, tabela):
        self.banco = banco
        self.tabela = tabela
        self.operacao = "select"
        self.filtros = []
        self.filtros_in = []
        self.intervalo = None
        self.dados = None

    def select(self, _campos):
        self.operacao = "select"
        return self

    def eq(self, campo, valor):
        self.filtros.append((campo, valor))
        return self

    def in_(self, campo, valores):
        self.filtros_in.append((campo, set(valores)))
        return self

    def range(self, inicio, fim):
        self.intervalo = (inicio, fim)
        return self

    def insert(self, dados):
        self.operacao = "insert"
        self.dados = dict(dados)
        return self

    def update(self, dados):
        self.operacao = "update"
        self.dados = dict(dados)
        return self

    def delete(self):
        self.operacao = "delete"
        return self

    def _bate(self, registro):
        return all(registro.get(c) == valor for c, valor in self.filtros) and all(
            registro.get(c) in valores for c, valores in self.filtros_in
        )

    # Devolve a mesma estrutura básica de resposta das consultas ao Supabase.
    def execute(self):
        if self.tabela == "casa":
            if self.operacao == "update":
                if "rotacao_versao" in self.dados:
                    self.banco.rotacao_versao = self.dados["rotacao_versao"]
                if "fk_usuario_id" in self.dados:
                    self.banco.administrador = self.dados["fk_usuario_id"]
                return SimpleNamespace(
                    data=[
                        {
                            "fk_usuario_id": self.banco.administrador,
                            "rotacao_versao": self.banco.rotacao_versao,
                        }
                    ]
                )
            return SimpleNamespace(
                data=[
                    {
                        "fk_usuario_id": self.banco.administrador,
                        "rotacao_versao": self.banco.rotacao_versao,
                    }
                ]
            )
        if self.tabela == "score_event":
            return SimpleNamespace(
                data=[evento for evento in self.banco.eventos if self._bate(evento)]
            )
        if self.tabela == "atribuida":
            return SimpleNamespace(
                data=[registro for registro in self.banco.atribuidas if self._bate(registro)]
            )
        if self.tabela == "rotatividade":
            return SimpleNamespace(data=[r for r in self.banco.rotatividades if self._bate(r)])
        if self.tabela == "rotatividade_participante":
            apagados = [p for p in self.banco.participantes if self._bate(p)]
            if self.operacao == "delete":
                self.banco.participantes = [
                    p for p in self.banco.participantes if p not in apagados
                ]
            return SimpleNamespace(data=apagados)
        if self.tabela == "tarefa":
            if self.operacao == "delete":
                apagadas = [t for t in self.banco.tarefas.values() if self._bate(t)]
                for tarefa in apagadas:
                    del self.banco.tarefas[tarefa["id"]]
                return SimpleNamespace(data=apagadas)
            return SimpleNamespace(
                data=[dict(tarefa) for tarefa in self.banco.tarefas.values() if self._bate(tarefa)]
            )
        if self.tabela == "atribuida" and self.operacao == "delete":
            apagadas = [a for a in self.banco.atribuidas if self._bate(a)]
            self.banco.atribuidas = [a for a in self.banco.atribuidas if a not in apagadas]
            return SimpleNamespace(data=apagadas)
        if self.operacao in self.banco.resultados_vazios:
            self.banco.resultados_vazios.remove(self.operacao)
            return SimpleNamespace(data=[])

        encontrados = [v for v in self.banco.vinculos.values() if self._bate(v)]

        if self.operacao == "insert":
            chave = (self.dados["fk_usuario_id"], self.dados["fk_casa_id"])
            registro = {**self.dados, "ativo": True}
            self.banco.vinculos[chave] = registro
            return SimpleNamespace(data=[dict(registro)])

        if self.operacao == "update":
            for registro in encontrados:
                registro.update(self.dados)
            return SimpleNamespace(data=[dict(v) for v in encontrados])

        if self.operacao == "select":
            if self.intervalo:
                inicio, fim = self.intervalo
                encontrados = encontrados[inicio : fim + 1]
            return SimpleNamespace(data=[dict(v) for v in encontrados])


class TesteServicoPertencer(unittest.TestCase):
    # Monta um ServicoPertencer com o banco em memória e dois UUIDs fixos
    # (usuário e casa) reaproveitados pela maioria dos testes desta classe.
    def setUp(self):
        self.banco = BancoMemoria()
        self.servico = ServicoPertencer(self.banco)
        self.fk_usuario_id = uuid4()
        self.fk_casa_id = uuid4()

    # Atalho para criar o vínculo padrão (usuário/casa fixos do setUp).
    def _criar_vinculo(self):
        dados = PertencerCriar(
            fk_usuario_id=self.fk_usuario_id,
            fk_casa_id=self.fk_casa_id,
        )
        return self.servico.criar_pertencer(dados)

    # O vínculo inicia com saldo zero e IDs serializados.
    def test_criar_pertencer_com_sucesso(self):
        resultado = self._criar_vinculo()

        self.assertEqual(resultado["fk_usuario_id"], str(self.fk_usuario_id))
        self.assertEqual(resultado["fk_casa_id"], str(self.fk_casa_id))
        self.assertEqual(resultado["score"], 0)

    def test_criar_pertencer_rejeita_score_arbitrario(self):
        with self.assertRaises(ValidationError):
            PertencerCriar(
                fk_usuario_id=self.fk_usuario_id,
                fk_casa_id=self.fk_casa_id,
                score=10,
            )

    # Tentar criar o mesmo par usuário/casa duas vezes deve ser rejeitado.
    def test_criar_pertencer_duplicado_gera_400(self):
        self._criar_vinculo()

        with self.assertRaises(HTTPException) as contexto:
            self._criar_vinculo()

        self.assertEqual(contexto.exception.status_code, 400)

    # Se o insert não devolver dado nenhum (falha do banco), a criação deve
    # virar um erro 500 em vez de repassar uma resposta vazia.
    def test_criar_pertencer_sem_retorno_do_banco_gera_500(self):
        self.banco.resultados_vazios.add("insert")

        with self.assertRaises(HTTPException) as contexto:
            self._criar_vinculo()

        self.assertEqual(contexto.exception.status_code, 500)

    # Busca por um vínculo que existe deve devolver os dados persistidos.
    def test_buscar_pertencer_existente(self):
        self._criar_vinculo()

        resultado = self.servico.buscar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertEqual(resultado["score"], 0)

    # Busca por uma chave (usuário, casa) que não tem vínculo deve dar 404.
    def test_buscar_pertencer_inexistente_gera_404(self):
        with self.assertRaises(HTTPException) as contexto:
            self.servico.buscar_pertencer(uuid4(), uuid4())

        self.assertEqual(contexto.exception.status_code, 404)

    # Com 3 vínculos cadastrados, pedir inicio=1/limite=1 deve devolver
    # exatamente um registro (a fatia do meio).
    def test_listar_pertencer_respeita_paginacao(self):
        self._criar_vinculo()
        for _ in range(2):
            self.servico.criar_pertencer(
                PertencerCriar(fk_usuario_id=uuid4(), fk_casa_id=uuid4(), score=0)
            )

        resultado = self.servico.listar_pertencer(inicio=1, limite=1)

        self.assertEqual(len(resultado), 1)

    # A saída inativa o vínculo sem perder saldo ou histórico.
    def test_deletar_pertencer_com_sucesso(self):
        self._criar_vinculo()

        resultado = self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertTrue(resultado)
        self.assertFalse(
            self.banco.vinculos[(str(self.fk_usuario_id), str(self.fk_casa_id))]["ativo"]
        )
        self.assertEqual(self.banco.rotacao_versao, 1)
        self.assertEqual(self.servico.listar_pertencer(), [])
        with self.assertRaises(HTTPException) as contexto:
            self.servico.buscar_pertencer(self.fk_usuario_id, self.fk_casa_id)
        self.assertEqual(contexto.exception.status_code, 404)

    # Excluir um vínculo que já não existe (ou nunca existiu) deve dar 404.
    def test_deletar_pertencer_inexistente_gera_404(self):
        with self.assertRaises(HTTPException) as contexto:
            self.servico.deletar_pertencer(uuid4(), uuid4())

        self.assertEqual(contexto.exception.status_code, 404)

    def test_deletar_pertencer_preserva_pontos_e_reativa_mesmo_vinculo(self):
        self._criar_vinculo()
        chave = (str(self.fk_usuario_id), str(self.fk_casa_id))
        self.banco.vinculos[chave]["score"] = 25
        evento = {
            "id": str(uuid4()),
            "fk_usuario_id": str(self.fk_usuario_id),
            "fk_casa_id": str(self.fk_casa_id),
        }
        self.banco.eventos.append(evento)

        self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)
        self.assertFalse(self.banco.vinculos[chave]["ativo"])
        self.assertEqual(self.banco.vinculos[chave]["score"], 25)
        self.assertEqual(self.banco.eventos, [evento])

        reativado = self._criar_vinculo()
        self.assertTrue(reativado["ativo"])
        self.assertEqual(reativado["score"], 25)
        self.assertEqual(len(self.banco.vinculos), 1)

    def test_deletar_administrador_sozinho_gera_409(self):
        self._criar_vinculo()
        self.banco.administrador = str(self.fk_usuario_id)

        with self.assertRaises(HTTPException) as contexto:
            self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertEqual(contexto.exception.status_code, 409)
        self.assertIn("Exclua", contexto.exception.detail)

    def test_deletar_administrador_com_moradores_sem_sucessor_gera_409(self):
        self._criar_vinculo()
        self.banco.administrador = str(self.fk_usuario_id)
        outro = uuid4()
        self.servico.criar_pertencer(
            PertencerCriar(fk_usuario_id=outro, fk_casa_id=self.fk_casa_id)
        )

        with self.assertRaises(HTTPException) as contexto:
            self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertEqual(contexto.exception.status_code, 409)
        self.assertEqual(self.banco.administrador, str(self.fk_usuario_id))

    def test_deletar_administrador_transfere_cargo_e_sai_quando_sem_tarefas_abertas(self):
        self._criar_vinculo()
        self.banco.administrador = str(self.fk_usuario_id)
        sucessor = uuid4()
        self.servico.criar_pertencer(
            PertencerCriar(fk_usuario_id=sucessor, fk_casa_id=self.fk_casa_id)
        )

        resultado = self.servico.deletar_pertencer(
            self.fk_usuario_id, self.fk_casa_id, novo_administrador_id=sucessor
        )

        self.assertTrue(resultado)
        self.assertEqual(self.banco.administrador, str(sucessor))
        self.assertFalse(
            self.banco.vinculos[(str(self.fk_usuario_id), str(self.fk_casa_id))]["ativo"]
        )

    def test_reativar_vinculo_reseta_em_ferias(self):
        self._criar_vinculo()
        chave = (str(self.fk_usuario_id), str(self.fk_casa_id))
        self.banco.vinculos[chave]["em_ferias"] = True
        self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        reativado = self._criar_vinculo()
        self.assertFalse(reativado.get("em_ferias", False))

    def test_atualizar_ferias_redistribui_rodizios_futuros_e_conta_tarefas_em_andamento(self):
        from datetime import datetime, timedelta, timezone

        self._criar_vinculo()
        outro = uuid4()
        self.servico.criar_pertencer(
            PertencerCriar(fk_usuario_id=outro, fk_casa_id=self.fk_casa_id)
        )
        id_rot = str(uuid4())
        self.banco.rotatividades.append(
            {
                "id": id_rot,
                "fk_casa_id": str(self.fk_casa_id),
                "usar_roleta": False,
                "ativa": True,
                "timezone": "UTC",
                "semana_ancora": "2026-10-01",
                "dias_semana": [1, 3, 5],
                "intervalo_semanas": 1,
                "nome": "Lixo",
                "dificuldade": 1,
                "pontuacao": 10,
                "prazo_dias": 1,
                "atraso_maximo": 1,
                "modo_prazo": "intervalo",
                "fk_usuario_id": str(outro),
            }
        )
        futuro = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
        passado = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
        id_futura = str(uuid4())
        id_andamento = str(uuid4())
        self.banco.tarefas[id_futura] = {
            "id": id_futura,
            "fk_casa_id": str(self.fk_casa_id),
            "estado_atual": "pendente",
            "rotatividade_id": id_rot,
            "roleta_expira_em": None,
            "data_inicio": futuro,
        }
        self.banco.tarefas[id_andamento] = {
            "id": id_andamento,
            "fk_casa_id": str(self.fk_casa_id),
            "estado_atual": "pendente",
            "rotatividade_id": None,
            "roleta_expira_em": None,
            "data_inicio": passado,
        }
        self.banco.atribuidas.extend(
            [
                {"fk_usuario_id": str(self.fk_usuario_id), "fk_tarefa_id": id_futura},
                {"fk_usuario_id": str(self.fk_usuario_id), "fk_tarefa_id": id_andamento},
            ]
        )

        resultado = self.servico.atualizar_ferias(
            self.fk_usuario_id,
            self.fk_casa_id,
            em_ferias=True,
            id_usuario_atual=self.fk_usuario_id,
        )

        self.assertTrue(resultado["em_ferias"])
        self.assertEqual(resultado["tarefas_abertas_em_andamento"], 1)
        self.assertEqual(resultado["ocorrencias_redistribuidas"], 1)
        self.assertNotIn(id_futura, self.banco.tarefas)
        self.assertIn(id_andamento, self.banco.tarefas)

        # Outro morador não-admin não pode alterar férias de terceiros.
        terceiro = uuid4()
        self.banco.administrador = str(outro)
        with self.assertRaises(HTTPException) as erro:
            self.servico.atualizar_ferias(
                self.fk_usuario_id,
                self.fk_casa_id,
                em_ferias=False,
                id_usuario_atual=terceiro,
            )
        self.assertEqual(erro.exception.status_code, 403)

        # Admin pode desativar férias de morador.
        volta = self.servico.atualizar_ferias(
            self.fk_usuario_id,
            self.fk_casa_id,
            em_ferias=False,
            id_usuario_atual=outro,
        )
        self.assertFalse(volta["em_ferias"])

    def test_deletar_administrador_com_tarefa_aberta_nao_transfere_cargo(self):
        self._criar_vinculo()
        self.banco.administrador = str(self.fk_usuario_id)
        sucessor = uuid4()
        self.servico.criar_pertencer(
            PertencerCriar(fk_usuario_id=sucessor, fk_casa_id=self.fk_casa_id)
        )
        id_tarefa = str(uuid4())
        self.banco.tarefas[id_tarefa] = {
            "id": id_tarefa,
            "fk_casa_id": str(self.fk_casa_id),
            "estado_atual": "pendente",
        }
        self.banco.atribuidas.append(
            {
                "fk_usuario_id": str(self.fk_usuario_id),
                "fk_tarefa_id": id_tarefa,
            }
        )

        with self.assertRaises(HTTPException) as contexto:
            self.servico.deletar_pertencer(
                self.fk_usuario_id, self.fk_casa_id, novo_administrador_id=sucessor
            )

        self.assertEqual(contexto.exception.status_code, 409)
        self.assertEqual(self.banco.administrador, str(self.fk_usuario_id))
        self.assertTrue(
            self.banco.vinculos[(str(self.fk_usuario_id), str(self.fk_casa_id))]["ativo"]
        )

    def test_deletar_pertencer_com_tarefa_aberta_gera_409(self):
        self._criar_vinculo()
        id_tarefa = str(uuid4())
        self.banco.tarefas[id_tarefa] = {
            "id": id_tarefa,
            "fk_casa_id": str(self.fk_casa_id),
            "estado_atual": "pendente",
        }
        self.banco.atribuidas.append(
            {
                "fk_usuario_id": str(self.fk_usuario_id),
                "fk_tarefa_id": id_tarefa,
            }
        )

        with self.assertRaises(HTTPException) as contexto:
            self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertEqual(contexto.exception.status_code, 409)

    def test_saida_remove_do_rodizio_e_apaga_so_tarefas_abertas_de_rodizio(self):
        self._criar_vinculo()
        id_rotatividade = str(uuid4())
        self.banco.rotatividades.append({"id": id_rotatividade, "fk_casa_id": str(self.fk_casa_id)})
        self.banco.participantes += [
            {"fk_rotatividade_id": id_rotatividade, "fk_usuario_id": str(self.fk_usuario_id)},
            {"fk_rotatividade_id": id_rotatividade, "fk_usuario_id": "outro"},
        ]
        for id_tarefa, estado in [("aberta", "pendente"), ("feita", "finalizado")]:
            self.banco.tarefas[id_tarefa] = {
                "id": id_tarefa,
                "fk_casa_id": str(self.fk_casa_id),
                "estado_atual": estado,
                "rotatividade_id": id_rotatividade,
            }
            self.banco.atribuidas.append(
                {"fk_usuario_id": str(self.fk_usuario_id), "fk_tarefa_id": id_tarefa}
            )

        self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertEqual(list(self.banco.tarefas), ["feita"])
        self.assertEqual([p["fk_usuario_id"] for p in self.banco.participantes], ["outro"])

    # Uma tarefa já finalizada não bloqueia a saída -- só pendente/atrasada.
    def test_deletar_pertencer_com_tarefa_finalizada_permite_saida(self):
        self._criar_vinculo()
        id_tarefa = str(uuid4())
        self.banco.tarefas[id_tarefa] = {
            "id": id_tarefa,
            "fk_casa_id": str(self.fk_casa_id),
            "estado_atual": "finalizado",
        }
        self.banco.atribuidas.append(
            {
                "fk_usuario_id": str(self.fk_usuario_id),
                "fk_tarefa_id": id_tarefa,
            }
        )

        resultado = self.servico.deletar_pertencer(self.fk_usuario_id, self.fk_casa_id)

        self.assertTrue(resultado)


if __name__ == "__main__":
    unittest.main()
