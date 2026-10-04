import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { loadClientHub, clientGradient } from "@/lib/clients-data";
import { Badge, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { LoadFailed } from "@/components/echo/blocks";

export const Route = createFileRoute("/clientes/$brandSlug")({ component: ClientHub });

function ClientHub() {
  const { brandSlug } = Route.useParams();
  const hub = useQuery({ queryKey: ["client-hub", brandSlug], queryFn: () => loadClientHub(brandSlug) });
  if (hub.isLoading) return <div className="stack-lg"><Skeleton h={180} r={28} /><Skeleton h={280} r={24} /></div>;
  if (hub.isError) return <LoadFailed what="o cliente" onRetry={() => hub.refetch()} />;
  if (!hub.data) return <EmptyState kind="search" title="Cliente não encontrado" actions={<Link to="/clientes" className="e-btn secondary">Ver clientes</Link>} />;
  const c = hub.data.client;
  const places = [
    { name: "Brand", icon: "layers", color: "var(--env-brand)", href: `/b/${c.slug}/plano`, action: "Abrir plano", text: "Planejar a marca e organizar referências." },
    { name: "Workspace", icon: "grid", color: "var(--env-workspace)", href: `/workspace/cliente/${c.slug}`, action: "Gerenciar demandas", text: `${c.openTasks} tarefas em aberto · ${c.lateTasks} atrasadas` },
    { name: "Like", icon: "heart", color: "var(--env-like)", href: `/like/${c.slug}`, action: "Ver aprovações", text: "Materiais, decisões e calendário editorial." },
    { name: "Espaço 360", icon: "orbit", color: "var(--env-360)", href: `/e360/${c.slug}`, action: "Abrir espaço", text: "Solicitações e visão compartilhada do cliente." },
  ] as const;
  return <div className="stack-lg">
    <Link to="/clientes" className="e-link"><Icon name="chevLeft" size="sm" /> Todos os clientes</Link>
    <header className="client-hub-head e-glass" style={{ ["--client-gradient" as string]: clientGradient(c) }}>
      <ClientLogo name={c.name} logoUrl={c.logoUrl} size="lg" />
      <div className="e-grow"><span className="e-label">Cliente · {c.segment ?? "Marca"}</span><h1 className="e-h2" style={{ margin: "4px 0" }}>{c.name}</h1><span className="e-caption">Brand → Workspace → Like → Espaço 360</span></div>
      <Badge tone="glass">{c.status}</Badge>
    </header>
    <div className="client-hub-grid">{places.map((p) => <Link to={p.href as never} key={p.name} className="client-hub-place e-glass" style={{ ["--place-color" as string]: p.color }}><span className="client-hub-icon"><Icon name={p.icon} /></span><b>{p.name}</b><span className="e-caption">{p.text}</span><span className="e-link">{p.action} <Icon name="arrowRight" size="sm" /></span></Link>)}</div>
    <div className="e-row wrap" style={{ gap: 8 }}><Link to={`/like/${c.slug}/calendario` as never} className="e-btn secondary"><Icon name="calendar" size="sm" /> Calendário de aprovações</Link><Link to={`/like/${c.slug}/enviar` as never} className="e-btn primary"><Icon name="send" size="sm" /> Enviar para aprovação</Link><Link to="/agencia/configuracoes" search={{ secao: "clientes", cliente: c.slug } as never} className="e-btn ghost"><Icon name="sliders" size="sm" /> Configurar cliente</Link></div>
  </div>;
}
