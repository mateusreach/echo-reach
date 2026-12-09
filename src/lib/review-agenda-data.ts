// ---------------------------------------------------------------------------
// Echo · Agenda das avaliações internas — dados.
// Leitura direta (RLS: equipe da agência); escrita só pelas funções do banco
// (echo_review_book / _move / _cancel / _update), que conferem acesso, data,
// janela, avaliador e duplicidade. Configuração: só a direção (RLS).
// Sem Supabase, um exemplo em memória com as mesmas regras.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { myOrganizationId } from "./agency-data";
import { demoOps } from "./ops-data";
import {
  DEFAULT_SETTINGS, defaultWindows, orderedWindows, queueOf, reorder, stageOf, zonedNow, isWorkday,
  type AgendaSettings, type Booking, type BookingEvent, type ReviewWindow, type Stage, type WindowKey,
} from "./review-agenda";

const db = supabase as any;
export type Agenda = { available: boolean; settings: AgendaSettings; windows: ReviewWindow[]; bookings: Booking[] };

const missing = (e: any) => !!e && ["PGRST205", "42P01", "PGRST202", "42883"].includes(e.code);
export const AGENDA_MISSING = "A agenda de avaliações precisa da atualização do banco (migração 20261209090000). Nada foi alterado.";
const fail = (e: any): never => { throw new Error(missing(e) ? AGENDA_MISSING : e?.message ?? "Não foi possível salvar."); };

const rowOf = (r: any): Booking => ({
  id: r.id, taskId: r.task_id, brandId: r.brand_id, stage: r.stage, round: r.round, date: String(r.review_date).slice(0, 10), window: r.window_key, position: r.position,
  reviewerId: r.reviewer_id, note: r.note, state: r.state, outcome: r.outcome, readyAt: r.ready_at, createdAt: r.created_at, createdBy: r.created_by, closedAt: r.closed_at, cancelReason: r.cancel_reason,
});
const windowOf = (r: any): ReviewWindow => ({ key: r.key, label: r.label, start: r.starts_at, end: r.ends_at, capacity: r.capacity, active: r.active });

// ----- exemplo em memória -------------------------------------------------------------------
type Demo = { settings: AgendaSettings; windows: ReviewWindow[]; bookings: Booking[]; events: BookingEvent[] };
let demo: Demo | null = null;
const demoStore = (): Demo => {
  if (demo) return demo;
  const windows = defaultWindows();
  demo = { settings: { ...DEFAULT_SETTINGS, organizationId: "demo" }, windows, bookings: [], events: [] };
  return demo;
};
const event = (bookingId: string, kind: string, extra: Partial<BookingEvent> = {}) =>
  demoStore().events.push({ id: crypto.randomUUID(), bookingId, kind, fromDate: null, fromWindow: null, toDate: null, toWindow: null, detail: null, actorId: "u-helena", at: new Date().toISOString(), ...extra });
const demoPlace = (b: Booking, beforeId: string | null) => {
  const ids = reorder(queueOf(demoStore().bookings, b.date, b.window).filter((x) => x.id !== b.id).map((x) => x.id), b.id, beforeId);
  ids.forEach((id, i) => { const x = demoStore().bookings.find((y) => y.id === id); if (x) x.position = i; });
};
const demoCheck = (date: string, window: WindowKey) => {
  const s = demoStore();
  if (date < zonedNow(s.settings.timezone).date) throw new Error("Escolha hoje ou uma data futura.");
  if (!isWorkday(s.settings, date)) throw new Error("Não há avaliações neste dia da semana. Escolha outro dia.");
  if (s.windows.find((w) => w.key === window)?.active === false) throw new Error("Esta janela está desativada. Escolha outra.");
};

// ----- leitura --------------------------------------------------------------------------------

/** Configuração, janelas e reservas ativas (mais as encerradas nos últimos 21 dias, para o histórico). */
export async function loadAgenda(): Promise<Agenda> {
  if (isDemoMode()) { const s = demoStore(); return structuredClone({ available: true, settings: s.settings, windows: s.windows, bookings: s.bookings }); }
  const since = new Date(Date.now() - 21 * 86400000).toISOString();
  const [settings, windows, bookings] = await Promise.all([
    db.from("review_agenda_settings").select("*").limit(1).maybeSingle(),
    db.from("review_windows").select("*"),
    db.from("review_bookings").select("*").or(`state.eq.ativo,closed_at.gte.${since}`).order("review_date").order("position"),
  ]);
  for (const r of [settings, windows, bookings]) if (r.error) { if (missing(r.error)) return { available: false, settings: DEFAULT_SETTINGS, windows: defaultWindows(), bookings: [] }; throw r.error; }
  const s = settings.data;
  return {
    available: true,
    settings: s ? { organizationId: s.organization_id, timezone: s.timezone, weekdays: (s.weekdays ?? []).map(Number), defaultReviewerId: s.default_reviewer_id } : DEFAULT_SETTINGS,
    windows: orderedWindows((windows.data ?? []).map(windowOf)),
    bookings: (bookings.data ?? []).map(rowOf),
  };
}

