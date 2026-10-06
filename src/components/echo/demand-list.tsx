import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { listPortfolio } from "@/lib/clients-data";
import { loadClientOps } from "@/lib/client-ops-data";
import { isDemoMode } from "@/lib/home-data";
import { listWorkOrders, externalStatus, workOrderProgress, workOrderKindLabel } from "@/lib/work-orders";
import { DONE, listOpsTasks } from "@/lib/ops-data";
import { Badge, Button, ClientLogo, EmptyState, Skeleton } from "./primitives";
import { Chip, Field, Select } from "./controls";
import { Icon } from "./icon";
import { DeliveryEditorLoader } from "./delivery-editor";

type Demand = { id: string; title: string; brand: { id: string; name: string; slug: string }; due: string | null; kind: string; status: string; total: number; done: number };
async function loadDemands(): Promise<Demand[]> {
  if (isDemoMode()) {
    const clients = await listPortfolio();
    const data = await Promise.all(clients.map((c) => loadClientOps(c.slug)));
    return data.flatMap((d) => d ? d.orders.map((o) => ({ id: o.id, title: o.title, brand: d.brand, due: o.due, kind: o.kindLabel, status: o.external, total: o.progress.total, done: o.progress.done })) : []);
  }
  const [orders, tasks, brands] = await Promise.all([listWorkOrders(), listOpsTasks(), supabase.from("brands").select("id,name,slug").or("status.is.null,status.neq.arquivado")]);
  if (brands.error) throw brands.error;
  const byBrand = new Map(brands.data.map((b) => [b.id, b]));
  const byOrder = new Map<string, typeof tasks>();
  for (const t of tasks) if (t.workOrderId) { const bucket = byOrder.get(t.workOrderId) ?? []; bucket.push(t); byOrder.set(t.workOrderId, bucket); }
  return orders.flatMap((o) => {
    const brand = byBrand.get(o.brand_id);
    if (!brand) return [];
    const stages = byOrder.get(o.id) ?? [];
    const progress = workOrderProgress(stages);
    return [{ id: o.id, title: o.title, brand, due: o.internal_due_date ?? o.requested_due_date, kind: workOrderKindLabel(o.kind), status: externalStatus(stages), total: progress.total, done: progress.done }];
  });
}
export function DemandList() {
  const q = useQuery({ queryKey: ["work-orders"], queryFn: loadDemands });
  const [search, setSearch] = useState("");
  const [brand, setBrand] = useState("");
  const [completed, setCompleted] = useState(false);
  const [editing, setEditing] = useState<{ slug: string; id: string } | null>(null);
  const all = q.data ?? [];
  const brands = [...new Map(all.map((o) => [o.brand.id, o.brand])).values()];
  const shown = all.filter((o) => (completed || o.status !== DONE) && (!brand || o.brand.id === brand) && `${o.title} ${o.brand.name}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  if (q.isPending) return <Skeleton h={240} r={22} />;
  if (q.isError) return <EmptyState kind="error" title="Não foi possível carregar as demandas" actions={<Button onClick={() => q.refetch()}>Tentar novamente</Button>} />;
  return <div className="stack-lg">
    <p className="e-small">Demandas são entregas. Clique em uma para ajustar as etapas: nome, responsável, prazo, ordem, acrescentar ou apagar.</p>
    <div className="filter-bar e-glass"><Field label="Buscar demanda" icon="search" value={search} onChange={(e) => setSearch(e.target.value)} /><Select label="Cliente" value={brand} onChange={setBrand} options={[{ value: "", label: "Todos os clientes" }, ...brands.map((b) => ({ value: b.id, label: b.name }))]} /><Chip pressed={completed} onClick={() => setCompleted(!completed)}>Mostrar concluídas</Chip><span className="e-caption">{shown.length} demandas</span></div>
    <div className="e-glass" style={{ borderRadius: "var(--r-2xl)", overflow: "hidden" }}>
      {shown.length ? shown.map((o) => <div key={o.id} className="now-row demand-row">
        <button type="button" className="demand-open" onClick={() => setEditing({ slug: o.brand.slug, id: o.id })} aria-label={`Editar a entrega ${o.title}`}>
          <ClientLogo name={o.brand.name} size="sm" /><span className="now-main"><b>{o.title}</b><span>{o.brand.name} · {o.kind} · {o.total ? `${o.done}/${o.total} etapas concluídas` : "Aguardando definição de etapas"}</span></span><span className="e-caption">{o.due ? o.due.split("-").reverse().join("/") : "Sem prazo"}</span><Badge tone={o.status === DONE ? "done" : "todo"}>{o.status}</Badge><Icon name="edit" size="sm" />
        </button>
        <Link to={`/workspace/cliente/${o.brand.slug}` as never} className="e-btn ghost sm icon" aria-label={`Abrir a operação de ${o.brand.name}`} title="Abrir a operação do cliente"><Icon name="arrowUpRight" size="sm" /></Link>
      </div>) : <EmptyState title="Nenhuma demanda encontrada" text="Crie uma entrega pelo botão acima ou ajuste os filtros." />}
    </div>
    <DeliveryEditorLoader brandSlug={editing?.slug ?? null} orderId={editing?.id ?? null} onClose={() => setEditing(null)} />
  </div>;
}
