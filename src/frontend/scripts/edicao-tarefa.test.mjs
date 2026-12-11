import assert from "node:assert/strict";
import test from "node:test";

import {
  prepararAtribuicaoTarefa,
  prepararEdicaoTarefa,
} from "../src/utils/edicao-tarefa.ts";

const tarefa = {
  id: "tarefa-1",
  nome: "Lavar louça",
  descricao: "Louça do jantar",
  estado_atual: "pendente",
  peso: 1,
  tipo: "unitaria",
  modo_prazo: "intervalo",
  prazo_dias: 3,
  atraso_maximo: 2,
  data_fixa: null,
  data_fim: "2026-10-01T12:00:00Z",
  usuarios_atribuidos: ["morador-1"],
};
const moradores = [{ id: "morador-1" }, { id: "morador-2" }];
const formulario = {
  nome: "  Lavar e secar a louça  ",
  descricao: "  Louça do jantar e panelas  ",
  peso: 3,
  prazoDias: 5,
  atrasoMaximo: 4,
  dataFixa: "",
  responsavel: "morador-2",
};

test("edição administrativa de ocorrência com roleta só envia os campos permitidos", () => {
  const { erros, dados } = prepararEdicaoTarefa(
    { ...formulario, responsavel: "", dataFixa: "03-10-2026" },
    {
      ...tarefa,
      tipo: "rotativa",
      modo_prazo: "dia_fixo",
      roleta: { estado: "aberta" },
    },
    moradores,
  );
  assert.deepEqual(erros, {});
  assert.deepEqual(dados, {
    nome: "Lavar e secar a louça",
    descricao: "Louça do jantar e panelas",
    peso: 3,
    atraso_maximo: 4,
  });
});

test("PATCH usa duração e tolerância, nunca data_fim", () => {
  const resultado = prepararEdicaoTarefa(formulario, tarefa, moradores);
  assert.deepEqual(resultado.erros, {});
  assert.deepEqual(resultado.dados, {
    nome: "Lavar e secar a louça",
    descricao: "Louça do jantar e panelas",
    peso: 3,
    prazo_dias: 5,
    atraso_maximo: 4,
    usuarios_atribuidos: ["morador-2"],
  });
  assert.equal("data_fim" in resultado.dados, false);
});

test("PATCH com roleta envia só o modo de atribuição e os campos da edição", () => {
  const { dados, erros } = prepararEdicaoTarefa(
    { ...formulario, responsavel: "", modoAtribuicao: "aleatorio" },
    tarefa,
    moradores,
  );
  assert.deepEqual(erros, {});
  assert.equal(dados.modo_atribuicao, "aleatorio");
  assert.equal("usuarios_atribuidos" in dados, false);
  assert.equal(dados.nome, "Lavar e secar a louça");
  assert.equal(dados.prazo_dias, 5);
});

test("data fixa usa data local ISO somente se for alterada", () => {
  const fixa = { ...tarefa, modo_prazo: "dia_fixo", data_fixa: "2026-10-01" };
  assert.equal(
    prepararEdicaoTarefa(
      { ...formulario, dataFixa: "03-10-2026" },
      fixa,
      moradores,
    ).dados.data_fixa,
    "2026-10-03",
  );
  assert.equal(
    "data_fixa" in
      prepararEdicaoTarefa(
        { ...formulario, dataFixa: "01-10-2026" },
        fixa,
        moradores,
      ).dados,
    false,
  );
  assert.ok(
    prepararEdicaoTarefa(
      { ...formulario, dataFixa: "30-02-2026" },
      fixa,
      moradores,
    ).erros.dataFixa,
  );
});

test("edição de ocorrência rotativa em dia fixo envia a nova data", () => {
  const rotativa = {
    ...tarefa,
    tipo: "rotativa",
    modo_prazo: "dia_fixo",
    data_fixa: "2026-10-01",
  };
  const resultado = prepararEdicaoTarefa(
    { ...formulario, dataFixa: "03-10-2026" },
    rotativa,
    moradores,
  );
  assert.deepEqual(resultado.erros, {});
  assert.equal(resultado.dados.data_fixa, "2026-10-03");
});

test("rejeita nome vazio e responsável de outra casa", () => {
  const resultado = prepararEdicaoTarefa(
    { ...formulario, nome: " ", responsavel: "externo" },
    tarefa,
    moradores,
  );
  assert.equal(resultado.dados, undefined);
  assert.match(resultado.erros.nome, /nome/);
  assert.match(resultado.erros.responsavel, /desta casa/);
});

test("morador envia apenas o novo responsável na edição manual", () => {
  assert.deepEqual(prepararAtribuicaoTarefa("manual", "morador-2", moradores), {
    erros: {},
    dados: { usuarios_atribuidos: ["morador-2"] },
  });
  assert.deepEqual(prepararAtribuicaoTarefa("aleatorio", "", moradores), {
    erros: {},
    dados: { modo_atribuicao: "aleatorio" },
  });
});

test("morador não pode atribuir manualmente um responsável fora da casa", () => {
  const resultado = prepararAtribuicaoTarefa("manual", "outro", moradores);
  assert.equal(resultado.dados, undefined);
  assert.match(resultado.erros.responsavel, /desta casa/);
});

test("rejeita atribuição a morador em férias, mas permite editar metadados mantendo responsável já atribuído em férias", () => {
  const listaFerias = [
    { id: "morador-1", em_ferias: true },
    { id: "morador-2", em_ferias: false },
  ];

  const atribuicaoFerias = prepararAtribuicaoTarefa(
    "manual",
    "morador-1",
    listaFerias,
  );
  assert.equal(atribuicaoFerias.dados, undefined);
  assert.match(atribuicaoFerias.erros.responsavel ?? "", /férias/);

  const sorteioTodosEmFerias = prepararAtribuicaoTarefa("aleatorio", "", [
    { id: "morador-1", em_ferias: true },
  ]);
  assert.equal(sorteioTodosEmFerias.dados, undefined);
  assert.match(sorteioTodosEmFerias.erros.responsavel ?? "", /férias/);

  const edicaoMantendoResponsavelEmFerias = prepararEdicaoTarefa(
    { ...formulario, responsavel: "morador-1" },
    tarefa,
    listaFerias,
  );
  assert.deepEqual(edicaoMantendoResponsavelEmFerias.erros, {});
  assert.equal(
    "usuarios_atribuidos" in edicaoMantendoResponsavelEmFerias.dados,
    false,
  );
  assert.equal(
    edicaoMantendoResponsavelEmFerias.dados.nome,
    "Lavar e secar a louça",
  );
});
