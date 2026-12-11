import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import {
  calcularDimensoesFoto,
  lerFotoSelecionada,
  tiposFoto,
  type OpcoesFoto,
} from "./foto";

export async function selecionarFoto(
  opcoes: OpcoesFoto = {},
): Promise<string | null> {
  const escolha = await File.pickFileAsync({ mimeTypes: tiposFoto });
  if (escolha.canceled) return null;
  const arquivo = escolha.result;
  const larguraMaxima = opcoes.larguraMaxima ?? 1200;
  const alturaMaxima = opcoes.alturaMaxima ?? 1200;
  const qualidade = opcoes.qualidade ?? 0.82;

  try {
    const original = await ImageManipulator.manipulate(
      arquivo.uri,
    ).renderAsync();
    const destino = calcularDimensoesFoto(
      original.width,
      original.height,
      larguraMaxima,
      alturaMaxima,
    );
    const manipulador = ImageManipulator.manipulate(arquivo.uri);
    const processada = destino.redimensionar
      ? await manipulador
          .resize({ width: destino.width, height: destino.height })
          .renderAsync()
      : original;
    const salva = await processada.saveAsync({
      compress: qualidade,
      format: SaveFormat.JPEG,
      base64: true,
    });
    if (salva.base64) {
      return lerFotoSelecionada(salva.base64.length, async () => salva.base64!);
    }
  } catch {
    // Fallback para leitura direta caso o formato (ex. GIF) não suporte manipulação.
  }

  return lerFotoSelecionada(arquivo.size, () => arquivo.base64());
}
