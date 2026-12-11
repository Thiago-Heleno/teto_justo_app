import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import {
  RefreshCw,
  Shield,
  Sun,
  UserCheck,
  UserMinus,
  X,
} from "lucide-react-native";

import { Avatar } from "@/components/avatar";
import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  atualizarModoFerias,
  listarMoradoresCasa,
  removerMoradorCasa,
  transferirAdministradorCasa,
  type Casa,
  type MoradorCasa,
} from "@/services/casas-api";
import { sessao } from "@/services/sessao-store";

export function MoradoresCasa({
  casa,
  usuarioId,
  versaoAtualizacao = 0,
  onCasaAtualizada,
  onMoradoresCarregados,
}: {
  casa: Casa;
  usuarioId?: string;
  versaoAtualizacao?: number;
  onCasaAtualizada?: (casa: Casa) => void;
  onMoradoresCarregados?: (moradores: MoradorCasa[]) => void;
}) {
  const [moradores, setMoradores] = useState<MoradorCasa[] | null>(null);
  const [erro, setErro] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [tentativa, setTentativa] = useState(0);
  const [selecionado, setSelecionado] = useState<MoradorCasa | null>(null);
  const [novoAdminSelecionado, setNovoAdminSelecionado] =
    useState<MoradorCasa | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [transferindoAdmin, setTransferindoAdmin] = useState(false);
  const [alternandoFeriasId, setAlternandoFeriasId] = useState<string | null>(
    null,
  );
  const [semPermissao, setSemPermissao] = useState(false);
  const requisicao = useRef<AbortController | null>(null);
  const emAndamento = useRef(false);
  const administrador = usuarioId === casa.fk_usuario_id && !semPermissao;
  const ocupado = Boolean(removendo || transferindoAdmin || alternandoFeriasId);

  useFocusEffect(
    useCallback(() => {
      const controlador = new AbortController();
      requisicao.current = controlador;
      emAndamento.current = false;
      setMoradores(null);
      setErro(undefined);
      setAviso(undefined);
      setSelecionado(null);
      setNovoAdminSelecionado(null);
      setRemovendo(false);
      setTransferindoAdmin(false);
      setAlternandoFeriasId(null);
      setSemPermissao(false);
      listarMoradoresCasa(casa.id, controlador.signal)
        .then((lista) => {
          if (!controlador.signal.aborted) {
            setMoradores(lista);
            onMoradoresCarregados?.(lista);
          }
        })
        .catch((falha) => {
          if (controlador.signal.aborted) return;
          setErro(
            falha instanceof TypeError
              ? "Não foi possível carregar os moradores. Verifique a conexão e tente novamente."
              : falha instanceof Error
                ? falha.message
                : "Não foi possível carregar os moradores.",
          );
        });
      return () => controlador.abort();
      // A tentativa e versaoAtualizacao permitem atualizar a lista sem mudar de aba.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [casa.id, tentativa, versaoAtualizacao]),
  );

  async function alternarModoFerias(morador: MoradorCasa, emFerias: boolean) {
    const controlador = requisicao.current;
    if (emAndamento.current || !controlador || controlador.signal.aborted)
      return;
    emAndamento.current = true;
    setAlternandoFeriasId(morador.id);
    setErro(undefined);
    setAviso(undefined);

    try {
      const resposta = await atualizarModoFerias(
        casa.id,
        morador.id,
        emFerias,
        controlador.signal,
      );
      if (controlador.signal.aborted) return;
      setMoradores((atual) => {
        const proxima =
          atual?.map((item) =>
            item.id === morador.id
              ? { ...item, em_ferias: resposta.em_ferias }
              : item,
          ) ?? null;
        if (proxima) onMoradoresCarregados?.(proxima);
        return proxima;
      });
      if (resposta.em_ferias) {
        const partes = [`Modo férias ativado para ${morador.nome}.`];
        if (resposta.ocorrencias_redistribuidas > 0) {
          partes.push(
            `${resposta.ocorrencias_redistribuidas} ocorrência(s) futura(s) redistribuída(s).`,
          );
        }
        if (resposta.tarefas_abertas_em_andamento > 0) {
          partes.push(
            `Atenção: há ${resposta.tarefas_abertas_em_andamento} tarefa(s) em andamento que seguem atribuídas até conclusão ou edição.`,
          );
        }
        setAviso(partes.join(" "));
      } else {
        setAviso(
          `Modo férias desativado para ${morador.nome}. Participação nas tarefas retomada.`,
        );
      }
    } catch (falha) {
      if (controlador.signal.aborted) return;
      if (falha instanceof ErroApi && falha.status === 403)
        setSemPermissao(true);
      setErro(
        falha instanceof TypeError
          ? "Não foi possível atualizar o modo férias. Verifique a conexão e tente novamente."
          : falha instanceof Error
            ? falha.message
            : "Não foi possível atualizar o modo férias.",
      );
    } finally {
      if (!controlador.signal.aborted) {
        emAndamento.current = false;
        setAlternandoFeriasId(null);
      }
    }
  }

  async function confirmarTransferenciaAdmin() {
    const controlador = requisicao.current;
    if (
      !administrador ||
      !novoAdminSelecionado ||
      novoAdminSelecionado.id === casa.fk_usuario_id ||
      emAndamento.current ||
      !controlador ||
      controlador.signal.aborted
    )
      return;

    emAndamento.current = true;
    setTransferindoAdmin(true);
    setErro(undefined);
    setAviso(undefined);

    try {
      const casaAtualizada = await transferirAdministradorCasa(
        casa.id,
        novoAdminSelecionado.id,
        controlador.signal,
      );
      if (controlador.signal.aborted) return;
      if (sessao.getState().casaAtiva?.id === casaAtualizada.id) {
        sessao.setState({ casaAtiva: casaAtualizada });
      }
      onCasaAtualizada?.(casaAtualizada);
      setAviso(
        `${novoAdminSelecionado.nome} agora é o administrador de ${casaAtualizada.nome}.`,
      );
    } catch (falha) {
      if (controlador.signal.aborted) return;
      if (falha instanceof ErroApi && falha.status === 403)
        setSemPermissao(true);
      setErro(
        falha instanceof TypeError
          ? "Não foi possível transferir a administração. Verifique a conexão e tente novamente."
          : falha instanceof Error
            ? falha.message
            : "Não foi possível transferir a administração.",
      );
    } finally {
      if (!controlador.signal.aborted) {
        emAndamento.current = false;
        setTransferindoAdmin(false);
        setNovoAdminSelecionado(null);
      }
    }
  }

  async function confirmarRemocao() {
    const controlador = requisicao.current;
    if (
      !administrador ||
      !selecionado ||
      selecionado.id === casa.fk_usuario_id ||
      emAndamento.current ||
      !controlador ||
      controlador.signal.aborted
    )
      return;
    emAndamento.current = true;
    setRemovendo(true);
    setErro(undefined);
    try {
      await removerMoradorCasa(casa.id, selecionado.id, controlador.signal);
      if (!controlador.signal.aborted) {
        setMoradores((lista) => {
          const proxima =
            lista?.filter((morador) => morador.id !== selecionado.id) ?? null;
          if (proxima) onMoradoresCarregados?.(proxima);
          return proxima;
        });
      }
    } catch (falha) {
      if (controlador.signal.aborted) return;
      if (falha instanceof ErroApi && falha.status === 403)
        setSemPermissao(true);
      setErro(
        falha instanceof TypeError
          ? "Não foi possível confirmar a remoção. Verifique a conexão e atualize a lista antes de tentar novamente."
          : falha instanceof Error
            ? falha.message
            : "Não foi possível remover o morador.",
      );
    } finally {
      if (!controlador.signal.aborted) {
        emAndamento.current = false;
        setRemovendo(false);
        setSelecionado(null);
      }
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        MORADORES DA CASA
      </Text>
      {!moradores && !erro && (
        <ActivityIndicator
          accessibilityLabel="Carregando moradores"
          color={Caldera.obsidian}
        />
      )}
      {erro && (
        <Text accessibilityRole="alert" style={styles.error}>
          {erro}
        </Text>
      )}
      {aviso && (
        <View style={styles.noticeBox}>
          <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
            {aviso}
          </Text>
        </View>
      )}
      {moradores?.length === 0 && (
        <Text style={styles.role}>Nenhum morador encontrado.</Text>
      )}
      {moradores?.map((morador) => {
        const podeEditarFerias = morador.id === usuarioId || administrador;
        const salvandoFerias = alternandoFeriasId === morador.id;
        return (
          <View key={morador.id} style={styles.row}>
            <Avatar nome={morador.nome} foto={morador.foto} tamanho={48} />
            <View style={styles.identity}>
              <Text style={styles.name}>{morador.nome}</Text>
              <View style={styles.badges}>
                <Text style={styles.role}>
                  {morador.id === casa.fk_usuario_id
                    ? "Administrador"
                    : "Morador"}
                </Text>
                {morador.em_ferias && (
                  <View style={styles.vacationBadge}>
                    <Sun color={Caldera.obsidian} size={13} />
                    <Text style={styles.vacationText}>Em férias</Text>
                  </View>
                )}
              </View>
            </View>
            {podeEditarFerias && (
              <View style={styles.switchControl}>
                <Text style={styles.switchLabel}>
                  {salvandoFerias ? "Salvando…" : "Modo férias"}
                </Text>
                <Switch
                  accessibilityLabel={`Modo férias de ${morador.nome}`}
                  value={Boolean(morador.em_ferias)}
                  disabled={ocupado}
                  trackColor={{ false: "#c7c4ba", true: Caldera.ember }}
                  thumbColor={Caldera.obsidian}
                  onValueChange={(ativo) =>
                    void alternarModoFerias(morador, ativo)
                  }
                />
              </View>
            )}
            {administrador && morador.id !== casa.fk_usuario_id && (
              <View style={styles.rowActions}>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tornar ${morador.nome} administrador`}
                  accessibilityState={{ disabled: ocupado }}
                  disabled={ocupado}
                  onPress={() => setNovoAdminSelecionado(morador)}
                  style={styles.button}
                >
                  <Shield color={Caldera.obsidian} size={16} />
                  <Text style={styles.buttonText}>Tornar admin</Text>
                </MotionPressable>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${morador.nome}`}
                  accessibilityState={{ disabled: ocupado }}
                  disabled={ocupado}
                  onPress={() => setSelecionado(morador)}
                  style={styles.button}
                >
                  <Text style={styles.error}>Remover</Text>
                </MotionPressable>
              </View>
            )}
          </View>
        );
      })}
      {(moradores || erro) && (
        <MotionPressable
          accessibilityRole="button"
          accessibilityState={{ disabled: ocupado }}
          disabled={ocupado}
          onPress={() => setTentativa((valor) => valor + 1)}
          style={styles.button}
        >
          <RefreshCw color={Caldera.obsidian} size={18} />
          <Text style={styles.buttonText}>
            {moradores ? "Atualizar moradores" : "Tentar novamente"}
          </Text>
        </MotionPressable>
      )}
      <Modal
        transparent
        animationType="fade"
        visible={Boolean(novoAdminSelecionado && administrador)}
        onRequestClose={() => {
          if (!transferindoAdmin) setNovoAdminSelecionado(null);
        }}
      >
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.title}>
              Transferir administração?
            </Text>
            <Text style={styles.name}>
              {novoAdminSelecionado?.nome} passará a administrar {casa.nome}, e
              você continuará na casa como morador.
            </Text>
            <View style={styles.actions}>
              <MotionPressable
                accessibilityRole="button"
                disabled={transferindoAdmin}
                accessibilityState={{ disabled: transferindoAdmin }}
                onPress={() => setNovoAdminSelecionado(null)}
                style={styles.button}
              >
                <X color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>Cancelar</Text>
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                disabled={transferindoAdmin}
                accessibilityState={{
                  disabled: transferindoAdmin,
                  busy: transferindoAdmin,
                }}
                onPress={() => void confirmarTransferenciaAdmin()}
                style={[styles.button, styles.primaryButton]}
              >
                <UserCheck color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>
                  {transferindoAdmin
                    ? "Transferindo…"
                    : "Confirmar transferência"}
                </Text>
              </MotionPressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        transparent
        animationType="fade"
        visible={Boolean(selecionado && administrador)}
        onRequestClose={() => {
          if (!removendo) setSelecionado(null);
        }}
      >
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.title}>
              Remover morador?
            </Text>
            <Text style={styles.name}>
              {selecionado?.nome} perderá o acesso a esta casa. Para voltar,
              precisará de um novo convite.
            </Text>
            <View style={styles.actions}>
              <MotionPressable
                accessibilityRole="button"
                disabled={removendo}
                accessibilityState={{ disabled: removendo }}
                onPress={() => setSelecionado(null)}
                style={styles.button}
              >
                <X color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>Cancelar</Text>
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                disabled={removendo}
                accessibilityState={{ disabled: removendo, busy: removendo }}
                onPress={() => void confirmarRemocao()}
                style={styles.button}
              >
                <UserMinus color="#a32316" size={18} />
                <Text style={styles.error}>
                  {removendo ? "Removendo…" : "Confirmar remoção"}
                </Text>
              </MotionPressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    padding: Spacing.four,
    gap: Spacing.three,
    borderRadius: 40,
    backgroundColor: Caldera.limestone,
  },
  title: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: 0.64,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 24,
    backgroundColor: Caldera.pumice,
  },
  identity: { flex: 1, minWidth: 140, gap: 4 },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.two,
  },
  name: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 18,
    lineHeight: 26,
  },
  role: { color: Caldera.obsidian, fontFamily: BodyFont.medium, fontSize: 14 },
  vacationBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 800,
    backgroundColor: Caldera.sulfur,
  },
  vacationText: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.semibold,
    fontSize: 12,
  },
  switchControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  switchLabel: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 14,
  },
  rowActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  noticeBox: {
    backgroundColor: Caldera.sulfur,
    borderRadius: 16,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
  },
  noticeText: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: Spacing.two,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    borderRadius: 800,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
  },
  primaryButton: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
  },
  buttonText: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 16,
  },
  error: { color: "#a32316", fontFamily: BodyFont.medium, lineHeight: 22 },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.four,
    backgroundColor: "#0008",
  },
  modalCard: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    gap: Spacing.four,
    padding: Spacing.five,
    borderRadius: 40,
    backgroundColor: Caldera.limestone,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.three },
});
