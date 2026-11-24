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
import { monthOfOrder, isoOf, inferKind, matchOrder, splitMonth, deliveryName, deliveryTarget, type DeliveryKind, type Placement } from "./leadership-plan";

const db = supabase as any;
export const LEADERSHIP_PERMISSION = "lideranca.administrar";
export const isLeader = (s: { isAdmin?: boolean; permissions?: string[] } | null | undefined) => !!s && (!!s.isAdmin || !!s.permissions?.includes(LEADERSHIP_PERMISSION));

export type Deliverable = { id: string; brandId: string; month: string; title: string; workOrderId: string | null; due: string | null; doneAt: string | null; doneBy: string | null; position: number; ownerId: string | null; agreedAt: string | null;
  /** Prazo do card do Workspace ligado à entrega (o que aparece na página do cliente). */
  cardDue?: string | null;
  /** Planejamento, feed, stories… e a parte do mês que a entrega cobre (ex.: 1ª quinzena). */
  kind: DeliveryKind; periodStart: string | null; periodEnd: string | null;
  /** Nome do card e da frente no Workspace; dias de antecedência da frente para aprovação. */
  cardTitle?: string | null; frontName?: string | null; leadDays?: number | null };
/** Dia da entrega: o combinado com a liderança ou, enquanto não houver acordo, o prazo do card do Workspace. */
export const deliveryDay = (d: Pick<Deliverable, "due" | "cardDue">) => d.due ?? d.cardDue ?? null;
export type WorkOrderLite = { id: string; brandId: string; title: string; month: string | null; status: string; due?: string | null; kind: DeliveryKind; periodStart: string | null; periodEnd: string | null };

const rowOf = (r: any): Deliverable => {
  const w = r.workspace_work_orders ?? null;
  const front = w?.workspace_fronts?.name ?? null;
  const kind = (r.kind && r.kind !== "outro" ? r.kind : inferKind([r.title, w?.title, front].filter(Boolean).join(" "), w?.kind)) as DeliveryKind;
  return { id: r.id, brandId: r.brand_id, month: r.month, title: r.title, workOrderId: r.work_order_id, due: r.due_date, doneAt: r.done_at, doneBy: r.done_by, position: r.position ?? 0, ownerId: r.owner_id ?? null, agreedAt: r.agreed_at ?? null, cardDue: orderDue(w),
    kind, periodStart: r.period_start ?? w?.period_start ?? null, periodEnd: r.period_end ?? w?.period_end ?? null, cardTitle: w?.title ?? null, frontName: front, leadDays: w?.workspace_fronts?.lead_days ?? null };
};
const SELECT = "*, workspace_work_orders(title, kind, period_start, period_end, internal_due_date, requested_due_date, workspace_fronts(name, lead_days))";
/** Antes da atualização do banco (sem kind/período): grava sem essas colunas em vez de falhar. */
const missingColumn = (e: any) => !!e && (e.code === "PGRST204" || e.code === "42703" || /column .*(kind|period_)/i.test(e.message ?? ""));
const NEW_COLS = ["kind", "period_start", "period_end"];
async function write(fn: (row: Record<string, unknown>) => PromiseLike<{ error: any }>, row: Record<string, unknown>) {
  let { error } = await fn(row);
  if (error && missingColumn(error)) ({ error } = await fn(Object.fromEntries(Object.entries(row).filter(([k]) => !NEW_COLS.includes(k)))));
  if (error) throw error;
}
const orderDue = (w: any): string | null => (w ? w.internal_due_date ?? w.requested_due_date ?? w.period_end ?? null : null);
let demoRows: Deliverable[] | null = null;
let demoOff = new Map<string, string>();

