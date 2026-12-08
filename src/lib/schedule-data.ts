// ---------------------------------------------------------------------------
// Echo · Agendamentos: a grade do mês (clientes × dias) com o formato e a situação
// de cada conteúdo. Substitui a planilha do Guilherme e fica visível para toda a equipe.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";

const db = supabase as any;

export type ContentKind = "estatico" | "carrossel" | "reels" | "stories" | "video";
export type ContentStatus = "em_branco" | "a_definir" | "pendente_interna" | "pendente_externa" | "agendado";
export const KINDS: { value: ContentKind; label: string; short: string }[] = [
  { value: "estatico", label: "Estático", short: "EST" },
  { value: "carrossel", label: "Carrossel", short: "CAR" },
  { value: "reels", label: "Reels", short: "REELS" },
  { value: "stories", label: "Stories", short: "STO" },
  { value: "video", label: "Vídeo", short: "VÍD" },
];
/** Cores da planilha: branco em branco, verde agendado, vermelho pendente externa, laranja pendente interna (+ amarelo "?" a definir). */
export const STATUSES: { value: ContentStatus; label: string; hint: string }[] = [
  { value: "em_branco", label: "Em branco", hint: "previsto, ainda sem material" },
  { value: "a_definir", label: "A definir", hint: "dia ou formato ainda não fechado (o “?” da planilha)" },
  { value: "pendente_interna", label: "Pendente avaliação interna", hint: "pronto, aguardando a avaliação da equipe" },
  { value: "pendente_externa", label: "Pendente avaliação externa", hint: "com o cliente para aprovar" },
  { value: "agendado", label: "Agendado", hint: "aprovado e programado na rede" },
];
export const kindLabel = (k: ContentKind) => KINDS.find((x) => x.value === k)?.label ?? k;
export const statusLabel = (s: ContentStatus) => STATUSES.find((x) => x.value === s)?.label ?? s;

export type ScheduleItem = { id: string; brandId: string; line: string; day: string; kind: ContentKind; status: ContentStatus; collab: string[]; taskId: string | null; note: string | null; time: string | null; position: number };
export type ScheduleLine = { id: string; brandId: string; name: string; position: number };

const rowOf = (r: any): ScheduleItem => ({ id: r.id, brandId: r.brand_id, line: r.line ?? "", day: r.day, kind: r.kind, status: r.status, collab: r.collab_brand_ids ?? [], taskId: r.task_id ?? null, note: r.note ?? null, time: r.event_time ? String(r.event_time).slice(0, 5) : null, position: r.position ?? 0 });

// ----- Regras puras (testadas) ----------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;
export const shiftMonth = (month: string, n: number) => { const d = new Date(`${month}T12:00:00`); d.setMonth(d.getMonth() + n); return monthOf(isoOf(d)); };

/** Todos os dias do mês, com o dia da semana (0 = domingo). */
export function monthDays(month: string): { date: string; weekday: number }[] {
  const out: { date: string; weekday: number }[] = [];
  const d = new Date(`${month}T12:00:00`);
  const m = d.getMonth();
  while (d.getMonth() === m) { out.push({ date: isoOf(d), weekday: d.getDay() }); d.setDate(d.getDate() + 1); }
  return out;
}

/** Dias entre duas datas (inclusive), com o dia da semana. */
export function rangeDays(from: string, to: string): { date: string; weekday: number }[] {
  const out: { date: string; weekday: number }[] = [];
  const d = new Date(`${from}T12:00:00`);
  for (let i = 0; i < 400 && isoOf(d) <= to; i++) { out.push({ date: isoOf(d), weekday: d.getDay() }); d.setDate(d.getDate() + 1); }
  return out;
}

