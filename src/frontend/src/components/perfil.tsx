import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Bell,
  BellRing,
  Camera,
  FileText,
  KeyRound,
  LogOut,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
  Undo2,
  X,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { BotaoVoltar } from "@/components/botao-voltar";
import { Acao, styles as ui } from "@/components/gerenciamento-ui";
import { ScrollAtualizavel } from "@/components/scroll-atualizavel";
import { Caldera, CompactFont, Spacing } from "@/constants/theme";
import { ErroApi } from "@/services/api";
import { sair } from "@/services/autenticacao-api";
import {
  ativarNotificacoes,
  notificacoesAtivas,
} from "@/services/notificacoes";
import {
  alterarSenha,
  atualizarPerfil,
  carregarPerfil,
  excluirConta,
  type Perfil,
} from "@/services/perfil-api";
import { webPushDisponivel } from "@/services/web-push";
import {
  validarAlteracaoSenha,
  validarPerfil,
  type ErrosAlteracaoSenha,
  type ErrosCadastro,
} from "@/utils/cadastro";
import { selecionarFoto } from "@/utils/selecionar-foto";

type AcaoPerfil = "foto" | "salvar" | "senha" | "sair" | "excluir" | null;

function mensagemDe(falha: unknown, padrao: string) {
  if (falha instanceof ErroApi) return falha.message;
  if (falha instanceof TypeError) {
    return "Não foi possível conectar ao servidor. Verifique sua conexão.";
  }
  return padrao;
}

