// ---------------------------------------------------------------------------
// Echo · Layout dos ambientes
// Barra superior do Echo + navegação interna do ambiente + conteúdo. As guardas
// de acesso continuam nos layouts de cada ambiente; aqui só a moldura.
// ---------------------------------------------------------------------------
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ClientHeader } from "./client-header";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { OrbitLoader } from "./logo";
import { Button, EmptyState } from "./primitives";
import { EchoTopbar, type EnvDef } from "./shell";
import { isViewingAsClient, stopViewAsClient, viewingAsClientBrandName } from "@/lib/view-as";
import { isDemoMode } from "@/lib/home-data";
import { useEffect, useState } from "react";

export type SubnavItem = { to: string; label: string; exact?: boolean; icon?: IconName; params?: Record<string, string>; search?: Record<string, unknown>; disabled?: boolean; depth?: number };

export function EchoSubnav({ items, secondary, label }: { items: SubnavItem[]; secondary?: SubnavItem[]; label: string }) {
  const location = useRouterState({ select: (s) => s.location });
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { if (!expanded) return; const close = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false); }; document.addEventListener("keydown", close); return () => document.removeEventListener("keydown", close); }, [expanded]);
  useEffect(() => setExpanded(false), [location.href]);
  const resolve = (it: SubnavItem) => Object.entries(it.params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), it.to);
  const isOn = (it: SubnavItem) => {
    const href = resolve(it);
    const pathMatches = it.exact ? location.pathname.replace(/\/$/, "") === href.replace(/\/$/, "") : location.pathname === href || location.pathname.startsWith(`${href}/`);
    return pathMatches && Object.entries(it.search ?? {}).every(([k, v]) => v === undefined || ((location.search as Record<string, unknown>)[k] ?? (k === "secao" ? "agencia" : k === "tab" && (v === "visao" || v === "ideias") ? v : undefined)) === v);
  };
  const link = (it: SubnavItem) => it.disabled ? <span key={it.label} className="echo-sublink is-disabled" aria-disabled="true"><Icon name="lock" size="sm" />{it.label}<small>Em breve</small></span> : (
    <Link key={it.to + it.label} to={it.to as never} params={it.params as never} search={it.search as never} className={`echo-sublink${it.depth ? " nested" : ""}${isOn(it) ? " on" : ""}`} aria-current={isOn(it) ? "page" : undefined}>
      {it.icon && <Icon name={it.icon} size="sm" />}{it.label}
    </Link>
  );
  return <aside className={`echo-context-nav${expanded ? " expanded" : ""}`}>
    <button className="e-btn secondary echo-sections-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><Icon name="list" />Seções de {label}<Icon name="chevDown" size="sm" /></button>
    <nav className="echo-context-links" aria-label={label}>
      <span className="e-label">{label}</span>
      <div className="echo-subnav-main">{items.map(link)}</div>
      {!!secondary?.length && <div className="echo-subnav-side">{secondary.map(link)}</div>}
    </nav>
  </aside>;
}

/** Aviso do modo demonstração dentro dos ambientes: sem banco, as telas ficam vazias. */
export function DemoNotice({ withData, persistent }: { withData?: boolean; persistent?: boolean }) {
  const [demo, setDemo] = useState(false);
  useEffect(() => setDemo(isDemoMode()), []);
  if (!demo) return null;
  return (
    <div className="echo-demo" role="status" style={{ marginTop: 6, marginBottom: 12 }}>
      <Icon name="info" size="sm" />
      {withData ? (
        <span><b>Modo demonstração.</b> {persistent ? "Os documentos estratégicos ficam salvos neste navegador." : "Dados de exemplo. Você pode testar criar, editar e confirmar; nada é salvo ao recarregar a página."}</span>
      ) : (
        <span><b>Modo demonstração.</b> Este ambiente lê os dados do banco, que não está conectado aqui. A moldura é a do Echo; o conteúdo aparece quando o Supabase estiver configurado.</span>
      )}
    </div>
  );
}

/** Faixa do modo "Ver como cliente": sempre visível enquanto ativo. */
export function ViewAsBanner() {
  const navigate = useNavigate();
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isViewingAsClient()), []);
  if (!on) return null;
  return (
    <div className="echo-viewas" role="status">
      <Icon name="eye" size="sm" />
      <span>Visualizando como <b>{viewingAsClientBrandName() ?? "cliente"}</b>. Nada é gravado em nome do cliente.</span>
      <span className="sp" />
      <Button size="sm" variant="secondary" onClick={() => { stopViewAsClient(); navigate({ to: "/clientes" as never }); }}>Sair da visão do cliente</Button>
    </div>
  );
}

export function EchoLayout({
  env,
  eyebrow,
  title,
  titleAside,
  nav,
  children,
  wide,
  demoData,
  demoPersistent,
  client,
}: {
  env?: EnvDef["id"];
  eyebrow?: ReactNode;
  title?: ReactNode;
  titleAside?: ReactNode;
  nav?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** Esta área tem dados de exemplo no modo demonstração. */
  demoData?: boolean;
  demoPersistent?: boolean;
  /** Página de um cliente: mostra o cabeçalho único (capa, logo, ambientes do cliente). */
  client?: string;
}) {
  return (
    <div className="echo-app">
      <EchoTopbar activeEnv={env} />
      <div className={`echo-frame${wide ? " wide" : ""}`}>
        <ViewAsBanner />
        <DemoNotice withData={demoData} persistent={demoPersistent} />
        {(title || eyebrow) && (
          <div className="echo-envhead">
            <div style={{ minWidth: 0 }}>
              {eyebrow && <span className="e-label">{eyebrow}</span>}
              {title && <h1 className="e-h2">{title}</h1>}
            </div>
            {titleAside}
          </div>
        )}
        <div className={nav ? "echo-workarea has-context-nav" : "echo-workarea"}>
          {nav}
          <main className="echo-main">{client && <ClientHeader slug={client} />}{children}</main>
        </div>
      </div>
    </div>
  );
}

export function EchoLoading({ label }: { label: string }) {
  return (
    <div className="echo-app">
      <div className="echo-center">
        <OrbitLoader size={96} label={label} />
        <p className="e-small">{label}</p>
      </div>
    </div>
  );
}

export function EchoBlocked({ title, text, onRetry, homeLabel = "Voltar ao Echo" }: { title: string; text: string; onRetry?: () => void; homeLabel?: string }) {
  const [demo, setDemo] = useState(false);
  useEffect(() => setDemo(isDemoMode()), []);
  if (demo) {
    title = "Banco não conectado";
    text = "Este ambiente depende do Supabase, que não está configurado neste computador. A Home mostra o modo demonstração com dados de exemplo.";
    onRetry = undefined;
  }
  return (
    <div className="echo-app">
      <EchoTopbar />
      <div className="echo-center">
        <div className="e-glass" style={{ borderRadius: "var(--r-2xl)", maxWidth: 520, width: "100%" }}>
          <EmptyState
            kind={demo ? "empty" : onRetry ? "error" : "lock"}
            title={title}
            text={text}
            actions={
              <>
                {onRetry && <Button variant="secondary" icon="refresh" onClick={onRetry}>Tentar novamente</Button>}
                <Link to="/" className="e-btn ghost">{homeLabel}</Link>
              </>
            }
          />
        </div>
      </div>
    </div>
  );
}
