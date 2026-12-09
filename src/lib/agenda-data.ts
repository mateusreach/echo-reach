// ---------------------------------------------------------------------------
// Echo · Agenda pessoal: Google Agenda e rotinas fixas da equipe
// ---------------------------------------------------------------------------
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { myOrganizationId } from "./agency-data";
import { expandRoutineRow, occFromEvent, ROUTINE_MARK, ROUTINE_OCC_CATEGORY, routineOccurrences, type AgendaEvent, type OffDayPolicy, type RoutineFrequency } from "./ical";
import { addDays, toISO, today } from "./workspace-data";
import { listOpsTasks } from "./ops-data";

const db = supabase as any;

// ----- Google Agenda ------------------------------------------------------------------------

export type CalendarLink = { hasGoogle: boolean; exportToken: string | null };
let demoLink: { google: string | null; token: string } = { google: null, token: "demo-token" };

export async function loadCalendarLink(): Promise<CalendarLink> {
  if (isDemoMode()) return { hasGoogle: !!demoLink.google, exportToken: demoLink.token };
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return { hasGoogle: false, exportToken: null };
  let { data, error } = await db.from("user_calendar_links").select("google_ics_url, export_token").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  // Primeira visita: cria o vínculo (gera a chave do link de exportação).
  if (!data) ({ data, error } = await db.from("user_calendar_links").insert({ user_id: uid }).select("google_ics_url, export_token").single());
  if (error) throw error;
  return { hasGoogle: !!data?.google_ics_url, exportToken: data?.export_token ?? null };
}

export const GOOGLE_HELP = "Google Agenda → Configurações → sua agenda → Integrar agenda → “Endereço secreto no formato iCal”.";

export async function saveGoogleLink(url: string | null) {
  const clean = url?.trim() || null;
  if (clean && !/^https:\/\/calendar\.google\.com\/calendar\/ical\/\S+\.ics$/.test(clean))
    throw new Error("Cole o “Endereço secreto no formato iCal” (começa com https://calendar.google.com/calendar/ical/ e termina em .ics).");
  if (isDemoMode()) { demoLink = { ...demoLink, google: clean }; return; }
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await db.from("user_calendar_links").upsert({ user_id: auth.user?.id, google_ics_url: clean }, { onConflict: "user_id" });
  if (error) throw error;
}

/** Gera uma nova chave: o link antigo da agenda do Echo para de funcionar. */
export async function resetExportToken() {
  if (isDemoMode()) { demoLink = { ...demoLink, token: crypto.randomUUID() }; return; }
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await db.from("user_calendar_links").update({ export_token: crypto.randomUUID() }).eq("user_id", auth.user?.id);
  if (error) throw error;
}

