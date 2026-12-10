// ---------------------------------------------------------------------------
// WORKSPACE — operação (páginas 12–15)
//
// Frentes com risco de cobertura, tarefas nas 7 etapas oficiais e entregas de
// ciclo. Com Supabase, lê workspace_fronts / workspace_tasks e usa as RPCs
// idempotentes; sem banco, usa o roster real de clientes em memória.
// ---------------------------------------------------------------------------
import { getModuleState } from "@/lib/modules";
import { supabase } from "@/integrations/supabase/client";
import { ROSTER } from "@/lib/clients-data";
import { addDays, frontPeriod, frontRisk, listFrontsWithRisk, toISO, today, updateFront, updateTask, WORK_STATUSES, type Front, type FrontWithRisk, type WorkStatus } from "@/lib/workspace-data";
import { ensureFrontWorkOrder } from "@/lib/work-orders";
import { isDemoMode } from "@/lib/home-data";
import { demoCloseBooking, demoSyncStatus } from "@/lib/review-agenda-data";

const db = supabase as any;
const iso = (n: number) => toISO(addDays(today(), n));
const nowISO = () => new Date().toISOString();

export type OpsTask = {
  id: string;
  title: string;
  /** Posição da etapa dentro da entrega (1, 2, 3…). Não muda quando a data muda. */
  order?: number | null;
  brand: { id: string; name: string; slug: string };
  frontId: string | null;
  frontName: string | null;
  workOrderId: string | null;
  /** Entrega (card) a que a tarefa pertence: título e período, ex.: "Feed" · 01/11–15/11. */
  orderTitle?: string | null;
  orderPeriod?: { start: string | null; end: string | null } | null;
  /** Dia de entrega combinado pela liderança (o prazo passa a ser esse dia). */
  deliveryAgreedAt?: string | null;
  /** Prazo de entrega do card (entrega) a que a tarefa pertence. */
  orderDue?: string | null;
  status: WorkStatus;
  owner: string | null;
  due: string | null;
  sector: string | null;
  note: string | null;
  requiresReview: boolean;
  /** Desde quando está na etapa atual (para “aguardando o cliente há N dias”). */
  since: string;
  remindedAt: string | null;
  likeMaterial: string | null;
  time?: string | null;
  location?: string | null;
  urgency?: string | null;
  highlighted?: boolean;
  pinned?: boolean;
  reviewChecklist?: string | null;
  reviewText?: string | null;
  attachments?: { name: string; url: string }[];
  completedAt?: string | null;
  ownerId?: string | null;
  clientVisible?: boolean;
  reviewOwnerId?: string | null;
  reviewPriority?: number;
  reviewPosition?: number;
  reviewAt?: string | null;
  /** Ordem no quadro do dia da pessoa (arrastar para cima/baixo). */
  dayPosition?: number | null;
  /** Demanda offline: surgiu fora do planejamento, mas é uma tarefa completa (pode ter cliente, material e avaliação). */
  offline?: boolean;
  /** Outras pessoas que fazem a demanda junto (ex.: gravação a dois). A tarefa entra na agenda de todas. */
  coOwnerIds?: string[];
};

export const DONE: WorkStatus = "Concluído";

/** Situação do material com o cliente, depois que a equipe concluiu (Controle de cobertura). */
export type ClientStatus = "nao_enviado" | "enviado" | "em_analise" | "ajustes";
export const CLIENT_STATUS_LABEL: Record<ClientStatus, string> = { nao_enviado: "Ainda não enviado", enviado: "Enviado ao cliente", em_analise: "Em análise pelo cliente", ajustes: "Cliente pediu ajustes" };
/** "Equipe concluiu até" e a situação com o cliente (colunas novas; leitura tolerante enquanto o banco não tiver). */
export function teamProgress(front: unknown): { teamDone: string | null; clientStatus: ClientStatus | null; clientStatusAt: string | null } {
  const f = (front ?? {}) as { team_done_until?: string | null; client_status?: ClientStatus | null; client_status_at?: string | null };
  return { teamDone: f.team_done_until ?? null, clientStatus: f.client_status ?? null, clientStatusAt: f.client_status_at ?? null };
}

const ddmm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : null);
/**
 * Onde a tarefa se encaixa: frente e entrega (card) com o período, ex.: "Feed · 01/11 - 15/11".
 * O título da entrega já costuma trazer o período ("[01/11 - 15/11]"); sem entrega, só a frente.
 */
