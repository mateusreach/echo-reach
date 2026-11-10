import { MyPanel } from "./my-panel";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "./blocks";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Icon } from "./icon";
import { listOpsTasks, listWeeklyGoals, listCalendarLayers, weeklyProgress, weekOf, goalApplies, DONE, taskContext } from "@/lib/ops-data";
import { addDays, today, toISO } from "@/lib/workspace-data";
import { useAgendaExtras } from "@/lib/agenda-data";
import { useAccess } from "./session";
import { GoalCard } from "./goal-card";
import { Segmented } from "./controls";
import { StatusMenu } from "./task-drawer";
import type { OpsTask } from "@/lib/ops-data";

export function HomeOperation() {
  const { session } = useAccess();
  const [selected, setSelected] = useState(toISO(today()));
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const goals = useQuery({ queryKey: ["weekly-goals"], queryFn: listWeeklyGoals });
  const calendar = useQuery({ queryKey: ["calendar-layers"], queryFn: listCalendarLayers });
  const [weekStart, setWeekStart] = useState(() => mondayOf(today()));
  const extras = useAgendaExtras(toISO(weekStart), toISO(addDays(weekStart, 6)), session?.userId);
  if (tasks.isLoading || goals.isLoading) return <Skeleton h={260} r={24} />;
  if (tasks.isError || goals.isError || calendar.isError) return <EmptyState kind="error" title="Não foi possível carregar a operação" actions={<Button onClick={() => { tasks.refetch(); goals.refetch(); calendar.refetch(); }}>Tentar novamente</Button>} />;
  const all = tasks.data ?? [];
  // Minhas: por id (ou nome, nas antigas) e também as que divido com outra pessoa.
  const isMine = (t: OpsTask) => (t.ownerId ? t.ownerId === session?.userId : !!t.owner && t.owner === session?.name) || (!!session?.userId && !!t.coOwnerIds?.includes(session.userId));
  const mine = all.filter((t) => t.status !== DONE && isMine(t));
  const open = all.filter((t) => t.status !== DONE && (session?.isAdmin || t.owner === session?.name));
  const week = weekOf(today());
  const activeGoals = (goals.data ?? []).filter((g) => goalApplies(g, week)).sort((a, b) => Number(["manual", "checklist"].includes(b.metric)) - Number(["manual", "checklist"].includes(a.metric)));
  const todayISO = toISO(today());
  // A agenda é pessoal: o que está comigo no dia escolhido (e, hoje, o que ficou atrasado).
  const dayTasks = mine.filter((t) => t.due === selected);
  const late = selected === todayISO ? mine.filter((t) => !!t.due && t.due < todayISO) : [];
  const events = (calendar.data ?? []).filter((e) => e.date === selected);
  const dayExtras = extras.events.filter((e) => e.date === selected).sort((a, b) => (a.time ?? "00").localeCompare(b.time ?? "00"));
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return toISO(d); });
  const shift = (n: number) => { const d = new Date(weekStart); d.setDate(d.getDate() + n * 7); setWeekStart(d); };
  const link = (to: string, text: string) => <Link to={to as never} className="e-link">{text} <Icon name="arrowRight" size="sm" /></Link>;
  const refresh = () => { void tasks.refetch(); };
  const row = (t: OpsTask, overdue?: boolean) => (
    <div key={t.id} className={`agenda-work${overdue ? " late" : ""}`}>
      <Link to={`/workspace/cliente/${t.brand.slug}` as never} className="agenda-work-main"><b>{t.title}</b><small>{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}{overdue && t.due ? ` · venceu ${new Date(`${t.due}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}` : ""}</small></Link>
      <StatusMenu task={t} onChanged={refresh} />
    </div>
  );
  return <div className="home-operation">
    <div className="home-operation-main">
      <Panel title="Minha agenda" icon="calendar" count={dayTasks.length + late.length || undefined} action={link("/workspace/agenda", "Agenda completa")} className="home-agenda-panel">
        <div className="agenda-week" role="group" aria-label="Escolher dia">
          <Button variant="ghost" size="sm" icon="chevLeft" aria-label="Semana anterior" onClick={() => shift(-1)} />
          {days.map((date) => { const d = new Date(`${date}T12:00:00`); const count = mine.filter((t) => t.due === date).length + (calendar.data ?? []).filter((e) => e.date === date).length + extras.events.filter((e) => e.date === date).length; return (
            <button type="button" key={date} aria-pressed={selected === date} className={`agenda-day${selected === date ? " on" : ""}${date === todayISO ? " today" : ""}`} onClick={() => setSelected(date)}>
              <small>{d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</small><b>{d.getDate()}</b>{count > 0 && <i aria-label={`${count} compromissos`} />}
            </button>); })}
          <Button variant="ghost" size="sm" icon="chevRight" aria-label="Próxima semana" onClick={() => shift(1)} />
        </div>
        <div className="e-row between" style={{ marginTop: 12 }}>
          <span className="e-label">{selected === todayISO ? "Hoje · " : ""}{new Date(`${selected}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</span>
          {selected !== todayISO && <button type="button" className="e-link" onClick={() => { setSelected(todayISO); setWeekStart(mondayOf(today())); }}>Voltar para hoje</button>}
        </div>
        <div className="agenda-list">
          {late.length > 0 && <><span className="e-caption agenda-group">Atrasadas · {late.length}</span>{late.map((t) => row(t, true))}</>}
          {dayTasks.length > 0 && late.length > 0 && <span className="e-caption agenda-group">Para este dia</span>}
          {dayTasks.map((t) => row(t))}
          {dayExtras.map((e) => <div key={e.id} className={`agenda-work extra ${e.kind}`}><Icon name={e.kind === "google" ? "calendar" : e.kind === "avaliacao" ? "eye" : e.kind === "entrega" ? "target" : "refresh"} size="sm" /><span className="agenda-work-main"><b>{e.time ? `${e.time}${e.endTime ? `–${e.endTime}` : ""} · ` : ""}{e.title}</b><small>{e.kind === "google" ? "Google Agenda" : e.kind === "avaliacao" ? "Avaliação interna" : e.kind === "entrega" ? "Entrega ao cliente (você responde)" : "Rotina da equipe"}{e.detail ? ` · ${e.detail}` : ""}</small></span></div>)}
          {events.map((e) => <div key={e.id} className="agenda-work event"><span className="agenda-work-main"><b>{e.title}</b><small>{e.brand.name} · {e.kind}</small></span></div>)}
          {!dayTasks.length && !events.length && !late.length && !dayExtras.length && <EmptyState compact icon="checkCircle" title="Nada com você neste dia" text="Escolha outro dia na semana ou abra suas tarefas." />}
        </div>
        <Link to={"/workspace/agenda" as never} search={{ view: "lista" } as never} className="e-link">Abrir minhas tarefas ({mine.filter((t) => !!t.due && t.due <= todayISO).length} até hoje) <Icon name="arrowRight" size="sm" /></Link>
      </Panel>
      {session?.isAdmin && <TeamNow open={open} />}
    </div>
    <aside className="home-operation-sidebar" aria-label="Painel e metas">
      <MyPanel page="inicio" compact />
      <Panel title="Metas da semana" icon="flag" action={link("/workspace/metas", "Gerenciar")}>
        {activeGoals.length ? activeGoals.slice(0, 4).map((g) => <GoalCard key={g.id} goal={g} week={week} tasks={all} />) : <EmptyState compact title="Defina as metas desta semana" icon="flag" actions={link("/workspace/metas", "Criar meta")} />}
      </Panel>
    </aside>
  </div>;
}

