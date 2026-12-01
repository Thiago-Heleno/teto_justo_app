import { expect, test } from "@playwright/test";

import { limparSobras, nomeDoUsuario, nomeE2E } from "./support/api";

test.afterEach(limparSobras);

test("criar tarefa sem preencher mostra os erros do formulário", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Criar", exact: true }).click();
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  await expect(page.getByText("Informe o nome da tarefa.")).toBeVisible();
  await expect(page.getByText("Selecione um peso de 1 a 3.")).toBeVisible();
  await expect(page.getByText("Selecione um responsável.")).toBeVisible();
});

test("criar, finalizar a tarefa e ver o ponto na pontuação", async ({
  page,
}) => {
  const nome = nomeE2E("tarefa");
  const eu = await nomeDoUsuario();

  await page.goto("/");
  await page.getByRole("link", { name: "Criar", exact: true }).click();
  await page.getByLabel("Nome da tarefa, obrigatório").fill(nome);
  await page.getByRole("radio", { name: "Peso 1", exact: true }).click();
  await page.getByRole("radio", { name: "1 dia", exact: true }).click();
  await page
    .getByRole("radio", { name: "1 dia de tolerância", exact: true })
    .click();
  await page.getByRole("radio", { name: "Intervalo", exact: true }).click();
  await page.getByRole("radio", { name: eu, exact: true }).click();
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(
    page.getByRole("heading", { name: "TAREFA CRIADA!" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Tarefas", exact: true }).click();
  await page.getByRole("button", { name: `Ver detalhes de ${nome}` }).click();
  await page.getByRole("button", { name: "Finalizar tarefa" }).click();
  await expect(page.getByText("TAREFA CONCLUÍDA")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  await page.getByRole("link", { name: "Pontuação", exact: true }).click();
  await expect(
    page.getByRole("button", { name: `Ver detalhes de ${nome}` }),
  ).toBeVisible();
});
