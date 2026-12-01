import type { Page } from "@playwright/test";

import { exigir } from "./ambiente";

export async function entrarPelaUI(page: Page) {
  await page.goto("/");
  await page.getByLabel("E-mail", { exact: true }).fill(exigir("E2E_EMAIL"));
  await page.getByLabel("Senha", { exact: true }).fill(exigir("E2E_SENHA"));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}
