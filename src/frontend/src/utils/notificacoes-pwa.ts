export const CHAVE_DISPENSAR_PROMPT_PWA =
  "teto_justo_pwa_push_prompt_dispensado";
export const CHAVE_TOKEN_WEB_PUSH = "teto_justo_push_token_web";

type WindowComPwa = Window & {
  PushManager?: unknown;
};

type NavigatorComStandalone = Navigator & {
  standalone?: boolean;
};

export function lerTokenWebPushSalvo(): string | null {
  try {
    return typeof localStorage !== "undefined"
      ? localStorage.getItem(CHAVE_TOKEN_WEB_PUSH)
      : null;
  } catch {
    return null;
  }
}

export function estaEmPwaInstalado(): boolean {
  if (typeof window === "undefined") return false;
  const nav = (window.navigator ?? globalThis.navigator) as
    NavigatorComStandalone | undefined;
  if (nav?.standalone === true) return true;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(display-mode: standalone)").matches;
  }
  return false;
}

export function suporteNotificacaoWeb(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator ?? globalThis.navigator;
  const win = window as WindowComPwa;
  return Boolean(
    nav &&
    "serviceWorker" in nav &&
    ("Notification" in win || typeof Notification !== "undefined") &&
    ("PushManager" in win || "PushManager" in globalThis),
  );
}

export function permissaoNotificacaoWeb():
  NotificationPermission | "unsupported" {
  if (!suporteNotificacaoWeb() || typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission;
}

export function promptNotificacoesPwaDispensado(): boolean {
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(CHAVE_DISPENSAR_PROMPT_PWA) === "1"
    );
  } catch {
    return false;
  }
}

export function dispensarPromptNotificacoesPwa(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CHAVE_DISPENSAR_PROMPT_PWA, "1");
    }
  } catch {
    // Ignora falha de armazenamento em modo privado.
  }
}

export function deveExibirPromptNotificacoesPwa(opcoes?: {
  configurado?: boolean;
}): boolean {
  if (opcoes?.configurado === false) return false;
  if (!estaEmPwaInstalado()) return false;
  if (permissaoNotificacaoWeb() !== "default") return false;
  if (promptNotificacoesPwaDispensado()) return false;
  return true;
}

export function deveSincronizarWebPushSilenciosamente(
  tokenSalvo: string | null,
  opcoes?: { configurado?: boolean },
): boolean {
  if (opcoes?.configurado === false) return false;
  if (!estaEmPwaInstalado()) return false;
  if (permissaoNotificacaoWeb() !== "granted") return false;
  return !tokenSalvo;
}
