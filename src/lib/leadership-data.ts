// ---------------------------------------------------------------------------
// Echo · Liderança: entregas do mês por cliente e acordos de entrega da semana
// Quem gere: administradores e quem tem "lideranca.administrar" (Guilherme).
// Os demais da equipe veem, mas não alteram (garantido também no banco).
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { myOrganizationId } from "./agency-data";
import { datesBetween, DEFAULT_SETTINGS } from "./commercial-dates";
import { demoOps, listOpsTasks, type OpsTask } from "./ops-data";
import { monthOfOrder, isoOf, type Placement } from "./leadership-plan";

const db = supabase as any;
export const LEADERSHIP_PERMISSION = "lideranca.administrar";
export const isLeader = (s: { isAdmin?: boolean; permissions?: string[] } | null | undefined) => !!s && (!!s.isAdmin || !!s.permissions?.includes(LEADERSHIP_PERMISSION));

export type Deliverable = { id: string; brandId: string; month: string; title: string; workOrderId: string | null; due: string | null; doneAt: string | null; doneBy: string | null; position: number; ownerId: string | null; agreedAt: string | null;
  /** Prazo do card do Workspace ligado à entrega (o que aparece na página do cliente). */
  cardDue?: string | null };
/** Dia da entrega: o combinado com a liderança ou, enquanto não houver acordo, o prazo do card do Workspace. */
export const deliveryDay = (d: Pick<Deliverable, "due" | "cardDue">) => d.due ?? d.cardDue ?? null;
export type WorkOrderLite = { id: string; brandId: string; title: string; month: string | null; status: string; due?: string | null };

const rowOf = (r: any): Deliverable => ({ id: r.id, brandId: r.brand_id, month: r.month, title: r.title, workOrderId: r.work_order_id, due: r.due_date, doneAt: r.done_at, doneBy: r.done_by, position: r.position ?? 0, ownerId: r.owner_id ?? null, agreedAt: r.agreed_at ?? null, cardDue: orderDue(r.workspace_work_orders) });
const orderDue = (w: any): string | null => (w ? w.internal_due_date ?? w.requested_due_date ?? w.period_end ?? null : null);
let demoRows: Deliverable[] | null = null;
let demoOff = new Map<string, string>();

function demoSeed(month: string): Deliverable[] {
  if (demoRows) return demoRows;
  // Exemplo: cada cliente com as entregas do ciclo e duas fixas do mês.
  const orders = new Map<string, OpsTask>();
  for (const t of demoOps().tasks) if (t.workOrderId && !orders.has(t.workOrderId)) orders.set(t.workOrderId, t);
  demoRows = [];
  let n = 0;
  // Prazo do card = o prazo mais cedo das etapas da entrega (como o Workspace mostra ao cliente).
  const firstDue = (wo: string | null) => demoOps().tasks.filter((x) => x.workOrderId === wo && x.due).map((x) => x.due!).sort()[0] ?? null;
  for (const t of orders.values()) demoRows.push({ id: `md${++n}`, brandId: t.brand.id, month, title: t.orderTitle ?? t.frontName ?? "Entrega", workOrderId: t.workOrderId, due: null, cardDue: firstDue(t.workOrderId), doneAt: n % 3 === 0 ? new Date().toISOString() : null, doneBy: null, position: n, ownerId: null, agreedAt: null });
  for (const b of new Set(demoRows.map((r) => r.brandId))) {
    demoRows.push({ id: `md${++n}`, brandId: b, month, title: "Relatório mensal", workOrderId: null, due: `${month.slice(0, 8)}05`, doneAt: n % 2 ? new Date().toISOString() : null, doneBy: null, position: 90, ownerId: null, agreedAt: null });
    demoRows.push({ id: `md${++n}`, brandId: b, month, title: "Reunião de alinhamento", workOrderId: null, due: `${month.slice(0, 8)}10`, doneAt: null, doneBy: null, position: 91, ownerId: null, agreedAt: null });
  }
  return demoRows;
}

export async function listDeliverables(month: string): Promise<Deliverable[]> {
  if (isDemoMode()) return structuredClone(demoSeed(month).filter((r) => r.month === month));
  const { data, error } = await db.from("monthly_deliverables").select("*, workspace_work_orders(internal_due_date, requested_due_date, period_end)").eq("month", month).order("position").order("created_at");
  if (error) throw error;
  return (data ?? []).map(rowOf);
}

