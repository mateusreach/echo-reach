import { GoalCard } from "@/components/echo/goal-card";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, EmptyState, ProgressRing, Skeleton } from "@/components/echo/primitives";
import { Field, Segmented, Select, Switch } from "@/components/echo/controls";
import { Drawer } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { PeriodNavigator } from "@/components/echo/operations";
import { addDays, toISO } from "@/lib/workspace-data";
import { DONE, goalApplies, listOpsTasks, listWeeklyGoals, removeWeeklyGoal, saveWeeklyGoal, weekOf, weeklyProgress, type Goal } from "@/lib/ops-data";
import { listPickable } from "@/lib/team-data";
import { listPortfolio } from "@/lib/clients-data";

export const Route = createFileRoute("/workspace/metas")({
  head: () => ({ meta: [{ title: "Metas · Workspace · Echo" }, { name: "description", content: "Metas semanais da equipe e o que foi concluído." }] }),
  component: Goals,
});

const shiftWeek = (w: string, n: number) => toISO(addDays(new Date(`${w}T00:00:00`), n * 7));
const fmt = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");

function Goals() {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [week, setWeek] = useState(weekOf());
  const [edit, setEdit] = useState<(Omit<Goal, "id"> & { id?: string }) | null>(null);
  useEffect(() => setReady(true), []);
  const goals = useQuery({ queryKey: ["weekly-goals"], queryFn: listWeeklyGoals, enabled: ready });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const refresh = () => qc.invalidateQueries({ queryKey: ["weekly-goals"] });
  if (!ready || goals.isLoading || tasks.isLoading) return <div className="stack-lg"><Skeleton h={56} r={18} /><div className="obj-grid">{[0, 1, 2].map((i) => <Skeleton key={i} h={180} r={22} />)}</div></div>;
  if (goals.isError || tasks.isError) return <EmptyState kind="error" title="Não foi possível carregar as metas" actions={<Button onClick={() => { goals.refetch(); tasks.refetch(); }}>Tentar novamente</Button>} />;
  const list = (goals.data ?? []).filter((g) => goalApplies(g, week));
  const end = shiftWeek(week, 1);
  const doneWeek = (tasks.data ?? []).filter((t) => t.status === DONE && t.completedAt && t.completedAt.slice(0, 10) >= week && t.completedAt.slice(0, 10) < end);
  const byPerson = new Map<string, number>();
  for (const t of doneWeek) byPerson.set(t.owner ?? "Sem responsável", (byPerson.get(t.owner ?? "Sem responsável") ?? 0) + 1);
  const max = Math.max(1, ...byPerson.values());
  const current = week === weekOf();

  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 10 }}>
        <PeriodNavigator unit="semana" label={`${fmt(week)} – ${fmt(toISO(addDays(new Date(`${week}T00:00:00`), 6)))}`} onPrevious={() => setWeek(shiftWeek(week, -1))} onNext={() => setWeek(shiftWeek(week, 1))} onToday={() => setWeek(weekOf())} current={current} />
        <Button icon="plus" onClick={() => setEdit({ title: "", scope: "geral", metric: "manual", checklist: [], taskTitle: null, memberName: null, brandId: null, target: 1, weekStart: week, recurring: true, reward: null })}>Nova meta</Button>
      </div>
      {list.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="target" title="Nenhuma meta nesta semana" text="Metas recorrentes aparecem em todas as semanas a partir da inicial." /></div> : (
        <div className="obj-grid">
          {list.map((g) => <GoalCard key={g.id} goal={g} week={week} tasks={tasks.data ?? []} onEdit={() => setEdit({ ...g })} />)}
        </div>
      )}
      <section className="now-panel e-glass" style={{ ["--c" as string]: "var(--env-workspace)" }}>
        <header><span className="now-ic"><Icon name="checks" size="sm" /></span><h3>Concluído na semana</h3><span className="e-badge glass tnum">{doneWeek.length}</span></header>
        <div className="now-body stack" style={{ gap: 6 }}>
          {byPerson.size === 0 ? <EmptyState compact icon="checks" title="Nada concluído nesta semana ainda" /> : [...byPerson.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).map(([name, n]) => (
            <div key={name} className="week-row"><Avatar name={name} size="xs" /><span className="e-ellipsis">{name}</span><span className="week-bar"><i style={{ width: `${(n / max) * 100}%` }} /></span><b className="tnum">{n}</b></div>
          ))}
          <span className="e-caption">Em ordem alfabética: o objetivo é acompanhar o ritmo, não comparar pessoas.</span>
        </div>
      </section>
      <GoalDrawer goal={edit} onClose={() => setEdit(null)} onDone={refresh} />
    </div>
  );
}

