// ---------------------------------------------------------------------------
// Echo · Fila de avaliação: horários exatos e distribuição
// O avaliador marca períodos livres e quanto tempo leva por peça; cada período
// vira horários exatos (ex.: 9h–12h com 45 min → 09:00, 09:45, 10:30, 11:15).
// Regras puras (sem banco), testadas em tests/unit/review-queue.test.mjs.
// ---------------------------------------------------------------------------

export type Slot = { id: string; user_id: string; starts_at: string; ends_at: string; minutes_per_review?: number | null };
export type QueueTask = { id: string; reviewOwnerId?: string | null; reviewAt?: string | null };
export type Period = { key: string; label: string; from: string; to: string };
export type FreeTime = { slot: Slot; at: string };

export const PERIODS: Period[] = [
  { key: "manha", label: "Manhã", from: "09:00", to: "12:00" },
  { key: "tarde", label: "Tarde", from: "14:00", to: "18:00" },
  { key: "dia", label: "Dia todo", from: "09:00", to: "18:00" },
];
export const DURATIONS = [15, 20, 30, 45, 60];
export const DEFAULT_MINUTES = 30;
export const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const minutesOf = (s: Pick<Slot, "minutes_per_review">) => Math.max(10, s.minutes_per_review || DEFAULT_MINUTES);

/** Horários exatos dentro do período: cada avaliação ocupa `minutes_per_review`. */
export function slotTimes(s: Pick<Slot, "starts_at" | "ends_at" | "minutes_per_review">): string[] {
  const step = minutesOf(s) * 60000;
  const end = new Date(s.ends_at).getTime();
  const out: string[] = [];
  for (let t = new Date(s.starts_at).getTime(); t + step <= end; t += step) out.push(new Date(t).toISOString());
  return out;
}

/** Quantas avaliações cabem no período. */
export function slotCapacity(s: Pick<Slot, "starts_at" | "ends_at" | "minutes_per_review">) { return slotTimes(s).length; }

/** Avaliações já marcadas dentro de cada período (pelo horário de cada peça). */
export function slotLoad(slots: Slot[], tasks: QueueTask[]) {
  const load = new Map<string, number>();
  for (const s of slots) {
    const a = new Date(s.starts_at).getTime(), b = new Date(s.ends_at).getTime();
    load.set(s.id, tasks.filter((t) => t.reviewOwnerId === s.user_id && t.reviewAt && new Date(t.reviewAt).getTime() >= a && new Date(t.reviewAt).getTime() < b).length);
  }
  return load;
}

/** Horários exatos ainda livres do avaliador, do mais cedo ao mais tarde (sem os que já passaram). */
export function freeTimes(reviewerId: string, slots: Slot[], tasks: QueueTask[], now = new Date()): FreeTime[] {
  const taken = new Set(tasks.filter((t) => t.reviewOwnerId === reviewerId && t.reviewAt).map((t) => new Date(t.reviewAt!).getTime()));
  return slots
    .filter((s) => s.user_id === reviewerId)
    .flatMap((slot) => slotTimes(slot).map((at) => ({ slot, at })))
    .filter((f) => new Date(f.at) > now && !taken.has(new Date(f.at).getTime()))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Próximo horário exato livre do avaliador. */
export function nextFreeTime(reviewerId: string, slots: Slot[], tasks: QueueTask[], now = new Date()): FreeTime | null {
  return freeTimes(reviewerId, slots, tasks, now)[0] ?? null;
}

/**
 * Distribui as peças sem avaliador (e agenda as que têm avaliador mas não têm horário), na ordem da fila:
 * para cada uma, o avaliador com o horário livre mais cedo; empate → quem tem menos peças.
 * Sem horário livre, a peça fica como está.
 */
export function planDistribution(queue: QueueTask[], reviewers: string[], slots: Slot[], now = new Date()) {
  const working = queue.map((t) => ({ ...t }));
  const plan: { taskId: string; reviewerId: string; at: string; slot: Slot }[] = [];
  for (const t of working) {
    if (t.reviewOwnerId && t.reviewAt) continue;
    if (t.reviewOwnerId) {
      const f = nextFreeTime(t.reviewOwnerId, slots, working, now);
      if (f) { t.reviewAt = f.at; plan.push({ taskId: t.id, reviewerId: t.reviewOwnerId, at: f.at, slot: f.slot }); }
      continue;
    }
    const best = reviewers
      .map((r) => ({ r, f: nextFreeTime(r, slots, working, now), count: working.filter((x) => x.reviewOwnerId === r).length }))
      .filter((o): o is { r: string; f: FreeTime; count: number } => !!o.f)
      .sort((a, b) => a.f.at.localeCompare(b.f.at) || a.count - b.count)[0];
    if (!best) continue;
    t.reviewOwnerId = best.r; t.reviewAt = best.f.at;
    plan.push({ taskId: t.id, reviewerId: best.r, at: best.f.at, slot: best.f.slot });
  }
  return plan;
}

const pad = (n: number) => String(n).padStart(2, "0");
const localISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Períodos a criar: os dias da semana escolhidos, no horário, pelas próximas `weeks` semanas
 * (a partir de hoje). Ignora o que já passou e o que se sobrepõe a um período existente da pessoa.
 */
export function buildSlots(opts: { weekdays: number[]; from: string; to: string; weeks: number; existing: Pick<Slot, "starts_at" | "ends_at">[]; now?: Date }) {
  const now = opts.now ?? new Date();
  const out: { starts_at: string; ends_at: string; day: string }[] = [];
  if (!opts.weekdays.length || opts.to <= opts.from) return out;
  const [fh, fm] = opts.from.split(":").map(Number);
  const [th, tm] = opts.to.split(":").map(Number);
  for (let i = 0; i < opts.weeks * 7; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (!opts.weekdays.includes(day.getDay())) continue;
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), fh, fm);
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), th, tm);
    if (end <= now) continue;
    if (opts.existing.some((e) => new Date(e.starts_at) < end && new Date(e.ends_at) > start)) continue;
    out.push({ starts_at: start.toISOString(), ends_at: end.toISOString(), day: localISO(day) });
  }
  return out;
}
