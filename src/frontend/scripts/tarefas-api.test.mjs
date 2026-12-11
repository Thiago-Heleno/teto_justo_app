import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";

mock.module("../src/services/casa-storage.ts", {
  namedExports: {
    lerCasaSelecionada: async () => null,
    salvarCasaSelecionada: async () => {},
    removerCasaSelecionada: async () => {},
  },
});
mock.module("../src/services/convite-storage.ts", {
  namedExports: {
    lerConvitePendente: async () => null,
    salvarConvitePendente: async () => {},
    removerConvitePendente: async () => {},
  },
});

mock.module("../src/services/token-storage.ts", {
  namedExports: {
    lerToken: async () => null,
    salvarToken: async () => {},
    removerToken: async () => {},
  },
});
const { sessao } = await import("../src/services/sessao-store.ts");

beforeEach(() => {
  sessao.setState({
    casaAtiva: { id: "casa-123", nome: "Casa real", fk_usuario_id: "morador" },
  });
});

const {
  carregarTarefas,
  buscarTarefa,
  consultarRoletaTarefa,
  girarRoletaTarefa,
  carregarContextoTarefas,
  carregarUsuarioAtual,
  carregarPlacar,
  criarRotatividade,
  criarTarefa,
  editarTarefa,
  mensagemErroAoSalvarTarefa,
  finalizarTarefa,
  carregarExtrato,
  carregarRanking,
  reabrirTarefa,
  reportarTarefa,
  retirarReportTarefa,
  temConfiguracaoTarefas,
} = await import("../src/services/tarefas-api.ts");

test("giro do rodízio usa a ocorrência e o resultado do servidor", async (t) => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  sessao.setState({ token: "sessao-valida" });
  const confirmada = {
    estado: "atribuida",
    responsavel_id: "ana",
    candidatos: ["beto", "ana"],
  };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(confirmada),
  );
  assert.deepEqual(await consultarRoletaTarefa("tarefa-123"), confirmada);
  assert.deepEqual(await girarRoletaTarefa("tarefa-123"), confirmada);
  await buscarTarefa("tarefa-123");
  const [consulta, giro, tarefa] = fetch.mock.calls.map(
    ({ arguments: args }) => args,
  );
  assert.equal(consulta[0], "http://api.test/tarefas/tarefa-123/roleta");
  assert.equal(giro[0], consulta[0]);
  assert.equal(giro[1].method, "POST");
  assert.equal(giro[1].body, undefined);
  assert.equal(tarefa[0], "http://api.test/tarefas/tarefa-123");
});

test("POST e PATCH de roleta omitem responsáveis e devolvem o ID sorteado", async (t) => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  sessao.setState({ token: "sessao-valida" });
  const campos = {
    nome: "Limpar a cozinha",
    descricao: "",
    peso: 2,
    prazo_dias: 3,
    atraso_maximo: 2,
    modo_atribuicao: "aleatorio",
  };
  const criacao = {
    ...campos,
    fk_casa_id: "casa-123",
    tipo: "unitaria",
    modo_prazo: "intervalo",
  };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ usuarios_atribuidos: ["sorteado-pelo-servidor"] }),
  );

  for (const [enviar, dados, metodo, rota] of [
    [criarTarefa, criacao, "POST", "/tarefas/"],
    [
      (payload) => editarTarefa("tarefa-123", payload),
      campos,
      "PATCH",
      "/tarefas/tarefa-123",
    ],
  ]) {
    const tarefa = await enviar(dados);
    const [url, opcoes] = fetch.mock.calls.at(-1).arguments;
    assert.equal(url, `http://api.test${rota}`);
    assert.equal(opcoes.method, metodo);
    assert.deepEqual(JSON.parse(opcoes.body), dados);
    assert.equal("usuarios_atribuidos" in JSON.parse(opcoes.body), false);
    assert.deepEqual(tarefa.usuarios_atribuidos, ["sorteado-pelo-servidor"]);
  }
});

