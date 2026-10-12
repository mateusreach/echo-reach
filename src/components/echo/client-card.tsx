// ---------------------------------------------------------------------------
// Echo · Cartão do cliente e navegação entre ambientes
// O mesmo cartão (capa, logo, nome, segmento) em todas as listas de clientes;
// cada ambiente só acrescenta as próprias informações e ações embaixo.
// ---------------------------------------------------------------------------
import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { FramedImage } from "../reach/framed-image";
import { ClientLogo } from "./primitives";
import { Icon, type IconName } from "./icon";
import { clientGradient } from "@/lib/clients-data";
import { setClientContext } from "@/lib/ecosystem";
import { useClientIdentity, type ClientIdentity } from "@/lib/client-identity";
import { useAccess } from "./session";
import { useLikeSuspended } from "@/lib/modules";

export function ClientCover({ c, className = "ccard-cover" }: { c: ClientIdentity; className?: string }) {
  return c.coverUrl
    ? <FramedImage src={c.coverUrl} frame={c.coverFrame} shape="rect" className={className} />
    : <span className={className} style={{ background: clientGradient({ name: c.name, primary: c.primary, accent: c.accent }) }} aria-hidden="true" />;
}

/** Cartão padrão do cliente. `to` leva para a página do cliente no ambiente atual. */
export function ClientCard({ slug, fallback, to, badge, subtitle, children }: {
  slug: string; fallback?: Partial<ClientIdentity>; to: string; badge?: ReactNode; subtitle?: ReactNode; children?: ReactNode;
}) {
  const c = useClientIdentity(slug, fallback);
  return (
    <article className="ccard e-glass">
      <Link to={to as never} className="ccard-link" onClick={() => setClientContext(slug)}>
        <ClientCover c={c} />
        <span className="ccard-id">
          <ClientLogo name={c.name} logoUrl={c.logoUrl} size="lg" />
          <span className="e-grow" style={{ minWidth: 0 }}>
            <b className="ccard-name">{c.name}</b>
            <span className="ccard-sub">{subtitle ?? c.segment ?? "Sem segmento"}</span>
          </span>
          {badge}
        </span>
      </Link>
      {children && <div className="ccard-foot">{children}</div>}
    </article>
  );
}

type Env = "cliente" | "brand" | "workspace" | "like" | "e360";
const ENVS: { id: Env; label: string; icon: IconName; color: string; href: (s: string, likeOff: boolean) => string; match: RegExp }[] = [
  { id: "cliente", label: "Cliente", icon: "user", color: "var(--e-accent)", href: (s) => `/clientes/${s}`, match: /^\/clientes\// },
  { id: "brand", label: "Brand", icon: "layers", color: "var(--env-brand)", href: (s) => `/b/${s}`, match: /^\/b\// },
  { id: "workspace", label: "Workspace", icon: "grid", color: "var(--env-workspace)", href: (s) => `/workspace/cliente/${s}`, match: /^\/workspace\/cliente\// },
  { id: "like", label: "Like", icon: "heart", color: "var(--env-like)", href: (s, off) => off ? `/like/${s}/calendario` : `/like/${s}`, match: /^\/like\// },
  { id: "e360", label: "Espaço 360", icon: "target", color: "var(--env-360)", href: (s) => `/e360/${s}`, match: /^\/e360\// },
];

/** Dentro de um cliente: os outros ambientes do MESMO cliente a um clique. */
export function ClientEnvNav({ slug }: { slug: string }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { session, isTeam } = useAccess();
  const likeOff = useLikeSuspended();
  // O cliente só vê os ambientes liberados para ele; a equipe vê todos.
  const avail = session?.envs as Record<string, { available?: boolean }> | undefined;
  const envs = ENVS.filter((e) => isTeam ? true : e.id !== "cliente" && !!avail?.[e.id]?.available);
  return (
    <nav className="client-env-nav" aria-label="Ambientes deste cliente">
      {envs.map((e) => {
        const on = e.match.test(path);
        return <Link key={e.id} to={e.href(slug, likeOff) as never} className={`client-env${on ? " on" : ""}`} aria-current={on ? "page" : undefined} style={{ ["--c" as string]: e.color }} onClick={() => setClientContext(slug)}>
          <Icon name={e.icon} size="sm" />{e.label}
        </Link>;
      })}
    </nav>
  );
}
