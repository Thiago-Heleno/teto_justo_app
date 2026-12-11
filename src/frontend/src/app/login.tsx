import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useStore } from "zustand";

import { CadastroScreen } from "@/components/cadastro";
import { LoginScreen } from "@/components/login";
import { RecuperarSenhaScreen } from "@/components/recuperar-senha";
import { RedefinirSenhaScreen } from "@/components/redefinir-senha";
import { VerificacaoEmailScreen } from "@/components/verificacao-email";
import type { DadosConta } from "@/services/autenticacao-api";
import { sessao } from "@/services/sessao-store";

export default function AutenticacaoScreen() {
  const { modo } = useLocalSearchParams<{ modo?: string | string[] }>();
  const modoParam = Array.isArray(modo) ? modo[0] : modo;
  const convitePendente = useStore(sessao, (estado) => estado.convitePendente);
  const [modoManual, setModoManual] = useState<{
    param?: string;
    cadastro: boolean;
  }>();
  const cadastroAberto =
    modoManual && modoManual.param === modoParam
      ? modoManual.cadastro
      : modoParam === "cadastro";
  const [emailLogin, setEmailLogin] = useState("");
  const [mensagemCadastro, setMensagemCadastro] = useState<string>();

  const avisoConvite = convitePendente
    ? `Convite ${convitePendente} salvo. Após entrar na sua conta, você entrará direto na casa.`
    : undefined;
  // Dados do cadastro ficam só em memória até o código ser confirmado.
  const [pendente, setPendente] = useState<{
    dados: DadosConta;
    token: string;
  }>();
  // Recuperação de senha: sem token, pede o e-mail; com token, pede o código.
  const [recuperacao, setRecuperacao] = useState<{
    email: string;
    token?: string;
  }>();

  if (recuperacao?.token) {
    return (
      <RedefinirSenhaScreen
        email={recuperacao.email}
        tokenInicial={recuperacao.token}
        onVoltar={(email) => {
          setEmailLogin(email);
          setRecuperacao(undefined);
        }}
        onRedefinida={(email) => {
          setEmailLogin(email);
          setMensagemCadastro("Senha alterada. Entre com a nova senha.");
          setRecuperacao(undefined);
        }}
      />
    );
  }

  if (recuperacao) {
    return (
      <RecuperarSenhaScreen
        emailInicial={recuperacao.email}
        onVoltar={(email) => {
          setEmailLogin(email);
          setRecuperacao(undefined);
        }}
        onCodigoEnviado={(email, token) => setRecuperacao({ email, token })}
      />
    );
  }

  if (pendente) {
    return (
      <VerificacaoEmailScreen
        dados={pendente.dados}
        tokenInicial={pendente.token}
        onVoltar={(email) => {
          setEmailLogin(email);
          setPendente(undefined);
        }}
        onVerificado={(email) => {
          setEmailLogin(email);
          setMensagemCadastro(
            "E-mail verificado e conta criada. Entre com seu e-mail e senha.",
          );
          setPendente(undefined);
          setModoManual({ param: modoParam, cadastro: false });
        }}
      />
    );
  }

  if (cadastroAberto) {
    return (
      <CadastroScreen
        avisoConvite={avisoConvite}
        emailInicial={emailLogin}
        onVoltar={(email) => {
          setEmailLogin(email);
          setModoManual({ param: modoParam, cadastro: false });
        }}
        onCodigoEnviado={(dados, token) => setPendente({ dados, token })}
      />
    );
  }

  return (
    <LoginScreen
      avisoConvite={avisoConvite}
      emailInicial={emailLogin}
      mensagemCadastro={mensagemCadastro}
      onIniciarLogin={() => setMensagemCadastro(undefined)}
      onCriarConta={(email) => {
        setEmailLogin(email);
        setMensagemCadastro(undefined);
        setModoManual({ param: modoParam, cadastro: true });
      }}
      onEsqueciSenha={(email) => {
        setEmailLogin(email);
        setMensagemCadastro(undefined);
        setRecuperacao({ email });
      }}
    />
  );
}
