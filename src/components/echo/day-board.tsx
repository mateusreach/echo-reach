// ---------------------------------------------------------------------------
// Quadro do dia — o que a equipe fazia no Notion, agora com os dados do Workspace:
// Entregas do dia · Ajustes · Demandas offline · a coluna de cada pessoa.
// Check conclui; arrastar entre colunas passa a demanda para outra pessoa; arrastar
// dentro da coluna muda a ordem do dia. Horário pode ser marcado em cada item.
// ---------------------------------------------------------------------------
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Avatar, Button, ClientLogo, EmptyState, Skeleton } from "./primitives";
import { Checkbox, Menu, Select, type MenuItem } from "./controls";
import { Icon } from "./icon";
import { StatusMenu, TaskDrawer } from "./task-drawer";
import { useAccess } from "./session";
import { listPickable } from "@/lib/team-data";
import { listPortfolio } from "@/lib/clients-data";
import { DONE, listOpsTasks, patchTask, setTaskStatus, taskContext, type OpsTask } from "@/lib/ops-data";
import { deliveryDay, isLeader, listDeliverablesForRange, setDeliverableDone } from "@/lib/leadership-data";
import { addDayItem, dayTasks, deleteDayItem, isAdjust, listDayItems, reorderIds, updateDayItem, type DayItem } from "@/lib/day-board-data";
import { isoOf } from "@/lib/leadership-plan";

const todayISO = () => isoOf(new Date());
const shift = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };
const ddmm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
const NONE = "__none";

/** Um item da coluna de uma pessoa: tarefa do Workspace ou demanda offline. */
type Entry = { key: string; kind: "task"; task: OpsTask } | { key: string; kind: "item"; item: DayItem };

