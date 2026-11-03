import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Field, LineTabs, Segmented, Select } from "@/components/echo/controls";
import { Icon } from "@/components/echo/icon";
import { StatusMenu, TaskDrawer } from "@/components/echo/task-drawer";
import { Drawer } from "@/components/echo/overlays";
import { listPickable } from "@/lib/team-data";
import { WORK_STATUSES } from "@/lib/workspace-data";
import { useAccess } from "@/components/echo/session";
import { listPortfolio } from "@/lib/clients-data";
import { DONE, taskContext, type OpsTask } from "@/lib/ops-data";
import { addDeliverable, applyAgreements, copyPreviousMonth, deleteDeliverable, importWorkOrders, isLeader, listDeliverables, listDeliverablesForRange, listOffDays, updateDeliverable, listOpsTasks, setDayOff, setDeliverableDone, type Deliverable } from "@/lib/leadership-data";
import { isoOf, mondayOf, periodEndOf, planWeek, suggestDeliveryDay, weekDays, type Placement } from "@/lib/leadership-plan";

export const Route = createFileRoute("/workspace/lideranca")({
  head: () => ({ meta: [{ title: "Liderança · Workspace · Echo" }, { name: "description", content: "Entregas do mês por cliente e acordos de entrega da semana." }] }),
  validateSearch: (s: Record<string, unknown>): { aba?: "mes" | "semana" | "equipe" } => ({ aba: s.aba === "semana" || s.aba === "equipe" ? s.aba : undefined }),
  component: Leadership,
});