export function PerfilUsuario({ onVoltar }: { onVoltar?: () => void }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compacto = width < 720;

  const [perfil, setPerfil] = useState<Perfil>();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [novaFoto, setNovaFoto] = useState<string | null>();
  const [errosCampos, setErrosCampos] = useState<ErrosCadastro>({});
  const [erro, setErro] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [acaoAtiva, setAcaoAtiva] = useState<AcaoPerfil>(null);
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);
  const [alterandoSenhaAberta, setAlterandoSenhaAberta] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacaoSenha, setConfirmacaoSenha] = useState("");
  const [errosSenha, setErrosSenha] = useState<ErrosAlteracaoSenha>({});
  const [pushAtivo, setPushAtivo] = useState(false);
  const [ativandoPush, setAtivandoPush] = useState(false);
  const emAndamento = useRef(false);
  const ocupado = acaoAtiva !== null;

  useEffect(() => {
    const controlador = new AbortController();
    carregarPerfil(controlador.signal)
      .then((dados) => {
        if (controlador.signal.aborted) return;
        setPerfil(dados);
        setNome(dados.nome);
        setEmail(dados.email);
        setErro(undefined);
      })
      .catch((falha) => {
        if (!controlador.signal.aborted) {
          setErro(mensagemDe(falha, "Não foi possível carregar seu perfil."));
        }
      })
      .finally(() => {
        if (!controlador.signal.aborted) {
          setCarregando(false);
          setAtualizando(false);
        }
      });
    return () => controlador.abort();
  }, [tentativa]);

  useEffect(() => {
    void notificacoesAtivas()
      .then(setPushAtivo)
      .catch(() => {});
  }, []);

  const recarregar = useCallback(() => {
    setAtualizando(true);
    setErro(undefined);
    setTentativa((valor) => valor + 1);
  }, []);

  async function ativarPush() {
    if (ativandoPush) return;
    setAtivandoPush(true);
    setErro(undefined);
    try {
      if (await ativarNotificacoes()) {
        setPushAtivo(true);
        setAviso("Notificações ativadas neste aparelho.");
      } else {
        setErro(
          "Permita notificações nas configurações do aparelho ou do navegador para ativar os avisos.",
        );
      }
    } catch (falha) {
      setErro(
        falha instanceof Error && falha.name === "AvisoPush"
          ? falha.message
          : mensagemDe(falha, "Não foi possível ativar as notificações."),
      );
    } finally {
      setAtivandoPush(false);
    }
  }

  const fotoExibida = novaFoto === undefined ? perfil?.foto : novaFoto;
  const alterado =
    perfil !== undefined &&
    (nome.trim() !== perfil.nome ||
      email.trim() !== perfil.email ||
      novaFoto !== undefined);

  async function escolherFoto() {
    if (!perfil || emAndamento.current) return;
    emAndamento.current = true;
    setAcaoAtiva("foto");
    setErro(undefined);
    setAviso(undefined);
    try {
      const foto = await selecionarFoto({
        larguraMaxima: 512,
        alturaMaxima: 512,
        qualidade: 0.82,
      });
      if (foto !== null) {
        if (foto === perfil.foto) {
          setNovaFoto(undefined);
        } else {
          setNovaFoto(foto);
          setAviso("Foto pronta. Toque em Salvar alterações para enviar.");
        }
      }
    } catch (falha) {
      setErro(
        falha instanceof Error
          ? falha.message
          : "Não foi possível abrir a foto.",
      );
    } finally {
      emAndamento.current = false;
      setAcaoAtiva(null);
    }
  }

  async function salvar() {
    if (emAndamento.current || !perfil || !alterado) return;
    const validacao = validarPerfil({ nome, email });
    setErrosCampos(validacao);
    setErro(undefined);
    setAviso(undefined);
    if (Object.keys(validacao).length) return;

    emAndamento.current = true;
    setAcaoAtiva("salvar");
    try {
      const atualizado = await atualizarPerfil(perfil.id, {
        ...(nome.trim() !== perfil.nome && { nome: nome.trim() }),
        ...(email.trim() !== perfil.email && { email: email.trim() }),
        ...(novaFoto !== undefined && { foto: novaFoto }),
      });
      setPerfil(atualizado);
      setNovaFoto(undefined);
      setNome(atualizado.nome);
      setEmail(atualizado.email);
      setAviso("Dados atualizados.");
    } catch (falha) {
      if (
        falha instanceof ErroApi &&
        falha.status === 400 &&
        falha.message.toLowerCase().includes("e-mail")
      ) {
        setErrosCampos({ email: falha.message });
      } else if (!(falha instanceof ErroApi && falha.status === 401)) {
        setErro(mensagemDe(falha, "Não foi possível salvar seus dados."));
      }
    } finally {
      emAndamento.current = false;
      setAcaoAtiva(null);
    }
  }

  async function confirmarExclusao() {
    if (emAndamento.current || !perfil) return;
    emAndamento.current = true;
    setAcaoAtiva("excluir");
    setErro(undefined);
    setAviso(undefined);
    try {
      await excluirConta(perfil.id);
      return;
    } catch (falha) {
      if (!(falha instanceof ErroApi && falha.status === 401)) {
        setErro(mensagemDe(falha, "Não foi possível excluir sua conta."));
      }
    }
    emAndamento.current = false;
    setAcaoAtiva(null);
    setConfirmacaoAberta(false);
  }

  async function sairDaConta() {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setAcaoAtiva("sair");
    setErro(undefined);
    setAviso(undefined);
    try {
      await sair();
      return;
    } catch (falha) {
      setErro(mensagemDe(falha, "Não foi possível sair da conta."));
    }
    emAndamento.current = false;
    setAcaoAtiva(null);
  }

  function cancelarAlteracaoSenha() {
    setAlterandoSenhaAberta(false);
    setSenhaAtual("");
    setNovaSenha("");
    setConfirmacaoSenha("");
    setErrosSenha({});
  }

  async function enviarAlteracaoSenha() {
    if (emAndamento.current || !perfil) return;
    const validacao = validarAlteracaoSenha({
      senhaAtual,
      novaSenha,
      confirmacao: confirmacaoSenha,
    });
    setErrosSenha(validacao);
    setErro(undefined);
    setAviso(undefined);
    if (Object.keys(validacao).length) return;

    emAndamento.current = true;
    setAcaoAtiva("senha");
    try {
      await alterarSenha(senhaAtual, novaSenha);
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmacaoSenha("");
      setErrosSenha({});
      setAlterandoSenhaAberta(false);
      setAviso("Senha alterada com sucesso.");
    } catch (falha) {
      if (falha instanceof ErroApi && falha.status === 400) {
        const msg = falha.message.toLowerCase();
        if (msg.includes("diferente")) {
          setErrosSenha({ novaSenha: falha.message });
        } else if (msg.includes("senha atual")) {
          setErrosSenha({ senhaAtual: falha.message });
        } else {
          setErro(falha.message);
        }
      } else if (falha instanceof ErroApi && falha.status === 422) {
        const campos: ErrosAlteracaoSenha = {};
        for (const item of falha.validacoes) {
          if (item.loc[0] !== "body") continue;
          if (item.loc[1] === "senha_atual") campos.senhaAtual = item.msg;
          else if (item.loc[1] === "nova_senha") campos.novaSenha = item.msg;
        }
        if (Object.keys(campos).length) setErrosSenha(campos);
        else setErro(falha.message);
      } else if (!(falha instanceof ErroApi && falha.status === 401)) {
        setErro(mensagemDe(falha, "Não foi possível alterar sua senha."));
      }
    } finally {
      emAndamento.current = false;
      setAcaoAtiva(null);
    }
  }

  return (
    <SafeAreaView style={ui.safe} edges={["top", "left", "right"]}>
      <ScrollAtualizavel
        atualizando={atualizando}
        onAtualizar={recarregar}
        contentContainerStyle={[ui.page, compacto && ui.pageSmall]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={ui.content}>
          {onVoltar && <BotaoVoltar onPress={onVoltar} />}

          <View style={ui.heading}>
            <View style={ui.headingCopy}>
              <Text style={ui.eyebrow}>TETO JUSTO</Text>
              <Text
                accessibilityRole="header"
                style={[ui.title, compacto && ui.titleSmall]}
              >
                MEU PERFIL
              </Text>
              <Text style={ui.text}>
                Gerencie sua foto, seus dados de acesso e as preferências do
                aplicativo.
              </Text>
            </View>
            {perfil && (
              <Acao
                texto={atualizando ? "Atualizando…" : "Atualizar"}
                icone={RefreshCw}
                carregando={atualizando}
                disabled={ocupado}
                onPress={recarregar}
              />
            )}
          </View>

          {carregando && (
            <View
              style={[ui.card, compacto && ui.cardSmall, styles.loadingBox]}
            >
              <ActivityIndicator
                color={Caldera.obsidian}
                accessibilityLabel="Carregando perfil"
              />
              <Text style={ui.text}>Carregando seus dados…</Text>
            </View>
          )}

          {erro && (
            <View style={[ui.card, compacto && ui.cardSmall]}>
              <Text accessibilityRole="alert" style={ui.error}>
                {erro}
              </Text>
              {!perfil && !carregando && (
                <Acao
                  texto="Tentar novamente"
                  icone={RefreshCw}
                  variante="primaria"
                  onPress={() => {
                    setErro(undefined);
                    setCarregando(true);
                    setTentativa((valor) => valor + 1);
                  }}
                />
              )}
            </View>
          )}

          {aviso && (
            <View
              accessibilityLiveRegion="polite"
              style={[ui.card, compacto && ui.cardSmall, styles.noticeCard]}
            >
              <Text style={ui.text}>{aviso}</Text>
            </View>
          )}

          {perfil && (
            <>
              <View style={[ui.card, compacto && ui.cardSmall]}>
                <Text accessibilityRole="header" style={ui.subtitle}>
                  DADOS E FOTO
                </Text>

                <View style={styles.photoRow}>
                  <Avatar nome={perfil.nome} foto={fotoExibida} tamanho={96} />
                  <View style={styles.photoActions}>
                    <Acao
                      texto={
                        acaoAtiva === "foto"
                          ? "Processando foto…"
                          : "Escolher foto"
                      }
                      icone={Camera}
                      carregando={acaoAtiva === "foto"}
                      disabled={ocupado}
                      onPress={() => void escolherFoto()}
                    />
                    {(fotoExibida || novaFoto === null) && (
                      <Acao
                        texto={
                          novaFoto === null
                            ? "Desfazer remoção"
                            : "Remover foto"
                        }
                        icone={novaFoto === null ? Undo2 : Trash2}
                        disabled={ocupado}
                        onPress={() => {
                          setNovaFoto(
                            fotoExibida && perfil.foto ? null : undefined,
                          );
                          setErro(undefined);
                          setAviso(undefined);
                        }}
                      />
                    )}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={ui.label}>Nome</Text>
                  <TextInput
                    accessibilityLabel="Nome"
                    style={[ui.input, errosCampos.nome && styles.inputError]}
                    value={nome}
                    onChangeText={(valor) => {
                      setNome(valor);
                      setErrosCampos((atuais) => ({
                        ...atuais,
                        nome: undefined,
                      }));
                      setAviso(undefined);
                    }}
                    autoComplete="name"
                    autoCapitalize="words"
                    editable={!ocupado}
                  />
                  {errosCampos.nome && (
                    <Text accessibilityRole="alert" style={ui.error}>
                      {errosCampos.nome}
                    </Text>
                  )}
                </View>

                <View style={styles.field}>
                  <Text style={ui.label}>E-mail</Text>
                  <TextInput
                    accessibilityLabel="E-mail"
                    style={[ui.input, errosCampos.email && styles.inputError]}
                    value={email}
                    onChangeText={(valor) => {
                      setEmail(valor);
                      setErrosCampos((atuais) => ({
                        ...atuais,
                        email: undefined,
                      }));
                      setAviso(undefined);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    editable={!ocupado}
                    onSubmitEditing={() => void salvar()}
                  />
                  {errosCampos.email && (
                    <Text accessibilityRole="alert" style={ui.error}>
                      {errosCampos.email}
                    </Text>
                  )}
                </View>

                <Acao
                  texto={
                    acaoAtiva === "salvar"
                      ? novaFoto !== undefined
                        ? "Enviando foto e salvando…"
                        : "Salvando alterações…"
                      : "Salvar alterações"
                  }
                  icone={Save}
                  variante="primaria"
                  carregando={acaoAtiva === "salvar"}
                  disabled={ocupado || !alterado}
                  onPress={() => void salvar()}
                />
              </View>

              <View style={[ui.card, compacto && ui.cardSmall]}>
                <Text accessibilityRole="header" style={ui.subtitle}>
                  SEGURANÇA
                </Text>
                {!alterandoSenhaAberta ? (
                  <>
                    <Text style={ui.text}>
                      Atualize sua senha de acesso quando precisar. Outros
                      aparelhos conectados serão desconectados após a troca.
                    </Text>
                    <Acao
                      texto="Alterar senha"
                      icone={KeyRound}
                      disabled={ocupado}
                      onPress={() => {
                        setAlterandoSenhaAberta(true);
                        setErrosSenha({});
                        setErro(undefined);
                        setAviso(undefined);
                      }}
                    />
                  </>
                ) : (
                  <>
                    <View style={styles.field}>
                      <Text style={ui.label}>Senha atual</Text>
                      <TextInput
                        accessibilityLabel="Senha atual"
                        style={[
                          ui.input,
                          errosSenha.senhaAtual && styles.inputError,
                        ]}
                        value={senhaAtual}
                        onChangeText={(valor) => {
                          setSenhaAtual(valor);
                          setErrosSenha((atuais) => ({
                            ...atuais,
                            senhaAtual: undefined,
                          }));
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="current-password"
                        secureTextEntry
                        editable={!ocupado}
                      />
                      {errosSenha.senhaAtual && (
                        <Text accessibilityRole="alert" style={ui.error}>
                          {errosSenha.senhaAtual}
                        </Text>
                      )}
                    </View>

                    <View style={styles.field}>
                      <Text style={ui.label}>Nova senha</Text>
                      <TextInput
                        accessibilityLabel="Nova senha"
                        style={[
                          ui.input,
                          errosSenha.novaSenha && styles.inputError,
                        ]}
                        value={novaSenha}
                        onChangeText={(valor) => {
                          setNovaSenha(valor);
                          setErrosSenha((atuais) => ({
                            ...atuais,
                            novaSenha: undefined,
                          }));
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="new-password"
                        secureTextEntry
                        editable={!ocupado}
                      />
                      {errosSenha.novaSenha && (
                        <Text accessibilityRole="alert" style={ui.error}>
                          {errosSenha.novaSenha}
                        </Text>
                      )}
                    </View>

                    <View style={styles.field}>
                      <Text style={ui.label}>Confirmar nova senha</Text>
                      <TextInput
                        accessibilityLabel="Confirmar nova senha"
                        style={[
                          ui.input,
                          errosSenha.confirmacao && styles.inputError,
                        ]}
                        value={confirmacaoSenha}
                        onChangeText={(valor) => {
                          setConfirmacaoSenha(valor);
                          setErrosSenha((atuais) => ({
                            ...atuais,
                            confirmacao: undefined,
                          }));
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="new-password"
                        secureTextEntry
                        editable={!ocupado}
                        onSubmitEditing={() => void enviarAlteracaoSenha()}
                      />
                      {errosSenha.confirmacao && (
                        <Text accessibilityRole="alert" style={ui.error}>
                          {errosSenha.confirmacao}
                        </Text>
                      )}
                    </View>

                    <View style={ui.row}>
                      <Acao
                        texto={
                          acaoAtiva === "senha"
                            ? "Alterando senha…"
                            : "Salvar nova senha"
                        }
                        icone={Save}
                        variante="primaria"
                        carregando={acaoAtiva === "senha"}
                        disabled={ocupado}
                        onPress={() => void enviarAlteracaoSenha()}
                      />
                      <Acao
                        texto="Cancelar"
                        icone={X}
                        disabled={ocupado}
                        onPress={cancelarAlteracaoSenha}
                      />
                    </View>
                  </>
                )}
              </View>

              <View style={[ui.card, compacto && ui.cardSmall]}>
                <Text accessibilityRole="header" style={ui.subtitle}>
                  NOTIFICAÇÕES E APLICATIVO
                </Text>
                {Platform.OS === "web" && !webPushDisponivel() && (
                  <Text style={ui.text}>
                    Para receber notificações neste aparelho, instale o app na
                    Tela de Início.
                  </Text>
                )}
                <View style={ui.row}>
                  {(Platform.OS !== "web" || webPushDisponivel()) && (
                    <Acao
                      texto={
                        ativandoPush
                          ? "Ativando…"
                          : pushAtivo
                            ? "Notificações ativas"
                            : "Ativar notificações"
                      }
                      icone={pushAtivo ? BellRing : Bell}
                      carregando={ativandoPush}
                      disabled={pushAtivo || ativandoPush || ocupado}
                      onPress={() => void ativarPush()}
                    />
                  )}
                  {Platform.OS === "web" && (
                    <Acao
                      texto="Como instalar no iPhone"
                      icone={Smartphone}
                      disabled={ocupado}
                      onPress={() => router.push("/instalar-iphone")}
                    />
                  )}
                  <Acao
                    texto="Termos de Uso"
                    icone={FileText}
                    disabled={ocupado}
                    onPress={() => router.push("/termos")}
                  />
                </View>
              </View>

              <View style={[ui.card, compacto && ui.cardSmall]}>
                <Text accessibilityRole="header" style={ui.subtitle}>
                  CONTA
                </Text>
                <View style={ui.row}>
                  <Acao
                    texto={acaoAtiva === "sair" ? "Saindo…" : "Sair da conta"}
                    icone={LogOut}
                    carregando={acaoAtiva === "sair"}
                    disabled={ocupado}
                    onPress={() => void sairDaConta()}
                  />
                  <Acao
                    texto="Excluir conta"
                    icone={Trash2}
                    variante="perigo"
                    disabled={ocupado}
                    onPress={() => setConfirmacaoAberta(true)}
                  />
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollAtualizavel>

      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!ocupado) setConfirmacaoAberta(false);
        }}
        transparent
        visible={confirmacaoAberta}
      >
        <View style={ui.backdrop}>
          <View accessibilityViewIsModal style={ui.modal}>
            <Text accessibilityRole="header" style={styles.modalTitle}>
              EXCLUIR SUA CONTA?
            </Text>
            <Text style={ui.text}>
              Esta ação não pode ser desfeita. Se você for administrador de uma
              casa, transfira a administração ou exclua a casa antes.
            </Text>
            <View style={ui.row}>
              <Acao
                texto="Cancelar"
                icone={X}
                disabled={ocupado}
                onPress={() => setConfirmacaoAberta(false)}
              />
              <Acao
                texto={acaoAtiva === "excluir" ? "Excluindo…" : "Excluir conta"}
                icone={Trash2}
                variante="perigo"
                carregando={acaoAtiva === "excluir"}
                disabled={ocupado}
                onPress={() => void confirmarExclusao()}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  noticeCard: {
    borderWidth: 1.5,
    borderColor: Caldera.ember,
  },
  photoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.three,
  },
  photoActions: {
    flex: 1,
    minWidth: 180,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  field: { gap: Spacing.two },
  inputError: { borderColor: "#a32316" },
  modalTitle: {
    color: Caldera.obsidian,
    fontFamily: CompactFont,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: 0.64,
  },
});
