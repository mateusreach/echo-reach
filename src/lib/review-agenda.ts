// ---------------------------------------------------------------------------
// Echo · Agenda das avaliações internas — regras puras (sem banco), testadas em
// tests/unit/review-agenda.test.mjs.
//
// A reserva (booking) fica ligada ao material original e tem ciclo próprio
// (ativo → realizado | cancelado). "Previsto" e "Pronto para avaliar" não são
// guardados: vêm do status real da tarefa ("Avaliação interna" = pronto).
// ---------------------------------------------------------------------------

export const WINDOW_KEYS = ["manha_inicio", "manha_fim", "tarde_inicio", "tarde_fim"] as const;
export type WindowKey = (typeof WINDOW_KEYS)[number];
/** Nomes das janelas (não são horários: os horários vêm da configuração da direção). */
export const WINDOW_NAMES: Record<WindowKey, string> = { manha_inicio: "Início da manhã", manha_fim: "Final da manhã", tarde_inicio: "Início da tarde", tarde_fim: "Final da tarde" };

export const STAGES = [
  { value: "arte", label: "Arte" },
  { value: "video", label: "Vídeo" },
  { value: "briefing", label: "Briefing" },
  { value: "roteiro", label: "Roteiro" },
  { value: "legenda", label: "Legenda" },
  { value: "pauta", label: "Avaliação final da pauta" },
  { value: "outro", label: "Outro material" },
] as const;
export type Stage = (typeof STAGES)[number]["value"];
export const stageLabel = (s: string | null | undefined) => STAGES.find((x) => x.value === s)?.label ?? "Material";

/** Etapa sugerida pelo nome da tarefa e tipo de material (mesma regra do banco: echo_review_stage_of). */
export function stageOf(title: string | null | undefined, material?: string | null): Stage {
  const t = (title ?? "").toLowerCase();
  if (/roteiro/.test(t)) return "roteiro";
  if (/briefing/.test(t)) return "briefing";
  if (/legenda/.test(t)) return "legenda";
  if (/pauta|documento de conte/.test(t) || /^conte[uú]do$/.test(t.trim())) return "pauta";
  if (/v[ií]deo|reels|edi[cç][aã]o/.test(t) || material === "video") return "video";
  if (/arte|carross|post|pe[cç]a|apresenta/.test(t) || ["carrossel", "post", "peca", "stories"].includes(material ?? "")) return "arte";
  return "outro";
}

export type AgendaSettings = { organizationId: string | null; timezone: string; weekdays: number[]; defaultReviewerId: string | null };
export type ReviewWindow = { key: WindowKey; label: string; start: string | null; end: string | null; capacity: number | null; active: boolean };
export type BookingState = "ativo" | "realizado" | "cancelado";
export type Booking = {
  id: string; taskId: string; brandId: string; stage: Stage; round: number;
  date: string; window: WindowKey; position: number; reviewerId: string | null; note: string | null;
  state: BookingState; outcome: "aprovado" | "ajuste" | null; readyAt: string | null;
  createdAt: string; createdBy: string | null; closedAt: string | null; cancelReason: string | null;
};
export type BookingEvent = { id: string; bookingId: string; kind: string; fromDate: string | null; fromWindow: string | null; toDate: string | null; toWindow: string | null; detail: string | null; actorId: string | null; at: string };

/** O mínimo da tarefa que a agenda precisa. */
export type AgendaTask = { id: string; title: string; status: string; due?: string | null; orderDue?: string | null; requiresReview?: boolean; likeMaterial?: string | null };

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";
export const DEFAULT_SETTINGS: AgendaSettings = { organizationId: null, timezone: DEFAULT_TIMEZONE, weekdays: [1, 2, 3, 4, 5], defaultReviewerId: null };
export const defaultWindows = (): ReviewWindow[] => WINDOW_KEYS.map((key) => ({ key, label: WINDOW_NAMES[key], start: null, end: null, capacity: null, active: true }));
/** Janelas na ordem do dia, completando as que faltarem no banco. */
export const orderedWindows = (list: ReviewWindow[]) => WINDOW_KEYS.map((k) => list.find((w) => w.key === k) ?? defaultWindows().find((w) => w.key === k)!);