/** Todas as rodadas do material (inclui canceladas) e o histórico de cada uma. */
export async function loadTaskBookings(taskId: string): Promise<{ bookings: Booking[]; events: BookingEvent[] }> {
  if (isDemoMode()) { const s = demoStore(); const bookings = s.bookings.filter((b) => b.taskId === taskId); return structuredClone({ bookings, events: s.events.filter((e) => bookings.some((b) => b.id === e.bookingId)) }); }
  const b = await db.from("review_bookings").select("*").eq("task_id", taskId).order("created_at", { ascending: false });
  if (b.error) { if (missing(b.error)) return { bookings: [], events: [] }; throw b.error; }
  const ids = (b.data ?? []).map((r: any) => r.id);
  const e = ids.length ? await db.from("review_booking_events").select("*").in("booking_id", ids).order("created_at") : { data: [], error: null };
  if (e.error) throw e.error;
  return {
    bookings: (b.data ?? []).map(rowOf),
    events: (e.data ?? []).map((r: any) => ({ id: r.id, bookingId: r.booking_id, kind: r.kind, fromDate: r.from_date, fromWindow: r.from_window, toDate: r.to_date, toWindow: r.to_window, detail: r.detail, actorId: r.actor_id, at: r.created_at })),
  };
}

/** Avaliador padrão do material (cliente → padrão da agenda → direção). */
export async function defaultReviewerFor(brandId: string): Promise<string | null> {
  if (isDemoMode()) return demoStore().settings.defaultReviewerId ?? "u-helena";
  const { data, error } = await db.rpc("echo_review_default_reviewer", { p_brand: brandId });
  if (error) return null;
  return data ?? null;
}

// ----- escrita (RPC) --------------------------------------------------------------------------

export type BookInput = { taskId: string; date: string; window: WindowKey; reviewerId?: string | null; note?: string | null; stage?: Stage | null; beforeId?: string | null };
export async function bookReview(input: BookInput): Promise<string> {
  if (isDemoMode()) {
    const s = demoStore();
    const t = demoOps().tasks.find((x) => x.id === input.taskId);
    if (!t) throw new Error("Material não encontrado.");
    if (["Concluído", "Avaliação externa"].includes(t.status)) throw new Error(`Este material já passou da avaliação interna (${t.status}).`);
    if (s.bookings.some((b) => b.taskId === t.id && b.state === "ativo")) throw new Error("Este material já tem uma avaliação agendada. Reagende a reserva existente.");
    demoCheck(input.date, input.window);
    const id = crypto.randomUUID();
    const round = s.bookings.filter((b) => b.taskId === t.id && b.state === "realizado").length + 1;
    const b: Booking = { id, taskId: t.id, brandId: t.brand.id, stage: input.stage ?? stageOf(t.title, t.likeMaterial), round, date: input.date, window: input.window, position: 9999, reviewerId: input.reviewerId ?? s.settings.defaultReviewerId ?? "u-helena", note: input.note?.trim() || null, state: "ativo", outcome: null, readyAt: t.status === "Avaliação interna" ? new Date().toISOString() : null, createdAt: new Date().toISOString(), createdBy: "u-helena", closedAt: null, cancelReason: null };
    s.bookings.push(b); demoPlace(b, input.beforeId ?? null); event(id, "agendado", { toDate: input.date, toWindow: input.window, detail: b.note });
    return id;
  }
  const { data, error } = await db.rpc("echo_review_book", { p_task: input.taskId, p_date: input.date, p_window: input.window, p_reviewer: input.reviewerId || null, p_note: input.note?.trim() || null, p_stage: input.stage || null, p_before: input.beforeId || null });
  if (error) fail(error);
  return data as string;
}

/** Reagendar (outro dia/janela) e/ou mudar a posição na fila (antes de `beforeId`; null = fim). */
export async function moveBooking(id: string, date: string, window: WindowKey, beforeId: string | null) {
  if (isDemoMode()) {
    const b = demoStore().bookings.find((x) => x.id === id);
    if (!b || b.state !== "ativo") throw new Error("Esta reserva não está mais ativa. Atualize a agenda.");
    if (b.date !== date || b.window !== window) { demoCheck(date, window); event(id, "reagendado", { fromDate: b.date, fromWindow: b.window, toDate: date, toWindow: window }); b.date = date; b.window = window; b.position = 9999; }
    demoPlace(b, beforeId);
    return;
  }
  const { error } = await db.rpc("echo_review_move", { p_booking: id, p_date: date, p_window: window, p_before: beforeId });
  if (error) fail(error);
}

