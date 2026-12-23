import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);

function carregar(caminho, mocks) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL(caminho, import.meta.url), "utf8"),
    {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
      },
    },
  );
  const modulo = { exports: {} };
  runInNewContext(outputText, {
    exports: modulo.exports,
    AbortController,
    Error,
    TypeError,
    require: (nome) => mocks[nome] ?? require(nome),
  });
  return modulo.exports;
}

const componentes = (...nomes) =>
  Object.fromEntries(nomes.map((nome) => [nome, nome]));

function procurar(no, condicao) {
  if (Array.isArray(no))
    return no.map((filho) => procurar(filho, condicao)).find(Boolean);
  if (!no?.props) return undefined;
  return condicao(no) ? no : procurar(no.props.children, condicao);
}

test("morador que não é administrador sai da casa pela tela de gerenciar", async () => {
  const estados = [];
  const refs = [];
  let posicao = 0;
  let posicaoRef = 0;
  let aoFocar;
  const react = {
    useState(inicial) {
      const i = posicao++;
      if (!(i in estados)) estados[i] = inicial;
      return [
        estados[i],
        (valor) => {
          estados[i] = typeof valor === "function" ? valor(estados[i]) : valor;
        },
      ];
    },
    useRef: (inicial) => (refs[posicaoRef++] ??= { current: inicial }),
    useCallback: (fn) => fn,
  };

  const casa = { id: "casa-1", nome: "Casa", fk_usuario_id: "admin" };
  const sessao = { getState: () => ({ token: "t", casaAtiva: casa }) };
  const saidas = [];
  const api = {
    carregarCasa: async () => casa,
    sairDaCasa: async (id) => void saidas.push(id),
  };
  const comum = {
    react,
    zustand: { useStore: () => sessao.getState() },
    "@/services/api": { ErroApi: class extends Error {} },
    "@/services/casas-api": api,
    "@/services/sessao-store": { sessao, limparCasaAposSaida: async () => {} },
    "@/services/tarefas-api": {
      carregarUsuarioAtual: async () => ({ id: "morador" }),
    },
  };
  const hook = carregar("../src/hooks/use-gerenciamento-casa.ts", {
    ...comum,
    "expo-router": { useFocusEffect: (efeito) => (aoFocar = efeito) },
  });
  const tela = carregar("../src/app/gerenciar-casa.tsx", {
    ...comum,
    "@/hooks/use-gerenciamento-casa": hook,
    "expo-router": { useRouter: () => ({}) },
    "react-native": {
      ...componentes("ActivityIndicator", "Modal", "Text", "TextInput", "View"),
      StyleSheet: { create: (estilos) => estilos },
      useWindowDimensions: () => ({ width: 400 }),
    },
    "lucide-react-native": {},
    "react-native-safe-area-context": componentes("SafeAreaView"),
    "@/components/avatar": componentes("Avatar"),
    "@/components/botao-voltar": componentes("BotaoVoltar"),
    "@/components/moradores-casa": componentes("MoradoresCasa"),
    "@/components/detalhes-casa": componentes("DetalhesCasa"),
    "@/components/motion-pressable": componentes("MotionPressable"),
    "@/components/scroll-atualizavel": componentes("ScrollAtualizavel"),
    "@/components/seletor-politica-reclamacao": componentes(
      "SeletorPoliticaReclamacao",
    ),
    "@/components/gerenciamento-ui": {
      ...componentes("Acao", "ConfirmarAcao"),
      styles: {},
    },
    "@/constants/theme": { BodyFont: {}, Caldera: {}, Spacing: {} },
    "@/utils/selecionar-foto": {},
  }).default;

  const renderizar = () => {
    posicao = 0;
    posicaoRef = 0;
    return tela();
  };
  const esperar = () => new Promise((resolve) => setImmediate(resolve));

  renderizar();
  aoFocar();
  await esperar();
  procurar(
    renderizar(),
    (no) => no.props.texto === "Sair desta casa",
  ).props.onPress();
  procurar(
    renderizar(),
    (no) => no.type === "ConfirmarAcao",
  ).props.onConfirmar();
  await esperar();

  assert.deepEqual(saidas, ["casa-1"]);
});
