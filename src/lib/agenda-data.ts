// ---------------------------------------------------------------------------
// Echo · Agenda pessoal: Google Agenda e rotinas fixas da equipe
// ---------------------------------------------------------------------------
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { myOrganizationId } from "./agency-data";
import { routineDates, type AgendaEvent } from "./ical";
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

export type Frequency = "semanal" | "quinzenal" | "mensal";
export type Routine = {
  id: string; title: string; description: string | null; frequency: Frequency;
  weekday: number | null; month_day: number | null; start_date: string;
  start_time: string | null; duration_min: number | null; people: string[]; active: boolean;
};
export type RoutineInput = Omit<Routine, "id">;
export const FREQUENCIES: { value: Frequency; label: string }[] = [{ value: "semanal", label: "Toda semana" }, { value: "quinzenal", label: "A cada 15 dias" }, { value: "mensal", label: "Todo mês" }];
export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

let demoRoutines: Routine[] | null = null;
const demoR = () => (demoRoutines ??= [
  { id: "r1", title: "Reunião de pauta", description: "Prioridades da semana e distribuição das demandas.", frequency: "semanal", weekday: 1, month_day: null, start_date: "2026-01-05", start_time: "09:00", duration_min: 45, people: [], active: true },
  { id: "r2", title: "Fechamento de métricas", description: null, frequency: "quinzenal", weekday: 5, month_day: null, start_date: "2026-10-02", start_time: "16:00", duration_min: 60, people: ["u-rafael", "u-helena"], active: true },
  { id: "r3", title: "Relatório mensal dos clientes", description: "Enviar até o fim do dia.", frequency: "mensal", weekday: null, month_day: 5, start_date: "2026-01-01", start_time: null, duration_min: null, people: [], active: true },
]);

const rowOf = (r: any): Routine => ({ id: r.id, title: r.title, description: r.description, frequency: r.frequency, weekday: r.weekday, month_day: r.month_day, start_date: r.start_date, start_time: r.start_time ? String(r.start_time).slice(0, 5) : null, duration_min: r.duration_min, people: r.people ?? [], active: r.active });

export async function listRoutines(): Promise<Routine[]> {
  if (isDemoMode()) return structuredClone(demoR());
  const { data, error } = await db.from("team_routines").select("*").order("title");
  if (error) throw error;
  return (data ?? []).map(rowOf);
}

export async function saveRoutine(id: string | null, input: RoutineInput) {
  const row = { ...input, title: input.title.trim(), description: input.description?.trim() || null, weekday: input.frequency === "mensal" ? null : input.weekday ?? 1, month_day: input.frequency === "mensal" ? input.month_day ?? 1 : null, start_time: input.start_time || null };
  if (!row.title) throw new Error("Dê um nome à rotina.");
  if (isDemoMode()) {
    const list = demoR();
    if (id) demoRoutines = list.map((r) => (r.id === id ? { ...r, ...row } : r)); else list.push({ id: crypto.randomUUID(), ...row });
    return;
  }
  if (id) { const { error } = await db.from("team_routines").update(row).eq("id", id); if (error) throw error; return; }
  const organization_id = await myOrganizationId();
  if (!organization_id) throw new Error("Sua conta não está ligada a uma agência.");
  const { error } = await db.from("team_routines").insert({ ...row, organization_id });
  if (error) throw error;
}

export async function deleteRoutine(id: string) {
  if (isDemoMode()) { demoRoutines = demoR().filter((r) => r.id !== id); return; }
  const { error } = await db.from("team_routines").delete().eq("id", id);
  if (error) throw error;
}

export function describeRoutine(r: Pick<Routine, "frequency" | "weekday" | "month_day" | "start_time">) {
  const when = r.frequency === "mensal" ? `todo dia ${r.month_day}` : `${r.frequency === "quinzenal" ? "a cada 15 dias, " : "toda "}${WEEKDAYS[r.weekday ?? 1].toLowerCase()}${r.frequency === "quinzenal" ? "" : ""}`;
  return `${when.charAt(0).toUpperCase()}${when.slice(1)}${r.start_time ? ` às ${r.start_time}` : ""}`;
}

// ----- Agenda combinada --------------------------------------------------------------------

export type ExtraEvent = { id: string; kind: "google" | "rotina" | "avaliacao" | "entrega"; title: string; date: string; time: string | null; endTime: string | null; detail: string | null };

/** Compromissos do Google e rotinas da equipe que valem para a pessoa, num intervalo. */
export function useAgendaExtras(from: string, to: string, userId?: string | null) {
  const google = useQuery({ queryKey: ["google-events", from, to], queryFn: () => googleEvents(from, to), staleTime: 5 * 60_000, retry: 0 });
  const routines = useQuery({ queryKey: ["team-routines"], queryFn: listRoutines, staleTime: 60_000 });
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
    ...(routines.data ?? []).filter((r) => r.active && (!r.people.length || !userId || r.people.includes(userId))).flatMap((r) => routineDates(r, from, to).map((date) => {
      const end = r.start_time && r.duration_min ? (() => { const [h, m] = r.start_time!.split(":").map(Number); const t = h * 60 + m + r.duration_min!; return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; })() : null;
      return { id: `r:${r.id}:${date}`, kind: "rotina" as const, title: r.title, date, time: r.start_time, endTime: end, detail: r.description };
    })),
  ];
  return { events, google: google.data, googleError: google.data?.error ?? null, loading: google.isLoading || routines.isLoading };
}
