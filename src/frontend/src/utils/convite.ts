export function normalizarCodigoConvite(valor: string): string {
  const texto = valor.trim();
  if (!texto) return "";
  if (texto.includes(".")) return texto;

  const limpo = texto.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (limpo.length === 8) {
    return `${limpo.slice(0, 4)}-${limpo.slice(4)}`;
  }

  return texto.toUpperCase();
}

export function extrairCodigoConvite(valor: string): string {
  const texto = valor.trim();
  if (!texto) return "";

  if (
    texto.startsWith("http://") ||
    texto.startsWith("https://") ||
    texto.startsWith("/") ||
    texto.includes("?codigo=") ||
    texto.includes("?convite=")
  ) {
    try {
      const url = new URL(texto, "https://tetojusto.local");
      const parametro =
        url.searchParams.get("codigo") ?? url.searchParams.get("convite");
      if (parametro?.trim()) {
        return normalizarCodigoConvite(parametro);
      }
    } catch {
      // Caso não seja uma URL válida, segue tratando como código direto.
    }
  }

  return normalizarCodigoConvite(texto);
}

export function montarLinkConvite(
  codigo: string,
  linkApi?: string | null,
): string {
  const linkLimpo = linkApi?.trim();
  if (linkLimpo) return linkLimpo;

  const codigoNormalizado = normalizarCodigoConvite(codigo);
  const baseEnv =
    typeof process !== "undefined"
      ? process.env?.EXPO_PUBLIC_WEB_URL?.trim().replace(/\/+$/, "")
      : undefined;
  const originLocation =
    typeof globalThis.location?.origin === "string" &&
    globalThis.location.origin !== "null"
      ? globalThis.location.origin.replace(/\/+$/, "")
      : "";
  const base = baseEnv || originLocation;
  const caminho = `/convite?codigo=${encodeURIComponent(codigoNormalizado)}`;

  return base ? `${base}${caminho}` : caminho;
}
