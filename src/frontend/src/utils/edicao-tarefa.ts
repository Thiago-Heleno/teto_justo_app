import type { ModoAtribuicao, PesoTarefa, PrazoDias } from "@/constants/tarefa";
import type { Tarefa, TarefaAtualizar } from "@/services/tarefas-api";
import { dataFixaParaIso } from "./data-fixa.ts";

export type FormularioEdicaoTarefa = {
  nome: string;
  descricao: string;
  peso: PesoTarefa;
  prazoDias: PrazoDias | null;
  atrasoMaximo: number;
  dataFixa: string;
  responsavel: string;
  modoAtribuicao?: ModoAtribuicao;
};

export type ErrosEdicaoTarefa = Partial<
  Record<
    "nome" | "prazoDias" | "atrasoMaximo" | "dataFixa" | "responsavel",
    string
  >
>;

export function prepararAtribuicaoTarefa(
  modo: ModoAtribuicao,
  responsavel: string,
  moradores: { id: string; em_ferias?: boolean }[],
): { erros: ErrosEdicaoTarefa; dados?: TarefaAtualizar } {
  if (modo === "aleatorio") {
    if (!moradores.some((morador) => !morador.em_ferias)) {
      return {
        erros: {
          responsavel:
            "Não há moradores disponíveis fora do modo férias para o sorteio.",
        },
      };
    }
    return { erros: {}, dados: { modo_atribuicao: "aleatorio" } };
  }
  const selecionado = moradores.find(({ id }) => id === responsavel);
  if (!selecionado) {
    return { erros: { responsavel: "Selecione um responsável desta casa." } };
  }
  if (selecionado.em_ferias) {
    return {
      erros: { responsavel: "Moradores em férias não podem assumir a tarefa." },
    };
  }
  return { erros: {}, dados: { usuarios_atribuidos: [responsavel] } };
}

export function prepararEdicaoTarefa(
  formulario: FormularioEdicaoTarefa,
  tarefaOriginal: Tarefa,
  moradores: { id: string; em_ferias?: boolean }[],
): { erros: ErrosEdicaoTarefa; dados?: TarefaAtualizar } {
  const erros: ErrosEdicaoTarefa = {};
  const atribuicaoPorRoleta = Boolean(tarefaOriginal.roleta);
  const sortear =
    !atribuicaoPorRoleta && formulario.modoAtribuicao === "aleatorio";
  const nome = formulario.nome.trim();
  const usaDiaFixo =
    !atribuicaoPorRoleta && tarefaOriginal.modo_prazo === "dia_fixo";
  const dataFixaIso = usaDiaFixo
    ? dataFixaParaIso(formulario.dataFixa)
    : undefined;

  if (!nome) erros.nome = "Informe o nome da tarefa.";
  if (
    !atribuicaoPorRoleta &&
    formulario.prazoDias !== null &&
    ![1, 2, 3, 4, 5].includes(formulario.prazoDias)
  )
    erros.prazoDias = "Selecione um prazo de 1 a 5 dias.";
  if (
    formulario.atrasoMaximo !== tarefaOriginal.atraso_maximo &&
    ![1, 2, 3, 4, 5].includes(formulario.atrasoMaximo)
  )
    erros.atrasoMaximo = "Selecione uma tolerância de 1 a 5 dias.";
  if (
    usaDiaFixo &&
    (formulario.dataFixa || tarefaOriginal.data_fixa) &&
    !dataFixaIso
  )
    erros.dataFixa = "Informe uma data válida no formato DD-MM-AAAA.";
  const moradorSelecionado = moradores.find(
    ({ id }) => id === formulario.responsavel,
  );
  const responsavelInalterado =
    !atribuicaoPorRoleta &&
    !sortear &&
    tarefaOriginal.usuarios_atribuidos.length === 1 &&
    tarefaOriginal.usuarios_atribuidos[0] === formulario.responsavel;

  if (!atribuicaoPorRoleta && !sortear) {
    if (!moradorSelecionado) {
      erros.responsavel = "Selecione um responsável desta casa.";
    } else if (moradorSelecionado.em_ferias && !responsavelInalterado) {
      erros.responsavel = "Moradores em férias não podem assumir a tarefa.";
    }
  }

  if (Object.keys(erros).length) return { erros };

  return {
    erros,
    dados: {
      nome,
      descricao: formulario.descricao.trim(),
      peso: formulario.peso,
      ...(!atribuicaoPorRoleta &&
      formulario.prazoDias !== null &&
      formulario.prazoDias !== tarefaOriginal.prazo_dias
        ? { prazo_dias: formulario.prazoDias }
        : {}),
      ...(formulario.atrasoMaximo !== tarefaOriginal.atraso_maximo
        ? { atraso_maximo: formulario.atrasoMaximo }
        : {}),
      ...(dataFixaIso && dataFixaIso !== tarefaOriginal.data_fixa
        ? { data_fixa: dataFixaIso }
        : {}),
      ...(atribuicaoPorRoleta
        ? {}
        : sortear
          ? { modo_atribuicao: "aleatorio" }
          : responsavelInalterado && moradorSelecionado?.em_ferias
            ? {}
            : { usuarios_atribuidos: [formulario.responsavel] }),
    },
  };
}
