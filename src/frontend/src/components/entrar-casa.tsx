import { useEffect, useRef, useState } from "react";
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
import { ArrowLeft, DoorOpen, Ticket } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BotaoVoltar } from "@/components/botao-voltar";
import { styles as ui } from "@/components/gerenciamento-ui";
import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import { entrarCasa, type Casa } from "@/services/casas-api";

export function EntrarCasa({
  onVoltar,
  onEntrada,
}: {
  onVoltar: () => void;
  onEntrada: (casa: Casa, signal?: AbortSignal) => Promise<void>;
}) {
  const { width } = useWindowDimensions();
  const compacto = width < 720;
  const [convite, setConvite] = useState("");
  const [erroConvite, setErroConvite] = useState<string>();
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [casaConfirmada, setCasaConfirmada] = useState<Casa | null>(null);
  const emAndamento = useRef(false);
  const requisicao = useRef<AbortController | null>(null);
  const conviteInput = useRef<TextInput>(null);

  useEffect(() => {
    const controlador = new AbortController();
    requisicao.current = controlador;
    return () => controlador.abort();
  }, []);

  async function enviar() {
    if (emAndamento.current) return;
    setErro(undefined);
    setErroConvite(undefined);
    if (!casaConfirmada && !convite.trim()) {
      setErroConvite("Informe o código ou o link de convite recebido.");
      conviteInput.current?.focus();
      return;
    }

    emAndamento.current = true;
    setEnviando(true);
    const signal = requisicao.current?.signal;
    let casa = casaConfirmada;
    try {
      if (!casa) {
        casa = await entrarCasa(convite, signal);
        if (signal?.aborted) return;
        setCasaConfirmada(casa);
        setConvite("");
      }
      await onEntrada(casa, signal);
    } catch (falha) {
      if (signal?.aborted) return;
      if (casa) {
        setErro(
          "Sua entrada foi confirmada, mas não foi possível abrir a casa. Tente abrir novamente.",
        );
      } else if (falha instanceof ErroApi) {
        const mensagensConvite = falha.validacoes.filter(
          (validacao) =>
            validacao.loc[0] === "body" && validacao.loc[1] === "convite",
        );
        const mensagensGerais = falha.validacoes.filter(
          (validacao) =>
            validacao.loc[0] !== "body" || validacao.loc[1] !== "convite",
        );
        if (falha.status === 400) {
          setErroConvite(
            `${falha.message} Peça um novo convite ao administrador.`,
          );
        } else if (mensagensConvite.length) {
          setErroConvite(
            mensagensConvite.map((validacao) => validacao.msg).join(" "),
          );
        }
        if (mensagensGerais.length) {
          setErro(mensagensGerais.map((validacao) => validacao.msg).join(" "));
        } else if (falha.status !== 400 && !mensagensConvite.length) {
          setErro(falha.message);
        }
        if (falha.status === 400 || mensagensConvite.length)
          conviteInput.current?.focus();
      } else if (falha instanceof TypeError) {
        setErro(
          "Não foi possível confirmar sua entrada. Verifique sua conexão e tente novamente.",
        );
      } else {
        setErro("Não foi possível entrar na casa. Tente novamente.");
      }
    } finally {
      emAndamento.current = false;
      if (!signal?.aborted) setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={ui.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[ui.page, compacto && ui.pageSmall]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={ui.content}>
            {!enviando && <BotaoVoltar onPress={onVoltar} />}

            <View style={[ui.card, compacto && ui.cardSmall, styles.card]}>
              <Text style={ui.eyebrow}>TETO JUSTO</Text>
              <Text
                accessibilityRole="header"
                style={[ui.title, compacto && ui.titleSmall]}
              >
                {casaConfirmada ? "CONVITE ACEITO" : "ENTRE NA CASA"}
              </Text>
              <Text style={ui.text}>
                {casaConfirmada
                  ? `Você já faz parte de ${casaConfirmada.nome}. Abra a casa para continuar.`
                  : "Digite o código curto ou cole o link de convite enviado pelo administrador da casa."}
              </Text>

              {!casaConfirmada && (
                <View style={styles.field}>
                  <Text style={ui.label}>Código ou link do convite</Text>
                  <TextInput
                    ref={conviteInput}
                    accessibilityLabel="Convite da casa"
                    aria-invalid={Boolean(erroConvite)}
                    aria-describedby={
                      erroConvite ? "erro-convite-casa" : undefined
                    }
                    placeholder="Ex.: K7M9-P2X4 ou link do convite"
                    placeholderTextColor="#666"
                    value={convite}
                    onChangeText={(valor) => {
                      setConvite(valor);
                      setErroConvite(undefined);
                      setErro(undefined);
                    }}
                    editable={!enviando}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    spellCheck={false}
                    autoComplete="off"
                    returnKeyType="go"
                    onSubmitEditing={() => void enviar()}
                    style={[
                      ui.input,
                      styles.codeInput,
                      erroConvite && styles.inputError,
                    ]}
                  />
                  {erroConvite && (
                    <Text
                      nativeID="erro-convite-casa"
                      accessibilityRole="alert"
                      style={ui.error}
                    >
                      {erroConvite}
                    </Text>
                  )}
                  <Text style={styles.help}>
                    O convite vale por 24 horas. Se estiver vencido, peça um
                    novo ao administrador.
                  </Text>
                </View>
              )}

              {erro && (
                <Text accessibilityRole="alert" style={ui.error}>
                  {erro}
                </Text>
              )}

              <View style={ui.row}>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    casaConfirmada ? "Abrir casa" : "Entrar na casa"
                  }
                  accessibilityState={{ disabled: enviando, busy: enviando }}
                  disabled={enviando}
                  onPress={() => void enviar()}
                  style={[
                    ui.button,
                    ui.primaryButton,
                    enviando && styles.dimmed,
                  ]}
                >
                  {enviando ? (
                    <>
                      <ActivityIndicator
                        color={Caldera.obsidian}
                        accessibilityLabel="Confirmando sua entrada"
                      />
                      <Text style={ui.buttonText}>Entrando…</Text>
                    </>
                  ) : (
                    <>
                      {casaConfirmada ? (
                        <DoorOpen color={Caldera.obsidian} size={18} />
                      ) : (
                        <Ticket color={Caldera.obsidian} size={18} />
                      )}
                      <Text style={ui.buttonText}>
                        {casaConfirmada ? "Abrir casa" : "Entrar na casa"}
                      </Text>
                    </>
                  )}
                </MotionPressable>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: enviando }}
                  disabled={enviando}
                  onPress={onVoltar}
                  style={[ui.button, enviando && styles.dimmed]}
                >
                  <ArrowLeft color={Caldera.obsidian} size={18} />
                  <Text style={ui.buttonText}>Voltar às casas</Text>
                </MotionPressable>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
    backgroundColor: "transparent",
    borderRadius: 0,
    padding: 0,
  },
  field: { gap: Spacing.two },
  codeInput: {
    fontFamily: BodyFont.medium,
  },
  inputError: { borderColor: "#a32316" },
  help: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  dimmed: { opacity: 0.6 },
});
