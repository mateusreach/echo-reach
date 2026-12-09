// ---------------------------------------------------------------------------
// Echo · Direção estratégica — pedidos de conversa com a direção.
// Só a solicitação: assunto, contexto, cliente (opcional) e urgência. A direção
// combina o momento e responde por aqui. Não há agenda nem horário a escolher.
// Guardado em agency_events (tabela da agência, RLS: equipe da agência) com
// category "direcao.<urgência>", sem precisar de mudança no banco.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { myOrganizationId } from "./agency-data";

const db = supabase as any;
export const DIRECTION_PREFIX = "direcao.";
export const URGENCIES = [
  { value: "pode_esperar", label: "Pode esperar", tone: "glass" },
  { value: "semana", label: "Nesta semana", tone: "review" },
  { value: "urgente", label: "Urgente", tone: "late" },
] as const;
export type Urgency = (typeof URGENCIES)[number]["value"];
export type DirectionStatus = "solicitada" | "combinada" | "resolvida" | "cancelada";
export const STATUS_LABEL: Record<DirectionStatus, string> = { solicitada: "Aguardando a direção", combinada: "Combinado", resolvida: "Resolvido", cancelada: "Cancelado" };
export type DirectionRequest = {
  id: string; title: string; description: string | null; brandId: string | null; urgency: Urgency; status: DirectionStatus;
  requester: string | null; requesterId: string | null; reply: string | null; createdAt: string; updatedAt: string;
};

const rowOf = (r: any): DirectionRequest => ({
  id: r.id, title: r.title, description: r.description, brandId: r.brand_id,
  urgency: (String(r.category).slice(DIRECTION_PREFIX.length) || "semana") as Urgency,
  status: (["solicitada", "combinada", "resolvida", "cancelada"].includes(r.status) ? r.status : "solicitada") as DirectionStatus,
  requester: r.responsible, requesterId: r.created_by, reply: r.notes, createdAt: r.created_at, updatedAt: r.updated_at ?? r.created_at,
});

let demo: DirectionRequest[] | null = null;
const demoList = () => (demo ??= [{
  id: "d-1", title: "Linha criativa da campanha de verão", description: "Preciso alinhar o conceito antes de começar as artes do Feed.", brandId: null, urgency: "semana", status: "solicitada",
  requester: "Camila Rocha", requesterId: "u-camila", reply: null, createdAt: new Date(Date.now() - 864e5).toISOString(), updatedAt: new Date(Date.now() - 864e5).toISOString(),
}]);

export async function listDirectionRequests(): Promise<DirectionRequest[]> {
  if (isDemoMode()) return structuredClone(demoList()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { data, error } = await db.from("agency_events").select("*").like("category", `${DIRECTION_PREFIX}%`).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(rowOf);
}

export async function requestDirection(input: { title: string; description: string; brandId: string | null; urgency: Urgency; requester: string | null }) {
  const title = input.title.trim();
  if (title.length < 3) throw new Error("Escreva o assunto da conversa.");
  if (isDemoMode()) {
    const now = new Date().toISOString();
    demoList().push({ id: crypto.randomUUID(), title, description: input.description.trim() || null, brandId: input.brandId, urgency: input.urgency, status: "solicitada", requester: input.requester ?? "Helena Duarte", requesterId: "u-helena", reply: null, createdAt: now, updatedAt: now });
    return;
  }
  const { data: s } = await supabase.auth.getSession();
  const { error } = await db.from("agency_events").insert({
    title, description: input.description.trim() || null, brand_id: input.brandId || null, category: `${DIRECTION_PREFIX}${input.urgency}`, status: "solicitada",
    event_date: new Date().toISOString().slice(0, 10), responsible: input.requester, created_by: s.session?.user.id ?? null, organization_id: await myOrganizationId(),
  });
  if (error) throw new Error(error.message);
}

export async function updateDirectionRequest(id: string, patch: { status?: DirectionStatus; reply?: string | null }) {
  if (isDemoMode()) { const r = demoList().find((x) => x.id === id); if (r) { if (patch.status) r.status = patch.status; if (patch.reply !== undefined) r.reply = patch.reply?.trim() || null; r.updatedAt = new Date().toISOString(); } return; }
  const row: Record<string, unknown> = {};
  if (patch.status) row.status = patch.status;
  if (patch.reply !== undefined) row.notes = patch.reply?.trim() || null;
  const { error } = await db.from("agency_events").update(row).eq("id", id).like("category", `${DIRECTION_PREFIX}%`);
  if (error) throw new Error(error.message);
}
