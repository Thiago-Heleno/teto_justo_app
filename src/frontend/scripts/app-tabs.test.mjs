import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const Caldera = {
  limestone: "#f7f6f2",
  ember: "#fc5000",
  obsidian: "#070607",
};
const NativeTabs = Object.assign(() => null, {
  Trigger: Object.assign(() => null, {
    Label: () => null,
    Icon: () => null,
  }),
});
const codigo = ts.transpileModule(
  readFileSync(
    new URL("../src/components/app-tabs.tsx", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
    },
  },
).outputText;
const modulo = { exports: {} };
const mocks = {
  "expo-router/unstable-native-tabs": { NativeTabs },
  "@/constants/theme": { Caldera, BodyFont: {} },
};
runInNewContext(codigo, {
  exports: modulo.exports,
  require: (nome) => mocks[nome] ?? require(nome),
});

for (const estado of ["default", "selected"]) {
  test(`abas nativas ${estado}: icones e textos usam cor escura explicita`, () => {
    const { props } = modulo.exports.default();
    assert.equal(props.backgroundColor, Caldera.limestone);
    assert.equal(props.indicatorColor, Caldera.ember);
    assert.equal(props.iconColor?.[estado], Caldera.obsidian);
    assert.equal(props.labelStyle?.[estado]?.color, Caldera.obsidian);
  });
}