export type PeriodMode = "dia" | "semana" | "mes" | "periodo";
/** Maior período personalizado que a grade carrega de uma vez (mantém a tela rápida). */
export const MAX_RANGE_DAYS = 92;
const addDaysISO = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };
/** Início e fim do período que contém `anchor`. Semana começa na segunda. Personalizado usa `from`/`to`. */
export function periodRange(mode: PeriodMode, anchor: string, custom?: { from?: string; to?: string }): { from: string; to: string } {
  if (mode === "dia") return { from: anchor, to: anchor };
  if (mode === "semana") { const wd = new Date(`${anchor}T12:00:00`).getDay(); const from = addDaysISO(anchor, -((wd + 6) % 7)); return { from, to: addDaysISO(from, 6) }; }
  if (mode === "mes") { const from = monthOf(anchor); return { from, to: monthDays(from).at(-1)!.date }; }
  const from = custom?.from || anchor;
  let to = custom?.to && custom.to >= from ? custom.to : from;
  if (rangeDays(from, to).length > MAX_RANGE_DAYS) to = addDaysISO(from, MAX_RANGE_DAYS - 1);
  return { from, to };
}
/** Próximo/anterior período: dia a dia, semana a semana, mês a mês; personalizado anda pelo próprio tamanho. */
export function shiftPeriod(mode: PeriodMode, anchor: string, n: number, custom?: { from?: string; to?: string }): { anchor: string; from?: string; to?: string } {
  if (mode === "dia") return { anchor: addDaysISO(anchor, n) };
  if (mode === "semana") return { anchor: addDaysISO(anchor, 7 * n) };
  if (mode === "mes") return { anchor: shiftMonth(monthOf(anchor), n) };
  const r = periodRange("periodo", anchor, custom);
  const len = rangeDays(r.from, r.to).length;
  return { anchor: addDaysISO(r.from, len * n), from: addDaysISO(r.from, len * n), to: addDaysISO(r.to, len * n) };
}

/** Situação que vale na grade: se o conteúdo está ligado a uma demanda em avaliação, a demanda manda. */
export function effectiveStatus(item: Pick<ScheduleItem, "status">, taskStatus?: string | null): ContentStatus {
  if (item.status === "agendado") return "agendado";
  if (taskStatus === "Avaliação interna") return "pendente_interna";
  if (taskStatus === "Avaliação externa") return "pendente_externa";
  return item.status;
}

/**
 * Repete o padrão de um mês no seguinte pela ocorrência do dia da semana
 * (2ª terça → 2ª terça). Quinta ocorrência que não existe no mês novo é descartada. Situação volta para "em branco".
 */
export function repeatPattern(items: Pick<ScheduleItem, "brandId" | "line" | "day" | "kind" | "collab" | "time">[], toMonth: string) {
  const target = monthDays(toMonth);
  const out: { brandId: string; line: string; day: string; kind: ContentKind; collab: string[]; time: string | null }[] = [];
  for (const it of items) {
    const d = new Date(`${it.day}T12:00:00`);
    const nth = Math.ceil(d.getDate() / 7);
    const same = target.filter((x) => x.weekday === d.getDay());
    const day = same[nth - 1]?.date;
    if (day) out.push({ brandId: it.brandId, line: it.line, day, kind: it.kind as ContentKind, collab: it.collab, time: it.time });
  }
  return out;
}

/** Planilha (CSV com ;) no formato da grade: uma linha por cliente/linha, uma coluna por dia. */
export function toCSV(period: string | { date: string; weekday: number }[], rows: { label: string; brandId: string; line: string }[], items: ScheduleItem[]) {
  const days = typeof period === "string" ? monthDays(period) : period;
  const wd = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = ["Cliente", ...days.map((d) => `${d.date.slice(8, 10)}/${d.date.slice(5, 7)} ${wd[d.weekday]}`)];
  const lines = rows.map((r) => [r.label, ...days.map((d) => items.filter((i) => i.brandId === r.brandId && i.line === r.line && i.day === d.date).sort((a, b) => a.position - b.position).map((i) => `${kindLabel(i.kind).toUpperCase()}${i.status !== "em_branco" ? ` (${statusLabel(i.status)})` : ""}`).join(" + ") || "-")]);
  return [head, ...lines].map((l) => l.map(esc).join(";")).join("\n");
}

// ----- Dados ---------------------------------------------------------------------------------

