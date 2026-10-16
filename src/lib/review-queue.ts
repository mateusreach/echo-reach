// ---------------------------------------------------------------------------
// Echo · Fila de avaliação: horários livres e distribuição
// Regras puras (sem banco), testadas em tests/unit/review-queue.test.mjs.
// ---------------------------------------------------------------------------

export type Slot = { id: string; user_id: string; starts_at: string; ends_at: string };
export type QueueTask = { id: string; reviewOwnerId?: string | null; reviewAt?: string | null };
export type Period = { key: string; label: string; from: string; to: string };

export const PERIODS: Period[] = [
  { key: "manha", label: "Manhã", from: "09:00", to: "12:00" },
  { key: "tarde", label: "Tarde", from: "14:00", to: "18:00" },
  { key: "dia", label: "Dia todo", from: "09:00", to: "18:00" },
];
export const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Quantas peças cabem num horário: duas por hora, no mínimo uma. */
export function slotCapacity(s: Pick<Slot, "starts_at" | "ends_at">) {
  const hours = (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3600000;
  return Math.max(1, Math.floor(hours * 2));
}

/** Peças já marcadas em cada horário (pela hora de início). */
export function slotLoad(slots: Slot[], tasks: QueueTask[]) {
  const load = new Map<string, number>();
  for (const s of slots) load.set(s.id, tasks.filter((t) => t.reviewOwnerId === s.user_id && t.reviewAt === s.starts_at).length);
  return load;
}

/** Próximo horário do avaliador que ainda tem espaço (e não terminou). */
export function nextFreeSlot(reviewerId: string, slots: Slot[], tasks: QueueTask[], now = new Date()): Slot | null {
  const load = slotLoad(slots, tasks);
  return slots
    .filter((s) => s.user_id === reviewerId && new Date(s.ends_at) > now && (load.get(s.id) ?? 0) < slotCapacity(s))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ?? null;
}

/**
 * Distribui as peças sem avaliador (e agenda as que têm avaliador mas não têm horário), na ordem da fila: para cada uma, o avaliador com
 * horário livre mais cedo; empate → quem tem menos peças. Sem horário livre, fica como está.
 */
export function planDistribution(queue: QueueTask[], reviewers: string[], slots: Slot[], now = new Date()) {
  const working = queue.map((t) => ({ ...t }));
  const plan: { taskId: string; reviewerId: string; slot: Slot }[] = [];
  for (const t of working) {
    if (t.reviewOwnerId && t.reviewAt) continue;
    // Já tem avaliador (ex.: o configurado no cliente) mas não tem horário: agenda com ele.
    if (t.reviewOwnerId) {
      const slot = nextFreeSlot(t.reviewOwnerId, slots, working, now);
      if (slot) { t.reviewAt = slot.starts_at; plan.push({ taskId: t.id, reviewerId: t.reviewOwnerId, slot }); }
      continue;
    }
    const options = reviewers
      .map((r) => ({ r, slot: nextFreeSlot(r, slots, working, now), count: working.filter((x) => x.reviewOwnerId === r).length }))
      .filter((o): o is { r: string; slot: Slot; count: number } => !!o.slot)
      .sort((a, b) => a.slot.starts_at.localeCompare(b.slot.starts_at) || a.count - b.count);
    const best = options[0];
    if (!best) continue;
    t.reviewOwnerId = best.r; t.reviewAt = best.slot.starts_at;
    plan.push({ taskId: t.id, reviewerId: best.r, slot: best.slot });
  }
  return plan;
}

const pad = (n: number) => String(n).padStart(2, "0");
const localISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Horários a criar: os dias da semana escolhidos, no período, pelas próximas `weeks` semanas
 * (a partir de hoje). Ignora o que já passou e o que se sobrepõe a um horário existente da pessoa.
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
    const overlaps = opts.existing.some((e) => new Date(e.starts_at) < end && new Date(e.ends_at) > start);
    if (overlaps) continue;
    out.push({ starts_at: start.toISOString(), ends_at: end.toISOString(), day: localISO(day) });
  }
  return out;
}