export function taskContext(t: Pick<OpsTask, "orderTitle" | "orderPeriod" | "frontName">): string | null {
  const order = t.orderTitle?.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim() || null;
  const period = !order || !/\d{2}\/\d{2}/.test(order) ? (t.orderPeriod && (t.orderPeriod.start || t.orderPeriod.end) ? [ddmm(t.orderPeriod.start), ddmm(t.orderPeriod.end)].filter(Boolean).join(" - ") : null) : null;
  const front = t.frontName && !(order ?? "").toLowerCase().includes(t.frontName.toLowerCase()) ? t.frontName : null;
  return [front, order, period].filter(Boolean).join(" · ") || null;
}
export const isLateTask = (t: OpsTask) => !!t.due && t.due < iso(0) && t.status !== DONE;
export const daysSince = (isoDate: string) => Math.max(0, Math.round((today().getTime() - new Date(isoDate.slice(0, 10) + "T00:00:00").getTime()) / 86_400_000));

// ----- exemplo em memória -----------------------------------------------------

const TEAM = ["Helena Duarte", "Rafael Monteiro", "Camila Rocha", "Bruno Tavares", "Marina Lopes", "Theo Almeida"];
const FEED_STEPS: [string, string, string | null][] = [["Estratégia", "Planejamento", null], ["Roteiros", "Conteúdo", "roteiro"], ["Pré produção", "Estratégia", null], ["Briefing", "Criação / Entrega", null], ["Artes", "Criação / Entrega", "carrossel"], ["Vídeos", "Criação / Entrega", "video"], ["Legendas", "Criação / Entrega", "texto"]];
type DemoOps = { fronts: FrontWithRisk[]; tasks: OpsTask[]; cycles: Map<string, string> };
let store: DemoOps | null = null;

function buildDemo(): DemoOps {
  const fronts: FrontWithRisk[] = [];
  const tasks: OpsTask[] = [];
  let n = 0;
  ROSTER.forEach(([name, slug, , fr], ci) => {
    const brand = { id: `b-${slug}`, name, slug, logo_url: null };
    fr.forEach(([fname, until, lead], fi) => {
      const front: Front = { id: `${slug}-${fi}`, brand_id: brand.id, name: fname, recurrence: "weekly", approved_until: until, lead_days: lead, one_off_date: null, pending_start: null, pending_end: null, order_index: fi, template_id: null, created_at: nowISO(), updated_at: nowISO() } as Front;
      fronts.push({ front, brand, ...frontRisk(front), period: frontPeriod(front) });
      // Ciclo em andamento: as etapas do modelo Feed em pontos diferentes do fluxo.
      const stageAt = (ci + fi * 3) % 7;
      FEED_STEPS.forEach(([title, sector, like], si) => {
        if (fname !== "Feed" && si > 4) return;
        const status: WorkStatus = si < stageAt ? DONE : si === stageAt ? (WORK_STATUSES[(ci + fi) % 6] as WorkStatus) : "Parada";
        const due = iso(((ci + si) % 7) - 2);
        tasks.push({
          id: `t${++n}`, title: `${title} · ${fname}`, brand: { id: brand.id, name, slug }, frontId: front.id, frontName: fname, workOrderId: `wo-${front.id}`, orderTitle: `${fname} · ciclo atual`, orderPeriod: { start: iso(-6), end: iso(8) },
          status, owner: (ci + si) % 9 === 0 ? null : TEAM[(ci + si) % TEAM.length], due, sector, note: null, requiresReview: !!like,
          since: new Date(Date.now() - (((ci + si) % 6) + 1) * 86400e3).toISOString(), remindedAt: null, likeMaterial: like,
        });
      });
    });
  });
  // A pessoa do exemplo (Helena) tem algumas tarefas para hoje.
  tasks.filter((t) => t.status !== DONE && t.due && t.due <= iso(0)).slice(0, 4).forEach((t, i) => { t.owner = "Helena Duarte"; if (i < 2) t.due = iso(0); });
  // Demandas offline do exemplo: surgiram fora do planejamento, com vencimentos diferentes.
  const offBrand = (slug: string) => { const t = tasks.find((x) => x.brand.slug === slug); return t ? t.brand : tasks[0].brand; };
  tasks.push(
    { id: "off1", title: "Confirmar gravação com o cliente", brand: offBrand("emporium"), frontId: null, frontName: null, workOrderId: null, status: "Parada", owner: "Rafael Monteiro", due: iso(0), time: "10:00", sector: "Atendimento", note: "Cliente pediu por WhatsApp para confirmar o horário da gravação de sexta.", requiresReview: false, since: nowISO(), remindedAt: null, likeMaterial: null, offline: true },
    { id: "off2", title: "Arte extra para o Dia do Cliente", brand: offBrand("zelus"), frontId: null, frontName: null, workOrderId: null, status: "Iniciada", owner: "Camila Rocha", due: iso(2), time: null, sector: "Criação / Entrega", note: "Pedido de última hora: um post estático.", requiresReview: true, since: nowISO(), remindedAt: null, likeMaterial: null, offline: true, urgency: "urgente" },
  );
  // Exemplo do portal: duas demandas da Fina compartilhadas com a cliente.
  tasks.filter((t) => t.brand.slug === "fina-fragrancia").slice(0, 2).forEach((t) => { t.clientVisible = true; });
  return { fronts, tasks, cycles: new Map() };
}
const demo = () => (store ??= buildDemo());
/** Acesso ao exemplo em memória para as telas de operação por cliente. */
export const demoOps = () => demo();

