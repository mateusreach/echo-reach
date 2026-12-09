// ---------------------------------------------------------------------------
// Quadro do dia / da semana — o que a equipe fazia no Notion, com os dados do Workspace:
// Entregas · Ajustes · Demandas offline · a coluna de cada pessoa.
// Tudo abre para trabalhar (entrega → demandas por trás dela; tarefa → ficha completa).
// Check conclui; arrastar entre colunas passa a demanda; dentro da coluna muda a ordem.
// ---------------------------------------------------------------------------
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "./primitives";
import { Checkbox, Field, InlineTime, Menu, Segmented, Select, type MenuItem } from "./controls";
import { Icon } from "./icon";
import { StatusMenu, TaskDrawer } from "./task-drawer";
import { DeliveryDrawer, deliveryRow } from "./delivery-drawer";
import { WorkComposer } from "./work-composer";
import { ReviewBookingInline } from "./review-agenda";
import { usePointerDrag } from "./pointer-drag";
import { useAccess } from "./session";
import { listPickable } from "@/lib/team-data";
import { listPortfolio } from "@/lib/clients-data";
import { DONE, listOpsTasks, patchTask, setTaskStatus, taskContext, type OpsTask } from "@/lib/ops-data";
import { deliveryDay, isLeader, listDeliverablesForRange, listOffDays, setDeliverableDone, updateDeliverable } from "@/lib/leadership-data";
import { dueLabel, isAdjust, rangeTasks, reorderIds } from "@/lib/day-board-data";
import { isoOf, mondayOf, weekDays } from "@/lib/leadership-plan";

const todayISO = () => isoOf(new Date());
const shift = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };
const ddmm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const NONE = "__none";
type Range = "dia" | "semana";

