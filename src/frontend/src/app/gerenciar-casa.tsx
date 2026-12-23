import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Camera,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  Repeat,
  Save,
  ScrollText,
  Trash2,
  Undo2,
  UserMinus,
  X,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { BotaoVoltar } from "@/components/botao-voltar";
import { MoradoresCasa } from "@/components/moradores-casa";
import { DetalhesCasa } from "@/components/detalhes-casa";
import { MotionPressable } from "@/components/motion-pressable";
import { ScrollAtualizavel } from "@/components/scroll-atualizavel";
import { SeletorPoliticaReclamacao } from "@/components/seletor-politica-reclamacao";
import { Acao, ConfirmarAcao, styles } from "@/components/gerenciamento-ui";
import { Caldera, Spacing } from "@/constants/theme";
import { useGerenciamentoCasa } from "@/hooks/use-gerenciamento-casa";
import {
  atualizarCasa,
  excluirCasa,
  sairDaCasa,
  type CasaAtualizar,
  type MoradorCasa,
} from "@/services/casas-api";
import { limparCasaAposSaida, sessao } from "@/services/sessao-store";
import { selecionarFoto } from "@/utils/selecionar-foto";

export default function GerenciarCasaScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compacto = width < 720;
  const g = useGerenciamentoCasa(false);
  const [edicao, setEdicao] = useState<CasaAtualizar | null>(null);
  const [confirmacao, setConfirmacao] = useState<"casa" | "sair" | null>(null);
  const [detalhes, setDetalhes] = useState(false);
  const [aviso, setAviso] = useState<string>();
  const [avisoFoto, setAvisoFoto] = useState<string>();
  const [acaoAtiva, setAcaoAtiva] = useState<
    "foto" | "salvar" | "excluir" | "sair" | null
  >(null);
  const [versaoAtualizacao, setVersaoAtualizacao] = useState(0);
  const [moradoresCasa, setMoradoresCasa] = useState<MoradorCasa[] | null>(
    null,
  );
  const [sucessorSelecionado, setSucessorSelecionado] = useState<string | null>(
    null,
  );
  const casa = g.dados?.casa;
  const usuarioId = g.dados?.usuarioId;
  const fotoExibida = edicao?.foto === undefined ? casa?.foto : edicao.foto;
  const outrosMoradores = (moradoresCasa ?? []).filter(
    (morador) => morador.id !== usuarioId,
  );
  const adminUnicoMorador =
    g.admin && moradoresCasa !== null && outrosMoradores.length === 0;

  async function escolherFoto() {
    if (!edicao || !casa) return;
    setAviso(undefined);
    setAvisoFoto("Processando foto…");
    setAcaoAtiva("foto");
    try {
      await g.executar(
        () =>
          selecionarFoto({
            larguraMaxima: 1200,
            alturaMaxima: 900,
            qualidade: 0.82,
          }),
        (foto) => {
          if (foto !== null) {
            const proximaFoto = foto === casa.foto ? undefined : foto;
            setEdicao({ ...edicao, foto: proximaFoto });
            setAvisoFoto(
              proximaFoto !== undefined
                ? "Foto pronta. Toque em Salvar casa para enviar."
                : "Foto mantida.",
            );
          } else {
            setAvisoFoto(undefined);
          }
        },
      );
    } finally {
      setAcaoAtiva(null);
    }
  }

  async function salvar() {
    if (!casa || !edicao) return;
    if (
      !edicao.nome.trim() ||
      !edicao.endereco.trim() ||
      !edicao.timezone.trim()
    ) {
      g.setErro("Preencha nome, endereço e fuso horário.");
      return;
    }
    const alteracoes = {
      ...(edicao.nome.trim() !== casa.nome && { nome: edicao.nome }),
      ...(edicao.endereco.trim() !== casa.endereco && {
        endereco: edicao.endereco,
      }),
      ...(edicao.timezone.trim() !== casa.timezone && {
        timezone: edicao.timezone,
      }),
      ...(edicao.foto !== undefined && { foto: edicao.foto }),
      ...(edicao.politica_reclamacao !== casa.politica_reclamacao && {
        politica_reclamacao: edicao.politica_reclamacao,
      }),
    };
    if (!Object.keys(alteracoes).length) {
      setEdicao(null);
      setAvisoFoto(undefined);
      return;
    }
    setAcaoAtiva("salvar");
    setAviso(
      alteracoes.foto !== undefined
        ? "Enviando foto e salvando…"
        : "Salvando alterações…",
    );
    try {
      await g.executar(
        (signal) => atualizarCasa(casa.id, alteracoes, signal),
        (atualizada) => {
          if (sessao.getState().casaAtiva?.id === atualizada.id)
            sessao.setState({ casaAtiva: atualizada });
          setEdicao(null);
          setAvisoFoto(undefined);
          setAviso("Casa atualizada.");
          g.aplicarCasaAtualizada(atualizada);
        },
      );
    } finally {
      setAcaoAtiva(null);
    }
  }

  async function confirmar() {
    if (!casa || !confirmacao) return;
    const token = sessao.getState().token;
    if (!token) return;
    if (confirmacao === "casa") {
      setAcaoAtiva("excluir");
      try {
        await g.executar(
          (signal) => excluirCasa(casa.id, signal),
          async () => {
            await limparCasaAposSaida(casa.id, token);
          },
        );
      } finally {
        setAcaoAtiva(null);
      }
    } else if (confirmacao === "sair") {
      if (g.admin && !adminUnicoMorador && !sucessorSelecionado) return;
      setAcaoAtiva("sair");
      try {
        await g.executar(
          async (signal) => {
            if (adminUnicoMorador) {
              await excluirCasa(casa.id, signal);
            } else {
              await sairDaCasa(casa.id, {
                signal,
                ...(g.admin && sucessorSelecionado
                  ? { novoAdministradorId: sucessorSelecionado }
                  : {}),
              });
            }
          },
          async () => {
            await limparCasaAposSaida(casa.id, token);
          },
          // Sair da casa é a única ação desta tela liberada a quem não administra.
          { exigeAdmin: false },
        );
      } finally {
        setAcaoAtiva(null);
      }
    }
    setConfirmacao(null);
  }
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollAtualizavel
        atualizando={g.ocupado && !acaoAtiva}
        onAtualizar={() => {
          g.atualizar();
          setVersaoAtualizacao((valor) => valor + 1);
        }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, compacto && styles.pageSmall]}
      >
        <View style={styles.content}>
          <BotaoVoltar />

          <View style={styles.heading}>
            <View style={styles.headingCopy}>
              <Text style={styles.eyebrow}>
                TETO JUSTO · {casa?.nome ?? "CASA"}
              </Text>
              <Text
                accessibilityRole="header"
                style={[styles.title, compacto && styles.titleSmall]}
              >
                GERENCIAR CASA
              </Text>
              <Text style={styles.text}>
                Consulte e atualize os dados, moradores e configurações da casa.
              </Text>
            </View>
            <Acao
              texto="Atualizar"
              icone={RefreshCw}
              disabled={g.ocupado}
              onPress={() => {
                g.atualizar();
                setVersaoAtualizacao((valor) => valor + 1);
              }}
            />
          </View>

          {g.erro && (
            <Text accessibilityRole="alert" style={styles.error}>
              {g.erro}
            </Text>
          )}
          {aviso && (
            <Text accessibilityRole="alert" style={styles.text}>
              {aviso}
            </Text>
          )}
          {!g.dados && !g.erro && (
            <ActivityIndicator accessibilityLabel="Carregando casa e moradores" />
          )}
          {casa && (
            <>
              <View style={styles.card}>
                <Avatar nome={casa.nome} foto={fotoExibida} tamanho={64} />
                <Text style={styles.subtitle}>{casa.nome}</Text>
                <Text style={styles.text}>{casa.endereco}</Text>
                <Text style={styles.text}>Fuso: {casa.timezone}</Text>
                <Text style={styles.text}>
                  {g.admin ? "Você é o administrador." : "Acesso de consulta."}
                </Text>
                <Acao
                  texto={detalhes ? "Ocultar detalhes" : "Ver detalhes e foto"}
                  icone={detalhes ? EyeOff : Eye}
                  disabled={g.ocupado}
                  onPress={() => setDetalhes(!detalhes)}
                />
                {detalhes && (
                  <DetalhesCasa
                    key={casa.id}
                    casaReferencia={casa}
                    onFechar={() => setDetalhes(false)}
                  />
                )}
                {g.admin && !edicao && (
                  <Acao
                    texto="Editar casa"
                    icone={Pencil}
                    disabled={g.ocupado}
                    onPress={() => {
                      setAviso(undefined);
                      setEdicao({
                        nome: casa.nome,
                        endereco: casa.endereco,
                        timezone: casa.timezone,
                        politica_reclamacao: casa.politica_reclamacao,
                      });
                    }}
                  />
                )}
              </View>
              {g.admin && edicao && (
                <View style={styles.card}>
                  <Text style={styles.subtitle}>Editar casa</Text>
                  <Acao
                    texto={
                      acaoAtiva === "foto"
                        ? "Processando foto…"
                        : "Escolher foto"
                    }
                    icone={Camera}
                    carregando={acaoAtiva === "foto"}
                    disabled={g.ocupado}
                    onPress={escolherFoto}
                  />
                  {avisoFoto && (
                    <Text accessibilityLiveRegion="polite" style={styles.text}>
                      {avisoFoto}
                    </Text>
                  )}
                  {(fotoExibida || edicao.foto === null) && (
                    <Acao
                      icone={edicao.foto === null ? Undo2 : Trash2}
                      texto={
                        edicao.foto === null
                          ? "Desfazer remoção"
                          : "Remover foto"
                      }
                      disabled={g.ocupado}
                      onPress={() => {
                        setEdicao({
                          ...edicao,
                          foto: fotoExibida && casa.foto ? null : undefined,
                        });
                        g.setErro(undefined);
                      }}
                    />
                  )}
                  <Text style={styles.label}>Nome</Text>
                  <TextInput
                    accessibilityLabel="Nome da casa"
                    editable={!g.ocupado}
                    style={styles.input}
                    value={edicao.nome}
                    onChangeText={(nome) => setEdicao({ ...edicao, nome })}
                  />
                  <Text style={styles.label}>Endereço</Text>
                  <TextInput
                    accessibilityLabel="Endereço da casa"
                    editable={!g.ocupado}
                    style={styles.input}
                    value={edicao.endereco}
                    onChangeText={(endereco) =>
                      setEdicao({ ...edicao, endereco })
                    }
                  />
                  <Text style={styles.label}>Fuso horário IANA</Text>
                  <TextInput
                    accessibilityLabel="Fuso horário"
                    editable={!g.ocupado}
                    autoCapitalize="none"
                    style={styles.input}
                    value={edicao.timezone}
                    onChangeText={(timezone) =>
                      setEdicao({ ...edicao, timezone })
                    }
                  />
                  <SeletorPoliticaReclamacao
                    valor={edicao.politica_reclamacao}
                    editavel={!g.ocupado}
                    onChange={(politica_reclamacao) =>
                      setEdicao({ ...edicao, politica_reclamacao })
                    }
                  />
                  <View style={styles.row}>
                    <Acao
                      texto={
                        acaoAtiva === "salvar"
                          ? edicao.foto !== undefined
                            ? "Enviando foto e salvando…"
                            : "Salvando alterações…"
                          : "Salvar casa"
                      }
                      icone={Save}
                      variante="primaria"
                      carregando={acaoAtiva === "salvar"}
                      disabled={g.ocupado}
                      onPress={() => void salvar()}
                    />
                    <Acao
                      texto="Cancelar edição"
                      icone={X}
                      disabled={g.ocupado}
                      onPress={() => {
                        setEdicao(null);
                        setAvisoFoto(undefined);
                      }}
                    />
                  </View>
                </View>
              )}
              <MoradoresCasa
                key={casa.id}
                casa={casa}
                usuarioId={usuarioId}
                versaoAtualizacao={versaoAtualizacao}
                onCasaAtualizada={(atualizada) =>
                  g.aplicarCasaAtualizada(atualizada)
                }
                onMoradoresCarregados={setMoradoresCasa}
              />
              <View style={styles.row}>
                <Acao
                  texto="Regras de rodízio"
                  icone={Repeat}
                  onPress={() => router.push("/rotatividades")}
                />
                <Acao
                  texto="Regras e multas"
                  icone={ScrollText}
                  onPress={() => router.push("/regras-casa")}
                />
                <Acao
                  texto="Sair desta casa"
                  icone={UserMinus}
                  disabled={g.ocupado}
                  onPress={() => {
                    setSucessorSelecionado(
                      outrosMoradores.length === 1
                        ? outrosMoradores[0].id
                        : null,
                    );
                    setConfirmacao("sair");
                  }}
                />
                {g.admin && (
                  <Acao
                    texto={
                      acaoAtiva === "excluir" ? "Excluindo…" : "Excluir casa"
                    }
                    icone={Trash2}
                    variante="perigo"
                    carregando={acaoAtiva === "excluir"}
                    disabled={g.ocupado}
                    onPress={() => setConfirmacao("casa")}
                  />
                )}
              </View>
            </>
          )}
          <ConfirmarAcao
            mensagem={
              confirmacao === "casa" && g.admin
                ? "Excluir esta casa permanentemente? Todas as tarefas, rodízios, regras, multas, listas de compras, convites e vínculos da casa serão removidos."
                : confirmacao === "sair" && (!g.admin || adminUnicoMorador)
                  ? adminUnicoMorador
                    ? "Você é o único morador desta casa. Ao sair, a casa e todos os dados vinculados serão excluídos permanentemente."
                    : "Sair desta casa? Você perderá o acesso às tarefas até receber um novo convite."
                  : null
            }
            ocupado={g.ocupado}
            onCancelar={() => setConfirmacao(null)}
            onConfirmar={() => void confirmar()}
          />
          <Modal
            transparent
            animationType="fade"
            visible={Boolean(
              confirmacao === "sair" && g.admin && !adminUnicoMorador,
            )}
            onRequestClose={() => {
              if (!g.ocupado) setConfirmacao(null);
            }}
          >
            <View style={localStyles.backdrop}>
              <View accessibilityViewIsModal style={localStyles.modalCard}>
                <Text accessibilityRole="header" style={styles.subtitle}>
                  Transferir administração e sair
                </Text>
                {moradoresCasa === null ? (
                  <Text style={styles.text}>
                    Carregando os moradores da casa…
                  </Text>
                ) : (
                  <>
                    <Text style={styles.text}>
                      Escolha quem assumirá a administração antes da sua saída:
                    </Text>
                    <View style={localStyles.list}>
                      {outrosMoradores.map((morador) => {
                        const selecionado = sucessorSelecionado === morador.id;
                        return (
                          <MotionPressable
                            key={morador.id}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selecionado }}
                            disabled={g.ocupado}
                            onPress={() => setSucessorSelecionado(morador.id)}
                            style={[
                              localStyles.option,
                              selecionado && localStyles.optionSelected,
                            ]}
                          >
                            <Text style={styles.text}>
                              {morador.em_ferias
                                ? `${morador.nome} (Em férias)`
                                : morador.nome}
                            </Text>
                          </MotionPressable>
                        );
                      })}
                    </View>
                  </>
                )}
                <View style={styles.row}>
                  <Acao
                    texto="Cancelar"
                    icone={X}
                    disabled={g.ocupado}
                    onPress={() => setConfirmacao(null)}
                  />
                  {moradoresCasa !== null && (
                    <Acao
                      texto={
                        acaoAtiva === "sair"
                          ? "Transferindo…"
                          : "Transferir e sair"
                      }
                      icone={UserMinus}
                      variante="primaria"
                      carregando={acaoAtiva === "sair"}
                      disabled={g.ocupado || !sucessorSelecionado}
                      onPress={() => void confirmar()}
                    />
                  )}
                </View>
              </View>
            </View>
          </Modal>
        </View>
      </ScrollAtualizavel>
    </SafeAreaView>
  );
}

const localStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.four,
    backgroundColor: "#0008",
  },
  modalCard: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    gap: Spacing.three,
    padding: Spacing.five,
    borderRadius: 32,
    backgroundColor: Caldera.limestone,
  },
  list: { gap: Spacing.two },
  option: {
    borderWidth: 1.5,
    borderColor: Caldera.obsidian,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    backgroundColor: Caldera.pumice,
  },
  optionSelected: {
    backgroundColor: Caldera.ember,
    borderColor: Caldera.ember,
  },
});