// ----- leitura ----------------------------------------------------------------

export async function listOpsFronts(): Promise<FrontWithRisk[]> {
  if (isDemoMode()) {
    const d = demo();
    d.fronts = d.fronts.map((f) => ({ ...f, ...frontRisk(f.front), period: frontPeriod(f.front) }));
    const order = { red: 0, orange: 1, yellow: 2, green: 3 } as const;
    return structuredClone(d.fronts).sort((a, b) => order[a.level] - order[b.level] || a.slack - b.slack);
  }
  return listFrontsWithRisk();
}

export async function listOpsTasks(): Promise<OpsTask[]> { return fetchOpsTasks(); }
export async function listOpsTasksForBrand(brandId: string): Promise<OpsTask[]> { return fetchOpsTasks(brandId); }
async function fetchOpsTasks(brandId?: string): Promise<OpsTask[]> {
  if (isDemoMode()) return structuredClone(demo().tasks.filter((t) => !brandId || t.brand.id === brandId));
  const data: any[] = [];
  for (let offset = 0; ; offset += 500) {
    let query = db.from("workspace_tasks")
      .select("*, brands!inner(id, name, slug, status), workspace_fronts(name), workspace_work_orders(title, period_start, period_end, internal_due_date, requested_due_date)")
      .or("status.is.null,status.neq.arquivado", { referencedTable: "brands" })
      .order("due_date", { ascending: true, nullsFirst: false }).order("id")
      .range(offset, offset + 499);
    if (brandId) query = query.eq("brand_id", brandId);
    const page = await query;
    if (page.error) throw page.error;
    data.push(...(page.data ?? []));
    if ((page.data?.length ?? 0) < 500) break;
  }
  return ((data ?? []) as any[]).filter((t) => !t.archived_internal_step).map((t) => ({
    clientVisible: !!t.client_visible, reviewOwnerId: t.review_owner_id, reviewPriority: t.review_priority ?? 0, reviewPosition: t.review_position ?? 0, reviewAt: t.review_at,
    id: t.id, title: t.title, order: t.priority ?? null, brand: t.brands, frontId: t.front_id, frontName: t.workspace_fronts?.name ?? null, workOrderId: t.work_order_id, orderTitle: t.workspace_work_orders?.title ?? null, orderDue: t.workspace_work_orders ? t.workspace_work_orders.internal_due_date ?? t.workspace_work_orders.requested_due_date ?? t.workspace_work_orders.period_end ?? null : null, orderPeriod: t.workspace_work_orders ? { start: t.workspace_work_orders.period_start, end: t.workspace_work_orders.period_end } : null,
    status: t.status, owner: t.owner_name, due: t.due_date, sector: t.sector, note: t.note, requiresReview: !!t.requires_review,
    since: t.updated_at ?? t.started_at ?? nowISO(), remindedAt: null, likeMaterial: t.like_approval ? t.material_type ?? "post" : null,
    time: t.event_time, location: t.location, urgency: t.urgency, highlighted: !!t.highlighted, pinned: !!t.pinned, reviewChecklist: t.review_checklist, reviewText: t.review_text, attachments: Array.isArray(t.attachments) ? t.attachments : [], completedAt: t.completed_at, ownerId: t.owner_id, deliveryAgreedAt: t.delivery_agreed_at ?? null, dayPosition: t.day_position ?? null, offline: !!t.offline, coOwnerIds: Array.isArray(t.co_owner_ids) ? t.co_owner_ids : [],
  }));
}

export async function myName(): Promise<string> {
  if (isDemoMode()) return "Helena Duarte";
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) return "";
  const { data: p } = await db.from("profiles").select("display_name, email").eq("id", id).maybeSingle();
  return p?.display_name ?? p?.email ?? "";
}

// ----- escrita ----------------------------------------------------------------

export const EXTERNAL: WorkStatus = "Avaliação externa";
/** Conclusão operacional não registra uma decisão do cliente no Like. */
export async function setTaskStatus(id: string, status: WorkStatus, opts: { from?: WorkStatus; override?: boolean } = {}) {
  if (isDemoMode()) {
    const t = demo().tasks.find((x) => x.id === id);
    if (t) { const from = t.status; t.status = status; t.since = nowISO(); t.completedAt = status === DONE ? toISO(today()) : null; demoSyncStatus(id, from, status); }
    return;
  }
  await updateTask(id, { status, completed_at: status === DONE ? nowISO() : null, ...(status === "Iniciada" ? { started_at: nowISO() } : {}) } as never);
}

