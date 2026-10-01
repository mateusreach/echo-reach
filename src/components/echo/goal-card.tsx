import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge, Button, ProgressRing } from "./primitives";
import { Checkbox } from "./controls";
import { goalOccurrence, setGoalItem, weeklyProgress, type Goal, type OpsTask } from "@/lib/ops-data";

/** Um único controle de conclusão na Home e na página de metas. */
export function GoalCard({ goal: g, week, tasks, onEdit }: { goal: Goal; week: string; tasks: OpsTask[]; onEdit?: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const p = weeklyProgress(g, week, tasks);
  const o = goalOccurrence(g, week);
  async function change(id: string, done: boolean) {
    setBusy(true);
    try { await setGoalItem(g.id, week, id, done); await qc.invalidateQueries({ queryKey: ["weekly-goals"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível atualizar a meta."); }
    finally { setBusy(false); }
  }
  return <article className={`goal-progress-card e-glass${p.reached ? " reached" : ""}`} aria-busy={busy}>
    <div className="e-row" style={{ gap: 14, alignItems: "center" }}>
      <ProgressRing value={p.percent} size={52} label="" />
      <div className="e-grow"><b>{g.title}</b><div className="e-caption">{g.memberName || "Equipe"} · {g.recurring ? "Semanal" : "Nesta semana"}</div></div>
      <Badge tone={p.reached ? "done" : "glass"}>{p.done}/{p.target}</Badge>
    </div>
    {o?.metric === "manual" && <Button size="sm" variant={p.reached ? "ghost" : "secondary"} icon={p.reached ? "refresh" : "check"} disabled={busy} onClick={() => change("done", !p.reached)}>{p.reached ? "Reabrir meta" : "Marcar como concluída"}</Button>}
    {o?.metric === "checklist" && <div className="goal-checklist">{o.items.map((i) => <Checkbox key={i.id} label={i.title} checked={!!o.completed[i.id]} disabled={busy} onChange={(v) => change(i.id, v)} />)}{!o.items.length && <span className="e-caption">Adicione etapas para acompanhar esta meta.</span>}</div>}
    {!o && <div className="e-caption">Progresso automático por {g.metric === "entregas" ? "entregas" : "tarefas"} concluídas. <Link className="e-link" to="/workspace/demandas">Ver trabalho</Link></div>}
    <div className="e-row between wrap" style={{ gap: 8 }}>
      <span className="e-caption" aria-live="polite">{p.reached ? "Concluída nesta semana" : `${p.percent}% concluído`}{g.reward ? ` · ${g.reward}` : ""}</span>
      {onEdit ? <Button size="sm" variant="ghost" icon="edit" onClick={onEdit}>{o ? "Editar meta" : "Configurar conclusão"}</Button> : <Link to="/workspace/metas" className="e-link">{o ? "Gerenciar" : "Configurar conclusão"}</Link>}
    </div>
  </article>;
}
