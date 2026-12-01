import { expect, test } from "@playwright/test";

import { entrarNaCasa } from "./support/casa";

const abas = [
  { aba: "Criar", titulo: "NOVA TAREFA" },
  { aba: "Tarefas", titulo: "TAREFAS" },
  { aba: "Pontuação", titulo: "PONTUAÇÃO" },
  { aba: "Perfil", titulo: "Meu perfil" },
];

test("o início mostra o painel da casa", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "DIA A DIA DA CASA" }),
  ).toBeVisible();
  await expect(page.getByText("VOCÊ ESTÁ EM")).toBeVisible();
});

for (const { aba, titulo } of abas) {
  test(`a aba ${aba} abre com o título ${titulo}`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: aba, exact: true }).click();

    await expect(
      page.getByRole("heading", { name: titulo }).first(),
    ).toBeVisible();
  });
}

test("Trocar de casa volta à seleção e a casa de teste reabre o início", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Trocar de casa" }).click();
  await expect(
    page.getByRole("heading", { name: "ESCOLHA SUA CASA" }),
  ).toBeVisible();

  await entrarNaCasa(page);
});

test("a casa escolhida continua depois de recarregar a página", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "DIA A DIA DA CASA" }),
  ).toBeVisible();

  await page.reload();

  await expect(
    page.getByRole("heading", { name: "DIA A DIA DA CASA" }),
  ).toBeVisible();
});
