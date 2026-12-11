import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { MailCheck, Pencil, RotateCw } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  cadastrar,
  solicitarCodigoVerificacao,
  type DadosConta,
} from "@/services/autenticacao-api";
import { somenteDigitosDoCodigo, TAMANHO_CODIGO } from "@/utils/cadastro";

const ESPERA_REENVIO_SEGUNDOS = 30;

function mensagemDeErro(falha: unknown) {
  if (falha instanceof ErroApi) {
    if (falha.status === 400) {
      return falha.message === "E-mail já cadastrado."
        ? "Este e-mail já está cadastrado. Volte e entre na sua conta."
        : "Código inválido ou expirado. Confira o e-mail ou peça um novo código.";
    }
    if (falha.status === 429) {
      const segundos = falha.retryAfter;
      return segundos
        ? `Muitas tentativas. Tente novamente em ${segundos >= 60 ? `${Math.ceil(segundos / 60)} min` : `${segundos} s`}.`
        : "Muitas tentativas. Aguarde antes de tentar novamente.";
    }
    if (falha.status === 503) {
      return "Serviço temporariamente indisponível. Tente novamente em instantes.";
    }
    if (falha.status === 422) {
      return "Confira os dados do cadastro. Volte e revise o formulário.";
    }
  }
  if (falha instanceof TypeError) {
    return "Não foi possível conectar ao servidor. Verifique sua conexão.";
  }
  return "Não foi possível concluir o cadastro. Tente novamente.";
}