export type TaskPatch = Partial<Pick<OpsTask, "attachments" | "clientVisible" | "reviewOwnerId" | "reviewPriority" | "reviewPosition" | "reviewAt" | "owner" | "due" | "note" | "sector" | "title" | "time" | "location" | "urgency" | "highlighted" | "pinned" | "requiresReview" | "reviewChecklist" | "reviewText" | "likeMaterial" | "dayPosition" | "offline" | "coOwnerIds">>;
export async function patchTask(id: string, patch: TaskPatch) {
  if (isDemoMode()) { const t = demo().tasks.find((x) => x.id === id); if (t) Object.assign(t, patch); return; }
  const row: Record<string, unknown> = {};
  if ("clientVisible" in patch) row.client_visible = patch.clientVisible;
  if ("reviewOwnerId" in patch) row.review_owner_id = patch.reviewOwnerId;
  if ("reviewPriority" in patch) row.review_priority = patch.reviewPriority;
  if ("reviewPosition" in patch) row.review_position = patch.reviewPosition;
  if ("reviewAt" in patch) row.review_at = patch.reviewAt;
  if ("owner" in patch) {
    row.owner_name = patch.owner;
    row.owner_id = await resolveOwnerId(patch.owner ?? null);
  }
  if ("due" in patch) row.due_date = patch.due;
  if ("note" in patch) row.note = patch.note;
  if ("sector" in patch) row.sector = patch.sector;
  if ("title" in patch) row.title = patch.title;
  if ("time" in patch) row.event_time = patch.time;
  if ("location" in patch) row.location = patch.location;
  if ("urgency" in patch) row.urgency = patch.urgency;
  if ("highlighted" in patch) row.highlighted = patch.highlighted;
  if ("pinned" in patch) row.pinned = patch.pinned;
  if ("requiresReview" in patch) row.requires_review = patch.requiresReview;
  if ("reviewChecklist" in patch) row.review_checklist = patch.reviewChecklist;
  if ("reviewText" in patch) row.review_text = patch.reviewText;
  if ("offline" in patch) row.offline = !!patch.offline;
  if ("coOwnerIds" in patch) row.co_owner_ids = patch.coOwnerIds ?? [];
  if ("dayPosition" in patch) row.day_position = patch.dayPosition ?? null;
  if ("attachments" in patch) row.attachments = patch.attachments ?? [];
  if ("likeMaterial" in patch) { row.like_approval = !!patch.likeMaterial; row.material_type = patch.likeMaterial || null; }
  await updateTask(id, row as never);
}

/** Cria (ou devolve) a entrega do próximo ciclo da frente — nunca duplica. */
/** Edição rápida da frente (Controle e Home): último aprovado e antecedência. */
export async function patchFront(id: string, patch: { approved_until?: string | null; lead_days?: number; recurrence?: string; pending_start?: string | null; pending_end?: string | null; team_done_until?: string | null; client_status?: ClientStatus | null; client_status_at?: string | null }) {
  if (isDemoMode()) {
    const f = demo().fronts.find((x) => x.front.id === id);
    if (f) { Object.assign(f.front, patch); Object.assign(f, frontRisk(f.front), { period: frontPeriod(f.front) }); }
    return;
  }
  await updateFront(id, patch as never);
}

export async function ensureCycle(f: FrontWithRisk): Promise<{ created: boolean; workOrderId: string }> {
  if (isDemoMode()) {
    const d = demo();
    const key = `${f.front.id}:${f.period.start}:${f.period.end}`;
    if (d.cycles.has(key)) return { created: false, workOrderId: d.cycles.get(key)! };
    const id = `wo-${Math.random().toString(36).slice(2, 8)}`;
    d.cycles.set(key, id);
    return { created: true, workOrderId: id };
  }
  const r = await ensureFrontWorkOrder(f.front, f.period);
  return { created: r.created, workOrderId: r.workOrderId };
}

/** Lembrete ao cliente sobre um material parado em Avaliação externa. */
export async function remindClient(task: OpsTask) {
  if (isDemoMode()) { const t = demo().tasks.find((x) => x.id === task.id); if (t) t.remindedAt = nowISO(); return; }
  const { data, error } = await db.rpc("echo_remind_task", { p_task: task.id });
  if (error) throw error;
  if (!data) throw new Error("Nenhuma nova notificação: não há material pendente vinculado, ou o lembrete de hoje já foi registrado.");
}

/** Tempo real: quando uma frente muda (ex.: aprovação no Like), avisa quem está vendo. */
export function subscribeFronts(onChange: (frontId: string) => void) {
  if (isDemoMode()) return () => undefined;
  const ch = supabase.channel("echo-fronts").on("postgres_changes" as never, { event: "UPDATE", schema: "public", table: "workspace_fronts" }, (payload: any) => onChange(payload.new?.id)).subscribe();
  return () => { supabase.removeChannel(ch); };
}

/** Simulação do Like no modo demonstração: aprova um post e avança a cobertura. */
export function demoApprove(frontId: string, until: string) {
  if (!isDemoMode()) return;
  const f = demo().fronts.find((x) => x.front.id === frontId);
  if (f) f.front.approved_until = until;
}

