import { expect, test, type Page } from "@playwright/test";

import { entrarNaCasa } from "./support/casa";
import { entrarPelaUI } from "./support/login";

const titulo = (page: Page) =>
  page.getByRole("heading", { name: "Entre na sua casa." });

test("campos vazios mostram o aviso de preenchimento", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();

  await expect(page.getByRole("alert")).toHaveText(
    "Preencha seu e-mail e sua senha.",
  );
});

test("e-mail inexistente com senha errada é recusado", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("E-mail", { exact: true })
    .fill(`e2e-inexistente-${Date.now()}@example.com`);
  await page.getByLabel("Senha", { exact: true }).fill("senha-incorreta-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();

  // A API pode demorar na partida a frio; falha de login não é imediata.
  await expect(page.getByRole("alert")).toHaveText(
    "E-mail ou senha inválidos.",
    { timeout: 30_000 },
  );
  await expect(titulo(page)).toBeVisible();
});

test("a conta de teste entra e chega ao início da casa", async ({ page }) => {
  await entrarPelaUI(page);
  await entrarNaCasa(page);

  await expect(
    page.getByRole("heading", { name: "DIA A DIA DA CASA" }),
  ).toBeVisible();
});

test("sair da conta pelo Perfil volta ao login", async ({ page }) => {
  await entrarPelaUI(page);
  await entrarNaCasa(page);

  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Meu perfil" })).toBeVisible();
  await page.getByRole("button", { name: "Sair da conta" }).click();

  await expect(titulo(page)).toBeVisible();
});

test("abrir uma rota protegida sem sessão mostra o login", async ({ page }) => {
  await page.goto("/tarefas");

  await expect(titulo(page)).toBeVisible();
});
