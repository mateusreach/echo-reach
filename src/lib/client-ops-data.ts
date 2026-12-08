// ---------------------------------------------------------------------------
// WORKSPACE — Operação do cliente (página 13)
//
// Frente → Entrega → Tarefas, mais demandas avulsas; responsáveis e
// antecedência por cliente; aplicar modelo de execução com prévia.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { brandModules, createChannel, getBrandBySlug, updateChannel, type BrandModules } from "@/lib/reach-data";
import { addDays, createFront, frontPeriod, frontRisk, localDate, saveClientTaskOwner, toISO, today, updateFront, WORK_STATUSES, type Front, type FrontWithRisk, type WorkStatus } from "@/lib/workspace-data";
import { applyTemplateToWorkOrder, ensureFrontWorkOrder, externalStatus, isExternalReview, workOrderKindLabel } from "@/lib/work-orders";
import { demoFailure, demoOps, resolveOwnerId, DONE, listOpsTasksForBrand, patchTask, type OpsTask } from "@/lib/ops-data";
import { listOwnerDefaults, mergeOwners, type OwnerDefault } from "@/lib/task-owners-data";
import { listExecTemplates, type ExecItem, type ExecTemplate } from "@/lib/settings-data";
import { isDemoMode } from "@/lib/home-data";

const db = supabase as any;
const iso = (n: number) => toISO(addDays(today(), n));
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

export type OrderSource = { module: string; type: string; title: string; status: string; url: string | null };
export type Order = { id: string; title: string; kind: string; kindLabel: string; frontId: string | null; periodStart: string | null; periodEnd: string | null; due: string | null; tasks: OpsTask[]; progress: { done: number; total: number; percent: number }; external: string; source: OrderSource | null };
export type Owner = { task_title: string; owner_name: string | null; days_before: number | null };
export type Channel = { id: string; name: string; status: string };
export type ClientOps = {
  brand: { id: string; name: string; slug: string; logoUrl: string | null; primary: string | null; accent: string | null };
  modules: BrandModules;
  channels: Channel[];
  fronts: FrontWithRisk[];
  orders: Order[];
  loose: OpsTask[];
  owners: Owner[];
  /** Padrão da agência por tipo de etapa; o cliente só grava exceções. */
  defaults: OwnerDefault[];
  templates: ExecTemplate[];
};

const progressOf = (tasks: OpsTask[]) => { const done = tasks.filter((t) => t.status === DONE).length; return { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 }; };

// ----- exemplo em memória -----------------------------------------------------

type DemoClient = { orders: Omit<Order, "tasks" | "progress" | "external">[]; owners: Owner[]; channels: Channel[] };
const store = new Map<string, DemoClient>();
const demoBrandOf = new Map<string, string>();
function demoClient(slug: string, brandId: string, name: string): DemoClient {
  demoBrandOf.set(slug, brandId);
  if (store.has(slug)) return store.get(slug)!;
  const ops = demoOps();
  const fronts = ops.fronts.filter((f) => f.brand.slug === slug);
  const orders: DemoClient["orders"] = fronts.map((f) => {
    const p = frontPeriod(f.front);
    return { id: `wo-${f.front.id}`, title: `${f.front.name} · ${p.start.slice(8, 10)}/${p.start.slice(5, 7)} a ${p.end.slice(8, 10)}/${p.end.slice(5, 7)}`, kind: "content_cycle", kindLabel: workOrderKindLabel("content_cycle"), frontId: f.front.id, periodStart: p.start, periodEnd: p.end, due: p.start, source: null };
  });
  const req = { id: `wo-${slug}-req`, title: "Fotos da coleção nova", kind: "brand_request", kindLabel: workOrderKindLabel("brand_request"), frontId: null, periodStart: null, periodEnd: null, due: iso(4), source: { module: "espaco360", type: "solicitacao", title: "Fotos da coleção nova", status: "Em execução", url: `/e360/${slug}` } };
  const manual = { id: `wo-${slug}-avulso`, title: "Cartão de fim de ano", kind: "manual", kindLabel: workOrderKindLabel("manual"), frontId: null, periodStart: null, periodEnd: null, due: iso(10), source: null };
  orders.push(req, manual);
  const brand = { id: brandId, name, slug };
  const mk = (title: string, woId: string | null, status: WorkStatus, owner: string | null, due: string, extra: Partial<OpsTask> = {}): OpsTask => ({ id: uid("t"), title, brand, frontId: null, frontName: null, workOrderId: woId, status, owner, due, sector: "Criação / Entrega", note: null, requiresReview: false, since: new Date().toISOString(), remindedAt: null, likeMaterial: null, ...extra });
  ops.tasks.push(
    mk("Briefing das fotos", req.id, DONE, "Júlia Castro", iso(-2)),
    mk("Direção de fotos", req.id, "Iniciada", "Bruno Tavares", iso(3), { requiresReview: true, reviewChecklist: "Luz natural\nProduto em destaque\nFundo em pedra ou linho" }),
    mk("Responder direct sobre refil", null, "Parada", null, iso(1), { sector: "Atendimento" }),
    mk("Separar amostras para influenciadoras", null, "Iniciada", "Júlia Castro", iso(2), { sector: "Atendimento", pinned: true }),
  );
  const TEAM = ["Rafael Monteiro", "Camila Rocha", "Rafael Monteiro", "Bruno Tavares", "Marina Lopes", "Theo Almeida", "Camila Rocha"];
  const client: DemoClient = {
    orders,
    owners: ["Estratégia", "Roteiros", "Pré produção", "Briefing", "Artes", "Vídeos", "Legendas"].map((t, i) => ({ task_title: t, owner_name: TEAM[i], days_before: [5, 4, 3, 3, 2, 2, 1][i] })),
    channels: [{ id: "c1", name: "Instagram", status: "ativo" }, { id: "c2", name: "TikTok", status: "ativo" }, { id: "c3", name: "Pinterest", status: "planejado" }],
  };
  store.set(slug, client);
  return client;
}

