export type OpcoesFoto = {
  larguraMaxima?: number;
  alturaMaxima?: number;
  qualidade?: number;
};

export function uriFoto(foto: string): string | null {
  const tipo = foto.startsWith("/9j/")
    ? "image/jpeg"
    : foto.startsWith("iVBORw0KGgo")
      ? "image/png"
      : foto.startsWith("R0lGOD")
        ? "image/gif"
        : foto.startsWith("UklGR")
          ? "image/webp"
          : null;
  return tipo ? `data:${tipo};base64,${foto}` : null;
}

export function chaveFoto(uri: string): string {
  return `${uri.length}:${uri.slice(0, 24)}:${uri.slice(-16)}`;
}

export function calcularDimensoesFoto(
  largura: number,
  altura: number,
  larguraMaxima: number,
  alturaMaxima: number,
) {
  if (
    largura <= 0 ||
    altura <= 0 ||
    (largura <= larguraMaxima && altura <= alturaMaxima)
  ) {
    return { width: largura, height: altura, redimensionar: false };
  }
  const escala = Math.min(larguraMaxima / largura, alturaMaxima / altura);
  return {
    width: Math.max(1, Math.round(largura * escala)),
    height: Math.max(1, Math.round(altura * escala)),
    redimensionar: true,
  };
}

export const tiposFoto = ["image/jpeg", "image/png", "image/gif", "image/webp"];

export async function lerFotoSelecionada(
  tamanho: number,
  lerBase64: () => Promise<string>,
) {
  if (tamanho > 3 * 1024 * 1024) {
    throw new Error("Escolha uma imagem de até 3 MB.");
  }
  const foto = await lerBase64();
  if (!uriFoto(foto)) {
    throw new Error("Escolha uma imagem JPEG, PNG, GIF ou WebP.");
  }
  return foto;
}