// ----- Demandas: criar, ações em massa (com desfazer) --------------------------------

/** Só no modo demonstração: simula falha de conexão para um cliente (teste de lote parcial). */
export function demoFailure(slug: string) {
  const fail = (globalThis as { __echoDemoFail?: string[] }).__echoDemoFail;
  if (isDemoMode() && fail?.includes(slug)) throw new Error("Falha de conexão simulada (modo demonstração).");
}

export async function resolveOwnerId(name: string | null): Promise<string | null> {
  if (!name) return null;
  const [profiles, roles] = await Promise.all([
    supabase.from("profiles").select("id, display_name, email").eq("active", true),
    supabase.from("user_roles").select("user_id").in("role", ["agency_admin", "agency_member"]),
  ]);
  if (profiles.error) throw profiles.error;
  if (roles.error) throw roles.error;
  const agency = new Set((roles.data ?? []).map((r) => r.user_id));
  const matches = (profiles.data ?? []).filter((p) => agency.has(p.id) && (p.display_name || p.email) === name);
  if (matches.length > 1) throw new Error("Existem pessoas com o mesmo nome. Diferencie os nomes no cadastro da equipe.");
  return matches[0]?.id ?? null;
}

export async function createOpsTask(input: { brand: { id: string; name: string; slug: string }; workOrderId: string | null; title: string; sector: string | null; owner: string | null; due: string | null; time?: string | null; note?: string | null; offline?: boolean; requiresReview?: boolean; urgency?: string | null; order?: number | null }): Promise<string | null> {
  if (isDemoMode()) {
    demoFailure(input.brand.slug);
    const id = `t-${Math.random().toString(36).slice(2, 8)}`;
    demo().tasks.push({ id, title: input.title, brand: input.brand, frontId: null, frontName: null, workOrderId: input.workOrderId, status: "Parada", owner: input.owner, due: input.due, time: input.time ?? null, sector: input.sector, note: input.note ?? null, requiresReview: !!input.requiresReview, since: nowISO(), remindedAt: null, likeMaterial: null, offline: !!input.offline, urgency: input.urgency ?? null, order: input.order ?? null });
    return id;
  }
  const ownerId = await resolveOwnerId(input.owner);
  const row: Record<string, unknown> = { owner_id: ownerId, brand_id: input.brand.id, work_order_id: input.workOrderId, title: input.title, sector: input.sector, owner_name: input.owner, due_date: input.due, event_time: input.time || null, note: input.note ?? null, status: "Parada", requires_review: !!input.requiresReview };
  if (input.offline) row.offline = true;
  if (input.urgency) row.urgency = input.urgency;
  if (input.order != null) row.priority = input.order; // posição da etapa dentro da demanda
  const { data, error } = await db.from("workspace_tasks").insert(row).select("id").maybeSingle();
  if (error) throw error;
  return (data as { id?: string } | null)?.id ?? null;
}

type Snapshot = Pick<OpsTask, "id" | "status" | "owner" | "due" | "sector">;
/** Aplica a mesma mudança a várias tarefas e devolve como desfazer. */
export async function bulkUpdate(tasks: OpsTask[], change: { status?: WorkStatus; owner?: string | null; shiftDays?: number; sector?: string | null }): Promise<() => Promise<void>> {
  const before: Snapshot[] = tasks.map((t) => ({ id: t.id, status: t.status, owner: t.owner, due: t.due, sector: t.sector }));
  for (const t of tasks) {
    if (change.status) await setTaskStatus(t.id, change.status, { from: t.status });
    const p: TaskPatch = {};
    if ("owner" in change) p.owner = change.owner ?? null;
    if ("sector" in change) p.sector = change.sector ?? null;
    if (change.shiftDays && t.due) p.due = toISO(addDays(new Date(t.due + "T00:00:00"), change.shiftDays));
    if (Object.keys(p).length) await patchTask(t.id, p);
  }
  return async () => {
    for (const b of before) {
      if (change.status) await setTaskStatus(b.id, b.status, { override: true });
      await patchTask(b.id, { owner: b.owner, due: b.due, sector: b.sector });
    }
  };
}

// ----- Calendário: camadas de publicações aprovadas e reuniões -----------------------