test("falha de rede na gravação orienta a conferir a lista antes de repetir", async (t) => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  sessao.setState({ token: "sessao-valida" });
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(
    editarTarefa("tarefa-123", { modo_atribuicao: "aleatorio" }),
    (erro) => {
      assert.match(mensagemErroAoSalvarTarefa(erro, ""), /Confira a lista/);
      return true;
    },
  );
  assert.equal(fetch.mock.callCount(), 1);
});

for (const estado of ["pendente", "em_aberto"]) {
  test(`envia filtro ${estado} e credencial para a lista da casa`, async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://api.test/";
    process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
    sessao.setState({ token: "sessao-valida", pronta: true });
    const fetchOriginal = globalThis.fetch;
    let requisicao;

    globalThis.fetch = async (url, opcoes) => {
      requisicao = { url, opcoes };
      return { ok: true, json: async () => [] };
    };

    try {
      await carregarTarefas({
        estado,
        responsavel: "morador-456",
        prazo: "sete_dias",
      });
    } finally {
      globalThis.fetch = fetchOriginal;
    }

    assert.equal(
      requisicao.url,
      `http://api.test/tarefas/casa/casa-123?estado=${estado}&prazo=sete_dias&responsavel=morador-456`,
    );
    assert.equal(
      requisicao.opcoes.headers.Authorization,
      "Bearer sessao-valida",
    );
  });
}

