import { expect, type Page } from "@playwright/test";

function escaparRegex(texto: string) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Depois do login: escolhe a casa de teste, se houver seleção, e espera o Início. */
export async function entrarNaCasa(page: Page) {
  const inicio = page.getByRole("heading", { name: "DIA A DIA DA CASA" });
  const selecao = page.getByRole("heading", { name: "ESCOLHA SUA CASA" });
  await expect(inicio.or(selecao)).toBeVisible();

  if (await selecao.isVisible()) {
    const nome = process.env.E2E_CASA_NOME;
    const padrao = nome
      ? // O nome vem do .env local e é escapado por escaparRegex.
        // eslint-disable-next-line security/detect-non-literal-regexp
        new RegExp(`^Entrar na casa ${escaparRegex(nome)},`)
      : /^Entrar na casa /;
    const casas = page.getByRole("button", { name: padrao });
    if (!nome) {
      await expect(
        casas,
        "A conta tem mais de uma casa: defina E2E_CASA_NOME em e2e/.env.e2e.",
      ).toHaveCount(1);
    }
    await casas.first().click();
  }

  await expect(inicio).toBeVisible();
}