export const exportUrl = (token: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/agenda-echo/${token}`;

const demoGoogle = (): AgendaEvent[] => {
  const d = (n: number) => toISO(addDays(today(), n));
  return [
    { id: "g1", title: "Dentista", date: d(0), allDay: false, time: "17:30", endTime: "18:30", location: "Centro" },
    { id: "g2", title: "Almoço com fornecedor", date: d(1), allDay: false, time: "12:30", endTime: "13:30", location: null },
    { id: "g3", title: "Aniversário da Ana", date: d(3), allDay: true, time: null, endTime: null, location: null },
  ];
};

async function googleEvents(from: string, to: string) {
  if (isDemoMode()) return { connected: !!demoLink.google, events: demoLink.google ? demoGoogle() : [], error: null };
  const { getGoogleEvents } = await import("./agenda.functions");
  return getGoogleEvents({ data: { from, to } });
}

// ----- Rotinas fixas da equipe ----------------------------------------------------------------

export type Frequency = RoutineFrequency;
export type RoutineKind = "compromisso" | "tarefa";
export type Completion = "equipe" | "individual";
export type Routine = {
  id: string; title: string; description: string | null; frequency: Frequency;
  weekday: number | null; month_day: number | null; start_date: string;
  start_time: string | null; duration_min: number | null; people: string[]; active: boolean;
  /** Dias da semana (0 = domingo) quando a repetição é "dias da semana". */
  weekdays: number[];
  /** Último dia da série (vazio = sem fim). */
  end_date: string | null;
  /** Compromisso só aparece na agenda; tarefa precisa ser cumprida e concluída. */
  kind: RoutineKind;
  /** Tarefa: basta uma pessoa concluir pela equipe, ou cada participante conclui a sua. */
  completion: Completion;
  owner_id: string | null;
  brand_ids: string[];
  /** O que fazer quando cai em feriado/folga (dias úteis sempre pula). */
  off_days: OffDayPolicy;
  parent_id: string | null;
  created_at: string | null;
};
export type RoutineInput = Omit<Routine, "id" | "created_at">;
/** Repetições oferecidas no formulário ("semanal" antigo aparece como "dias da semana" com um dia). */
export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "diaria", label: "Todo dia" }, { value: "dias_uteis", label: "Dias úteis" }, { value: "dias_semana", label: "Dias da semana" },
  { value: "quinzenal", label: "A cada 15 dias" }, { value: "mensal", label: "Todo mês" },
];
export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const OFF_DAY_POLICIES: { value: OffDayPolicy; label: string; hint: string }[] = [
  { value: "manter", label: "Acontece mesmo assim", hint: "Mantém no feriado/folga." },
  { value: "pular", label: "Pula", hint: "Não acontece nesse dia." },
  { value: "adiar", label: "Vai para o próximo dia útil", hint: "Passa para o dia útil seguinte." },
];

const base = { weekdays: [], end_date: null, kind: "compromisso" as const, completion: "equipe" as const, owner_id: null, brand_ids: [], off_days: "manter" as const, parent_id: null, created_at: "2026-01-01T00:00:00Z" };
let demoRoutines: Routine[] | null = null;
const demoR = () => (demoRoutines ??= [
  { ...base, id: "r1", title: "Reunião de pauta", description: "Prioridades da semana e distribuição das demandas.", frequency: "semanal", weekday: 1, month_day: null, start_date: "2026-01-05", start_time: "09:00", duration_min: 45, people: [], active: true },
  { ...base, id: "r2", title: "Fechamento de métricas", description: null, frequency: "quinzenal", weekday: 5, month_day: null, start_date: "2026-10-02", start_time: "16:00", duration_min: 60, people: ["u-rafael", "u-helena"], active: true },
  { ...base, id: "r3", title: "Relatório mensal dos clientes", description: "Enviar até o fim do dia.", frequency: "mensal", weekday: null, month_day: 5, start_date: "2026-01-01", start_time: null, duration_min: null, people: [], active: true, kind: "tarefa" },
  { ...base, id: "r4", title: "Checar posts e agendamentos", description: "Conferir se os posts do dia saíram e se a grade de amanhã está agendada.", frequency: "dias_uteis", weekday: null, month_day: null, start_date: "2026-11-30", start_time: "10:00", duration_min: 30, people: [], active: true, kind: "tarefa", completion: "equipe", owner_id: "u-helena", created_at: "2026-11-30T09:00:00Z" },
]);

const rowOf = (raw: any): Routine => { const r = expandRoutineRow(raw); return {
  id: r.id, title: r.title, description: r.description, frequency: r.frequency, weekday: r.weekday, month_day: r.month_day, start_date: r.start_date,
  start_time: r.start_time ? String(r.start_time).slice(0, 5) : null, duration_min: r.duration_min, people: r.people ?? [], active: r.active,
  weekdays: r.weekdays ?? [], end_date: r.end_date ?? null, kind: r.kind ?? "compromisso", completion: r.completion ?? "equipe", owner_id: r.owner_id ?? null,
  brand_ids: r.brand_ids ?? [], off_days: r.off_days ?? "manter", parent_id: r.parent_id ?? null, created_at: r.created_at ?? null,
}; };

export async function listRoutines(): Promise<Routine[]> {
  if (isDemoMode()) return structuredClone(demoR());
  const { data, error } = await db.from("team_routines").select("*").order("title");
  if (error) throw error;
  return (data ?? []).map(rowOf);
}

/** Normaliza a regra antes de gravar ("dias da semana" com um dia só vira "semanal", que funciona até sem a atualização do banco). */
export function normalizeRoutine(input: RoutineInput) {
  let { frequency, weekday, weekdays } = input;
  weekdays = [...new Set(weekdays ?? [])].sort();
  if (frequency === "semanal") { weekdays = []; weekday = weekday ?? 1; }
  if (frequency === "dias_semana") {
    if (!weekdays.length) throw new Error("Escolha pelo menos um dia da semana.");
    if (weekdays.length === 1) { frequency = "semanal"; weekday = weekdays[0]; weekdays = []; } else weekday = null;
  }
  if (frequency === "quinzenal") weekday = weekday ?? 1;
  if (frequency === "diaria" || frequency === "dias_uteis" || frequency === "mensal") weekday = null;
  const row = {
    ...input, frequency, weekday, weekdays, title: input.title.trim(), description: input.description?.trim() || null,
    month_day: frequency === "mensal" ? input.month_day ?? 1 : null, start_time: input.start_time || null,
    end_date: input.end_date || null, owner_id: input.owner_id || null, completion: input.kind === "tarefa" ? input.completion : "equipe",
  };
  if (!row.title) throw new Error("Dê um nome à rotina.");
  if (row.end_date && row.end_date < row.start_date) throw new Error("O fim não pode ser antes do início.");
  return row;
}
const LEGACY = ["title", "description", "frequency", "weekday", "month_day", "start_date", "start_time", "duration_min", "people", "active"] as const;
const needsNewSchema = (r: ReturnType<typeof normalizeRoutine>) => !["semanal", "quinzenal", "mensal"].includes(r.frequency) || r.kind !== "compromisso" || !!r.end_date || !!r.owner_id || r.brand_ids.length > 0 || r.off_days !== "manter";
/** Banco sem as colunas novas: grava a regra antiga + a regra completa num marcador no fim da descrição. */
const EXTRA = ["frequency", "weekday", "weekdays", "end_date", "kind", "completion", "owner_id", "brand_ids", "off_days", "parent_id"] as const;
function legacyPayload(row: ReturnType<typeof normalizeRoutine>) {
  const out: Record<string, unknown> = Object.fromEntries(LEGACY.map((k) => [k, (row as any)[k]]));
  const desc = (row.description ?? "").replace(ROUTINE_MARK, "").trim();
  out.description = desc || null;
  if (!needsNewSchema(row)) return out;
  if (!["semanal", "quinzenal", "mensal"].includes(row.frequency)) {
    out.frequency = "semanal";
    out.weekday = row.weekday ?? row.weekdays?.[0] ?? 1;
  }
  const extra = Object.fromEntries(EXTRA.map((k) => [k, (row as any)[k] ?? null]));
  out.description = `${desc ? `${desc}\n\n` : ""}[[echo-rotina:${JSON.stringify(extra)}]]`;
  return out;
}
const missingColumn = (e: any) => /column|schema cache|does not exist|42703|PGRST204/i.test(`${e?.code ?? ""} ${e?.message ?? ""}`);

/** Grava a rotina. Se o banco ainda não tem as colunas novas, grava só o que ele entende (ou explica o que falta). */
export async function saveRoutine(id: string | null, input: RoutineInput): Promise<string> {
  const row = normalizeRoutine(input);
  if (isDemoMode()) {
    const list = demoR();
    if (id) { demoRoutines = list.map((r) => (r.id === id ? { ...r, ...row } : r)); return id; }
    const nid = crypto.randomUUID(); list.push({ id: nid, ...row, created_at: new Date().toISOString() }); return nid;
  }
  const write = async (payload: Record<string, unknown>) => {
    if (id) { const { error } = await db.from("team_routines").update(payload).eq("id", id); return { error, id }; }
    const organization_id = await myOrganizationId();
    if (!organization_id) throw new Error("Sua conta não está ligada a uma agência.");
    const { data, error } = await db.from("team_routines").insert({ ...payload, organization_id }).select("id").single();
    return { error, id: data?.id as string };
  };
  let res = await write(row);
  if (res.error && missingColumn(res.error)) res = await write(legacyPayload(row));
  if (res.error) throw res.error;
  return res.id;
}

/**
 * Muda a regra "desta data em diante": a série atual termina na véspera e começa outra, ligada a ela.
 * As ocorrências passadas (e o histórico de quem concluiu) continuam na série antiga.
 */
export async function splitRoutine(old: Routine, from: string, input: RoutineInput) {
  const prev = new Date(`${from}T12:00:00`); prev.setDate(prev.getDate() - 1);
  const eve = toISO(prev);
  if (eve < old.start_date) return saveRoutine(old.id, { ...input, start_date: from });
  const { id: _id, created_at: _c, ...rest } = old;
  await saveRoutine(old.id, { ...rest, end_date: eve });
  return saveRoutine(null, { ...input, start_date: from, parent_id: old.id });
}

export async function deleteRoutine(id: string) {
  if (isDemoMode()) { demoRoutines = demoR().filter((r) => r.id !== id); demoOcc = demoOcc.filter((o) => o.routine_id !== id); return; }
  const { error } = await db.from("team_routines").delete().eq("id", id);
  if (error) throw error;
}

export function describeRoutine(r: Pick<Routine, "frequency" | "weekday" | "month_day" | "start_time"> & Partial<Pick<Routine, "weekdays" | "end_date">>) {
  const short = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const when = r.frequency === "mensal" ? `todo dia ${r.month_day}`
    : r.frequency === "diaria" ? "todo dia"
    : r.frequency === "dias_uteis" ? "dias úteis (seg a sex, sem feriados)"
    : r.frequency === "dias_semana" ? (r.weekdays?.length ? r.weekdays.map((d) => short[d]).join(", ") : WEEKDAYS[r.weekday ?? 1].toLowerCase())
    : r.frequency === "quinzenal" ? `a cada 15 dias, ${WEEKDAYS[r.weekday ?? 1].toLowerCase()}`
    : `toda ${WEEKDAYS[r.weekday ?? 1].toLowerCase()}`;
  const end = r.end_date ? ` · até ${r.end_date.slice(8, 10)}/${r.end_date.slice(5, 7)}/${r.end_date.slice(0, 4)}` : "";
  return `${when.charAt(0).toUpperCase()}${when.slice(1)}${r.start_time ? ` às ${r.start_time}` : ""}${end}`;
}

// ----- Ocorrências (uma linha só quando alguém age) -----------------------------------------

export type OccStatus = "pendente" | "em_andamento" | "concluida" | "adiada" | "cancelada";
export type OccRow = {
  routine_id: string; occurrence_date: string; status: OccStatus; moved_to: string | null; moved_time: string | null;
  note: string | null; reason: string | null; done_by: string[]; done_at: string | null; started_at: string | null; updated_at: string | null;
};
export type OccPatch = Partial<Omit<OccRow, "routine_id" | "occurrence_date" | "updated_at">>;
export const OCC_LABEL: Record<OccStatus, string> = { pendente: "Pendente", em_andamento: "Em andamento", concluida: "Concluída", adiada: "Adiada", cancelada: "Cancelada" };
let demoOcc: OccRow[] = [];
const occOf = (r: any): OccRow => ({ routine_id: r.routine_id, occurrence_date: r.occurrence_date, status: r.status, moved_to: r.moved_to ?? null, moved_time: r.moved_time ? String(r.moved_time).slice(0, 5) : null, note: r.note ?? null, reason: r.reason ?? null, done_by: r.done_by ?? [], done_at: r.done_at ?? null, started_at: r.started_at ?? null, updated_at: r.updated_at ?? null });
const missingTable = (e: any) => /42P01|PGRST205|does not exist|schema cache|Could not find the table/i.test(`${e?.code ?? ""} ${e?.message ?? ""}`);

/** Ocorrências registradas no intervalo (pelo dia previsto ou pelo dia para onde foram adiadas). */
export async function listOccurrenceRows(from: string, to: string): Promise<{ rows: OccRow[]; missing: boolean }> {
  if (isDemoMode()) return { rows: structuredClone(demoOcc.filter((o) => (o.occurrence_date >= from && o.occurrence_date <= to) || (o.moved_to && o.moved_to >= from && o.moved_to <= to))), missing: false };
  const { data, error } = await db.from("team_routine_occurrences").select("*").or(`and(occurrence_date.gte.${from},occurrence_date.lte.${to}),and(moved_to.gte.${from},moved_to.lte.${to})`);
  if (error) { if (missingTable(error)) return { rows: await compatOccRows(from, to), missing: false }; throw error; }
  return { rows: (data ?? []).map(occOf), missing: false };
}

/** Registra uma ação numa ocorrência. Uma linha por (rotina, dia): repetir o clique atualiza, nunca duplica. */
export async function saveOccurrence(routineId: string, ruleDate: string, patch: OccPatch) {
  if (isDemoMode()) {
    if ((globalThis as any).__echoDemoFail?.includes?.("routine")) throw new Error("Falha simulada ao salvar a rotina.");
    const i = demoOcc.findIndex((o) => o.routine_id === routineId && o.occurrence_date === ruleDate);
    const cur: OccRow = i >= 0 ? demoOcc[i] : { routine_id: routineId, occurrence_date: ruleDate, status: "pendente", moved_to: null, moved_time: null, note: null, reason: null, done_by: [], done_at: null, started_at: null, updated_at: null };
    const next = { ...cur, ...patch, updated_at: new Date().toISOString() };
    if (i >= 0) demoOcc[i] = next; else demoOcc.push(next);
    return;
  }
  const organization_id = await myOrganizationId();
  const { error } = await db.from("team_routine_occurrences").upsert({ organization_id, routine_id: routineId, occurrence_date: ruleDate, ...patch }, { onConflict: "routine_id,occurrence_date" });
  if (error) { if (missingTable(error)) return compatSaveOcc(organization_id, routineId, ruleDate, patch); throw error; }
}

export type Occurrence = {
  key: string; routine: Routine; date: string; ruleDate: string; time: string | null; endTime: string | null;
  status: OccStatus; row: OccRow | null; late: boolean; moved: boolean; mineDone: boolean;
};
const endOf = (time: string | null, min: number | null) => { if (!time || !min) return null; const [h, m] = time.split(":").map(Number); const t = h * 60 + m + min; return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
export const routineFor = (r: Routine, userId?: string | null) => !r.people.length || !userId || r.people.includes(userId) || r.owner_id === userId;

/**
 * Junta a regra (o que deveria acontecer) com o que a equipe registrou (concluiu, adiou, cancelou).
 * Ocorrências de tarefa que ficaram para trás sem conclusão voltam marcadas como atrasadas, sem
 * contar dias anteriores à criação da rotina. Pausadas não geram nada.
 */
export function buildOccurrences(routines: Routine[], rows: OccRow[], from: string, to: string, opts: { offDays?: ReadonlySet<string> | null; userId?: string | null; today: string }): Occurrence[] {
  const byKey = new Map(rows.map((o) => [`${o.routine_id}|${o.occurrence_date}`, o]));
  const out: Occurrence[] = [];
  const make = (r: Routine, date: string, ruleDate: string, row: OccRow | null, moved: boolean): Occurrence => {
    const mineDone = !!opts.userId && !!row?.done_by.includes(opts.userId);
    // Adiada: no dia novo ela volta a ser pendente (e pode ser iniciada/concluída lá, sem voltar ao dia antigo).
    const status: OccStatus = row?.status === "adiada" ? "pendente" : row?.status ?? "pendente";
    const shown: OccStatus = r.completion === "individual" && mineDone && status !== "cancelada" ? "concluida" : status;
    const time = (moved ? row?.moved_time : null) ?? r.start_time;
    return { key: `${r.id}|${ruleDate}`, routine: r, date, ruleDate, time, endTime: endOf(time, r.duration_min), status: shown, row, moved, mineDone,
      late: r.kind === "tarefa" && date < opts.today && shown !== "concluida" && shown !== "cancelada" };
  };
  for (const r of routines) {
    if (!r.active) continue;
    // Não cobra dias antes de a rotina existir (criada hoje com início no passado não nasce atrasada).
    const born = r.created_at ? r.created_at.slice(0, 10) : r.start_date;
    for (const o of routineOccurrences(r, from, to, opts.offDays)) {
      const row = byKey.get(`${r.id}|${o.ruleDate}`) ?? null;
      if (row?.moved_to) continue;
      if (o.date < opts.today && o.date < born) continue;
      out.push(make(r, o.date, o.ruleDate, row, false));
    }
    for (const row of rows) if (row.routine_id === r.id && row.moved_to && row.moved_to >= from && row.moved_to <= to) out.push(make(r, row.moved_to, row.occurrence_date, row, true));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99") || a.routine.title.localeCompare(b.routine.title));
}

/**
 * Ocorrências das rotinas num intervalo, com feriados/folgas e o que já foi registrado.
 * Hoje, Agenda e Rotinas usam as mesmas chaves de cache: concluir em um lugar atualiza os outros.
 */
export function useRoutineOccurrences(from: string, to: string, userId?: string | null, enabled = true) {
  const routines = useQuery({ queryKey: ["team-routines"], queryFn: listRoutines, staleTime: 60_000, enabled });
  const rows = useQuery({ queryKey: ["routine-occ", from, to], queryFn: () => listOccurrenceRows(from, to), staleTime: 30_000, retry: 0, enabled });
  const off = useQuery({ queryKey: ["off-days", "range", from, to], queryFn: async () => { const { listOffDays } = await import("./leadership-data"); return listOffDays(from, to); }, staleTime: 5 * 60_000, retry: 0, enabled });
  const offSet = off.data ? new Set(off.data.days.keys()) : null;
  const list = routines.data ? buildOccurrences(routines.data, rows.data?.rows ?? [], from, to, { offDays: offSet, userId, today: toISO(today()) }) : [];
  return { list, routines, rows, offDays: off.data?.days ?? null, missing: !!rows.data?.missing, loading: routines.isLoading || rows.isLoading, error: routines.error ?? rows.error ?? null };
}

// ----- Agenda combinada --------------------------------------------------------------------

export type ExtraEvent = { id: string; kind: "google" | "rotina" | "avaliacao" | "entrega"; title: string; date: string; time: string | null; endTime: string | null; detail: string | null; state?: "late" | "done" | null };

/** Compromissos do Google e rotinas da equipe que valem para a pessoa, num intervalo. */
export function useAgendaExtras(from: string, to: string, userId?: string | null) {
  const google = useQuery({ queryKey: ["google-events", from, to], queryFn: () => googleEvents(from, to), staleTime: 5 * 60_000, retry: 0 });
  const occ = useRoutineOccurrences(from, to, userId);
  // Avaliações internas agendadas para mim: entram na agenda no horário exato.
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: !!userId });
  const local = (iso: string) => { const d = new Date(iso); return { date: toISO(d), time: d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) }; };
  const reviews: ExtraEvent[] = (tasks.data ?? []).filter((t) => t.status === "Avaliação interna" && t.reviewOwnerId === userId && t.reviewAt)
    .map((t) => ({ id: `a:${t.id}`, kind: "avaliacao" as const, title: `Avaliar: ${t.title}`, ...local(t.reviewAt!), endTime: null, detail: t.brand.name }))
    .filter((e) => e.date >= from && e.date <= to);
  // Entregas aos clientes com dia combinado pela liderança: todas na agenda da equipe; na pessoal, as que a pessoa responde.
  const deliveries = useQuery({ queryKey: ["deliverables-range", from, to], queryFn: async () => { const { listDeliverablesForRange } = await import("./leadership-data"); return listDeliverablesForRange(from, to); }, retry: 0, staleTime: 60_000 });
  const clients = useQuery({ queryKey: ["client-identities"], queryFn: async () => { const { listClientIdentities } = await import("./client-identity"); return listClientIdentities(); }, staleTime: 120_000 });
  const dayOf = (d: { due: string | null; cardDue?: string | null }) => d.due ?? d.cardDue ?? null;
  const entregas: ExtraEvent[] = (deliveries.data ?? []).filter((d) => { const day = dayOf(d); return !!day && day >= from && day <= to && (!userId || d.ownerId === userId); })
    .map((d) => ({ id: `e:${d.id}`, kind: "entrega" as const, title: `Entrega: ${clients.data?.find((c) => c.id === d.brandId)?.name ?? "Cliente"} · ${d.title}`, date: dayOf(d)!, time: null, endTime: null, detail: d.doneAt ? "entregue" : d.agreedAt ? "acordada com a liderança" : d.due ? "a acordar" : "prazo do card, a confirmar" }));
  const events: ExtraEvent[] = [
    ...entregas,
    ...reviews,
    ...(google.data?.events ?? []).map((e) => ({ id: `g:${e.id}`, kind: "google" as const, title: e.title, date: e.date, time: e.time, endTime: e.endTime, detail: e.location })),
    ...occ.list.filter((o) => o.status !== "cancelada" && (!userId || routineFor(o.routine, userId))).map((o) => ({
      id: `r:${o.key}`, kind: "rotina" as const, state: o.late ? "late" as const : o.status === "concluida" ? "done" as const : null, title: o.routine.title, date: o.date, time: o.time, endTime: o.endTime,
      detail: [o.routine.kind === "tarefa" ? (o.late ? "tarefa recorrente · atrasada" : `tarefa recorrente · ${OCC_LABEL[o.status].toLowerCase()}`) : "compromisso recorrente", o.moved ? `adiada de ${o.ruleDate.slice(8, 10)}/${o.ruleDate.slice(5, 7)}` : "", o.row?.note ?? "", o.routine.description ?? ""].filter(Boolean).join(" · ") || null,
    })),
  ];
  return { events, google: google.data, googleError: google.data?.error ?? null, loading: google.isLoading || occ.loading };
}

// ----- Ocorrências sem a tabela nova: guardadas em agency_events (category "rotina.ocorrencia") ------
async function compatOccRows(from: string, to: string): Promise<OccRow[]> {
  // Adiadas podem vir de dias anteriores: busca uma margem e filtra pelo dia previsto ou pelo novo dia.
  const back = toISO(addDays(new Date(`${from}T12:00:00`), -60));
  const { data, error } = await db.from("agency_events").select("title, event_date, status, description, updated_at").eq("category", ROUTINE_OCC_CATEGORY).gte("event_date", back).lte("event_date", to);
  if (error) throw error;
  return (data ?? []).map((e: any) => occFromEvent(e) as OccRow)
    .filter((o: OccRow) => (o.occurrence_date >= from && o.occurrence_date <= to) || (!!o.moved_to && o.moved_to >= from && o.moved_to <= to));
}
async function compatSaveOcc(organizationId: string | null, routineId: string, ruleDate: string, patch: OccPatch) {
  const found = await db.from("agency_events").select("id, title, event_date, status, description, updated_at").eq("category", ROUTINE_OCC_CATEGORY).eq("title", routineId).eq("event_date", ruleDate).order("created_at").limit(1);
  if (found.error) throw found.error;
  const cur = found.data?.[0] ? (occFromEvent(found.data[0]) as OccRow) : null;
  const next = { ...(cur ?? { status: "pendente", moved_to: null, moved_time: null, note: null, reason: null, done_by: [], done_at: null, started_at: null }), ...patch };
  const { status, ...rest } = next as OccRow;
  const description = JSON.stringify({ moved_to: rest.moved_to, moved_time: rest.moved_time, note: rest.note, reason: rest.reason, done_by: rest.done_by ?? [], done_at: rest.done_at, started_at: rest.started_at });
  const res = found.data?.[0]
    ? await db.from("agency_events").update({ status, description }).eq("id", found.data[0].id)
    : await db.from("agency_events").insert({ category: ROUTINE_OCC_CATEGORY, title: routineId, event_date: ruleDate, status, description, organization_id: organizationId });
  if (res.error) throw new Error(res.error.message);
}
