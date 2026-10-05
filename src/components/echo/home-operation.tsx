import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "./blocks";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Icon } from "./icon";
import { listOpsTasks, listWeeklyGoals, listCalendarLayers, weeklyProgress, weekOf, goalApplies, DONE } from "@/lib/ops-data";
import { today, toISO } from "@/lib/workspace-data";
import { useAccess } from "./session";
import { GoalCard } from "./goal-card";
import { Segmented } from "./controls";
import type { OpsTask } from "@/lib/ops-data";

export function HomeOperation() {
  const { session } = useAccess();
  const [selected, setSelected] = useState(toISO(today()));
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const goals = useQuery({ queryKey: ["weekly-goals"], queryFn: listWeeklyGoals });
  const calendar = useQuery({ queryKey: ["calendar-layers"], queryFn: listCalendarLayers });
  const [month, setMonth] = useState(() => new Date(today().getFullYear(), today().getMonth(), 1));
  if (tasks.isLoading || goals.isLoading) return <Skeleton h={260} r={24} />;
  if (tasks.isError || goals.isError || calendar.isError) return <EmptyState kind="error" title="Não foi possível carregar a operação" actions={<Button onClick={() => { tasks.refetch(); goals.refetch(); calendar.refetch(); }}>Tentar novamente</Button>} />;
  const all = tasks.data ?? [];
  const open = all.filter((t) => t.status !== DONE && (session?.isAdmin || t.owner === session?.name));
  const week = weekOf(today());
  const activeGoals = (goals.data ?? []).filter((g) => goalApplies(g, week)).sort((a, b) => Number(["manual", "checklist"].includes(b.metric)) - Number(["manual", "checklist"].includes(a.metric)));
  const dayTasks = open.filter((t) => t.due === selected);
  const events = (calendar.data ?? []).filter((e) => e.date === selected);
  const offset = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const link = (to: string, text: string) => <Link to={to as never} className="e-link">{text} <Icon name="arrowRight" size="sm" /></Link>;
  return <div className="home-operation">
    <Panel title="Agenda rápida" icon="calendar" action={link("/workspace/agenda", "Abrir agenda")}>
      <div className="home-agenda">
        <div>
          <div className="e-row between"><Button variant="ghost" size="sm" icon="chevLeft" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} /><b>{month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b><Button variant="ghost" size="sm" icon="chevRight" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} /></div>
          <div className="mini-calendar">{["S", "T", "Q", "Q", "S", "S", "D"].map((w, i) => <span key={`w${i}`} className="e-caption">{w}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`blank${i}`} />)}{Array.from({ length: days }, (_, i) => { const date = toISO(new Date(month.getFullYear(), month.getMonth(), i + 1)); const count = open.filter((t) => t.due === date).length + (calendar.data ?? []).filter((e) => e.date === date).length; return <button type="button" key={date} aria-pressed={selected === date} aria-label={`${i + 1}, ${count} compromissos`} className={selected === date ? "on" : ""} onClick={() => setSelected(date)}>{i + 1}{count > 0 && <i />}</button>; })}</div>
        </div>
        <div className="stack" style={{ gap: 8 }}><span className="e-label">{new Date(`${selected}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}</span>{dayTasks.slice(0, 4).map((t) => <Link key={t.id} to={`/workspace/cliente/${t.brand.slug}` as never} className="compact-work"><b>{t.title}</b><small>{t.brand.name} · {t.owner || "Atribuir responsável"}</small></Link>)}{events.slice(0, 3).map((e) => <div key={e.id} className="compact-work"><b>{e.title}</b><small>{e.brand.name} · {e.kind}</small></div>)}{!dayTasks.length && !events.length && <span className="e-caption">Sem compromissos neste dia.</span>}{link("/workspace/demandas", "Abrir minhas tarefas")}</div>
      </div>
    </Panel>
    <Panel title="Metas da semana" icon="flag" action={link("/workspace/metas", "Gerenciar")}>
      {activeGoals.length ? activeGoals.slice(0, 4).map((g) => <GoalCard key={g.id} goal={g} week={week} tasks={all} />) : <EmptyState compact title="Defina as metas desta semana" icon="flag" actions={link("/workspace/metas", "Criar meta")} />}
    </Panel>
    {session?.isAdmin && <TeamNow open={open} />}
  </div>;
}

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