let demo: { items: ScheduleItem[]; lines: ScheduleLine[]; order?: Record<string, number> } | null = null;
function demoStore(month: string, brandIds: string[]) {
  if (demo) return demo;
  // Demo: mês anterior, atual e seguinte, para testar a virada de mês/ano.
  const days = [shiftMonth(month, -1), month, shiftMonth(month, 1)].flatMap((m) => monthDays(m));
  const items: ScheduleItem[] = [];
  const kinds: ContentKind[] = ["estatico", "reels", "carrossel", "reels", "estatico"];
  const st: ContentStatus[] = ["agendado", "agendado", "pendente_interna", "pendente_externa", "em_branco", "a_definir"];
  brandIds.slice(0, 8).forEach((b, bi) => {
    days.filter((d) => [2, 4, 6].includes(d.weekday) || (bi % 2 === 0 && d.weekday === 1)).forEach((d, di) => {
      if ((di + bi) % 3 === 2) return;
      items.push({ id: `cs-${bi}-${di}`, brandId: b, line: "", day: d.date, kind: kinds[(di + bi) % kinds.length], status: d.date < isoOf(new Date()) ? "agendado" : st[(di + bi) % st.length], collab: [], taskId: null, note: null, time: null, position: 0 });
    });
  });
  if (brandIds[1] && items[3]) { items[3].collab = [brandIds[1]]; items[3].note = "Collab"; }
  const lines: ScheduleLine[] = brandIds[0] ? [{ id: "l1", brandId: brandIds[0], name: "Stories", position: 1 }] : [];
  if (brandIds[0]) days.filter((d) => d.weekday >= 1 && d.weekday <= 5).forEach((d, i) => items.push({ id: `cs-s-${i}`, brandId: brandIds[0], line: "Stories", day: d.date, kind: "stories", status: d.date < isoOf(new Date()) ? "agendado" : "em_branco", collab: [], taskId: null, note: null, time: null, position: 0 }));
  return (demo = { items, lines });
}

export async function loadSchedule(month: string, brandIds: string[]) { return loadScheduleRange(month, monthDays(month).at(-1)!.date, brandIds); }
/** Conteúdos de um intervalo de dias (só o intervalo pedido; a permissão de cada cliente vem do banco). */
export async function loadScheduleRange(from: string, end: string, brandIds: string[]): Promise<{ items: ScheduleItem[]; lines: ScheduleLine[]; order: Record<string, number> }> {
  if (isDemoMode()) { const s = demoStore(monthOf(from), brandIds); return structuredClone({ items: s.items.filter((i) => i.day >= from && i.day <= end), lines: s.lines, order: s.order ?? {} }); }
  const [items, lines, order] = await Promise.all([
    db.from("content_schedule").select("*").gte("day", from).lte("day", end).order("day").order("position"),
    db.from("content_schedule_lines").select("*").order("position").order("name"),
    // A ordem é opcional: se a tabela ainda não existir, a grade segue em ordem alfabética.
    db.from("content_schedule_order").select("brand_id, position").then((r: any) => (r.error ? { data: [] } : r)),
  ]);
  if (items.error) throw items.error;
  if (lines.error) throw lines.error;
  return {
    items: (items.data ?? []).map(rowOf),
    lines: (lines.data ?? []).map((r: any) => ({ id: r.id, brandId: r.brand_id, name: r.name, position: r.position ?? 0 })),
    order: Object.fromEntries(((order.data ?? []) as any[]).map((r) => [r.brand_id, r.position])),
  };
}

/** Ordem dos clientes na grade: a lista inteira, na ordem desejada (vale para toda a equipe). */
export async function saveBrandOrder(brandIds: string[]) {
  if (isDemoMode()) { if (demo) demo.order = Object.fromEntries(brandIds.map((id, i) => [id, i])); return; }
  const { error } = await db.from("content_schedule_order").upsert(brandIds.map((brand_id, position) => ({ brand_id, position, updated_at: new Date().toISOString() })), { onConflict: "brand_id" });
  if (error) throw error;
}

