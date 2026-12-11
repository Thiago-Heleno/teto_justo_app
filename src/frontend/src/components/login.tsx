import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  FileText,
  KeyRound,
  LogIn,
  Smartphone,
  UserPlus,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import { entrar } from "@/services/autenticacao-api";

export function LoginScreen({
  aviso,
  avisoConvite,
  emailInicial = "",
  mensagemCadastro,
  onCriarConta,
  onEsqueciSenha,
  onIniciarLogin,
}: {
  aviso?: string;
  avisoConvite?: string;
  emailInicial?: string;
  mensagemCadastro?: string;
  onCriarConta: (email: string) => void;
  onEsqueciSenha: (email: string) => void;
  onIniciarLogin: () => void;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compacto = width < 600;
  const [email, setEmail] = useState(emailInicial);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const envioEmAndamento = useRef(false);

  async function fazerLogin() {
    if (envioEmAndamento.current) return;
    onIniciarLogin();
    if (!email.trim() || !senha) {
      setErro("Preencha seu e-mail e sua senha.");
      return;
    }
    envioEmAndamento.current = true;
    setEnviando(true);
    setErro(undefined);
    try {
      await entrar(email, senha);
      setSenha("");
    } catch (falha) {
      let mensagem = "Não foi possível entrar. Tente novamente em instantes.";
      if (falha instanceof ErroApi) {
        if (falha.status === 401) mensagem = "E-mail ou senha inválidos.";
        else if (falha.status === 429) {
          const segundos = falha.retryAfter;
          mensagem = segundos
            ? `Muitas tentativas. Tente novamente em ${segundos >= 60 ? `${Math.ceil(segundos / 60)} min` : `${segundos} s`}.`
            : "Muitas tentativas. Aguarde antes de tentar novamente.";
        } else if (falha.status === 503)
          mensagem =
            "Login temporariamente indisponível. Tente novamente mais tarde.";
        else if (falha.status === 422)
          mensagem = "Confira o e-mail e a senha informados.";
      } else if (falha instanceof TypeError) {
        mensagem =
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
      }
      setErro(mensagem);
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
              ENTRE NA SUA CASA.
            </Text>
            <Text style={styles.subtitle}>
              Use sua conta para acompanhar as tarefas e a pontuação.
            </Text>

            {avisoConvite && (
              <View style={styles.inviteBanner}>
                <Text style={styles.inviteText}>{avisoConvite}</Text>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>E-mail</Text>
              <TextInput
                accessibilityLabel="E-mail"
                style={styles.input}
                placeholder="Seu e-mail"
                placeholderTextColor="#666"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                editable={!enviando}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Senha</Text>
              <TextInput
                accessibilityLabel="Senha"
                style={styles.input}
                placeholder="Sua senha"
                placeholderTextColor="#666"
                value={senha}
                onChangeText={setSenha}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                secureTextEntry
                editable={!enviando}
                returnKeyType="go"
                onSubmitEditing={() => void fazerLogin()}
              />
            </View>

            {(erro || aviso) && (
              <Text accessibilityRole="alert" style={styles.error}>
                {erro || aviso}
              </Text>
            )}
            {mensagemCadastro && (
              <Text accessibilityRole="alert" style={styles.success}>
                {mensagemCadastro}
              </Text>
            )}

            <MotionPressable
              accessibilityLabel="Entrar"
              accessibilityRole="button"
              accessibilityState={{ disabled: enviando, busy: enviando }}
              aria-busy={enviando}
              disabled={enviando}
              onPress={() => void fazerLogin()}
              style={[styles.primaryButton, enviando && styles.disabled]}
            >
              {enviando ? (
                <>
                  <ActivityIndicator color={Caldera.obsidian} />
                  <Text style={styles.buttonText}>Entrando…</Text>
                </>
              ) : (
                <>
                  <LogIn color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Entrar</Text>
                </>
              )}
            </MotionPressable>

            <View style={styles.linksRow}>
              <MotionPressable
                accessibilityLabel="Esqueci minha senha"
                accessibilityRole="button"
                accessibilityState={{ disabled: enviando }}
                disabled={enviando}
                onPress={() => onEsqueciSenha(email.trim())}
                style={styles.secondaryButton}
              >
                <KeyRound color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>Esqueci minha senha</Text>
              </MotionPressable>
              <MotionPressable
                accessibilityLabel="Criar conta"
                accessibilityRole="button"
                accessibilityState={{ disabled: enviando }}
                disabled={enviando}
                onPress={() => onCriarConta(email.trim())}
                style={styles.secondaryButton}
              >
                <UserPlus color={Caldera.obsidian} size={18} />
                <Text style={styles.buttonText}>Criar conta</Text>
              </MotionPressable>
            </View>

            <View style={styles.footerLinks}>
              {Platform.OS === "web" && (
                <MotionPressable
                  accessibilityRole="link"
                  disabled={enviando}
                  onPress={() => router.push("/instalar-iphone")}
                  style={styles.textLink}
                >
                  <Smartphone color={Caldera.obsidian} size={16} />
                  <Text style={styles.textLinkLabel}>
                    Como instalar no iPhone
                  </Text>
                </MotionPressable>
              )}
              <MotionPressable
                accessibilityRole="link"
                disabled={enviando}
                onPress={() => router.push("/termos")}
                style={styles.textLink}
              >
                <FileText color={Caldera.obsidian} size={16} />
                <Text style={styles.textLinkLabel}>Termos de Uso</Text>
              </MotionPressable>
            </View>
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
  inviteBanner: {
    backgroundColor: Caldera.sulfur,
    borderRadius: 16,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
  },
  inviteText: {
    fontFamily: BodyFont.medium,
    fontSize: 14,
    lineHeight: 20,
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
    marginTop: Spacing.one,
  },
  secondaryButton: {
    flexGrow: 1,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    paddingHorizontal: Spacing.three,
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
  linksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  footerLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: 1,
    borderTopColor: Caldera.pumice,
  },
  textLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  textLinkLabel: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 14,
    textDecorationLine: "underline",
  },
  disabled: { opacity: 0.6 },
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
});
