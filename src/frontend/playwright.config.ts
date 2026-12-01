import { defineConfig, devices } from "@playwright/test";

try {
  process.loadEnvFile("e2e/.env.e2e");
} catch {
  // Sem arquivo local: as variáveis podem vir do ambiente do terminal.
}

const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) {
  throw new Error(
    "Defina E2E_BASE_URL (URL do frontend publicado) em e2e/.env.e2e ou no terminal. Veja e2e/.env.e2e.example.",
  );
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    actionTimeout: 30_000,
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "sem-sessao",
      testMatch: /0[01]-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "com-sessao",
      testIgnore: /0[01]-.*\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: "e2e/.auth/estado.json",
      },
    },
  ],
});
