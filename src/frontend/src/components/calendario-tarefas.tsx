import { useMemo } from "react";
import {
  Platform,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react-native";

import { Avatar } from "@/components/avatar";
import { MotionPressable } from "@/components/motion-pressable";
import { rotulosEstado } from "@/constants/tarefa";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import type { Casa, Morador, Tarefa } from "@/services/tarefas-api";
import {
  agruparTarefasAtivas,
  dataNoFuso,
  diasDoMes,
  mudarMes,
} from "@/utils/calendario-tarefas";
import { filtrarTarefas } from "@/utils/filtros-tarefa";

type DadosCalendario = {
  casa: Casa;
  moradores: Morador[];
  tarefas: Tarefa[];
  usuarioAtualId: string;
  diaSelecionado: string;
  onSelecionarDia: (dia: string) => void;
  onSelecionarTarefa: (id: string) => void;
  somenteMinhas: boolean;
  onSomenteMinhasChange: (valor: boolean) => void;
};

function contarTarefas(quantidade: number) {
  return `${quantidade} ${quantidade === 1 ? "tarefa ativa" : "tarefas ativas"}`;
}

export function CalendarioTarefas({
  casa,
  moradores,
  tarefas,
  usuarioAtualId,
  diaSelecionado,
  onSelecionarDia,
  onSelecionarTarefa,
  somenteMinhas,
  onSomenteMinhasChange,
}: DadosCalendario) {
  const { width } = useWindowDimensions();
  const compacto = width < 600;
  const hoje = dataNoFuso(new Date(), casa.timezone);
  const mes = diaSelecionado.slice(0, 7);
  const porDia = useMemo(
    () =>
      agruparTarefasAtivas(
        filtrarTarefas(tarefas, {
          estado: "todos",
          responsavel: somenteMinhas ? usuarioAtualId : "todos",
          prazo: "todos",
        }),
        casa.timezone,
      ),
    [tarefas, casa.timezone, somenteMinhas, usuarioAtualId],
  );
  const dias = diasDoMes(mes);
  const tarefasDoDia = porDia.get(diaSelecionado) ?? [];
  const quantidadeMes = dias.reduce(
    (total, dia) => total + (dia ? (porDia.get(dia)?.length ?? 0) : 0),
    0,
  );
  const nomeMes = new Date(`${mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const formatadorDia = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  return (
    <View style={styles.container}>
      <View style={styles.controls}>
        <Switch
          accessibilityLabel="Somente minhas tarefas"
          value={somenteMinhas}
          onValueChange={onSomenteMinhasChange}
          trackColor={{ false: Caldera.obsidian, true: Caldera.ember }}
          thumbColor={Caldera.chalk}
          ios_backgroundColor={Caldera.obsidian}
          {...(Platform.OS === "web"
            ? { activeThumbColor: Caldera.chalk }
            : {})}
        />
        <Text style={styles.body}>Somente minhas tarefas</Text>
      </View>
      <View style={[styles.layout, width >= 1000 && styles.layoutWide]}>
        <View style={[styles.card, width >= 1000 && styles.calendar]}>
          <View style={styles.monthHeader}>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={styles.sectionTitle}
            >
              {nomeMes.toUpperCase()}
            </Text>
            <View style={styles.controls}>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="Mês anterior"
                onPress={() => onSelecionarDia(`${mudarMes(mes, -1)}-01`)}
                style={styles.arrow}
              >
                <ChevronLeft color={Caldera.obsidian} size={24} />
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                onPress={() =>
                  onSelecionarDia(dataNoFuso(new Date(), casa.timezone))
                }
                style={styles.button}
              >
                <CalendarDays color={Caldera.obsidian} size={18} />
                <Text style={styles.body}>Hoje</Text>
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="Próximo mês"
                onPress={() => onSelecionarDia(`${mudarMes(mes, 1)}-01`)}
                style={styles.arrow}
              >
                <ChevronRight color={Caldera.obsidian} size={24} />
              </MotionPressable>
            </View>
          </View>
          <Text style={styles.caption}>
            {contarTarefas(quantidadeMes)} neste mês. Selecione um dia.
          </Text>
          <View style={styles.week}>
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((dia) => (
              <Text key={dia} style={styles.weekday}>
                {dia}
              </Text>
            ))}
          </View>
          <View style={styles.grid}>
            {dias.map((dia, indice) => {
              const tarefasData = dia ? (porDia.get(dia) ?? []) : [];
              const selecionada = dia === diaSelecionado;
              return (
                <View key={dia ?? `vazio-${indice}`} style={styles.daySlot}>
                  {dia && (
                    <View
                      style={[
                        styles.day,
                        compacto && styles.dayCompact,
                        dia === hoje && styles.today,
                        selecionada && styles.selectedDay,
                      ]}
                    >
                      <MotionPressable
                        accessibilityRole="button"
                        accessibilityLabel={`${formatadorDia.format(new Date(`${dia}T12:00:00Z`))}${dia === hoje ? ", hoje" : ""}, ${contarTarefas(tarefasData.length)}`}
                        accessibilityState={{ selected: selecionada }}
                        onPress={() => onSelecionarDia(dia)}
                        style={StyleSheet.absoluteFill}
                      />
                      <Text pointerEvents="none" style={styles.dayNumber}>
                        {Number(dia.slice(-2))}
                      </Text>
                      {compacto ? (
                        tarefasData.length > 0 && (
                          <Text pointerEvents="none" style={styles.dayCount}>
                            {tarefasData.length}
                          </Text>
                        )
                      ) : (
                        <>
                          {tarefasData.slice(0, 2).map((tarefa) => (
                            <MotionPressable
                              key={tarefa.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Ver detalhes de ${tarefa.nome} no calendário`}
                              onPress={() => {
                                onSelecionarDia(dia);
                                onSelecionarTarefa(tarefa.id);
                              }}
                            >
                              <Text numberOfLines={1} style={styles.dayTask}>
                                {tarefa.nome}
                              </Text>
                            </MotionPressable>
                          ))}
                          {tarefasData.length > 2 && (
                            <Text pointerEvents="none" style={styles.caption}>
                              +{tarefasData.length - 2}
                            </Text>
                          )}
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
        <View style={[styles.card, width >= 1000 && styles.agenda]}>
          <Text style={styles.eyebrow}>TAREFAS DO DIA</Text>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={styles.sectionTitle}
          >
            {formatadorDia.format(new Date(`${diaSelecionado}T12:00:00Z`))}
          </Text>
          {tarefasDoDia.length === 0 ? (
            <Text style={styles.body}>
              {porDia.size === 0
                ? somenteMinhas
                  ? "Nenhuma tarefa ativa atribuída a você."
                  : "Nenhuma tarefa ativa na casa."
                : "Nenhuma tarefa ativa para este dia."}
            </Text>
          ) : (
            tarefasDoDia.map((tarefa) => {
              const horario = tarefa.data_fixa
                ? "23:59"
                : new Date(tarefa.data_fim).toLocaleTimeString("pt-BR", {
                    timeZone: casa.timezone,
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });
              return (
                <MotionPressable
                  key={tarefa.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Ver detalhes de ${tarefa.nome}`}
                  onPress={() => onSelecionarTarefa(tarefa.id)}
                  style={styles.task}
                >
                  <View style={styles.taskHeader}>
                    <Text style={styles.caption}>Até {horario}</Text>
                    <Text
                      style={[
                        styles.status,
                        tarefa.estado_atual === "atrasada" && styles.overdue,
                      ]}
                    >
                      {rotulosEstado[tarefa.estado_atual]}
                    </Text>
                  </View>
                  <Text style={styles.taskName}>{tarefa.nome}</Text>
                  {tarefa.usuarios_atribuidos.length > 0 ? (
                    <View style={styles.responsaveis}>
                      <Text style={styles.caption}>
                        {tarefa.usuarios_atribuidos.length === 1
                          ? "Responsável"
                          : "Responsáveis"}
                      </Text>
                      {tarefa.usuarios_atribuidos.map((id) => {
                        const morador = moradores.find(
                          (pessoa) => pessoa.id === id,
                        );
                        return (
                          <View key={id} style={styles.pessoa}>
                            {morador && (
                              <Avatar
                                nome={morador.nome}
                                foto={morador.foto}
                                tamanho={40}
                              />
                            )}
                            <Text style={[styles.body, styles.nomePessoa]}>
                              {morador?.nome ?? "Morador indisponível"}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.body}>Sem responsável</Text>
                  )}
                  {tarefa.descricao && (
                    <Text style={styles.body}>{tarefa.descricao}</Text>
                  )}
                  <Text style={styles.caption}>Ver detalhes →</Text>
                </MotionPressable>
              );
            })
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.three },
  responsaveis: { gap: Spacing.one, minWidth: 0 },
  pessoa: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minWidth: 0,
  },
  nomePessoa: { flex: 1, minWidth: 0 },
  eyebrow: {
    color: Caldera.obsidian,
    fontSize: 12,
    fontFamily: BodyFont.medium,
  },
  body: {
    color: Caldera.obsidian,
    fontSize: 16,
    lineHeight: 24,
    fontFamily: BodyFont.medium,
    flexShrink: 1,
  },
  caption: {
    color: Caldera.obsidian,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: BodyFont.regular,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 800,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: Spacing.two,
    justifyContent: "center",
  },
  layout: { gap: Spacing.four, alignItems: "stretch" },
  layoutWide: { flexDirection: "row", alignItems: "flex-start" },
  card: {
    backgroundColor: Caldera.limestone,
    borderRadius: 24,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  calendar: { flex: 2, minWidth: 0 },
  agenda: { flex: 1, minWidth: 0 },
  monthHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.three,
  },
  sectionTitle: {
    fontFamily: CompactFont,
    fontSize: 26,
    lineHeight: 32,
    color: Caldera.obsidian,
    flexShrink: 1,
  },
  controls: { flexDirection: "row", gap: Spacing.two, alignItems: "center" },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 800,
    backgroundColor: Caldera.pumice,
    alignItems: "center",
    justifyContent: "center",
  },
  week: { flexDirection: "row" },
  weekday: {
    flex: 1,
    color: Caldera.obsidian,
    fontSize: 12,
    textAlign: "center",
    fontFamily: BodyFont.regular,
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  daySlot: { width: `${100 / 7}%`, padding: 2 },
  day: {
    minHeight: 118,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Caldera.pumice,
    gap: 4,
  },
  dayCompact: { minHeight: 64, alignItems: "center" },
  today: { borderColor: Caldera.obsidian },
  selectedDay: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.obsidian,
  },
  dayNumber: {
    color: Caldera.obsidian,
    fontSize: 16,
    fontFamily: BodyFont.medium,
  },
  dayCount: {
    backgroundColor: Caldera.obsidian,
    color: Caldera.chalk,
    borderRadius: 8,
    minWidth: 18,
    textAlign: "center",
    fontSize: 11,
    lineHeight: 16,
    overflow: "hidden",
    fontFamily: BodyFont.regular,
  },
  dayTask: {
    backgroundColor: Caldera.sulfur,
    borderRadius: 4,
    paddingHorizontal: 3,
    color: Caldera.obsidian,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: BodyFont.regular,
  },
  task: {
    borderTopWidth: 1,
    borderColor: Caldera.pumice,
    paddingTop: Spacing.three,
    gap: Spacing.two,
    minWidth: 0,
  },
  taskHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  taskName: {
    color: Caldera.obsidian,
    fontSize: 18,
    lineHeight: 26,
    fontFamily: BodyFont.medium,
    flexShrink: 1,
  },
  status: {
    borderRadius: 800,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    backgroundColor: Caldera.sulfur,
    color: Caldera.obsidian,
    fontSize: 12,
    fontFamily: BodyFont.medium,
    overflow: "hidden",
  },
  overdue: { backgroundColor: Caldera.obsidian, color: Caldera.chalk },
});
