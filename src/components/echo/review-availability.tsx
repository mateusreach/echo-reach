import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
import { listPickable } from "@/lib/team-data";
import { useAccess } from "./session";
import { Button } from "./primitives";
import { Field } from "./controls";
import { Icon } from "./icon";
export type ReviewSlot = { id: string; user_id: string; starts_at: string; ends_at: string };
type Slot = ReviewSlot;
let demoSlots: Slot[] = [];

/** Horários futuros que os avaliadores deixaram livres para avaliar. */
export function useReviewSlots() {
  return useQuery({ queryKey: ["review-availability"], queryFn: async (): Promise<Slot[]> => {
    if (isDemoMode()) return [...demoSlots];
    const { data, error } = await (supabase as any).from("workspace_review_availability").select("*").gte("ends_at", new Date().toISOString()).order("starts_at");
    if (error) throw error;
    return data ?? [];
  } });
}

/** "qua, 14 out · 09:00–12:00" */
export function slotLabel(s: { starts_at: string; ends_at: string }) {
  const a = new Date(s.starts_at), b = new Date(s.ends_at);
  const day = a.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  const hm = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${hm(a)}–${hm(b)}`;
}

export function ReviewAvailability() {
  const { session } = useAccess();
  const qc = useQueryClient();
  const userId = session?.userId ?? (isDemoMode() ? "u-helena" : null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable });
  const q = useReviewSlots();
  return <details className="settings-section e-glass review-availability"><summary><Icon name="calendar" size="sm" /> Disponibilidade dos avaliadores{(q.data?.length ?? 0) > 0 ? ` · ${q.data!.length} horários` : ""}</summary>
    <p className="e-caption">Cada avaliador registra seus horários. A liderança usa esses intervalos para organizar a fila.</p>
    {q.isError ? <p role="alert">Não foi possível carregar os horários.</p> : <div className="stack">{(q.data ?? []).map((s) => <div key={s.id} className="e-row between"><span><b>{people.data?.find((p) => p.id === s.user_id)?.name ?? "Avaliador"}</b> · {slotLabel(s)}</span>{s.user_id === userId && <Button size="sm" variant="ghost" disabled={busy} onClick={async () => { setBusy(true); try { if (isDemoMode()) demoSlots = demoSlots.filter((x) => x.id !== s.id); else { const { error } = await (supabase as any).from("workspace_review_availability").delete().eq("id", s.id); if (error) throw error; } await qc.invalidateQueries({ queryKey: ["review-availability"] }); } catch { toast.error("Não foi possível remover horário"); } finally { setBusy(false); } }}>Remover</Button>}</div>)}</div>}
    <div className="grid-2"><Field label="Disponível a partir de" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /><Field label="Até" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
    <Button disabled={busy || !start || !end || end <= start || !userId} loading={busy} onClick={async () => { if (!userId) return; setBusy(true); try {
      const row = { user_id: userId, starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() };
      if (isDemoMode()) demoSlots.push({ ...row, id: crypto.randomUUID() });
      else { const { error } = await (supabase as any).from("workspace_review_availability").insert(row); if (error) throw error; }
      setStart(""); setEnd(""); await qc.invalidateQueries({ queryKey: ["review-availability"] }); toast.success("Disponibilidade registrada");
    } catch { toast.error("Não foi possível registrar o horário"); } finally { setBusy(false); } }}>Adicionar meu horário</Button>
  </details>;
}