// ----- leitura ----------------------------------------------------------------

export async function loadClientOps(slug: string): Promise<ClientOps | null> {
  if (isDemoMode()) {
    const ops = demoOps();
    const f0 = ops.fronts.find((f) => f.brand.slug === slug);
    const { listPortfolio } = await import("./clients-data");
    const registered = f0 ? null : (await listPortfolio()).find((c) => c.slug === slug);
    const name = f0?.brand.name ?? registered?.name ?? slug;
    const brandId = f0?.brand.id ?? registered?.id ?? `b-${slug}`;
    if (!f0 && !registered) return null;
    if (!f0 && !store.has(slug)) store.set(slug, { orders: [], owners: [], channels: [] });
    const c = demoClient(slug, brandId, name);
    const tasks = ops.tasks.filter((t) => t.brand.slug === slug);
    const orders = c.orders.map((o) => { const ts = sortSteps(tasks.filter((t) => t.workOrderId === o.id)); return { ...o, tasks: ts, progress: progressOf(ts), external: externalStatus(ts) }; });
    // Gatilho do piloto: entrega vinda do 360 concluída conclui a origem.
    for (const o of orders) if (o.source && o.tasks.length && o.tasks.every((t) => t.status === DONE)) o.source.status = "Concluída";
    return {
      brand: { id: brandId, name, slug, logoUrl: null, primary: null, accent: null },
      modules: { biblioteca: true, plano: true, workspace: true, espaco360: true, like: true } as BrandModules,
      channels: structuredClone(c.channels),
      fronts: structuredClone(ops.fronts.filter((f) => f.brand.slug === slug)).map((f) => ({ ...f, ...frontRisk(f.front), period: frontPeriod(f.front) })),
      orders: structuredClone(orders),
      loose: structuredClone(tasks.filter((t) => !t.workOrderId)),
      owners: structuredClone(c.owners),
      defaults: await listOwnerDefaults(),
      templates: await listExecTemplates(),
    };
  }
  const b = (await getBrandBySlug(slug)) as any;
  if (!b) return null;
  const [fr, wo, src, ch, ow, templates, all, defaults] = await Promise.all([
    db.from("workspace_fronts").select("*").eq("brand_id", b.id).order("order_index"),
    db.from("workspace_work_orders").select("*").eq("brand_id", b.id).order("period_start", { ascending: false }),
    db.from("workspace_work_order_sources").select("*").eq("brand_id", b.id),
    db.from("espaco360_channels").select("id, name, status").eq("brand_id", b.id).order("order_index"),
    db.from("workspace_client_task_owners").select("task_title, owner_name, days_before").eq("brand_id", b.id),
    listExecTemplates(),
    listOpsTasksForBrand(b.id),
    listOwnerDefaults().catch(() => [] as OwnerDefault[]),
  ]);
  for (const result of [fr, wo, src, ch, ow]) if (result.error) throw result.error;
  const tasks = all.filter((t) => t.brand.id === b.id);
  const brand = { id: b.id, name: b.name, slug: b.slug, logo_url: b.logo_url ?? null };
  const sources = (src.data ?? []) as any[];
  const orders: Order[] = ((wo.data ?? []) as any[]).map((o) => {
    const ts = sortSteps(tasks.filter((t) => t.workOrderId === o.id));
    const s = sources.find((x) => x.work_order_id === o.id);
    return {
      id: o.id, title: o.title, kind: o.kind, kindLabel: workOrderKindLabel(o.kind), frontId: o.front_id, periodStart: o.period_start, periodEnd: o.period_end, due: o.internal_due_date ?? o.requested_due_date ?? o.period_end,
      tasks: ts, progress: progressOf(ts), external: externalStatus(ts),
      source: s ? { module: s.source_module, type: s.source_type, title: o.title, status: o.status, url: s.source_url } : null,
    };
  });
  return {
    brand: { id: b.id, name: b.name, slug: b.slug, logoUrl: b.logo_url ?? null, primary: b.primary_color ?? null, accent: b.accent_color ?? null },
    modules: brandModules(b),
    channels: ch.data ?? [],
    fronts: ((fr.data ?? []) as Front[]).map((f) => ({ front: f, brand, ...frontRisk(f), period: frontPeriod(f) })),
    orders, loose: tasks.filter((t) => !t.workOrderId), owners: ow.data ?? [], defaults, templates,
  };
}