function demoSeed(_asked: string): Deliverable[] {
  if (demoRows) return demoRows;
  // Exemplo sempre no mês atual (a semana também consulta o mês anterior e o seguinte).
  const month = `${isoOf(new Date()).slice(0, 7)}-01`;
  // Exemplo: cada cliente com as entregas do ciclo e duas fixas do mês.
  const orders = new Map<string, OpsTask>();
  for (const t of demoOps().tasks) if (t.workOrderId && !orders.has(t.workOrderId)) orders.set(t.workOrderId, t);
  demoRows = [];
  let n = 0;
  // Prazo do card = o prazo mais cedo das etapas da entrega (como o Workspace mostra ao cliente).
  const firstDue = (wo: string | null) => demoOps().tasks.filter((x) => x.workOrderId === wo && x.due).map((x) => x.due!).sort()[0] ?? null;
  for (const t of orders.values()) demoRows.push({ id: `md${++n}`, brandId: t.brand.id, month, title: t.orderTitle ?? t.frontName ?? "Entrega", workOrderId: t.workOrderId, due: null, cardDue: firstDue(t.workOrderId), doneAt: n % 3 === 0 ? new Date().toISOString() : null, doneBy: null, position: n, ownerId: null, agreedAt: null, kind: inferKind(`${t.orderTitle ?? ""} ${t.frontName ?? ""}`), periodStart: t.orderPeriod?.start ?? null, periodEnd: t.orderPeriod?.end ?? null, cardTitle: t.orderTitle ?? null, frontName: t.frontName });
  for (const b of new Set(demoRows.map((r) => r.brandId))) {
    demoRows.push({ id: `md${++n}`, brandId: b, month, title: "Relatório mensal", workOrderId: null, due: `${month.slice(0, 8)}05`, doneAt: n % 2 ? new Date().toISOString() : null, doneBy: null, position: 90, ownerId: null, agreedAt: null, kind: "relatorio", periodStart: null, periodEnd: null });
    demoRows.push({ id: `md${++n}`, brandId: b, month, title: "Reunião de alinhamento", workOrderId: null, due: `${month.slice(0, 8)}10`, doneAt: null, doneBy: null, position: 91, ownerId: null, agreedAt: null, kind: "reuniao", periodStart: null, periodEnd: null });
  }
  return demoRows;
}

export async function listDeliverables(month: string): Promise<Deliverable[]> {
  if (isDemoMode()) return structuredClone(demoSeed(month).filter((r) => r.month === month));
  const { data, error } = await db.from("monthly_deliverables").select(SELECT).eq("month", month).order("position").order("created_at");
  if (error) throw error;
  return (data ?? []).map(rowOf);
}

export type NewDeliverable = { brandId: string; month: string; title: string; due?: string | null; workOrderId?: string | null; position?: number; kind?: DeliveryKind; periodStart?: string | null; periodEnd?: string | null };
export async function addDeliverable(input: NewDeliverable) {
  const title = input.title.trim();
  if (!title) throw new Error("Dê um nome à entrega.");
  const kind = input.kind ?? inferKind(title);
  if (isDemoMode()) { demoSeed(input.month).push({ id: crypto.randomUUID(), brandId: input.brandId, month: input.month, title, workOrderId: input.workOrderId ?? null, due: input.due ?? null, doneAt: null, doneBy: null, position: input.position ?? 99, ownerId: null, agreedAt: null, kind, periodStart: input.periodStart ?? null, periodEnd: input.periodEnd ?? null }); return; }
  await write((row) => db.from("monthly_deliverables").insert(row), { brand_id: input.brandId, month: input.month, title, due_date: input.due ?? null, work_order_id: input.workOrderId ?? null, position: input.position ?? 99, kind, period_start: input.periodStart ?? null, period_end: input.periodEnd ?? null });
}

export async function setDeliverableDone(id: string, done: boolean) {
  if (isDemoMode()) { const r = demoRows?.find((x) => x.id === id); if (r) r.doneAt = done ? new Date().toISOString() : null; return; }
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await db.from("monthly_deliverables").update({ done_at: done ? new Date().toISOString() : null, done_by: done ? auth.user?.id ?? null : null }).eq("id", id);
  if (error) throw error;
}

/** Edita a entrega. `agree: true` registra o acordo (dia + responsável) com a liderança. */
export async function updateDeliverable(id: string, patch: { title?: string; due?: string | null; ownerId?: string | null; agree?: boolean; position?: number; kind?: DeliveryKind; periodStart?: string | null; periodEnd?: string | null; workOrderId?: string | null }) {
  const now = new Date().toISOString();
  if (isDemoMode()) {
    const r = demoRows?.find((x) => x.id === id);
    if (r) { if (patch.title !== undefined) r.title = patch.title; if ("due" in patch) r.due = patch.due ?? null; if ("ownerId" in patch) r.ownerId = patch.ownerId ?? null; if (patch.agree) r.agreedAt = now; if (patch.position !== undefined) r.position = patch.position; if (patch.kind) r.kind = patch.kind; if ("periodStart" in patch) r.periodStart = patch.periodStart ?? null; if ("periodEnd" in patch) r.periodEnd = patch.periodEnd ?? null; if ("workOrderId" in patch) r.workOrderId = patch.workOrderId ?? null; if (patch.agree && r.due) r.cardDue = r.due; }
    return;
  }
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if ("due" in patch) row.due_date = patch.due || null;
  if ("ownerId" in patch) row.owner_id = patch.ownerId || null;
  if (patch.agree) row.agreed_at = now;
  if (patch.position !== undefined) row.position = patch.position;
  if (patch.kind) row.kind = patch.kind;
  if ("periodStart" in patch) row.period_start = patch.periodStart || null;
  if ("periodEnd" in patch) row.period_end = patch.periodEnd || null;
  if ("workOrderId" in patch) row.work_order_id = patch.workOrderId || null;
  const { data, error } = await db.from("monthly_deliverables").update(row).eq("id", id).select("work_order_id, due_date").maybeSingle();
  if (error && missingColumn(error)) await write((r) => db.from("monthly_deliverables").update(r).eq("id", id), row);
  else if (error) throw error;
  // O dia acordado vira o prazo final do card no Workspace: a mesma data na Liderança, no cliente e na agenda.
  // (O banco atualizado também faz isso sozinho; aqui garante antes da atualização.)
  if (patch.agree && data?.work_order_id && data.due_date) await db.from("workspace_work_orders").update({ internal_due_date: data.due_date }).eq("id", data.work_order_id);
}

