import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

let tokenSalvo;
let casaSalva;
let salvarCasa;
let conviteSalvo = null;
mock.module("../src/services/token-storage.ts", {
  namedExports: {
    lerToken: async () => tokenSalvo,
    salvarToken: async (valor) => {
      tokenSalvo = valor;
    },
    removerToken: async () => {
      tokenSalvo = null;
    },
  },
});
mock.module("../src/services/casa-storage.ts", {
  namedExports: {
    lerCasaSelecionada: async () => casaSalva,
    salvarCasaSelecionada: async (valor) => {
      await salvarCasa(valor);
    },
    removerCasaSelecionada: async () => {
      casaSalva = null;
    },
  },
});
mock.module("../src/services/convite-storage.ts", {
  namedExports: {
    lerConvitePendente: async () => conviteSalvo,
    salvarConvitePendente: async (valor) => {
      conviteSalvo = valor;
    },
    removerConvitePendente: async () => {
      conviteSalvo = null;
    },
  },
});

const {
  listarCasas,
  casaInicial,
  criarCasa,
  entrarCasa,
  criarConviteCasa,
  sairDaCasa,
  carregarDetalhesCasa,
  listarMoradoresCasa,
  removerMoradorCasa,
} = await import("../src/services/casas-api.ts");
const {
  sessao,
  restaurarSessao,
  salvarSessao,
  selecionarCasa,
  trocarCasa,
  limparCasaAposSaida,
  encerrarSessao,
  definirConvitePendente,
  limparConvitePendente,
} = await import("../src/services/sessao-store.ts");
const { carregarTarefas, carregarPlacar, carregarContextoTarefas } =
  await import("../src/services/tarefas-api.ts");
const { requisitar, ErroApi } = await import("../src/services/api.ts");
const fetchOriginal = globalThis.fetch;
const ambiente = { ...process.env };
const casa = (id) => ({
  id,
  nome: `Casa ${id}`,
  endereco: "Rua das Flores",
  foto: null,
  fk_usuario_id: "morador",
  timezone: "America/Sao_Paulo",
  politica_reclamacao: "nenhuma",
});
const resposta = (dados) => ({
  ok: true,
  status: 200,
  json: async () => dados,
});

for (const politica of ["nenhuma", "uma_reclamacao", "votacao"]) {
  test(`cria casa enviando a política de reclamação ${politica}`, async () => {
    const criada = { ...casa("nova"), politica_reclamacao: politica };
    globalThis.fetch = async (url, opcoes) => {
      assert.equal(url, "http://api.test/casas/");
      assert.equal(opcoes.method, "POST");
      assert.deepEqual(JSON.parse(opcoes.body), {
        nome: "Casa nova",
        endereco: "Rua das Flores",
        politica_reclamacao: politica,
      });
      return resposta(criada);
    };
    assert.deepEqual(
      await criarCasa({
        nome: " Casa nova ",
        endereco: " Rua das Flores ",
        politica_reclamacao: politica,
      }),
      criada,
    );
  });
}

test("lista moradores autenticados da casa e encaminha o cancelamento", async () => {
  const sinal = new AbortController().signal;
  const moradores = [{ id: "proprietario", nome: "Ana", score: 10 }];
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, "http://api.test/casas/a/moradores");
    assert.equal(opcoes.method, "GET");
    assert.equal(opcoes.headers.Authorization, "Bearer sessao-teste");
    assert.equal(opcoes.signal, sinal);
    return resposta(moradores);
  };
  assert.deepEqual(await listarMoradoresCasa("a", sinal), moradores);
});

test("remoção envia usuário e casa na ordem do contrato, sem corpo, e aceita 204", async () => {
  const sinal = new AbortController().signal;
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, "http://api.test/pertencer/morador-alvo/a");
    assert.equal(opcoes.method, "DELETE");
    assert.equal(opcoes.headers.Authorization, "Bearer sessao-teste");
    assert.equal(opcoes.signal, sinal);
    assert.equal(opcoes.body, undefined);
    return { ok: true, status: 204 };
  };
  assert.equal(await removerMoradorCasa("a", "morador-alvo", sinal), undefined);
});