function GoalDrawer({ goal, onClose, onDone }: { goal: (Omit<Goal, "id"> & { id?: string }) | null; onClose: () => void; onDone: () => void }) {
  const [g, setG] = useState(goal);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: !!goal });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: !!goal });
  useEffect(() => { setG(goal); setError(""); }, [goal]);
  if (!g) return <Drawer open={false} onClose={onClose} title="" />;
  return (
    <Drawer open={!!goal} onClose={onClose} eyebrow="Meta semanal" title={g.id ? g.title : "Nova meta"}
      footer={<>{g.id && <Button variant="ghost" icon="trash" onClick={async () => { try { await removeWeeklyGoal(g.id!); toast.success("Meta removida"); onDone(); onClose(); } catch { setError("Não foi possível remover a meta."); } }}>Remover</Button>}<span style={{ flex: 1 }} /><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button icon="check" loading={saving} disabled={!g.title.trim() || (g.metric === "checklist" && (!(g.checklist?.length) || g.checklist.some(i => !i.title.trim()))) || (g.scope === "tarefa" && !g.taskTitle?.trim())} onClick={async () => {
        setSaving(true); setError("");
        try { await saveWeeklyGoal({ ...g, title: g.title.trim(), target: g.metric === "manual" ? 1 : g.metric === "checklist" ? g.checklist!.length : g.target }); toast.success("Meta salva"); onDone(); onClose(); }
        catch (e) { setError(e instanceof Error ? e.message : "Não foi possível salvar. Confira se a atualização de metas foi aplicada no banco."); }
        finally { setSaving(false); }
      }}>Salvar</Button></>}>
      <Field label="Meta" autoFocus value={g.title} placeholder="Ex.: Artes sem atraso" onChange={(e) => setG({ ...g, title: e.target.value })} />
      {error && <p role="alert" className="e-help error">{error}</p>}
      <Select label="Como concluir esta meta" value={g.metric} onChange={(v) => setG({ ...g, metric: v as Goal["metric"], scope: "geral", taskTitle: null })} options={[{ value: "manual", label: "Marcar como concluída" }, { value: "checklist", label: "Checklist de etapas" }, { value: "tarefas", label: "Contar tarefas concluídas" }, { value: "entregas", label: "Contar entregas concluídas" }]} />
      {g.id && <p className="e-caption">Semanas com etapas já marcadas preservam seu histórico. A nova configuração vale nas semanas ainda não iniciadas.</p>}
      {g.metric === "checklist" && <div className="stack" style={{ gap: 10 }}>
        {(g.checklist ?? []).map((item, i) => <div className="e-row" key={item.id} style={{ gap: 8 }}><div className="e-grow"><Field label={`Etapa ${i + 1}`} value={item.title} onChange={(e) => setG({ ...g, checklist: g.checklist!.map(x => x.id === item.id ? { ...x, title: e.target.value } : x) })} /></div><Button size="sm" variant="ghost" icon="trash" aria-label={`Remover etapa ${i + 1}`} onClick={() => setG({ ...g, checklist: g.checklist!.filter(x => x.id !== item.id) })} /></div>)}
        <Button variant="secondary" size="sm" icon="plus" onClick={() => setG({ ...g, checklist: [...g.checklist ?? [], { id: crypto.randomUUID(), title: "" }] })}>Adicionar etapa</Button>
      </div>}
      {(g.metric === "tarefas" || g.metric === "entregas") && <>
        <Field label="Alvo na semana" type="number" value={g.target} onChange={(e) => setG({ ...g, target: Math.max(1, Number(e.target.value) || 1) })} />
        {g.metric === "tarefas" && <Field label="Título das tarefas (opcional)" value={g.taskTitle ?? ""} help="Vazio conta todas; preenchido conta títulos que começam com este texto." onChange={(e) => setG({ ...g, taskTitle: e.target.value || null, scope: e.target.value ? "tarefa" : "geral" })} />}
      </>}
      <div className="grid-2" style={{ gap: 12 }}>
        <Select label="Pessoa" value={g.memberName ?? ""} placeholder="Toda a equipe" onChange={(v) => setG({ ...g, memberName: v || null })} options={[{ value: "", label: "Toda a equipe" }, ...(people.data ?? []).map((p) => ({ value: p.name, label: p.name }))]} />
        <Select label="Cliente" value={g.brandId ?? ""} placeholder="Todos" onChange={(v) => setG({ ...g, brandId: v || null })} options={[{ value: "", label: "Todos os clientes" }, ...(clients.data ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
      </div>
      <Field label="Benefício ao bater a meta" optional value={g.reward ?? ""} placeholder="Ex.: Sexta à tarde livre" onChange={(e) => setG({ ...g, reward: e.target.value || null })} />
      <Switch checked={g.recurring} onChange={(v) => setG({ ...g, recurring: v })} label={<span><b>Repetir toda semana</b><br /><span className="e-caption">A partir da semana de {fmt(g.weekStart)}.</span></span>} />
    </Drawer>
  );
}
