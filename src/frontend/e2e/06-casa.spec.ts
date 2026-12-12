import { expect, test } from "@playwright/test";

import { abrirApi, nomeE2E } from "./support/api";

test("Convidar morador gera o convite da casa", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Convidar morador" }).click();

  await expect(
    page.getByRole("heading", { name: /^Convite para / }),
  ).toBeVisible();
  await expect(page.getByLabel("Link de convite gerado")).toHaveValue(/\S+/);
  await expect(page.getByLabel("Código curto do convite")).toHaveValue(/\S+/);
});

test("editar o endereço da casa salva e o valor original é restaurado", async ({
  page,
}) => {
  const api = await abrirApi();
  try {
    const original = await api.get<{ endereco: string }>(
      `/casas/${api.casaId}`,
    );
    try {
      await page.goto("/");
      await page.getByRole("link", { name: "Gerenciar casa" }).click();
      await page.getByRole("button", { name: "Editar casa" }).click();
      await page.getByLabel("Endereço da casa").fill(nomeE2E("endereco"));
      await page.getByRole("button", { name: "Salvar casa" }).click();
      await expect(page.getByText("Casa atualizada.")).toBeVisible();
    } finally {
      await api.patch(`/casas/${api.casaId}`, { endereco: original.endereco });
    }

    const restaurada = await api.get<{ endereco: string }>(
      `/casas/${api.casaId}`,
    );
    expect(restaurada.endereco).toBe(original.endereco);
  } finally {
    await api.dispose();
  }
});

test("o placar carrega em todos os períodos do desempenho", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Pontuação", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "PLACAR DA CASA" }),
  ).toBeVisible();

  for (const periodo of ["Semana", "Mês", "Ano", "Acumulado"]) {
    await page.getByRole("button", { name: periodo, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "PLACAR DA CASA" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "NÃO FOI POSSÍVEL ATUALIZAR" }),
    ).toHaveCount(0);
  }
});