for (const [status, mensagem] of [
  [403, "Apenas o administrador pode realizar esta ação."],
  [409, "O proprietário não pode sair da própria casa."],
  [409, "O morador possui tarefas abertas nesta casa."],
]) {
  test(`remoção preserva o erro ${status}: ${mensagem}`, async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status,
      json: async () => ({ detail: mensagem }),
    });
    await assert.rejects(removerMoradorCasa("a", "morador-alvo"), (erro) => {
      assert.ok(erro instanceof ErroApi);
      assert.equal(erro.status, status);
      assert.equal(erro.message, mensagem);
      return true;
    });
  });
}

test("nova consulta de tarefas usa a lista atual após a remoção", async () => {
  await selecionarCasa(casa("a"));
  let moradores = [
    { id: "proprietario", nome: "Ana", score: 0 },
    { id: "morador-alvo", nome: "Bruno", score: 0 },
  ];
  globalThis.fetch = async (url, opcoes) => {
    if (opcoes.method === "DELETE") {
      moradores = moradores.filter((morador) => morador.id !== "morador-alvo");
      return { ok: true, status: 204 };
    }
    return resposta(url.endsWith("/moradores") ? moradores : casa("a"));
  };
  assert.equal((await carregarContextoTarefas())[1].length, 2);
  await removerMoradorCasa("a", "morador-alvo");
  assert.deepEqual((await carregarContextoTarefas())[1], [moradores[0]]);
});

beforeEach(() => {
  tokenSalvo = "sessao-teste";
  casaSalva = null;
  salvarCasa = async (id) => {
    casaSalva = id;
  };
  sessao.setState({
    token: tokenSalvo,
    pronta: true,
    casaAtiva: null,
    casaPreferidaId: null,
    restaurarCasa: true,
  });
  process.env.EXPO_PUBLIC_API_URL = "http://api.test";
  process.env.EXPO_PUBLIC_CASA_ID = "casa-legada";
});

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  for (const nome of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_CASA_ID"]) {
    if (ambiente[nome] === undefined) delete process.env[nome];
    else process.env[nome] = ambiente[nome];
  }
});

test("emite convite para a casa informada usando a sessão, sem enviar cargo ou usuário", async () => {
  const sinal = new AbortController().signal;
  const convite = {
    convite: "convite-simulado",
    expira_em: "2099-01-01T00:00:00Z",
  };
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, "http://api.test/casas/casa-escolhida/convites");
    assert.equal(opcoes.method, "POST");
    assert.equal(opcoes.headers.Authorization, "Bearer sessao-teste");
    assert.equal(opcoes.signal, sinal);
    assert.equal(opcoes.body, undefined);
    return resposta(convite);
  };
  assert.deepEqual(await criarConviteCasa("casa-escolhida", sinal), convite);
  assert.equal(casaSalva, null);
});

for (const status of [403, 404, 503]) {
  test(`erro ${status} ao emitir convite mantém a mensagem da API e a sessão`, async () => {
    await selecionarCasa(casa("a"));
    globalThis.fetch = async () => ({
      ok: false,
      status,
      json: async () => ({ detail: "Não foi possível emitir o convite." }),
    });
    await assert.rejects(criarConviteCasa("a"), (erro) => {
      assert.ok(erro instanceof ErroApi);
      assert.equal(erro.status, status);
      assert.equal(erro.message, "Não foi possível emitir o convite.");
      return true;
    });
    assert.equal(sessao.getState().token, "sessao-teste");
    assert.equal(sessao.getState().casaAtiva.id, "a");
  });
}

test("sessão expirada na emissão de convite limpa o acesso à casa", async () => {
  await selecionarCasa(casa("a"));
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ detail: "Não autenticado." }),
  });
  await assert.rejects(criarConviteCasa("a"), (erro) => erro.status === 401);
  assert.equal(sessao.getState().token, null);
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(casaSalva, null);
});

