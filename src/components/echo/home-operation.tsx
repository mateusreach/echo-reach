import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "./blocks";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Icon } from "./icon";
import { listOpsTasks, listWeeklyGoals, listCalendarLayers, weeklyProgress, weekOf, goalApplies, DONE } from "@/lib/ops-data";
import { today, toISO } from "@/lib/workspace-data";
import { WorkComposer } from "./work-composer";

export function HomeOperation() {
  const [selected, setSelected] = useState(toISO(today()));
  const [creating, setCreating] = useState(false);
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks });
  const goals = useQuery({ queryKey: ["weekly-goals"], queryFn: listWeeklyGoals });
  const calendar = useQuery({ queryKey: ["calendar-layers"], queryFn: listCalendarLayers });
  const [month, setMonth] = useState(() => new Date(today().getFullYear(), today().getMonth(), 1));
  if (tasks.isLoading || goals.isLoading) return <Skeleton h={260} r={24} />;
  if (tasks.isError || goals.isError || calendar.isError) return <EmptyState kind="error" title="Não foi possível carregar a operação" actions={<Button onClick={() => { tasks.refetch(); goals.refetch(); calendar.refetch(); }}>Tentar novamente</Button>} />;
  const all = tasks.data ?? [];
  const open = all.filter((t) => t.status !== DONE);
  const week = weekOf(today());
  const activeGoals = (goals.data ?? []).filter((g) => goalApplies(g, week));
  const dayTasks = open.filter((t) => t.due === selected);
  const events = (calendar.data ?? []).filter((e) => e.date === selected);
  const offset = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const owners = [...new Set(open.map((t) => t.owner || "Sem responsável"))].map((name) => ({ name, tasks: open.filter((t) => (t.owner || "Sem responsável") === name) })).sort((a, b) => b.tasks.length - a.tasks.length);
  const link = (to: string, text: string) => <Link to={to as never} className="e-link">{text} <Icon name="arrowRight" size="sm" /></Link>;
  return <div className="home-operation">
    <Panel title="Agenda rápida" icon="calendar" action={link("/workspace/cronograma", "Abrir agenda")}>
      <div className="home-agenda">
        <div>
          <div className="e-row between"><Button variant="ghost" size="sm" icon="chevLeft" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} /><b>{month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b><Button variant="ghost" size="sm" icon="chevRight" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} /></div>
          <div className="mini-calendar">{["S", "T", "Q", "Q", "S", "S", "D"].map((w, i) => <span key={`w${i}`} className="e-caption">{w}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`blank${i}`} />)}{Array.from({ length: days }, (_, i) => { const date = toISO(new Date(month.getFullYear(), month.getMonth(), i + 1)); const count = open.filter((t) => t.due === date).length + (calendar.data ?? []).filter((e) => e.date === date).length; return <button type="button" key={date} aria-pressed={selected === date} aria-label={`${i + 1}, ${count} compromissos`} className={selected === date ? "on" : ""} onClick={() => setSelected(date)}>{i + 1}{count > 0 && <i />}</button>; })}</div>
        </div>
        <div className="stack" style={{ gap: 8 }}><span className="e-label">{new Date(`${selected}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}</span>{dayTasks.slice(0, 4).map((t) => <Link key={t.id} to={`/workspace/cliente/${t.brand.slug}` as never} className="compact-work"><b>{t.title}</b><small>{t.brand.name} · {t.owner || "Atribuir responsável"}</small></Link>)}{events.slice(0, 3).map((e) => <div key={e.id} className="compact-work"><b>{e.title}</b><small>{e.brand.name} · {e.kind}</small></div>)}{!dayTasks.length && !events.length && <span className="e-caption">Sem compromissos neste dia.</span>}<Button size="sm" variant="secondary" icon="plus" onClick={() => setCreating(true)}>Adicionar trabalho</Button></div>
      </div>
    </Panel>
    <Panel title="Metas da semana" icon="flag" action={link("/workspace/metas", "Gerenciar")}>
      {activeGoals.length ? activeGoals.slice(0, 4).map((g) => { const p = weeklyProgress(g, week, all); return <div key={g.id} className="compact-goal"><div className="e-row between"><b>{g.title}</b><Badge tone={p.reached ? "done" : "glass"}>{p.done}/{p.target}</Badge></div><div className="e-bar"><i style={{ width: `${p.percent}%`, background: "var(--env-workspace)" }} /></div><small className="e-caption">{g.memberName || "Equipe"}{g.reward ? ` · ${g.reward}` : ""}</small></div>; }) : <EmptyState compact title="Defina as metas desta semana" icon="flag" actions={link("/workspace/metas", "Criar meta")} />}
    </Panel>
    <Panel title="Onde a equipe está trabalhando" icon="users" action={link("/agencia/equipe", "Ver equipe")}>
      {owners.slice(0, 6).map((o) => <Link key={o.name} to="/workspace/demandas" className="compact-work"><div className="e-row between"><b>{o.name}</b><Badge tone="glass">{o.tasks.length} tarefas</Badge></div><small>{[...new Set(o.tasks.map((t) => t.brand.name))].slice(0, 3).join(" · ")}{o.tasks.some((t) => t.due && t.due < toISO(today())) ? " · prazo vencido" : ""}</small></Link>)}{!owners.length && <EmptyState compact title="Nenhuma tarefa aberta" icon="checkCircle" />}
    </Panel>
    <WorkComposer open={creating} onClose={() => setCreating(false)} date={selected} />
  </div>;
}
