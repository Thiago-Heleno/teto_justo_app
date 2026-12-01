import { expect, test } from "@playwright/test";

test("abre o app sem sessão e mostra a tela de login", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Entre na sua casa." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Criar conta" })).toBeVisible();
});