test("falha de rede permite emitir convite novamente", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Sem conexão");
  };
  await assert.rejects(criarConviteCasa("a"), /Sem conexão/);
  const convite = {
    convite: "convite-simulado",
    expira_em: "2099-01-01T00:00:00Z",
  };
  globalThis.fetch = async () => resposta(convite);
  assert.deepEqual(await criarConviteCasa("a"), convite);
});

test("consulta detalhes da casa e associa o nome do proprietário pelo ID", async () => {
  const sinal = new AbortController().signal;
  const detalhes = {
    ...casa("a"),
    fk_usuario_id: "proprietario",
    foto: "iVBORw0KGgo",
  };
  const chamadas = [];
  globalThis.fetch = async (url, opcoes) => {
    chamadas.push(url);
    assert.equal(opcoes.headers.Authorization, "Bearer sessao-teste");
    assert.equal(opcoes.signal, sinal);
    if (url === "http://api.test/casas/a") return resposta(detalhes);
    if (url === "http://api.test/casas/a/moradores") {
      return resposta([
        { id: "outra-pessoa", nome: "Bruno" },
        { id: "proprietario", nome: "Ana" },
      ]);
    }
    assert.fail(`Consulta inesperada: ${url}`);
  };

  assert.deepEqual(await carregarDetalhesCasa("a", sinal), {
    casa: detalhes,
    nomeProprietario: "Ana",
  });
  assert.deepEqual(chamadas.sort(), [
    "http://api.test/casas/a",
    "http://api.test/casas/a/moradores",
  ]);
});

test("mantém os detalhes e o ID quando não consegue obter o nome do proprietário", async () => {
  let moradoresFalham = false;
  globalThis.fetch = async (url) => {
    if (url === "http://api.test/casas/a") return resposta(casa("a"));
    if (moradoresFalham) throw new TypeError("Sem conexão");
    return resposta([{ id: "outra-pessoa", nome: "Bruno" }]);
  };

  assert.deepEqual(await carregarDetalhesCasa("a"), {
    casa: casa("a"),
    nomeProprietario: null,
  });
  moradoresFalham = true;
  assert.deepEqual(await carregarDetalhesCasa("a"), {
    casa: casa("a"),
    nomeProprietario: null,
  });
});

test("erro de acesso aos detalhes permite tentar novamente", async () => {
  let acesso = false;
  globalThis.fetch = async (url) => {
    if (url === "http://api.test/casas/a/moradores") return resposta([]);
    if (acesso) return resposta(casa("a"));
    return {
      ok: false,
      status: 403,
      json: async () => ({ detail: "Acesso negado." }),
    };
  };

  await assert.rejects(carregarDetalhesCasa("a"), (erro) => {
    assert.ok(erro instanceof ErroApi);
    assert.equal(erro.status, 403);
    return true;
  });
  acesso = true;
  assert.deepEqual(await carregarDetalhesCasa("a"), {
    casa: casa("a"),
    nomeProprietario: null,
  });
});

test("zero casas mantém a escolha vazia; uma casa permite entrada automática", async () => {
  globalThis.fetch = async () => resposta([]);
  const vazia = await listarCasas();
  assert.deepEqual(vazia, []);
  assert.equal(casaInicial(vazia, null), null);
  assert.deepEqual(casaInicial([casa("a")], null), casa("a"));
});

test("várias casas exigem escolha, exceto quando a preferência ainda é acessível", () => {
  const casas = [casa("a"), casa("b")];
  assert.equal(casaInicial(casas, null), null);
  assert.equal(casaInicial(casas, "removida"), null);
  assert.deepEqual(casaInicial(casas, "b"), casa("b"));
  assert.deepEqual(casaInicial([casa("a")], "removida"), casa("a"));
});

