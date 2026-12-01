export const ARQUIVO_SESSAO = "e2e/.auth/estado.json";

export function exigir(nome: string): string {
  // Roda no Node, não no bundle do Expo: o acesso dinâmico a process.env é seguro aqui.
  // eslint-disable-next-line expo/no-dynamic-env-var, security/detect-object-injection
  const valor = process.env[nome];
  if (!valor) {
    throw new Error(
      `Defina ${nome} em e2e/.env.e2e (veja e2e/.env.e2e.example).`,
    );
  }
  return valor;
}
