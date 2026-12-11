import assert from "node:assert/strict";
import test from "node:test";

import {
  filtrarTarefas,
  formatarPrazo,
  ordenarTarefas,
  rotuloContagemResultados,
} from "../src/utils/filtros-tarefa.ts";

const agora = new Date("2026-09-20T12:00:00-03:00");
const tarefas = [
  {
    id: "hoje",
    estado_atual: "pendente",
    data_fim: "2026-09-20T18:00:00-03:00",
    usuarios_atribuidos: ["ana"],
  },
  {
    id: "semana",
    estado_atual: "pendente",
    data_fim: "2026-09-24T12:00:00-03:00",
    usuarios_atribuidos: ["bruno"],
  },
  {
    id: "atrasada",
    estado_atual: "atrasada",
    data_fim: "2026-09-19T12:00:00-03:00",
    usuarios_atribuidos: ["ana"],
  },
];

test("combina filtros de status, responsável e prazo", () => {
  assert.deepEqual(
    filtrarTarefas(
      tarefas,
      { estado: "pendente", responsavel: "ana", prazo: "hoje" },
      agora,
    ).map(({ id }) => id),
    ["hoje"],
  );
  assert.deepEqual(
    filtrarTarefas(
      tarefas,
      { estado: "todos", responsavel: "todos", prazo: "sete_dias" },
      agora,
    ).map(({ id }) => id),
    ["hoje", "semana", "atrasada"],
  );
  assert.deepEqual(
    filtrarTarefas(
      tarefas,
      { estado: "todos", responsavel: "ana", prazo: "antigas" },
      agora,
    ).map(({ id }) => id),
    ["atrasada"],
  );
});

test("em aberto reúne pendentes e atrasadas e exclui estados finais", () => {
  const misturadas = [
    ...tarefas,
    { ...tarefas[0], id: "finalizada", estado_atual: "finalizado" },
    { ...tarefas[0], id: "nao-feita", estado_atual: "nao_feito" },
  ];

  assert.deepEqual(
    filtrarTarefas(
      misturadas,
      { estado: "em_aberto", responsavel: "todos", prazo: "todos" },
      agora,
    ).map(({ id }) => id),
    ["hoje", "semana", "atrasada"],
  );
});

test("em aberto combina responsável e prazo incluindo pendências anteriores", () => {
  const misturadas = [
    ...tarefas,
    {
      ...tarefas[0],
      id: "pendente-antiga",
      data_fim: "2026-09-18T12:00:00-03:00",
    },
    { ...tarefas[0], id: "futura", data_fim: "2026-09-28T12:00:00-03:00" },
    { ...tarefas[0], id: "finalizada", estado_atual: "finalizado" },
  ];

  assert.deepEqual(
    filtrarTarefas(
      misturadas,
      { estado: "em_aberto", responsavel: "ana", prazo: "sete_dias" },
      agora,
    ).map(({ id }) => id),
    ["hoje", "atrasada", "pendente-antiga"],
  );
});

test("dia fixo mostra a data da casa sem depender do fuso do aparelho", () => {
  assert.equal(
    formatarPrazo("2026-10-03T02:59:59Z", "2026-10-02", "Asia/Tokyo"),
    "02 out. 2026, 23:59",
  );
});

test("prazo por intervalo converte do UTC para o fuso da casa, inclusive na virada do dia", () => {
  for (const data of ["2026-10-15T01:30:00", "2026-10-15T01:30:00Z"]) {
    assert.equal(
      formatarPrazo(data, null, "America/Sao_Paulo"),
      "14 out. 2026, 22:30",
    );
    assert.equal(formatarPrazo(data, null, "UTC"), "15 out. 2026, 01:30");
  }
});

const limites = [
  ["ontem", "2026-10-31T23:59:59.999", "finalizado"],
  ["inicio-hoje", "2026-11-01T00:00:00", "atrasada"],
  ["fim-hoje", "2026-11-01T23:59:59.999", "pendente"],
  ["fim-setimo-dia", "2026-11-07T23:59:59.999", "pendente"],
  ["oitavo-dia", "2026-11-08T00:00:00", "pendente"],
].map(([id, data_fim, estado_atual]) => ({
  id,
  data_fim,
  estado_atual,
  usuarios_atribuidos: [],
}));