test("lista todas as páginas com a credencial e o cancelamento da consulta", async () => {
  const sinal = new AbortController().signal;
  const paginas = [
    Array.from({ length: 100 }, (_, id) => casa(`${id}`)),
    [casa("ultima")],
  ];
  const chamadas = [];
  globalThis.fetch = async (url, opcoes) => {
    chamadas.push(url);
    assert.equal(opcoes.headers.Authorization, "Bearer sessao-teste");
    assert.equal(opcoes.signal, sinal);
    return resposta(paginas[chamadas.length - 1]);
  };
  const lista = await listarCasas(sinal);
  assert.equal(lista.length, 101);
  assert.deepEqual(chamadas, [
    "http://api.test/casas/?inicio=0&limite=100",
    "http://api.test/casas/?inicio=100&limite=100",
  ]);
  assert.deepEqual(casaInicial(lista, "ultima"), casa("ultima"));
});

test("restaura apenas a preferência; a casa não é liberada antes de consultar o acesso", async () => {
  casaSalva = "antiga";
  await restaurarSessao();
  assert.equal(sessao.getState().casaPreferidaId, "antiga");
  assert.equal(sessao.getState().casaAtiva, null);
  globalThis.fetch = async () => {
    throw new TypeError("Sem conexão");
  };
  await assert.rejects(listarCasas(), /Sem conexão/);
  assert.equal(sessao.getState().casaAtiva, null);
  globalThis.fetch = async () => resposta([casa("nova"), casa("outra")]);
  assert.equal(
    casaInicial(await listarCasas(), sessao.getState().casaPreferidaId),
    null,
  );
});

test("seleção e troca alimentam tarefas, moradores e placar sem usar a casa do ambiente", async () => {
  const chamadas = [];
  globalThis.fetch = async (url) => {
    chamadas.push(url);
    return resposta([]);
  };
  await selecionarCasa(casa("a"));
  await carregarTarefas({
    estado: "todos",
    prazo: "todos",
    responsavel: "todos",
  });
  trocarCasa();
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(sessao.getState().token, "sessao-teste");
  await assert.rejects(carregarContextoTarefas(), /Escolha uma casa/);
  await selecionarCasa(casa("b"));
  await carregarContextoTarefas();
  await carregarPlacar();
  assert.deepEqual(chamadas, [
    "http://api.test/tarefas/casa/a?estado=todos&prazo=todos",
    "http://api.test/casas/b",
    "http://api.test/casas/b/moradores",
    "http://api.test/casas/b/placar",
  ]);
  assert.equal(casaSalva, "b");
});

test("falha ao salvar a seleção mantém a tela de escolha e permite nova tentativa", async () => {
  salvarCasa = async () => {
    throw new Error("Armazenamento indisponível");
  };
  await assert.rejects(selecionarCasa(casa("a")), /Armazenamento/);
  assert.equal(sessao.getState().casaAtiva, null);
  salvarCasa = async (id) => {
    casaSalva = id;
  };
  assert.equal(await selecionarCasa(casa("a")), true);
});

test("uma consulta cancelada não seleciona nem persiste a casa", async () => {
  const controlador = new AbortController();
  controlador.abort();
  assert.equal(await selecionarCasa(casa("a"), controlador.signal), false);
  assert.equal(casaSalva, null);
  assert.equal(sessao.getState().casaAtiva, null);
});

test("logout limpa a preferência mesmo quando a gravação da seleção já estava em andamento", async () => {
  let liberar;
  let iniciou;
  const inicio = new Promise((resolve) => {
    iniciou = resolve;
  });
  salvarCasa = async (id) => {
    iniciou();
    await new Promise((resolve) => {
      liberar = resolve;
    });
    casaSalva = id;
  };
  const escolha = selecionarCasa(casa("a"));
  await inicio;
  const logout = encerrarSessao();
  liberar();
  await Promise.all([escolha, logout]);
  assert.equal(casaSalva, null);
  assert.equal(tokenSalvo, null);
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(sessao.getState().casaPreferidaId, null);
});

test("um novo login não herda a casa da sessão anterior nem aceita seleção enfileirada dela", async () => {
  await selecionarCasa(casa("a"));
  const login = salvarSessao("nova-sessao");
  const atrasada = selecionarCasa(casa("b"));
  await login;
  assert.equal(await atrasada, false);
  assert.equal(casaSalva, null);
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(sessao.getState().casaPreferidaId, null);
});

