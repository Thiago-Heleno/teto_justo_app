import { Link, useRouter, type Href } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { StyleSheet, Text } from "react-native";
import { useStore } from "zustand";

import { MotionPressable } from "@/components/motion-pressable";
import { BodyFont, Caldera, Spacing } from "@/constants/theme";
import { sessao } from "@/services/sessao-store";

type BotaoVoltarProps = {
  texto?: string;
  href?: Href;
  onPress?: () => void;
};

export function BotaoVoltar({ texto, href, onPress }: BotaoVoltarProps) {
  const router = useRouter();
  const token = useStore(sessao, (estado) => estado.token);
  const casaAtiva = useStore(sessao, (estado) => estado.casaAtiva);

  const destinoPadrao: Href = !token ? "/login" : !casaAtiva ? "/casas" : "/";
  const rotulo =
    texto ??
    (!token
      ? "Voltar ao login"
      : !casaAtiva
        ? "Voltar às casas"
        : "Voltar ao início");

  const conteudo = (
    <>
      <ArrowLeft color={Caldera.obsidian} size={18} />
      <Text style={styles.text}>{rotulo}</Text>
    </>
  );

  if (onPress) {
    return (
      <MotionPressable
        accessibilityRole="button"
        onPress={onPress}
        style={styles.link}
      >
        {conteudo}
      </MotionPressable>
    );
  }

  if (href) {
    return (
      <Link href={href} asChild>
        <MotionPressable accessibilityRole="button" style={styles.link}>
          {conteudo}
        </MotionPressable>
      </Link>
    );
  }

  return (
    <MotionPressable
      accessibilityRole="button"
      onPress={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace(destinoPadrao);
        }
      }}
      style={styles.link}
    >
      {conteudo}
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  text: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 16,
  },
});