function mondayOf(d: Date) { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }

/** Onde a equipe está trabalhando: por padrão só as demandas do dia; escolha outra data ou veja tudo. */
function TeamNow({ open }: { open: OpsTask[] }) {
  const todayISO = toISO(today());
  const [scope, setScope] = useState<"dia" | "tudo">("dia");
  const [date, setDate] = useState(todayISO);
  const [expanded, setExpanded] = useState<string | null>(null);
  const list = scope === "tudo" ? open : open.filter((t) => t.due === date || (date === todayISO && !!t.due && t.due < todayISO));
  const owners = [...new Set(list.map((t) => t.owner || "Sem responsável"))].map((name) => ({ name, tasks: list.filter((t) => (t.owner || "Sem responsável") === name) })).sort((a, b) => b.tasks.length - a.tasks.length);
  const ddmm = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "sem prazo");
  return <Panel title="Onde a equipe está trabalhando" icon="users" action={<Link to="/workspace/rotinas" className="e-link">Ver mais <Icon name="arrowRight" size="sm" /></Link>}>
    <div className="team-scope">
      <Segmented label="Mostrar" value={scope} onChange={setScope} items={[{ value: "dia", label: "Do dia" }, { value: "tudo", label: "Tudo" }]} />
      {scope === "dia" && <input type="date" className="e-input" aria-label="Escolher data" value={date} onChange={(e) => setDate(e.target.value || todayISO)} style={{ width: "auto", padding: "6px 10px", borderRadius: 999 }} />}
    </div>
    {owners.slice(0, scope === "tudo" ? 20 : 8).map((o) => {
      const isOpen = expanded === o.name;
      return <div key={o.name}>
        <button type="button" className="compact-work" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : o.name)} style={{ width: "100%", textAlign: "left", border: 0, background: "transparent", cursor: "pointer" }}>
          <div className="e-row between"><b>{o.name}</b><span className="e-row" style={{ gap: 6 }}><Badge tone="glass">{o.tasks.length} {o.tasks.length === 1 ? "tarefa" : "tarefas"}</Badge><Icon name={isOpen ? "chevUp" : "chevDown"} size="sm" /></span></div>
          <small>{[...new Set(o.tasks.map((t) => t.brand.name))].slice(0, 3).join(" · ")}{o.tasks.some((t) => t.due && t.due < todayISO) ? " · prazo vencido" : ""}</small>
        </button>
        {isOpen && <div className="team-person-tasks">
          {o.tasks.slice().sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9")).map((t) => <Link key={t.id} to={`/workspace/cliente/${t.brand.slug}` as never} className="compact-work"><b>{t.title}</b><small>{t.brand.name} · {t.status} · <span className={t.due && t.due < todayISO ? "late" : ""}>{ddmm(t.due)}</span></small></Link>)}
        </div>}
      </div>;
    })}
    {!owners.length && <EmptyState compact title={scope === "dia" ? "Nenhuma demanda neste dia" : "Nenhuma tarefa aberta"} icon="checkCircle" />}
  </Panel>;
}