test("edita a tarefa pelo endpoint autenticado", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  let requisicao;

  const dados = {
    nome: "Limpar a cozinha",
    descricao: "Limpar pia e fogão",
    peso: 2,
    prazo_dias: 3,
    atraso_maximo: 2,
    usuarios_atribuidos: ["morador-456"],
  };

  globalThis.fetch = async (url, opcoes) => {
    requisicao = { url, opcoes };

    return {
      ok: true,
      json: async () => ({
        id: "tarefa-123",
        ...dados,
      }),
    };
  };

  try {
    const tarefaAtualizada = await editarTarefa("tarefa-123", dados);

    assert.equal(tarefaAtualizada.peso, 2);
    assert.equal(requisicao.url, "http://api.test/tarefas/tarefa-123");
    assert.equal(requisicao.opcoes.method, "PATCH");
    assert.equal(requisicao.opcoes.body, JSON.stringify(dados));
    assert.equal(
      requisicao.opcoes.headers.Authorization,
      "Bearer sessao-valida",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("consulta casa e moradores reais para a criação sem enviar gravações", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test/";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  const chamadas = [];

  const casa = {
    id: "casa-123",
    nome: "Casa real",
  };

  const moradores = [
    {
      id: "morador-real",
      nome: "Morador real",
      score: 0,
    },
  ];

  const usuario = {
    id: "morador-real",
  };

  globalThis.fetch = async (url, opcoes) => {
    chamadas.push({ url, opcoes });

    return {
      ok: true,
      json: async () =>
        url.endsWith("/moradores")
          ? moradores
          : url.endsWith("/eu")
            ? usuario
            : casa,
    };
  };

  try {
    const sinal = new AbortController().signal;

    assert.deepEqual(await carregarContextoTarefas(sinal), [casa, moradores]);
    assert.deepEqual(await carregarUsuarioAtual(sinal), usuario);
    assert.equal(chamadas.length, 3);

    for (const chamada of chamadas) {
      assert.equal(chamada.opcoes.method, "GET");
      assert.equal(chamada.opcoes.signal, sinal);
      assert.equal(
        chamada.opcoes.headers.Authorization,
        "Bearer sessao-valida",
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("finaliza a tarefa pelo endpoint autenticado", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  let requisicao;

  globalThis.fetch = async (url, opcoes) => {
    requisicao = { url, opcoes };

    return {
      ok: true,
      json: async () => ({
        id: "tarefa-123",
      }),
    };
  };

  try {
    await finalizarTarefa("tarefa-123");

    assert.equal(
      requisicao.url,
      "http://api.test/tarefas/tarefa-123/conclusoes",
    );
    assert.equal(requisicao.opcoes.method, "POST");
    assert.equal(requisicao.opcoes.body, undefined);
    assert.equal(
      requisicao.opcoes.headers.Authorization,
      "Bearer sessao-valida",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("reporta a tarefa pelo endpoint autenticado", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  let requisicao;

  globalThis.fetch = async (url, opcoes) => {
    requisicao = { url, opcoes };
    return { ok: true, json: async () => ({ id: "tarefa-123" }) };
  };

  try {
    const concluidaEm = "2026-11-10T14:00:00.123456+00:00";
    await reportarTarefa("tarefa-123", concluidaEm);

    const url = new URL(requisicao.url);
    assert.equal(url.pathname, "/tarefas/tarefa-123/reclamacoes");
    assert.equal(url.searchParams.get("concluida_em"), concluidaEm);
    assert.equal(requisicao.opcoes.method, "POST");
    assert.equal(requisicao.opcoes.body, undefined);
    assert.ok(requisicao.opcoes.headers.Authorization);
  } finally {
    globalThis.fetch = original;
  }
});

test("retira report autenticado da conclusão indicada", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  let requisicao;

  globalThis.fetch = async (url, opcoes) => {
    requisicao = { url, opcoes };
    return { ok: true, json: async () => ({ id: "tarefa-123" }) };
  };

  try {
    const concluidaEm = "2026-11-10T14:00:00.123456+00:00";
    await retirarReportTarefa("tarefa-123", concluidaEm);

    const url = new URL(requisicao.url);
    assert.equal(url.pathname, "/tarefas/tarefa-123/reclamacoes");
    assert.equal(url.searchParams.get("concluida_em"), concluidaEm);
    assert.equal(requisicao.opcoes.method, "DELETE");
    assert.equal(requisicao.opcoes.body, undefined);
    assert.ok(requisicao.opcoes.headers.Authorization);
  } finally {
    globalThis.fetch = original;
  }
});

test("cria tarefa unitária com o contrato da API", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  const chamadas = [];
  globalThis.fetch = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return { ok: true, json: async () => ({ id: "novo" }) };
  };
  try {
    const base = {
      fk_casa_id: "casa-123",
      nome: "Limpar cozinha",
      descricao: "",
      peso: 2,
      prazo_dias: 3,
      atraso_maximo: 2,
      modo_prazo: "intervalo",
    };
    await criarTarefa({
      ...base,
      tipo: "unitaria",
      usuarios_atribuidos: ["ana"],
    });
    assert.deepEqual(
      chamadas.map(({ url }) => url),
      ["http://api.test/tarefas/"],
    );
    assert.deepEqual(
      chamadas.map(({ opcoes }) => opcoes.method),
      ["POST"],
    );
    assert.deepEqual(JSON.parse(chamadas[0].opcoes.body).usuarios_atribuidos, [
      "ana",
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("cria configuração de rodízio pelo backend", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  let chamada;
  const dados = {
    fk_casa_id: "casa-123",
    nome: "Limpar cozinha",
    descricao: "",
    peso: 2,
    prazo_dias: 3,
    atraso_maximo: 2,
    modo_prazo: "intervalo",
    participantes: ["ana", "bruno"],
    dias_semana: [1, 4],
    intervalo_semanas: 2,
  };
  globalThis.fetch = async (url, opcoes) => {
    chamada = { url, opcoes };
    return { ok: true, json: async () => ({ id: "rodizio-123" }) };
  };
  try {
    assert.deepEqual(await criarRotatividade(dados), { id: "rodizio-123" });
    assert.equal(chamada.url, "http://api.test/rotatividades/");
    assert.equal(chamada.opcoes.method, "POST");
    assert.equal(chamada.opcoes.body, JSON.stringify(dados));
    assert.equal(chamada.opcoes.headers.Authorization.split(" ")[0], "Bearer");
  } finally {
    globalThis.fetch = original;
  }
});

test("consulta placar da casa", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-123";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  let endereco;
  globalThis.fetch = async (url) => {
    endereco = url;
    return {
      ok: true,
      json: async () => ({
        casa_id: "casa-123",
        fuso_horario: "America/Sao_Paulo",
        moradores: [],
      }),
    };
  };
  try {
    const placar = await carregarPlacar();
    assert.equal(endereco, "http://api.test/casas/casa-123/placar");
    assert.equal(placar.fuso_horario, "America/Sao_Paulo");
  } finally {
    globalThis.fetch = original;
  }
});

test("a configuração antiga da casa é ignorada e não substitui a URL da API", async () => {
  const nomes = ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_CASA_ID"];

  const anteriores = nomes.map((nome) => process.env[nome]);

  try {
    for (const nome of nomes) {
      delete process.env[nome];
    }

    assert.equal(temConfiguracaoTarefas(), false);

    process.env.EXPO_PUBLIC_CASA_ID = "casa-123";

    assert.equal(temConfiguracaoTarefas(), false);

    await assert.rejects(
      carregarContextoTarefas(),
      /Configure EXPO_PUBLIC_API_URL/,
    );
  } finally {
    nomes.forEach((nome, indice) => {
      const valor = anteriores.at(indice);

      if (valor === undefined) {
        delete process.env[nome];
      } else {
        process.env[nome] = valor;
      }
    });
  }
});

test("configuração ausente é capturada pelos handlers da tela, sem erro síncrono ou fetch", async () => {
  const nomes = ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_CASA_ID"];

  const anteriores = nomes.map((nome) => process.env[nome]);
  const originalFetch = globalThis.fetch;
  let chamadas = 0;

  globalThis.fetch = async () => {
    chamadas++;
    throw new Error("Não deveria consultar a rede");
  };

  const filtros = {
    estado: "todos",
    prazo: "todos",
    responsavel: "todos",
  };

  try {
    for (const ausente of [null, "EXPO_PUBLIC_API_URL"]) {
      for (const nome of nomes) {
        if (ausente === null || nome === ausente) {
          delete process.env[nome];
        } else {
          process.env[nome] = "valor-ficticio";
        }
      }

      const erros = [];
      let finalizacoes = 0;

      await Promise.all([
        Promise.all([carregarContextoTarefas(), carregarTarefas(filtros)])
          .catch((erro) => erros.push(erro.message))
          .finally(() => finalizacoes++),

        carregarTarefas(filtros)
          .catch((erro) => erros.push(erro.message))
          .finally(() => finalizacoes++),
      ]);

      assert.equal(erros.length, 2);

      assert.ok(
        erros.every((erro) => erro.includes("Configure EXPO_PUBLIC_API_URL")),
      );

      assert.equal(finalizacoes, 2);
    }

    assert.equal(chamadas, 0);
  } finally {
    globalThis.fetch = originalFetch;

    nomes.forEach((nome, indice) => {
      const valor = anteriores.at(indice);

      if (valor === undefined) {
        delete process.env[nome];
      } else {
        process.env[nome] = valor;
      }
    });
  }
});

test("consulta ranking, extrato e reabertura da casa selecionada", async () => {
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  sessao.setState({ token: "sessao-valida", pronta: true });
  const original = globalThis.fetch;
  const chamadas = [];
  globalThis.fetch = async (url, opcoes) => {
    chamadas.push({ url, metodo: opcoes.method });
    return { ok: true, json: async () => ({}) };
  };

  try {
    await carregarRanking();
    await carregarExtrato();
    await reabrirTarefa("tarefa-123");
  } finally {
    globalThis.fetch = original;
  }

  assert.deepEqual(chamadas, [
    { url: "http://api.test/casas/casa-123/ranking", metodo: "GET" },
    { url: "http://api.test/casas/casa-123/extrato", metodo: "GET" },
    { url: "http://api.test/tarefas/tarefa-123/reaberturas", metodo: "POST" },
  ]);
});
