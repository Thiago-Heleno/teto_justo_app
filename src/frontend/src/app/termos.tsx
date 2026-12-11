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

const SECOES = [
  {
    titulo: "1. Sobre o Teto Justo",
    texto:
      "O Teto Justo é uma plataforma colaborativa para organização de casas compartilhadas, permitindo cadastrar tarefas domésticas, distribuir rodízios, acompanhar pontuações, gerenciar listas de compras e registrar regras e multas combinadas entre os moradores.",
  },
  {
    titulo: "2. Cadastro e Conta do Usuário",
    texto:
      "Para utilizar o aplicativo, você deve informar dados verdadeiros no cadastro (nome e e-mail válido) e manter sua senha em sigilo. Você é responsável pelas ações realizadas com a sua conta.",
  },
  {
    titulo: "3. Casas, Convites e Administração",
    texto:
      "Cada casa possui um administrador responsável pelas configurações, convites e regras internas. Os códigos e links de convite são temporários e dão acesso ao grupo da casa para quem os utilizar enquanto válidos. O administrador pode transferir a administração para outro morador, sair da casa escolhendo um sucessor ou excluir a casa permanentemente.",
  },
  {
    titulo: "4. Modo Férias, Tarefas e Regras Internas",
    texto:
      "O Modo Férias permite suspender temporariamente a participação de um morador em novas tarefas, sorteios e notificações. Tarefas já iniciadas permanecem registradas até conclusão ou ajuste pelo administrador. Os acordos de pontuação, prazos e multas cadastrados nas casas têm caráter organizacional entre os próprios moradores, sem intermediação financeira pelo aplicativo.",
  },
  {
    titulo: "5. Fotos, Conteúdos e Uso Adequado",
    texto:
      "As fotos de perfil, fotos da casa e descrições enviadas pelos usuários devem respeitar a lei, a privacidade dos moradores e a convivência respeitosa. É proibido publicar conteúdo ofensivo, ilícito, enganoso ou que viole direitos de terceiros.",
  },
  {
    titulo: "6. Privacidade e Notificações",
    texto:
      "Armazenamos apenas os dados necessários para o funcionamento das casas, autenticação e envio opcional de notificações de lembrete (push no app ou no PWA instalado). Você pode atualizar seus dados, remover fotos, desativar notificações ou excluir sua conta na tela de Perfil.",
  },
  {
    titulo: "7. Disponibilidade e Alterações",
    texto:
      "O serviço pode receber melhorias, correções e atualizações destes Termos de Uso a qualquer momento. O uso contínuo do Teto Justo após eventuais atualizações representa concordância com os termos vigentes.",
  },
];

export default function TermosScreen() {
  const { width } = useWindowDimensions();
  const compacto = width < 720;

  return (
    <SafeAreaView style={ui.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={[ui.page, compacto && ui.pageSmall]}>
        <View style={ui.content}>
          <BotaoVoltar />

          <View style={ui.heading}>
            <View style={ui.headingCopy}>
              <Text style={ui.eyebrow}>TETO JUSTO · DOCUMENTO LEGAL</Text>
              <Text
                accessibilityRole="header"
                style={[ui.title, compacto && ui.titleSmall]}
              >
                TERMOS DE USO.
              </Text>
              <Text style={ui.text}>
                Condições de utilização do aplicativo web e móvel do Teto Justo.
              </Text>
            </View>
          </View>

          <View style={[ui.card, compacto && ui.cardSmall, styles.card]}>
            {SECOES.map((secao) => (
              <View key={secao.titulo} style={styles.section}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  {secao.titulo}
                </Text>
                <Text style={styles.body}>{secao.texto}</Text>
              </View>
            ))}
            <Text style={styles.footerNote}>
              Última atualização: dezembro de 2026.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.four },
  section: { gap: Spacing.two },
  sectionTitle: {
    fontFamily: CompactFont,
    fontSize: 28,
    lineHeight: 32,
    color: Caldera.obsidian,
  },
  body: {
    fontFamily: BodyFont.regular,
    fontSize: 15,
    lineHeight: 23,
    color: Caldera.obsidian,
  },
  footerNote: {
    fontFamily: BodyFont.medium,
    fontSize: 13,
    color: "#6b665d",
    paddingTop: Spacing.two,
    borderTopWidth: 1,
    borderTopColor: "#dcd7ca",
  },
});
