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
import { ArrowLeft, Send } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { solicitarRecuperacaoSenha } from "@/services/autenticacao-api";
import { validarEmail } from "@/utils/cadastro";
import { mensagemDeErroRecuperacao } from "@/utils/recuperacao-senha";

export function RecuperarSenhaScreen({
  emailInicial,
  onVoltar,
  onCodigoEnviado,
}: {
  emailInicial: string;
  onVoltar: (email: string) => void;
  onCodigoEnviado: (email: string, tokenVerificacao: string) => void;
}) {
  const { width } = useWindowDimensions();
  const compacto = width < 600;
  const [email, setEmail] = useState(emailInicial);
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const envioEmAndamento = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const retorno = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!enviando) onVoltar(email.trim());
      return true;
    });
    return () => retorno.remove();
  }, [email, enviando, onVoltar]);

  async function enviar() {
    if (envioEmAndamento.current) return;
    const erroEmail = validarEmail(email);
    setErro(erroEmail);
    if (erroEmail) return;

    envioEmAndamento.current = true;
    setEnviando(true);
    try {
      const token = await solicitarRecuperacaoSenha(email);
      onCodigoEnviado(email.trim(), token);
    } catch (falha) {
      setErro(
        mensagemDeErroRecuperacao(
          falha,
          "Não foi possível enviar o código. Tente novamente.",
        ),
      );
    } finally {
      envioEmAndamento.current = false;
      setEnviando(false);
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
              ESQUECEU A SENHA?
            </Text>
            <Text style={styles.subtitle}>
              Informe o e-mail da sua conta. Se ele estiver cadastrado,
              enviaremos um código para criar uma nova senha.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>E-mail</Text>
              <TextInput
                accessibilityLabel="E-mail"
                style={[styles.input, erro && styles.inputError]}
                placeholder="Seu e-mail"
                placeholderTextColor="#666"
                value={email}
                onChangeText={(valor) => {
                  setEmail(valor);
                  setErro(undefined);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                editable={!enviando}
                returnKeyType="go"
                onSubmitEditing={() => void enviar()}
              />
              {erro && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {erro}
                </Text>
              )}
            </View>

            <MotionPressable
              accessibilityLabel="Enviar código"
              accessibilityRole="button"
              accessibilityState={{ disabled: enviando, busy: enviando }}
              disabled={enviando}
              onPress={() => void enviar()}
              style={[styles.primaryButton, enviando && styles.disabled]}
            >
              {enviando ? (
                <>
                  <ActivityIndicator color={Caldera.obsidian} />
                  <Text style={styles.buttonText}>Enviando…</Text>
                </>
              ) : (
                <>
                  <Send color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Enviar código</Text>
                </>
              )}
            </MotionPressable>
            <MotionPressable
              accessibilityLabel="Voltar ao login"
              accessibilityRole="button"
              accessibilityState={{ disabled: enviando }}
              disabled={enviando}
              onPress={() => onVoltar(email.trim())}
              style={styles.secondaryButton}
            >
              <ArrowLeft color={Caldera.obsidian} size={18} />
              <Text style={styles.buttonText}>Voltar ao login</Text>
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
    padding: 14,
    fontFamily: BodyFont.regular,
    fontSize: 16,
  },
  inputError: { borderColor: "#a32316" },
  error: {
    color: "#a32316",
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
