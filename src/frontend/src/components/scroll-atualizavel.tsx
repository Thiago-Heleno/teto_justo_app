import { ArrowDown } from "lucide-react-native";
import { forwardRef, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";

import { BodyFont, Caldera, Spacing } from "@/constants/theme";

const LIMIAR_ATUALIZAR = 60;

export type ScrollAtualizavelProps = ScrollViewProps & {
  atualizando?: boolean;
  onAtualizar?: () => void | Promise<void>;
};

export const ScrollAtualizavel = forwardRef<ScrollView, ScrollAtualizavelProps>(
  function ScrollAtualizavel(
    {
      atualizando = false,
      onAtualizar,
      children,
      onScroll,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      scrollEventThrottle,
      ...props
    },
    ref,
  ) {
    const scrollYRef = useRef(0);
    const inicioToqueY = useRef<number | null>(null);
    const [puxado, setPuxado] = useState(0);

    function aoRolar(evento: NativeSyntheticEvent<NativeScrollEvent>) {
      scrollYRef.current = evento.nativeEvent.contentOffset.y;
      onScroll?.(evento);
    }

    function aoIniciarToque(evento: GestureResponderEvent) {
      if (Platform.OS === "web" && onAtualizar && !atualizando) {
        if (scrollYRef.current <= 2) {
          inicioToqueY.current = evento.nativeEvent.pageY;
        } else {
          inicioToqueY.current = null;
        }
      }
      onTouchStart?.(evento);
    }

    function aoMoverToque(evento: GestureResponderEvent) {
      if (
        Platform.OS === "web" &&
        inicioToqueY.current !== null &&
        !atualizando
      ) {
        if (scrollYRef.current > 2) {
          inicioToqueY.current = null;
          setPuxado(0);
        } else {
          const delta = evento.nativeEvent.pageY - inicioToqueY.current;
          setPuxado(delta > 0 ? Math.min(96, delta) : 0);
        }
      }
      onTouchMove?.(evento);
    }

    function finalizarToque(
      evento: GestureResponderEvent,
      encaminhar?: (e: GestureResponderEvent) => void,
    ) {
      if (Platform.OS === "web" && inicioToqueY.current !== null) {
        if (puxado >= LIMIAR_ATUALIZAR && !atualizando && onAtualizar) {
          void onAtualizar();
        }
        inicioToqueY.current = null;
        setPuxado(0);
      }
      encaminhar?.(evento);
    }

    const mostrarIndicadorWeb =
      Platform.OS === "web" &&
      Boolean(onAtualizar) &&
      (atualizando || puxado > 16);

    return (
      <ScrollView
        ref={ref}
        {...props}
        scrollEventThrottle={scrollEventThrottle ?? 16}
        onScroll={aoRolar}
        onTouchStart={aoIniciarToque}
        onTouchMove={aoMoverToque}
        onTouchEnd={(e) => finalizarToque(e, onTouchEnd)}
        onTouchCancel={(e) => finalizarToque(e, onTouchCancel)}
        refreshControl={
          Platform.OS !== "web" && onAtualizar ? (
            <RefreshControl
              refreshing={atualizando}
              onRefresh={() => void onAtualizar()}
              tintColor={Caldera.obsidian}
              colors={[Caldera.ember]}
            />
          ) : undefined
        }
      >
        {mostrarIndicadorWeb && (
          <View accessibilityLiveRegion="polite" style={styles.indicadorWeb}>
            {atualizando ? (
              <ActivityIndicator size="small" color={Caldera.obsidian} />
            ) : (
              <ArrowDown color={Caldera.obsidian} size={16} />
            )}
            <Text style={styles.indicadorTexto}>
              {atualizando
                ? "Atualizando…"
                : puxado >= LIMIAR_ATUALIZAR
                  ? "Solte para atualizar"
                  : "Puxe para atualizar"}
            </Text>
          </View>
        )}
        {children}
      </ScrollView>
    );
  },
);

const styles = StyleSheet.create({
  indicadorWeb: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    backgroundColor: Caldera.limestone,
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    borderRadius: 800,
    paddingHorizontal: Spacing.three,
    paddingVertical: 8,
    marginBottom: Spacing.three,
  },
  indicadorTexto: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.medium,
    fontSize: 13,
  },
});
