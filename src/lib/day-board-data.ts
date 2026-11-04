// ---------------------------------------------------------------------------
// Echo · Quadro do dia: o que a equipe organizava no Notion, dentro do Workspace.
// Entregas (liderança), ajustes, demandas offline (tarefas com offline = true) e a coluna
// de cada pessoa, com check ao concluir e passagem de responsável. Regras puras, testadas.
// ---------------------------------------------------------------------------
import { DONE, type OpsTask } from "./ops-data";

// ----- Regras do quadro (puras, testadas) ----------------------------------------------------

/** Ajuste = a peça voltou da avaliação (interna ou do cliente) e precisa ser refeita. */
export const isAdjust = (t: Pick<OpsTask, "status">) => t.status === "Ajuste";

/**
 * Tarefas do período (um dia ou uma semana): prazo dentro do período; se o período inclui hoje,
 * também as atrasadas e os ajustes; e as concluídas dentro do período (aparecem riscadas).
 * Ordem: a que a pessoa arrumou (arrastando); depois prazo; depois horário.
 */
export function rangeTasks(tasks: OpsTask[], from: string, to: string, today: string) {
  const live = from <= today && today <= to;
  return tasks.filter((t) => t.status === DONE
    ? (t.completedAt ?? "").slice(0, 10) >= from && (t.completedAt ?? "").slice(0, 10) <= to
    : (live && isAdjust(t)) || (!!t.due && ((t.due >= from && t.due <= to) || (live && t.due < today))))
    .sort((a, b) => (a.dayPosition ?? 9999) - (b.dayPosition ?? 9999) || (a.due ?? "9999").localeCompare(b.due ?? "9999") || (a.time ?? "99").localeCompare(b.time ?? "99") || a.title.localeCompare(b.title, "pt-BR"));
}
/** Compatível com o quadro de um dia. */
export const dayTasks = (tasks: OpsTask[], day: string, isToday: boolean) => rangeTasks(tasks, day, day, isToday ? day : "0000-00-00");

/** Como o prazo é dito no quadro: "vence hoje", "venceu 22/10", "vence qui 06/11". */
export function dueLabel(due: string | null | undefined, today: string) {
  if (!due) return "sem prazo";
  const dm = `${due.slice(8, 10)}/${due.slice(5, 7)}`;
  if (due === today) return "vence hoje";
  if (due < today) return `atrasada · venceu ${dm}`;
  const wd = new Date(`${due}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return `vence ${wd} ${dm}`;
}

/** Nova ordem depois de soltar `id` antes de `beforeId` (null = no fim). Devolve só o que mudou. */
export function reorderIds(ids: string[], id: string, beforeId: string | null): { id: string; position: number }[] {
  const rest = ids.filter((x) => x !== id);
  const at = beforeId ? rest.indexOf(beforeId) : rest.length;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest.map((x, position) => ({ id: x, position }));
}
