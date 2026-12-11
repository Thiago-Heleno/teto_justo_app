import { Bell, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import {
  ativarWebPush,
  dispensarPromptNotificacoesPwa,
  podeExibirPromptNotificacoesPwa,
  precisaSincronizarWebPushSilenciosamente,
} from "@/services/web-push";

export function PromptNotificacoesPwa() {
  const [sincronizarSilencioso] = useState(
    () => Platform.OS === "web" && precisaSincronizarWebPushSilenciosamente(),
  );
  const [visivel, setVisivel] = useState(
    () =>
      Platform.OS === "web" &&
      !sincronizarSilencioso &&
      podeExibirPromptNotificacoesPwa(),
  );
  const [ativando, setAtivando] = useState(false);
  const [erro, setErro] = useState<string>();

  useEffect(() => {
    if (!sincronizarSilencioso) return;
    void ativarWebPush().catch(() => {});
  }, [sincronizarSilencioso]);

  if (Platform.OS !== "web" || !visivel) return null;

  async function permitir() {
    if (ativando) return;
    setAtivando(true);
    setErro(undefined);
    try {
      const ativado = await ativarWebPush();
      if (!ativado) {
        dispensarPromptNotificacoesPwa();
      }
      setVisivel(false);
    } catch (falha) {
      setErro(
        falha instanceof Error
          ? falha.message
          : "Não foi possível ativar as notificações agora.",
      );
    } finally {
      setAtivando(false);
    }
  }

  function agoraNao() {
    if (ativando) return;
    dispensarPromptNotificacoesPwa();
    setVisivel(false);
  }

  return (
    <Modal
      transparent
      animationType="fade"
      visible={visivel}
      onRequestClose={agoraNao}
    >
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.card}>
          <View style={styles.badge}>
            <Bell color={Caldera.obsidian} size={20} />
            <Text style={styles.eyebrow}>AVISOS NO APP INSTALADO</Text>
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            ATIVAR NOTIFICAÇÕES?
          </Text>
          <Text style={styles.body}>
            Receba lembretes de tarefas do dia, prazos vencendo e sorteios de
            rodízio diretamente no Teto Justo instalado na sua tela inicial.
          </Text>
          {erro && (
            <Text accessibilityRole="alert" style={styles.error}>
              {erro}
            </Text>
          )}
          <View style={styles.actions}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ disabled: ativando, busy: ativando }}
              disabled={ativando}
              onPress={() => void permitir()}
              style={[styles.primaryButton, ativando && styles.disabled]}
            >
              {ativando ? (
                <>
                  <ActivityIndicator color={Caldera.obsidian} />
                  <Text style={styles.buttonText}>Ativando…</Text>
                </>
              ) : (
                <>
                  <Bell color={Caldera.obsidian} size={18} />
                  <Text style={styles.buttonText}>Permitir notificações</Text>
                </>
              )}
            </MotionPressable>
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ disabled: ativando }}
              disabled={ativando}
              onPress={agoraNao}
              style={[styles.secondaryButton, ativando && styles.disabled]}
            >
              <X color={Caldera.obsidian} size={18} />
              <Text style={styles.buttonText}>Agora não</Text>
            </MotionPressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.four,
    backgroundColor: "#0008",
  },
  card: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    backgroundColor: Caldera.limestone,
    borderRadius: 32,
    padding: Spacing.five,
    gap: Spacing.three,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  eyebrow: {
    fontFamily: BodyFont.bold,
    fontSize: 12,
    letterSpacing: 1.2,
    color: Caldera.ember,
  },
  title: {
    fontFamily: CompactFont,
    fontSize: 36,
    lineHeight: 38,
    color: Caldera.obsidian,
  },
  body: {
    fontFamily: BodyFont.regular,
    fontSize: 16,
    lineHeight: 24,
    color: Caldera.obsidian,
  },
  error: {
    fontFamily: BodyFont.medium,
    fontSize: 14,
    lineHeight: 20,
    color: "#a32316",
  },
  actions: {
    gap: Spacing.two,
  },
  primaryButton: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
    borderWidth: 1.5,
    borderRadius: 800,
    paddingHorizontal: Spacing.four,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  secondaryButton: {
    backgroundColor: Caldera.pumice,
    borderColor: Caldera.obsidian,
    borderWidth: 1.5,
    borderRadius: 800,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  buttonText: {
    fontFamily: BodyFont.semibold,
    fontSize: 16,
    color: Caldera.obsidian,
  },
  disabled: {
    opacity: 0.6,
  },
});
