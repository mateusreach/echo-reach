import { createFileRoute, Link } from "@tanstack/react-router";
import { ClientCard } from "@/components/echo/client-card";
import { Icon } from "@/components/echo/icon";
import { MyPanel } from "@/components/echo/my-panel";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { EchoLayout } from "@/components/echo/layout";
import { Badge, Button, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Field } from "@/components/echo/controls";
import { useAccess } from "@/components/echo/session";
import { listBrandGallery } from "@/lib/brand-gallery-data";
import { setClientContext } from "@/lib/ecosystem";

export const Route = createFileRoute("/brand")({
  head: () => ({ meta: [{ title: "Brand · Echo" }, { name: "description", content: "Estratégia e criação de cada marca." }] }),
  component: BrandGallery,
});

/** Galeria do Brand: escolher a marca e entrar direto no ambiente dela. */
function BrandGallery() {
  const { isTeam } = useAccess();
  const [ready, setReady] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => setReady(true), []);
  const list = useQuery({ queryKey: ["brand-gallery"], queryFn: listBrandGallery, enabled: ready });
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const shown = useMemo(() => (list.data ?? []).filter((b) => !q || norm(`${b.name} ${b.summary ?? ""}`).includes(norm(q))), [list.data, q]);
  return (
    <EchoLayout env="brand" eyebrow="Brand" title="Marcas" wide
      titleAside={ready && isTeam ? <Link to="/agencia/configuracoes" search={{ secao: "clientes" } as never} className="e-btn ghost sm">Gerenciar clientes</Link> : undefined}>
      <div className="stack-lg">
        <MyPanel page="brand" />
        {ready && (list.data?.length ?? 0) > 6 && <Field icon="search" placeholder="Buscar marca" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar marca" />}
        {!ready || list.isLoading ? (
          <div className="client-grid">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={220} r={24} />)}</div>
        ) : list.isError ? (
          <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as marcas" actions={<Button variant="secondary" icon="refresh" onClick={() => list.refetch()}>Tentar novamente</Button>} /></div>
        ) : shown.length === 0 ? (
          <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="search" title={q ? "Nenhuma marca com esse nome" : "Nenhuma marca com Brand ainda"} text={q ? "Confira a grafia ou limpe a busca." : isTeam ? "Cadastre um cliente em Configurações → Clientes e marcas." : "Fale com a Reach para liberar o Brand da sua marca."} /></div>
        ) : (
          <div className="client-grid">
            {shown.map((b) => (
              <ClientCard key={b.id} slug={b.slug} fallback={{ id: b.id, name: b.name, logoUrl: b.logoUrl, coverUrl: b.coverUrl }} to={`/b/${b.slug}`}
                badge={b.onboarding ? <Badge tone="glass">Começando</Badge> : undefined}>
                {b.summary && <p className="e-small e-clamp2" style={{ margin: 0 }}>{b.summary}</p>}
                <Link to="/b/$brandSlug" params={{ brandSlug: b.slug }} className="e-link" onClick={() => setClientContext(b.slug)}>Abrir Brand <Icon name="arrowRight" size="sm" /></Link>
              </ClientCard>
            ))}
          </div>
        )}
      </div>
    </EchoLayout>
  );
}
