import {
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  Lock,
  PlusSquare,
  Share,
  Smartphone,
} from "lucide-react-native";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BotaoVoltar } from "@/components/botao-voltar";
import { styles as ui } from "@/components/gerenciamento-ui";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";

function QuadroIphone({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.phoneFrame} accessible accessibilityLabel={rotulo}>
      <View style={styles.phoneNotchRow}>
        <Text style={styles.phoneTime}>09:41</Text>
        <View style={styles.phoneIsland} />
        <Text style={styles.phoneSignal}>5G · 100%</Text>
      </View>
      <View style={styles.phoneScreen}>{children}</View>
    </View>
  );
}

export default function InstalarIphoneScreen() {
  const { width } = useWindowDimensions();
  const compacto = width < 720;

  return (
    <SafeAreaView style={ui.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={[ui.page, compacto && ui.pageSmall]}>
        <View style={ui.content}>
          <BotaoVoltar />

          <View style={ui.heading}>
            <View style={ui.headingCopy}>
              <Text style={ui.eyebrow}>GUIA RÁPIDO · IOS / SAFARI</Text>
              <Text
                accessibilityRole="header"
                style={[ui.title, compacto && ui.titleSmall]}
              >
                INSTALAR NO IPHONE.
              </Text>
              <Text style={ui.text}>
                Siga os 4 passos abaixo para instalar o Teto Justo na Tela de
                Início do iPhone como aplicativo e receber notificações.
              </Text>
            </View>
          </View>

          <View style={styles.stepsGrid}>
            <View style={[ui.card, compacto && ui.cardSmall, styles.stepCard]}>
              <Text style={styles.stepNumber}>PASSO 1</Text>
              <Text accessibilityRole="header" style={styles.stepTitle}>
                Abra o site no Safari
              </Text>
              <Text style={ui.text}>
                Se você abriu o link pelo WhatsApp ou Instagram, toque no ícone
                do <Text style={styles.bold}>Safari</Text> para sair do
                navegador interno. A instalação só funciona direto no Safari.
              </Text>
              <QuadroIphone rotulo="Ilustração do Teto Justo aberto no Safari do iPhone">
                <View style={styles.mockAppHeader}>
                  <Text style={styles.mockBrand}>TETO JUSTO</Text>
                  <Text style={styles.mockSub}>Sua casa organizada</Text>
                </View>
                <View style={styles.mockCardPlaceholder} />
                <View style={styles.safariBar}>
                  <View style={styles.safariAddress}>
                    <Lock color="#666" size={12} />
                    <Text style={styles.safariUrl}>tetojusto</Text>
                  </View>
                  <View style={styles.safariIcons}>
                    <ChevronLeft color="#666" size={16} />
                    <ChevronRight color="#999" size={16} />
                    <View style={styles.safariIconHighlight}>
                      <Compass color={Caldera.obsidian} size={16} />
                    </View>
                  </View>
                </View>
              </QuadroIphone>
            </View>

            <View style={[ui.card, compacto && ui.cardSmall, styles.stepCard]}>
              <Text style={styles.stepNumber}>PASSO 2</Text>
              <Text accessibilityRole="header" style={styles.stepTitle}>
                Toque em Compartilhar
              </Text>
              <Text style={ui.text}>
                Na barra inferior do Safari, toque no botão{" "}
                <Text style={styles.bold}>Compartilhar</Text> (quadrado com uma
                seta apontando para cima).
              </Text>
              <QuadroIphone rotulo="Ilustração destacando o botão Compartilhar na barra do Safari">
                <View style={styles.mockSpacer} />
                <View style={styles.pointerHint}>
                  <Text style={styles.pointerText}>Toque neste ícone</Text>
                </View>
                <View style={styles.safariBar}>
                  <View style={styles.safariAddress}>
                    <Lock color="#666" size={12} />
                    <Text style={styles.safariUrl}>tetojusto</Text>
                  </View>
                  <View style={styles.safariIcons}>
                    <ChevronLeft color="#888" size={16} />
                    <View style={styles.shareRing}>
                      <Share color={Caldera.obsidian} size={17} />
                    </View>
                    <Bookmark color="#888" size={16} />
                  </View>
                </View>
              </QuadroIphone>
            </View>

            <View style={[ui.card, compacto && ui.cardSmall, styles.stepCard]}>
              <Text style={styles.stepNumber}>PASSO 3</Text>
              <Text accessibilityRole="header" style={styles.stepTitle}>
                Adicionar à Tela de Início
              </Text>
              <Text style={ui.text}>
                Role o menu de opções para baixo, toque em{" "}
                <Text style={styles.bold}>Adicionar à Tela de Início</Text> e
                depois confirme em <Text style={styles.bold}>Adicionar</Text> no
                canto superior direito.
              </Text>
              <QuadroIphone rotulo="Ilustração do menu do iOS com Adicionar à Tela de Início destacado">
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetCancel}>Cancelar</Text>
                  <Text style={styles.sheetTitle}>Opções</Text>
                  <Text style={styles.sheetConfirm}>Adicionar</Text>
                </View>
                <View style={styles.sheetList}>
                  <View style={styles.sheetRowMuted}>
                    <Text style={styles.sheetRowText}>Copiar</Text>
                  </View>
                  <View style={styles.sheetRowHighlight}>
                    <Text style={styles.sheetRowBold}>
                      Adicionar à Tela de Início
                    </Text>
                    <PlusSquare color={Caldera.obsidian} size={18} />
                  </View>
                  <View style={styles.sheetRowMuted}>
                    <Text style={styles.sheetRowText}>
                      Adicionar aos Favoritos
                    </Text>
                  </View>
                </View>
              </QuadroIphone>
            </View>

            <View style={[ui.card, compacto && ui.cardSmall, styles.stepCard]}>
              <Text style={styles.stepNumber}>PASSO 4</Text>
              <Text accessibilityRole="header" style={styles.stepTitle}>
                Abra pelo ícone e ative avisos
              </Text>
              <Text style={ui.text}>
                O ícone do <Text style={styles.bold}>Teto Justo</Text> vai
                aparecer na tela inicial do iPhone. Abra o app por ele, faça seu
                login e permita as notificações quando o aviso aparecer.
              </Text>
              <QuadroIphone rotulo="Ilustração da Tela de Início do iPhone com o ícone Teto Justo e aviso de notificações">
                <View style={styles.homeGrid}>
                  <View style={styles.homeIconBox}>
                    <View style={styles.appTile}>
                      <Smartphone color={Caldera.limestone} size={22} />
                    </View>
                    <Text style={styles.homeIconLabel}>Teto Justo</Text>
                  </View>
                  <View style={styles.homePlaceholderTile} />
                  <View style={styles.homePlaceholderTile} />
                </View>
                <View style={styles.pushTipBox}>
                  <Bell color={Caldera.obsidian} size={16} />
                  <Text style={styles.pushTipText}>
                    Ao entrar, toque em “Permitir notificações” (iOS 16.4+).
                  </Text>
                </View>
              </QuadroIphone>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  stepsGrid: {
    gap: Spacing.four,
  },
  stepCard: {
    gap: Spacing.three,
  },
  stepNumber: {
    fontFamily: BodyFont.bold,
    fontSize: 13,
    letterSpacing: 1.2,
    color: Caldera.ember,
  },
  stepTitle: {
    fontFamily: CompactFont,
    fontSize: 32,
    lineHeight: 36,
    color: Caldera.obsidian,
  },
  bold: {
    fontFamily: BodyFont.bold,
  },
  phoneFrame: {
    width: "100%",
    maxWidth: 320,
    alignSelf: "center",
    backgroundColor: "#1a1917",
    borderRadius: 28,
    padding: 10,
    gap: 8,
  },
  phoneNotchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingTop: 2,
  },
  phoneTime: {
    fontFamily: BodyFont.semibold,
    fontSize: 11,
    color: "#f4f0e8",
  },
  phoneIsland: {
    width: 64,
    height: 14,
    borderRadius: 99,
    backgroundColor: "#000",
  },
  phoneSignal: {
    fontFamily: BodyFont.medium,
    fontSize: 10,
    color: "#f4f0e8",
  },
  phoneScreen: {
    backgroundColor: Caldera.pumice,
    borderRadius: 20,
    padding: 12,
    minHeight: 168,
    justifyContent: "space-between",
    gap: 10,
  },
  mockAppHeader: {
    gap: 2,
  },
  mockBrand: {
    fontFamily: CompactFont,
    fontSize: 22,
    color: Caldera.obsidian,
  },
  mockSub: {
    fontFamily: BodyFont.regular,
    fontSize: 12,
    color: "#6b665d",
  },
  mockCardPlaceholder: {
    height: 46,
    borderRadius: 12,
    backgroundColor: Caldera.ember,
    opacity: 0.9,
  },
  mockSpacer: { flex: 1 },
  safariBar: {
    backgroundColor: Caldera.limestone,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#d9d4c7",
    gap: 8,
  },
  safariAddress: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Caldera.pumice,
    borderRadius: 8,
    paddingVertical: 4,
  },
  safariUrl: {
    fontFamily: BodyFont.medium,
    fontSize: 12,
    color: Caldera.obsidian,
  },
  safariIcons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  safariIconHighlight: {
    backgroundColor: Caldera.sulfur,
    borderRadius: 8,
    padding: 4,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
  },
  pointerHint: {
    alignSelf: "center",
    backgroundColor: Caldera.ember,
    borderRadius: 800,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  pointerText: {
    fontFamily: BodyFont.semibold,
    fontSize: 12,
    color: Caldera.obsidian,
  },
  shareRing: {
    backgroundColor: Caldera.ember,
    borderRadius: 10,
    padding: 6,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#dcd7ca",
  },
  sheetCancel: {
    fontFamily: BodyFont.regular,
    fontSize: 11,
    color: "#6b665d",
  },
  sheetTitle: {
    fontFamily: BodyFont.semibold,
    fontSize: 12,
    color: Caldera.obsidian,
  },
  sheetConfirm: {
    fontFamily: BodyFont.bold,
    fontSize: 11,
    color: Caldera.ember,
  },
  sheetList: {
    gap: 6,
  },
  sheetRowMuted: {
    backgroundColor: Caldera.limestone,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    opacity: 0.7,
  },
  sheetRowHighlight: {
    backgroundColor: Caldera.ember,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
  },
  sheetRowText: {
    fontFamily: BodyFont.regular,
    fontSize: 12,
    color: Caldera.obsidian,
  },
  sheetRowBold: {
    fontFamily: BodyFont.bold,
    fontSize: 12,
    color: Caldera.obsidian,
  },
  homeGrid: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-around",
    paddingTop: 6,
  },
  homeIconBox: {
    alignItems: "center",
    gap: 4,
  },
  appTile: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Caldera.ember,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    alignItems: "center",
    justifyContent: "center",
  },
  homeIconLabel: {
    fontFamily: BodyFont.semibold,
    fontSize: 11,
    color: Caldera.obsidian,
  },
  homePlaceholderTile: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#ddd8cc",
  },
  pushTipBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Caldera.sulfur,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Caldera.obsidian,
  },
  pushTipText: {
    flex: 1,
    fontFamily: BodyFont.medium,
    fontSize: 11,
    lineHeight: 15,
    color: Caldera.obsidian,
  },
});
