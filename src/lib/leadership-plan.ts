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

// ----- Tipos de entrega e divisões do mês -----------------------------------------------------

/** O que o cliente recebe: planejamento (estratégia do mês), conteúdo dividido em partes e fixas. */
export type DeliveryKind = "planejamento" | "feed" | "stories" | "video" | "relatorio" | "reuniao" | "outro";
export const DELIVERY_KINDS: { value: DeliveryKind; label: string; short: string }[] = [
  { value: "planejamento", label: "Planejamento", short: "Planej." },
  { value: "feed", label: "Feed", short: "Feed" },
  { value: "stories", label: "Stories", short: "Stories" },
  { value: "video", label: "Vídeos / Reels", short: "Vídeo" },
  { value: "relatorio", label: "Relatório", short: "Relat." },
  { value: "reuniao", label: "Reunião", short: "Reunião" },
  { value: "outro", label: "Outras", short: "Outra" },
];
export const kindLabel = (k: string | null | undefined) => DELIVERY_KINDS.find((x) => x.value === k)?.label ?? "Outras";
export const kindOrder = (k: string | null | undefined) => { const i = DELIVERY_KINDS.findIndex((x) => x.value === k); return i < 0 ? DELIVERY_KINDS.length : i; };
/** Conteúdo que vai ao ar num período: precisa ser entregue (aprovado) antes do período começar. */
export const isContentKind = (k: string | null | undefined) => k === "feed" || k === "stories" || k === "video";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Tipo da entrega pelo nome da frente/card/título e pela classificação do card do Workspace. */
export function inferKind(text: string, orderKind?: string | null): DeliveryKind {
  const t = fold(text ?? "");
  if (/planej|estrateg|pauta do mes|calendario editorial/.test(t) || orderKind === "strategy") return "planejamento";
  if (/stor/.test(t)) return "stories";
  if (/reels|video|youtube|tiktok/.test(t)) return "video";
  if (/feed|post|carross|estatic/.test(t)) return "feed";
  if (/relat/.test(t) || orderKind === "report") return "relatorio";
  if (/reuni|alinhamento/.test(t) || orderKind === "meeting_action") return "reuniao";
  return "outro";
}

const lastDayOfMonth = (month: string) => { const d = at(month); d.setMonth(d.getMonth() + 1); d.setDate(0); return isoOf(d); };

/** Divide o mês em partes: 1 (mês todo), 2 (quinzenas) ou 4 (semanas: 1–7, 8–15, 16–23, 24–fim). */
export function splitMonth(month: string, parts: number): { start: string; end: string; label: string }[] {
  const ym = month.slice(0, 8);
  const last = lastDayOfMonth(month);
  if (parts === 2) return [{ start: `${ym}01`, end: `${ym}15`, label: "1ª quinzena" }, { start: `${ym}16`, end: last, label: "2ª quinzena" }];
  if (parts === 4) return [["01", "07"], ["08", "15"], ["16", "23"], ["24", null]].map(([a, b], i) => ({ start: `${ym}${a}`, end: b ? `${ym}${b}` : last, label: `Semana ${i + 1}` }));
  return [{ start: `${ym}01`, end: last, label: "Mês todo" }];
}

/** Último dia útil (seg–sex, fora dos dias sem expediente) até `iso`. */
export function workdayOnOrBefore(iso: string, off: Map<string, string> | Set<string> = new Set()) {
  let d = iso;
  for (let i = 0; i < 14; i++) { const w = at(d).getDay(); if (w !== 0 && w !== 6 && !off.has(d)) return d; d = addDays(d, -1); }
  return iso;
}

/**
 * Dia-alvo da entrega ao cliente, antes de qualquer acordo:
 * - conteúdo (feed, stories, vídeo): `leadDays` antes do período começar (tempo de aprovação), em dia útil;
 * - planejamento do mês M: dia `planDay` do mês anterior (estratégia aprovada antes do mês começar);
 * - demais: sem alvo (fica o dia que a liderança der).
 */
export function deliveryTarget(input: { kind: string | null; month: string; periodStart?: string | null; leadDays?: number | null; planDay?: number }, off?: Map<string, string> | Set<string>): string | null {
  if (isContentKind(input.kind) && input.periodStart) return workdayOnOrBefore(addDays(input.periodStart, -Math.max(0, input.leadDays ?? 3)), off);
  if (input.kind === "planejamento") {
    const prev = at(input.month); prev.setDate(0); // último dia do mês anterior
    const day = Math.min(Math.max(1, input.planDay ?? 25), prev.getDate());
    return workdayOnOrBefore(`${isoOf(prev).slice(0, 8)}${pad(day)}`, off);
  }
  return null;
}

/** Nome da entrega: "Feed · 1ª quinzena", "Planejamento de dezembro". */
export function deliveryName(kind: DeliveryKind, month: string, part?: string | null) {
  if (kind === "planejamento") return `Planejamento de ${at(month).toLocaleDateString("pt-BR", { month: "long" })}`;
  const base = kindLabel(kind);
  return part && part !== "Mês todo" ? `${base} · ${part}` : base;
}

const overlap = (a0: string, a1: string, b0: string, b1: string) => {
  const s = a0 > b0 ? a0 : b0, e = a1 < b1 ? a1 : b1;
  return s > e ? 0 : Math.round((at(e).getTime() - at(s).getTime()) / 864e5) + 1;
};

/**
 * Card do Workspace que corresponde a uma entrega montada pela liderança (mesmo cliente, mesmo tipo
 * e período que se sobrepõe; planejamento: o do mesmo mês). Evita a entrega aparecer duas vezes.
 */
export function matchOrder<O extends { id: string; brandId: string; kind: string; month: string | null; periodStart: string | null; periodEnd: string | null }>(
  d: { brandId: string; kind: string; month: string; periodStart: string | null; periodEnd: string | null }, orders: O[],
): O | null {
  let best: O | null = null, score = 0;
  for (const o of orders) {
    if (o.brandId !== d.brandId || o.kind !== d.kind) continue;
    const s = d.periodStart && d.periodEnd && o.periodStart && o.periodEnd ? overlap(d.periodStart, d.periodEnd, o.periodStart, o.periodEnd) : o.month === d.month ? 1 : 0;
    if (s > score) { best = o; score = s; }
  }
  return best;
}
