import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const CHAVE_CONVITE = "teto_justo_convite_pendente";

export async function lerConvitePendente() {
  try {
    return Platform.OS === "web"
      ? localStorage.getItem(CHAVE_CONVITE)
      : await SecureStore.getItemAsync(CHAVE_CONVITE);
  } catch {
    return null;
  }
}

export async function salvarConvitePendente(codigo: string) {
  try {
    if (Platform.OS === "web") {
      localStorage.setItem(CHAVE_CONVITE, codigo);
      return;
    }
    await SecureStore.setItemAsync(CHAVE_CONVITE, codigo);
  } catch {
    // Falha no armazenamento local não impede o fluxo em memória.
  }
}

export async function removerConvitePendente() {
  try {
    if (Platform.OS === "web") {
      localStorage.removeItem(CHAVE_CONVITE);
      return;
    }
    await SecureStore.deleteItemAsync(CHAVE_CONVITE);
  } catch {
    // Ignora indisponibilidade de armazenamento ao limpar convite.
  }
}
