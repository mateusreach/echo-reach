import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Chip, Field, LineTabs, Segmented, Select, DateInput } from "@/components/echo/controls";
import { Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { StatusMenu, TaskDrawer } from "@/components/echo/task-drawer";
import { Drawer } from "@/components/echo/overlays";
import { DeliveryDrawer, type DeliveryRow } from "@/components/echo/delivery-drawer";
import { ReviewBookingInline, UnbookedTag } from "@/components/echo/review-agenda";
import { listPickable } from "@/lib/team-data";
import { WORK_STATUSES } from "@/lib/workspace-data";
import { useAccess } from "@/components/echo/session";
import { listPortfolio } from "@/lib/clients-data";
import { DONE, taskContext, type OpsTask } from "@/lib/ops-data";
import { addDeliverable, applyAgreements, buildMonthPackage, copyPreviousMonth, deleteDeliverable, importWorkOrders, isLeader, deliveryDay, packageOf, syncMonthWithWorkspace, listDeliverablesForRange, listOffDays, updateDeliverable, listOpsTasks, setDayOff, setDeliverableDone, DEFAULT_PACKAGE, type Deliverable, type MonthPackage } from "@/lib/leadership-data";
import { DELIVERY_KINDS, deliveryTarget, isoOf, kindLabel, kindOrder, mondayOf, periodEndOf, planWeek, suggestDeliveryDay, weekDays, type DeliveryKind, type Placement } from "@/lib/leadership-plan";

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
const monthEndOf = (m: string) => shiftDays(shiftMonth(m, 1), -1);
/** "01–15/12" (mesmo mês) ou "24/11–01/12". */
const periodText = (a: string | null, b: string | null) => (!a ? "" : !b || a === b ? ddmm(a) : a.slice(5, 7) === b.slice(5, 7) ? `${a.slice(8, 10)}–${ddmm(b)}` : `${ddmm(a)}–${ddmm(b)}`);
const monthName = (m: string) => new Date(`${m}T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });
/** Filtro por tipo: planejamento, feed, stories e o resto junto. */
type KindFilter = "" | "planejamento" | "feed" | "stories" | "outros";
const KIND_FILTERS: { value: KindFilter; label: string }[] = [{ value: "", label: "Todas" }, { value: "planejamento", label: "Planejamento" }, { value: "feed", label: "Feed" }, { value: "stories", label: "Stories" }, { value: "outros", label: "Outras" }];
const kindPass = (f: KindFilter, k: DeliveryKind) => !f || (f === "outros" ? !["planejamento", "feed", "stories"].includes(k) : k === f);
function KindChips({ value, onChange, items }: { value: KindFilter; onChange: (v: KindFilter) => void; items: Deliverable[] }) {
  return <div className="e-row wrap" style={{ gap: 6 }} role="group" aria-label="Tipo de entrega">{KIND_FILTERS.map((f) => { const n = items.filter((d) => kindPass(f.value, d.kind)).length; return (f.value === "" || n > 0) && <Chip key={f.value} pressed={value === f.value} onClick={() => onChange(f.value)} count={n}>{f.label}</Chip>; })}</div>;
}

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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kindF, setKindF] = useState<KindFilter>("");
  const [pkgFor, setPkgFor] = useState<{ id: string; name: string } | null>(null);
  // O mês e o que é entregue nele: o planejamento de dezembro entregue em novembro aparece nos dois.
  const rows = useQuery({ queryKey: ["deliverables", month, "range"], queryFn: () => listDeliverablesForRange(month, monthEndOf(month)) });
  const off = useQuery({ queryKey: ["off-days", "month", month], queryFn: () => listOffDays(shiftMonth(month, -1), monthEndOf(month)) });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const refresh = () => qc.invalidateQueries({ queryKey: ["deliverables", month] });
  // Demandas novas do Workspace entram sozinhas no mês (antes dependia de "Trazer entregas do Workspace").
  useEffect(() => {
    if (!leader || !rows.data) return;
    syncMonthWithWorkspace(month).then((n) => { if (n) { toast.message(`${n} ${n === 1 ? "entrega nova veio" : "entregas novas vieram"} do Workspace`); void qc.invalidateQueries({ queryKey: ["deliverables"] }); void qc.invalidateQueries({ queryKey: ["deliverables-range"] }); } }).catch(() => undefined);
  }, [leader, month, !!rows.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (rows.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Entregas do mês indisponíveis" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => rows.refetch()}>Tentar novamente</Button>} /></div>;
  if (rows.isLoading || clients.isLoading) return <Skeleton h={320} r={22} />;
  const own = (rows.data ?? []).filter((d) => d.month === month);
  const visiting = (rows.data ?? []).filter((d) => d.month !== month && !!deliveryDay(d) && deliveryDay(d)!.slice(0, 7) === month.slice(0, 7));
  const all = [...own, ...visiting];
  const list = all.filter((d) => kindPass(kindF, d.kind));
  const today = todayISO();
  const late = (d: Deliverable) => !d.doneAt && !!deliveryDay(d) && deliveryDay(d)! < today;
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
      <div className="e-row between wrap" style={{ gap: 8 }}>
        <KindChips value={kindF} onChange={setKindF} items={all} />
        {leader && <div className="e-row wrap" style={{ gap: 8 }}>
          <Button size="sm" variant="secondary" icon="download" loading={busy === "import"} onClick={() => run("import", () => importWorkOrders(month, own), (n) => (n ? `${n} entregas trazidas do Workspace` : "Tudo do Workspace já está na lista"))}>Trazer entregas do Workspace</Button>
          <Button size="sm" variant="ghost" icon="refresh" loading={busy === "copy"} onClick={() => run("copy", () => copyPreviousMonth(month, own, off.data?.days), (n) => (n ? `${n} entregas montadas como no mês anterior` : "O mês já tem a mesma estrutura do anterior"))}>Repetir estrutura do mês anterior</Button>
        </div>}
      </div>
      {groups.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="checkCircle" title={filter === "pendentes" ? "Nada pendente neste mês" : "Nada para mostrar"} text={leader && !list.length ? "Use “Trazer entregas do Workspace” para montar o mês." : undefined} /></div> : (
        <div className="ld-grid">
          {groups.map(({ c, items }) => {
            const ok = items.filter((d) => d.doneAt).length;
            return (
              <section key={c.id} className="ld-client e-glass">
                <header>
                  <ClientLogo name={c.name} logoUrl={c.logoUrl} size="sm" />
                  <Link to={`/workspace/cliente/${c.slug}` as never} className="ld-client-name">{c.name}</Link>
                  {leader && <button type="button" className="e-link ld-pkg" onClick={() => setPkgFor({ id: c.id, name: c.name })} aria-label={`Pacote do mês de ${c.name}`} title="Planejamento, feed e stories em partes, relatório e reunião">{items.length ? "Pacote" : "Montar pacote"}</button>}
                  <span className={`ld-count${items.length && ok === items.length ? " all" : ""}`}><b className="tnum">{ok}</b>/<span className="tnum">{items.length}</span></span>
                </header>
                <span className="ld-progress" aria-hidden="true"><i style={{ width: `${items.length ? (ok / items.length) * 100 : 0}%` }} /></span>
                {items.length === 0 && <span className="e-caption">Nenhuma entrega definida para o mês.</span>}
                <ul className="ld-items">
                  {[...items].sort((a, b) => kindOrder(a.kind) - kindOrder(b.kind) || (a.periodStart ?? deliveryDay(a) ?? "9").localeCompare(b.periodStart ?? deliveryDay(b) ?? "9") || a.position - b.position).map((d, i, arr) => (<Fragment key={d.id}>
                    {(i === 0 || arr[i - 1].kind !== d.kind) && <li className="ld-kind" aria-hidden="true"><span className={`ld-kchip k-${d.kind}`}>{kindLabel(d.kind)}</span><small>{arr.filter((x) => x.kind === d.kind).length > 1 ? `${arr.filter((x) => x.kind === d.kind && x.doneAt).length}/${arr.filter((x) => x.kind === d.kind).length} · ${arr.filter((x) => x.kind === d.kind).length} partes` : ""}</small></li>}
                    <li className={d.doneAt ? "done" : late(d) ? "late" : ""}>
                      {leader && editingId === d.id ? <EditDeliverable d={d} onCancel={() => setEditingId(null)} onSave={(title, due) => run(`e${d.id}`, () => updateDeliverable(d.id, { title, due, agree: !!due }), () => "Entrega atualizada").then(() => setEditingId(null))} /> : <>
                      <Checkbox checked={!!d.doneAt} disabled={!leader || busy === d.id} onChange={(v) => run(d.id, () => setDeliverableDone(d.id, v))} label={<span className="ld-item"><span>{d.title}{d.periodStart && <em className="ld-period tnum"> {periodText(d.periodStart, d.periodEnd)}</em>}{d.month !== month && <em className="ld-other"> · de {monthName(d.month)}</em>}</span><small>{d.doneAt ? `entregue ${ddmm(d.doneAt.slice(0, 10))}` : late(d) ? `atrasada · era ${ddmm(deliveryDay(d))}` : d.due ? `${d.agreedAt ? "acordada" : "até"} ${ddmm(d.due)}` : d.cardDue ? `prazo do card ${ddmm(d.cardDue)} · a confirmar` : ready(d) ? "tarefas concluídas · pronta para marcar" : "pendente"}</small></span>} />
                      {leader && <button type="button" className="ld-x ld-edit" aria-label={`Editar nome e data de ${d.title}`} title="Editar nome e data" onClick={() => setEditingId(d.id)}><Icon name="edit" size="sm" /></button>}
                      {leader && <button type="button" className="ld-x" aria-label={`Remover ${d.title}`} onClick={() => run(`x${d.id}`, () => deleteDeliverable(d.id))}><Icon name="x" size="sm" /></button>}
                      </>}
                    </li>
                  </Fragment>))}
                </ul>
                {leader && <AddDeliverable onAdd={(title, due, kind) => run(`add${c.id}`, () => addDeliverable({ brandId: c.id, month, title, due, kind }))} />}
              </section>
            );
          })}
        </div>
      )}
      <PackageModal client={pkgFor} month={month} items={own.filter((d) => d.brandId === pkgFor?.id)} off={off.data?.days}
        onClose={() => setPkgFor(null)} onSaved={async () => { await refresh(); void qc.invalidateQueries({ queryKey: ["deliverables-range"] }); }} />
    </div>
  );
}

/**
 * Pacote do mês de um cliente: planejamento (estratégia do mês, entregue antes do mês começar),
 * feed/stories/vídeos divididos em partes com dia de entrega antes de cada período, relatório e reunião.
 */
function PackageModal({ client, month, items, off, onClose, onSaved }: { client: { id: string; name: string } | null; month: string; items: Deliverable[]; off?: Map<string, string>; onClose: () => void; onSaved: () => Promise<void> }) {
  const [pkg, setPkg] = useState<MonthPackage>(DEFAULT_PACKAGE);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (client) setPkg(packageOf(items) ?? DEFAULT_PACKAGE); }, [client?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!client) return null;
  const parts = [{ value: "0", label: "Não tem" }, { value: "1", label: "Mês todo (1)" }, { value: "2", label: "Quinzenas (2)" }, { value: "4", label: "Semanas (4)" }];
  const set = <K extends keyof MonthPackage>(k: K, v: MonthPackage[K]) => setPkg((p) => ({ ...p, [k]: v }));
  const planDue = deliveryTarget({ kind: "planejamento", month, planDay: pkg.planDay }, off);
  const firstFeed = deliveryTarget({ kind: "feed", month, periodStart: month, leadDays: pkg.leadDays }, off);
  const save = async () => {
    setBusy(true);
    try { const n = await buildMonthPackage(client.id, month, pkg, items, off); toast.success(n ? `${n} ${n === 1 ? "entrega criada" : "entregas criadas"} para ${client.name}` : "O pacote já estava completo", { description: n ? "Cada parte já tem o dia sugerido. Confirme no Cronograma da semana." : undefined }); await onSaved(); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível montar o pacote."); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={() => !busy && onClose()} icon="layers" title={`Pacote de ${monthName(month)} · ${client.name}`} sub="O que o cliente recebe no mês e como o conteúdo é dividido entre a equipe."
      footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button><Button icon="check" loading={busy} onClick={save}>Montar entregas</Button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="ld-pkg-row">
          <Checkbox checked={pkg.planejamento} onChange={(v) => set("planejamento", v)} label={<span className="ld-item"><span>Planejamento de {monthName(month)}</span><small>Estratégia do mês, aprovada antes de o mês começar{pkg.planejamento && planDue ? ` · entrega ${ddmm(planDue)}` : ""}</small></span>} />
          {pkg.planejamento && <Field label="Até o dia (mês anterior)" type="number" min={1} max={31} value={String(pkg.planDay)} onChange={(e) => set("planDay", Math.min(31, Math.max(1, Number(e.target.value) || 25)))} />}
        </div>
        <div className="ld-pkg-grid">
          <Select label="Feed" value={String(pkg.feed)} onChange={(v) => set("feed", Number(v))} options={parts} />
          <Select label="Stories" value={String(pkg.stories)} onChange={(v) => set("stories", Number(v))} options={parts} />
          <Select label="Vídeos / Reels" value={String(pkg.video)} onChange={(v) => set("video", Number(v))} options={parts} />
        </div>
        <Field label="Dias de antecedência para aprovação do conteúdo" type="number" min={0} max={15} value={String(pkg.leadDays)} onChange={(e) => set("leadDays", Math.min(15, Math.max(0, Number(e.target.value) || 0)))} help={firstFeed ? `Ex.: a parte que começa ${ddmm(month)} é entregue ${ddmm(firstFeed)} (dia útil).` : undefined} />
        <div className="e-row wrap" style={{ gap: 16 }}>
          <Checkbox checked={pkg.relatorio} onChange={(v) => set("relatorio", v)} label="Relatório mensal (dia 05)" />
          <Checkbox checked={pkg.reuniao} onChange={(v) => set("reuniao", v)} label="Reunião de alinhamento (dia 10)" />
        </div>
        <span className="e-caption">Só cria o que falta: partes que já existem (ou que vêm de um card do Workspace com o mesmo período) não são duplicadas. Cada parte é ligada ao card do Workspace quando ele existir.</span>
      </div>
    </Modal>
  );
}

/** Edição da entrega do mês: nome e dia (o dia fica acordado com a liderança). */
function EditDeliverable({ d, onSave, onCancel }: { d: Deliverable; onSave: (title: string, due: string | null) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(d.title);
  const [due, setDue] = useState(d.due ?? d.cardDue ?? "");
  return (
    <div className="ld-editrow">
      <input className="e-input" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Nome da entrega" autoFocus onKeyDown={(e) => { if (e.key === "Enter" && title.trim()) onSave(title.trim(), due || null); if (e.key === "Escape") onCancel(); }} />
      <DateInput compact value={due} clearable onChange={setDue} aria-label="Dia da entrega" />
      <span className="e-row" style={{ gap: 4 }}>
        <Button size="sm" icon="check" disabled={!title.trim()} onClick={() => onSave(title.trim(), due || null)}>Salvar</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancelar</Button>
      </span>
    </div>
  );
}

function AddDeliverable({ onAdd }: { onAdd: (title: string, due: string | null, kind?: DeliveryKind) => void }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [kind, setKind] = useState<DeliveryKind | "">("");
  const submit = () => { if (!title.trim()) return; onAdd(title.trim(), due || null, kind || undefined); setTitle(""); setDue(""); setKind(""); };
  return (
    <div className="ld-add">
      <Select aria-label="Tipo da entrega" value={kind} onChange={(v) => setKind(v as DeliveryKind | "")} options={[{ value: "", label: "Tipo (auto)" }, ...DELIVERY_KINDS.map((k) => ({ value: k.value, label: k.label }))]} />
      <div className="e-input"><Icon name="plus" size="sm" /><input placeholder="Nova entrega (ex.: Relatório mensal)" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} aria-label="Nova entrega" /></div>
      <DateInput compact inputClassName="ld-date" value={due} clearable onChange={setDue} aria-label="Prazo da entrega" />
      <Button size="sm" variant="secondary" disabled={!title.trim()} onClick={submit}>Adicionar</Button>
    </div>
  );
}

// ----- Cronograma da semana: entregas acordadas com a liderança ----------------------------------

type Row = DeliveryRow;

function DeliverySchedule({ leader }: { leader: boolean }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<"semana" | "dia">("semana");
  const [day, setDay] = useState(workToday);
  const [week, setWeek] = useState(() => mondayOf(todayISO()));
  const [draft, setDraft] = useState<Map<string, string>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [kindF, setKindF] = useState<KindFilter>("");
  const weekEnd = shiftDays(week, 4);
  const rows = useQuery({ queryKey: ["deliverables-range", week], queryFn: () => listDeliverablesForRange(week, weekEnd) });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const off = useQuery({ queryKey: ["off-days", week], queryFn: () => listOffDays(week, weekEnd) });
  useEffect(() => setDraft(new Map()), [week]);
  const days = useMemo(() => weekDays(week, off.data?.days ?? new Map()), [week, off.data]);
  const refresh = () => { for (const k of ["deliverables-range", "deliverables", "ops-tasks"]) void qc.invalidateQueries({ queryKey: [k] }); };
  useEffect(() => {
    if (!leader) return;
    const months = [...new Set([`${week.slice(0, 7)}-01`, `${weekEnd.slice(0, 7)}-01`])];
    Promise.all(months.map(syncMonthWithWorkspace)).then((n) => { if (n.some(Boolean)) refresh(); }).catch(() => undefined);
  }, [leader, week]); // eslint-disable-line react-hooks/exhaustive-deps
  if (rows.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Cronograma indisponível" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => rows.refetch()}>Tentar novamente</Button>} /></div>;
  if (rows.isLoading || clients.isLoading || tasks.isLoading || off.isLoading) return <Skeleton h={360} r={22} />;

  const today = todayISO();
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const nameOf = (id: string | null) => team.find((p) => p.id === id)?.name ?? null;
  const year = Number(week.slice(0, 4));
  const all: Row[] = (rows.data ?? []).map((d) => {
    const ts = d.workOrderId ? (tasks.data ?? []).filter((t) => t.workOrderId === d.workOrderId) : [];
    const lastDue = ts.map((t) => t.due).filter(Boolean).sort().pop() ?? null;
    // Alvo pelo tipo: conteúdo é entregue antes do período começar; planejamento antes do mês. Senão, o fim do período no título ou a última demanda.
    const target = deliveryTarget({ kind: d.kind, month: d.month, periodStart: d.periodStart, leadDays: d.leadDays }, off.data?.days) ?? periodEndOf(d.title, year) ?? lastDue;
    return { d, client: (clients.data ?? []).find((c) => c.id === d.brandId), tasks: ts, done: ts.filter((t) => t.status === DONE).length, late: ts.filter((t) => t.status !== DONE && !!t.due && t.due < today).length, target };
  });
  /** Todas as demandas do card concluídas e a entrega ainda não marcada: falta só entregar ao cliente. */
  const ready = (r: Row) => !r.d.doneAt && r.tasks.length > 0 && r.done === r.tasks.length;
  /** O card do Workspace mudou de prazo depois do acordo (ex.: alguém remarcou por lá). */
  const cardMoved = (r: Row) => !!r.d.agreedAt && !!r.d.due && !!r.d.cardDue && r.d.cardDue !== r.d.due && !r.d.doneAt;
  /** Demandas abertas com prazo depois do dia da entrega: não dá tempo de entregar no dia combinado. */
  const after = (r: Row) => { const day = draft.get(r.d.id) ?? deliveryDay(r.d); return day ? r.tasks.filter((t) => t.status !== DONE && !!t.due && t.due > day).length : 0; };
  // Dia da entrega: o rascunho, o acordado ou, enquanto não houver acordo, o prazo do card do Workspace (o mesmo da página do cliente).
  const dayOf = (r: Row) => draft.get(r.d.id) ?? deliveryDay(r.d);
  const fromCard = (r: Row) => !draft.has(r.d.id) && !r.d.due && !!r.d.cardDue;
  const inWeek = (iso: string | null) => !!iso && iso >= week && iso <= weekEnd;
  // Da semana: com dia nela; ou pendentes sem dia cujo alvo cai até o fim desta semana; ou atrasadas.
  const relevantAll = all.filter((r) => draft.has(r.d.id) || inWeek(dayOf(r)) || (!r.d.doneAt && (!dayOf(r) ? !!r.target && r.target <= shiftDays(week, 6) : dayOf(r)! < week)));
  const relevant = relevantAll.filter((r) => kindPass(kindF, r.d.kind));
  const unscheduled = relevant.filter((r) => !inWeek(dayOf(r)) || days.find((x) => x.date === dayOf(r))?.off);
  const pendingAgreement = relevant.filter((r) => draft.has(r.d.id));
  const byPosition = (a: Row, b: Row) => a.d.position - b.d.position || a.d.title.localeCompare(b.d.title, "pt-BR");
  const status = (r: Row) => r.d.doneAt ? { label: "Entregue", tone: "done" as const } : ready(r) ? { label: "Pronta para entregar", tone: "done" as const } : dayOf(r) && dayOf(r)! < today ? { label: "Atrasada", tone: "late" as const } : r.late > 0 ? { label: `${r.late} demanda${r.late > 1 ? "s" : ""} atrasada${r.late > 1 ? "s" : ""}`, tone: "late" as const } : draft.has(r.d.id) ? { label: "Sugerida", tone: "review" as const } : r.d.agreedAt ? { label: "Acordada", tone: "glass" as const } : fromCard(r) ? { label: "Prazo do card", tone: "review" as const } : { label: "A acordar", tone: "glass" as const };

  const suggest = () => {
    const next = new Map(draft);
    let n = 0;
    for (const r of relevant) {
      if (r.d.doneAt || (r.d.agreedAt && inWeek(r.d.due))) continue;
      const sug = suggestDeliveryDay(r.d.cardDue ?? r.target ?? r.d.due, days);
      if (sug && sug !== r.d.due) { next.set(r.d.id, sug); n++; }
    }
    setDraft(next);
    toast[n ? "success" : "message"](n ? `${n} entregas com dia sugerido` : "Nada novo para sugerir", { description: n ? "Pelo prazo do card, pelo fim do período e pelos prazos das demandas. Revise e confirme." : undefined });
  };
  const confirm = async () => {
    setSaving(true);
    try { for (const [id, due] of draft) await updateDeliverable(id, { due, agree: true }); toast.success(`${draft.size} ${draft.size === 1 ? "entrega acordada" : "entregas acordadas"}`, { description: "Já aparecem na página de cada cliente e na agenda." }); setDraft(new Map()); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setSaving(false); }
  };
  const save = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast.success(ok); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } };
  const listOf = (date: string) => relevant.filter((r) => dayOf(r) === date && !days.find((x) => x.date === date)?.off).sort(byPosition);

  // Arrastar: para outro dia muda o dia (fica como sugestão até confirmar); dentro do dia muda a ordem (salva na hora).
  const move = async (id: string, date: string, beforeId: string | null) => {
    const r = all.find((x) => x.d.id === id);
    if (!r || !leader) return;
    if (dayOf(r) !== date) setDraft((m) => { const n = new Map(m); n.set(id, date); return n; });
    const list = listOf(date).filter((x) => x.d.id !== id);
    const at = beforeId ? list.findIndex((x) => x.d.id === beforeId) : list.length;
    list.splice(at < 0 ? list.length : at, 0, r);
    const changes = list.map((x, i) => ({ id: x.d.id, position: i })).filter((c) => all.find((x) => x.d.id === c.id)!.d.position !== c.position);
    if (changes.length) await save(async () => { for (const c of changes) await updateDeliverable(c.id, { position: c.position }); });
  };
  const nudge = (r: Row, dir: -1 | 1) => {
    const date = dayOf(r);
    if (!date) return;
    const list = listOf(date);
    const i = list.findIndex((x) => x.d.id === r.d.id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    void move(r.d.id, date, dir === -1 ? list[j].d.id : list[j + 1]?.d.id ?? null);
  };
  const dropZone = (date: string) => leader ? {
    onDragOver: (e: React.DragEvent) => { if (dragging) { e.preventDefault(); setOver(date); } },
    onDragLeave: () => setOver((o) => (o === date ? null : o)),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); const id = dragging; setDragging(null); setOver(null); if (id) void move(id, date, null); },
  } : {};

  const card = (r: Row, opts: { date?: string; index?: number; count?: number } = {}) => {
    const st = status(r);
    const owners = [...new Set(r.tasks.map((t) => t.owner).filter(Boolean) as string[])];
    const date = opts.date;
    return (
      <article key={r.d.id} className={`ds-card e-glass${r.d.doneAt ? " done" : ""}${st.tone === "late" ? " risk" : ""}${draft.has(r.d.id) ? " draft" : ""}${dragging === r.d.id ? " dragging" : ""}`}
        draggable={leader && !r.d.doneAt} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.d.id); setDragging(r.d.id); }} onDragEnd={() => { setDragging(null); setOver(null); }}
        onDragOver={date && leader ? (e) => { if (dragging && dragging !== r.d.id) { e.preventDefault(); e.stopPropagation(); setOver(date); } } : undefined}
        onDrop={date && leader ? (e) => { e.preventDefault(); e.stopPropagation(); const id = dragging; setDragging(null); setOver(null); if (id && id !== r.d.id) void move(id, date, r.d.id); } : undefined}>
        <button type="button" className="ds-main" onClick={() => setOpen(r.d.id)} aria-label={`Ver desdobramentos de ${r.d.title}`}>
          <span className="ds-client"><ClientLogo name={r.client?.name ?? "Cliente"} logoUrl={r.client?.logoUrl} size="sm" /><b className="e-ellipsis">{r.client?.name ?? "Cliente"}</b></span>
          <span className="ds-kind"><span className={`ld-kchip k-${r.d.kind}`}>{kindLabel(r.d.kind)}</span>{r.d.periodStart && <small className="tnum">período {periodText(r.d.periodStart, r.d.periodEnd)}</small>}</span>
          <span className="ds-title">{r.d.title}</span>
          {r.tasks.length > 0 && <span className="ds-progress"><span className="ld-progress"><i style={{ width: `${(r.done / r.tasks.length) * 100}%` }} /></span><small className="tnum">{r.done}/{r.tasks.length} demandas</small></span>}
          <span className="ds-meta">
            <Badge tone={st.tone}>{st.label}</Badge>
            {!inWeek(dayOf(r)) && (dayOf(r) ?? r.target) && <small className="ds-target">{dayOf(r) ? `${fromCard(r) ? "prazo do card" : "combinada"} ${ddmm(dayOf(r))}` : `período até ${ddmm(r.target)}`}</small>}
            {owners.length > 0 && <span className="ds-people" title={owners.join(", ")}>{owners.slice(0, 4).map((o) => <Avatar key={o} name={o} size="xs" />)}</span>}
          </span>
          {cardMoved(r) && <small className="ds-warn" role="note">Card no Workspace mudou para {ddmm(r.d.cardDue!)} (acordado {ddmm(r.d.due)})</small>}
          {after(r) > 0 && !r.d.doneAt && <small className="ds-warn" role="note">{after(r)} demanda{after(r) > 1 ? "s vencem" : " vence"} depois do dia da entrega</small>}
        </button>
        <div className="ds-foot">
          <span className="ds-owner"><Icon name="user" size="sm" />{nameOf(r.d.ownerId) ?? <em>sem responsável</em>}</span>
          {!r.d.doneAt && <UnbookedTag tasks={r.tasks.filter((t) => t.status !== DONE)} onClick={() => setOpen(r.d.id)} />}
          {leader && fromCard(r) && !r.d.doneAt && <button type="button" className="e-link" onClick={() => save(() => updateDeliverable(r.d.id, { due: r.d.cardDue!, agree: true }), `Acordada para ${ddmm(r.d.cardDue!)}`)}>Confirmar {ddmm(r.d.cardDue!)}</button>}
          {leader && cardMoved(r) && <button type="button" className="e-link" onClick={() => save(() => updateDeliverable(r.d.id, { due: r.d.cardDue!, agree: true }), `Acordada para ${ddmm(r.d.cardDue!)}`)}>Usar {ddmm(r.d.cardDue!)}</button>}
          {leader && !r.d.doneAt && !fromCard(r) && !cardMoved(r) && <button type="button" className="e-link" onClick={() => save(() => setDeliverableDone(r.d.id, true), `${r.d.title} entregue`)}>Marcar entregue</button>}
          {leader && date && (opts.count ?? 0) > 1 && <span className="ds-order" role="group" aria-label="Ordem no dia">
            <button type="button" aria-label="Subir" disabled={opts.index === 0} onClick={() => nudge(r, -1)}><Icon name="chevUp" size="sm" /></button>
            <button type="button" aria-label="Descer" disabled={opts.index === (opts.count ?? 1) - 1} onClick={() => nudge(r, 1)}><Icon name="chevDown" size="sm" /></button>
          </span>}
        </div>
      </article>
    );
  };
  const openRow = all.find((r) => r.d.id === open) ?? null;
  const goDay = (d: string) => { setDay(d); setWeek(mondayOf(d)); };
  const shown = mode === "dia" ? days.filter((d) => d.date === day) : days;
  const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });

  return (
    <div className="stack-lg">
      <div className="ld-bar">
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label={mode === "dia" ? "Dia anterior" : "Semana anterior"} onClick={() => mode === "dia" ? goDay(workday(day, -1)) : setWeek(shiftDays(week, -7))} />
          <b className="ld-month">{mode === "dia" ? dayLabel(day) : `${ddmm(week)} – ${ddmm(weekEnd)}`}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label={mode === "dia" ? "Próximo dia" : "Próxima semana"} onClick={() => mode === "dia" ? goDay(workday(day, 1)) : setWeek(shiftDays(week, 7))} />
          {mode === "dia" ? day !== workToday() && <button type="button" className="e-link" onClick={() => goDay(workToday())}>Hoje</button>
            : week !== mondayOf(today) && <button type="button" className="e-link" onClick={() => setWeek(mondayOf(today))}>Esta semana</button>}
        </div>
        <Segmented label="Visualização" value={mode} onChange={(m) => { setMode(m); if (m === "dia") goDay(inWeek(today) ? workToday() : week); }} items={[{ value: "semana", label: "Semana" }, { value: "dia", label: "Dia" }]} />
      </div>
      <KindChips value={kindF} onChange={setKindF} items={relevantAll.map((r) => r.d)} />
      <span className="e-caption"><b>{days.filter((d) => !d.off).length}</b> dias úteis{days.some((d) => d.off) ? ` · ${days.filter((d) => d.off).map((d) => `${ddmm(d.date)} ${d.label}`).join(", ")}` : ""} · {relevant.length} entregas · {relevant.filter((r) => r.d.doneAt).length} entregues · {relevant.filter((r) => r.d.agreedAt && !r.d.doneAt).length} acordadas{relevant.some(fromCard) ? ` · ${relevant.filter(fromCard).length} pelo prazo do card` : ""}{relevant.some(ready) ? ` · ${relevant.filter(ready).length} prontas para entregar` : ""}</span>
      {leader && <div className="ld-actions">
        <Button icon="sparkle" variant="secondary" onClick={suggest}>Sugerir dias de entrega</Button>
        {relevant.some(ready) && <Button variant="secondary" icon="checks" onClick={() => save(async () => { for (const r of relevant.filter(ready)) await setDeliverableDone(r.d.id, true); }, `${relevant.filter(ready).length} entregas marcadas como entregues`)}>Marcar {relevant.filter(ready).length} {relevant.filter(ready).length === 1 ? "pronta" : "prontas"} como entregue{relevant.filter(ready).length === 1 ? "" : "s"}</Button>}
        {draft.size > 0 && <><Button icon="check" loading={saving} onClick={confirm}>Confirmar {draft.size} {draft.size === 1 ? "acordo" : "acordos"}</Button><Button variant="ghost" disabled={saving} onClick={() => setDraft(new Map())}>Descartar</Button></>}
        {draft.size === 0 && <span className="e-caption">Arraste um cartão para outro dia ou para cima/baixo para mudar a ordem. Clique para ver as demandas por trás da entrega.</span>}
      </div>}
      {pendingAgreement.length === 0 && relevant.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="calendar" title="Nenhuma entrega nesta semana" text={leader ? "Monte as entregas do mês na aba “Entregas do mês” (“Trazer entregas do Workspace”)." : undefined} /></div> : (
        <div className={`wa-board${mode === "dia" ? " day" : ""}`}>
          {unscheduled.length > 0 && <section className="wa-col pending">
            <header><b>A acordar</b><span className="e-badge glass tnum">{unscheduled.length}</span><small>Sem dia nesta semana ou atrasadas</small></header>
            <div className="wa-cards">{unscheduled.map((r) => card(r))}</div>
          </section>}
          {shown.map((d) => {
            const list = d.off ? [] : listOf(d.date);
            return (
              <section key={d.date} className={`wa-col${d.off ? " off" : ""}${d.date === today ? " today" : ""}${over === d.date ? " drop" : ""}`} {...(d.off ? {} : dropZone(d.date))}>
                <header>
                  <b>{new Date(`${d.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long" })}</b><span className="tnum">{ddmm(d.date)}</span>
                  {!d.off && <span className="e-badge glass tnum">{list.length}</span>}
                  {d.off && <small>{d.label}</small>}
                </header>
                {!d.off && <div className="wa-cards">{list.length ? list.map((r, i) => card(r, { date: d.date, index: i, count: list.length })) : <span className="rb-empty">{dragging ? "Solte aqui" : "Nenhuma entrega"}</span>}</div>}
              </section>
            );
          })}
        </div>
      )}
      <DeliveryDrawer row={openRow} leader={leader} days={days} team={team} draftDay={openRow ? draft.get(openRow.d.id) ?? null : null}
        onClose={() => setOpen(null)} onChanged={refresh}
        onDay={(id, dd) => setDraft((m) => { const n = new Map(m); n.set(id, dd); return n; })}
        onOwner={(id, owner) => save(() => updateDeliverable(id, { ownerId: owner || null }), "Responsável definido")}
        onDone={(id, v) => save(() => setDeliverableDone(id, v), v ? "Marcada como entregue" : "Entrega reaberta")} />
    </div>
  );
}

const isWeekend = (x: string) => [0, 6].includes(new Date(`${x}T12:00:00`).getDay());
/** Próximo (ou anterior) dia útil depois de `iso`. */
function workday(iso: string, step: 1 | -1) {
  let d = iso;
  do d = shiftDays(d, step); while (isWeekend(d));
  return d;
}
/** Hoje, ou o próximo dia útil se hoje for fim de semana. */
const workToday = () => (isWeekend(todayISO()) ? workday(todayISO(), 1) : todayISO());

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
        <ReviewBookingInline planning task={t} onChanged={refresh} />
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
