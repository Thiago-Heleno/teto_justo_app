import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

// Sem fontFamily, Android e iOS caem cada um na própria fonte do sistema.
const raiz = fileURLToPath(new URL("../src/", import.meta.url));
const arquivos = readdirSync(raiz, { recursive: true })
  .filter((nome) => nome.endsWith(".tsx"))
  .map((nome) => {
    const caminho = nome.replaceAll("\\", "/");
    return ts.createSourceFile(
      caminho,
      readFileSync(raiz + caminho, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
  });

const percorrer = (no, visitar) => {
  visitar(no);
  ts.forEachChild(no, (filho) => percorrer(filho, visitar));
};

const chaves = (objeto) =>
  objeto.properties.map((p) => p.name?.getText() ?? "");

function folhasDeEstilo(arquivo) {
  const folhas = new Map();
  percorrer(arquivo, (no) => {
    if (
      ts.isVariableDeclaration(no) &&
      no.initializer?.getText().startsWith("StyleSheet.create(")
    ) {
      folhas.set(
        no.name.getText(),
        new Map(
          no.initializer.arguments[0].properties.map((p) => [
            p.name.getText(),
            p.initializer,
          ]),
        ),
      );
    }
  });
  return folhas;
}

const compartilhados = folhasDeEstilo(
  arquivos.find((a) => a.fileName === "components/gerenciamento-ui.tsx"),
).get("styles");

test("estilos de texto usam as fontes do app, sem fontWeight", () => {
  const erros = [];
  for (const arquivo of arquivos) {
    for (const folha of folhasDeEstilo(arquivo).values()) {
      for (const [nome, estilo] of folha) {
        const props = chaves(estilo);
        const mono = estilo.getText().includes("Fonts.mono");
        if (!mono && props.includes("fontWeight"))
          erros.push(`${arquivo.fileName} ${nome}: fontWeight`);
      }
    }
  }
  assert.deepEqual(erros, []);
});

test("todo Text e TextInput recebe uma fonte do app", () => {
  const erros = [];
  for (const arquivo of arquivos) {
    // ThemedText escolhe a fonte por `type`; os estilos dele já têm fontFamily.
    if (arquivo.fileName === "components/themed-text.tsx") continue;
    const folhas = folhasDeEstilo(arquivo);
    const importado = arquivo.text.match(
      /\{[^}]*\bstyles(?: as (\w+))?[^}]*\}\s*from "@\/components\/gerenciamento-ui"/,
    );
    if (importado) folhas.set(importado[1] ?? "styles", compartilhados);

    const temFonte = (no) => {
      if (!no) return false;
      if (ts.isArrayLiteralExpression(no)) return no.elements.some(temFonte);
      if (ts.isParenthesizedExpression(no)) return temFonte(no.expression);
      if (ts.isConditionalExpression(no))
        return temFonte(no.whenTrue) && temFonte(no.whenFalse);
      if (ts.isObjectLiteralExpression(no))
        return chaves(no).includes("fontFamily");
      if (ts.isPropertyAccessExpression(no))
        return temFonte(
          folhas.get(no.expression.getText())?.get(no.name.getText()),
        );
      return false;
    };

    percorrer(arquivo, (no) => {
      if (!ts.isJsxOpeningElement(no) && !ts.isJsxSelfClosingElement(no))
        return;
      if (!/^(Animated\.)?(Text|TextInput)$/.test(no.tagName.getText())) return;
      // Text aninhado herda a fonte do Text de fora.
      for (let pai = no.parent.parent; pai; pai = pai.parent) {
        if (
          ts.isJsxElement(pai) &&
          /Text$/.test(pai.openingElement.tagName.getText())
        )
          return;
      }
      const atributo = no.attributes.properties.find(
        (p) => p.name?.getText() === "style",
      );
      if (!temFonte(atributo?.initializer?.expression)) {
        const { line } = arquivo.getLineAndCharacterOfPosition(no.getStart());
        erros.push(
          `${arquivo.fileName}:${line + 1} ${atributo?.initializer?.getText() ?? "sem style"}`,
        );
      }
    });
  }
  assert.deepEqual(erros, []);
});
