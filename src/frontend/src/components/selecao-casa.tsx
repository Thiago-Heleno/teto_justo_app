import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ArrowRight,
  LogOut,
  Plus,
  RefreshCw,
  Ticket,
  User,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStore } from "zustand";

import { Avatar } from "@/components/avatar";
import { CriarCasa } from "@/components/criar-casa";
import { EntrarCasa } from "@/components/entrar-casa";
import { Acao, styles as ui } from "@/components/gerenciamento-ui";
import { MotionPressable } from "@/components/motion-pressable";
import { PerfilUsuario } from "@/components/perfil";
import { ScrollAtualizavel } from "@/components/scroll-atualizavel";
import { BodyFont, Caldera, CompactFont, Spacing } from "@/constants/theme";
import { sair } from "@/services/autenticacao-api";
import { casaInicial, listarCasas, type Casa } from "@/services/casas-api";
import { selecionarCasa, sessao } from "@/services/sessao-store";

export function FluxoCasa() {
  const router = useRouter();
  const restaurar = useStore(sessao, (estado) => estado.restaurarCasa);
  const convitePendente = useStore(sessao, (estado) => estado.convitePendente);
  const [formulario, setFormulario] = useState<
    "criar" | "entrar" | "perfil" | null
  >(null);

  useEffect(() => {
    if (convitePendente) {
      router.replace("/convite");
    }
  }, [convitePendente, router]);

  const selecionar = useCallback(async (casa: Casa, signal?: AbortSignal) => {
    if (await selecionarCasa(casa, signal)) {
      setFormulario(null);
    }
  }, []);

  if (formulario === "criar") {
    return (
      <CriarCasa onVoltar={() => setFormulario(null)} onCriada={selecionar} />
    );
  }
  if (formulario === "entrar") {
    return (
      <EntrarCasa onVoltar={() => setFormulario(null)} onEntrada={selecionar} />
    );
  }
  if (formulario === "perfil") {
    return <PerfilUsuario onVoltar={() => setFormulario(null)} />;
  }
  return (
    <SelecaoCasa
      restaurar={restaurar}
      selecionar={selecionar}
      onPerfil={() => {
        sessao.setState({ restaurarCasa: false });
        setFormulario("perfil");
      }}
      onCriar={() => {
        sessao.setState({ restaurarCasa: false });
        setFormulario("criar");
      }}
      onEntrar={() => {
        sessao.setState({ restaurarCasa: false });
        setFormulario("entrar");
      }}
    />
  );
}