export function DayBoard() {
  const qc = useQueryClient();
  const { session } = useAccess();
  const leader = isLeader(session);
  const [range, setRange] = useState<Range>("dia");
  const [day, setDay] = useState(todayISO);
  const [open, setOpen] = useState<string | null>(null);
  const [openDelivery, setOpenDelivery] = useState<string | null>(null);
  const [person, setPerson] = useState("");
  const [client, setClient] = useState("");
  const [q, setQ] = useState("");
  const [showLate, setShowLate] = useState(false);
  const [creating, setCreating] = useState(false);
  const from = range === "dia" ? day : mondayOf(day);
  const to = range === "dia" ? day : shift(from, 6);
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const deliveries = useQuery({ queryKey: ["deliverables-range", from, to], queryFn: () => listDeliverablesForRange(shift(from, -45), to), retry: 0 });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const off = useQuery({ queryKey: ["off-days", mondayOf(day)], queryFn: () => listOffDays(mondayOf(day), shift(mondayOf(day), 4)), retry: 0 });
  const refresh = () => { for (const k of ["ops-tasks", "deliverables-range", "deliverables", "client-ops"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const dropRef = { current: (_id: string, _col: string, _before: string | null) => {} };
  const { dragId: drag, over: overTarget, handle } = usePointerDrag((id, t) => dropRef.current(id, t.col, t.before));
  const over = overTarget?.col ?? null;

  if (tasks.isLoading || people.isLoading) return <div className="db-wrap"><Skeleton h={140} r={20} /><Skeleton h={320} r={20} /></div>;
  if (tasks.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar o quadro" actions={<Button variant="secondary" icon="refresh" onClick={() => tasks.refetch()}>Tentar novamente</Button>} /></div>;

  const today = todayISO();
  const live = from <= today && today <= to;
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const meId = session?.userId ?? null;
  const all = tasks.data ?? [];
  const clientList = (clients.data ?? []).map((c) => ({ id: c.id, name: c.name, slug: c.slug, logoUrl: c.logoUrl }));
  const personOf = (t: OpsTask) => team.find((p) => (t.ownerId && p.id === t.ownerId) || (!!t.owner && p.name === t.owner))?.id ?? (t.owner ? `name:${t.owner}` : NONE);
  const nameOf = (id: string | null) => (id ? team.find((p) => p.id === id)?.name ?? (id.startsWith("name:") ? id.slice(5) : null) : null);
  const clientOf = (id: string | null) => clientList.find((c) => c.id === id);
  // Filtros valem para tudo: faixas e colunas.
  const passTask = (t: OpsTask) => (!client || t.brand.id === client) && (!person || personOf(t) === person || !!t.coOwnerIds?.includes(person)) && (!q || norm(`${t.title} ${t.brand.name} ${t.owner ?? ""} ${taskContext(t) ?? ""}`).includes(norm(q)));

  // ----- Entregas ao cliente -----
  const dRows = (deliveries.data ?? []).filter((d) => (!client || d.brandId === client) && (!person || d.ownerId === person) && (!q || norm(`${d.title} ${clientOf(d.brandId)?.name ?? ""}`).includes(norm(q))));
  const inRange = dRows.filter((d) => { const x = deliveryDay(d); return !!x && x >= from && x <= to; }).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || (deliveryDay(a) ?? "").localeCompare(deliveryDay(b) ?? "") || a.position - b.position);
  const lateDeliveries = live ? dRows.filter((d) => !d.doneAt && !!deliveryDay(d) && deliveryDay(d)! < from).sort((a, b) => (deliveryDay(b) ?? "").localeCompare(deliveryDay(a) ?? "")) : [];
  const deliveryRowOf = (id: string) => { const d = (deliveries.data ?? []).find((x) => x.id === id); return d ? deliveryRow(d, all, clientList) : null; };

  // ----- Tarefas do período -----
  const work = rangeTasks(all, from, to, today).filter(passTask);
  const adjusts = all.filter((t) => isAdjust(t) && passTask(t)).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const offline = all.filter((t) => t.offline && passTask(t) && (t.status === DONE ? (t.completedAt ?? "").slice(0, 10) >= from && (t.completedAt ?? "").slice(0, 10) <= to : !t.due || (t.due >= from && t.due <= to) || (live && t.due < today)))
    .sort((a, b) => Number(a.status === DONE) - Number(b.status === DONE) || (a.due ?? "9").localeCompare(b.due ?? "9") || (a.time ?? "99").localeCompare(b.time ?? "99"));
  const upcomingOffline = all.filter((t) => t.offline && t.status !== DONE && !!t.due && t.due > to && passTask(t)).length;

  const columns = new Map<string, OpsTask[]>();
  if (!person && !client && !q) for (const p of team) columns.set(p.id, []);
  if (person) columns.set(person, []);
  for (const t of work) {
    const k = personOf(t);
    columns.set(k, [...(columns.get(k) ?? []), t]);
    // Demanda feita a dois (ou mais): aparece também na coluna de quem participa.
    for (const c of t.coOwnerIds ?? []) if (c !== k && team.some((p) => p.id === c) && (!person || person === c)) columns.set(c, [...(columns.get(c) ?? []), t]);
  }
  for (const [k, list] of columns) columns.set(k, list.sort((a, b) => Number(a.status === DONE) - Number(b.status === DONE)));
  const cols = [...columns.entries()].sort((a, b) => Number(b[0] === meId) - Number(a[0] === meId) || Number(a[0] === NONE) - Number(b[0] === NONE)
    || b[1].filter((t) => t.status !== DONE).length - a[1].filter((t) => t.status !== DONE).length || (nameOf(a[0]) ?? "").localeCompare(nameOf(b[0]) ?? "", "pt-BR"));

  const run = async (fn: () => Promise<unknown>, ok?: string, undo?: () => Promise<unknown>) => {
    try { await fn(); if (ok) toast.success(ok, undo ? { action: { label: "Desfazer", onClick: async () => { await undo(); refresh(); } } } : undefined); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); }
  };
  const handoff = (t: OpsTask, to_: string) => {
    const name = to_ === NONE ? null : nameOf(to_);
    const before = t.owner;
    return run(() => patchTask(t.id, { owner: name, dayPosition: null }), name ? `${t.title} passada para ${name}` : "Sem responsável", () => patchTask(t.id, { owner: before }));
  };
  const reorder = (col: string, id: string, beforeId: string | null) => {
    const list = columns.get(col) ?? [];
    const changes = reorderIds(list.map((t) => t.id), id, beforeId);
    return run(async () => { for (const c of changes) { const t = list.find((x) => x.id === c.id); if (t && t.dayPosition !== c.position) await patchTask(t.id, { dayPosition: c.position }); } });
  };
  const drop = (id: string, col: string, beforeId: string | null) => {
    const t = all.find((x) => x.id === id);
    if (!t) return;
    if (personOf(t) === col) { void reorder(col, t.id, beforeId); return; }
    if (t.coOwnerIds?.includes(col)) return; // já está com essa pessoa (participa junto)
    // Passa para a outra pessoa já na posição onde foi solta.
    const name = col === NONE ? null : nameOf(col);
    const before = { owner: t.owner, pos: t.dayPosition ?? null };
    const target = columns.get(col) ?? [];
    const order = reorderIds(target.map((x) => x.id), t.id, beforeId);
    void run(async () => {
      await patchTask(t.id, { owner: name, dayPosition: order.find((o) => o.id === t.id)!.position });
      for (const o of order) { const x = target.find((y) => y.id === o.id); if (x && x.dayPosition !== o.position) await patchTask(x.id, { dayPosition: o.position }); }
    }, name ? `${t.title} passada para ${name}` : "Sem responsável", () => patchTask(t.id, { owner: before.owner, dayPosition: before.pos }));
  };
  dropRef.current = drop;
  const toggle = (t: OpsTask, done: boolean) => {
    if (done && t.requiresReview && t.status !== "Avaliação interna") { toast.message("Esta demanda passa por avaliação interna", { description: "Abra a demanda e envie para avaliação: quem avaliar conclui." }); setOpen(t.id); return; }
    return run(() => setTaskStatus(t.id, done ? DONE : "Iniciada", { from: t.status }), done ? `Concluída · ${t.title}` : "Reaberta", done ? () => setTaskStatus(t.id, t.status) : undefined);
  };
  const nudge = (col: string, t: OpsTask, dir: -1 | 1) => {
    const list = columns.get(col) ?? [];
    const i = list.findIndex((x) => x.id === t.id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    void reorder(col, t.id, dir === -1 ? list[j].id : list[j + 1]?.id ?? null);
  };

  // Uma demanda (tarefa ou offline): abre a ficha completa; check, etapa, horário e ações no próprio item.
  const taskRow = (t: OpsTask, col?: string, i = 0, n = 1) => {
    const done = t.status === DONE;
    const late = !done && !!t.due && t.due < today;
    const menu: MenuItem[] = [
      { label: "Abrir e editar", icon: "edit", onSelect: () => setOpen(t.id) },
      ...(col ? [{ label: "Subir", icon: "chevUp" as const, disabled: i === 0, onSelect: () => nudge(col, t, -1) }, { label: "Descer", icon: "chevDown" as const, disabled: i === n - 1, onSelect: () => nudge(col, t, 1) }] : []),
      "-", { title: "Passar para" },
      ...team.filter((p) => p.id !== personOf(t)).map((p) => ({ label: p.name, onSelect: () => void handoff(t, p.id) })),
    ];
    return (
      <li key={t.id} className={`db-row${done ? " done" : ""}${late ? " late" : ""}${t.offline ? " offline" : ""}${drag === t.id ? " dragging" : ""}${col && overTarget?.col === col && overTarget.before === t.id && drag !== t.id ? " drop-before" : ""}`}
        {...(col ? { "data-drag-row": t.id, ...handle(t.id) } : {})}>
        {col && <span className="db-grip" aria-hidden="true" title="Arraste para mudar a ordem ou passar para outra pessoa"><Icon name="grip" size="sm" /></span>}
        <Checkbox checked={done} onChange={(v) => toggle(t, v)} label={<span className="e-sr">Concluir {t.title}</span>} />
        <span className="db-body">
          <button type="button" className="db-main" onClick={() => setOpen(t.id)} title="Abrir para editar e trabalhar">
            <b>{t.title}</b>
            <small>{col && personOf(t) !== col && t.owner ? `junto com ${t.owner} · ` : ""}{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : t.offline ? " · demanda offline" : " · tarefa avulsa"}{!col && t.owner ? ` · ${t.owner}` : !col ? " · sem responsável" : ""}</small>
          </button>
          <span className="db-line">
            <span className={`db-due${late ? " late" : ""}`}>{done ? `concluída ${ddmm(t.completedAt)}` : dueLabel(t.due, today)}</span>
            {t.offline && <Badge tone="review">offline</Badge>}
            {t.urgency === "urgente" && <Badge tone="late">urgente</Badge>}
            <label className="db-when"><InlineTime className="db-time" aria-label={`Horário de ${t.title}`} value={t.time?.slice(0, 5) ?? ""} onCommit={(v) => run(() => patchTask(t.id, { time: v }))} /></label>
            <span className="db-status" onClick={(e) => e.stopPropagation()}><StatusMenu task={t} onChanged={refresh} /></span>
          </span>
          {!done && <ReviewBookingInline task={t} onChanged={refresh} />}
        </span>
        <Menu align="right" trigger={({ toggle: tg }) => <button type="button" className="db-more" aria-label={`Ações de ${t.title}`} onClick={tg}><Icon name="more" size="sm" /></button>} items={menu} />
      </li>
    );
  };

  const deliveryItem = (d: (typeof dRows)[number]) => {
    const c = clientOf(d.brandId);
    const day_ = deliveryDay(d);
    const late = !d.doneAt && !!day_ && day_ < today;
    const r = deliveryRow(d, all, clientList);
    const state = d.doneAt ? `entregue ${ddmm(d.doneAt.slice(0, 10))}` : d.agreedAt ? "dia acordado com a liderança" : d.due ? "dia ainda não confirmado" : "prazo do card · sem dia acordado";
    return (
      <li key={d.id} className={`db-row lane${d.doneAt ? " done" : ""}${late ? " late" : ""}`}>
        <Checkbox checked={!!d.doneAt} disabled={!leader} onChange={(v) => run(() => setDeliverableDone(d.id, v), v ? `Entregue · ${d.title}` : "Entrega reaberta")} label={<span className="e-sr">Marcar {d.title} como entregue</span>} />
        <ClientLogo name={c?.name ?? "Cliente"} logoUrl={c?.logoUrl} size="sm" />
        <button type="button" className="db-main" onClick={() => setOpenDelivery(d.id)} title="Abrir a entrega e as demandas por trás dela">
          <b>{c?.name ?? "Cliente"} · {d.title}</b>
          <small><span className={late ? "db-late" : ""}>{d.doneAt ? "" : `${dueLabel(day_, today)} · `}</span>{state} · {nameOf(d.ownerId) ?? "sem responsável"}</small>
          {r.tasks.length > 0 && <small className="tnum">{r.done}/{r.tasks.length} demandas concluídas{r.late ? ` · ${r.late} atrasadas` : ""}</small>}
        </button>
        <Icon name="chevRight" size="sm" />
      </li>
    );
  };

  const openRow = openDelivery ? deliveryRowOf(openDelivery) : null;
  const doneCount = work.filter((t) => t.status === DONE).length;
  const weekDaysList = weekDays(mondayOf(day), off.data?.days ?? new Map());
  const title = range === "dia"
    ? `${day === today ? "Hoje · " : ""}${new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}`
    : `Semana ${ddmm(from)} – ${ddmm(to)}${live ? " · esta semana" : ""}`;
  const filtered = !!(person || client || q);

  return (
    <div className="db-wrap">
      <div className="db-bar">
        <div className="e-row" style={{ gap: 6, minWidth: 0 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label={range === "dia" ? "Dia anterior" : "Semana anterior"} onClick={() => setDay(shift(day, range === "dia" ? -1 : -7))} />
          <b className="db-day">{title}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label={range === "dia" ? "Próximo dia" : "Próxima semana"} onClick={() => setDay(shift(day, range === "dia" ? 1 : 7))} />
          {!live && <button type="button" className="e-link" onClick={() => setDay(today)}>{range === "dia" ? "Hoje" : "Esta semana"}</button>}
        </div>
        <div className="e-row wrap" style={{ gap: 8 }}>
          <Segmented label="Período" value={range} onChange={setRange} items={[{ value: "dia", label: "Dia" }, { value: "semana", label: "Semana" }]} />
          <Button icon="plus" variant="secondary" onClick={() => setCreating(true)}>Demanda offline</Button>
        </div>
      </div>
      <div className="db-filters">
        <Field icon="search" placeholder="Buscar demanda, cliente ou pessoa" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar no quadro" />
        <Select aria-label="Pessoa" icon="user" value={person} onChange={setPerson} options={[{ value: "", label: "Todas as pessoas" }, ...(meId ? [{ value: meId, label: "Só eu" }] : []), ...team.filter((p) => p.id !== meId).map((p) => ({ value: p.id, label: p.name })), { value: NONE, label: "Sem responsável" }]} />
        <Select aria-label="Cliente" icon="briefcase" value={client} onChange={setClient} options={[{ value: "", label: "Todos os clientes" }, ...clientList.map((c) => ({ value: c.id, label: c.name }))]} />
        <span className="e-caption tnum">{doneCount} de {work.length} demandas concluídas{range === "semana" ? " na semana" : ""}{filtered ? " · com filtro" : ""}</span>
        {filtered && <button type="button" className="e-link" onClick={() => { setPerson(""); setClient(""); setQ(""); }}>Limpar filtros</button>}
      </div>

      <div className="db-lanes">
        <section className="db-lane" style={{ ["--c" as string]: "var(--env-workspace)" }}>
          <header><Icon name="flag" size="sm" /><b>{range === "dia" ? "Entregas do dia" : "Entregas da semana"}</b><span className="e-badge glass tnum">{inRange.filter((d) => !d.doneAt).length}</span><Link to="/workspace/lideranca" search={{ aba: "semana" } as never} className="e-link db-link">Cronograma</Link></header>
          <small className="db-hint">Entrega ao cliente combinada com a liderança. Clique para ver e trabalhar as demandas por trás dela.</small>
          {deliveries.isError ? <span className="e-caption">Entregas indisponíveis.</span> : <>
            {inRange.length === 0 ? <span className="db-empty">Nenhuma entrega {range === "dia" ? "para este dia" : "nesta semana"}.</span> : <ul className="db-list">{inRange.map(deliveryItem)}</ul>}
            {lateDeliveries.length > 0 && <>
              <button type="button" className="db-late-toggle" aria-expanded={showLate} onClick={() => setShowLate(!showLate)}><Icon name={showLate ? "chevUp" : "chevDown"} size="sm" />{lateDeliveries.length} {lateDeliveries.length === 1 ? "entrega atrasada" : "entregas atrasadas"} (de dias anteriores)</button>
              {showLate && <ul className="db-list">{lateDeliveries.map(deliveryItem)}</ul>}
            </>}
          </>}
        </section>
        <section className="db-lane" style={{ ["--c" as string]: "var(--danger, #dc2626)" }}>
          <header><Icon name="refresh" size="sm" /><b>Ajustes</b><span className="e-badge glass tnum">{adjusts.length}</span><Link to="/workspace/avaliacoes" className="e-link db-link">Avaliações</Link></header>
          <small className="db-hint">Voltou da avaliação (interna ou do cliente) e precisa ser refeito.</small>
          {adjusts.length === 0 ? <span className="db-empty">Nenhum ajuste pendente.</span> : <ul className="db-list">{adjusts.map((t) => taskRow(t))}</ul>}
        </section>
        <section className="db-lane" style={{ ["--c" as string]: "var(--review-ink, #7c3aed)" }}>
          <header><Icon name="inbox" size="sm" /><b>Demandas offline</b><span className="e-badge glass tnum">{offline.filter((t) => t.status !== DONE).length}</span></header>
          <small className="db-hint">Surgiu fora do planejamento. É uma demanda completa: abre, recebe material, vai para avaliação e aparece no cliente e em Demandas.</small>
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setCreating(true)}>Nova demanda offline</Button>
          {offline.length === 0 ? <span className="db-empty">Nada offline {range === "dia" ? "vencendo neste dia" : "nesta semana"}.</span> : <ul className="db-list">{offline.map((t) => taskRow(t))}</ul>}
          {upcomingOffline > 0 && <small className="db-hint">+{upcomingOffline} offline com vencimento depois deste período.</small>}
        </section>
      </div>

      {range === "semana" && <div className="db-weekstrip" aria-label="Demandas por dia da semana">
        {weekDaysList.map((d) => { const n = work.filter((t) => t.status !== DONE && t.due === d.date).length; return (
          <button key={d.date} type="button" className={`db-wday${d.date === today ? " today" : ""}${d.off ? " off" : ""}`} onClick={() => { setRange("dia"); setDay(d.date); }} title="Ver o dia">
            <b>{new Date(`${d.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")} {ddmm(d.date)}</b>
            <span className="tnum">{d.off ? d.label : `${n} ${n === 1 ? "demanda" : "demandas"}`}</span>
          </button>
        ); })}
      </div>}

      {cols.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState compact icon="checkCircle" title={filtered ? "Nada com esses filtros" : "Nada para este período"} /></div> : (
        <div className="db-people" role="list" aria-label="Demandas de cada pessoa" data-drag-scroll>
          {cols.map(([col, list]) => (
            <section key={col} role="listitem" data-drop-col={col} className={`db-col${over === col && drag ? " drop" : ""}${col === meId ? " me" : ""}${over === col && drag && overTarget?.before === null ? " drop-end" : ""}`}>
              <header>{col === NONE ? <Icon name="users" size="sm" /> : <Avatar name={nameOf(col) ?? "?"} size="xs" />}<b className="e-ellipsis">{col === NONE ? "Sem responsável" : nameOf(col)}{col === meId ? " (você)" : ""}</b><span className="e-caption tnum" title="abertas / total">{list.filter((t) => t.status !== DONE).length}/{list.length}</span></header>
              {list.length === 0 ? <span className="db-empty">{drag ? "Solte aqui para passar" : range === "dia" ? "Livre no dia" : "Livre na semana"}</span> : <ul className="db-list">{list.map((t, i) => taskRow(t, col, i, list.length))}</ul>}
            </section>
          ))}
        </div>
      )}
      <p className="e-caption" style={{ margin: 0 }}>Clique em qualquer demanda para abrir, preencher e trabalhar. Arraste para a coluna de outra pessoa para passar a ela, ou para cima/baixo para mudar a ordem (o ⋯ faz o mesmo pelo teclado).</p>
      <TaskDrawer task={all.find((t) => t.id === open) ?? null} onClose={() => setOpen(null)} onChanged={refresh} />
      <DeliveryDrawer row={openRow} leader={leader} days={weekDaysList} team={team} draftDay={null}
        onClose={() => setOpenDelivery(null)} onChanged={refresh}
        onDay={(id, d) => run(() => updateDeliverable(id, { due: d, agree: true }), `Entrega acordada para ${ddmm(d)}`)}
        onOwner={(id, o) => run(() => updateDeliverable(id, { ownerId: o || null }), "Responsável definido")}
        onDone={(id, v) => run(() => setDeliverableDone(id, v), v ? "Marcada como entregue" : "Entrega reaberta")} />
      <WorkComposer open={creating} onClose={() => { setCreating(false); refresh(); }} initialKind="offline" date={range === "dia" ? day : today} owner={nameOf(person && person !== NONE ? person : meId) ?? undefined} />
    </div>
  );
}
