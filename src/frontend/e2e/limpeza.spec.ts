import { expect, test } from "@playwright/test";

import { abrirApi, nomeE2E, varrerSobras } from "./support/api";

test("a varredura apaga lista e regra de teste e preserva o resto", async () => {
  const api = await abrirApi();
  try {
    const listaE2E = await api.post<{ id: string }>("/lista/", {
      nome: nomeE2E("limpeza"),
      fk_casa_id: api.casaId,
    });
    const regraE2E = await api.post<{ id: string }>("/regras-casa/", {
      fk_casa_id: api.casaId,
      titulo: nomeE2E("regra-limpeza"),
      valor_multa_centavos: 100,
    });
    const listaReal = await api.post<{ id: string }>("/lista/", {
      nome: "Lista-sem-prefixo-e2e",
      fk_casa_id: api.casaId,
    });

    await varrerSobras(api);

    const listas = await api.get<{ id: string }[]>(`/lista/casa/${api.casaId}`);
    const regras = await api.get<{ id: string }[]>(
      `/regras-casa/casa/${api.casaId}`,
    );
    expect(listas.map((l) => l.id)).not.toContain(listaE2E.id);
    expect(regras.map((r) => r.id)).not.toContain(regraE2E.id);
    expect(listas.map((l) => l.id)).toContain(listaReal.id);

    await api.delete(`/lista/${listaReal.id}`);
  } finally {
    await api.dispose();
  }
});
