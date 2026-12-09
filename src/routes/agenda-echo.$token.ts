import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { buildICS, expandRoutineRow, occFromEvent, ROUTINE_OCC_CATEGORY, routineOccurrences, type FeedItem } from "@/lib/ical";
import { datesBetween, DEFAULT_SETTINGS } from "@/lib/commercial-dates";

/**
 * Agenda do Echo para assinar no Google Agenda ("Adicionar agenda → De URL").
 * A chave do link é pessoal e pode ser trocada a qualquer momento na agenda do Echo.
 * Conteúdo: tarefas abertas com prazo, avaliações internas agendadas, entregas aos clientes de que a pessoa é responsável
 * e as rotinas fixas da equipe que valem para ela.
 */
export const Route = createFileRoute("/agenda-echo/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const token = String(params.token ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response("Link inválido.", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const admin = supabaseAdmin as any;
        const { data: link } = await admin.from("user_calendar_links").select("user_id").eq("export_token", token).maybeSingle();
        if (!link) return new Response("Link inválido ou trocado.", { status: 404 });
        const uid = link.user_id as string;
        const { data: profile } = await admin.from("profiles").select("display_name, email, organization_id").eq("id", uid).maybeSingle();
        const now = new Date();
        const from = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
        const to = new Date(now.getTime() + 120 * 86400000).toISOString().slice(0, 10);
        const org = profile?.organization_id as string | undefined;
        const [tasks, routines, reviews, slots, deliveries, occRows, daysOff] = await Promise.all([
          admin.from("workspace_tasks").select("id, title, due_date, event_time, status, brands(name, slug)").or(`owner_id.eq.${uid},co_owner_ids.cs.{${uid}}`).neq("status", "Concluído").not("due_date", "is", null).gte("due_date", from).lte("due_date", to).eq("archived_internal_step", false),
          profile?.organization_id ? admin.from("team_routines").select("*").eq("organization_id", profile.organization_id).eq("active", true) : Promise.resolve({ data: [] }),
          admin.from("workspace_tasks").select("id, title, review_at, brands(name)").eq("review_owner_id", uid).eq("status", "Avaliação interna").not("review_at", "is", null),
          admin.from("workspace_review_availability").select("starts_at, ends_at, minutes_per_review").eq("user_id", uid),
          admin.from("monthly_deliverables").select("id, title, due_date, brands(name)").eq("owner_id", uid).is("done_at", null).not("due_date", "is", null).gte("due_date", from).lte("due_date", to),
          // Ocorrências registradas (adiadas/canceladas). Sem a atualização do banco, vem erro e segue sem elas.
          org ? admin.from("team_routine_occurrences").select("routine_id, occurrence_date, status, moved_to, moved_time").eq("organization_id", org).or(`and(occurrence_date.gte.${from},occurrence_date.lte.${to}),and(moved_to.gte.${from},moved_to.lte.${to})`) : Promise.resolve({ data: [] }),
          org ? admin.from("team_days_off").select("day").eq("organization_id", org).gte("day", from).lte("day", to) : Promise.resolve({ data: [] }),
        ]);
        // Mesmas regras de Hoje e da Agenda: feriados nacionais + folgas da equipe; canceladas saem; adiadas vão para o novo dia.
        const off = new Set<string>([...datesBetween(from, to, { agency: DEFAULT_SETTINGS }).filter((h) => h.kind === "feriado").map((h) => h.start), ...((daysOff.data ?? []) as any[]).map((d) => d.day)]);
        // Sem a tabela de ocorrências, elas ficam em agency_events (mesmo formato depois de convertidas).
        let occList: any[] = occRows.error ? [] : (occRows.data ?? []);
        if (occRows.error && org) {
          const ev = await admin.from("agency_events").select("title, event_date, status, description, updated_at").eq("organization_id", org).eq("category", ROUTINE_OCC_CATEGORY).gte("event_date", new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10)).lte("event_date", to);
          occList = (ev.data ?? []).map(occFromEvent);
        }
        const occ = new Map<string, any>(occList.map((o: any) => [`${o.routine_id}|${o.occurrence_date}`, o]));
        const routineItems = ((routines.data ?? []) as any[]).map(expandRoutineRow).filter((r) => !r.people?.length || r.people.includes(uid) || r.owner_id === uid).flatMap((r) => {
          const time = r.start_time ? String(r.start_time).slice(0, 5) : null;
          const desc = `${r.kind === "tarefa" ? "Tarefa recorrente" : "Rotina da equipe"} · Echo${r.description ? `\n${r.description}` : ""}`;
          const normal = routineOccurrences(r, from, to, off).filter((o) => { const row = occ.get(`${r.id}|${o.ruleDate}`); return !row?.moved_to && row?.status !== "cancelada"; })
            .map((o) => ({ uid: `rotina-${r.id}-${o.ruleDate}`, title: r.title, date: o.date, time, durationMin: r.duration_min, description: desc }));
          const moved = [...occ.values()].filter((o) => o.routine_id === r.id && o.moved_to && o.status !== "cancelada" && o.moved_to >= from && o.moved_to <= to)
            .map((o) => ({ uid: `rotina-${r.id}-${o.occurrence_date}`, title: r.title, date: o.moved_to, time: o.moved_time ? String(o.moved_time).slice(0, 5) : time, durationMin: r.duration_min, description: `${desc}\nAdiada de ${String(o.occurrence_date).split("-").reverse().join("/")}` }));
          return [...normal, ...moved];
        });
        // Hora de parede em Brasília para cada avaliação agendada; a duração vem do período em que ela cai.
        const wall = (iso: string) => {
          const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
          const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
          return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
        };
        const minutesFor = (iso: string) => {
          const t = new Date(iso).getTime();
          const s = ((slots.data ?? []) as any[]).find((x) => new Date(x.starts_at).getTime() <= t && new Date(x.ends_at).getTime() > t);
          return s?.minutes_per_review ?? 30;
        };
        const items: FeedItem[] = [
          ...((tasks.data ?? []) as any[]).map((t) => ({
            uid: `tarefa-${t.id}`, title: `${t.title}${t.brands?.name ? ` · ${t.brands.name}` : ""}`, date: t.due_date, time: t.event_time ? String(t.event_time).slice(0, 5) : null,
            description: `Etapa: ${t.status}\nEcho · Workspace`,
          })),
          ...routineItems,
          ...((reviews.data ?? []) as any[]).map((r) => ({
            uid: `avaliacao-${r.id}-${new Date(r.review_at).getTime()}`, title: `Avaliar: ${r.title}${r.brands?.name ? ` · ${r.brands.name}` : ""}`, ...wall(r.review_at), durationMin: minutesFor(r.review_at),
            description: "Avaliação interna · Echo Workspace → Avaliações",
          })),
          ...((deliveries.data ?? []) as any[]).map((d) => ({
            uid: `entrega-${d.id}`, title: `Entrega: ${d.brands?.name ? `${d.brands.name} · ` : ""}${d.title}`, date: d.due_date,
            description: "Entrega ao cliente acordada com a liderança · Echo Workspace → Liderança",
          })),
        ];
        const body = buildICS(`Echo · ${profile?.display_name || profile?.email || "minha agenda"}`, items);
        return new Response(body, { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=900" } });
      },
    },
  },
});
