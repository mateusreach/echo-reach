// ---------------------------------------------------------------------------
// Echo · Disponibilidade para avaliar
// O avaliador marca dias da semana + período (e por quantas semanas); a liderança
// vê a disponibilidade de todos e agenda a fila nesses horários.
// ---------------------------------------------------------------------------
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
import { listPickable } from "@/lib/team-data";
import { buildSlots, DEFAULT_MINUTES, DURATIONS, PERIODS, slotCapacity, slotTimes, WEEKDAY_SHORT, type Slot } from "@/lib/review-queue";
import { useAccess } from "./session";
import { Avatar, Button } from "./primitives";
import { Chip, Field } from "./controls";
import { Icon } from "./icon";

export type ReviewSlot = Slot;
let demoSlots: Slot[] = [];

/** Horários futuros que os avaliadores deixaram livres para avaliar. */
export function useReviewSlots() {
  return useQuery({ queryKey: ["review-availability"], queryFn: async (): Promise<Slot[]> => {
    if (isDemoMode()) return demoSlots.filter((s) => new Date(s.ends_at) > new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const { data, error } = await (supabase as any).from("workspace_review_availability").select("*").gte("ends_at", new Date().toISOString()).order("starts_at");
    if (error) throw error;
    return data ?? [];
  } });
}

const hm = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
/** "qua, 21 out · manhã" ou "qua, 21 out · 10:00–11:30" */
export function slotLabel(s: { starts_at: string; ends_at: string }) {
  const a = new Date(s.starts_at), b = new Date(s.ends_at);
  const day = a.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  if (a.getTime() === b.getTime()) return `${day} · ${hm(a)}`;
  const p = PERIODS.find((x) => x.from === hm(a) && x.to === hm(b));
  return `${day} · ${p ? p.label.toLowerCase() : `${hm(a)}–${hm(b)}`}`;
}

async function insertSlots(rows: { user_id: string; starts_at: string; ends_at: string; minutes_per_review: number }[]) {
  if (isDemoMode()) { demoSlots.push(...rows.map((r) => ({ ...r, id: crypto.randomUUID() }))); return; }
  const { error } = await (supabase as any).from("workspace_review_availability").insert(rows);
  if (error) throw error;
}
async function removeSlots(ids: string[]) {
  if (isDemoMode()) { demoSlots = demoSlots.filter((s) => !ids.includes(s.id)); return; }
  const { error } = await (supabase as any).from("workspace_review_availability").delete().in("id", ids);
  if (error) throw error;
}

/** Avaliador: quando posso avaliar. Dias + período + repetição, sem digitar data e hora. */
export function MyAvailability() {
  const { session } = useAccess();
  const qc = useQueryClient();
  const q = useReviewSlots();
  const me = session?.userId ?? null;
  const [days, setDays] = useState<number[]>([]);
  const [period, setPeriod] = useState("manha");
  const [custom, setCustom] = useState({ from: "10:00", to: "12:00" });
  const [weeks, setWeeks] = useState(1);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [busy, setBusy] = useState(false);
  const mine = (q.data ?? []).filter((s) => s.user_id === me);
  const range = period === "outro" ? custom : PERIODS.find((p) => p.key === period)!;
  const preview = useMemo(() => buildSlots({ weekdays: days, from: range.from, to: range.to, weeks, existing: mine }), [days, range.from, range.to, weeks, mine]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["review-availability"] });
  // Quantas avaliações cabem por dia e em quais horários (ex.: 09:00 · 09:45 · 10:30 · 11:15).
  const sample = range.to > range.from ? slotTimes({ starts_at: `2026-01-05T${range.from}:00`, ends_at: `2026-01-05T${range.to}:00`, minutes_per_review: minutes }).map((t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })) : [];

  const add = async () => {
    if (!me || !preview.length) return;
    setBusy(true);
    try { await insertSlots(preview.map((s) => ({ user_id: me, starts_at: s.starts_at, ends_at: s.ends_at, minutes_per_review: minutes }))); toast.success(`${preview.length} ${preview.length === 1 ? "horário adicionado" : "horários adicionados"}`); setDays([]); await refresh(); }
    catch { toast.error("Não foi possível salvar os horários."); } finally { setBusy(false); }
  };
  const remove = async (ids: string[]) => { try { await removeSlots(ids); await refresh(); } catch { toast.error("Não foi possível remover."); } };

  return (
    <section className="avail e-glass" aria-labelledby="avail-title">
      <h3 id="avail-title" className="e-h4" style={{ margin: 0 }}><Icon name="calendar" size="sm" /> Quando posso avaliar</h3>
      <div className="avail-step">
        <span className="e-field-label">Dias</span>
        <div className="avail-chips" role="group" aria-label="Dias da semana">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => <Chip key={d} pressed={days.includes(d)} onClick={() => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}>{WEEKDAY_SHORT[d]}</Chip>)}
        </div>
      </div>
      <div className="avail-step">
        <span className="e-field-label">Período</span>
        <div className="avail-chips" role="group" aria-label="Período">
          {PERIODS.map((p) => <Chip key={p.key} pressed={period === p.key} onClick={() => setPeriod(p.key)}>{p.label}</Chip>)}
          <Chip pressed={period === "outro"} onClick={() => setPeriod("outro")}>Outro horário</Chip>
        </div>
        {period === "outro" && <div className="avail-times">
          <Field label="Das" type="time" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <Field label="Até" type="time" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>}
        {period !== "outro" && <span className="e-caption">{range.from}–{range.to}</span>}
      </div>
      <div className="avail-step">
        <span className="e-field-label">Tempo por avaliação</span>
        <div className="avail-chips" role="group" aria-label="Tempo por avaliação">
          {DURATIONS.map((m) => <Chip key={m} pressed={minutes === m} onClick={() => setMinutes(m)}>{m} min</Chip>)}
        </div>
        <span className="e-caption">{sample.length ? `Cabem ${sample.length} por dia: ${sample.slice(0, 6).join(" · ")}${sample.length > 6 ? " …" : ""}` : "Período curto demais para uma avaliação."}</span>
      </div>
      <div className="avail-step">
        <span className="e-field-label">Repetir</span>
        <div className="avail-chips" role="group" aria-label="Repetir">
          {[1, 2, 4].map((w) => <Chip key={w} pressed={weeks === w} onClick={() => setWeeks(w)}>{w === 1 ? "Só esta semana" : `${w} semanas`}</Chip>)}
        </div>
      </div>
      <Button icon="plus" loading={busy} disabled={!me || !preview.length || !sample.length} onClick={add}>
        {!days.length ? "Escolha os dias" : range.to <= range.from ? "Horário inválido" : preview.length ? `Adicionar ${preview.length} ${preview.length === 1 ? "horário" : "horários"}` : "Já cadastrado ou passou"}
      </Button>

      <div className="avail-list">
        <span className="e-field-label">Meus próximos horários {mine.length > 0 && <button type="button" className="e-link" onClick={() => remove(mine.map((s) => s.id))}>Limpar</button>}</span>
        {q.isError ? <span role="alert" className="e-caption">Não foi possível carregar os horários.</span> : mine.length === 0 ? <span className="e-caption">Nenhum horário ainda. A liderança agenda as avaliações nos horários que você marcar.</span> : mine.slice(0, 12).map((s) => (
          <div key={s.id} className="avail-item"><span className="e-grow">{slotLabel(s)}</span><span className="e-caption tnum" title="Avaliações que cabem neste período">{slotCapacity(s)} × {s.minutes_per_review ?? DEFAULT_MINUTES} min</span><button type="button" className="avail-x" aria-label={`Remover ${slotLabel(s)}`} onClick={() => remove([s.id])}><Icon name="x" size="sm" /></button></div>
        ))}
      </div>
    </section>
  );
}

/** Liderança: disponibilidade de todos, só leitura. */
export function TeamAvailability() {
  const q = useReviewSlots();
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const by = new Map<string, Slot[]>();
  for (const s of q.data ?? []) by.set(s.user_id, [...(by.get(s.user_id) ?? []), s]);
  return (
    <section className="avail e-glass" aria-labelledby="team-avail">
      <h3 id="team-avail" className="e-h4" style={{ margin: 0 }}><Icon name="calendar" size="sm" /> Disponibilidade da equipe</h3>
      {by.size === 0 ? <span className="e-caption">Nenhum avaliador marcou horários. Cada um marca em “Minhas avaliações → Quando posso avaliar”.</span> : [...by.entries()].map(([uid, list]) => (
        <div key={uid} className="avail-person">
          <span className="e-row" style={{ gap: 8 }}><Avatar name={people.data?.find((p) => p.id === uid)?.name ?? "Avaliador"} size="xs" /><b>{people.data?.find((p) => p.id === uid)?.name ?? "Avaliador"}</b></span>
          <span className="e-caption">{list.slice(0, 4).map(slotLabel).join(" · ")}{list.length > 4 ? ` · +${list.length - 4}` : ""}</span>
        </div>
      ))}
    </section>
  );
}