const todayISO = () => isoOf(new Date());
const monthLabel = (m: string) => { const s = new Date(`${m}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); };
const shiftMonth = (m: string, n: number) => { const d = new Date(`${m}T12:00:00`); d.setMonth(d.getMonth() + n); return `${isoOf(d).slice(0, 7)}-01`; };
const shiftDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };
const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

function Leadership() {
  const { session } = useAccess();
  const leader = isLeader(session);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = search.aba ?? "mes";
  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 12 }}>
        <div><h1 className="e-h2" style={{ margin: 0 }}>Liderança</h1><p className="e-caption" style={{ margin: "4px 0 0" }}>O que cada cliente recebe no mês, em que dia cada entrega foi acordada com a liderança e como estão as demandas de quem executa.</p></div>
        {!leader && <Badge tone="glass" icon="eye">Somente leitura · quem gere é a liderança</Badge>}
      </div>
      <LineTabs<"mes" | "semana" | "equipe"> value={tab} onChange={(t) => navigate({ search: { aba: t === "mes" ? undefined : t }, replace: true })}
        items={[{ value: "mes", label: "Entregas do mês", icon: "checks" }, { value: "semana", label: "Cronograma da semana", icon: "calendar" }, { value: "equipe", label: "Demandas da equipe", icon: "users" }]} />
      {tab === "mes" ? <MonthDeliveries leader={leader} /> : tab === "semana" ? <DeliverySchedule leader={leader} /> : <WeekAgreements leader={leader} />}
    </div>
  );
}

// ----- Entregas do mês ---------------------------------------------------------------------------

function MonthDeliveries({ leader }: { leader: boolean }) {
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => `${todayISO().slice(0, 7)}-01`);
  const [filter, setFilter] = useState<"todos" | "pendentes" | "concluidos">("pendentes");
  const [busy, setBusy] = useState<string | null>(null);
  const rows = useQuery({ queryKey: ["deliverables", month], queryFn: () => listDeliverables(month) });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const refresh = () => qc.invalidateQueries({ queryKey: ["deliverables", month] });
  if (rows.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Entregas do mês indisponíveis" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => rows.refetch()}>Tentar novamente</Button>} /></div>;
  if (rows.isLoading || clients.isLoading) return <Skeleton h={320} r={22} />;
  const list = rows.data ?? [];
  const today = todayISO();
  const late = (d: Deliverable) => !d.doneAt && !!d.due && d.due < today;
  // Pronta para marcar: todas as tarefas do card do Workspace já estão concluídas.
  const ready = (d: Deliverable) => { if (d.doneAt || !d.workOrderId) return false; const ts = (tasks.data ?? []).filter((t) => t.workOrderId === d.workOrderId); return ts.length > 0 && ts.every((t) => t.status === DONE); };
  const brands = (clients.data ?? []).filter((c) => c.modules.workspace && c.status !== "arquivado");
  const groups = brands.map((c) => ({ c, items: list.filter((d) => d.brandId === c.id) }))
    .filter((g) => filter === "todos" || (filter === "pendentes" ? g.items.some((d) => !d.doneAt) || g.items.length === 0 : g.items.length > 0 && g.items.every((d) => d.doneAt)))
    .sort((a, b) => b.items.filter(late).length - a.items.filter(late).length || b.items.filter((d) => !d.doneAt).length - a.items.filter((d) => !d.doneAt).length || a.c.name.localeCompare(b.c.name, "pt-BR"));
  const done = list.filter((d) => d.doneAt).length;
  const run = async (key: string, fn: () => Promise<unknown>, ok?: (r: unknown) => string) => { setBusy(key); try { const r = await fn(); if (ok) toast.success(ok(r)); await refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(null); } };

  return (
    <div className="stack-lg">
      <div className="ld-bar">
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))} />
          <b className="ld-month">{monthLabel(month)}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))} />
        </div>
        <div className="ld-summary" aria-label="Resumo do mês">
          <span><b className="tnum">{done}</b> de <b className="tnum">{list.length}</b> entregues</span>
          <span className="ld-progress" aria-hidden="true"><i style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} /></span>
          {list.filter(late).length > 0 && <Badge tone="late" dot>{list.filter(late).length} atrasadas</Badge>}
          {list.filter(ready).length > 0 && <Badge tone="done" dot>{list.filter(ready).length} prontas para marcar</Badge>}
        </div>
        <Segmented<"todos" | "pendentes" | "concluidos"> label="Mostrar" value={filter} onChange={setFilter} items={[{ value: "pendentes", label: "Com pendência" }, { value: "concluidos", label: "Concluídos" }, { value: "todos", label: "Todos" }]} />
      </div>
      {leader && <div className="e-row wrap" style={{ gap: 8 }}>
        <Button size="sm" variant="secondary" icon="download" loading={busy === "import"} onClick={() => run("import", () => importWorkOrders(month, list), (n) => (n ? `${n} entregas trazidas do Workspace` : "Tudo do Workspace já está na lista"))}>Trazer entregas do Workspace</Button>
        <Button size="sm" variant="ghost" icon="refresh" loading={busy === "copy"} onClick={() => run("copy", () => copyPreviousMonth(month, list), (n) => (n ? `${n} entregas fixas repetidas do mês anterior` : "Nada novo para repetir"))}>Repetir entregas fixas do mês anterior</Button>
      </div>}
      {groups.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="checkCircle" title={filter === "pendentes" ? "Nada pendente neste mês" : "Nada para mostrar"} text={leader && !list.length ? "Use “Trazer entregas do Workspace” para montar o mês." : undefined} /></div> : (
        <div className="ld-grid">
          {groups.map(({ c, items }) => {
            const ok = items.filter((d) => d.doneAt).length;
            return (
              <section key={c.id} className="ld-client e-glass">
                <header>
                  <ClientLogo name={c.name} logoUrl={c.logoUrl} size="sm" />
                  <Link to={`/workspace/cliente/${c.slug}` as never} className="ld-client-name">{c.name}</Link>
                  <span className={`ld-count${items.length && ok === items.length ? " all" : ""}`}><b className="tnum">{ok}</b>/<span className="tnum">{items.length}</span></span>
                </header>
                <span className="ld-progress" aria-hidden="true"><i style={{ width: `${items.length ? (ok / items.length) * 100 : 0}%` }} /></span>
                {items.length === 0 && <span className="e-caption">Nenhuma entrega definida para o mês.</span>}
                <ul className="ld-items">
                  {[...items].sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || (a.due ?? "9").localeCompare(b.due ?? "9") || a.position - b.position).map((d) => (
                    <li key={d.id} className={d.doneAt ? "done" : late(d) ? "late" : ""}>
                      <Checkbox checked={!!d.doneAt} disabled={!leader || busy === d.id} onChange={(v) => run(d.id, () => setDeliverableDone(d.id, v))} label={<span className="ld-item"><span>{d.title}</span><small>{d.doneAt ? `entregue ${ddmm(d.doneAt.slice(0, 10))}` : late(d) ? `atrasada · era ${ddmm(d.due)}` : d.due ? `até ${ddmm(d.due)}` : ready(d) ? "tarefas concluídas · pronta para marcar" : "pendente"}</small></span>} />
                      {leader && <button type="button" className="ld-x" aria-label={`Remover ${d.title}`} onClick={() => run(`x${d.id}`, () => deleteDeliverable(d.id))}><Icon name="x" size="sm" /></button>}
                    </li>
                  ))}
                </ul>
                {leader && <AddDeliverable onAdd={(title, due) => run(`add${c.id}`, () => addDeliverable({ brandId: c.id, month, title, due }))} />}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AddDeliverable({ onAdd }: { onAdd: (title: string, due: string | null) => void }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const submit = () => { if (!title.trim()) return; onAdd(title.trim(), due || null); setTitle(""); setDue(""); };
  return (
    <div className="ld-add">
      <div className="e-input"><Icon name="plus" size="sm" /><input placeholder="Nova entrega (ex.: Relatório mensal)" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} aria-label="Nova entrega" /></div>
      <div className="e-input ld-date"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Prazo da entrega" /></div>
      <Button size="sm" variant="secondary" disabled={!title.trim()} onClick={submit}>Adicionar</Button>
    </div>
  );
}

// ----- Cronograma da semana: entregas acordadas com a liderança ----------------------------------

type Row = { d: Deliverable; client: { id: string; name: string; slug: string; logoUrl: string | null } | undefined; tasks: OpsTask[]; done: number; late: number; target: string | null };

function DeliverySchedule({ leader }: { leader: boolean }) {
  const qc = useQueryClient();
  const [week, setWeek] = useState(() => mondayOf(todayISO()));
  const [draft, setDraft] = useState<Map<string, string>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const weekEnd = shiftDays(week, 4);
  const rows = useQuery({ queryKey: ["deliverables-range", week], queryFn: () => listDeliverablesForRange(week, weekEnd) });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const off = useQuery({ queryKey: ["off-days", week], queryFn: () => listOffDays(week, weekEnd) });
  useEffect(() => setDraft(new Map()), [week]);
  const days = useMemo(() => weekDays(week, off.data?.days ?? new Map()), [week, off.data]);
  const refresh = () => { for (const k of ["deliverables-range", "deliverables", "ops-tasks"]) void qc.invalidateQueries({ queryKey: [k] }); };
  if (rows.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Cronograma indisponível" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => rows.refetch()}>Tentar novamente</Button>} /></div>;
  if (rows.isLoading || clients.isLoading || tasks.isLoading || off.isLoading) return <Skeleton h={360} r={22} />;

  const today = todayISO();
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const nameOf = (id: string | null) => team.find((p) => p.id === id)?.name ?? null;
  const year = Number(week.slice(0, 4));
  const all: Row[] = (rows.data ?? []).map((d) => {
    const ts = d.workOrderId ? (tasks.data ?? []).filter((t) => t.workOrderId === d.workOrderId) : [];
    const lastDue = ts.map((t) => t.due).filter(Boolean).sort().pop() ?? null;
    return { d, client: (clients.data ?? []).find((c) => c.id === d.brandId), tasks: ts, done: ts.filter((t) => t.status === DONE).length, late: ts.filter((t) => t.status !== DONE && !!t.due && t.due < today).length, target: periodEndOf(d.title, year) ?? lastDue };
  });
  const dayOf = (r: Row) => draft.get(r.d.id) ?? r.d.due;
  const inWeek = (iso: string | null) => !!iso && iso >= week && iso <= weekEnd;
  // Da semana: com dia nela; ou pendentes sem dia acordado cujo alvo cai até o fim desta semana; ou atrasadas.
  const relevant = all.filter((r) => draft.has(r.d.id) || inWeek(dayOf(r)) || (!r.d.doneAt && (!dayOf(r) ? !!r.target && r.target <= shiftDays(week, 6) : dayOf(r)! < week)));
  const unscheduled = relevant.filter((r) => !inWeek(dayOf(r)) || days.find((x) => x.date === dayOf(r))?.off);
  const pendingAgreement = relevant.filter((r) => draft.has(r.d.id));
  const status = (r: Row) => r.d.doneAt ? { label: "Entregue", tone: "done" as const } : dayOf(r) && dayOf(r)! < today ? { label: "Atrasada", tone: "late" as const } : r.late > 0 ? { label: `${r.late} demanda${r.late > 1 ? "s" : ""} atrasada${r.late > 1 ? "s" : ""}`, tone: "late" as const } : draft.has(r.d.id) ? { label: "Sugerida", tone: "review" as const } : r.d.agreedAt ? { label: "Acordada", tone: "glass" as const } : { label: "A acordar", tone: "glass" as const };

  const suggest = () => {
    const next = new Map(draft);
    let n = 0;
    for (const r of relevant) {
      if (r.d.doneAt || (r.d.agreedAt && inWeek(r.d.due))) continue;
      const day = suggestDeliveryDay(r.target ?? r.d.due, days);
      if (day && day !== r.d.due) { next.set(r.d.id, day); n++; }
    }
    setDraft(next);
    toast[n ? "success" : "message"](n ? `${n} entregas com dia sugerido` : "Nada novo para sugerir", { description: n ? "Pelo fim do período de cada entrega e pelos prazos das demandas. Revise e confirme." : undefined });
  };
  const confirm = async () => {
    setSaving(true);
    try { for (const [id, due] of draft) await updateDeliverable(id, { due, agree: true }); toast.success(`${draft.size} ${draft.size === 1 ? "entrega acordada" : "entregas acordadas"}`, { description: "Já aparecem na página de cada cliente." }); setDraft(new Map()); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setSaving(false); }
  };
  const save = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast.success(ok); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } };

  const card = (r: Row) => {
    const st = status(r);
    const owners = [...new Set(r.tasks.map((t) => t.owner).filter(Boolean) as string[])];
    return (
      <article key={r.d.id} className={`ds-card e-glass${r.d.doneAt ? " done" : ""}${st.tone === "late" ? " risk" : ""}${draft.has(r.d.id) ? " draft" : ""}`}>
        <button type="button" className="ds-main" onClick={() => setOpen(r.d.id)} aria-label={`Ver desdobramentos de ${r.d.title}`}>
          <span className="ds-client"><ClientLogo name={r.client?.name ?? "Cliente"} logoUrl={r.client?.logoUrl} size="sm" /><b className="e-ellipsis">{r.client?.name ?? "Cliente"}</b></span>
          <span className="ds-title">{r.d.title}</span>
          {r.tasks.length > 0 && <span className="ds-progress"><span className="ld-progress"><i style={{ width: `${(r.done / r.tasks.length) * 100}%` }} /></span><small className="tnum">{r.done}/{r.tasks.length} demandas</small></span>}
          <span className="ds-meta">
            <Badge tone={st.tone}>{st.label}</Badge>
            {!inWeek(dayOf(r)) && (dayOf(r) ?? r.target) && <small className="ds-target">{dayOf(r) ? `combinada ${ddmm(dayOf(r))}` : `período até ${ddmm(r.target)}`}</small>}
            {owners.length > 0 && <span className="ds-people" title={owners.join(", ")}>{owners.slice(0, 4).map((o) => <Avatar key={o} name={o} size="xs" />)}</span>}
          </span>
        </button>
        <div className="ds-foot">
          <span className="ds-owner"><Icon name="user" size="sm" />{nameOf(r.d.ownerId) ?? <em>sem responsável</em>}</span>
          {leader && !r.d.doneAt && <button type="button" className="e-link" onClick={() => save(() => setDeliverableDone(r.d.id, true), `${r.d.title} entregue`)}>Marcar entregue</button>}
        </div>
      </article>
    );
  };
  const openRow = all.find((r) => r.d.id === open) ?? null;

  return (
    <div className="stack-lg">
      <div className="ld-bar">
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Semana anterior" onClick={() => setWeek(shiftDays(week, -7))} />
          <b className="ld-month">{ddmm(week)} – {ddmm(weekEnd)}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próxima semana" onClick={() => setWeek(shiftDays(week, 7))} />
          {week !== mondayOf(today) && <button type="button" className="e-link" onClick={() => setWeek(mondayOf(today))}>Esta semana</button>}
        </div>
        <span className="e-caption"><b>{days.filter((d) => !d.off).length}</b> dias úteis{days.some((d) => d.off) ? ` · ${days.filter((d) => d.off).map((d) => `${ddmm(d.date)} ${d.label}`).join(", ")}` : ""} · {relevant.length} entregas · {relevant.filter((r) => r.d.doneAt).length} entregues · {relevant.filter((r) => r.d.agreedAt && !r.d.doneAt).length} acordadas</span>
      </div>
      {leader && <div className="ld-actions">
        <Button icon="sparkle" variant="secondary" onClick={suggest}>Sugerir dias de entrega</Button>
        {draft.size > 0 && <><Button icon="check" loading={saving} onClick={confirm}>Confirmar {draft.size} {draft.size === 1 ? "acordo" : "acordos"}</Button><Button variant="ghost" disabled={saving} onClick={() => setDraft(new Map())}>Descartar</Button></>}
        {draft.size === 0 && <span className="e-caption">Cada cartão é uma entrega ao cliente. Clique para ver as demandas por trás dela.</span>}
      </div>}
      {pendingAgreement.length === 0 && relevant.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="calendar" title="Nenhuma entrega nesta semana" text={leader ? "Monte as entregas do mês na aba “Entregas do mês” (“Trazer entregas do Workspace”)." : undefined} /></div> : (
        <div className="wa-board">
          {unscheduled.length > 0 && <section className="wa-col pending">
            <header><b>A acordar</b><span className="e-badge glass tnum">{unscheduled.length}</span><small>Sem dia nesta semana ou atrasadas</small></header>
            <div className="wa-cards">{unscheduled.map(card)}</div>
          </section>}
          {days.map((d) => {
            const list = relevant.filter((r) => dayOf(r) === d.date && !d.off);
            return (
              <section key={d.date} className={`wa-col${d.off ? " off" : ""}${d.date === today ? " today" : ""}`}>
                <header>
                  <b>{new Date(`${d.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long" })}</b><span className="tnum">{ddmm(d.date)}</span>
                  {!d.off && <span className="e-badge glass tnum">{list.length}</span>}
                  {d.off && <small>{d.label}</small>}
                </header>
                {!d.off && <div className="wa-cards">{list.length ? list.map(card) : <span className="rb-empty">Nenhuma entrega</span>}</div>}
              </section>
            );
          })}
        </div>
      )}
      <DeliveryDrawer row={openRow} leader={leader} days={days} team={team} draftDay={openRow ? draft.get(openRow.d.id) ?? null : null}
        onClose={() => setOpen(null)} onChanged={refresh}
        onDay={(id, day) => setDraft((m) => { const n = new Map(m); n.set(id, day); return n; })}
        onOwner={(id, owner) => save(() => updateDeliverable(id, { ownerId: owner || null }), "Responsável definido")}
        onDone={(id, v) => save(() => setDeliverableDone(id, v), v ? "Marcada como entregue" : "Entrega reaberta")} />
    </div>
  );
}

