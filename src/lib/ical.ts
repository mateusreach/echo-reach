// ---------------------------------------------------------------------------
// Echo · Agenda no formato iCal (RFC 5545), sem dependências.
// Lê a agenda do Google (endereço secreto iCal) e gera a agenda do Echo para
// assinar no Google. Também calcula as datas das rotinas fixas da equipe.
// Horários são exibidos no fuso de Brasília.
// ---------------------------------------------------------------------------

export type AgendaEvent = {
  id: string; title: string; date: string; allDay: boolean;
  time: string | null; endTime: string | null; location: string | null;
};

const TZ = "America/Sao_Paulo";
const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDaysUTC = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

/** Linhas "dobradas" do iCal começam com espaço: juntam-se à anterior. */
function unfold(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}
const unescape = (v: string) => v.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");

type Stamp = { date: string; time: string | null; allDay: boolean; utc: Date };

/** Converte um valor DTSTART/DTEND para data e hora de parede em Brasília. */
function parseStamp(params: string, value: string): Stamp | null {
  const v = value.trim();
  if (/VALUE=DATE(?!-)/i.test(params) || /^\d{8}$/.test(v)) {
    const m = v.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return null;
    const utc = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return { date: isoDate(utc), time: null, allDay: true, utc };
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  if (m[7] === "Z") {
    const utc = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(utc);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}`, allDay: false, utc };
  }
  // Hora local (com ou sem TZID): usada como hora de parede.
  const utc = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, allDay: false, utc };
}

type Raw = { uid: string; summary: string; location: string | null; start: Stamp; end: Stamp | null; rrule: Record<string, string> | null; exdates: Set<string>; recurrenceId: string | null; cancelled: boolean };

function readEvents(text: string): Raw[] {
  const out: Raw[] = [];
  let cur: Partial<Raw> & { exdates?: Set<string> } | null = null;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") { cur = { exdates: new Set() }; continue; }
    if (line === "END:VEVENT") {
      if (cur?.start) out.push({ uid: cur.uid ?? `ev-${out.length}`, summary: cur.summary ?? "(sem título)", location: cur.location ?? null, start: cur.start, end: cur.end ?? null, rrule: cur.rrule ?? null, exdates: cur.exdates ?? new Set(), recurrenceId: cur.recurrenceId ?? null, cancelled: !!cur.cancelled });
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const head = line.slice(0, i); const value = line.slice(i + 1);
    const [name, ...rest] = head.split(";"); const params = rest.join(";");
    switch (name.toUpperCase()) {
      case "UID": cur.uid = value; break;
      case "SUMMARY": cur.summary = unescape(value); break;
      case "LOCATION": cur.location = unescape(value) || null; break;
      case "DTSTART": cur.start = parseStamp(params, value) ?? undefined; break;
      case "DTEND": cur.end = parseStamp(params, value); break;
      case "STATUS": cur.cancelled = value.trim().toUpperCase() === "CANCELLED"; break;
      case "RECURRENCE-ID": cur.recurrenceId = parseStamp(params, value)?.date ?? null; break;
      case "RRULE": cur.rrule = Object.fromEntries(value.split(";").map((kv) => kv.split("=") as [string, string])); break;
      case "EXDATE": for (const v of value.split(",")) { const s = parseStamp(params, v); if (s) cur.exdates!.add(s.date); } break;
    }
  }
  return out;
}

const DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/** Datas (YYYY-MM-DD) de um evento repetido dentro do intervalo, com limite de segurança. */
function occurrences(e: Raw, from: string, to: string): string[] {
  const start = new Date(`${e.start.date}T00:00:00Z`);
  if (!e.rrule) return e.start.date >= from && e.start.date <= to ? [e.start.date] : [];
  const r = e.rrule;
  const freq = (r.FREQ ?? "").toUpperCase();
  const interval = Math.max(1, Number(r.INTERVAL ?? 1) || 1);
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const until = r.UNTIL ? (parseStamp("", r.UNTIL)?.date ?? "9999-12-31") : "9999-12-31";
  const byday = (r.BYDAY ?? "").split(",").map((d) => d.replace(/^[+-]?\d+/, "")).filter(Boolean);
  const out: string[] = [];
  let n = 0;
  const push = (d: Date) => { const s = isoDate(d); if (s > until || n >= count) return false; n++; if (s >= from && s <= to && !e.exdates.has(s)) out.push(s); return true; };
  for (let k = 0, cur = start; k < 2000; k++) {
    if (isoDate(cur) > to || isoDate(cur) > until || n >= count) break;
    if (freq === "DAILY") { push(cur); cur = addDaysUTC(cur, interval); }
    else if (freq === "WEEKLY") {
      const days = byday.length ? byday.map((d) => DAY.indexOf(d)).filter((d) => d >= 0).sort() : [start.getUTCDay()];
      const weekStart = addDaysUTC(cur, -cur.getUTCDay());
      for (const d of days) { const day = addDaysUTC(weekStart, d); if (day >= start && !push(day)) break; }
      cur = addDaysUTC(weekStart, 7 * interval);
    } else if (freq === "MONTHLY") {
      const m = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + k * interval, start.getUTCDate()));
      if (m.getUTCDate() === start.getUTCDate()) push(m);
      cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + (k + 1) * interval, 1));
    } else if (freq === "YEARLY") {
      push(new Date(Date.UTC(start.getUTCFullYear() + k * interval, start.getUTCMonth(), start.getUTCDate())));
      cur = new Date(Date.UTC(start.getUTCFullYear() + (k + 1) * interval, start.getUTCMonth(), start.getUTCDate()));
    } else { push(cur); break; }
  }
  return out;
}

/** Eventos do iCal entre `from` e `to` (inclusive), já com as repetições expandidas. */
export function parseICS(text: string, from: string, to: string): AgendaEvent[] {
  const raws = readEvents(text);
  // Ocorrências alteradas (RECURRENCE-ID) substituem a original naquele dia.
  const overridden = new Set(raws.filter((r) => r.recurrenceId).map((r) => `${r.uid}|${r.recurrenceId}`));
  const out: AgendaEvent[] = [];
  for (const r of raws) {
    if (r.cancelled) continue;
    const dates = r.recurrenceId ? (r.start.date >= from && r.start.date <= to ? [r.start.date] : []) : occurrences(r, from, to).filter((d) => !overridden.has(`${r.uid}|${d}`));
    for (const date of dates) out.push({ id: `${r.uid}|${date}`, title: r.summary, date, allDay: r.start.allDay, time: r.start.time, endTime: r.end?.time ?? null, location: r.location });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

// ----- Rotinas fixas da equipe ------------------------------------------------------------

export type RoutineFrequency = "diaria" | "dias_uteis" | "dias_semana" | "semanal" | "quinzenal" | "mensal";
export type OffDayPolicy = "manter" | "pular" | "adiar";
export type RoutineRule = {
  frequency: RoutineFrequency; weekday: number | null; month_day: number | null; start_date: string;
  weekdays?: number[] | null; end_date?: string | null; off_days?: OffDayPolicy | null;
};

const dowOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const plusDays = (iso: string, n: number) => isoDate(addDaysUTC(new Date(`${iso}T00:00:00Z`), n));

/** Datas que a regra prevê, sem tratar fim de semana/feriado (limitado a `from..to`, início e fim da série). */
function ruleDates(r: RoutineRule, from: string, to: string): string[] {
  const out: string[] = [];
  const lo = from > r.start_date ? from : r.start_date;
  const hi = r.end_date && r.end_date < to ? r.end_date : to;
  if (lo > hi) return out;
  const end = new Date(`${hi}T00:00:00Z`);
  let d = new Date(`${lo}T00:00:00Z`);
  if (r.frequency === "mensal") {
    for (let m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); m <= end; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
      const last = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
      const s = isoDate(new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), Math.min(r.month_day ?? 1, last))));
      if (s >= lo && s <= hi) out.push(s);
    }
    return out;
  }
  if (r.frequency === "diaria" || r.frequency === "dias_uteis" || r.frequency === "dias_semana") {
    const days = r.frequency === "dias_semana" ? new Set(r.weekdays?.length ? r.weekdays : [r.weekday ?? 1]) : r.frequency === "dias_uteis" ? new Set([1, 2, 3, 4, 5]) : null;
    for (; d <= end; d = addDaysUTC(d, 1)) if (!days || days.has(d.getUTCDay())) out.push(isoDate(d));
    return out;
  }
  const wd = r.weekday ?? 1;
  while (d.getUTCDay() !== wd) d = addDaysUTC(d, 1);
  // Semana de referência: a primeira ocorrência a partir do início.
  let first = new Date(`${r.start_date}T00:00:00Z`); while (first.getUTCDay() !== wd) first = addDaysUTC(first, 1);
  for (; d <= end; d = addDaysUTC(d, 7)) {
    const weeks = Math.round((d.getTime() - first.getTime()) / (7 * 86400000));
    if (r.frequency === "quinzenal" && weeks % 2 !== 0) continue;
    out.push(isoDate(d));
  }
  return out;
}

export type RoutineDate = { date: string; ruleDate: string };

/**
 * Ocorrências da rotina entre `from` e `to`, já com a regra de dia sem expediente:
 * "dias úteis" sempre pula sábado, domingo e feriado/folga; nas demais, `off_days` decide
 * se a ocorrência que cai em feriado/folga se mantém, é pulada ou vai para o próximo dia útil.
 * `ruleDate` é o dia previsto pela regra (a identidade da ocorrência; muda só quando é adiada).
 * Uma rotina diária "todo dia" inclui fins de semana; feriados seguem `off_days`.
 */
export function routineOccurrences(r: RoutineRule, from: string, to: string, offDays?: ReadonlySet<string> | null): RoutineDate[] {
  const off = offDays ?? new Set<string>();
  const policy: OffDayPolicy = r.frequency === "dias_uteis" ? "pular" : r.off_days ?? "manter";
  // Para "adiar", uma ocorrência um pouco antes de `from` pode cair dentro do intervalo.
  const raw = ruleDates(r, policy === "adiar" ? plusDays(from, -10) : from, to);
  const isOff = (iso: string) => off.has(iso) || (r.frequency === "dias_uteis" && (dowOf(iso) === 0 || dowOf(iso) === 6));
  const out: RoutineDate[] = [];
  const seen = new Set<string>();
  for (const ruleDate of raw) {
    let date = ruleDate;
    if (off.has(ruleDate) || (r.frequency === "dias_uteis" && isOff(ruleDate))) {
      if (policy === "pular") continue;
      if (policy === "adiar") { let n = 0; do { date = plusDays(date, 1); n++; } while ((off.has(date) || dowOf(date) === 0 || dowOf(date) === 6) && n < 15); }
    }
    if (date < from || date > to || seen.has(date)) continue;
    seen.add(date);
    out.push({ date, ruleDate });
  }
  return out;
}

/** Datas da rotina entre `from` e `to` (compatível com o uso antigo). */
export function routineDates(r: RoutineRule, from: string, to: string, offDays?: ReadonlySet<string> | null): string[] {
  return routineOccurrences(r, from, to, offDays).map((o) => o.date);
}

// ----- Geração (Echo → Google) ------------------------------------------------------------

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
/** Quebra linhas longas em 75 octetos, como pede o formato. */
const fold = (line: string) => line.length <= 74 ? line : line.match(/.{1,73}/g)!.join("\r\n ");

export type FeedItem = { uid: string; title: string; date: string; time?: string | null; durationMin?: number | null; description?: string | null; url?: string | null };

export function buildICS(name: string, items: FeedItem[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Reach//Echo//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`, `X-WR-TIMEZONE:${TZ}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const it of items) {
    const d = it.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${it.uid}@echo.reach`, `DTSTAMP:${stamp}`);
    if (it.time) {
      const [h, m] = it.time.split(":").map(Number);
      const endMin = h * 60 + m + (it.durationMin ?? 60);
      lines.push(`DTSTART;TZID=${TZ}:${d}T${pad(h)}${pad(m)}00`, `DTEND;TZID=${TZ}:${d}T${pad(Math.min(23, Math.floor(endMin / 60)))}${pad(endMin >= 24 * 60 ? 59 : endMin % 60)}00`);
    } else {
      const next = isoDate(addDaysUTC(new Date(`${it.date}T00:00:00Z`), 1)).replace(/-/g, "");
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`);
    }
    lines.push(`SUMMARY:${esc(it.title)}`);
    if (it.description) lines.push(`DESCRIPTION:${esc(it.description)}`);
    if (it.url) lines.push(`URL:${it.url}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ----- Rotinas sem a atualização do banco "rotinas recorrentes" ------------------------------
// O banco antigo só aceita semanal/quinzenal/mensal e não tem as colunas novas. Enquanto isso, a regra
// completa (todo dia, dias úteis, dias da semana, tipo, fim, responsável…) vai num marcador no fim da
// descrição, e as ocorrências (concluir, adiar, cancelar) vão em agency_events (category "rotina.ocorrencia").
export const ROUTINE_MARK = /\n*\[\[echo-rotina:(\{[\s\S]*\})\]\]\s*$/;
export const ROUTINE_OCC_CATEGORY = "rotina.ocorrencia";
/** Aplica a regra guardada no marcador (se houver) e devolve a descrição limpa. */
export function expandRoutineRow<T extends { description?: string | null }>(r: T): T {
  const m = String(r.description ?? "").match(ROUTINE_MARK);
  if (!m) return r;
  try {
    const extra = JSON.parse(m[1]);
    return { ...r, ...extra, description: String(r.description).replace(ROUTINE_MARK, "").trim() || null };
  } catch { return r; }
}
/** Ocorrência registrada em agency_events → mesmo formato de team_routine_occurrences. */
export function occFromEvent(e: { title: string; event_date: string; status: string; event_time?: string | null; description?: string | null; updated_at?: string | null }) {
  let x: Record<string, any> = {};
  try { x = JSON.parse(e.description ?? "{}") ?? {}; } catch { /* vazio */ }
  return {
    routine_id: e.title, occurrence_date: String(e.event_date).slice(0, 10), status: e.status, moved_to: x.moved_to ?? null, moved_time: x.moved_time ?? null,
    note: x.note ?? null, reason: x.reason ?? null, done_by: x.done_by ?? [], done_at: x.done_at ?? null, started_at: x.started_at ?? null, updated_at: e.updated_at ?? null,
  };
}