export async function cancelBooking(id: string, reason?: string) {
  if (isDemoMode()) { const b = demoStore().bookings.find((x) => x.id === id); if (b) { b.state = "cancelado"; b.closedAt = new Date().toISOString(); b.cancelReason = reason?.trim() || null; event(id, "cancelado", { fromDate: b.date, fromWindow: b.window, detail: b.cancelReason }); } return; }
  const { error } = await db.rpc("echo_review_cancel", { p_booking: id, p_reason: reason?.trim() || null });
  if (error) fail(error);
}

export async function updateBooking(id: string, reviewerId: string | null, note: string | null) {
  if (isDemoMode()) { const b = demoStore().bookings.find((x) => x.id === id); if (b) { b.reviewerId = reviewerId; b.note = note?.trim() || null; } return; }
  const { error } = await db.rpc("echo_review_update", { p_booking: id, p_reviewer: reviewerId, p_note: note?.trim() || null });
  if (error) fail(error);
}

/** Demonstração: a decisão interna fecha a rodada (no banco, echo_decide_internal_review faz isso). */
export function demoCloseBooking(taskId: string, outcome: "aprovado" | "ajuste") {
  if (!isDemoMode()) return;
  const b = demoStore().bookings.find((x) => x.taskId === taskId && x.state === "ativo");
  if (b) { b.state = "realizado"; b.outcome = outcome; b.closedAt = new Date().toISOString(); event(b.id, "avaliado", { detail: outcome }); }
}
/** Demonstração: espelha o gatilho do banco quando o status do material muda. */
export function demoSyncStatus(taskId: string, from: string, to: string) {
  if (!isDemoMode() || from === to) return;
  const b = demoStore().bookings.find((x) => x.taskId === taskId && x.state === "ativo");
  if (!b) return;
  if (to === "Avaliação interna") { b.readyAt = new Date().toISOString(); event(b.id, "pronto"); }
  else if (from === "Avaliação interna") { b.readyAt = null; event(b.id, "saiu_pronto", { detail: to }); }
}

// ----- configuração (direção) -----------------------------------------------------------------

export async function saveAgendaSettings(s: Pick<AgendaSettings, "timezone" | "weekdays" | "defaultReviewerId">) {
  if (!s.weekdays.length) throw new Error("Escolha ao menos um dia com avaliações.");
  if (isDemoMode()) { Object.assign(demoStore().settings, s); return; }
  const org = await myOrganizationId();
  if (!org) throw new Error("Organização não encontrada.");
  const { error } = await db.from("review_agenda_settings").upsert({ organization_id: org, timezone: s.timezone, weekdays: s.weekdays, default_reviewer_id: s.defaultReviewerId || null });
  if (error) fail(error);
}

export async function saveWindows(list: ReviewWindow[]) {
  for (const w of list) {
    if (!w.label.trim()) throw new Error("Dê um nome a cada janela.");
    if (w.start && w.end && w.end <= w.start) throw new Error(`${w.label}: o fim precisa ser depois do início.`);
    if (w.capacity !== null && (w.capacity < 0 || w.capacity > 50)) throw new Error(`${w.label}: capacidade entre 0 e 50.`);
  }
  if (isDemoMode()) { demoStore().windows = structuredClone(list); return; }
  const org = await myOrganizationId();
  if (!org) throw new Error("Organização não encontrada.");
  const { error } = await db.from("review_windows").upsert(list.map((w) => ({ organization_id: org, key: w.key, label: w.label.trim(), starts_at: w.start || null, ends_at: w.end || null, capacity: w.capacity, active: w.active })));
  if (error) fail(error);
}

/** Tempo real: qualquer mudança nas reservas atualiza quem está vendo (Liderança, material, Avaliações). */
export function subscribeAgenda(onChange: () => void) {
  if (isDemoMode()) return () => undefined;
  const ch = supabase.channel("echo-review-agenda").on("postgres_changes" as never, { event: "*", schema: "public", table: "review_bookings" }, () => onChange()).subscribe();
  return () => { supabase.removeChannel(ch); };
}

/** Quem pode ser avaliador: direção (administradores ou "avaliacoes.administrar") e "avaliacoes.aprovar". */
export async function listReviewerIds(): Promise<Set<string>> {
  if (isDemoMode()) return new Set(["u-helena"]);
  const [roles, perms] = await Promise.all([
    db.from("user_roles").select("user_id").eq("role", "agency_admin"),
    db.from("user_permissions").select("user_id").in("permission", ["avaliacoes.aprovar", "avaliacoes.administrar"]),
  ]);
  return new Set([...(roles.data ?? []), ...(perms.data ?? [])].map((r: any) => r.user_id));
}
