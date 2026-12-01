import { expect, test, type Page } from "@playwright/test";

import { abrirApi, limparSobras, nomeE2E } from "./support/api";

test.afterEach(limparSobras);

async function abrirListas(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Abrir listas de compras" }).click();
  await expect(
    page.getByRole("heading", { name: "LISTAS DE COMPRAS" }),
  ).toBeVisible();
}

test("produto com quantidade inválida é recusado", async ({ page }) => {
  const nomeLista = nomeE2E("lista-invalida");
  const api = await abrirApi();
  try {
    await api.post("/lista/", { nome: nomeLista, fk_casa_id: api.casaId });
  } finally {
    await api.dispose();
  }

  await abrirListas(page);
  await page.getByRole("button", { name: nomeLista, exact: true }).click();
  await page.getByLabel("Nome do produto").fill("Leite");
  await page.getByLabel("Quantidade do produto").fill("0");
  await page.getByRole("button", { name: "Adicionar produto" }).click();

  await expect(page.getByRole("alert")).toHaveText(
    "Informe o nome e uma quantidade inteira maior que zero.",
  );
});

test("criar lista, comprar e excluir produtos e excluir a lista", async ({
  page,
}) => {
  const nomeLista = nomeE2E("lista");

  await abrirListas(page);
  await page.getByRole("button", { name: "Nova lista" }).click();
  await page.getByLabel("Nome da lista").fill(nomeLista);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Lista criada.")).toBeVisible();

  await page.getByLabel("Nome do produto").fill("Arroz");
  await page.getByLabel("Quantidade do produto").fill("2");
  await page.getByRole("button", { name: "Adicionar produto" }).click();
  await expect(page.getByText("Produto adicionado.")).toBeVisible();

  await page.getByRole("checkbox", { name: "Arroz, quantidade 2" }).click();
  await expect(page.getByText("Produto marcado como comprado.")).toBeVisible();

  await page.getByLabel("Nome do produto").fill("Feijão");
  await page.getByRole("button", { name: "Adicionar produto" }).click();
  await expect(page.getByText("Produto adicionado.")).toBeVisible();
  await page.getByRole("button", { name: "Excluir Feijão" }).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Produto excluído.")).toBeVisible();

  await page.getByRole("button", { name: "Excluir lista" }).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Lista excluída.")).toBeVisible();
});
