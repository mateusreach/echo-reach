// ---------------------------------------------------------------------------
// Echo · Quadro do dia: o que a equipe organizava no Notion, dentro do Workspace.
// Entregas do dia (liderança), ajustes, demandas offline e a coluna de cada pessoa,
// com check ao concluir e passagem de responsável.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { myOrganizationId } from "./agency-data";
import { DONE, type OpsTask } from "./ops-data";

const db = supabase as any;

export type DayItem = { id: string; day: string; title: string; ownerId: string | null; brandId: string | null; time: string | null; position: number; doneAt: string | null };

let demoItems: DayItem[] | null = null;
const demoSeed = (day: string): DayItem[] => (demoItems ??= [
  { id: "di1", day, title: "Confirmar gravação com o cliente", ownerId: "u-rafael", brandId: null, time: "10:00", position: 0, doneAt: null },
  { id: "di2", day, title: "Feedback da equipe", ownerId: null, brandId: null, time: null, position: 1, doneAt: null },
  { id: "di3", day, title: "Organizar o PC da edição", ownerId: "u-helena", brandId: null, time: null, position: 2, doneAt: new Date().toISOString() },
]);

const rowOf = (r: any): DayItem => ({ id: r.id, day: r.day, title: r.title, ownerId: r.owner_id, brandId: r.brand_id, time: r.event_time ? String(r.event_time).slice(0, 5) : null, position: r.position ?? 0, doneAt: r.done_at });

export async function listDayItems(day: string): Promise<DayItem[]> {
  if (isDemoMode()) return structuredClone(demoSeed(day).filter((i) => i.day === day));
  const { data, error } = await db.from("team_day_items").select("*").eq("day", day).order("position").order("created_at");
  if (error) throw error;
  return (data ?? []).map(rowOf);
}

export async function addDayItem(input: { day: string; title: string; ownerId: string | null; time?: string | null }) {
  const title = input.title.trim();
  if (!title) throw new Error("Descreva a demanda.");
  if (isDemoMode()) { const list = demoSeed(input.day); list.push({ id: crypto.randomUUID(), day: input.day, title, ownerId: input.ownerId, brandId: null, time: input.time ?? null, position: list.length, doneAt: null }); return; }
  const organization_id = await myOrganizationId();
  if (!organization_id) throw new Error("Sua conta não está ligada a uma agência.");
  const { error } = await db.from("team_day_items").insert({ organization_id, day: input.day, title, owner_id: input.ownerId, event_time: input.time || null, position: 999 });
  if (error) throw error;
}

export async function updateDayItem(id: string, patch: { title?: string; ownerId?: string | null; time?: string | null; done?: boolean; position?: number; day?: string }) {
  if (isDemoMode()) {
    const i = demoItems?.find((x) => x.id === id);
    if (!i) return;
    if (patch.title !== undefined) i.title = patch.title;
    if ("ownerId" in patch) i.ownerId = patch.ownerId ?? null;
    if ("time" in patch) i.time = patch.time ?? null;
    if (patch.done !== undefined) i.doneAt = patch.done ? new Date().toISOString() : null;
    if (patch.position !== undefined) i.position = patch.position;
    if (patch.day) i.day = patch.day;
    return;
  }
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if ("ownerId" in patch) row.owner_id = patch.ownerId ?? null;
  if ("time" in patch) row.event_time = patch.time || null;
  if (patch.position !== undefined) row.position = patch.position;
  if (patch.day) row.day = patch.day;
  if (patch.done !== undefined) {
    const { data: auth } = await supabase.auth.getUser();
    row.done_at = patch.done ? new Date().toISOString() : null;
    row.done_by = patch.done ? auth.user?.id ?? null : null;
  }
  const { error } = await db.from("team_day_items").update(row).eq("id", id);
  if (error) throw error;
}

export async function deleteDayItem(id: string) {
  if (isDemoMode()) { demoItems = (demoItems ?? []).filter((x) => x.id !== id); return; }
  const { error } = await db.from("team_day_items").delete().eq("id", id);
  if (error) throw error;
}

// ----- Regras do quadro (puras, testadas) ----------------------------------------------------

/** Ajuste = a peça voltou da avaliação (interna ou do cliente) e precisa ser refeita. */
export const isAdjust = (t: Pick<OpsTask, "status">) => t.status === "Ajuste";

/**
 * Tarefas da coluna de uma pessoa no dia: as com prazo no dia, as atrasadas e os ajustes dela,
 * e as concluídas naquele dia (aparecem riscadas).
 * Ordem: a que a pessoa arrumou (arrastando); depois horário; depois as atrasadas primeiro.
 */
export function dayTasks(tasks: OpsTask[], day: string, isToday: boolean) {
  return tasks.filter((t) => t.status === DONE
    // Concluídas no dia continuam riscadas na coluna (como no Notion).
    ? (t.completedAt ?? "").slice(0, 10) === day
    : (isToday && isAdjust(t)) || (!!t.due && (t.due === day || (isToday && t.due < day))))
    .sort((a, b) => (a.dayPosition ?? 9999) - (b.dayPosition ?? 9999) || (a.time ?? "99").localeCompare(b.time ?? "99") || (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title, "pt-BR"));
}

/** Nova ordem depois de soltar `id` antes de `beforeId` (null = no fim). Devolve só o que mudou. */
export function reorderIds(ids: string[], id: string, beforeId: string | null): { id: string; position: number }[] {
  const rest = ids.filter((x) => x !== id);
  const at = beforeId ? rest.indexOf(beforeId) : rest.length;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest.map((x, position) => ({ id: x, position }));
}
