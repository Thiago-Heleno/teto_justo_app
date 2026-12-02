import * as Clipboard from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Copy, RefreshCw, UserPlus, X } from "lucide-react-native";

import { MotionPressable } from "@/components/motion-pressable";
import { Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  criarConviteCasa,
  type Casa,
  type ConviteCasa,
} from "@/services/casas-api";
export function ConvidarMorador({
  casa,
  usuarioId,
  estiloBotao,
}: {
  casa: Casa;
  usuarioId: string;
  estiloBotao?: StyleProp<ViewStyle>;
}) {
  if (usuarioId !== casa.fk_usuario_id) return null;
  return <EmissaoConvite key={casa.id} casa={casa} estiloBotao={estiloBotao} />;
}

function EmissaoConvite({
  casa,
  estiloBotao,
}: {
  casa: Casa;
  estiloBotao?: StyleProp<ViewStyle>;
}) {
  const [aberto, setAberto] = useState(false);
  const [convite, setConvite] = useState<ConviteCasa>();
  const [erro, setErro] = useState<string>();
  const [gerando, setGerando] = useState(false);
  const [copiando, setCopiando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [expirado, setExpirado] = useState(false);
  const [semPermissao, setSemPermissao] = useState(false);
  const requisicao = useRef<AbortController | null>(null);
  const emAndamento = useRef(false);

  useEffect(() => () => requisicao.current?.abort(), []);

  useEffect(() => {
    if (!convite) return;
    const timer = setTimeout(
      () => setExpirado(true),
      Math.max(0, Date.parse(convite.expira_em) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [convite]);

  async function gerar() {
    if (emAndamento.current || semPermissao) return;
    emAndamento.current = true;
    requisicao.current?.abort();
    const controlador = new AbortController();
    requisicao.current = controlador;
    setAberto(true);
    setGerando(true);
    setConvite(undefined);
    setCopiado(false);
    setCopiando(false);
    setExpirado(false);
    setErro(undefined);
    try {
      const emitido = await criarConviteCasa(casa.id, controlador.signal);
      if (!controlador.signal.aborted) setConvite(emitido);
    } catch (falha) {
      if (controlador.signal.aborted) return;
      if (falha instanceof ErroApi) {
        setSemPermissao(falha.status === 403);
        setErro(falha.message);
      } else {
        setErro(
          "Não foi possível gerar o convite. Verifique sua conexão e tente novamente.",
        );
      }
    } finally {
      if (!controlador.signal.aborted) {
        emAndamento.current = false;
        setGerando(false);
      }
    }
  }

  function fechar() {
    requisicao.current?.abort();
    emAndamento.current = false;
    setAberto(false);
    setConvite(undefined);
    setErro(undefined);
  }

  async function copiar() {
    if (!convite || copiando) return;
    if (Date.parse(convite.expira_em) <= Date.now()) {
      setExpirado(true);
      return;
    }
    const signal = requisicao.current?.signal;
    setCopiando(true);
    setCopiado(false);
    setErro(undefined);
    try {
      if (Platform.OS === "web") {
        await navigator.clipboard.writeText(convite.convite);
      } else {
        await Clipboard.setStringAsync(convite.convite);
      }
      if (signal?.aborted) return;
      setCopiado(true);
    } catch {
      if (!signal?.aborted) {
        setErro(
          "Não foi possível copiar. Selecione o texto do convite e copie manualmente.",
        );
      }
    } finally {
      if (!signal?.aborted) setCopiando(false);
    }
  }

  if (!aberto) {
    if (semPermissao) return null;
    return (
      <MotionPressable
        accessibilityRole="button"
        onPress={() => void gerar()}
        style={[styles.button, styles.primaryButton, estiloBotao]}
      >
        <UserPlus color={Caldera.obsidian} size={18} />
        <Text style={styles.buttonText}>Convidar morador</Text>
      </MotionPressable>
    );
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Convite para {casa.nome}
      </Text>
      <Text style={styles.description}>
        Envie o convite para quem vai morar com você. Na outra conta, a pessoa
        deve escolher “Entrar por convite” na seleção de casas e colar o texto.
      </Text>
      {gerando && (
        <ActivityIndicator
          color={Caldera.obsidian}
          accessibilityLabel="Gerando convite"
        />
      )}
      {convite && (
        <>
          <Text style={styles.description}>
            Válido até {new Date(convite.expira_em).toLocaleString("pt-BR")}.{" "}
            Pode ser usado por mais de uma pessoa até expirar.
          </Text>
          {expirado ? (
            <Text accessibilityRole="alert" style={styles.error}>
              Este convite expirou. Gere um novo para convidar moradores.
            </Text>
          ) : (
            <TextInput
              accessibilityLabel="Convite gerado"
              value={convite.convite}
              readOnly
              multiline
              selectTextOnFocus
              style={styles.invitation}
            />
          )}
          {!expirado && (
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ disabled: copiando, busy: copiando }}
              disabled={copiando}
              onPress={() => void copiar()}
              style={[styles.button, styles.primaryButton]}
            >
              <Copy color={Caldera.obsidian} size={18} />
              <Text style={styles.buttonText}>
                {copiando ? "Copiando…" : "Copiar convite"}
              </Text>
            </MotionPressable>
          )}
          {copiado && !expirado && (
            <Text accessibilityLiveRegion="polite" style={styles.description}>
              Convite copiado. Agora envie para o novo morador.
            </Text>
          )}
        </>
      )}
      {erro && (
        <Text accessibilityRole="alert" style={styles.error}>
          {erro}
        </Text>
      )}
      <View style={styles.actions}>
        {!gerando && !semPermissao && (!convite || expirado) && (
          <MotionPressable
            accessibilityRole="button"
            onPress={() => void gerar()}
            style={styles.button}
          >
            <RefreshCw color={Caldera.obsidian} size={18} />
            <Text style={styles.buttonText}>
              {expirado ? "Gerar novo convite" : "Tentar novamente"}
            </Text>
          </MotionPressable>
        )}
        <MotionPressable
          accessibilityRole="button"
          onPress={fechar}
          style={styles.button}
        >
          <X color={Caldera.obsidian} size={18} />
          <Text style={styles.buttonText}>Fechar convite</Text>
        </MotionPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    padding: Spacing.four,
    borderRadius: 40,
    backgroundColor: Caldera.pumice,
    gap: Spacing.three,
  },
  title: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 32,
    lineHeight: 36,
  },
  description: {
    color: Caldera.obsidian,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500",
  },
  invitation: {
    color: Caldera.obsidian,
    backgroundColor: Caldera.limestone,
    borderColor: Caldera.obsidian,
    borderWidth: 1,
    borderRadius: 24,
    padding: Spacing.three,
    fontSize: 14,
    minHeight: 120,
    textAlignVertical: "top",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.three },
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
  primaryButton: { backgroundColor: Caldera.ember, borderColor: Caldera.ember },
  buttonText: {
    color: Caldera.obsidian,
    fontSize: 16,
    fontWeight: "500",
    flexShrink: 1,
  },
  error: { color: "#a32316", lineHeight: 22 },
});