/** Desdobramentos de uma entrega: as demandas por trás dela, de quem são e onde estão. */
function DeliveryDrawer({ row, leader, days, team, draftDay, onClose, onChanged, onDay, onOwner, onDone }: {
  row: Row | null; leader: boolean; days: ReturnType<typeof weekDays>; team: { id: string; name: string }[]; draftDay: string | null;
  onClose: () => void; onChanged: () => void; onDay: (id: string, day: string) => void; onOwner: (id: string, owner: string) => void; onDone: (id: string, v: boolean) => void;
}) {
  const [task, setTask] = useState<string | null>(null);
  if (!row) return <Drawer open={false} onClose={onClose} title="" />;
  const { d, client, tasks } = row;
  const today = todayISO();
  const byStatus = WORK_STATUSES.map((s) => ({ s, list: tasks.filter((t) => t.status === s) })).filter((g) => g.list.length);
  return (
    <Drawer open={!!row} onClose={onClose} eyebrow={client?.name ?? "Entrega"} title={d.title}
      footer={<>{client && <Link to={`/workspace/cliente/${client.slug}` as never} className="e-btn ghost">Abrir cliente</Link>}{leader && <Button variant={d.doneAt ? "secondary" : "primary"} icon={d.doneAt ? "refresh" : "check"} onClick={() => onDone(d.id, !d.doneAt)}>{d.doneAt ? "Reabrir entrega" : "Marcar entregue"}</Button>}</>}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="grid-2" style={{ gap: 10 }}>
          {leader ? <div className="e-field ds-day">
              <span className="e-field-label">Dia combinado com a liderança</span>
              <div className="e-input"><Icon name="calendar" size="sm" /><input type="date" value={draftDay ?? d.due ?? ""} onChange={(e) => e.target.value && onDay(d.id, e.target.value)} aria-label="Dia da entrega" /></div>
              <div className="ds-quick" role="group" aria-label="Atalhos de dia">
                {[{ label: "Hoje", date: todayISO() }, { label: "Amanhã", date: shiftDays(todayISO(), 1) }, ...days.filter((x) => !x.off && x.date > shiftDays(todayISO(), 1)).map((x) => ({ label: new Date(`${x.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }).replace(".", ""), date: x.date }))].map((o) => (
                  <button key={o.label + o.date} type="button" className={`ds-chip${(draftDay ?? d.due) === o.date ? " on" : ""}`} onClick={() => onDay(d.id, o.date)}>{o.label}</button>
                ))}
              </div>
            </div>
            : <div className="e-field"><span className="e-field-label">Dia combinado</span><span>{d.due ? ddmm(d.due) : "A acordar"}</span></div>}
          {leader ? <Select label="Responsável pela entrega" value={d.ownerId ?? ""} onChange={(v) => onOwner(d.id, v)} options={[{ value: "", label: "Sem responsável" }, ...team.map((p) => ({ value: p.id, label: p.name }))]} />
            : <div className="e-field"><span className="e-field-label">Responsável</span><span>{team.find((p) => p.id === d.ownerId)?.name ?? "—"}</span></div>}
        </div>
        {draftDay && <span className="e-caption" role="status">Dia alterado: confirme em “Confirmar acordos” no cronograma.</span>}
        {d.agreedAt && <span className="e-caption">Acordada em {new Date(d.agreedAt).toLocaleDateString("pt-BR")}{d.doneAt ? ` · entregue em ${new Date(d.doneAt).toLocaleDateString("pt-BR")}` : ""}</span>}
        {tasks.length === 0 ? <EmptyState compact icon="list" title="Sem demandas ligadas" text="Esta entrega não vem de um card do Workspace (ex.: relatório, reunião)." /> : <>
          <div className="ds-sum"><span className="ld-progress"><i style={{ width: `${(row.done / tasks.length) * 100}%` }} /></span><span className="e-small"><b>{row.done}</b> de <b>{tasks.length}</b> demandas concluídas{row.late ? ` · ${row.late} atrasadas` : ""}</span></div>
          {byStatus.map((g) => (
            <div key={g.s} className="stack" style={{ gap: 6 }}>
              <span className="e-label">{g.s} · {g.list.length}</span>
              {g.list.map((t) => (
                <div key={t.id} className={`ds-task${t.status !== DONE && t.due && t.due < today ? " late" : ""}`}>
                  <button type="button" className="ds-task-main" onClick={() => setTask(t.id)}><b className="e-ellipsis">{t.title}</b><small>{t.owner ?? "sem responsável"}{t.due ? ` · prazo ${ddmm(t.due)}` : ""}</small></button>
                  {t.owner && <Avatar name={t.owner} size="xs" />}
                  <StatusMenu task={t} onChanged={onChanged} />
                </div>
              ))}
            </div>
          ))}
        </>}
      </div>
      <TaskDrawer task={tasks.find((t) => t.id === task) ?? null} onClose={() => setTask(null)} onChanged={onChanged} />
    </Drawer>
  );
}

// ----- Demandas da equipe (detalhe por pessoa) -------------------------------------------------------------------------

function WeekAgreements({ leader }: { leader: boolean }) {
  const qc = useQueryClient();
  const [week, setWeek] = useState(() => mondayOf(todayISO()));
  const [capacity, setCapacity] = useState("4");
  const [person, setPerson] = useState("");
  const [draft, setDraft] = useState<Map<string, Placement> | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const weekEnd = shiftDays(week, 4);
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const off = useQuery({ queryKey: ["off-days", week], queryFn: () => listOffDays(week, weekEnd) });
  useEffect(() => setDraft(null), [week]);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["ops-tasks"] }); void qc.invalidateQueries({ queryKey: ["off-days"] }); };
  const days = useMemo(() => weekDays(week, off.data?.days ?? new Map()), [week, off.data]);
  if (tasks.isLoading || off.isLoading) return <Skeleton h={360} r={22} />;
  if (tasks.isError || off.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar a semana" actions={<Button onClick={() => { tasks.refetch(); off.refetch(); }}>Tentar novamente</Button>} /></div>;

  const workdays = days.filter((d) => !d.off).map((d) => d.date);
  // Demandas da semana: abertas com prazo até sexta (inclui atrasadas). Avaliação e retorno do cliente ficam de fora.
  const candidates = (tasks.data ?? []).filter((t) => t.status !== DONE && !["Avaliação externa", "Aguardando retorno externo"].includes(t.status) && !!t.due && t.due <= weekEnd);
  const people = [...new Set(candidates.map((t) => t.owner ?? "Sem responsável"))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const shown = candidates.filter((t) => !person || (t.owner ?? "Sem responsável") === person);
  const dayOf = (t: OpsTask) => draft?.get(t.id)?.date ?? (t.due && workdays.includes(t.due) ? t.due : null);
  const unplaced = shown.filter((t) => !dayOf(t));
  const changed = draft ? [...draft.values()].filter((p) => { const t = candidates.find((x) => x.id === p.taskId); return t && (t.due !== p.date || !t.deliveryAgreedAt); }) : [];
  const agreedCount = candidates.filter((t) => t.deliveryAgreedAt && t.due && t.due >= week && t.due <= weekEnd).length;

  const suggest = () => {
    const plan = planWeek(candidates.map((t) => ({ id: t.id, owner: t.owner, due: t.due, priority: t.urgency === "alta" ? 1 : 0 })), days, Number(capacity));
    setDraft(new Map(plan.map((p) => [p.taskId, p])));
    const after = plan.filter((p) => p.reason === "depois-do-prazo").length;
    toast.success(`${plan.length} demandas distribuídas em ${workdays.length} dias`, { description: after ? `${after} passam do prazo por falta de espaço: ajuste a capacidade ou redistribua.` : "Revise e confirme os acordos." });
  };
  const move = (t: OpsTask, date: string) => setDraft((cur) => { const m = new Map(cur ?? []); m.set(t.id, { taskId: t.id, date, reason: t.due && date > t.due ? "depois-do-prazo" : t.due && date < t.due ? "antecipada" : "no-prazo" }); return m; });
  const confirm = async () => {
    const list = draft ? [...draft.values()] : [];
    setSaving(true);
    try { const n = await applyAgreements(list, candidates); toast.success(`${n} entregas acordadas`, { description: "O dia combinado virou o prazo e já está na agenda de cada pessoa." }); setDraft(null); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar os acordos."); } finally { setSaving(false); }
  };
  const toggleOff = async (date: string, isOff: boolean, label: string | null) => {
    try { await setDayOff(date, isOff ? null : "Sem expediente"); refresh(); toast.success(isOff ? `${ddmm(date)} liberado` : `${ddmm(date)} marcado sem expediente`); }
    catch (e) { toast.error(e instanceof Error ? e.message : `Não foi possível alterar ${label ?? "o dia"}.`); }
  };
  const card = (t: OpsTask) => {
    const p = draft?.get(t.id);
    const date = dayOf(t);
    return (
      <article key={t.id} className={`wa-card e-glass${p && p.date !== t.due ? " moved" : ""}${p?.reason === "depois-do-prazo" ? " risk" : ""}`}>
        <button type="button" className="wa-main" onClick={() => setOpen(t.id)}>
          <ClientLogo name={t.brand.name} size="sm" />
          <span style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><small className="e-caption wa-ctx">{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}</small></span>
        </button>
        <div className="wa-meta">
          <span>{t.owner ? <><Avatar name={t.owner} size="xs" />{t.owner.split(" ")[0]}</> : <span className="rb-warn">sem responsável</span>}</span>
          {t.due && <span className={t.due < todayISO() && !p ? "late" : ""}>prazo {ddmm(t.due)}</span>}
          {p && p.date !== t.due && <Badge tone={p.reason === "depois-do-prazo" ? "late" : "review"}>{p.reason === "antecipada" ? "antecipada" : p.reason === "depois-do-prazo" ? "passa do prazo" : p.reason === "atrasada" ? "estava atrasada" : "remarcada"}</Badge>}
          {!p && t.deliveryAgreedAt && date && <Badge tone="done" icon="check">acordada</Badge>}
        </div>
        {leader && <Select aria-label="Dia de entrega" value={date ?? ""} onChange={(v) => v && move(t, v)} options={[{ value: "", label: "Escolher dia" }, ...days.filter((d) => !d.off).map((d) => ({ value: d.date, label: new Date(`${d.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }) }))]} />}
      </article>
    );
  };

  return (
    <div className="stack-lg">
      <div className="ld-bar">
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Semana anterior" onClick={() => setWeek(shiftDays(week, -7))} />
          <b className="ld-month">{ddmm(week)} – {ddmm(weekEnd)}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próxima semana" onClick={() => setWeek(shiftDays(week, 7))} />
          {week !== mondayOf(todayISO()) && <button type="button" className="e-link" onClick={() => setWeek(mondayOf(todayISO()))}>Esta semana</button>}
        </div>
        <span className="e-caption"><b>{workdays.length}</b> dias úteis{days.some((d) => d.off) ? ` · ${days.filter((d) => d.off).map((d) => `${ddmm(d.date)} ${d.label}`).join(", ")}` : ""} · {candidates.length} demandas · {agreedCount} acordadas</span>
        <div className="e-row wrap" style={{ gap: 8 }}>
          <Select aria-label="Pessoa" value={person} onChange={setPerson} icon="user" options={[{ value: "", label: "Toda a equipe" }, ...people.map((p) => ({ value: p, label: p }))]} />
          {leader && <Select aria-label="Capacidade por pessoa e dia" value={capacity} onChange={setCapacity} options={[2, 3, 4, 5, 6, 8].map((n) => ({ value: String(n), label: `até ${n} por pessoa/dia` }))} />}
        </div>
      </div>
      {leader && <div className="e-row wrap" style={{ gap: 8 }}>
        <Button icon="sparkle" variant="secondary" disabled={!workdays.length || !candidates.length} onClick={suggest}>Sugerir distribuição</Button>
        {draft && <><Button icon="check" loading={saving} disabled={!changed.length} onClick={confirm}>Confirmar {changed.length} {changed.length === 1 ? "acordo" : "acordos"}</Button><Button variant="ghost" disabled={saving} onClick={() => setDraft(null)}>Descartar sugestão</Button></>}
        {!draft && <span className="e-caption">A sugestão respeita o prazo de cada demanda, os dias úteis e a capacidade de cada pessoa. Nada muda até você confirmar.</span>}
      </div>}

      <div className="wa-board">
        {unplaced.length > 0 && <section className="wa-col pending">
          <header><b>A combinar</b><span className="e-badge glass tnum">{unplaced.length}</span><small>Atrasadas ou com prazo em dia sem expediente</small></header>
          <div className="wa-cards">{unplaced.map(card)}</div>
        </section>}
        {days.map((d) => {
          const list = shown.filter((t) => dayOf(t) === d.date);
          const load = new Map<string, number>(); for (const t of list) load.set(t.owner ?? "Sem responsável", (load.get(t.owner ?? "Sem responsável") ?? 0) + 1);
          return (
            <section key={d.date} className={`wa-col${d.off ? " off" : ""}${d.date === todayISO() ? " today" : ""}`}>
              <header>
                <b>{new Date(`${d.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long" })}</b><span className="tnum">{ddmm(d.date)}</span>
                {!d.off && <span className="e-badge glass tnum">{list.length}</span>}
                {d.off ? <small>{d.label}</small> : <small className="wa-load">{[...load.entries()].map(([n, c]) => <span key={n} className={c > Number(capacity) ? "over" : ""}>{n.split(" ")[0]} {c}</span>)}</small>}
                {leader && (!d.off || off.data?.custom.has(d.date)) && <button type="button" className="e-link wa-off" onClick={() => toggleOff(d.date, d.off, d.label)}>{d.off ? "Liberar dia" : "Marcar sem expediente"}</button>}
              </header>
              {!d.off && <div className="wa-cards">{list.length ? list.map(card) : <span className="rb-empty">Livre</span>}</div>}
            </section>
          );
        })}
      </div>
      <TaskDrawer task={(tasks.data ?? []).find((t) => t.id === open) ?? null} onClose={() => setOpen(null)} onChanged={refresh} />
    </div>
  );
}
