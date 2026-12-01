import { readFileSync } from "node:fs";

import { request, type APIRequestContext } from "@playwright/test";

import { ARQUIVO_SESSAO, exigir } from "./ambiente";

export const PREFIXO = "E2E-";

export function nomeE2E(descricao: string) {
  return `${PREFIXO}${Date.now()}-${descricao}`;
}

type EstadoSalvo = {
  origins: { localStorage: { name: string; value: string }[] }[];
};

function lerDaSessao(chave: string) {
  // Caminho fixo definido em ambiente.ts, não vem de entrada externa.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const conteudo = readFileSync(ARQUIVO_SESSAO, "utf8");
  const estado = JSON.parse(conteudo) as EstadoSalvo;
  const valor = estado.origins
    .flatMap((origem) => origem.localStorage)
    .find((item) => item.name === chave)?.value;
  if (!valor) throw new Error(`Sessão sem ${chave}: rode o projeto setup.`);
  return valor;
}

async function conferir(
  resposta: Awaited<ReturnType<APIRequestContext["get"]>>,
) {
  if (!resposta.ok()) {
    throw new Error(
      `API respondeu ${resposta.status()} em ${resposta.url().split("?")[0]}`,
    );
  }
}

export async function abrirApi() {
  const contexto = await request.newContext({
    baseURL: exigir("E2E_API_URL").replace(/\/+$/, ""),
    extraHTTPHeaders: {
      Authorization: `Bearer ${lerDaSessao("teto_justo_token")}`,
    },
  });
  return {
    casaId: lerDaSessao("teto_justo_casa_ativa"),
    async get<T>(caminho: string) {
      const resposta = await contexto.get(caminho);
      await conferir(resposta);
      return (await resposta.json()) as T;
    },
    async post<T>(caminho: string, dados: unknown) {
      const resposta = await contexto.post(caminho, { data: dados });
      await conferir(resposta);
      return (await resposta.json()) as T;
    },
    async patch<T>(caminho: string, dados: unknown) {
      const resposta = await contexto.patch(caminho, { data: dados });
      await conferir(resposta);
      return (await resposta.json()) as T;
    },
    async delete(caminho: string) {
      await conferir(await contexto.delete(caminho));
    },
    dispose: () => contexto.dispose(),
  };
}

export type Api = Awaited<ReturnType<typeof abrirApi>>;

export async function nomeDoUsuario() {
  const api = await abrirApi();
  try {
    return (await api.get<{ nome: string }>("/usuarios/eu")).nome;
  } finally {
    await api.dispose();
  }
}

/** Para usar em `test.afterEach`: apaga os dados E2E- mesmo quando o teste falhou. */
export async function limparSobras() {
  const api = await abrirApi();
  try {
    await varrerSobras(api);
  } finally {
    await api.dispose();
  }
}

type Registro = {
  id: string;
  nome?: string;
  titulo?: string;
  fk_regra_id?: string;
  estado_atual?: string;
};

const comPrefixo = (registro: Registro) =>
  (registro.nome ?? registro.titulo ?? "").startsWith(PREFIXO);

/** Apaga da casa de teste tudo o que tem o prefixo E2E-, na ordem que o backend aceita. */
export async function varrerSobras(api: Api) {
  const casa = api.casaId;

  const regras = (
    await api.get<Registro[]>(`/regras-casa/casa/${casa}`)
  ).filter(comPrefixo);
  const idsRegras = new Set(regras.map((regra) => regra.id));
  const multas = await api.get<Registro[]>(`/regras-casa/casa/${casa}/multas`);
  for (const multa of multas) {
    if (multa.fk_regra_id && idsRegras.has(multa.fk_regra_id)) {
      await api.delete(`/regras-casa/multas/${multa.id}`);
    }
  }
  for (const regra of regras) await api.delete(`/regras-casa/${regra.id}`);

  const listas = (await api.get<Registro[]>(`/lista/casa/${casa}`)).filter(
    comPrefixo,
  );
  for (const lista of listas) await api.delete(`/lista/${lista.id}`);

  // Tarefa finalizada tem crédito registrado e o backend nunca a apaga (409).
  const tarefas = (
    await api.get<Registro[]>(`/tarefas/casa/${casa}?estado=todos`)
  ).filter(
    (tarefa) => comPrefixo(tarefa) && tarefa.estado_atual !== "finalizado",
  );
  for (const tarefa of tarefas) await api.delete(`/tarefas/${tarefa.id}`);
}