/** Prévia do modelo numa entrega: responsável e prazo pelo que o cliente definiu. */
export function previewTemplate(template: ExecTemplate, owners: Owner[], due: string | null, likeSuspended = true) {
  return template.tasks.filter((item: ExecItem) => !/^avaliação interna(?:\s|$)/i.test(item.title.trim()) && !(likeSuspended && isExternalReview(item.title))).map((item: ExecItem) => {
    const toLike = !!item.like_approval && !likeSuspended;
    const cfg = owners.find((o) => o.task_title.toLowerCase() === item.title.toLowerCase());
    const days = cfg?.days_before ?? item.days_before ?? 0;
    return { title: item.title, sector: item.sector, owner: cfg?.owner_name ?? null, due: due ? toISO(addDays(localDate(due), -days)) : null, review: !!item.requires_review, like: toLike, material: toLike ? item.material_type ?? "post" : null };
  });
}

// ----- escrita ----------------------------------------------------------------

const appliedDemoTemplates = new Set<string>();
export async function applyExecTemplate(d: ClientOps, order: Order, template: ExecTemplate) {
  if (isDemoMode()) {
    const key = `${order.id}:${template.id}`;
    if (appliedDemoTemplates.has(key)) return 0;
    const ops = demoOps();
    const rows = previewTemplate(template, mergeOwners(d.owners, d.defaults), order.due);
    const front = d.fronts.find((f) => f.front.id === order.frontId);
    for (const r of rows) ops.tasks.push({ id: uid("t"), title: r.title, brand: { id: d.brand.id, name: d.brand.name, slug: d.brand.slug }, frontId: order.frontId, frontName: front?.front.name ?? null, workOrderId: order.id, status: "Parada", owner: r.owner, due: r.due, sector: r.sector, note: null, requiresReview: r.review, since: new Date().toISOString(), remindedAt: null, likeMaterial: r.material });
    appliedDemoTemplates.add(key);
    return rows.length;
  }
  return applyTemplateToWorkOrder(template as never, { brandId: d.brand.id, workOrderId: order.id, frontId: order.frontId, dueDate: order.due });
}

/**
 * Criação em lote: já existe um registro igual (mesmo cliente, título e prazo) criado nas últimas 36 horas?
 * Evita duplicar quando a pessoa clica de novo, recarrega a página ou repete depois de um sucesso parcial.
 */
export async function findRecentTwin(brandId: string, kind: "order" | "task", title: string, due: string | null): Promise<string | null> {
  const t = title.trim();
  if (isDemoMode()) {
    if (kind === "task") return demoOps().tasks.find((x) => x.brand.id === brandId && x.title === t && (x.due ?? null) === due && !x.workOrderId)?.id ?? null;
    for (const [slug, c] of store) if (demoBrandOf.get(slug) === brandId) return c.orders.find((x) => x.title === t && (x.due ?? null) === due && !x.frontId && !x.source && !x.id.endsWith("-avulso"))?.id ?? null;
    return null;
  }
  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  let q = kind === "order"
    ? db.from("workspace_work_orders").select("id").eq("brand_id", brandId).eq("title", t).gte("created_at", since)
    : db.from("workspace_tasks").select("id").eq("brand_id", brandId).eq("title", t).is("work_order_id", null).gte("created_at", since);
  const col = kind === "order" ? "internal_due_date" : "due_date";
  q = due ? q.eq(col, due) : q.is(col, null);
  const { data, error } = await q.limit(1);
  if (error) throw error;
  return data?.[0]?.id ?? null;
}

