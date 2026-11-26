import { useEffect } from "react";
import { toast } from "sonner";

// Avisa quando uma versão nova do Echo foi publicada enquanto a aba estava aberta.
// Sem isso, quem deixa o Echo aberto continua rodando o código antigo (com erros já
// corrigidos) até recarregar a página por conta própria.
const ENTRY_RE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;
const EVERY = 5 * 60_000;

function currentEntry(): string | null {
  for (const el of document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>("link[rel=modulepreload], script[src]")) {
    const m = ("href" in el ? el.href : el.src)?.match(ENTRY_RE);
    if (m) return m[0];
  }
  return null;
}

export function UpdateNotice() {
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const mine = currentEntry();
    if (!mine) return;
    let shown = false;
    let last = 0;
    const reload = () => window.location.reload();
    const show = () => {
      if (shown) return;
      shown = true;
      toast.info("Nova versão do Echo disponível", {
        id: "echo-update",
        duration: Infinity,
        description: "Salve o que estiver editando e atualize para usar as correções mais recentes.",
        action: { label: "Atualizar", onClick: reload },
      });
    };
    const check = async () => {
      if (shown || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const html = await fetch("/", { cache: "no-store", credentials: "same-origin" }).then((r) => (r.ok ? r.text() : ""));
        const live = html.match(ENTRY_RE)?.[0];
        if (live && live !== mine) show();
      } catch { /* sem rede: tenta de novo depois */ }
    };
    // Um pedaço do código antigo já não existe no servidor: a versão mudou.
    const onPreloadError = (ev: Event) => { ev.preventDefault(); show(); };
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    const timer = window.setInterval(check, EVERY);
    window.addEventListener("vite:preloadError", onPreloadError);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("vite:preloadError", onPreloadError);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);
  return null;
}
