import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Field, LineTabs, Segmented, Select } from "@/components/echo/controls";
import { Icon } from "@/components/echo/icon";
import { TaskDrawer } from "@/components/echo/task-drawer";
import { useAccess } from "@/components/echo/session";
import { listPortfolio } from "@/lib/clients-data";
import { DONE, taskContext, type OpsTask } from "@/lib/ops-data";
import { addDeliverable, applyAgreements, copyPreviousMonth, deleteDeliverable, importWorkOrders, isLeader, listDeliverables, listOffDays, listOpsTasks, setDayOff, setDeliverableDone, type Deliverable } from "@/lib/leadership-data";
import { isoOf, mondayOf, planWeek, weekDays, type Placement } from "@/lib/leadership-plan";

export const Route = createFileRoute("/workspace/lideranca")({
  head: () => ({ meta: [{ title: "Liderança · Workspace · Echo" }, { name: "description", content: "Entregas do mês por cliente e acordos de entrega da semana." }] }),
  validateSearch: (s: Record<string, unknown>): { aba?: "mes" | "semana" } => ({ aba: s.aba === "semana" ? "semana" : undefined }),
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
        <div><h1 className="e-h2" style={{ margin: 0 }}>Liderança</h1><p className="e-caption" style={{ margin: "4px 0 0" }}>O que cada cliente tem para receber no mês, o que já foi entregue e o que a equipe entrega em cada dia da semana.</p></div>
        {!leader && <Badge tone="glass" icon="eye">Somente leitura · quem gere é a liderança</Badge>}
      </div>
      <LineTabs<"mes" | "semana"> value={tab} onChange={(t) => navigate({ search: { aba: t === "semana" ? "semana" : undefined }, replace: true })}
        items={[{ value: "mes", label: "Entregas do mês", icon: "checks" }, { value: "semana", label: "Acordos da semana", icon: "calendar" }]} />
      {tab === "mes" ? <MonthDeliveries leader={leader} /> : <WeekAgreements leader={leader} />}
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

// ----- Acordos da semana -------------------------------------------------------------------------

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