export async function createOrder(d: ClientOps, input: { title: string; due: string | null; kind: string }): Promise<Order> {
  const id = uid("wo");
  const base = { id, title: input.title, kind: input.kind, kindLabel: workOrderKindLabel(input.kind), frontId: null, periodStart: null, periodEnd: null, due: input.due, source: null };
  if (isDemoMode()) { demoFailure(d.brand.slug); demoClient(d.brand.slug, d.brand.id, d.brand.name).orders.unshift(base); }
  else {
    const { data, error } = await db.from("workspace_work_orders").insert({ brand_id: d.brand.id, title: input.title, kind: input.kind, internal_due_date: input.due, status: "Aberta" }).select("id").single();
    if (error) throw error;
    base.id = data.id;
  }
  return { ...base, tasks: [], progress: { done: 0, total: 0, percent: 0 }, external: "Recebido" };
}

export async function updateOrder(d: ClientOps, id: string, input: { title: string; due: string | null; kind: string; periodStart: string | null; periodEnd: string | null }) {
  if (isDemoMode()) {
    const o = demoClient(d.brand.slug, d.brand.id, d.brand.name).orders.find((x) => x.id === id);
    if (o) Object.assign(o, { title: input.title, due: input.due, kind: input.kind, kindLabel: workOrderKindLabel(input.kind), periodStart: input.periodStart, periodEnd: input.periodEnd });
    return;
  }
  const { error } = await db.from("workspace_work_orders").update({ title: input.title, internal_due_date: input.due, kind: input.kind, period_start: input.periodStart, period_end: input.periodEnd }).eq("id", id);
  if (error) throw error;
}

/**
 * Ordem do fluxo dentro da entrega: pelo número da etapa (priority), nunca pela data.
 * Etapas antigas sem número (999) ficam depois, na ordem de prazo em que já apareciam.
 */
function demoSafeOrders(d: ClientOps, orderId: string | null): number[] {
  const steps = orderId ? d.orders.find((o) => o.id === orderId)?.tasks ?? [] : d.loose;
  return steps.map((t, i) => (t.order == null || t.order >= 999 ? i + 1 : t.order));
}

export function sortSteps<T extends { order?: number | null; due: string | null; title: string }>(list: T[]): T[] {
  const n = (t: T) => (t.order == null || t.order >= 999 ? Number.MAX_SAFE_INTEGER : t.order);
  return [...list].sort((a, b) => n(a) - n(b) || (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title, "pt-BR"));
}