/** Entregas dos meses que a semana toca (a semana pode atravessar dois meses). */
export async function listDeliverablesForRange(from: string, to: string): Promise<Deliverable[]> {
  // Todos os meses do intervalo (o quadro olha até 45 dias para trás para achar atrasadas).
  // Um mês antes e um depois: o planejamento de dezembro é entregue em novembro; o stories que começa
  // dia 01 é entregue no fim do mês anterior. Sem isso essas entregas sumiam da semana em que caem.
  const months: string[] = [];
  const end = new Date(`${to.slice(0, 7)}-01T12:00:00`); end.setMonth(end.getMonth() + 1);
  const m = new Date(`${from.slice(0, 7)}-01T12:00:00`); m.setMonth(m.getMonth() - 1);
  for (; m <= end; m.setMonth(m.getMonth() + 1)) months.push(`${isoOf(m).slice(0, 7)}-01`);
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
    for (const t of demoOps().tasks) if (t.workOrderId && !seen.has(t.workOrderId)) seen.set(t.workOrderId, { id: t.workOrderId, brandId: t.brand.id, title: t.orderTitle ?? "Entrega", month, status: "Aberta", kind: inferKind(`${t.orderTitle ?? ""} ${t.frontName ?? ""}`), periodStart: t.orderPeriod?.start ?? null, periodEnd: t.orderPeriod?.end ?? null });
    return [...seen.values()];
  }
  const { data, error } = await db.from("workspace_work_orders").select("id, brand_id, title, kind, period_start, status, internal_due_date, requested_due_date, period_end, workspace_fronts(name)");
  if (error) throw error;
  return ((data ?? []) as any[]).map((w) => ({ id: w.id, brandId: w.brand_id, title: w.title, month: monthOfOrder(w.title ?? "", w.period_start, year), status: w.status, due: w.internal_due_date ?? w.requested_due_date ?? w.period_end ?? null, kind: inferKind(`${w.title ?? ""} ${w.workspace_fronts?.name ?? ""}`, w.kind), periodStart: w.period_start ?? null, periodEnd: w.period_end ?? null })).filter((w) => w.month === month);
}

/** Traz para o mês as entregas do Workspace que ainda não estão na lista. */
export async function importWorkOrders(month: string, existing: Deliverable[]) {
  const orders = await listWorkOrdersOfMonth(month);
  const fresh = orders.filter((o) => !existing.some((d) => d.workOrderId === o.id));
  // Entregas montadas pela liderança (ex.: "Feed · 1ª quinzena") sem card ainda: liga ao card certo em vez de duplicar.
  const loose = existing.filter((d) => !d.workOrderId);
  let n = 0;
  for (const [i, o] of fresh.entries()) {
    const twin = loose.find((d) => matchOrder(d, [o]));
    if (twin) { loose.splice(loose.indexOf(twin), 1); await updateDeliverable(twin.id, { workOrderId: o.id, ...(twin.periodStart ? {} : { periodStart: o.periodStart, periodEnd: o.periodEnd }) }); continue; }
    await addDeliverable({ brandId: o.brandId, month, title: o.title.replace(/[[\]]/g, "").trim() || "Entrega", workOrderId: o.id, position: i, kind: o.kind, periodStart: o.periodStart, periodEnd: o.periodEnd });
    n++;
  }
  return n;
}

/** Pacote do mês de um cliente: o que ele recebe e em quantas partes o conteúdo é dividido. */
export type MonthPackage = { planejamento: boolean; planDay: number; feed: number; stories: number; video: number; relatorio: boolean; reuniao: boolean; leadDays: number };
export const DEFAULT_PACKAGE: MonthPackage = { planejamento: true, planDay: 25, feed: 2, stories: 2, video: 0, relatorio: true, reuniao: false, leadDays: 3 };

