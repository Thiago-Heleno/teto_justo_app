import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import {
  extrairCodigoConvite,
  montarLinkConvite,
  normalizarCodigoConvite,
} from "../src/utils/convite.ts";

const envOriginal = { ...process.env };
const locationOriginal = Object.getOwnPropertyDescriptor(globalThis, "location");

afterEach(() => {
  process.env = { ...envOriginal };
  if (locationOriginal) {
    Object.defineProperty(globalThis, "location", locationOriginal);
  } else {
    delete globalThis.location;
  }
});

test("normalizarCodigoConvite formata código curto com hífen em maiúsculas", () => {
  assert.equal(normalizarCodigoConvite("ab12cd34"), "AB12-CD34");
  assert.equal(normalizarCodigoConvite(" ab12 cd34 "), "AB12-CD34");
  assert.equal(normalizarCodigoConvite("AB12-CD34"), "AB12-CD34");
});

test("normalizarCodigoConvite preserva token legado assinado com ponto", () => {
  assert.equal(
    normalizarCodigoConvite(" eyJ2IjoxfQ.assinatura_Legada "),
    "eyJ2IjoxfQ.assinatura_Legada",
  );
  assert.equal(normalizarCodigoConvite("   "), "");
});

test("extrairCodigoConvite extrai e normaliza código de URL completa ou relativa", () => {
  assert.equal(
    extrairCodigoConvite("https://tetojusto.com.br/convite?codigo=ab12cd34"),
    "AB12-CD34",
  );
  assert.equal(
    extrairCodigoConvite("https://app.tetojusto.com/convite?convite=XY98-ZW76&utm=1"),
    "XY98-ZW76",
  );
  assert.equal(
    extrairCodigoConvite("/convite?codigo=qr45-st67"),
    "QR45-ST67",
  );
  assert.equal(extrairCodigoConvite("qr45st67"), "QR45-ST67");
  assert.equal(extrairCodigoConvite(""), "");
});

test("montarLinkConvite prioriza link retornado pela API e usa fallback WEB_URL ou origin", () => {
  process.env.EXPO_PUBLIC_WEB_URL = "https://tetojusto.com.br/";
  assert.equal(
    montarLinkConvite("AB12-CD34", " https://custom.tetojusto.com/convite?codigo=AB12-CD34 "),
    "https://custom.tetojusto.com/convite?codigo=AB12-CD34",
  );
  assert.equal(
    montarLinkConvite("ab12cd34", null),
    "https://tetojusto.com.br/convite?codigo=AB12-CD34",
  );

  delete process.env.EXPO_PUBLIC_WEB_URL;
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "https://web.tetojusto.app" },
  });
  assert.equal(
    montarLinkConvite("AB12-CD34"),
    "https://web.tetojusto.app/convite?codigo=AB12-CD34",
  );

  delete globalThis.location;
  assert.equal(montarLinkConvite("AB12-CD34"), "/convite?codigo=AB12-CD34");
});