for (const [prazo, esperadas] of [
  ["antigas", ["ontem"]],
  ["hoje", ["inicio-hoje", "fim-hoje"]],
  ["sete_dias", ["inicio-hoje", "fim-hoje", "fim-setimo-dia"]],
  ["todos", limites.map(({ id }) => id)],
]) {
  test(`${prazo} filtra por dias completos, independentemente do estado`, () => {
    assert.deepEqual(
      filtrarTarefas(
        limites,
        { estado: "todos", responsavel: "todos", prazo },
        new Date("2026-11-01T12:00:00"),
      ).map(({ id }) => id),
      esperadas,
    );
  });
}

const tarefasPorPeriodo = [
  ["semana", "pendente", "2026-11-05T12:00:00"],
  ["finalizada-antiga", "finalizado", "2026-10-20T12:00:00"],
  ["pendente-antiga", "pendente", "2026-10-22T12:00:00"],
  ["atrasada-recente", "atrasada", "2026-10-31T12:00:00"],
  ["nao-feita-antiga", "nao_feito", "2026-10-21T12:00:00"],
  ["finalizada-hoje", "finalizado", "2026-11-01T08:00:00"],
  ["pendente-hoje", "pendente", "2026-11-01T18:00:00"],
  ["atrasada-antiga", "atrasada", "2026-10-23T12:00:00"],
  ["futura", "pendente", "2026-11-08T12:00:00"],
].map(([id, estado_atual, data_fim]) => ({
  id,
  estado_atual,
  data_fim,
  usuarios_atribuidos: ["ana"],
}));

for (const [prazo, esperadas] of [
  [
    "hoje",
    [
      "atrasada-antiga",
      "atrasada-recente",
      "pendente-antiga",
      "pendente-hoje",
      "finalizada-hoje",
    ],
  ],
  [
    "sete_dias",
    [
      "atrasada-antiga",
      "atrasada-recente",
      "pendente-antiga",
      "pendente-hoje",
      "semana",
      "finalizada-hoje",
    ],
  ],
  [
    "antigas",
    [
      "finalizada-antiga",
      "nao-feita-antiga",
      "pendente-antiga",
      "atrasada-antiga",
      "atrasada-recente",
    ],
  ],
  [
    "todos",
    [
      "finalizada-antiga",
      "nao-feita-antiga",
      "pendente-antiga",
      "atrasada-antiga",
      "atrasada-recente",
      "finalizada-hoje",
      "pendente-hoje",
      "semana",
      "futura",
    ],
  ],
]) {
  test(`${prazo} inclui e ordena tarefas conforme a prioridade do periodo`, () => {
    const filtradas = filtrarTarefas(
      tarefasPorPeriodo,
      { estado: "todos", responsavel: "todos", prazo },
      new Date("2026-11-01T12:00:00"),
    );
    const original = structuredClone(filtradas);
    assert.deepEqual(
      ordenarTarefas(filtradas, prazo).map(({ id }) => id),
      esperadas,
    );
    assert.deepEqual(filtradas, original);
  });
}

for (const prazo of ["hoje", "sete_dias"]) {
  test(`${prazo} respeita status e responsavel ao incluir pendencias antigas`, () => {
    const tarefas = [
      ...tarefasPorPeriodo,
      {
        id: "outra-pessoa",
        estado_atual: "pendente",
        data_fim: "2026-10-21T12:00:00",
        usuarios_atribuidos: ["bruno"],
      },
    ];
    const filtradas = filtrarTarefas(
      tarefas,
      { estado: "pendente", responsavel: "ana", prazo },
      new Date("2026-11-01T12:00:00"),
    );
    assert.deepEqual(
      ordenarTarefas(filtradas, prazo).map(({ id }) => id),
      prazo === "hoje"
        ? ["pendente-antiga", "pendente-hoje"]
        : ["pendente-antiga", "pendente-hoje", "semana"],
    );
  });
}

test("rotuloContagemResultados usa singular para 1 resultado e plural para os demais", () => {
  assert.equal(rotuloContagemResultados(1, 1), "Exibindo 1 de 1 resultado");
  assert.equal(rotuloContagemResultados(0, 0), "Exibindo 0 de 0 resultados");
  assert.equal(rotuloContagemResultados(2, 5), "Exibindo 2 de 5 resultados");
});

test("filtrarTarefas e ordenarTarefas com 1 unica tarefa retornam a tarefa com filtro Todas", () => {
  const unica = [tarefas[1]];
  const filtradas = filtrarTarefas(
    unica,
    { estado: "todos", responsavel: "todos", prazo: "todos" },
    agora,
  );
  assert.deepEqual(
    ordenarTarefas(filtradas, "todos").map(({ id }) => id),
    ["semana"],
  );
});