/** Grava a ordem escolhida: posição 1..n na sequência recebida. */
export async function reorderSteps(ids: string[]) {
  if (isDemoMode()) { const ops = demoOps(); ids.forEach((id, i) => { const t = ops.tasks.find((x) => x.id === id); if (t) t.order = i + 1; }); return; }
  const results = await Promise.all(ids.map((id, i) => db.from("workspace_tasks").update({ priority: i + 1 }).eq("id", id)));
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

/** Apaga etapas (uma, várias ou todas da entrega). A entrega continua existindo. */
export async function deleteSteps(ids: string[]) {
  if (!ids.length) return;
  if (isDemoMode()) { const ops = demoOps(); ops.tasks = ops.tasks.filter((t) => !ids.includes(t.id)); return; }
  const { error } = await db.from("workspace_tasks").delete().in("id", ids);
  if (error) throw error;
}

export async function addTask(d: ClientOps, orderId: string | null, title: string) {
  // Nova etapa entra no fim do fluxo da entrega.
  const last = Math.max(0, ...demoSafeOrders(d, orderId));
  if (isDemoMode()) { demoOps().tasks.push({ id: uid("t"), title, brand: { id: d.brand.id, name: d.brand.name, slug: d.brand.slug }, frontId: null, frontName: null, workOrderId: orderId, status: "Parada", order: last + 1, owner: null, due: null, sector: null, note: null, requiresReview: false, since: new Date().toISOString(), remindedAt: null, likeMaterial: null }); return; }
  const { error } = await db.from("workspace_tasks").insert({ brand_id: d.brand.id, work_order_id: orderId, title, status: "Parada", priority: last + 1 });
  if (error) throw error;
}

/** Nova etapa já com responsável e prazo, na posição indicada do fluxo. Devolve o id. */
export async function createStep(d: ClientOps, order: Pick<Order, "id" | "frontId">, input: { title: string; owner: string | null; due: string | null }, position: number): Promise<string> {
  if (isDemoMode()) {
    const id = uid("t");
    const front = d.fronts.find((f) => f.front.id === order.frontId);
    demoOps().tasks.push({ id, title: input.title, brand: { id: d.brand.id, name: d.brand.name, slug: d.brand.slug }, frontId: order.frontId, frontName: front?.front.name ?? null, workOrderId: order.id, status: "Parada", order: position, owner: input.owner, due: input.due, sector: null, note: null, requiresReview: false, since: new Date().toISOString(), remindedAt: null, likeMaterial: null });
    return id;
  }
  const { data, error } = await db.from("workspace_tasks").insert({ brand_id: d.brand.id, work_order_id: order.id, front_id: order.frontId, title: input.title, status: "Parada", priority: position, due_date: input.due }).select("id").single();
  if (error) throw error;
  // Responsável pelo mesmo caminho das outras telas (liga a conta quando houver).
  if (input.owner) await patchTask(data.id, { owner: input.owner });
  return data.id as string;
}

export async function createDeliveryForFront(d: ClientOps, frontId: string) {
  const front = d.fronts.find((x) => x.front.id === frontId);
  if (!front) throw new Error("Frente não encontrada.");
  const period = frontPeriod(front.front);
  if (isDemoMode()) {
    const client = demoClient(d.brand.slug, d.brand.id, d.brand.name);
    const exists = client.orders.find((o) => o.frontId === frontId && o.periodStart === period.start && o.periodEnd === period.end);
    if (exists) return exists.id;
    const id = uid("wo");
    client.orders.unshift({ id, title: `${front.front.name} · ${period.start.slice(8, 10)}/${period.start.slice(5, 7)} a ${period.end.slice(8, 10)}/${period.end.slice(5, 7)}`, kind: "content_cycle", kindLabel: workOrderKindLabel("content_cycle"), frontId, periodStart: period.start, periodEnd: period.end, due: period.start, source: null });
    return id;
  }
  const result = await ensureFrontWorkOrder(front.front, period);
  return result.workOrderId;
}

export type FrontInput = { name: string; recurrence: string; lead_days: number; approved_until: string | null; pending_start: string | null; pending_end: string | null; one_off_date: string | null; template_id: string | null };
export async function saveFront(d: ClientOps, id: string | null, input: FrontInput) {
  if (isDemoMode()) {
    const ops = demoOps();
    if (id) { const f = ops.fronts.find((x) => x.front.id === id); if (f) Object.assign(f.front, input); return; }
    const front = { id: uid("fr"), brand_id: d.brand.id, order_index: d.fronts.length, created_at: "", updated_at: "", ...input } as Front;
    ops.fronts.push({ front, brand: { id: d.brand.id, name: d.brand.name, slug: d.brand.slug, logo_url: null }, ...frontRisk(front), period: frontPeriod(front) });
    return;
  }
  if (id) await updateFront(id, input as never);
  else await createFront({ brand_id: d.brand.id, ...input } as never);
}

export async function saveOwners(d: ClientOps, rows: Owner[]) {
  if (isDemoMode()) { demoClient(d.brand.slug, d.brand.id, d.brand.name).owners = structuredClone(rows); return; }
  const names = [...new Set(rows.map((r) => r.owner_name).filter((name): name is string => !!name))];
  const ids = new Map(await Promise.all(names.map(async (name) => [name, await resolveOwnerId(name)] as const)));
  const { error } = await db.from("workspace_client_task_owners").upsert(rows.map((r) => ({ brand_id: d.brand.id, task_title: r.task_title.trim(), owner_name: r.owner_name, owner_id: r.owner_name ? ids.get(r.owner_name) ?? null : null, days_before: r.days_before })), { onConflict: "brand_id,task_title" });
  if (error) throw error;
}

export async function saveChannel(d: ClientOps, id: string | null, patch: { name?: string; status?: string }) {
  if (isDemoMode()) {
    const c = demoClient(d.brand.slug, d.brand.id, d.brand.name);
    if (id) c.channels = c.channels.map((x) => (x.id === id ? { ...x, ...patch } : x));
    else c.channels.push({ id: uid("c"), name: patch.name ?? "Canal", status: patch.status ?? "planejado" });
    return;
  }
  if (id) await updateChannel(id, patch as never);
  else await createChannel({ brand_id: d.brand.id, name: patch.name ?? "Canal", status: patch.status ?? "planejado", order_index: d.channels.length } as never);
}

export { WORK_STATUSES };