test("sessão expirada apaga a casa ativa e a seleção persistida", async () => {
  await selecionarCasa(casa("a"));
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ detail: "Sessão expirada" }),
  });
  await assert.rejects(requisitar("/casas/"), /Sessão expirada/);
  assert.equal(sessao.getState().token, null);
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(casaSalva, null);
});

test("cria casa autenticada enviando só nome e endereço, com administrador definido pelo backend", async () => {
  const sinal = new AbortController().signal;
  const criada = { ...casa("nova"), fk_usuario_id: "usuario-autenticado" };
  let pedido;
  globalThis.fetch = async (url, opcoes) => {
    pedido = { url, opcoes };
    return { ...resposta(criada), status: 201 };
  };
  const resultado = await criarCasa(
    {
      nome: "  Casa nova  ",
      endereco: "  Rua das Flores, 10  ",
      fk_usuario_id: "nao-deve-ser-enviado",
    },
    sinal,
  );
  assert.equal(pedido.url, "http://api.test/casas/");
  assert.equal(pedido.opcoes.method, "POST");
  assert.equal(pedido.opcoes.headers.Authorization, "Bearer sessao-teste");
  assert.equal(pedido.opcoes.signal, sinal);
  assert.deepEqual(JSON.parse(pedido.opcoes.body), {
    nome: "Casa nova",
    endereco: "Rua das Flores, 10",
  });
  assert.deepEqual(resultado, criada);
});

test("validação 422 preserva os campos e mensagens sem reter o conteúdo enviado no erro", async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 422,
    json: async () => ({
      detail: [
        {
          loc: ["body", "nome"],
          msg: "Nome inválido.",
          input: "valor-enviado",
        },
        { loc: ["body", "endereco"], msg: "Endereço inválido." },
        { loc: ["body"], msg: "Confira os dados da casa." },
      ],
    }),
  });
  await assert.rejects(criarCasa({ nome: "Casa", endereco: "Rua" }), (erro) => {
    assert.ok(erro instanceof ErroApi);
    assert.equal(erro.status, 422);
    assert.deepEqual(erro.validacoes, [
      { loc: ["body", "nome"], msg: "Nome inválido." },
      { loc: ["body", "endereco"], msg: "Endereço inválido." },
      { loc: ["body"], msg: "Confira os dados da casa." },
    ]);
    assert.equal(
      erro.message,
      "Nome inválido. Endereço inválido. Confira os dados da casa.",
    );
    return true;
  });
});

test("erro geral de criação mantém a mensagem do backend e permite outra tentativa", async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    json: async () => ({ detail: "Erro ao vincular o proprietário à casa." }),
  });
  await assert.rejects(criarCasa({ nome: "Casa", endereco: "Rua" }), (erro) => {
    assert.equal(erro.message, "Erro ao vincular o proprietário à casa.");
    assert.deepEqual(erro.validacoes, []);
    return true;
  });
  assert.equal(sessao.getState().casaAtiva, null);
  globalThis.fetch = async () => resposta(casa("nova"));
  assert.deepEqual(
    await criarCasa({ nome: "Casa", endereco: "Rua" }),
    casa("nova"),
  );
});

test("entrada envia só o convite no corpo e usa a sessão para identificar o morador", async () => {
  const sinal = new AbortController().signal;
  const destino = { ...casa("compartilhada"), fk_usuario_id: "administrador" };
  let pedido;
  globalThis.fetch = async (url, opcoes) => {
    pedido = { url, opcoes };
    return resposta(destino);
  };
  const resultado = await entrarCasa("  convite-simulado.assinatura\n", sinal);
  assert.equal(pedido.url, "http://api.test/casas/entrar");
  assert.equal(pedido.opcoes.method, "POST");
  assert.equal(pedido.opcoes.headers.Authorization, "Bearer sessao-teste");
  assert.equal(pedido.opcoes.signal, sinal);
  assert.deepEqual(JSON.parse(pedido.opcoes.body), {
    convite: "convite-simulado.assinatura",
  });
  assert.deepEqual(resultado, destino);
  assert.equal(casaSalva, null);
});

