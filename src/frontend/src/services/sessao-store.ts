import { createStore } from "zustand/vanilla";

import {
  lerCasaSelecionada,
  removerCasaSelecionada,
  salvarCasaSelecionada,
} from "./casa-storage.ts";
import {
  lerConvitePendente,
  removerConvitePendente,
  salvarConvitePendente,
} from "./convite-storage.ts";
import type { Casa } from "./casas-api.ts";
import { lerToken, removerToken, salvarToken } from "./token-storage.ts";
import { extrairCodigoConvite } from "../utils/convite.ts";

export const sessao = createStore<{
  token: string | null;
  pronta: boolean;
  casaAtiva: Casa | null;
  casaPreferidaId: string | null;
  restaurarCasa: boolean;
  convitePendente: string | null;
}>(() => ({
  token: null,
  pronta: false,
  casaAtiva: null,
  casaPreferidaId: null,
  restaurarCasa: true,
  convitePendente: null,
}));

let encerrando: Promise<void> | null = null;
let armazenamento = Promise.resolve();

// Serializa a seleção e o logout para uma gravação antiga não restaurar a casa.
function gravar(acao: () => Promise<void>) {
  const operacao = armazenamento.then(acao);
  armazenamento = operacao.catch(() => {});
  return operacao;
}

export async function restaurarSessao() {
  await gravar(async () => {
    const [token, conviteSalvo] = await Promise.all([
      lerToken(),
      lerConvitePendente().catch(() => null),
    ]);
    const casaPreferidaId = token
      ? await lerCasaSelecionada().catch(() => null)
      : null;
    const conviteNormalizado = conviteSalvo
      ? extrairCodigoConvite(conviteSalvo)
      : null;

    sessao.setState({
      token,
      casaPreferidaId,
      casaAtiva: null,
      restaurarCasa: true,
      convitePendente: conviteNormalizado || null,
    });
  });
}

export async function salvarSessao(token: string) {
  await gravar(async () => {
    await removerCasaSelecionada();
    await salvarToken(token);

    sessao.setState({
      token,
      casaAtiva: null,
      casaPreferidaId: null,
      restaurarCasa: true,
    });
  });
}

export async function definirConvitePendente(codigo: string) {
  const normalizado = extrairCodigoConvite(codigo);
  if (!normalizado) return null;

  await gravar(async () => {
    await salvarConvitePendente(normalizado);
    sessao.setState({ convitePendente: normalizado });
  });
  return normalizado;
}

export async function limparConvitePendente() {
  await gravar(async () => {
    sessao.setState({ convitePendente: null });
    await removerConvitePendente().catch(() => {});
  });
}

export async function selecionarCasa(casa: Casa, signal?: AbortSignal) {
  const token = sessao.getState().token;
  let selecionada = false;

  await gravar(async () => {
    if (!token || token !== sessao.getState().token || signal?.aborted) return;

    await salvarCasaSelecionada(casa.id);
    if (signal?.aborted) return;

    sessao.setState({
      casaAtiva: casa,
      casaPreferidaId: casa.id,
      restaurarCasa: false,
    });
    selecionada = true;
  });

  return selecionada;
}

export function trocarCasa() {
  sessao.setState({ casaAtiva: null, restaurarCasa: false });
}

export async function limparCasaAposSaida(casaId: string, token: string) {
  await gravar(async () => {
    const estado = sessao.getState();
    if (estado.token !== token || estado.casaAtiva?.id !== casaId) return;

    sessao.setState({
      casaAtiva: null,
      casaPreferidaId: null,
      restaurarCasa: false,
    });
    await removerCasaSelecionada().catch(() => {});
  });
}

export function encerrarSessao() {
  if (!encerrando) {
    encerrando = gravar(async () => {
      try {
        await Promise.all([removerToken(), removerCasaSelecionada()]);
      } finally {
        sessao.setState({
          token: null,
          casaAtiva: null,
          casaPreferidaId: null,
          restaurarCasa: true,
        });
      }
    }).finally(() => {
      encerrando = null;
    });
  }

  return encerrando;
}