export function DayBoard({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient();
  const { session } = useAccess();
  const leader = isLeader(session);
  const [day, setDay] = useState(todayISO);
  const [open, setOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [onlyMe, setOnlyMe] = useState(false);
  const [allDeliveries, setAllDeliveries] = useState(false);
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const items = useQuery({ queryKey: ["day-items", day], queryFn: () => listDayItems(day), retry: 0 });
  const deliveries = useQuery({ queryKey: ["deliverables-range", day, day], queryFn: () => listDeliverablesForRange(day, day), retry: 0 });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const refresh = () => { for (const k of ["ops-tasks", "day-items", "deliverables-range", "deliverables"]) void qc.invalidateQueries({ queryKey: [k] }); };

  if (tasks.isLoading || people.isLoading) return <div className="db-wrap"><Skeleton h={140} r={20} /><Skeleton h={320} r={20} /></div>;
  if (tasks.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar o quadro do dia" actions={<Button variant="secondary" icon="refresh" onClick={() => tasks.refetch()}>Tentar novamente</Button>} /></div>;

  const today = todayISO();
  const isToday = day === today;
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const meId = session?.userId ?? null;
  const all = tasks.data ?? [];
  const offline = items.data ?? [];
  const personOf = (t: OpsTask) => team.find((p) => (t.ownerId && p.id === t.ownerId) || (!!t.owner && p.name === t.owner))?.id ?? (t.owner ? `name:${t.owner}` : NONE);
  const nameOf = (id: string | null) => (id ? team.find((p) => p.id === id)?.name ?? (id.startsWith("name:") ? id.slice(5) : null) : null);
  const clientOf = (id: string | null) => (clients.data ?? []).find((c) => c.id === id);

  // Faixas do topo (como as linhas ENTREGAS / AJUSTES / OFFLINE do Notion).
  const dayDeliveries = (deliveries.data ?? []).filter((d) => deliveryDay(d) === day || (isToday && !d.doneAt && !!deliveryDay(d) && deliveryDay(d)! < day))
    .sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || (deliveryDay(a) ?? "").localeCompare(deliveryDay(b) ?? ""));
  const adjusts = all.filter((t) => isAdjust(t)).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));

  // Colunas por pessoa: tarefas do dia (e atrasadas, se for hoje) + demandas offline atribuídas.
  const work = dayTasks(all, day, isToday);
  const columns = new Map<string, Entry[]>();
  for (const p of team) columns.set(p.id, []);
  for (const t of work) { const k = personOf(t); columns.set(k, [...(columns.get(k) ?? []), { key: `t:${t.id}`, kind: "task", task: t }]); }
  for (const i of offline) { const k = i.ownerId ?? NONE; columns.set(k, [...(columns.get(k) ?? []), { key: `i:${i.id}`, kind: "item", item: i }]); }
  const pos = (e: Entry) => (e.kind === "task" ? e.task.dayPosition ?? 9999 : e.item.position);
  const time = (e: Entry) => (e.kind === "task" ? e.task.time : e.item.time) ?? "99";
  const isDone = (e: Entry) => (e.kind === "task" ? e.task.status === DONE : !!e.item.doneAt);
  for (const [k, list] of columns) columns.set(k, list.sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || pos(a) - pos(b) || time(a).localeCompare(time(b))));
  const cols = [...columns.entries()]
    .filter(([k, list]) => (onlyMe ? k === meId : list.length > 0 || team.some((p) => p.id === k)))
    .sort((a, b) => Number(b[0] === meId) - Number(a[0] === meId) || Number(a[0] === NONE) - Number(b[0] === NONE) || b[1].filter((e) => !isDone(e)).length - a[1].filter((e) => !isDone(e)).length || (nameOf(a[0]) ?? "").localeCompare(nameOf(b[0]) ?? "", "pt-BR"));

  const run = async (fn: () => Promise<unknown>, ok?: string, undo?: () => Promise<unknown>) => {
    try { await fn(); if (ok) toast.success(ok, undo ? { action: { label: "Desfazer", onClick: async () => { await undo(); refresh(); } } } : undefined); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); }
  };
  // Passar adiante: muda o responsável (tarefa ou demanda offline).
  const handoff = (e: Entry, to: string) => {
    const name = to === NONE ? null : nameOf(to);
    if (e.kind === "task") {
      const before = e.task.owner;
      return run(() => patchTask(e.task.id, { owner: name, dayPosition: null }), name ? `Passada para ${name}` : "Sem responsável", () => patchTask(e.task.id, { owner: before }));
    }
    const before = e.item.ownerId;
    const id = to === NONE || to.startsWith("name:") ? null : to;
    return run(() => updateDayItem(e.item.id, { ownerId: id }), name ? `Passada para ${name}` : "Sem responsável", () => updateDayItem(e.item.id, { ownerId: before }));
  };
  const reorder = async (col: string, key: string, beforeKey: string | null) => {
    const list = columns.get(col) ?? [];
    const changes = reorderIds(list.map((e) => e.key), key, beforeKey);
    await run(async () => {
      for (const c of changes) {
        const e = list.find((x) => x.key === c.id) ?? null;
        if (!e || pos(e) === c.position) continue;
        if (e.kind === "task") await patchTask(e.task.id, { dayPosition: c.position }); else await updateDayItem(e.item.id, { position: c.position });
      }
    });
  };
  const entryByKey = (key: string) => { for (const [col, list] of columns) { const e = list.find((x) => x.key === key); if (e) return { col, e }; } return null; };
  const drop = (col: string, beforeKey: string | null) => {
    const key = drag; setDrag(null); setOver(null);
    if (!key) return;
    const found = entryByKey(key);
    if (!found) return;
    if (found.col !== col) void handoff(found.e, col); else void reorder(col, key, beforeKey);
  };
  const toggle = (e: Entry, done: boolean) => e.kind === "task"
    ? run(() => setTaskStatus(e.task.id, done ? DONE : "Iniciada", { from: e.task.status }), done ? `Concluída · ${e.task.title}` : "Reaberta", done ? () => setTaskStatus(e.task.id, e.task.status) : undefined)
    : run(() => updateDayItem(e.item.id, { done }), done ? `Concluída · ${e.item.title}` : "Reaberta");
  const setTime = (e: Entry, v: string) => e.kind === "task" ? run(() => patchTask(e.task.id, { time: v || null })) : run(() => updateDayItem(e.item.id, { time: v || null }));
  const nudge = (col: string, e: Entry, dir: -1 | 1) => {
    const list = columns.get(col) ?? [];
    const i = list.findIndex((x) => x.key === e.key);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    void reorder(col, e.key, dir === -1 ? list[j].key : list[j + 1]?.key ?? null);
  };

  const row = (col: string, e: Entry, i: number, n: number) => {
    const done = isDone(e);
    const title = e.kind === "task" ? e.task.title : e.item.title;
    const late = e.kind === "task" && !!e.task.due && e.task.due < day && !done;
    const sub = e.kind === "task" ? [e.task.brand.name, taskContext(e.task)].filter(Boolean).join(" · ") : "Demanda offline";
    const menu: MenuItem[] = [
      ...(e.kind === "task" ? [{ label: "Abrir", icon: "eye" as const, onSelect: () => setOpen(e.task.id) }] : []),
      { label: "Subir", icon: "chevUp", disabled: i === 0, onSelect: () => nudge(col, e, -1) },
      { label: "Descer", icon: "chevDown", disabled: i === n - 1, onSelect: () => nudge(col, e, 1) },
      "-", { title: "Passar para" },
      ...team.filter((p) => p.id !== col).map((p) => ({ label: p.name, onSelect: () => void handoff(e, p.id) })),
      ...(e.kind === "item" ? ["-" as const, { label: "Excluir demanda", icon: "trash" as const, danger: true, onSelect: () => run(() => deleteDayItem(e.item.id), "Demanda excluída") }] : []),
    ];
    return (
      <li key={e.key} className={`db-row${done ? " done" : ""}${late ? " late" : ""}${e.kind === "item" ? " offline" : ""}${drag === e.key ? " dragging" : ""}`}
        draggable onDragStart={(ev) => { ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", e.key); setDrag(e.key); }} onDragEnd={() => { setDrag(null); setOver(null); }}
        onDragOver={(ev) => { if (drag && drag !== e.key) { ev.preventDefault(); ev.stopPropagation(); setOver(col); } }}
        onDrop={(ev) => { ev.preventDefault(); ev.stopPropagation(); drop(col, e.key); }}>
        <span className="db-grip" aria-hidden="true"><Icon name="grip" size="sm" /></span>
        <Checkbox checked={done} onChange={(v) => toggle(e, v)} label={<span className="e-sr">Concluir {title}</span>} />
        <span className="db-body">
          <button type="button" className="db-main" onClick={() => e.kind === "task" && setOpen(e.task.id)} disabled={e.kind === "item"}>
            <b>{title}</b>
            <small>{sub}{late ? ` · venceu ${ddmm(e.kind === "task" ? e.task.due : null)}` : ""}{e.kind === "task" && isAdjust(e.task) ? " · ajuste" : ""}</small>
          </button>
          <label className="db-when"><input className="db-time" type="time" aria-label={`Horário de ${title}`} value={(e.kind === "task" ? e.task.time : e.item.time)?.slice(0, 5) ?? ""} onChange={(ev) => setTime(e, ev.target.value)} /></label>
        </span>
        <Menu align="right" trigger={({ toggle: t }) => <button type="button" className="db-more" aria-label={`Ações de ${title}`} onClick={t}><Icon name="more" size="sm" /></button>} items={menu} />
      </li>
    );
  };

  const doneCount = [...columns.values()].flat().filter(isDone).length;
  const total = [...columns.values()].flat().length;

  return (
    <div className="db-wrap">
      <div className="db-bar">
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Dia anterior" onClick={() => setDay(shift(day, -1))} />
          <b className="db-day">{isToday ? "Hoje · " : ""}{new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próximo dia" onClick={() => setDay(shift(day, 1))} />
          {!isToday && <button type="button" className="e-link" onClick={() => setDay(today)}>Hoje</button>}
        </div>
        <span className="e-caption tnum">{doneCount} de {total} concluídas · {dayDeliveries.filter((d) => !d.doneAt).length} entregas · {adjusts.length} ajustes · {offline.filter((i) => !i.doneAt).length} offline</span>
        {meId && <button type="button" className={`e-chip${onlyMe ? " on" : ""}`} aria-pressed={onlyMe} onClick={() => setOnlyMe(!onlyMe)}>Só a minha coluna</button>}
      </div>

      <div className="db-lanes">
        <section className="db-lane" style={{ ["--c" as string]: "var(--env-workspace)" }}>
          <header><Icon name="flag" size="sm" /><b>Entregas do dia</b><span className="e-badge glass tnum">{dayDeliveries.length}</span>{leader && <Link to="/workspace/lideranca" search={{ aba: "semana" } as never} className="e-link db-link">Cronograma</Link>}</header>
          {deliveries.isError ? <span className="e-caption">Entregas indisponíveis.</span> : dayDeliveries.length === 0 ? <span className="db-empty">Nenhuma entrega combinada para o dia.</span> : <ul className="db-list">
            {(allDeliveries ? dayDeliveries : dayDeliveries.slice(0, 6)).map((d) => { const c = clientOf(d.brandId); const late = !d.doneAt && deliveryDay(d)! < day; return (
              <li key={d.id} className={`db-row lane${d.doneAt ? " done" : ""}${late ? " late" : ""}`}>
                <Checkbox checked={!!d.doneAt} disabled={!leader} onChange={(v) => run(() => setDeliverableDone(d.id, v), v ? `Entregue · ${d.title}` : "Entrega reaberta")} label={<span className="e-sr">Marcar {d.title} entregue</span>} />
                <ClientLogo name={c?.name ?? "Cliente"} logoUrl={c?.logoUrl} size="sm" />
                <span className="db-main static"><b>{c?.name ?? "Cliente"} · {d.title}</b><small>{nameOf(d.ownerId) ?? "sem responsável"}{late ? ` · era ${ddmm(deliveryDay(d))}` : ""}{!d.agreedAt ? " · a confirmar" : ""}</small></span>
              </li>
            ); })}
            {dayDeliveries.length > 6 && <li><button type="button" className="e-link" onClick={() => setAllDeliveries(!allDeliveries)}>{allDeliveries ? "Mostrar menos" : `Ver todas (${dayDeliveries.length})`}</button></li>}
          </ul>}
        </section>
        <section className="db-lane" style={{ ["--c" as string]: "var(--danger, #dc2626)" }}>
          <header><Icon name="refresh" size="sm" /><b>Ajustes</b><span className="e-badge glass tnum">{adjusts.length}</span></header>
          {adjusts.length === 0 ? <span className="db-empty">Nenhum ajuste pendente.</span> : <ul className="db-list">
            {adjusts.slice(0, compact ? 6 : 50).map((t) => (
              <li key={t.id} className="db-row lane">
                <Checkbox checked={false} onChange={() => toggle({ key: `t:${t.id}`, kind: "task", task: t }, true)} label={<span className="e-sr">Concluir ajuste {t.title}</span>} />
                <button type="button" className="db-main" onClick={() => setOpen(t.id)}><b>{t.title}</b><small>{t.brand.name} · {t.owner ?? "sem responsável"}{t.due ? ` · ${ddmm(t.due)}` : ""}</small></button>
                <StatusMenu task={t} onChanged={refresh} />
              </li>
            ))}
            {compact && adjusts.length > 6 && <li className="e-caption">+{adjusts.length - 6} ajustes</li>}
          </ul>}
        </section>
        <section className="db-lane" style={{ ["--c" as string]: "var(--review-ink, #7c3aed)" }}>
          <header><Icon name="inbox" size="sm" /><b>Demandas offline</b><span className="e-badge glass tnum">{offline.filter((i) => !i.doneAt).length}</span></header>
          {items.isError ? <span className="e-caption">Demandas offline indisponíveis até a atualização do banco ser aplicada.</span> : <>
            <AddOffline team={team} defaultOwner={meId} onAdd={(title, owner, t) => run(() => addDayItem({ day, title, ownerId: owner, time: t }), "Demanda offline criada")} />
            {offline.length === 0 ? <span className="db-empty">O que surgir no dia e não for tarefa de cliente entra aqui.</span> : <ul className="db-list">
              {offline.map((i) => (
                <li key={i.id} className={`db-row lane${i.doneAt ? " done" : ""}`}>
                  <Checkbox checked={!!i.doneAt} onChange={(v) => run(() => updateDayItem(i.id, { done: v }))} label={<span className="e-sr">Concluir {i.title}</span>} />
                  <span className="db-main static"><b>{i.title}</b><small>{nameOf(i.ownerId) ?? "sem responsável"}{i.time ? ` · ${i.time}` : ""}</small></span>
                </li>
              ))}
            </ul>}
          </>}
        </section>
      </div>

      <div className="db-people" role="list" aria-label="Demandas de cada pessoa no dia">
        {cols.map(([col, list]) => (
          <section key={col} role="listitem" className={`db-col${over === col ? " drop" : ""}${col === meId ? " me" : ""}`}
            onDragOver={(ev) => { if (drag) { ev.preventDefault(); setOver(col); } }} onDragLeave={() => setOver((o) => (o === col ? null : o))} onDrop={(ev) => { ev.preventDefault(); drop(col, null); }}>
            <header>{col === NONE ? <Icon name="users" size="sm" /> : <Avatar name={nameOf(col) ?? "?"} size="xs" />}<b className="e-ellipsis">{col === NONE ? "Sem responsável" : nameOf(col)}{col === meId ? " (você)" : ""}</b><span className="e-caption tnum">{list.filter((e) => !isDone(e)).length}/{list.length}</span></header>
            {list.length === 0 ? <span className="db-empty">{drag ? "Solte aqui para passar" : "Livre no dia"}</span> : <ul className="db-list">{list.map((e, i) => row(col, e, i, list.length))}</ul>}
          </section>
        ))}
      </div>
      <p className="e-caption" style={{ margin: 0 }}>Arraste uma demanda para a coluna de outra pessoa para passar a ela, ou para cima/baixo para mudar a ordem. O ⋯ de cada item faz o mesmo pelo teclado.</p>
      <TaskDrawer task={all.find((t) => t.id === open) ?? null} onClose={() => setOpen(null)} onChanged={refresh} />
    </div>
  );
}

function AddOffline({ team, defaultOwner, onAdd }: { team: { id: string; name: string }[]; defaultOwner: string | null; onAdd: (title: string, owner: string | null, time: string | null) => void }) {
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState(defaultOwner && team.some((p) => p.id === defaultOwner) ? defaultOwner : "");
  const [time, setTime] = useState("");
  const submit = () => { if (!title.trim()) return; onAdd(title.trim(), owner || null, time || null); setTitle(""); setTime(""); };
  return (
    <div className="db-add">
      <div className="e-input"><Icon name="plus" size="sm" /><input placeholder="Nova demanda offline" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} aria-label="Nova demanda offline" /></div>
      <Select aria-label="Responsável" value={owner} onChange={setOwner} options={[{ value: "", label: "Sem responsável" }, ...team.map((p) => ({ value: p.id, label: p.name }))]} />
      <input className="db-time" type="time" aria-label="Horário" value={time} onChange={(e) => setTime(e.target.value)} />
      <Button size="sm" variant="secondary" disabled={!title.trim()} onClick={submit}>Adicionar</Button>
    </div>
  );
}