for (const [status, mensagem] of [
  [400, "Convite inválido ou expirado."],
  [404, "Casa não encontrada."],
  [409, "O vínculo mudou. Tente novamente."],
  [503, "Serviço de convites indisponível."],
]) {
  test(`falha ${status} ao aceitar convite preserva a sessão e não seleciona a casa`, async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status,
      json: async () => ({ detail: mensagem }),
    });
    await assert.rejects(entrarCasa("convite-simulado.assinatura"), (erro) => {
      assert.ok(erro instanceof ErroApi);
      assert.equal(erro.status, status);
      assert.equal(erro.message, mensagem);
      return true;
    });
    assert.equal(sessao.getState().token, "sessao-teste");
    assert.equal(sessao.getState().casaAtiva, null);
    assert.equal(casaSalva, null);
  });
}

test("validação do convite preserva a mensagem por campo sem incluir o convite nos detalhes do erro", async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 422,
    json: async () => ({
      detail: [
        {
          loc: ["body", "convite"],
          msg: "Informe um convite válido.",
          input: "convite-simulado",
        },
      ],
    }),
  });
  await assert.rejects(entrarCasa("convite-simulado"), (erro) => {
    assert.deepEqual(erro.validacoes, [
      { loc: ["body", "convite"], msg: "Informe um convite válido." },
    ]);
    return true;
  });
});

test("sessão expirada durante a entrada limpa a preferência anterior", async () => {
  await selecionarCasa(casa("anterior"));
  trocarCasa();
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ detail: "Sessão expirada." }),
  });
  await assert.rejects(
    entrarCasa("convite-simulado.assinatura"),
    /Sessão expirada/,
  );
  assert.equal(sessao.getState().token, null);
  assert.equal(sessao.getState().casaPreferidaId, null);
  assert.equal(casaSalva, null);
});

test("falha de conexão na entrada permite tentar novamente e abrir a casa retornada", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Sem conexão");
  };
  await assert.rejects(
    entrarCasa("convite-simulado.assinatura"),
    /Sem conexão/,
  );
  assert.equal(sessao.getState().casaAtiva, null);
  globalThis.fetch = async () => resposta(casa("destino"));
  await selecionarCasa(await entrarCasa("convite-simulado.assinatura"));
  assert.equal(sessao.getState().casaAtiva.id, "destino");
  assert.equal(casaSalva, "destino");
});

test("saída envia DELETE sem corpo com a sessão e limpa apenas a casa após 204", async () => {
  const sinal = new AbortController().signal;
  await selecionarCasa(casa("compartilhada"));
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, "http://api.test/casas/compartilhada/sair");
    assert.equal(opcoes.method, "DELETE");
    assert.equal(opcoes.headers.Authorization, "Bearer sessao-teste");
    assert.equal(opcoes.body, undefined);
    assert.equal(opcoes.signal, sinal);
    return { ok: true, status: 204 };
  };

  assert.equal(await sairDaCasa("compartilhada", sinal), undefined);
  await limparCasaAposSaida("compartilhada", "sessao-teste");
  assert.equal(sessao.getState().token, "sessao-teste");
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(sessao.getState().casaPreferidaId, null);
  assert.equal(casaSalva, null);
});

test("409 na saída mantém casa e preferência para permitir corrigir tarefas", async () => {
  await selecionarCasa(casa("compartilhada"));
  globalThis.fetch = async () => ({
    ok: false,
    status: 409,
    json: async () => ({
      detail: "O morador possui tarefas abertas nesta casa.",
    }),
  });
  await assert.rejects(sairDaCasa("compartilhada"), (erro) => {
    assert.ok(erro instanceof ErroApi);
    assert.equal(erro.status, 409);
    assert.equal(erro.message, "O morador possui tarefas abertas nesta casa.");
    return true;
  });
  assert.equal(sessao.getState().casaAtiva.id, "compartilhada");
  assert.equal(sessao.getState().casaPreferidaId, "compartilhada");
  assert.equal(casaSalva, "compartilhada");
});

