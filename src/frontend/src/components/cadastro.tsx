import { useRouter } from "expo-router";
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
import { ArrowLeft, FileText, UserPlus } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  solicitarCodigoVerificacao,
  type DadosConta,
} from "@/services/autenticacao-api";
import { validarCadastro, type ErrosCadastro } from "@/utils/cadastro";

export function CadastroScreen({
  avisoConvite,
  emailInicial,
  onVoltar,
  onCodigoEnviado,
}: {
  avisoConvite?: string;
  emailInicial: string;
  onVoltar: (email: string) => void;
  onCodigoEnviado: (dados: DadosConta, tokenVerificacao: string) => void;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compacto = width < 600;
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState(emailInicial);
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [errosCampos, setErrosCampos] = useState<ErrosCadastro>({});
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const envioEmAndamento = useRef(false);
  const nomeInput = useRef<TextInput>(null);
  const emailInput = useRef<TextInput>(null);
  const senhaInput = useRef<TextInput>(null);
  const confirmacaoInput = useRef<TextInput>(null);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const retorno = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!enviando) onVoltar(email.trim());
      return true;
    });
    return () => retorno.remove();
  }, [email, enviando, onVoltar]);

  function focarPrimeiroErro(erros: ErrosCadastro) {
    if (erros.nome) nomeInput.current?.focus();
    else if (erros.email) emailInput.current?.focus();
    else if (erros.senha) senhaInput.current?.focus();
    else if (erros.confirmacao) confirmacaoInput.current?.focus();
  }

  async function enviar() {
    if (envioEmAndamento.current) return;
    const validacao = validarCadastro({ nome, email, senha, confirmacao });
    setErrosCampos(validacao);
    setErro(undefined);
    if (Object.keys(validacao).length) {
      focarPrimeiroErro(validacao);
      return;
    }

    envioEmAndamento.current = true;
    setEnviando(true);
    try {
      const dados = { nome: nome.trim(), email: email.trim(), senha };
      const token = await solicitarCodigoVerificacao(dados);
      setSenha("");
      setConfirmacao("");
      onCodigoEnviado(dados, token);
    } catch (falha) {
      if (falha instanceof ErroApi && falha.status === 400) {
        setErrosCampos({
          email: "Este e-mail já está cadastrado. Entre na sua conta.",
        });
        emailInput.current?.focus();
      } else if (falha instanceof ErroApi && falha.status === 422) {
        const campos: ErrosCadastro = {};
        for (const validacao of falha.validacoes) {
          if (validacao.loc[0] !== "body") continue;
          if (validacao.loc[1] === "nome") campos.nome = "Informe seu nome.";
          else if (validacao.loc[1] === "email") {
            campos.email = "Informe um e-mail válido.";
          } else if (validacao.loc[1] === "senha") {
            campos.senha = validacao.msg;
          }
        }
        setErrosCampos(campos);
        setErro(
          Object.keys(campos).length
            ? undefined
            : "Confira os dados informados.",
        );
        focarPrimeiroErro(campos);
      } else if (falha instanceof ErroApi && falha.status === 429) {
        setErro("Muitas tentativas. Aguarde um pouco para pedir outro código.");
      } else if (falha instanceof ErroApi && falha.status === 503) {
        setErro(
          "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
        );
      } else if (falha instanceof TypeError) {
        setErro(
          "Não foi possível conectar ao servidor. Verifique sua conexão.",
        );
      } else {
        setErro("Não foi possível criar sua conta. Tente novamente.");
      }
    } finally {
      envioEmAndamento.current = false;
      setEnviando(false);
    }
  }

  function alterarCampo(campo: keyof ErrosCadastro, valor: string) {
    setErrosCampos((atuais) => ({ ...atuais, [campo]: undefined }));
    setErro(undefined);
    if (campo === "nome") setNome(valor);
    else if (campo === "email") setEmail(valor);
    else if (campo === "senha") setSenha(valor);
    else setConfirmacao(valor);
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
              CRIE SUA CONTA.
            </Text>
            <Text style={styles.subtitle}>
              Enviaremos um código de verificação para o seu e-mail.
            </Text>

            {avisoConvite && (
              <View style={styles.inviteBanner}>
                <Text style={styles.inviteText}>{avisoConvite}</Text>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>Nome</Text>
              <TextInput
                ref={nomeInput}
                accessibilityLabel="Nome"
                style={[styles.input, errosCampos.nome && styles.inputError]}
                placeholder="Seu nome"
                placeholderTextColor="#666"
                value={nome}
                onChangeText={(valor) => alterarCampo("nome", valor)}
                autoComplete="name"
                autoCapitalize="words"
                editable={!enviando}
                returnKeyType="next"
                onSubmitEditing={() => emailInput.current?.focus()}
              />
              {errosCampos.nome && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {errosCampos.nome}
                </Text>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>E-mail</Text>
              <TextInput
                ref={emailInput}
                accessibilityLabel="E-mail"
                style={[styles.input, errosCampos.email && styles.inputError]}
                placeholder="Seu e-mail"
                placeholderTextColor="#666"
                value={email}
                onChangeText={(valor) => alterarCampo("email", valor)}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                editable={!enviando}
                returnKeyType="next"
                onSubmitEditing={() => senhaInput.current?.focus()}
              />
              {errosCampos.email && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {errosCampos.email}
                </Text>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Senha</Text>
              <TextInput
                ref={senhaInput}
                accessibilityLabel="Senha para cadastro"
                style={[styles.input, errosCampos.senha && styles.inputError]}
                placeholder="Crie uma senha"
                placeholderTextColor="#666"
                value={senha}
                onChangeText={(valor) => alterarCampo("senha", valor)}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                secureTextEntry
                editable={!enviando}
                returnKeyType="next"
                onSubmitEditing={() => confirmacaoInput.current?.focus()}
              />
              {errosCampos.senha && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {errosCampos.senha}
                </Text>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Confirme a senha</Text>
              <TextInput
                ref={confirmacaoInput}
                accessibilityLabel="Confirme a senha"
                style={[
                  styles.input,
                  errosCampos.confirmacao && styles.inputError,
                ]}
                placeholder="Repita sua senha"
                placeholderTextColor="#666"
                value={confirmacao}
                onChangeText={(valor) => alterarCampo("confirmacao", valor)}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                secureTextEntry
                editable={!enviando}
                returnKeyType="go"
                onSubmitEditing={() => void enviar()}
              />
              {errosCampos.confirmacao && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {errosCampos.confirmacao}
                </Text>
              )}
            </View>

            {erro && (
              <Text accessibilityRole="alert" style={styles.error}>
                {erro}
              </Text>
            )}

            <MotionPressable
              accessibilityRole="link"
              disabled={enviando}
              onPress={() => router.push("/termos")}
              style={styles.termsLink}
            >
              <FileText color={Caldera.obsidian} size={16} />
              <Text style={styles.termsText}>
                Ao criar sua conta, você concorda com os Termos de Uso.
              </Text>
            </MotionPressable>

            <MotionPressable
              accessibilityLabel="Criar conta"
              accessibilityRole="button"
              accessibilityState={{ disabled: enviando, busy: enviando }}
              disabled={enviando}
              onPress={() => void enviar()}
              style={[styles.primaryButton, enviando && styles.disabled]}
            >
              {enviando ? (
                <>
                  <ActivityIndicator color={Caldera.obsidian} />
                  <Text style={styles.buttonText}>Enviando código…</Text>
                </>
              ) : (
                <>
                  <UserPlus color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Criar conta</Text>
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
              <Text style={styles.buttonText}>Já tenho conta</Text>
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
  inputError: { borderColor: "#a32316" },
  error: {
    color: "#a32316",
    fontFamily: BodyFont.medium,
    lineHeight: 22,
  },
  termsLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: 4,
  },
  termsText: {
    flex: 1,
    color: Caldera.obsidian,
    fontFamily: BodyFont.regular,
    fontSize: 13,
    lineHeight: 18,
    textDecorationLine: "underline",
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
