import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";

const chamadas = [];

mock.module("react-native", { namedExports: { Platform: { OS: "web" } } });
mock.module("expo-constants", { defaultExport: { expoConfig: {} } });
mock.module("expo-notifications", { namedExports: {} });
mock.module("expo-secure-store", { namedExports: {} });
mock.module("expo-router", { namedExports: { router: {} } });
mock.module("../src/services/api.ts", {
  namedExports: { requisitar: async () => {} },
});
mock.module("../src/services/casas-api.ts", {
  namedExports: { listarCasas: async () => [] },
});
mock.module("../src/services/sessao-store.ts", {
  namedExports: {
    sessao: { getState: () => ({}) },
    selecionarCasa: async () => true,
  },
});
mock.module("../src/services/web-push.web.ts", {
  namedExports: {
    ativarWebPush: async () => (chamadas.push("ativar"), true),
    removerWebPush: async () => void chamadas.push("remover"),
    webPushAtivo: async () => (chamadas.push("ativo"), true),
  },
});

const {
  ativarNotificacoes,
  notificacoesAtivas,
  removerNotificacoesDoDispositivo,
} = await import("../src/services/notificacoes.ts");
const {
  deveExibirPromptNotificacoesPwa,
  deveSincronizarWebPushSilenciosamente,
  dispensarPromptNotificacoesPwa,
  estaEmPwaInstalado,
  permissaoNotificacaoWeb,
} = await import("../src/utils/notificacoes-pwa.ts");

const globaisOriginais = {
  window: Object.getOwnPropertyDescriptor(globalThis, "window"),
  navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  Notification: Object.getOwnPropertyDescriptor(globalThis, "Notification"),
  localStorage: Object.getOwnPropertyDescriptor(globalThis, "localStorage"),
};

afterEach(() => {
  for (const [chave, desc] of Object.entries(globaisOriginais)) {
    if (desc) Object.defineProperty(globalThis, chave, desc);
    else delete globalThis[chave];
  }
});

function configurarAmbientePwa({
  standaloneIos = false,
  displayModeStandalone = false,
  permission = "default",
  comSuportePush = true,
  armazenamentoInicial = {},
} = {}) {
  const store = new Map(Object.entries(armazenamentoInicial));
  const localStorageMock = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k),
  };
  const navigatorMock = {
    standalone: standaloneIos,
    ...(comSuportePush ? { serviceWorker: {} } : {}),
  };
  const windowMock = {
    navigator: navigatorMock,
    matchMedia: (query) => ({
      matches: query === "(display-mode: standalone)" && displayModeStandalone,
    }),
    ...(comSuportePush ? { PushManager: function PushManager() {} } : {}),
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: localStorageMock,
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: navigatorMock,
  });
  if (comSuportePush) {
    Object.defineProperty(globalThis, "Notification", {
      configurable: true,
      value: { permission },
    });
    windowMock.Notification = globalThis.Notification;
  } else {
    delete globalThis.Notification;
  }
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: windowMock,
  });
  return store;
}

test("na web, as notificações usam a implementação de Web Push", async () => {
  assert.equal(await ativarNotificacoes(), true);
  assert.equal(await notificacoesAtivas(), true);
  await removerNotificacoesDoDispositivo();

  assert.deepEqual(chamadas, ["ativar", "ativo", "remover"]);
});

test("detecta PWA instalado via display-mode standalone ou navigator.standalone do iOS", () => {
  configurarAmbientePwa({ standaloneIos: false, displayModeStandalone: false });
  assert.equal(estaEmPwaInstalado(), false);

  configurarAmbientePwa({ standaloneIos: true, displayModeStandalone: false });
  assert.equal(estaEmPwaInstalado(), true);

  configurarAmbientePwa({ standaloneIos: false, displayModeStandalone: true });
  assert.equal(estaEmPwaInstalado(), true);
});

test("permissaoNotificacaoWeb retorna unsupported sem APIs ou o status atual de Notification", () => {
  configurarAmbientePwa({ comSuportePush: false });
  assert.equal(permissaoNotificacaoWeb(), "unsupported");

  configurarAmbientePwa({ permission: "default" });
  assert.equal(permissaoNotificacaoWeb(), "default");

  configurarAmbientePwa({ permission: "denied" });
  assert.equal(permissaoNotificacaoWeb(), "denied");
});

test("deveExibirPromptNotificacoesPwa exibe apenas em PWA instalado com permissão default e não dispensado", () => {
  configurarAmbientePwa({
    displayModeStandalone: true,
    permission: "default",
  });
  assert.equal(deveExibirPromptNotificacoesPwa(), true);
  assert.equal(deveExibirPromptNotificacoesPwa({ configurado: false }), false);

  dispensarPromptNotificacoesPwa();
  assert.equal(deveExibirPromptNotificacoesPwa(), false);

  configurarAmbientePwa({
    displayModeStandalone: false,
    permission: "default",
  });
  assert.equal(deveExibirPromptNotificacoesPwa(), false);

  configurarAmbientePwa({
    displayModeStandalone: true,
    permission: "denied",
  });
  assert.equal(deveExibirPromptNotificacoesPwa(), false);
});

test("deveSincronizarWebPushSilenciosamente identifica permissão granted sem token salvo no PWA", () => {
  configurarAmbientePwa({
    standaloneIos: true,
    permission: "granted",
  });
  assert.equal(deveSincronizarWebPushSilenciosamente(null), true);
  assert.equal(deveSincronizarWebPushSilenciosamente("token-salvo"), false);

  configurarAmbientePwa({
    standaloneIos: true,
    permission: "default",
  });
  assert.equal(deveSincronizarWebPushSilenciosamente(null), false);
});
