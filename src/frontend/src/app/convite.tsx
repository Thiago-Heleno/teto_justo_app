import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ArrowRight,
  DoorOpen,
  LogIn,
  RefreshCw,
  Ticket,
  UserPlus,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStore } from "zustand";

import { styles as ui } from "@/components/gerenciamento-ui";
import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import { entrarCasa } from "@/services/casas-api";
import {
  definirConvitePendente,
  limparConvitePendente,
  selecionarCasa,
  sessao,
} from "@/services/sessao-store";
import { extrairCodigoConvite } from "@/utils/convite";

export default function ConviteScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compacto = width < 720;
  const params = useLocalSearchParams<{
    codigo?: string | string[];
    convite?: string | string[];
  }>();
  const parametro = Array.isArray(params.codigo)
    ? params.codigo[0]
    : (params.codigo ??
      (Array.isArray(params.convite) ? params.convite[0] : params.convite));
  const codigoUrl = extrairCodigoConvite(parametro ?? "");

  const token = useStore(sessao, (estado) => estado.token);
  const pronta = useStore(sessao, (estado) => estado.pronta);
  const convitePendente = useStore(sessao, (estado) => estado.convitePendente);
  const codigo = codigoUrl || convitePendente || "";

  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState<string>();
  const tentativaAutomaticaRef = useRef<string | null>(null);
  const emAndamentoRef = useRef(false);
  const requisicaoRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (codigoUrl) {
      void definirConvitePendente(codigoUrl);
    }
  }, [codigoUrl]);

  useEffect(() => () => requisicaoRef.current?.abort(), []);

  const aceitarConvite = useCallback(
    async (codigoParaEntrar: string) => {
      if (!codigoParaEntrar || emAndamentoRef.current) return;
      emAndamentoRef.current = true;
      requisicaoRef.current?.abort();
      const controlador = new AbortController();
      requisicaoRef.current = controlador;
      setProcessando(true);
      setErro(undefined);

      try {
        const casa = await entrarCasa(codigoParaEntrar, controlador.signal);
        if (controlador.signal.aborted) return;
        await selecionarCasa(casa, controlador.signal);
        await limparConvitePendente();
        if (!controlador.signal.aborted) {
          router.replace("/");
        }
      } catch (falha) {
        if (controlador.signal.aborted) return;
        if (falha instanceof ErroApi) {
          if (falha.status === 400 || falha.status === 404) {
            setErro(
              `${falha.message} Peça um novo link ao administrador da casa.`,
            );
          } else {
            setErro(falha.message);
          }
        } else if (falha instanceof TypeError) {
          setErro(
            "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
          );
        } else {
          setErro("Não foi possível concluir sua entrada na casa.");
        }
      } finally {
        emAndamentoRef.current = false;
        if (!controlador.signal.aborted) {
          setProcessando(false);
        }
      }
    },
    [router],
  );

  useEffect(() => {
    if (!pronta || !token || !codigo) return;
    const chave = `${token}:${codigo}`;
    if (tentativaAutomaticaRef.current === chave) return;
    tentativaAutomaticaRef.current = chave;
    void aceitarConvite(codigo);
  }, [aceitarConvite, codigo, pronta, token]);

  async function ignorarConvite() {
    requisicaoRef.current?.abort();
    await limparConvitePendente();
    router.replace(token ? "/casas" : "/login");
  }

  return (
    <SafeAreaView
      style={[ui.safe, styles.safeArea]}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={[
          ui.page,
          compacto && ui.pageSmall,
          styles.pageCenter,
        ]}
      >
        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={ui.eyebrow}>CONVITE TETO JUSTO</Text>

            {!pronta ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={[ui.title, compacto && ui.titleSmall]}
                >
                  CARREGANDO CONVITE…
                </Text>
                <ActivityIndicator
                  color={Caldera.obsidian}
                  accessibilityLabel="Verificando sessão"
                />
              </>
            ) : !codigo ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={[ui.title, compacto && ui.titleSmall]}
                >
                  CONVITE NÃO ENCONTRADO.
                </Text>
                <Text style={ui.text}>
                  O link parece estar incompleto ou sem o código de convite.
                  Você pode pedir um novo link ou digitar o código manualmente.
                </Text>
                <MotionPressable
                  accessibilityRole="button"
                  onPress={() => router.replace(token ? "/casas" : "/login")}
                  style={[styles.primaryButton]}
                >
                  <ArrowRight color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>
                    {token ? "Ir para minhas casas" : "Ir para o login"}
                  </Text>
                </MotionPressable>
              </>
            ) : !token ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={[ui.title, compacto && ui.titleSmall]}
                >
                  VOCÊ RECEBEU UM CONVITE.
                </Text>
                <Text style={ui.text}>
                  Entre na sua conta ou crie um cadastro gratuito para entrar
                  direto na casa pelo convite.
                </Text>

                <View style={styles.codeBox}>
                  <Ticket color={Caldera.obsidian} size={20} />
                  <Text style={styles.codeText}>{codigo}</Text>
                </View>

                <View style={styles.actions}>
                  <MotionPressable
                    accessibilityRole="button"
                    onPress={() => router.push("/login?modo=cadastro")}
                    style={styles.primaryButton}
                  >
                    <UserPlus color={Caldera.obsidian} size={18} />
                    <Text style={styles.buttonText}>Criar conta</Text>
                  </MotionPressable>

                  <MotionPressable
                    accessibilityRole="button"
                    onPress={() => router.push("/login")}
                    style={styles.secondaryButton}
                  >
                    <LogIn color={Caldera.obsidian} size={18} />
                    <Text style={styles.buttonText}>
                      Já tenho conta · Entrar
                    </Text>
                  </MotionPressable>

                  <MotionPressable
                    accessibilityRole="button"
                    onPress={() => void ignorarConvite()}
                    style={styles.ghostButton}
                  >
                    <Text style={styles.ghostText}>Ignorar convite</Text>
                  </MotionPressable>
                </View>
              </>
            ) : (
              <>
                <Text
                  accessibilityRole="header"
                  style={[ui.title, compacto && ui.titleSmall]}
                >
                  {processando
                    ? "ENTRANDO NA CASA…"
                    : "CONCLUIR ENTRADA NA CASA"}
                </Text>

                <View style={styles.codeBox}>
                  <Ticket color={Caldera.obsidian} size={20} />
                  <Text style={styles.codeText}>{codigo}</Text>
                </View>

                {processando && (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator
                      color={Caldera.obsidian}
                      accessibilityLabel="Entrando na casa"
                    />
                    <Text style={ui.text}>
                      Confirmando seu convite e abrindo a casa…
                    </Text>
                  </View>
                )}

                {erro && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {erro}
                  </Text>
                )}

                {!processando && (
                  <View style={styles.actions}>
                    <MotionPressable
                      accessibilityRole="button"
                      onPress={() => void aceitarConvite(codigo)}
                      style={styles.primaryButton}
                    >
                      {erro ? (
                        <RefreshCw color={Caldera.obsidian} size={18} />
                      ) : (
                        <DoorOpen color={Caldera.obsidian} size={18} />
                      )}
                      <Text style={styles.buttonText}>
                        {erro ? "Tentar novamente" : "Entrar na casa"}
                      </Text>
                    </MotionPressable>

                    <MotionPressable
                      accessibilityRole="button"
                      onPress={() => void ignorarConvite()}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.buttonText}>
                        Continuar sem este convite
                      </Text>
                    </MotionPressable>
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: Caldera.limestone },
  pageCenter: { justifyContent: "center" },
  container: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  card: { backgroundColor: "transparent", gap: Spacing.three },
  codeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    backgroundColor: Caldera.pumice,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
  },
  codeText: {
    fontFamily: CompactFont,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: 1.5,
    color: Caldera.obsidian,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  actions: { gap: Spacing.three },
  primaryButton: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.four,
    paddingVertical: 14,
    borderRadius: 800,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  secondaryButton: {
    backgroundColor: Caldera.limestone,
    borderColor: Caldera.obsidian,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.four,
    paddingVertical: 14,
    borderRadius: 800,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  ghostButton: {
    alignItems: "center",
    paddingVertical: Spacing.two,
  },
  buttonText: {
    fontFamily: BodyFont.semibold,
    fontSize: 16,
    color: Caldera.obsidian,
  },
  ghostText: {
    fontFamily: BodyFont.medium,
    fontSize: 14,
    color: "#6b665d",
    textDecorationLine: "underline",
  },
  error: {
    fontFamily: BodyFont.medium,
    fontSize: 15,
    lineHeight: 22,
    color: "#a32316",
  },
});