export type CalendarLayerItem = { id: string; kind: "publicacao" | "reuniao"; title: string; date: string; brand: { name: string; slug: string } };
export async function listCalendarLayers(): Promise<CalendarLayerItem[]> {
  if (isDemoMode()) {
    const b = (slug: string, name: string) => ({ slug, name });
    return [
      { id: "p1", kind: "publicacao", title: "Carrossel “Notas de outono”", date: iso(2), brand: b("fina-fragrancia", "Fina Fragrância") },
      { id: "p2", kind: "publicacao", title: "Reels de lançamento", date: iso(5), brand: b("zelus", "Zelus") },
      { id: "p3", kind: "publicacao", title: "Guia: como guardar seu perfume", date: iso(4), brand: b("fina-fragrancia", "Fina Fragrância") },
      { id: "p4", kind: "publicacao", title: "Stories da semana", date: iso(1), brand: b("eliza", "Eliza") },
      { id: "m1", kind: "reuniao", title: "Alinhamento mensal", date: iso(3), brand: b("fina-fragrancia", "Fina Fragrância") },
      { id: "m2", kind: "reuniao", title: "Aprovação do plano de novembro", date: iso(8), brand: b("dra-giuliana", "Dra. Giuliana") },
    ];
  }
  const [pubs, meets] = await Promise.all([
    db.from("conteudos").select("id, title, publish_date, status, brands!inner(name, slug)").in("status", ["aprovada", "produzida", "publicada"]).not("publish_date", "is", null),
    db.from("espaco360_meetings").select("id, title, meeting_date, brands!inner(name, slug)"),
  ]);
  return [
    ...((pubs.data ?? []) as any[]).map((p) => ({ id: p.id, kind: "publicacao" as const, title: p.title, date: String(p.publish_date).slice(0, 10), brand: p.brands })),
    ...((meets.data ?? []) as any[]).map((m) => ({ id: m.id, kind: "reuniao" as const, title: m.title, date: String(m.meeting_date).slice(0, 10), brand: m.brands })),
  ];
}

/** Link "Adicionar ao Google Agenda" para uma tarefa com prazo (dia inteiro). */
export function googleCalendarLink(t: OpsTask) {
  if (!t.due) return null;
  const start = t.due.replace(/-/g, "");
  const endD = addDays(new Date(t.due + "T00:00:00"), 1);
  const end = toISO(endD).replace(/-/g, "");
  const params = new URLSearchParams({ action: "TEMPLATE", text: `${t.title} · ${t.brand.name}`, dates: `${start}/${end}`, details: `${t.frontName ? `Frente ${t.frontName} · ` : ""}Etapa: ${t.status}\nEcho · Workspace` });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}


// ----- Avaliações internas (página 15) ------------------------------------------------

export type TaskReview = { id: string; taskId: string; scope: "interna" | "externa" | "externa_excecao"; decision: "aprovado" | "ajuste"; phrases: string[]; comment: string | null; checklist: { item: string; ok: boolean }[]; reviewer: string | null; at: string };
const demoReviews: TaskReview[] = [];

export async function listTaskReviews(taskId: string): Promise<TaskReview[]> {
  if (isDemoMode()) return demoReviews.filter((r) => r.taskId === taskId).sort((a, b) => b.at.localeCompare(a.at));
  const { data } = await db.from("workspace_reviews").select("*").eq("task_id", taskId).order("created_at", { ascending: false });
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, taskId: r.task_id, scope: r.scope, decision: r.decision, phrases: r.phrases ?? [], comment: r.comment, checklist: Array.isArray(r.checklist) ? r.checklist : [], reviewer: r.reviewer_name, at: r.created_at }));
}

async function writeReview(task: OpsTask, r: Omit<TaskReview, "id" | "taskId" | "at" | "reviewer">) {
  const reviewer = await myName();
  if (isDemoMode()) { demoReviews.push({ ...r, id: `rv-${Math.random().toString(36).slice(2, 8)}`, taskId: task.id, reviewer, at: nowISO() }); return; }
  const { error } = await db.from("workspace_reviews").insert({ task_id: task.id, brand_id: task.brand.id, scope: r.scope, decision: r.decision, phrases: r.phrases, comment: r.comment, checklist: r.checklist, reviewer_name: reviewer });
  if (error) throw error;
}

/**
 * Decisão interna: conclui a produção ou devolve para ajuste. Envio ao cliente é manual.
 */
export async function submitInternalReview(task: OpsTask, input: { decision: "aprovado" | "ajuste"; phrases: string[]; comment: string; checklist: { item: string; ok: boolean }[] }): Promise<WorkStatus> {
  if (!isDemoMode()) {
    const { data, error } = await db.rpc("echo_decide_internal_review", { p_task: task.id, p_decision: input.decision, p_phrases: input.phrases, p_comment: input.comment, p_checklist: input.checklist });
    if (error) throw error;
    // Fecha a rodada também quando a reserva está guardada na própria tarefa (modo compatível da agenda).
    try { await db.from("workspace_tasks").update({ review_at: null, review_position: 0 }).eq("id", task.id); } catch { /* a decisão já foi gravada */ }
    // O banco confere a permissão de decidir, registra quem avaliou e conclui a rodada agendada.
    // Antes da migração da agenda, quem avaliou sem estar escalado ainda é registrado aqui.
    if (!task.reviewOwnerId) {
      try {
        const { data: auth } = await supabase.auth.getUser();
        if (auth.user) await db.from("workspace_tasks").update({ review_owner_id: auth.user.id }).eq("id", task.id).is("review_owner_id", null);
      } catch { /* a decisão já foi gravada */ }
    }
    return data as WorkStatus;
  }
  const current = demo().tasks.find((t) => t.id === task.id);
  if (!current || current.status !== "Avaliação interna") throw new Error("A tarefa já saiu da avaliação interna. Atualize a fila.");
  if (!current.reviewOwnerId) current.reviewOwnerId = "u-helena";
  demoCloseBooking(task.id, input.decision);
  await writeReview(task, { scope: "interna", decision: input.decision, phrases: input.phrases, comment: input.comment.trim() || null, checklist: input.checklist });
  // A aprovação interna conclui a tarefa; enviar ao cliente é uma ação manual independente.
  const next: WorkStatus = input.decision === "ajuste" ? "Ajuste" : DONE;
  await setTaskStatus(task.id, next, { from: task.status });
  if (input.decision === "ajuste") await patchTask(task.id, { note: [task.note, `Ajuste pedido: ${[...input.phrases, input.comment.trim()].filter(Boolean).join(" · ")}`].filter(Boolean).join("\n") });
  return next;
}