function SelecaoCasa({
  restaurar,
  selecionar,
  onCriar,
  onEntrar,
  onPerfil,
}: {
  restaurar: boolean;
  selecionar: (casa: Casa, signal?: AbortSignal) => Promise<void>;
  onCriar: () => void;
  onEntrar: () => void;
  onPerfil: () => void;
}) {
  const { width } = useWindowDimensions();
  const compacto = width < 720;
  const [casas, setCasas] = useState<Casa[] | null>(null);
  const [erro, setErro] = useState<string>();
  const [tentativa, setTentativa] = useState(0);
  const [atualizando, setAtualizando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const emAndamento = useRef(false);
  const consulta = useRef<AbortController | null>(null);

  useEffect(() => {
    const controlador = new AbortController();
    consulta.current = controlador;
    async function carregar() {
      try {
        const lista = await listarCasas(controlador.signal);
        if (controlador.signal.aborted) return;
        const estado = sessao.getState();
        const inicial =
          restaurar && !estado.convitePendente
            ? casaInicial(lista, estado.casaPreferidaId)
            : null;
        if (inicial) await selecionar(inicial, controlador.signal);
        if (!controlador.signal.aborted) setCasas(lista);
      } catch (falha) {
        if (!controlador.signal.aborted) {
          setErro(
            falha instanceof Error
              ? falha.message
              : "Não foi possível carregar suas casas.",
          );
        }
      } finally {
        if (!controlador.signal.aborted) setAtualizando(false);
      }
    }
    void carregar();
    return () => controlador.abort();
  }, [restaurar, selecionar, tentativa]);

  const atualizar = useCallback(() => {
    setAtualizando(true);
    setErro(undefined);
    setTentativa((valor) => valor + 1);
  }, []);

  async function executar(acao: () => Promise<void>) {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setOcupado(true);
    setErro(undefined);
    try {
      await acao();
    } catch (falha) {
      if (!consulta.current?.signal.aborted) {
        setErro(
          falha instanceof Error
            ? falha.message
            : "Não foi possível concluir a operação. Tente novamente.",
        );
      }
    } finally {
      emAndamento.current = false;
      if (!consulta.current?.signal.aborted) setOcupado(false);
    }
  }

  const carregando = casas === null && !erro;

  return (
    <SafeAreaView style={ui.safe} edges={["top", "left", "right"]}>
      <ScrollAtualizavel
        atualizando={atualizando}
        onAtualizar={atualizar}
        contentContainerStyle={[ui.page, compacto && ui.pageSmall]}
      >
        <View style={ui.content}>
          <View style={ui.heading}>
            <View style={ui.headingCopy}>
              <Text style={ui.eyebrow}>TETO JUSTO</Text>
              <Text
                accessibilityRole="header"
                style={[ui.title, compacto && ui.titleSmall]}
              >
                ESCOLHA SUA CASA
              </Text>
              <Text style={ui.text}>
                As tarefas e a pontuação que você acompanha são da casa
                escolhida.
              </Text>
            </View>
            {!carregando && (
              <Acao
                texto={
                  atualizando
                    ? "Atualizando…"
                    : casas === null
                      ? "Tentar novamente"
                      : "Atualizar lista"
                }
                icone={RefreshCw}
                carregando={atualizando}
                disabled={ocupado}
                onPress={atualizar}
              />
            )}
          </View>

          {carregando && (
            <View style={[ui.card, compacto && ui.cardSmall, styles.feedback]}>
              <ActivityIndicator
                color={Caldera.obsidian}
                accessibilityLabel="Carregando suas casas"
              />
              <Text style={ui.text}>Buscando suas casas…</Text>
            </View>
          )}

          {casas?.length === 0 && (
            <View style={[ui.card, compacto && ui.cardSmall]}>
              <Text style={styles.houseName}>Nenhuma casa por aqui ainda</Text>
              <Text style={ui.text}>
                Crie sua casa ou use o convite do administrador para entrar numa
                casa existente.
              </Text>
            </View>
          )}

          {casas?.map((casa) => (
            <MotionPressable
              key={casa.id}
              accessibilityRole="button"
              accessibilityLabel={`Entrar na casa ${casa.nome}, ${casa.endereco}`}
              accessibilityState={{ disabled: ocupado, busy: ocupado }}
              disabled={ocupado}
              onPress={() =>
                void executar(() => selecionar(casa, consulta.current?.signal))
              }
              style={[
                ui.card,
                compacto && ui.cardSmall,
                styles.houseButton,
                ocupado && styles.dimmed,
              ]}
            >
              <Avatar nome={casa.nome} foto={casa.foto} tamanho={48} />
              <Text style={styles.houseName}>{casa.nome}</Text>
              <Text style={ui.text}>{casa.endereco}</Text>
              <View style={styles.enterRow}>
                <Text style={styles.enter}>Entrar nesta casa</Text>
                <ArrowRight color={Caldera.obsidian} size={18} />
              </View>
            </MotionPressable>
          ))}

          {erro && (
            <View style={[ui.card, compacto && ui.cardSmall]}>
              <Text accessibilityRole="alert" style={ui.error}>
                {erro}
              </Text>
            </View>
          )}
          {ocupado && <ActivityIndicator accessibilityLabel="Aguarde" />}

          <View style={[ui.card, compacto && ui.cardSmall]}>
            <View style={ui.row}>
              <Acao
                texto="Criar casa"
                icone={Plus}
                variante="primaria"
                disabled={ocupado}
                onPress={onCriar}
              />
              <Acao
                texto="Entrar por convite"
                icone={Ticket}
                disabled={ocupado}
                onPress={onEntrar}
              />
              <Acao
                texto="Meu perfil"
                icone={User}
                disabled={ocupado}
                onPress={onPerfil}
              />
              <Acao
                texto="Sair da conta"
                icone={LogOut}
                disabled={ocupado}
                onPress={() => void executar(sair)}
              />
            </View>
          </View>
        </View>
      </ScrollAtualizavel>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  feedback: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  houseButton: {
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
  },
  houseName: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 28,
    lineHeight: 32,
  },
  enter: {
    color: Caldera.obsidian,
    fontFamily: BodyFont.semibold,
    fontSize: 16,
  },
  enterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  dimmed: { opacity: 0.6 },
});
