// ---------------------------------------------------------------------------
// Echo · Responsáveis fixos
// Padrão da agência por tipo de etapa (ex.: Artes → Guilherme) e exceções por
// cliente (ex.: Vídeos da Gabi → João). A exceção do cliente sempre vence.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";

const db = supabase as any;

export type OwnerDefault = { task_title: string; owner_id: string | null; owner_name: string | null; days_before: number | null };
export type EffectiveOwner = { task_title: string; owner_id: string | null; owner_name: string | null; days_before: number | null; source: "cliente" | "agencia" };
export type ClientException = { brand_id: string; brand_name: string; brand_slug: string; task_title: string; owner_id: string | null; owner_name: string | null; days_before: number | null };

const key = (title: string) => title.trim().toLowerCase();

let demoDefaults: OwnerDefault[] | null = null;
const demo = () => (demoDefaults ??= [
  { task_title: "Artes", owner_id: "u-bruno", owner_name: "Bruno Tavares", days_before: 2 },
  { task_title: "Legendas", owner_id: "u-camila", owner_name: "Camila Rocha", days_before: 1 },
]);

export async function listOwnerDefaults(): Promise<OwnerDefault[]> {
  if (isDemoMode()) return structuredClone(demo());
  const { data, error } = await db.from("workspace_task_owner_defaults").select("task_title, owner_id, owner_name, days_before").order("task_title");
  if (error) throw error;
  return data ?? [];
}

async function myOrganization(): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("profiles").select("organization_id").eq("id", auth.user?.id ?? "").maybeSingle();
  if (error) throw error;
  if (!data?.organization_id) throw new Error("Sua conta não está ligada a uma agência.");
  return data.organization_id;
}

/** Grava (ou limpa, com ownerId nulo e sem dias) o padrão da agência para um tipo de etapa. */
export async function saveOwnerDefault(title: string, owner: { id: string | null; name: string | null }, daysBefore: number | null) {
  const task_title = title.trim();
  if (!task_title) throw new Error("Informe a etapa.");
  if (isDemoMode()) {
    const list = demo().filter((d) => key(d.task_title) !== key(task_title));
    if (owner.id || owner.name || daysBefore !== null) list.push({ task_title, owner_id: owner.id, owner_name: owner.name, days_before: daysBefore });
    demoDefaults = list.sort((a, b) => a.task_title.localeCompare(b.task_title));
    return;
  }
  const organization_id = await myOrganization();
  if (!owner.id && daysBefore === null) {
    const { error } = await db.from("workspace_task_owner_defaults").delete().eq("organization_id", organization_id).eq("task_key", key(task_title));
    if (error) throw error;
    return;
  }
  const { error } = await db.from("workspace_task_owner_defaults").upsert(
    { organization_id, task_title, owner_id: owner.id, owner_name: owner.name, days_before: daysBefore },
    { onConflict: "organization_id,task_key" },
  );
  if (error) throw error;
}

const demoExceptions: ClientException[] = [{ brand_id: "b-gaby-mota-cachos", brand_name: "Gaby Mota Cachos", brand_slug: "gaby-mota-cachos", task_title: "Vídeos", owner_id: "u-theo", owner_name: "Theo Almeida", days_before: 2 }];
export function addDemoException(row: ClientException) {
  const i = demoExceptions.findIndex((r) => r.brand_id === row.brand_id && key(r.task_title) === key(row.task_title));
  if (i >= 0) demoExceptions[i] = row; else demoExceptions.push(row);
}

/** Exceções gravadas nos clientes (só as que de fato definem alguém ou um prazo). */
export async function listClientExceptions(): Promise<ClientException[]> {
  if (isDemoMode()) return structuredClone(demoExceptions);
  const { data, error } = await db.from("workspace_client_task_owners").select("brand_id, task_title, owner_id, owner_name, days_before, brands!inner(name, slug, status)").order("task_title");
  if (error) throw error;
  return ((data ?? []) as any[])
    .filter((r) => (r.owner_name || r.days_before !== null) && r.brands?.status !== "arquivado")
    .map((r) => ({ brand_id: r.brand_id, brand_name: r.brands.name, brand_slug: r.brands.slug, task_title: r.task_title, owner_id: r.owner_id, owner_name: r.owner_name, days_before: r.days_before }));
}

/** Combina a configuração do cliente com o padrão da agência: o que o cliente não definiu, herda. */
export function mergeOwners(client: { task_title: string; owner_name: string | null; owner_id?: string | null; days_before: number | null }[], defaults: OwnerDefault[]): EffectiveOwner[] {
  const out: EffectiveOwner[] = [];
  const seen = new Set<string>();
  for (const c of client) {
    const d = defaults.find((x) => key(x.task_title) === key(c.task_title));
    seen.add(key(c.task_title));
    out.push(c.owner_name
      ? { task_title: c.task_title, owner_id: c.owner_id ?? null, owner_name: c.owner_name, days_before: c.days_before ?? d?.days_before ?? null, source: "cliente" }
      : { task_title: c.task_title, owner_id: d?.owner_id ?? null, owner_name: d?.owner_name ?? null, days_before: c.days_before ?? d?.days_before ?? null, source: d?.owner_name ? "agencia" : "cliente" });
  }
  for (const d of defaults) if (!seen.has(key(d.task_title))) out.push({ ...d, source: "agencia" });
  return out;
}
