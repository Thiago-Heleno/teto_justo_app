import { test as setup } from "@playwright/test";

import { limparSobras } from "../support/api";
import { ARQUIVO_SESSAO } from "../support/ambiente";
import { entrarNaCasa } from "../support/casa";
import { entrarPelaUI } from "../support/login";

setup("entrar uma vez e guardar a sessão", async ({ page }) => {
  await entrarPelaUI(page);
  await entrarNaCasa(page);
  await page.context().storageState({ path: ARQUIVO_SESSAO });
});

setup("apagar sobras de execuções anteriores", limparSobras);
