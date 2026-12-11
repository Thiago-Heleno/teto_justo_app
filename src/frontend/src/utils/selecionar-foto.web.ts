import {
  calcularDimensoesFoto,
  lerFotoSelecionada,
  tiposFoto,
  type OpcoesFoto,
} from "./foto";

function lerArquivoComoBase64(arquivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result).split(",")[1] ?? "");
    leitor.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    leitor.readAsDataURL(arquivo);
  });
}

async function comprimirImagemWeb(
  arquivo: File,
  opcoes: OpcoesFoto,
): Promise<{ tamanho: number; ler: () => Promise<string> }> {
  if (arquivo.type === "image/gif") {
    return {
      tamanho: arquivo.size,
      ler: () => lerArquivoComoBase64(arquivo),
    };
  }
  const larguraMaxima = opcoes.larguraMaxima ?? 1200;
  const alturaMaxima = opcoes.alturaMaxima ?? 1200;
  const qualidade = opcoes.qualidade ?? 0.82;
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Falha ao decodificar a imagem."));
      img.src = url;
    });
    const destino = calcularDimensoesFoto(
      imagem.naturalWidth || imagem.width,
      imagem.naturalHeight || imagem.height,
      larguraMaxima,
      alturaMaxima,
    );
    if (!destino.redimensionar && arquivo.size <= 300 * 1024) {
      return {
        tamanho: arquivo.size,
        ler: () => lerArquivoComoBase64(arquivo),
      };
    }
    const canvas = document.createElement("canvas");
    canvas.width = destino.width;
    canvas.height = destino.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        tamanho: arquivo.size,
        ler: () => lerArquivoComoBase64(arquivo),
      };
    }
    ctx.drawImage(imagem, 0, 0, destino.width, destino.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", qualidade),
    );
    if (!blob) {
      return {
        tamanho: arquivo.size,
        ler: () => lerArquivoComoBase64(arquivo),
      };
    }
    return {
      tamanho: blob.size,
      ler: () => lerArquivoComoBase64(blob),
    };
  } catch {
    return {
      tamanho: arquivo.size,
      ler: () => lerArquivoComoBase64(arquivo),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function selecionarFoto(
  opcoes: OpcoesFoto = {},
): Promise<string | null> {
  const arquivo = await new Promise<File | null>((resolve) => {
    const campo = document.createElement("input");
    campo.type = "file";
    campo.accept = tiposFoto.join(",");
    campo.style.position = "fixed";
    campo.style.left = "-9999px";
    campo.style.top = "-9999px";
    campo.style.opacity = "0";
    campo.style.pointerEvents = "none";

    let resolvido = false;
    let timerFoco: ReturnType<typeof setTimeout> | undefined;

    function finalizar(escolhido: File | null) {
      if (resolvido) return;
      resolvido = true;
      if (timerFoco) clearTimeout(timerFoco);
      window.removeEventListener("focus", aoVoltarFoco);
      campo.remove();
      resolve(escolhido);
    }

    function aoVoltarFoco() {
      // No iOS Safari/PWA, o foco retorna para a janela ao cancelar sem disparar oncancel.
      timerFoco = setTimeout(() => {
        finalizar(campo.files?.[0] ?? null);
      }, 400);
    }

    campo.onchange = () => finalizar(campo.files?.[0] ?? null);
    campo.oncancel = () => finalizar(null);
    window.addEventListener("focus", aoVoltarFoco);
    document.body.appendChild(campo);
    campo.click();
  });

  if (!arquivo) return null;
  const preparado = await comprimirImagemWeb(arquivo, opcoes);
  return lerFotoSelecionada(preparado.tamanho, preparado.ler);
}