/** O pacote atual do cliente no mês (para abrir o editor já preenchido). */
export function packageOf(items: Deliverable[]): MonthPackage | null {
  if (!items.length) return null;
  const count = (k: DeliveryKind) => items.filter((d) => d.kind === k).length;
  const fit = (n: number) => (n >= 4 ? 4 : n >= 2 ? 2 : n);
  const planDue = items.find((d) => d.kind === "planejamento" && d.due)?.due;
  const lead = items.find((d) => d.leadDays != null)?.leadDays;
  return { ...DEFAULT_PACKAGE, planDay: planDue ? Number(planDue.slice(8, 10)) : DEFAULT_PACKAGE.planDay, leadDays: lead ?? DEFAULT_PACKAGE.leadDays, planejamento: count("planejamento") > 0, feed: fit(count("feed")), stories: fit(count("stories")), video: fit(count("video")), relatorio: count("relatorio") > 0, reuniao: count("reuniao") > 0 };
}

/**
 * Monta (ou completa) as entregas do cliente no mês a partir do pacote: planejamento com entrega no
 * mês anterior, conteúdo dividido em partes com o dia de entrega antes de cada período e as fixas.
 * Não duplica o que já existe (mesmo tipo e período) e liga cada parte ao card do Workspace quando houver.
 */
export async function buildMonthPackage(brandId: string, month: string, pkg: MonthPackage, existing: Deliverable[], off?: Map<string, string>, allOrders?: WorkOrderLite[]) {
  const mine = existing.filter((d) => d.brandId === brandId && d.month === month);
  const orders = (allOrders ?? await listWorkOrdersOfMonth(month)).filter((o) => o.brandId === brandId);
  const plan: NewDeliverable[] = [];
  let pos = 0;
  const has = (k: DeliveryKind, start: string | null) => mine.some((d) => d.kind === k && (!start || !d.periodStart || d.periodStart === start || (d.periodStart <= start && (d.periodEnd ?? start) >= start)));
  if (pkg.planejamento && !has("planejamento", null)) plan.push({ brandId, month, kind: "planejamento", title: deliveryName("planejamento", month), due: deliveryTarget({ kind: "planejamento", month, planDay: pkg.planDay }, off), position: pos++ });
  for (const kind of ["feed", "stories", "video"] as const) {
    if (!pkg[kind]) continue;
    for (const part of splitMonth(month, pkg[kind])) {
      if (has(kind, part.start)) continue;
      plan.push({ brandId, month, kind, title: deliveryName(kind, month, part.label), periodStart: part.start, periodEnd: part.end, due: deliveryTarget({ kind, month, periodStart: part.start, leadDays: pkg.leadDays }, off), position: pos++ });
    }
  }
  if (pkg.relatorio && !has("relatorio", null)) plan.push({ brandId, month, kind: "relatorio", title: "Relatório mensal", due: `${month.slice(0, 8)}05`, position: 90 });
  if (pkg.reuniao && !has("reuniao", null)) plan.push({ brandId, month, kind: "reuniao", title: "Reunião de alinhamento", due: `${month.slice(0, 8)}10`, position: 91 });
  const used = new Set(mine.map((d) => d.workOrderId).filter(Boolean));
  for (const p of plan) {
    const o = matchOrder({ brandId, kind: p.kind!, month, periodStart: p.periodStart ?? null, periodEnd: p.periodEnd ?? null }, orders.filter((x) => !used.has(x.id)));
    if (o) used.add(o.id);
    await addDeliverable({ ...p, workOrderId: o?.id ?? null });
  }
  return plan.length;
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

/**
 * Repete no mês a estrutura do mês anterior de cada cliente: planejamento, conteúdo dividido nas mesmas
 * partes (quinzenas/semanas) e as fixas (relatório, reunião, outras com o mesmo dia).
 */
export async function copyPreviousMonth(month: string, existing: Deliverable[], off?: Map<string, string>) {
  const d = new Date(`${month}T12:00:00`); d.setMonth(d.getMonth() - 1);
  const prev = `${isoOf(d).slice(0, 7)}-01`;
  const [last, orders] = await Promise.all([listDeliverables(prev), listWorkOrdersOfMonth(month)]);
  let n = 0;
  for (const brandId of new Set(last.map((r) => r.brandId))) {
    const rows = last.filter((r) => r.brandId === brandId);
    const pkg = packageOf(rows)!;
    n += await buildMonthPackage(brandId, month, pkg, existing, off, orders);
    // Outras fixas (sem card e sem tipo de conteúdo): mesmo nome, mesmo dia do mês.
    for (const r of rows.filter((x) => x.kind === "outro" && !x.workOrderId && !existing.some((e) => e.brandId === brandId && e.month === month && e.title.toLowerCase() === x.title.toLowerCase()))) {
      await addDeliverable({ brandId, month, title: r.title, kind: "outro", due: r.due ? `${month.slice(0, 8)}${r.due.slice(8, 10)}` : null, position: r.position });
      n++;
    }
  }
  return n;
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
