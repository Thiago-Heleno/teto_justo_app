export type DadosCadastro = {
  nome: string;
  email: string;
  senha: string;
  confirmacao: string;
};

export type ErrosCadastro = Partial<Record<keyof DadosCadastro, string>>;

export function validarEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ? undefined
    : "Informe um e-mail válido.";
}

export function validarPerfil(dados: Pick<DadosCadastro, "nome" | "email">) {
  const erros: ErrosCadastro = {};

  if (!dados.nome.trim()) erros.nome = "Informe seu nome.";
  const erroEmail = validarEmail(dados.email);
  if (erroEmail) erros.email = erroEmail;
  return erros;
}

export const TAMANHO_CODIGO = 5;

export function somenteDigitosDoCodigo(valor: string) {
  return valor.replace(/\D/g, "").slice(0, TAMANHO_CODIGO);
}

export function validarNovaSenha(
  dados: Pick<DadosCadastro, "senha" | "confirmacao">,
): ErrosCadastro {
  const erros: ErrosCadastro = {};

  if (!dados.senha.trim()) erros.senha = "Informe uma senha.";
  if (!dados.confirmacao) {
    erros.confirmacao = "Confirme sua senha.";
  } else if (dados.senha !== dados.confirmacao) {
    erros.confirmacao = "As senhas não coincidem.";
  }

  return erros;
}

export function validarCadastro(dados: DadosCadastro): ErrosCadastro {
  return { ...validarPerfil(dados), ...validarNovaSenha(dados) };
}

export type DadosAlteracaoSenha = {
  senhaAtual: string;
  novaSenha: string;
  confirmacao: string;
};

export type ErrosAlteracaoSenha = Partial<
  Record<keyof DadosAlteracaoSenha, string>
>;

export function validarAlteracaoSenha(
  dados: DadosAlteracaoSenha,
): ErrosAlteracaoSenha {
  const erros: ErrosAlteracaoSenha = {};
  if (!dados.senhaAtual.trim()) {
    erros.senhaAtual = "Informe sua senha atual.";
  }

  const validacaoNova = validarNovaSenha({
    senha: dados.novaSenha,
    confirmacao: dados.confirmacao,
  });
  if (validacaoNova.senha) {
    erros.novaSenha = validacaoNova.senha;
  } else if (new TextEncoder().encode(dados.novaSenha).length > 72) {
    erros.novaSenha = "A senha deve ter no máximo 72 bytes.";
  } else if (dados.senhaAtual && dados.novaSenha === dados.senhaAtual) {
    erros.novaSenha = "A nova senha deve ser diferente da senha atual.";
  }
  if (validacaoNova.confirmacao) {
    erros.confirmacao = validacaoNova.confirmacao;
  }

  return erros;
}