/** Ordena clientes pela ordem salva; quem não tem posição vai para o fim, em ordem alfabética. */
export function orderBrands<T extends { id: string; name: string }>(brands: T[], order: Record<string, number>): T[] {
  return [...brands].sort((a, b) => (order[a.id] ?? 1e6) - (order[b.id] ?? 1e6) || a.name.localeCompare(b.name, "pt-BR"));
}

/** Move um item para antes de outro (ou para o fim), devolvendo a nova lista de ids. */
export function moveBefore(ids: string[], id: string, beforeId: string | null) {
  const rest = ids.filter((x) => x !== id);
  const at = beforeId ? rest.indexOf(beforeId) : rest.length;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}

export type ItemInput = { brandId: string; line: string; day: string; kind: ContentKind; status?: ContentStatus; collab?: string[]; taskId?: string | null; note?: string | null; time?: string | null; position?: number };

export async function addItems(inputs: ItemInput[]) {
  if (!inputs.length) return;
  if (isDemoMode()) { for (const i of inputs) demo?.items.push({ id: crypto.randomUUID(), brandId: i.brandId, line: i.line, day: i.day, kind: i.kind, status: i.status ?? "em_branco", collab: i.collab ?? [], taskId: i.taskId ?? null, note: i.note ?? null, time: i.time ?? null, position: i.position ?? 0 }); return; }
  const { error } = await db.from("content_schedule").insert(inputs.map((i) => ({ brand_id: i.brandId, line: i.line, day: i.day, kind: i.kind, status: i.status ?? "em_branco", collab_brand_ids: i.collab ?? [], task_id: i.taskId ?? null, note: i.note ?? null, event_time: i.time || null, position: i.position ?? 0 })));
  if (error) throw error;
}

export async function updateItem(id: string, patch: Partial<Omit<ScheduleItem, "id">>) {
  if (isDemoMode()) { const it = demo?.items.find((x) => x.id === id); if (it) Object.assign(it, patch); return; }
  const row: Record<string, unknown> = {};
  if (patch.brandId !== undefined) row.brand_id = patch.brandId;
  if (patch.line !== undefined) row.line = patch.line;
  if (patch.day !== undefined) row.day = patch.day;
  if (patch.kind !== undefined) row.kind = patch.kind;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.collab !== undefined) row.collab_brand_ids = patch.collab;
  if ("taskId" in patch) row.task_id = patch.taskId ?? null;
  if ("note" in patch) row.note = patch.note?.trim() || null;
  if ("time" in patch) row.event_time = patch.time || null;
  if (patch.position !== undefined) row.position = patch.position;
  const { error } = await db.from("content_schedule").update(row).eq("id", id);
  if (error) throw error;
}

export async function deleteItem(id: string) {
  if (isDemoMode()) { if (demo) demo.items = demo.items.filter((x) => x.id !== id); return; }
  const { error } = await db.from("content_schedule").delete().eq("id", id);
  if (error) throw error;
}

export async function addLine(brandId: string, name: string) {
  const clean = name.trim();
  if (!clean) throw new Error("Dê um nome à linha (ex.: TikTok, Stories).");
  if (isDemoMode()) { demo?.lines.push({ id: crypto.randomUUID(), brandId, name: clean, position: 99 }); return; }
  const { error } = await db.from("content_schedule_lines").insert({ brand_id: brandId, name: clean, position: 99 });
  if (error) throw error.code === "23505" ? new Error("Este cliente já tem uma linha com esse nome.") : error;
}

export async function deleteLine(line: ScheduleLine) {
  if (isDemoMode()) { if (demo) { demo.lines = demo.lines.filter((x) => x.id !== line.id); demo.items = demo.items.filter((i) => !(i.brandId === line.brandId && i.line === line.name)); } return; }
  const del = await db.from("content_schedule").delete().eq("brand_id", line.brandId).eq("line", line.name);
  if (del.error) throw del.error;
  const { error } = await db.from("content_schedule_lines").delete().eq("id", line.id);
  if (error) throw error;
}
