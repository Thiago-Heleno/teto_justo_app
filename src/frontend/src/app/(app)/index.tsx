import { Image } from "expo-image";
import { Link, useFocusEffect } from "expo-router";
import {
  ArrowLeftRight,
  Info,
  ListChecks,
  ShoppingBasket,
  LogOut,
  Repeat,
  ScrollText,
  Settings,
  UserMinus,
} from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStore } from "zustand";

import { ConvidarMorador } from "@/components/convidar-morador";
import { DetalhesCasa } from "@/components/detalhes-casa";
import { MotionPressable } from "@/components/motion-pressable";
import { MoradoresCasa } from "@/components/moradores-casa";
import { ScrollAtualizavel } from "@/components/scroll-atualizavel";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import { sair } from "@/services/autenticacao-api";
import {
  excluirCasa,
  sairDaCasa,
  type MoradorCasa,
} from "@/services/casas-api";
import {
  limparCasaAposSaida,
  sessao,
  trocarCasa,
} from "@/services/sessao-store";
import { carregarUsuarioAtual } from "@/services/tarefas-api";
import { chaveFoto, uriFoto } from "@/utils/foto";

export default function HomeScreen() {
  const { width, fontScale } = useWindowDimensions();
  const telaPequena = width < 600;
  const estiloAcao = StyleSheet.flatten<ViewStyle>([
    styles.actionButton,
    width < 600 * fontScale && styles.actionButtonSmall,
  ]);
  const casa = useStore(sessao, (estado) => estado.casaAtiva);
  const fotoCasa = casa?.foto ? uriFoto(casa.foto) : null;
  const [fotoComErro, setFotoComErro] = useState<string>();
  const [erro, setErro] = useState<string>();
  const [usuarioId, setUsuarioId] = useState<string>();
  const [erroIdentidade, setErroIdentidade] = useState(false);
  const [tentativaIdentidade, setTentativaIdentidade] = useState(0);
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [saindoDaCasa, setSaindoDaCasa] = useState(false);
  const [detalhesAbertos, setDetalhesAbertos] = useState(false);
  const [versaoAtualizacao, setVersaoAtualizacao] = useState(0);
  const [moradoresCasa, setMoradoresCasa] = useState<MoradorCasa[] | null>(
    null,
  );
  const [sucessorSelecionado, setSucessorSelecionado] = useState<string | null>(
    null,
  );
  const envioEmAndamento = useRef(false);
  const ocupado = saindo || saindoDaCasa;
  const ehAdmin = Boolean(
    casa && usuarioId && usuarioId === casa.fk_usuario_id,
  );
  const podeSairDaCasa = Boolean(casa && usuarioId);
  const outrosMoradores = (moradoresCasa ?? []).filter(
    (morador) => morador.id !== usuarioId,
  );
  const adminUnicoMorador =
    ehAdmin && moradoresCasa !== null && outrosMoradores.length === 0;

  useFocusEffect(
    useCallback(() => {
      const controlador = new AbortController();
      setUsuarioId(undefined);
      setErroIdentidade(false);
      carregarUsuarioAtual(controlador.signal)
        .then((usuario) => {
          if (!controlador.signal.aborted) setUsuarioId(usuario.id);
        })
        .catch(() => {
          if (!controlador.signal.aborted) setErroIdentidade(true);
        });
      return () => {
        controlador.abort();
        setUsuarioId(undefined);
        setConfirmacaoAberta(false);
      };
      // A nova tentativa precisa refazer a consulta mesmo sem mudar de aba.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tentativaIdentidade]),
  );

  async function fazerLogout() {
    if (envioEmAndamento.current) return;
    envioEmAndamento.current = true;
    setSaindo(true);
    setErro(undefined);
    try {
      await sair();
    } catch (falha) {
      setErro(
        falha instanceof Error ? falha.message : "Não foi possível sair.",
      );
    } finally {
      envioEmAndamento.current = false;
      setSaindo(false);
    }
  }

  async function confirmarSaidaDaCasa() {
    if (envioEmAndamento.current || !casa || !podeSairDaCasa) return;
    if (ehAdmin && !adminUnicoMorador && !sucessorSelecionado) return;
    const token = sessao.getState().token;
    if (!token) return;
    envioEmAndamento.current = true;
    setSaindoDaCasa(true);
    setErro(undefined);
    try {
      if (adminUnicoMorador) {
        await excluirCasa(casa.id);
      } else {
        await sairDaCasa(
          casa.id,
          ehAdmin && sucessorSelecionado
            ? { novoAdministradorId: sucessorSelecionado }
            : undefined,
        );
      }
      await limparCasaAposSaida(casa.id, token);
    } catch (falha) {
      if (falha instanceof ErroApi && falha.status === 404) {
        await limparCasaAposSaida(casa.id, token);
      } else if (!(falha instanceof ErroApi && falha.status === 401)) {
        setErro(
          falha instanceof ErroApi && falha.status === 409
            ? `${falha.message} Conclua ou reatribua suas tarefas antes de sair.`
            : falha instanceof TypeError
              ? "Não foi possível confirmar sua saída. Verifique a conexão e atualize suas casas antes de tentar novamente."
              : falha instanceof Error
                ? falha.message
                : "Não foi possível sair desta casa.",
        );
      }
    } finally {
      envioEmAndamento.current = false;
      setSaindoDaCasa(false);
      setConfirmacaoAberta(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollAtualizavel
        onAtualizar={() => {
          setTentativaIdentidade((valor) => valor + 1);
          setVersaoAtualizacao((valor) => valor + 1);
        }}
        contentContainerStyle={[styles.page, telaPequena && styles.pageSmall]}
      >
        <View style={styles.content}>
          <View style={[styles.hero, telaPequena && styles.heroSmall]}>
            <View
              style={[styles.heroCopy, telaPequena && styles.heroCopySmall]}
            >
              <Text
                accessibilityRole="header"
                style={[styles.title, telaPequena && styles.titleSmall]}
              >
                TETO JUSTO
              </Text>
              <Text style={styles.description}>
                Acompanhe as tarefas da casa e a contribuição de cada morador.
              </Text>
            </View>
            {casa && (
              <View
                style={[
                  styles.houseCard,
                  telaPequena && styles.houseCardSmall,
                  telaPequena && styles.cardSmall,
                ]}
              >
                {fotoCasa && fotoCasa !== fotoComErro && (
                  <>
                    <Image
                      key={chaveFoto(fotoCasa)}
                      accessible={false}
                      contentFit="cover"
                      source={{ uri: fotoCasa }}
                      onError={() => setFotoComErro(fotoCasa)}
                      style={StyleSheet.absoluteFill}
                    />
                    <View pointerEvents="none" style={styles.housePhotoShade} />
                  </>
                )}
                <Text style={styles.houseLabel}>VOCÊ ESTÁ EM</Text>
                <Text
                  style={[
                    styles.houseName,
                    telaPequena && styles.houseNameSmall,
                  ]}
                >
                  {casa.nome}
                </Text>
                <Text style={styles.houseAddress}>{casa.endereco}</Text>
              </View>
            )}
          </View>

          <View style={[styles.card, telaPequena && styles.cardSmall]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              DIA A DIA DA CASA
            </Text>
            <Text style={styles.body}>
              Veja o que precisa ser feito e consulte as informações da casa.
            </Text>
            <View style={styles.actions}>
              <Link href="/tarefas" asChild>
                <MotionPressable
                  accessibilityRole="button"
                  style={StyleSheet.flatten([
                    styles.button,
                    estiloAcao,
                    styles.primaryButton,
                  ])}
                >
                  <ListChecks color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Ver tarefas</Text>
                </MotionPressable>
              </Link>
              <Link href="/rotatividades" asChild>
                <MotionPressable
                  accessibilityRole="button"
                  disabled={ocupado}
                  accessibilityState={{ disabled: ocupado }}
                  style={StyleSheet.flatten([
                    styles.button,
                    estiloAcao,
                    ocupado && styles.disabled,
                  ])}
                >
                  <Repeat color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Regras de rodízio</Text>
                </MotionPressable>
              </Link>
              {casa && !detalhesAbertos && (
                <MotionPressable
                  accessibilityRole="button"
                  onPress={() => setDetalhesAbertos(true)}
                  style={[styles.button, estiloAcao]}
                >
                  <Info color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Detalhes da casa</Text>
                </MotionPressable>
              )}
              <Link href="/gerenciar-casa" asChild>
                <MotionPressable
                  accessibilityRole="button"
                  disabled={ocupado}
                  accessibilityState={{ disabled: ocupado }}
                  style={StyleSheet.flatten([
                    styles.button,
                    estiloAcao,
                    ocupado && styles.disabled,
                  ])}
                >
                  <Settings color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Gerenciar casa</Text>
                </MotionPressable>
              </Link>
              {casa && usuarioId && !ocupado && (
                <ConvidarMorador
                  casa={casa}
                  usuarioId={usuarioId}
                  estiloBotao={estiloAcao}
                />
              )}
            </View>
          </View>

          {casa && detalhesAbertos && (
            <DetalhesCasa
              key={`detalhes-${casa.id}`}
              casaReferencia={casa}
              onFechar={() => setDetalhesAbertos(false)}
            />
          )}
          {erroIdentidade && (
            <View style={[styles.card, telaPequena && styles.cardSmall]}>
              <Text accessibilityRole="alert" style={styles.error}>
                Não foi possível verificar seu acesso às ações da casa.
              </Text>
              <MotionPressable
                accessibilityRole="button"
                onPress={() => setTentativaIdentidade((valor) => valor + 1)}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  Verificar acesso novamente
                </Text>
              </MotionPressable>
            </View>
          )}
          {casa && (
            <MoradoresCasa
              key={`moradores-${casa.id}`}
              casa={casa}
              usuarioId={usuarioId}
              versaoAtualizacao={versaoAtualizacao}
              onMoradoresCarregados={setMoradoresCasa}
            />
          )}

          {casa && (
            <View
              style={[styles.shoppingCard, telaPequena && styles.cardSmall]}
            >
              <View style={styles.shoppingCopy}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  LISTAS DE COMPRAS
                </Text>
                <Text style={styles.body}>
                  Crie listas com os moradores e marque o que já foi comprado.
                </Text>
              </View>
              <Link href="/lista-compras" asChild>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel="Abrir listas de compras"
                  style={StyleSheet.flatten([
                    styles.button,
                    styles.primaryButton,
                  ])}
                >
                  <ShoppingBasket color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Abrir listas de compras</Text>
                </MotionPressable>
              </Link>
            </View>
          )}

          {casa && (
            <View
              style={[styles.shoppingCard, telaPequena && styles.cardSmall]}
            >
              <View style={styles.shoppingCopy}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  REGRAS E MULTAS
                </Text>
                <Text style={styles.body}>
                  Consulte as regras da casa, valores de multa e pendências de
                  pagamento.
                </Text>
              </View>
              <Link href="/regras-casa" asChild>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel="Abrir regras e multas"
                  style={StyleSheet.flatten([
                    styles.button,
                    styles.primaryButton,
                  ])}
                >
                  <ScrollText color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Abrir regras e multas</Text>
                </MotionPressable>
              </Link>
            </View>
          )}

          <View style={[styles.card, telaPequena && styles.cardSmall]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              ACESSO
            </Text>
            <Text style={styles.body}>
              Escolha outra casa ou encerre seu acesso quando precisar.
            </Text>
            {erro && (
              <Text accessibilityRole="alert" style={styles.error}>
                {erro}
              </Text>
            )}
            <View style={styles.actions}>
              <MotionPressable
                accessibilityRole="button"
                accessibilityState={{ disabled: ocupado }}
                disabled={ocupado}
                onPress={trocarCasa}
                style={[styles.button, estiloAcao, ocupado && styles.disabled]}
              >
                <ArrowLeftRight color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>Trocar de casa</Text>
              </MotionPressable>
              {podeSairDaCasa && (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: ocupado, busy: saindoDaCasa }}
                  disabled={ocupado}
                  onPress={() => {
                    setSucessorSelecionado(
                      outrosMoradores.length === 1
                        ? outrosMoradores[0].id
                        : null,
                    );
                    setConfirmacaoAberta(true);
                  }}
                  style={[
                    styles.button,
                    estiloAcao,
                    ocupado && styles.disabled,
                  ]}
                >
                  <UserMinus color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Sair desta casa</Text>
                </MotionPressable>
              )}
              <MotionPressable
                accessibilityRole="button"
                accessibilityState={{ disabled: ocupado, busy: saindo }}
                onPress={() => void fazerLogout()}
                disabled={ocupado}
                style={[styles.button, estiloAcao, ocupado && styles.disabled]}
              >
                <LogOut color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>
                  {saindo ? "Saindo…" : "Sair da conta"}
                </Text>
              </MotionPressable>
            </View>
          </View>
        </View>
      </ScrollAtualizavel>
      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!ocupado) setConfirmacaoAberta(false);
        }}
        transparent
        visible={confirmacaoAberta && podeSairDaCasa}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.modalTitle}>
              {adminUnicoMorador ? "EXCLUIR CASA E SAIR?" : "SAIR DESTA CASA?"}
            </Text>
            {ehAdmin && moradoresCasa === null ? (
              <Text style={styles.body}>
                Carregando os moradores para verificar a administração da casa…
              </Text>
            ) : adminUnicoMorador ? (
              <Text style={styles.body}>
                Você é o único morador desta casa. Ao sair, a casa e os dados
                vinculados serão excluídos permanentemente.
              </Text>
            ) : ehAdmin ? (
              <>
                <Text style={styles.body}>
                  Como administrador, escolha quem assumirá a administração da
                  casa antes da sua saída:
                </Text>
                <View style={styles.successorList}>
                  {outrosMoradores.map((morador) => {
                    const selecionado = sucessorSelecionado === morador.id;
                    return (
                      <MotionPressable
                        key={morador.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selecionado }}
                        disabled={ocupado}
                        onPress={() => setSucessorSelecionado(morador.id)}
                        style={[
                          styles.successorOption,
                          selecionado && styles.successorSelected,
                        ]}
                      >
                        <Text style={styles.buttonText}>
                          {morador.em_ferias
                            ? `${morador.nome} (Em férias)`
                            : morador.nome}
                        </Text>
                      </MotionPressable>
                    );
                  })}
                </View>
              </>
            ) : (
              <Text style={styles.body}>
                Você perderá o acesso às tarefas desta casa. Para voltar, será
                necessário receber um novo convite.
              </Text>
            )}
            <View style={styles.modalActions}>
              <MotionPressable
                accessibilityRole="button"
                accessibilityState={{ disabled: ocupado }}
                disabled={ocupado}
                onPress={() => setConfirmacaoAberta(false)}
                style={[styles.button, ocupado && styles.disabled]}
              >
                <Text style={styles.buttonText}>Cancelar</Text>
              </MotionPressable>
              {!(ehAdmin && moradoresCasa === null) && (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled:
                      ocupado ||
                      (ehAdmin && !adminUnicoMorador && !sucessorSelecionado),
                    busy: saindoDaCasa,
                  }}
                  disabled={
                    ocupado ||
                    (ehAdmin && !adminUnicoMorador && !sucessorSelecionado)
                  }
                  onPress={() => void confirmarSaidaDaCasa()}
                  style={[
                    styles.button,
                    styles.primaryButton,
                    (ocupado ||
                      (ehAdmin &&
                        !adminUnicoMorador &&
                        !sucessorSelecionado)) &&
                      styles.disabled,
                  ]}
                >
                  <Text style={styles.buttonText}>
                    {saindoDaCasa
                      ? "Processando…"
                      : adminUnicoMorador
                        ? "Excluir casa e sair"
                        : ehAdmin
                          ? "Transferir e sair"
                          : "Sair desta casa"}
                  </Text>
                </MotionPressable>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Caldera.pumice },
  page: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.six,
  },
  pageSmall: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  content: {
    width: "100%",
    maxWidth: 1280,
    alignSelf: "center",
    gap: Spacing.four,
  },
  hero: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.four },
  heroSmall: { flexDirection: "column", flexWrap: "nowrap" },
  heroCopy: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 320,
    justifyContent: "center",
    gap: Spacing.three,
  },
  heroCopySmall: {
    flexGrow: 0,
    flexBasis: "auto",
  },
  title: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 64,
    lineHeight: 64,
    letterSpacing: 1.28,
  },
  titleSmall: { fontSize: 48, lineHeight: 50, letterSpacing: 0.96 },
  description: {
    color: Caldera.obsidian,
    fontSize: 18,
    lineHeight: 28,
    fontFamily: BodyFont.medium,
    maxWidth: 620,
  },
  houseCard: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 280,
    minWidth: 0,
    borderRadius: 40,
    overflow: "hidden",
    backgroundColor: Caldera.ember,
    padding: Spacing.five,
    gap: Spacing.three,
  },
  houseCardSmall: {
    flexGrow: 0,
    flexBasis: "auto",
  },
  successorList: { gap: Spacing.two },
  successorOption: {
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    backgroundColor: Caldera.pumice,
  },
  successorSelected: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
  },
  housePhotoShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  houseLabel: {
    color: Caldera.chalk,
    fontSize: 14,
    fontFamily: BodyFont.medium,
  },
  houseName: {
    color: Caldera.chalk,
    fontFamily: CompactFont,
    fontSize: 48,
    lineHeight: 52,
  },
  houseNameSmall: { fontSize: 40, lineHeight: 44 },
  houseAddress: {
    color: Caldera.chalk,
    fontSize: 16,
    lineHeight: 24,
    fontFamily: BodyFont.medium,
  },
  card: {
    backgroundColor: Caldera.limestone,
    borderRadius: 40,
    padding: Spacing.five,
    gap: Spacing.three,
  },
  cardSmall: { padding: Spacing.three, borderRadius: 24 },
  shoppingCard: {
    backgroundColor: Caldera.limestone,
    borderRadius: 40,
    padding: Spacing.five,
    gap: Spacing.four,
    alignItems: "flex-start",
  },
  shoppingCopy: { gap: Spacing.two },
  sectionTitle: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: 0.64,
  },
  body: {
    color: Caldera.obsidian,
    fontSize: 16,
    lineHeight: 24,
    fontFamily: BodyFont.medium,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.three },
  actionButton: {
    flexBasis: "45%",
    flexGrow: 1,
    alignSelf: "stretch",
  },
  actionButtonSmall: { flexBasis: "100%" },
  button: {
    alignSelf: "flex-start",
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.two,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    borderRadius: 800,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
  },
  primaryButton: { backgroundColor: Caldera.ember, borderColor: Caldera.ember },
  buttonText: {
    color: Caldera.obsidian,
    fontSize: 16,
    fontFamily: BodyFont.medium,
    flexShrink: 1,
  },
  disabled: { opacity: 0.6 },
  error: { color: "#a32316", lineHeight: 22, fontFamily: BodyFont.regular },
  modalBackdrop: {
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
  modalTitle: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 32,
    lineHeight: 36,
  },
  modalActions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.three },
});
