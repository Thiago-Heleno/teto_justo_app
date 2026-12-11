import { Check, X, type LucideIcon } from "lucide-react-native";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";

export function Acao({
  texto,
  icone: Icone,
  onPress,
  disabled = false,
  carregando = false,
  variante = "secundaria",
  estilo,
}: {
  texto: string;
  icone?: LucideIcon;
  onPress: () => void;
  disabled?: boolean;
  carregando?: boolean;
  variante?: "primaria" | "secundaria" | "perigo";
  estilo?: StyleProp<ViewStyle>;
}) {
  const desabilitado = disabled || carregando;
  const corConteudo = variante === "perigo" ? "#a32316" : Caldera.obsidian;
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: desabilitado, busy: carregando }}
      disabled={desabilitado}
      onPress={onPress}
      style={StyleSheet.flatten([
        styles.button,
        variante === "primaria" && styles.primaryButton,
        variante === "perigo" && styles.dangerButton,
        desabilitado && { opacity: 0.5 },
        estilo,
      ])}
    >
      {carregando ? (
        <ActivityIndicator size="small" color={corConteudo} />
      ) : (
        Icone && <Icone color={corConteudo} size={18} />
      )}
      <Text
        style={[
          styles.buttonText,
          variante === "perigo" && styles.dangerButtonText,
        ]}
      >
        {texto}
      </Text>
    </MotionPressable>
  );
}
export function ConfirmarAcao({
  mensagem,
  ocupado,
  onCancelar,
  onConfirmar,
}: {
  mensagem: string | null;
  ocupado: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  return (
    <Modal
      visible={Boolean(mensagem)}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!ocupado) onCancelar();
      }}
    >
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.modal}>
          <Text style={styles.text}>{mensagem}</Text>
          <View style={styles.row}>
            <Acao
              texto="Cancelar"
              icone={X}
              disabled={ocupado}
              onPress={onCancelar}
            />
            <Acao
              icone={Check}
              texto={ocupado ? "Aguarde…" : "Confirmar"}
              disabled={ocupado}
              carregando={ocupado}
              variante="primaria"
              onPress={onConfirmar}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Caldera.pumice },
  page: {
    flexGrow: 1,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  pageSmall: {
    padding: Spacing.three,
    paddingBottom: Spacing.five,
  },
  content: {
    width: "100%",
    maxWidth: 1280,
    alignSelf: "center",
    gap: Spacing.four,
  },
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: Spacing.three,
  },
  headingCopy: {
    flexShrink: 1,
    gap: Spacing.two,
  },
  eyebrow: {
    color: Caldera.ember,
    fontFamily: BodyFont.medium,
    fontSize: 14,
  },
  title: {
    fontFamily: CompactFont,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: 1.12,
    color: Caldera.obsidian,
  },
  titleSmall: {
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: 0.72,
  },
  subtitle: {
    fontFamily: CompactFont,
    fontSize: 28,
    lineHeight: 32,
    color: Caldera.obsidian,
  },
  text: {
    fontFamily: BodyFont.regular,
    fontSize: 16,
    lineHeight: 24,
    color: Caldera.obsidian,
  },
  label: {
    fontFamily: BodyFont.semibold,
    fontSize: 16,
    color: Caldera.obsidian,
  },
  card: {
    borderRadius: 32,
    padding: Spacing.four,
    gap: Spacing.three,
    backgroundColor: Caldera.limestone,
  },
  cardSmall: {
    borderRadius: 24,
    padding: Spacing.three,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    alignItems: "center",
  },
  input: {
    backgroundColor: Caldera.pumice,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
    borderRadius: 16,
    padding: 14,
    color: Caldera.obsidian,
    fontFamily: BodyFont.regular,
    fontSize: 16,
  },
  button: {
    borderRadius: 800,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    alignSelf: "flex-start",
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.two,
  },
  primaryButton: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
  },
  dangerButton: {
    borderColor: "#a32316",
  },
  buttonText: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 16,
    flexShrink: 1,
  },
  dangerButtonText: {
    color: "#a32316",
    fontFamily: BodyFont.semibold,
  },
  error: { color: "#a32316", fontFamily: BodyFont.medium, fontSize: 16 },
  backdrop: {
    flex: 1,
    backgroundColor: "#0008",
    justifyContent: "center",
    padding: 24,
  },
  modal: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 560,
    padding: 24,
    borderRadius: 32,
    gap: 20,
    backgroundColor: Caldera.limestone,
  },
});
