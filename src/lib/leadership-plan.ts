// ---------------------------------------------------------------------------
// Echo · Liderança: dias úteis da semana e distribuição das entregas
// Regras puras (sem banco), testadas em tests/unit/leadership-plan.test.mjs.
// ---------------------------------------------------------------------------

export type WeekDay = { date: string; weekday: number; off: boolean; label: string | null };
export type PlanTask = { id: string; owner: string | null; due: string | null; priority?: number | null };
export type Placement = { taskId: string; date: string; reason: "no-prazo" | "antecipada" | "atrasada" | "depois-do-prazo" };

const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (iso: string) => new Date(`${iso}T12:00:00`);
const addDays = (iso: string, n: number) => { const d = at(iso); d.setDate(d.getDate() + n); return isoOf(d); };

/** Segunda-feira da semana de `iso`. */
export function mondayOf(iso: string) { const d = at(iso); return addDays(iso, -((d.getDay() + 6) % 7)); }

/** Segunda a sexta da semana, marcando feriados e dias sem expediente. */
export function weekDays(weekStart: string, offDays: Map<string, string>): WeekDay[] {
  return Array.from({ length: 5 }, (_, i) => {
    const date = addDays(weekStart, i);
    const label = offDays.get(date) ?? null;
    return { date, weekday: at(date).getDay(), off: !!label, label };
  });
}

/** Mês (AAAA-MM-01) de uma entrega pelo título "[01/11 - 15/11]" ou pelo período. */
export function monthOfOrder(title: string, periodStart: string | null, year: number): string | null {
  if (periodStart) return `${periodStart.slice(0, 7)}-01`;
  const m = title.match(/(\d{1,2})\/(\d{1,2})/);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${year}-${pad(month)}-01`;
}

/**
 * Distribui as demandas nos dias úteis:
 * 1. cada uma vai para o último dia útil até o prazo (entrega no prazo, sem antecipar à toa);
 * 2. atrasadas (ou sem prazo) vão para o primeiro dia útil;
 * 3. se a pessoa já tem `capacity` demandas no dia, antecipa para o dia útil anterior com espaço;
 *    sem espaço antes do prazo, vai para o primeiro dia depois com espaço (marcada "depois-do-prazo").
 * Ordem de processamento: prazo mais cedo e maior prioridade primeiro.
 */
export function planWeek(tasks: PlanTask[], days: WeekDay[], capacity = 4): Placement[] {
  const open = days.filter((d) => !d.off).map((d) => d.date);
  if (!open.length) return [];
  const load = new Map<string, number>();
  const key = (owner: string | null, date: string) => `${owner ?? "—"}|${date}`;
  const has = (owner: string | null, date: string) => (load.get(key(owner, date)) ?? 0) < capacity;
  const take = (owner: string | null, date: string) => load.set(key(owner, date), (load.get(key(owner, date)) ?? 0) + 1);
  const sorted = [...tasks].sort((a, b) => (a.due ?? "0000").localeCompare(b.due ?? "0000") || (b.priority ?? 0) - (a.priority ?? 0));
  const out: Placement[] = [];
  for (const t of sorted) {
    const late = !t.due || t.due < open[0];
    const target = late ? open[0] : [...open].reverse().find((d) => d <= t.due!) ?? open[0];
    const ti = open.indexOf(target);
    let date: string | null = null, reason: Placement["reason"] = late ? "atrasada" : "no-prazo";
    for (let i = ti; i >= 0 && !date; i--) if (has(t.owner, open[i])) { date = open[i]; if (i < ti) reason = "antecipada"; }
    if (!date) for (let i = ti + 1; i < open.length && !date; i++) if (has(t.owner, open[i])) { date = open[i]; reason = "depois-do-prazo"; }
    if (!date) { date = open[open.length - 1]; reason = "depois-do-prazo"; }
    take(t.owner, date);
    out.push({ taskId: t.id, date, reason });
  }
  return out;
}

/** Fim do período escrito no título: "[01/11 - 15/11]" → AAAA-11-15; "Campanha" → null. */
export function periodEndOf(title: string, year: number): string | null {
  const all = [...title.matchAll(/(\d{1,2})\/(\d{1,2})/g)];
  const last = all[all.length - 1];
  if (!last) return null;
  const d = Number(last[1]), m = Number(last[2]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${year}-${pad(m)}-${pad(d)}`;
}

/**
 * Dia sugerido para a entrega ao cliente: o último dia útil até o alvo (fim do período ou
 * último prazo das tarefas). Alvo já vencido → primeiro dia útil; alvo depois da semana → null (fica para a semana certa).
 */
export function suggestDeliveryDay(target: string | null, days: WeekDay[]): string | null {
  const open = days.filter((d) => !d.off).map((d) => d.date);
  if (!open.length || !target) return null;
  if (target < open[0]) return open[0];
  // Sábado e domingo da mesma semana ainda contam: a entrega sai na sexta.
  if (target > addDays(days[0].date, 6)) return null;
  return [...open].reverse().find((d) => d <= target) ?? open[0];
}
