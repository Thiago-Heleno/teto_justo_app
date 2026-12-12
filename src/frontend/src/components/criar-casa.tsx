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
import { ArrowLeft, DoorOpen, Plus } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BotaoVoltar } from "@/components/botao-voltar";
import { styles as ui } from "@/components/gerenciamento-ui";
import { MotionPressable } from "@/components/motion-pressable";
import { SeletorPoliticaReclamacao } from "@/components/seletor-politica-reclamacao";
import { Caldera, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  criarCasa,
  type Casa,
  type CasaCriar,
  type PoliticaReclamacao,
} from "@/services/casas-api";

type ErrosCampos = Partial<Record<keyof CasaCriar, string>>;

export function CriarCasa({
  onVoltar,
  onCriada,
}: {
  onVoltar: () => void;
  onCriada: (casa: Casa, signal?: AbortSignal) => Promise<void>;
}) {
  const { width } = useWindowDimensions();
  const compacto = width < 720;
  const [nome, setNome] = useState("");
  const [endereco, setEndereco] = useState("");
  const [politicaReclamacao, setPoliticaReclamacao] =
    useState<PoliticaReclamacao>("nenhuma");
  const [errosCampos, setErrosCampos] = useState<ErrosCampos>({});
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [casaCriada, setCasaCriada] = useState<Casa | null>(null);
  const emAndamento = useRef(false);
  const requisicao = useRef<AbortController | null>(null);
  const nomeInput = useRef<TextInput>(null);
  const enderecoInput = useRef<TextInput>(null);

  useEffect(() => {
    const controlador = new AbortController();
    requisicao.current = controlador;
    return () => controlador.abort();
  }, []);

  async function enviar() {
    if (emAndamento.current) return;
    const validacao: ErrosCampos = {};
    if (!nome.trim()) validacao.nome = "Informe o nome da casa.";
    if (!endereco.trim()) validacao.endereco = "Informe o endereço da casa.";
    setErrosCampos(validacao);
    setErro(undefined);
    if (validacao.nome || validacao.endereco) {
      (validacao.nome ? nomeInput : enderecoInput).current?.focus();
      return;
    }

    emAndamento.current = true;
    setEnviando(true);
    const signal = requisicao.current?.signal;
    let criada = casaCriada;
    try {
      if (!criada) {
        criada = await criarCasa(
          { nome, endereco, politica_reclamacao: politicaReclamacao },
          signal,
        );
        if (signal?.aborted) return;
        setCasaCriada(criada);
      }
      await onCriada(criada, signal);
    } catch (falha) {
      if (signal?.aborted) return;
      if (criada) {
        setErro(
          "Sua casa foi criada, mas não foi possível abri-la. Tente abrir novamente.",
        );
      } else if (falha instanceof ErroApi) {
        const campos: ErrosCampos = {};
        const gerais: string[] = [];
        for (const validacao of falha.validacoes) {
          const campo = validacao.loc[1];
          if (validacao.loc[0] === "body" && campo === "nome") {
            campos.nome = [campos.nome, validacao.msg]
              .filter(Boolean)
              .join(" ");
          } else if (validacao.loc[0] === "body" && campo === "endereco") {
            campos.endereco = [campos.endereco, validacao.msg]
              .filter(Boolean)
              .join(" ");
          } else {
            gerais.push(validacao.msg);
          }
        }
        setErrosCampos(campos);
        if (gerais.length) setErro(gerais.join(" "));
        else if (!campos.nome && !campos.endereco) setErro(falha.message);
        if (campos.nome) nomeInput.current?.focus();
        else if (campos.endereco) enderecoInput.current?.focus();
      } else if (falha instanceof TypeError) {
        setErro(
          "Não foi possível confirmar a criação. Verifique sua conexão e confira a lista de casas antes de tentar novamente.",
        );
      } else {
        setErro("Não foi possível criar a casa. Tente novamente.");
      }
    } finally {
      emAndamento.current = false;
      if (!signal?.aborted) setEnviando(false);
    }
  }

  const editavel = !enviando && !casaCriada;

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
                {casaCriada ? "CASA CRIADA" : "CRIE SUA CASA"}
              </Text>
              <Text style={ui.text}>
                {casaCriada
                  ? "Tudo pronto. Abra sua casa para começar."
                  : "Dê um nome ao seu lar. Você será o administrador e poderá organizar as tarefas da casa."}
              </Text>

              <View style={styles.field}>
                <Text style={ui.label}>Nome da casa</Text>
                <TextInput
                  ref={nomeInput}
                  accessibilityLabel="Nome da casa"
                  aria-invalid={Boolean(errosCampos.nome)}
                  aria-describedby={
                    errosCampos.nome ? "erro-nome-casa" : undefined
                  }
                  placeholder="Ex.: Casa das Flores"
                  placeholderTextColor="#666"
                  value={nome}
                  onChangeText={(valor) => {
                    setNome(valor);
                    setErrosCampos((atuais) => ({
                      ...atuais,
                      nome: undefined,
                    }));
                  }}
                  editable={editavel}
                  autoCapitalize="sentences"
                  returnKeyType="next"
                  onSubmitEditing={() => enderecoInput.current?.focus()}
                  style={[ui.input, errosCampos.nome && styles.inputError]}
                />
                {errosCampos.nome && (
                  <Text
                    nativeID="erro-nome-casa"
                    accessibilityRole="alert"
                    style={ui.error}
                  >
                    {errosCampos.nome}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={ui.label}>Endereço</Text>
                <TextInput
                  ref={enderecoInput}
                  accessibilityLabel="Endereço"
                  aria-invalid={Boolean(errosCampos.endereco)}
                  aria-describedby={
                    errosCampos.endereco ? "erro-endereco-casa" : undefined
                  }
                  placeholder="Rua, número e cidade"
                  placeholderTextColor="#666"
                  value={endereco}
                  onChangeText={(valor) => {
                    setEndereco(valor);
                    setErrosCampos((atuais) => ({
                      ...atuais,
                      endereco: undefined,
                    }));
                  }}
                  editable={editavel}
                  autoCapitalize="words"
                  autoComplete="street-address"
                  returnKeyType="go"
                  onSubmitEditing={() => void enviar()}
                  style={[ui.input, errosCampos.endereco && styles.inputError]}
                />
                {errosCampos.endereco && (
                  <Text
                    nativeID="erro-endereco-casa"
                    accessibilityRole="alert"
                    style={ui.error}
                  >
                    {errosCampos.endereco}
                  </Text>
                )}
              </View>

              <SeletorPoliticaReclamacao
                valor={politicaReclamacao}
                editavel={editavel}
                onChange={setPoliticaReclamacao}
              />

              {erro && (
                <Text accessibilityRole="alert" style={ui.error}>
                  {erro}
                </Text>
              )}

              <View style={ui.row}>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={casaCriada ? "Abrir casa" : "Criar casa"}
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
                        accessibilityLabel="Salvando sua casa"
                      />
                      <Text style={ui.buttonText}>Salvando…</Text>
                    </>
                  ) : (
                    <>
                      {casaCriada ? (
                        <DoorOpen color={Caldera.obsidian} size={18} />
                      ) : (
                        <Plus color={Caldera.obsidian} size={18} />
                      )}
                      <Text style={ui.buttonText}>
                        {casaCriada ? "Abrir casa" : "Criar casa"}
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
  inputError: { borderColor: "#a32316" },
  dimmed: { opacity: 0.6 },
});
