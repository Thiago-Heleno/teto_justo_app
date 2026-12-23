import * as Clipboard from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  Copy,
  Link2,
  RefreshCw,
  Share2,
  UserPlus,
  X,
} from "lucide-react-native";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import {
  criarConviteCasa,
  type Casa,
  type ConviteCasa,
} from "@/services/casas-api";
import { montarLinkConvite } from "@/utils/convite";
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
  const [copiando, setCopiando] = useState<"link" | "codigo" | null>(null);
  const [copiado, setCopiado] = useState<"link" | "codigo" | null>(null);
  const [expirado, setExpirado] = useState(false);
  const [semPermissao, setSemPermissao] = useState(false);
  const requisicao = useRef<AbortController | null>(null);
  const emAndamento = useRef(false);

  const linkConvite = convite
    ? montarLinkConvite(convite.convite, convite.link)
    : "";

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
    setCopiado(null);
    setCopiando(null);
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

  async function copiarTexto(texto: string, tipo: "link" | "codigo") {
    if (!convite || copiando) return;
    if (Date.parse(convite.expira_em) <= Date.now()) {
      setExpirado(true);
      return;
    }
    const signal = requisicao.current?.signal;
    setCopiando(tipo);
    setCopiado(null);
    setErro(undefined);
    try {
      if (Platform.OS === "web") {
        await navigator.clipboard.writeText(texto);
      } else {
        await Clipboard.setStringAsync(texto);
      }
      if (signal?.aborted) return;
      setCopiado(tipo);
    } catch {
      if (!signal?.aborted) {
        setErro(
          "Não foi possível copiar. Selecione o texto do convite e copie manualmente.",
        );
      }
    } finally {
      if (!signal?.aborted) setCopiando(null);
    }
  }

  async function compartilhar() {
    if (!convite || !linkConvite) return;
    if (Date.parse(convite.expira_em) <= Date.now()) {
      setExpirado(true);
      return;
    }
    setErro(undefined);
    const mensagem = `Entre na casa ${casa.nome} no Teto Justo usando o link ${linkConvite} (código: ${convite.convite}).`;
    try {
      if (
        Platform.OS === "web" &&
        typeof navigator !== "undefined" &&
        navigator.share
      ) {
        await navigator.share({
          title: `Convite para ${casa.nome} · Teto Justo`,
          text: mensagem,
          url: linkConvite,
        });
        return;
      }
      await Share.share({ message: mensagem, url: linkConvite });
    } catch {
      // Cancelamento do diálogo de compartilhamento ou fallback para cópia.
      await copiarTexto(linkConvite, "link");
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
        Envie o link para a pessoa abrir direto no Teto Justo, ou passe apenas o
        código curto para digitar em “Entrar por convite”.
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
            <View style={styles.blocks}>
              <View style={styles.block}>
                <Text style={styles.blockLabel}>Link de convite</Text>
                <TextInput
                  accessibilityLabel="Link de convite gerado"
                  value={linkConvite}
                  readOnly
                  selectTextOnFocus
                  style={styles.linkInput}
                />
                <View style={styles.actions}>
                  <MotionPressable
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: Boolean(copiando),
                      busy: copiando === "link",
                    }}
                    disabled={Boolean(copiando)}
                    onPress={() => void copiarTexto(linkConvite, "link")}
                    style={[styles.button, styles.primaryButton]}
                  >
                    <Link2 color={Caldera.obsidian} size={18} />
                    <Text style={styles.buttonText}>
                      {copiando === "link" ? "Copiando…" : "Copiar link"}
                    </Text>
                  </MotionPressable>
                  <MotionPressable
                    accessibilityRole="button"
                    onPress={() => void compartilhar()}
                    style={styles.button}
                  >
                    <Share2 color={Caldera.obsidian} size={18} />
                    <Text style={styles.buttonText}>Compartilhar</Text>
                  </MotionPressable>
                </View>
              </View>

              <View style={styles.block}>
                <Text style={styles.blockLabel}>Código curto</Text>
                <View style={styles.codeRow}>
                  <TextInput
                    accessibilityLabel="Código curto do convite"
                    value={convite.convite}
                    readOnly
                    selectTextOnFocus
                    style={styles.shortCodeInput}
                  />
                  <MotionPressable
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: Boolean(copiando),
                      busy: copiando === "codigo",
                    }}
                    disabled={Boolean(copiando)}
                    onPress={() => void copiarTexto(convite.convite, "codigo")}
                    style={styles.button}
                  >
                    <Copy color={Caldera.obsidian} size={18} />
                    <Text style={styles.buttonText}>
                      {copiando === "codigo" ? "Copiando…" : "Copiar código"}
                    </Text>
                  </MotionPressable>
                </View>
              </View>
            </View>
          )}
          {copiado && !expirado && (
            <Text accessibilityLiveRegion="polite" style={styles.description}>
              {copiado === "link"
                ? "Link copiado. Agora envie para o novo morador."
                : "Código copiado. Agora envie para o novo morador."}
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
    fontFamily: BodyFont.medium,
    fontSize: 16,
    lineHeight: 24,
  },
  blocks: { gap: Spacing.three },
  block: { gap: Spacing.two },
  blockLabel: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.semibold,
    fontSize: 14,
  },
  linkInput: {
    color: Caldera.obsidian,
    backgroundColor: Caldera.limestone,
    borderColor: Caldera.obsidian,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontFamily: BodyFont.regular,
    fontSize: 14,
  },
  codeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.two,
  },
  shortCodeInput: {
    color: Caldera.obsidian,
    backgroundColor: Caldera.limestone,
    borderColor: Caldera.obsidian,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontFamily: CompactFont,
    fontSize: 24,
    letterSpacing: 1.5,
    minWidth: 160,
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
    fontFamily: BodyFont.medium,
    fontSize: 16,
    flexShrink: 1,
  },
  error: { color: "#a32316", lineHeight: 22, fontFamily: BodyFont.regular },
});
