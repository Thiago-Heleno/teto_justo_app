import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);
const flatten = (style) =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const codigo = ts.transpileModule(
  readFileSync(new URL("../src/app/(app)/index.tsx", import.meta.url), "utf8"),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
    },
  },
).outputText;

function renderizar(width, fontScale = 1, administrador = false) {
  let estado = 0;
  const valores = [
    undefined,
    undefined,
    "morador",
    false,
    0,
    false,
    false,
    false,
    false,
  ];
  const mocks = {
    react: {
      ...React,
      useCallback: (fn) => fn,
      useRef: (current) => ({ current }),
      useState: () => [valores[estado++], () => {}],
    },
    "react-native": {
      Modal: "Modal",
      ScrollView: "ScrollView",
      Text: "Text",
      View: "View",
      StyleSheet: { create: (styles) => styles, flatten },
      useWindowDimensions: () => ({ width, fontScale }),
    },
    "expo-router": { Link: "Link", useFocusEffect: () => {} },
    "expo-image": { Image: "Image" },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    zustand: {
      useStore: () => ({
        id: "casa",
        fk_usuario_id: administrador ? "morador" : "criador",
      }),
    },
    "lucide-react-native": new Proxy({}, { get: (_, nome) => String(nome) }),
    "@/components/motion-pressable": { MotionPressable: "Button" },
    "@/components/convidar-morador": { ConvidarMorador: "ConvidarMorador" },
    "@/components/detalhes-casa": { DetalhesCasa: "DetalhesCasa" },
    "@/components/moradores-casa": { MoradoresCasa: "MoradoresCasa" },
    "@/constants/theme": {
      Caldera: {},
      Spacing: { two: 8, three: 16, four: 24, five: 32, six: 64 },
    },
    "@/services/api": {},
    "@/services/autenticacao-api": {},
    "@/services/casas-api": {},
    "@/services/sessao-store": {},
    "@/services/tarefas-api": {},
    "@/utils/foto": {},
  };
  const modulo = { exports: {} };
  runInNewContext(codigo, {
    exports: modulo.exports,
    require: (nome) => mocks[nome] ?? require(nome),
  });
  const elementos = [];
  function visitar(elemento) {
    if (!React.isValidElement(elemento)) return;
    elementos.push(elemento);
    React.Children.forEach(elemento.props.children, visitar);
  }
  visitar(modulo.exports.default());
  const grupos = elementos.filter((elemento) =>
    React.Children.toArray(elemento.props.children).some(
      (filho) =>
        filho.props?.href === "/tarefas" ||
        filho.props?.children?.some?.(
          (neto) => neto?.props?.children === "Trocar de casa",
        ),
    ),
  );
  return grupos
    .flatMap((grupo) => React.Children.toArray(grupo.props.children))
    .map((elemento) =>
      elemento.type === "Link" ? elemento.props.children : elemento,
    );
}

for (const [width, fontScale] of [
  [320, 1],
  [390, 1],
  [599, 1],
  [700, 1.5],
]) {
  test(`acoes da Home ocupam a linha em tela ${width} com fonte ${fontScale}`, () => {
    const botoes = renderizar(width, fontScale).filter(
      (item) => item.type === "Button",
    );
    assert.equal(botoes.length, 7);
    for (const botao of botoes) {
      const style = flatten(botao.props.style);
      assert.equal(style.flexBasis, "100%");
      assert.equal(style.flexGrow, 1);
    }
  });
}

test("acoes da Home dividem duas colunas iguais e expandem a ultima acao sozinha", () => {
  const botoes = renderizar(600).filter((item) => item.type === "Button");
  for (const botao of botoes) {
    const style = flatten(botao.props.style);
    assert.equal(style.flexBasis, "45%");
    assert.equal(style.flexGrow, 1);
    assert.equal(style.alignSelf, "stretch");
  }
});

test("convite do administrador recebe a mesma largura das outras acoes", () => {
  const convite = renderizar(390, 1, true).find(
    (item) => item.type === "ConvidarMorador",
  );
  assert.equal(flatten(convite.props.estiloBotao).flexBasis, "100%");
});
