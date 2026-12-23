import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const codigo = readFileSync(
  new URL("../app.config.js", import.meta.url),
  "utf8",
);

function firebaseResolvido(env, arquivoExiste) {
  const module = { exports: undefined };
  runInNewContext(codigo, {
    module,
    __dirname: ".",
    process: { env },
    require: (nome) =>
      nome === "fs"
        ? { existsSync: () => arquivoExiste }
        : { join: (...partes) => partes.join("/") },
  });
  return module.exports({ config: { android: {} } }).android.googleServicesFile;
}

// CI e EAS precisam resolver o mesmo caminho, senão o fingerprint diverge.
test("config do Firebase usa o caminho fixo quando o arquivo existe", () => {
  assert.equal(
    firebaseResolvido({ GOOGLE_SERVICES_JSON: "/eas/segredo" }, true),
    "./google-services.json",
  );
});

test("sem o arquivo local, config usa o caminho da variável", () => {
  assert.equal(
    firebaseResolvido({ GOOGLE_SERVICES_JSON: "/tmp/g.json" }, false),
    "/tmp/g.json",
  );
  assert.equal(firebaseResolvido({}, false), undefined);
});