export async function addDeliverable(input: { brandId: string; month: string; title: string; due?: string | null; workOrderId?: string | null; position?: number }) {
  const title = input.title.trim();
  if (!title) throw new Error("Dê um nome à entrega.");
  if (isDemoMode()) { demoSeed(input.month).push({ id: crypto.randomUUID(), brandId: input.brandId, month: input.month, title, workOrderId: input.workOrderId ?? null, due: input.due ?? null, doneAt: null, doneBy: null, position: input.position ?? 99, ownerId: null, agreedAt: null }); return; }
  const { error } = await db.from("monthly_deliverables").insert({ brand_id: input.brandId, month: input.month, title, due_date: input.due ?? null, work_order_id: input.workOrderId ?? null, position: input.position ?? 99 });
  if (error) throw error;
}

export async function setDeliverableDone(id: string, done: boolean) {
  if (isDemoMode()) { const r = demoRows?.find((x) => x.id === id); if (r) r.doneAt = done ? new Date().toISOString() : null; return; }
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await db.from("monthly_deliverables").update({ done_at: done ? new Date().toISOString() : null, done_by: done ? auth.user?.id ?? null : null }).eq("id", id);
  if (error) throw error;
}

/** Edita a entrega. `agree: true` registra o acordo (dia + responsável) com a liderança. */
export async function updateDeliverable(id: string, patch: { title?: string; due?: string | null; ownerId?: string | null; agree?: boolean; position?: number }) {
  const now = new Date().toISOString();
  if (isDemoMode()) {
    const r = demoRows?.find((x) => x.id === id);
    if (r) { if (patch.title !== undefined) r.title = patch.title; if ("due" in patch) r.due = patch.due ?? null; if ("ownerId" in patch) r.ownerId = patch.ownerId ?? null; if (patch.agree) r.agreedAt = now; if (patch.position !== undefined) r.position = patch.position; }
    return;
  }
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if ("due" in patch) row.due_date = patch.due || null;
  if ("ownerId" in patch) row.owner_id = patch.ownerId || null;
  if (patch.agree) row.agreed_at = now;
  if (patch.position !== undefined) row.position = patch.position;
  const { error } = await db.from("monthly_deliverables").update(row).eq("id", id);
  if (error) throw error;
}

/** Entregas dos meses que a semana toca (a semana pode atravessar dois meses). */
export async function listDeliverablesForRange(from: string, to: string): Promise<Deliverable[]> {
  // Todos os meses do intervalo (o quadro olha até 45 dias para trás para achar atrasadas).
  const months: string[] = [];
  for (let m = new Date(`${from.slice(0, 7)}-01T12:00:00`); isoOf(m).slice(0, 7) <= to.slice(0, 7); m.setMonth(m.getMonth() + 1)) months.push(`${isoOf(m).slice(0, 7)}-01`);
  return (await Promise.all(months.map(listDeliverables))).flat();
}

export async function deleteDeliverable(id: string) {
  if (isDemoMode()) { demoRows = (demoRows ?? []).filter((x) => x.id !== id); return; }
  const { error } = await db.from("monthly_deliverables").delete().eq("id", id);
  if (error) throw error;
}

/** Entregas (cards) do Workspace que caem no mês, pelo período ou pelo título "[01/11 - 15/11]". */
export async function listWorkOrdersOfMonth(month: string): Promise<WorkOrderLite[]> {
  const year = Number(month.slice(0, 4));
  if (isDemoMode()) {
    const seen = new Map<string, WorkOrderLite>();
    for (const t of demoOps().tasks) if (t.workOrderId && !seen.has(t.workOrderId)) seen.set(t.workOrderId, { id: t.workOrderId, brandId: t.brand.id, title: t.orderTitle ?? "Entrega", month, status: "Aberta" });
    return [...seen.values()];
  }
  const { data, error } = await db.from("workspace_work_orders").select("id, brand_id, title, period_start, status, internal_due_date, requested_due_date, period_end");
  if (error) throw error;
  return ((data ?? []) as any[]).map((w) => ({ id: w.id, brandId: w.brand_id, title: w.title, month: monthOfOrder(w.title ?? "", w.period_start, year), status: w.status, due: w.internal_due_date ?? w.requested_due_date ?? w.period_end ?? null })).filter((w) => w.month === month);
}