/** Exceção de administrador: cliente aprovou por outro canal. Justificativa obrigatória, fica no histórico. */
export async function registerOutsideApproval(task: OpsTask, justification: string) {
  if (justification.trim().length < 10) throw new Error("Explique como o cliente aprovou (mínimo de 10 caracteres).");
  await writeReview(task, { scope: "externa_excecao", decision: "aprovado", phrases: ["Aprovado pelo cliente por outro canal"], comment: justification.trim(), checklist: [] });
  await setTaskStatus(task.id, DONE, { override: true });
}

// ----- Metas semanais (página 15) ---------------------------------------------------------

export type GoalItem = { id: string; title: string };
export type GoalOccurrence = { metric: "manual" | "checklist"; items: GoalItem[]; completed: Record<string, { at: string; by: string }> };
export type Goal = { id: string; title: string; scope: "geral" | "tarefa"; metric: "tarefas" | "entregas" | "manual" | "checklist"; checklist?: GoalItem[]; occurrences?: Record<string, GoalOccurrence>; taskTitle: string | null; memberName: string | null; brandId: string | null; target: number; weekStart: string; recurring: boolean; reward: string | null };
let demoGoals: Goal[] | null = null;
const monday = (d = today()) => toISO(addDays(d, -((d.getDay() + 6) % 7)));
function goalsStore() {
  if (demoGoals) return demoGoals;
  const w = monday();
  demoGoals = [
    { id: "g1", title: "Fechar 20 tarefas na semana", scope: "geral", metric: "tarefas", taskTitle: null, memberName: null, brandId: null, target: 20, weekStart: toISO(addDays(new Date(`${w}T00:00:00`), -14)), recurring: true, reward: "Café da manhã da equipe na sexta" },
    { id: "g2", title: "Artes sem atraso", scope: "tarefa", metric: "tarefas", taskTitle: "Artes", memberName: "Marina Lopes", brandId: null, target: 4, weekStart: w, recurring: true, reward: "Sexta à tarde livre" },
    { id: "g3", title: "Roteiros da Fina", scope: "tarefa", metric: "tarefas", taskTitle: "Roteiros", memberName: null, brandId: "b-fina-fragrancia", target: 2, weekStart: w, recurring: false, reward: null },
  ];
  demoGoals.push({ id: "g4", title: "Concluir Stories da Isabela", scope: "geral", metric: "checklist", checklist: [{ id: "roteiro", title: "Finalizar roteiro" }, { id: "pecas", title: "Finalizar peças" }], taskTitle: null, memberName: null, brandId: null, target: 2, weekStart: w, recurring: true, reward: null });
  demoGoals.push({ id: "g5", title: "Revisar planejamento da semana", scope: "geral", metric: "manual", taskTitle: null, memberName: null, brandId: null, target: 1, weekStart: w, recurring: true, reward: null });
  // Algumas conclusões nesta semana para o progresso aparecer no exemplo.
  const d = demo();
  d.tasks.filter((t) => t.status === DONE).slice(0, 14).forEach((t, i) => { t.completedAt = toISO(addDays(new Date(`${w}T00:00:00`), i % 2)); });
  return demoGoals;
}

export const weekOf = monday;
export async function listWeeklyGoals(): Promise<Goal[]> {
  if (isDemoMode()) return structuredClone(goalsStore());
  const { data, error } = await db.from("workspace_goals").select("*").eq("active", true).order("created_at");
  if (error) throw error;
  const occurrences = await db.from("workspace_goal_occurrences").select("*");
  if (occurrences.error && !["42P01", "PGRST205"].includes(occurrences.error.code)) throw occurrences.error;
  return ((data ?? []) as any[]).map((g) => ({ id: g.id, title: g.title, scope: g.scope, metric: g.metric, checklist: g.checklist ?? [], occurrences: Object.fromEntries((occurrences.data ?? []).filter((o: any) => o.goal_id === g.id).map((o: any) => [o.week_start, { metric: o.metric, items: o.items, completed: o.completed }])), taskTitle: g.task_title, memberName: g.member_name, brandId: g.brand_id, target: g.target, weekStart: g.week_start, recurring: g.recurring, reward: g.reward }));
}

