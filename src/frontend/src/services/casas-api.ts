import { requisitar } from "./api.ts";
import { extrairCodigoConvite } from "../utils/convite.ts";

export type PoliticaReclamacao = "nenhuma" | "uma_reclamacao" | "votacao";

export type Casa = {
  id: string;
  nome: string;
  endereco: string;
  foto: string | null;
  fk_usuario_id: string;
  timezone: string;
  politica_reclamacao: PoliticaReclamacao;
};

export type CasaCriar = Pick<Casa, "nome" | "endereco" | "politica_reclamacao">;

export type DetalhesCasa = { casa: Casa; nomeProprietario: string | null };

export type MoradorCasa = {
  id: string;
  nome: string;
  score: number;
  foto?: string | null;
  em_ferias?: boolean;
};

export type RespostaModoFerias = {
  fk_usuario_id: string;
  fk_casa_id: string;
  score: number;
  em_ferias: boolean;
  tarefas_abertas_em_andamento: number;
  ocorrencias_redistribuidas: number;
};

export function listarMoradoresCasa(casaId: string, signal?: AbortSignal) {
  return requisitar<MoradorCasa[]>(`/casas/${casaId}/moradores`, signal);
}

export function atualizarModoFerias(
  casaId: string,
  usuarioId: string,
  emFerias: boolean,
  signal?: AbortSignal,
) {
  return requisitar<RespostaModoFerias>(
    `/pertencer/${usuarioId}/${casaId}/ferias`,
    signal,
    {
      method: "PATCH",
      body: { em_ferias: emFerias },
    },
  );
}

export function transferirAdministradorCasa(
  casaId: string,
  novoAdministradorId: string,
  signal?: AbortSignal,
) {
  return requisitar<Casa>(`/casas/${casaId}/administrador`, signal, {
    method: "PATCH",
    body: { novo_administrador_id: novoAdministradorId },
  });
}

export function removerMoradorCasa(
  casaId: string,
  usuarioId: string,
  signal?: AbortSignal,
) {
  return requisitar<void>(`/pertencer/${usuarioId}/${casaId}`, signal, {
    method: "DELETE",
  });
}

export type ConviteCasa = {
  convite: string;
  expira_em: string;
  link?: string | null;
};

export function criarConviteCasa(casaId: string, signal?: AbortSignal) {
  return requisitar<ConviteCasa>(`/casas/${casaId}/convites`, signal, {
    method: "POST",
  });
}

export function criarCasa(dados: CasaCriar, signal?: AbortSignal) {
  return requisitar<Casa>("/casas/", signal, {
    method: "POST",
    body: {
      nome: dados.nome.trim(),
      endereco: dados.endereco.trim(),
      politica_reclamacao: dados.politica_reclamacao,
    },
  });
}

export function entrarCasa(convite: string, signal?: AbortSignal) {
  return requisitar<Casa>("/casas/entrar", signal, {
    method: "POST",
    body: { convite: extrairCodigoConvite(convite) },
  });
}

export type OpcoesSaidaCasa = {
  signal?: AbortSignal;
  novoAdministradorId?: string | null;
};

export function sairDaCasa(
  casaId: string,
  opcoesOuSignal?: AbortSignal | OpcoesSaidaCasa,
) {
  const ehSignal =
    opcoesOuSignal &&
    typeof opcoesOuSignal === "object" &&
    "aborted" in opcoesOuSignal;
  const signal = ehSignal ? opcoesOuSignal : opcoesOuSignal?.signal;
  const novoAdministradorId = ehSignal
    ? undefined
    : opcoesOuSignal?.novoAdministradorId?.trim();
  const caminho = novoAdministradorId
    ? `/casas/${casaId}/sair?novo_administrador_id=${encodeURIComponent(novoAdministradorId)}`
    : `/casas/${casaId}/sair`;

  return requisitar<void>(caminho, signal, {
    method: "DELETE",
  });
}

export async function carregarDetalhesCasa(
  casaId: string,
  signal?: AbortSignal,
): Promise<DetalhesCasa> {
  const [respostaCasa, respostaMoradores] = await Promise.allSettled([
    requisitar<Casa>(`/casas/${casaId}`, signal),
    listarMoradoresCasa(casaId, signal),
  ]);

  if (respostaCasa.status === "rejected") throw respostaCasa.reason;

  const casa = respostaCasa.value;
  const nomeProprietario =
    respostaMoradores.status === "fulfilled"
      ? (respostaMoradores.value.find(
          (morador) => morador.id === casa.fk_usuario_id,
        )?.nome ?? null)
      : null;

  return { casa, nomeProprietario };
}

export async function listarCasas(signal?: AbortSignal): Promise<Casa[]> {
  const casas: Casa[] = [];
  const limite = 100;
  while (true) {
    const pagina = await requisitar<Casa[]>(
      `/casas/?inicio=${casas.length}&limite=${limite}`,
      signal,
    );
    casas.push(...pagina);
    if (pagina.length < limite) return casas;
  }
}

export function casaInicial(casas: Casa[], preferidaId: string | null) {
  return (
    casas.find((casa) => casa.id === preferidaId) ??
    (casas.length === 1 ? casas[0] : null)
  );
}

export type CasaAtualizar = Pick<
  Casa,
  "nome" | "endereco" | "timezone" | "politica_reclamacao"
> & {
  foto?: Casa["foto"];
};

export function carregarCasa(casaId: string, signal?: AbortSignal) {
  return requisitar<Casa>(`/casas/${casaId}`, signal);
}

export function atualizarCasa(
  casaId: string,
  dados: Partial<CasaAtualizar>,
  signal?: AbortSignal,
) {
  return requisitar<Casa>(`/casas/${casaId}`, signal, {
    method: "PATCH",
    body: {
      ...(dados.nome !== undefined && { nome: dados.nome.trim() }),
      ...(dados.endereco !== undefined && { endereco: dados.endereco.trim() }),
      ...(dados.timezone !== undefined && { timezone: dados.timezone.trim() }),
      ...(dados.politica_reclamacao !== undefined && {
        politica_reclamacao: dados.politica_reclamacao,
      }),
      ...(dados.foto !== undefined && { foto: dados.foto }),
    },
  });
}

export function excluirCasa(casaId: string, signal?: AbortSignal) {
  return requisitar<boolean>(`/casas/${casaId}`, signal, { method: "DELETE" });
}
