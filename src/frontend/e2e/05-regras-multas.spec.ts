import { expect, test, type Page } from "@playwright/test";

import { limparSobras, nomeDoUsuario, nomeE2E } from "./support/api";

test.afterEach(limparSobras);

async function abrirRegras(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Abrir regras e multas" }).click();
  await expect(
    page.getByRole("heading", { name: "REGRAS E MULTAS" }),
  ).toBeVisible();
}

test("regra com valor de multa inválido é recusada", async ({ page }) => {
  await abrirRegras(page);
  await page.getByRole("button", { name: "Nova regra" }).click();
  await page.getByLabel("Título da regra").fill(nomeE2E("regra-invalida"));
  await page.getByLabel("Valor da multa em reais").fill("0");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();

  await expect(page.getByRole("alert")).toContainText(
    "Informe um valor de multa válido maior que zero",
  );
});

test("criar regra, aplicar multa e excluir multa e regra", async ({ page }) => {
  const titulo = nomeE2E("regra");
  const eu = await nomeDoUsuario();

  await abrirRegras(page);
  await page.getByRole("button", { name: "Nova regra" }).click();
  await page.getByLabel("Título da regra").fill(titulo);
  await page.getByLabel("Valor da multa em reais").fill("5,00");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Regra criada.")).toBeVisible();

  await page
    .getByRole("button", { name: `Aplicar multa de ${titulo}` })
    .click();
  await page.getByRole("radio", { name: eu, exact: true }).click();
  await page
    .getByRole("button", { name: "Aplicar multa", exact: true })
    .last()
    .click();
  await expect(page.getByText("Multa aplicada.")).toBeVisible();

  await page.getByRole("button", { name: `Excluir multa de ${eu}` }).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Multa excluída.")).toBeVisible();

  await page.getByRole("button", { name: /^Regras da casa/ }).click();
  await page.getByRole("button", { name: `Excluir ${titulo}` }).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Regra excluída.")).toBeVisible();
});