export function VerificacaoEmailScreen({
  dados,
  tokenInicial,
  onVerificado,
  onVoltar,
}: {
  dados: DadosConta;
  tokenInicial: string;
  onVerificado: (email: string) => void;
  onVoltar: (email: string) => void;
}) {
  const { width } = useWindowDimensions();
  const compacto = width < 600;
  const [codigo, setCodigo] = useState("");
  const [token, setToken] = useState(tokenInicial);
  const [erro, setErro] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [espera, setEspera] = useState(ESPERA_REENVIO_SEGUNDOS);
  const ocupado = useRef(false);
  const ocupadoTela = enviando || reenviando;

  useEffect(() => {
    if (espera <= 0) return;
    const temporizador = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(temporizador);
  }, [espera]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const retorno = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!ocupado.current) onVoltar(dados.email);
      return true;
    });
    return () => retorno.remove();
  }, [dados.email, onVoltar]);

  async function verificar() {
    if (ocupado.current) return;
    if (codigo.length !== TAMANHO_CODIGO) {
      setErro(`Digite os ${TAMANHO_CODIGO} dígitos do código.`);
      return;
    }
    ocupado.current = true;
    setEnviando(true);
    setErro(undefined);
    setAviso(undefined);
    try {
      await cadastrar(dados, codigo, token);
      onVerificado(dados.email);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      ocupado.current = false;
      setEnviando(false);
    }
  }

  async function reenviar() {
    if (ocupado.current || espera > 0) return;
    ocupado.current = true;
    setReenviando(true);
    setErro(undefined);
    setAviso(undefined);
    try {
      setToken(await solicitarCodigoVerificacao(dados));
      setCodigo("");
      setAviso("Enviamos um novo código para o seu e-mail.");
      setEspera(ESPERA_REENVIO_SEGUNDOS);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      ocupado.current = false;
      setReenviando(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.page, compacto && styles.pageSmall]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, compacto && styles.cardSmall]}>
            <Text style={styles.brand}>TETO JUSTO</Text>
            <Text accessibilityRole="header" style={styles.title}>
              CONFIRME SEU E-MAIL.
            </Text>
            <Text style={styles.subtitle}>
              Enviamos um código de {TAMANHO_CODIGO} dígitos para {dados.email}.
              Ele vale por 10 minutos.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Código de verificação</Text>
              <TextInput
                accessibilityLabel="Código de verificação"
                style={[styles.input, erro && styles.inputError]}
                placeholder="00000"
                placeholderTextColor="#777"
                value={codigo}
                onChangeText={(valor) => {
                  setCodigo(somenteDigitosDoCodigo(valor));
                  setErro(undefined);
                }}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={TAMANHO_CODIGO}
                editable={!ocupadoTela}
                returnKeyType="go"
                onSubmitEditing={() => void verificar()}
              />
            </View>
            {erro && (
              <Text accessibilityRole="alert" style={styles.error}>
                {erro}
              </Text>
            )}
            {aviso && (
              <Text accessibilityRole="alert" style={styles.success}>
                {aviso}
              </Text>
            )}

            <MotionPressable
              accessibilityLabel="Verificar e criar conta"
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupadoTela, busy: enviando }}
              disabled={ocupadoTela}
              onPress={() => void verificar()}
              style={[styles.primaryButton, ocupadoTela && styles.disabled]}
            >
              {enviando ? (
                <>
                  <ActivityIndicator color={Caldera.obsidian} />
                  <Text style={styles.buttonText}>Verificando…</Text>
                </>
              ) : (
                <>
                  <MailCheck color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Verificar e criar conta</Text>
                </>
              )}
            </MotionPressable>
            <MotionPressable
              accessibilityLabel="Reenviar código"
              accessibilityRole="button"
              accessibilityState={{
                disabled: ocupadoTela || espera > 0,
                busy: reenviando,
              }}
              disabled={ocupadoTela || espera > 0}
              onPress={() => void reenviar()}
              style={[
                styles.secondaryButton,
                (ocupadoTela || espera > 0) && styles.disabled,
              ]}
            >
              <RotateCw color={Caldera.obsidian} size={18} />
              <Text style={styles.buttonText}>
                {reenviando
                  ? "Enviando…"
                  : espera > 0
                    ? `Reenviar código em ${espera} s`
                    : "Reenviar código"}
              </Text>
            </MotionPressable>
            <MotionPressable
              accessibilityLabel="Voltar ao cadastro"
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupadoTela }}
              disabled={ocupadoTela}
              onPress={() => onVoltar(dados.email)}
              style={styles.secondaryButton}
            >
              <Pencil color={Caldera.obsidian} size={18} />
              <Text style={styles.buttonText}>Corrigir meus dados</Text>
            </MotionPressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Caldera.pumice },
  flex: { flex: 1 },
  page: { flexGrow: 1, justifyContent: "center", padding: Spacing.four },
  pageSmall: { padding: Spacing.three },
  card: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    backgroundColor: Caldera.limestone,
    borderRadius: 32,
    padding: Spacing.five,
    gap: Spacing.three,
  },
  cardSmall: { borderRadius: 24, padding: Spacing.three },
  brand: {
    color: Caldera.ember,
    fontFamily: BodyFont.bold,
    fontSize: 14,
    letterSpacing: 1.5,
  },
  title: {
    fontFamily: CompactFont,
    fontSize: 44,
    lineHeight: 46,
    color: Caldera.obsidian,
  },
  subtitle: {
    fontFamily: BodyFont.regular,
    fontSize: 16,
    lineHeight: 24,
    color: Caldera.obsidian,
  },
  field: { gap: Spacing.two },
  label: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.semibold,
    fontSize: 15,
  },
  input: {
    backgroundColor: Caldera.pumice,
    color: Caldera.obsidian,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
    borderRadius: 16,
    padding: 16,
    fontFamily: BodyFont.bold,
    fontSize: 32,
    letterSpacing: 12,
    textAlign: "center",
  },
  inputError: { borderColor: "#a32316" },
  error: {
    color: "#a32316",
    fontFamily: BodyFont.medium,
    lineHeight: 22,
  },
  success: {
    color: "#176b39",
    fontFamily: BodyFont.medium,
    lineHeight: 22,
  },
  primaryButton: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.four,
    paddingVertical: 14,
    borderRadius: 800,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.two,
  },
  secondaryButton: {
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    borderRadius: 800,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.two,
  },
  buttonText: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.semibold,
    fontSize: 15,
  },
  disabled: { opacity: 0.6 },
});