/** Traz para o mês as entregas do Workspace que ainda não estão na lista. */
export async function importWorkOrders(month: string, existing: Deliverable[]) {
  const orders = await listWorkOrdersOfMonth(month);
  const fresh = orders.filter((o) => !existing.some((d) => d.workOrderId === o.id));
  for (const [i, o] of fresh.entries()) await addDeliverable({ brandId: o.brandId, month, title: o.title.replace(/[[\]]/g, "").trim() || "Entrega", workOrderId: o.id, position: i });
  return fresh.length;
}

/**
 * Mantém o mês em dia com o Workspace: demanda nova num cliente (ex.: outra entrega da Emporium)
 * entra sozinha na Liderança. Roda uma vez por mês aberto na sessão; só quem gere grava.
 */
const synced = new Set<string>();
export async function syncMonthWithWorkspace(month: string): Promise<number> {
  if (synced.has(month)) return 0;
  synced.add(month);
  try { return await importWorkOrders(month, await listDeliverables(month)); }
  catch (e) { synced.delete(month); throw e; }
}

/** Repete no mês as entregas fixas do mês anterior (as que não vêm de um card do Workspace). */
export async function copyPreviousMonth(month: string, existing: Deliverable[]) {
  const d = new Date(`${month}T12:00:00`); d.setMonth(d.getMonth() - 1);
  const prev = `${isoOf(d).slice(0, 7)}-01`;
  const rows = (await listDeliverables(prev)).filter((r) => !r.workOrderId && !existing.some((e) => e.brandId === r.brandId && e.title.toLowerCase() === r.title.toLowerCase()));
  for (const r of rows) await addDeliverable({ brandId: r.brandId, month, title: r.title, due: r.due ? `${month.slice(0, 8)}${r.due.slice(8, 10)}` : null, position: r.position });
  return rows.length;
}

// ----- Dias sem expediente ------------------------------------------------------------------

/** Feriados nacionais + dias marcados pela liderança, no intervalo (`custom`: os que a liderança pode liberar). */
export async function listOffDays(from: string, to: string): Promise<{ days: Map<string, string>; custom: Set<string> }> {
  const days = new Map<string, string>();
  const custom = new Set<string>();
  for (const h of datesBetween(from, to, { agency: DEFAULT_SETTINGS })) if (h.kind === "feriado") days.set(h.start, h.title);
  const mark = (d: string, l: string) => { if (!days.has(d)) { days.set(d, l); custom.add(d); } };
  if (isDemoMode()) { for (const [d, l] of demoOff) if (d >= from && d <= to) mark(d, l); return { days, custom }; }
  const { data, error } = await db.from("team_days_off").select("day, label").gte("day", from).lte("day", to);
  if (error) throw error;
  for (const r of data ?? []) mark(r.day, r.label);
  return { days, custom };
}

export async function setDayOff(day: string, label: string | null) {
  if (isDemoMode()) { if (label) demoOff.set(day, label); else demoOff.delete(day); return; }
  const org = await myOrganizationId();
  if (!org) throw new Error("Sua conta não está ligada a uma agência.");
  const { error } = label
    ? await db.from("team_days_off").upsert({ organization_id: org, day, label }, { onConflict: "organization_id,day" })
    : await db.from("team_days_off").delete().eq("organization_id", org).eq("day", day);
  if (error) throw error;
}

// ----- Acordos de entrega -------------------------------------------------------------------

/** Grava os acordos: o dia combinado vira o prazo da tarefa (aparece na agenda de quem faz). */
export async function applyAgreements(placements: Placement[], current: OpsTask[]) {
  const { data: auth } = isDemoMode() ? { data: { user: null } } : await supabase.auth.getUser();
  const now = new Date().toISOString();
  let changed = 0;
  for (const p of placements) {
    const t = current.find((x) => x.id === p.taskId);
    if (!t) continue;
    if (isDemoMode()) { const d = demoOps().tasks.find((x) => x.id === p.taskId); if (d) { d.due = p.date; d.deliveryAgreedAt = now; } changed++; continue; }
    const { error } = await db.from("workspace_tasks").update({ due_date: p.date, delivery_agreed_at: now, delivery_agreed_by: auth.user?.id ?? null }).eq("id", p.taskId);
    if (error) throw error;
    changed++;
  }
  return changed;
}

export { listOpsTasks };