export async function saveWeeklyGoal(g: Omit<Goal, "id"> & { id?: string }) {
  if (!g.title.trim()) throw new Error("Dê um título à meta.");
  if (g.metric === "checklist" && (!g.checklist?.length || g.checklist.some(i => !i.title.trim()) || new Set(g.checklist.map(i => i.id)).size !== g.checklist.length)) throw new Error("Adicione etapas com títulos e identificadores únicos.");
  g = { ...g, target: g.metric === "manual" ? 1 : g.metric === "checklist" ? g.checklist!.length : g.target };
  if (isDemoMode()) { const s = goalsStore(); if (g.id) demoGoals = s.map((x) => (x.id === g.id ? { ...x, ...g } as Goal : x)); else s.push({ ...g, id: `g-${Math.random().toString(36).slice(2, 7)}` }); return; }
  const { saveGoal } = await import("@/lib/workspace-data");
  await saveGoal({ id: g.id, title: g.title, scope: g.scope, metric: g.metric, task_title: g.taskTitle, member_name: g.memberName, brand_id: g.brandId, target: g.target, week_start: g.weekStart, recurring: g.recurring, reward: g.reward, checklist: g.checklist ?? [] } as never);
}

export async function removeWeeklyGoal(id: string) {
  if (isDemoMode()) { demoGoals = goalsStore().filter((g) => g.id !== id); return; }
  const { deleteGoal } = await import("@/lib/workspace-data");
  await deleteGoal(id);
}

export const goalApplies = (g: Goal, week: string) => (g.recurring ? g.weekStart <= week : g.weekStart === week);
export function goalOccurrence(g: Goal, week: string): GoalOccurrence | null {
  if (g.occurrences?.[week]) return g.occurrences[week];
  if (g.metric !== "manual" && g.metric !== "checklist") return null;
  return { metric: g.metric, items: g.metric === "manual" ? [{ id: "done", title: g.title }] : g.checklist ?? [], completed: {} };
}
export async function setGoalItem(goalId: string, week: string, itemId: string, completed: boolean) {
  if (isDemoMode()) {
    const g = goalsStore().find((x) => x.id === goalId);
    if (!g || !goalApplies(g, week)) throw new Error("Meta não encontrada nesta semana.");
    const o = structuredClone(goalOccurrence(g, week));
    if (!o || !o.items.some((x) => x.id === itemId)) throw new Error("Etapa não encontrada.");
    if (completed) o.completed[itemId] = { at: new Date().toISOString(), by: "demo" }; else delete o.completed[itemId];
    g.occurrences = { ...g.occurrences, [week]: o }; return;
  }
  const { error } = await db.rpc("echo_set_goal_item", { p_goal: goalId, p_week: week, p_item: itemId, p_done: completed });
  if (error) throw new Error(["PGRST202", "42883"].includes(error.code) ? "A atualização de metas precisa ser aplicada no banco. Seus dados foram preservados." : error.message);
}
export function weeklyProgress(g: Goal, week: string, tasks: OpsTask[]) {
  const occurrence = goalOccurrence(g, week);
  if (occurrence) {
    const target = occurrence.items.length;
    const done = occurrence.items.filter((i) => !!occurrence.completed[i.id]).length;
    return { done, target, percent: target ? Math.round(done / target * 100) : 0, reached: target > 0 && done === target };
  }
  const end = toISO(addDays(new Date(`${week}T00:00:00`), 6));
  const inScope = (t: OpsTask) => (g.scope !== "tarefa" || t.title.toLowerCase().startsWith((g.taskTitle ?? "").toLowerCase()))
    && (!g.brandId || t.brand.id === g.brandId) && (!g.memberName || (t.owner ?? "").toLowerCase() === g.memberName.toLowerCase());
  const inWeek = (date: string | null | undefined) => !!date && date.slice(0, 10) >= week && date.slice(0, 10) <= end;
  let done = 0;
  if (g.metric === "entregas") {
    const ids = [...new Set(tasks.filter((t) => t.workOrderId && inScope(t)).map((t) => t.workOrderId!))];
    done = ids.filter((id) => {
      const stages = tasks.filter((t) => t.workOrderId === id);
      const completed = stages.map((t) => t.completedAt ?? "").sort().at(-1);
      return stages.length > 0 && stages.every((t) => t.status === DONE) && inWeek(completed);
    }).length;
  } else done = tasks.filter((t) => t.status === DONE && inScope(t) && inWeek(t.completedAt)).length;
  return { done, target: g.target, percent: Math.min(100, Math.round((done / Math.max(1, g.target)) * 100)), reached: done >= g.target };
}