test("404 na saída permite limpar um acesso que já não existe", async () => {
  await selecionarCasa(casa("compartilhada"));
  globalThis.fetch = async () => ({
    ok: false,
    status: 404,
    json: async () => ({ detail: "Vínculo não encontrado ou já deletado." }),
  });
  await assert.rejects(
    sairDaCasa("compartilhada"),
    (erro) => erro.status === 404,
  );
  await limparCasaAposSaida("compartilhada", "sessao-teste");
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(casaSalva, null);
});

test("falha de conexão na saída mantém acesso local e permite nova tentativa", async () => {
  await selecionarCasa(casa("compartilhada"));
  globalThis.fetch = async () => {
    throw new TypeError("Sem conexão");
  };
  await assert.rejects(sairDaCasa("compartilhada"), /Sem conexão/);
  assert.equal(sessao.getState().casaAtiva.id, "compartilhada");
  assert.equal(casaSalva, "compartilhada");
  globalThis.fetch = async () => ({ ok: true, status: 204 });
  await sairDaCasa("compartilhada");
  await limparCasaAposSaida("compartilhada", "sessao-teste");
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(casaSalva, null);
});

test("saída atrasada não limpa a casa de outra sessão", async () => {
  await selecionarCasa(casa("compartilhada"));
  await salvarSessao("nova-sessao");
  await selecionarCasa(casa("nova"));
  await limparCasaAposSaida("compartilhada", "sessao-teste");
  assert.equal(sessao.getState().token, "nova-sessao");
  assert.equal(sessao.getState().casaAtiva.id, "nova");
  assert.equal(casaSalva, "nova");
});

test("trocar de casa mantém a lista aberta mesmo com preferência salva", async () => {
  await selecionarCasa(casa("a"));
  trocarCasa();
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(sessao.getState().restaurarCasa, false);
  assert.equal(sessao.getState().casaPreferidaId, "a");
  await salvarSessao("nova-sessao");
  assert.equal(sessao.getState().restaurarCasa, true);
  assert.equal(sessao.getState().casaPreferidaId, null);
});

test("reabrir a sessão permite restaurar a preferência após consultar as casas", async () => {
  await selecionarCasa(casa("a"));
  trocarCasa();
  await restaurarSessao();
  assert.equal(sessao.getState().restaurarCasa, true);
  assert.equal(sessao.getState().casaAtiva, null);
  assert.equal(sessao.getState().casaPreferidaId, "a");
});

test("convite pendente persiste após restaurar e fazer login até ser limpo", async () => {
  conviteSalvo = null;
  const normalizado = await definirConvitePendente(
    "https://tetojusto.app/convite?codigo=ab12cd34",
  );
  assert.equal(normalizado, "AB12-CD34");
  assert.equal(conviteSalvo, "AB12-CD34");
  assert.equal(sessao.getState().convitePendente, "AB12-CD34");

  await restaurarSessao();
  assert.equal(sessao.getState().convitePendente, "AB12-CD34");

  await salvarSessao("sessao-nova");
  assert.equal(sessao.getState().convitePendente, "AB12-CD34");

  await limparConvitePendente();
  assert.equal(conviteSalvo, null);
  assert.equal(sessao.getState().convitePendente, null);
});

test("entrarCasa extrai e normaliza código enviado dentro de URL de convite", async () => {
  const recebida = casa("convidada");
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, "http://api.test/casas/entrar");
    assert.deepEqual(JSON.parse(opcoes.body), { convite: "AB12-CD34" });
    return resposta(recebida);
  };
  const resultado = await entrarCasa(
    "https://tetojusto.app/convite?codigo=ab12-cd34",
  );
  assert.deepEqual(resultado, recebida);
});
