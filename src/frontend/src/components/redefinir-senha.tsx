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
import { ArrowLeft, KeyRound, RotateCw } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  redefinirSenha,
  solicitarRecuperacaoSenha,
} from "@/services/autenticacao-api";
import {
  somenteDigitosDoCodigo,
  TAMANHO_CODIGO,
  validarNovaSenha,
  type ErrosCadastro,
} from "@/utils/cadastro";
import {
  ESPERA_REENVIO_SEGUNDOS,
  mensagemDeErroRecuperacao,
} from "@/utils/recuperacao-senha";

export function RedefinirSenhaScreen({
  email,
  tokenInicial,
  onRedefinida,
  onVoltar,
}: {
  email: string;
  tokenInicial: string;
  onRedefinida: (email: string) => void;
  onVoltar: (email: string) => void;
}) {
  const { width } = useWindowDimensions();
  const compacto = width < 600;
  const [codigo, setCodigo] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [token, setToken] = useState(tokenInicial);
  const [errosCampos, setErrosCampos] = useState<ErrosCadastro>({});
  const [erroCodigo, setErroCodigo] = useState<string>();
  const [erro, setErro] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [espera, setEspera] = useState(ESPERA_REENVIO_SEGUNDOS);
  const ocupado = useRef(false);
  const senhaInput = useRef<TextInput>(null);
  const confirmacaoInput = useRef<TextInput>(null);
  const ocupadoTela = enviando || reenviando;

  useEffect(() => {
    if (espera <= 0) return;
    const temporizador = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(temporizador);
  }, [espera]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const retorno = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!ocupado.current) onVoltar(email);
      return true;
    });
    return () => retorno.remove();
  }, [email, onVoltar]);

  async function redefinir() {
    if (ocupado.current) return;
    const erroDoCodigo =
      codigo.length === TAMANHO_CODIGO
        ? undefined
        : `Digite os ${TAMANHO_CODIGO} dígitos do código.`;
    const erros = validarNovaSenha({ senha, confirmacao });
    setErroCodigo(erroDoCodigo);
    setErrosCampos(erros);
    setErro(undefined);
    setAviso(undefined);
    if (erroDoCodigo || Object.keys(erros).length) return;

    ocupado.current = true;
    setEnviando(true);
    try {
      await redefinirSenha(email, codigo, token, senha);
      setSenha("");
      setConfirmacao("");
      onRedefinida(email);
    } catch (falha) {
      if (falha instanceof ErroApi && falha.status === 400) {
        setErro(
          "Código inválido ou expirado. Confira o e-mail ou peça um novo código.",
        );
      } else if (falha instanceof ErroApi && falha.status === 422) {
        const mensagem = falha.validacoes.find(
          (validacao) => validacao.loc[1] === "nova_senha",
        )?.msg;
        if (mensagem) {
          setErrosCampos({ senha: mensagem });
          senhaInput.current?.focus();
        } else {
          setErro("Confira os dados informados.");
        }
      } else {
        setErro(
          mensagemDeErroRecuperacao(
            falha,
            "Não foi possível redefinir a senha. Tente novamente.",
          ),
        );
      }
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
      setToken(await solicitarRecuperacaoSenha(email));
      setCodigo("");
      setAviso("Se o e-mail estiver cadastrado, enviamos um novo código.");
      setEspera(ESPERA_REENVIO_SEGUNDOS);
    } catch (falha) {
      setErro(
        mensagemDeErroRecuperacao(
          falha,
          "Não foi possível enviar o código. Tente novamente.",
        ),
      );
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
              CRIE UMA NOVA SENHA.
            </Text>
            <Text style={styles.subtitle}>
              Se {email} estiver cadastrado, enviamos um código de{" "}
              {TAMANHO_CODIGO} dígitos para ele. O código vale por 10 minutos.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Código</Text>
              <TextInput
                accessibilityLabel="Código de verificação"
                style={[
                  styles.input,
                  styles.codeInput,
                  erroCodigo && styles.inputError,
                ]}
                placeholder="00000"
                placeholderTextColor="#777"
                value={codigo}
                onChangeText={(valor) => {
                  setCodigo(somenteDigitosDoCodigo(valor));
                  setErroCodigo(undefined);
                  setErro(undefined);
                }}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={TAMANHO_CODIGO}
                editable={!ocupadoTela}
                returnKeyType="next"
                onSubmitEditing={() => senhaInput.current?.focus()}
              />
              {erroCodigo && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {erroCodigo}
                </Text>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Nova senha</Text>
              <TextInput
                ref={senhaInput}
                accessibilityLabel="Nova senha"
                style={[styles.input, errosCampos.senha && styles.inputError]}
                placeholder="Crie uma senha"
                placeholderTextColor="#666"
                value={senha}
                onChangeText={(valor) => {
                  setSenha(valor);
                  setErrosCampos((atuais) => ({ ...atuais, senha: undefined }));
                  setErro(undefined);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                secureTextEntry
                editable={!ocupadoTela}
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
              <Text style={styles.label}>Confirme a nova senha</Text>
              <TextInput
                ref={confirmacaoInput}
                accessibilityLabel="Confirme a nova senha"
                style={[
                  styles.input,
                  errosCampos.confirmacao && styles.inputError,
                ]}
                placeholder="Repita a senha"
                placeholderTextColor="#666"
                value={confirmacao}
                onChangeText={(valor) => {
                  setConfirmacao(valor);
                  setErrosCampos((atuais) => ({
                    ...atuais,
                    confirmacao: undefined,
                  }));
                  setErro(undefined);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                secureTextEntry
                editable={!ocupadoTela}
                returnKeyType="go"
                onSubmitEditing={() => void redefinir()}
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
            {aviso && (
              <Text accessibilityRole="alert" style={styles.success}>
                {aviso}
              </Text>
            )}

            <MotionPressable
              accessibilityLabel="Redefinir senha"
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupadoTela, busy: enviando }}
              disabled={ocupadoTela}
              onPress={() => void redefinir()}
              style={[styles.primaryButton, ocupadoTela && styles.disabled]}
            >
              {enviando ? (
                <>
                  <ActivityIndicator color={Caldera.obsidian} />
                  <Text style={styles.buttonText}>Redefinindo…</Text>
                </>
              ) : (
                <>
                  <KeyRound color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Redefinir senha</Text>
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
              accessibilityLabel="Voltar ao login"
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupadoTela }}
              disabled={ocupadoTela}
              onPress={() => onVoltar(email)}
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
  codeInput: {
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
