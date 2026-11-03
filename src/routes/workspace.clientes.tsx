import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Badge, Button, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Field } from "@/components/echo/controls";
import { Icon } from "@/components/echo/icon";
import { ClientCard } from "@/components/echo/client-card";
import { listPortfolio } from "@/lib/clients-data";
import { listDeliverables, type Deliverable } from "@/lib/leadership-data";
import { RISK_LABELS, type RiskLevel } from "@/lib/workspace-data";

/**
 * Clientes do Workspace: a mesma identidade de todos os ambientes (capa, logo, nome),
 * com o que importa para a execução — cobertura das frentes, tarefas abertas e atrasos.
 * O cadastro continua um só (Clientes); aqui é a porta de entrada da operação.
 */
export const Route = createFileRoute("/workspace/clientes")({
  head: () => ({ meta: [{ title: "Clientes · Workspace · Echo" }] }),
  component: WorkspaceClients,
});

const RISK_TONE: Record<RiskLevel, "late" | "adjust" | "review" | "done"> = { red: "late", orange: "adjust", yellow: "review", green: "done" };
const ORDER: Record<RiskLevel, number> = { red: 0, orange: 1, yellow: 2, green: 3 };
const br = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—");

function WorkspaceClients() {
  const [ready, setReady] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => setReady(true), []);
  const data = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: ready });
  // Entregas combinadas para o mês (marcadas pela liderança): o que falta e o que já foi entregue.
  const month = `${new Date().toLocaleDateString("en-CA").slice(0, 7)}-01`;
  const monthly = useQuery({ queryKey: ["deliverables", month], queryFn: () => listDeliverables(month), enabled: ready, retry: 0 });
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const list = useMemo(() => (data.data ?? [])
    .filter((c) => c.modules.workspace && c.status !== "arquivado" && (!q || norm(`${c.name} ${c.segment ?? ""}`).includes(norm(q))))
    .map((c) => ({ c, worst: c.fronts.reduce<RiskLevel | null>((w, f) => (w === null || ORDER[f.level] < ORDER[w] ? f.level : w), null) }))
    .sort((a, b) => (a.worst ? ORDER[a.worst] : 9) - (b.worst ? ORDER[b.worst] : 9) || b.c.lateTasks - a.c.lateTasks || a.c.name.localeCompare(b.c.name, "pt-BR")), [data.data, q]);

  if (!ready || data.isLoading) return <div className="client-grid">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} h={240} r={24} />)}</div>;
  if (data.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar os clientes" actions={<Button variant="secondary" icon="refresh" onClick={() => data.refetch()}>Tentar novamente</Button>} /></div>;

  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 12 }}>
        <div><h1 className="e-h2" style={{ margin: 0 }}>Clientes</h1><p className="e-caption" style={{ margin: "4px 0 0" }}>Ordenados pelo que precisa de atenção primeiro. Entre no cliente para ver entregas, tarefas e responsáveis.</p></div>
        <Link to="/clientes" className="e-btn ghost sm"><Icon name="briefcase" size="sm" /> Cadastro de clientes</Link>
      </div>
      {(data.data?.length ?? 0) > 6 && <Field icon="search" placeholder="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />}
      {list.length === 0
        ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="search" title={q ? "Nenhum cliente com esse nome" : "Nenhum cliente com Workspace"} text={q ? "Confira a grafia ou limpe a busca." : "Ligue o Workspace no cadastro do cliente."} /></div>
        : <div className="client-grid">
          {list.map(({ c, worst }) => (
            <ClientCard key={c.id} slug={c.slug} fallback={{ id: c.id, name: c.name, segment: c.segment, logoUrl: c.logoUrl, coverUrl: c.coverUrl ?? null, primary: c.primary, accent: c.accent }} to={`/workspace/cliente/${c.slug}`}
              badge={worst ? <Badge tone={RISK_TONE[worst]} dot>{RISK_LABELS[worst]}</Badge> : undefined}>
              {c.fronts.length > 0 && <div className="client-fronts">{c.fronts.slice(0, 3).map((f) => <div key={f.id} className="front-line"><b>{f.name}</b><span className="e-caption tnum">aprovado até {br(f.approvedUntil)}</span></div>)}</div>}
              <MonthStrip items={(monthly.data ?? []).filter((d) => d.brandId === c.id)} />
              <div className="client-stats">
                <span><b className="tnum">{c.openTasks}</b> tarefas abertas</span>
                {c.lateTasks > 0 && <span className="tone-late"><b className="tnum">{c.lateTasks}</b> atrasada{c.lateTasks > 1 ? "s" : ""}</span>}
                {c.nextDue && <span>próximo prazo <b className="tnum">{br(c.nextDue)}</b></span>}
              </div>
            </ClientCard>
          ))}
        </div>}
    </div>
  );
}

/** Entregas do mês do cliente: "2 de 5 entregues" e as próximas pendentes. */
function MonthStrip({ items }: { items: Deliverable[] }) {
  if (!items.length) return <span className="e-caption">Entregas do mês ainda não definidas pela liderança.</span>;
  const done = items.filter((d) => d.doneAt).length;
  const today = new Date().toLocaleDateString("en-CA");
  const pending = items.filter((d) => !d.doneAt).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  return (
    <div className="ms-strip">
      <div className="e-row between" style={{ gap: 8 }}><span className="e-small"><b className="tnum">{done}</b> de <b className="tnum">{items.length}</b> entregues no mês</span>{done === items.length && <Badge tone="done" icon="check">Mês entregue</Badge>}</div>
      <span className="ld-progress" aria-hidden="true"><i style={{ width: `${(done / items.length) * 100}%` }} /></span>
      {pending.length > 0 && <ul className="ms-pending">{pending.slice(0, 3).map((d) => <li key={d.id} className={d.due && d.due < today ? "late" : ""}>{d.title}{d.due ? ` · até ${d.due.slice(8, 10)}/${d.due.slice(5, 7)}` : ""}</li>)}{pending.length > 3 && <li className="more">+{pending.length - 3} pendentes</li>}</ul>}
    </div>
  );
}
