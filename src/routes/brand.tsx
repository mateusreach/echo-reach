import { createFileRoute, Link } from "@tanstack/react-router";
import { FramedImage } from "@/components/reach/framed-image";
import { MyPanel } from "@/components/echo/my-panel";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { EchoLayout } from "@/components/echo/layout";
import { Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Field } from "@/components/echo/controls";
import { useAccess } from "@/components/echo/session";
import { listBrandGallery } from "@/lib/brand-gallery-data";
import { clientGradient } from "@/lib/clients-data";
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
          <div className="brand-gallery">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={220} r={24} />)}</div>
        ) : list.isError ? (
          <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as marcas" actions={<Button variant="secondary" icon="refresh" onClick={() => list.refetch()}>Tentar novamente</Button>} /></div>
        ) : shown.length === 0 ? (
          <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="search" title={q ? "Nenhuma marca com esse nome" : "Nenhuma marca com Brand ainda"} text={q ? "Confira a grafia ou limpe a busca." : isTeam ? "Cadastre um cliente em Configurações → Clientes e marcas." : "Fale com a Reach para liberar o Brand da sua marca."} /></div>
        ) : (
          <div className="brand-gallery">
            {shown.map((b) => (
              <Link key={b.id} to="/b/$brandSlug" params={{ brandSlug: b.slug }} className="brand-tile e-glass" onClick={() => setClientContext(b.slug)}>
                {b.coverUrl
                  ? <FramedImage src={b.coverUrl} shape="rect" className="brand-tile-cover" />
                  : <span className="brand-tile-cover" style={{ background: clientGradient({ name: b.name, primary: null, accent: null } as never) }} aria-hidden="true" />}
                <span className="brand-tile-body">
                  <ClientLogo name={b.name} logoUrl={b.logoUrl} size="lg" />
                  <span className="e-grow" style={{ minWidth: 0 }}>
                    <b className="brand-tile-name">{b.name}</b>
                    {b.summary && <span className="brand-tile-sum">{b.summary}</span>}
                  </span>
                  {b.onboarding && <Badge tone="glass">Começando</Badge>}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </EchoLayout>
  );
}