// ----- Tempo no fuso configurado ------------------------------------------------------------

export type ZonedNow = { date: string; time: string };
/** Data (AAAA-MM-DD) e hora (HH:MM) agora no fuso da agenda. */
export function zonedNow(timezone: string, now = new Date()): ZonedNow {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now); }
  catch { parts = new Intl.DateTimeFormat("en-CA", { timeZone: DEFAULT_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now); }
  const v = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${v("year")}-${v("month")}-${v("day")}`, time: `${v("hour")}:${v("minute")}` };
}
export const addDaysISO = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
export const mondayOfISO = (iso: string) => addDaysISO(iso, -((weekdayOf(iso) + 6) % 7));
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

// ----- Modo compatível (banco sem as tabelas da agenda) ---------------------------------------
// A reserva fica na própria tarefa: review_at guarda dia + janela (um horário de referência no
// fuso da agenda), review_owner_id o avaliador e review_position a ordem na fila.
const SLOT_TIME: Record<WindowKey, string> = { manha_inicio: "08:00", manha_fim: "10:30", tarde_inicio: "13:30", tarde_fim: "16:00" };
/** Deslocamento do fuso (ex.: "-03:00") numa data, para gravar o horário de referência. */
function offsetOf(timezone: string, iso: string) {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "longOffset" }).formatToParts(new Date(`${iso}T15:00:00Z`)).find((p) => p.type === "timeZoneName")?.value ?? "GMT-03:00";
    const m = name.match(/GMT([+-]\d{2}):?(\d{2})?/);
    return m ? `${m[1]}:${m[2] ?? "00"}` : "+00:00";
  } catch { return "-03:00"; }
}
export const encodeSlot = (date: string, window: WindowKey, timezone = DEFAULT_TIMEZONE) => `${date}T${SLOT_TIME[window]}:00${offsetOf(timezone, date)}`;
/** Lê dia e janela de um review_at (vale também para horários exatos antigos da fila). */
export function decodeSlot(at: string, timezone = DEFAULT_TIMEZONE): { date: string; window: WindowKey } {
  const z = zonedNow(timezone, new Date(at));
  const window: WindowKey = z.time < "10:00" ? "manha_inicio" : z.time < "12:00" ? "manha_fim" : z.time < "15:00" ? "tarde_inicio" : "tarde_fim";
  return { date: z.date, window };
}

/** A janela já terminou? Sem horário configurado, termina no fim do dia. */
export function windowEnded(date: string, w: Pick<ReviewWindow, "end"> | undefined, now: ZonedNow) {
  if (date < now.date) return true;
  if (date > now.date) return false;
  const end = hhmm(w?.end);
  return !!end && end <= now.time;
}

/** O material ficou pronto depois do fim da janela reservada (precisa de nova organização). */
export function readyAfterWindow(b: Pick<Booking, "readyAt" | "date">, w: Pick<ReviewWindow, "end"> | undefined, timezone: string) {
  if (!b.readyAt) return false;
  const at = zonedNow(timezone, new Date(b.readyAt));
  if (at.date !== b.date) return at.date > b.date;
  const end = hhmm(w?.end);
  return !!end && at.time >= end;
}

// ----- Situação da reserva ------------------------------------------------------------------

export const READY_STATUS = "Avaliação interna";
export type Condition = "previsto" | "pronto" | "previsao_nao_cumprida" | "avaliacao_pendente";
export const CONDITION_LABEL: Record<Condition, string> = { previsto: "Previsto", pronto: "Pronto para avaliar", previsao_nao_cumprida: "Previsão não cumprida", avaliacao_pendente: "Avaliação pendente" };

/** Pronto = o material está, de fato, em "Avaliação interna". Depois da janela, vira pendência. */
export function bookingCondition(b: Pick<Booking, "date" | "window">, task: Pick<AgendaTask, "status"> | undefined, windows: ReviewWindow[], now: ZonedNow): Condition {
  const ready = task?.status === READY_STATUS;
  const ended = windowEnded(b.date, windows.find((w) => w.key === b.window), now);
  if (ready) return ended ? "avaliacao_pendente" : "pronto";
  return ended ? "previsao_nao_cumprida" : "previsto";
}
export const isPending = (c: Condition) => c === "previsao_nao_cumprida" || c === "avaliacao_pendente";

/** Material que passa por avaliação interna e ainda pode ser reservado. */
export function needsReview(t: AgendaTask) {
  if (["Concluído", "Avaliação externa"].includes(t.status)) return false;
  return t.status === READY_STATUS || !!t.requiresReview || !!t.likeMaterial || stageOf(t.title, t.likeMaterial) !== "outro";
}

/** Sugestão discreta de agendar só quando faz sentido agora (evita avisos em excesso):
 *  material já pronto ou sendo produzido/ajustado. Os demais agendam pelo detalhe ou pela Liderança. */
export function suggestBooking(t: AgendaTask, _today?: string) {
  return needsReview(t) && ["Avaliação interna", "Iniciada", "Ajuste"].includes(t.status);
}

// ----- Fila e ocupação ----------------------------------------------------------------------

export const activeOf = (list: Booking[]) => list.filter((b) => b.state === "ativo");
/** Fila de uma janela, na ordem combinada (posição; empate → quem reservou antes). */
export const queueOf = (list: Booking[], date: string, window: WindowKey) =>
  activeOf(list).filter((b) => b.date === date && b.window === window).sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));

export type Load = { used: number; capacity: number | null; full: boolean; over: boolean; free: number | null };
/** Previstos e prontos reservam capacidade igualmente. Sem capacidade configurada, não há limite. */
export function loadOf(list: Booking[], date: string, w: ReviewWindow, ignoreId?: string): Load {
  const used = queueOf(list, date, w.key).filter((b) => b.id !== ignoreId).length;
  const cap = w.capacity;
  return { used, capacity: cap, full: cap !== null && used >= cap, over: cap !== null && used > cap, free: cap === null ? null : Math.max(0, cap - used) };
}

export const isWorkday = (s: Pick<AgendaSettings, "weekdays">, iso: string) => s.weekdays.includes(weekdayOf(iso));

export type Slot = { date: string; window: WindowKey; load: Load };
/** Próximas janelas abertas (dia disponível, janela ativa e não encerrada), em ordem. */
export function openSlots(settings: AgendaSettings, windows: ReviewWindow[], list: Booking[], now: ZonedNow, opts: { from?: string; days?: number; ignoreId?: string } = {}): Slot[] {
  const from = opts.from && opts.from > now.date ? opts.from : now.date;
  const out: Slot[] = [];
  for (let i = 0; i < (opts.days ?? 14); i++) {
    const date = addDaysISO(from, i);
    if (!isWorkday(settings, date)) continue;
    for (const w of orderedWindows(windows)) {
      if (!w.active || windowEnded(date, w, now)) continue;
      out.push({ date, window: w.key, load: loadOf(list, date, w, opts.ignoreId) });
    }
  }
  return out;
}

export type Suggestion = Slot & { reason: string; late: boolean };
/**
 * Sugestões de janela (nunca reservam sozinhas): a partir da previsão de conclusão (prazo da etapa),
 * só janelas com vaga, avisando quando passa do prazo de entrega.
 */
export function suggestSlots(task: AgendaTask, settings: AgendaSettings, windows: ReviewWindow[], list: Booking[], now: ZonedNow, max = 3, ignoreId?: string): Suggestion[] {
  const ready = task.status === READY_STATUS;
  const from = ready ? now.date : task.due && task.due > now.date ? task.due : now.date;
  const deadline = task.orderDue ?? null;
  return openSlots(settings, windows, list, now, { from, days: 21, ignoreId })
    .filter((s) => !s.load.full)
    .slice(0, max)
    .map((s) => {
      const late = !!deadline && s.date > deadline;
      const reason = ready ? "Já está pronto" : task.due && s.date === task.due ? "No dia previsto para concluir" : task.due && s.date > task.due ? "Depois da previsão de conclusão" : "Próxima janela com vaga";
      return { ...s, late, reason: late ? `${reason} · passa do prazo de entrega` : reason };
    });
}

/** Ordem natural das etapas de uma demanda (briefing antes da arte, arte antes do vídeo…). */
export const STAGE_ORDER: Stage[] = ["briefing", "roteiro", "pauta", "arte", "video", "legenda", "outro"];
export type Proposal = { taskId: string; date: string; window: WindowKey };
/**
 * Encaixa várias etapas em sequência: cada uma na próxima janela com vaga depois da anterior
 * (e não antes da sua própria previsão de conclusão). Só propõe — nada é reservado sem confirmar.
 */
export function planSequence(tasks: AgendaTask[], settings: AgendaSettings, windows: ReviewWindow[], list: Booking[], now: ZonedNow, from?: Proposal | null): Proposal[] {
  const ordered = [...tasks].sort((a, b) => STAGE_ORDER.indexOf(stageOf(a.title, a.likeMaterial)) - STAGE_ORDER.indexOf(stageOf(b.title, b.likeMaterial)) || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const taken: Booking[] = [...list];
  const out: Proposal[] = [];
  let after: { date: string; window: WindowKey } | null = from ?? null;
  for (const t of ordered) {
    const start = t.status === READY_STATUS ? now.date : t.due && t.due > now.date ? t.due : now.date;
    const slots = openSlots(settings, windows, taken, now, { from: after && after.date > start ? after.date : start, days: 28 });
    const slot = slots.find((s) => !s.load.full && (!after || s.date > after.date || (s.date === after.date && WINDOW_KEYS.indexOf(s.window) > WINDOW_KEYS.indexOf(after.window))));
    if (!slot) continue;
    out.push({ taskId: t.id, date: slot.date, window: slot.window });
    taken.push({ id: `p-${t.id}`, taskId: t.id, brandId: "", stage: "outro", round: 1, date: slot.date, window: slot.window, position: 999, reviewerId: null, note: null, state: "ativo", outcome: null, readyAt: null, createdAt: "", createdBy: null, closedAt: null, cancelReason: null });
    after = slot;
  }
  return out;
}

/** Outras janelas com vaga quando a escolhida está cheia (para avisar sem remanejar ninguém). */
export const alternativesFor = (date: string, window: WindowKey, settings: AgendaSettings, windows: ReviewWindow[], list: Booking[], now: ZonedNow, ignoreId?: string, max = 3) =>
  openSlots(settings, windows, list, now, { from: date, days: 10, ignoreId }).filter((s) => !s.load.full && !(s.date === date && s.window === window)).slice(0, max);

/** Próximo item pronto na ordem da agenda (um previsto não bloqueia a fila). */
export function nextReady(list: Booking[], tasks: AgendaTask[], windows: ReviewWindow[], now: ZonedNow, exceptTaskId?: string): Booking | null {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rank = (k: WindowKey) => WINDOW_KEYS.indexOf(k);
  return activeOf(list)
    .filter((b) => b.taskId !== exceptTaskId && byId.get(b.taskId)?.status === READY_STATUS && b.date <= now.date)
    .sort((a, b) => a.date.localeCompare(b.date) || rank(a.window) - rank(b.window) || a.position - b.position)[0] ?? null;
}

/** Nova ordem depois de soltar `id` antes de `beforeId` (null = fim): ids na ordem final. */
export function reorder(ids: string[], id: string, beforeId: string | null) {
  const rest = ids.filter((x) => x !== id);
  const at = beforeId ? rest.indexOf(beforeId) : rest.length;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}

// ----- Textos ---------------------------------------------------------------------------------

export const ddmm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
export const dayShort = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
export function dayName(iso: string, now: ZonedNow) {
  if (iso === now.date) return "Hoje";
  if (iso === addDaysISO(now.date, 1)) return "Amanhã";
  return `${dayShort(iso)} ${ddmm(iso)}`;
}
export const windowName = (windows: ReviewWindow[], key: string) => windows.find((w) => w.key === key)?.label ?? WINDOW_NAMES[key as WindowKey] ?? key;
export const windowHours = (w: Pick<ReviewWindow, "start" | "end">) => (w.start && w.end ? `${hhmm(w.start)}–${hhmm(w.end)}` : w.start ? `a partir de ${hhmm(w.start)}` : null);
/** "qui 11/12 · Início da tarde" */
export const slotText = (date: string, window: string, windows: ReviewWindow[], now: ZonedNow) => `${dayName(date, now)} · ${windowName(windows, window)}`;
