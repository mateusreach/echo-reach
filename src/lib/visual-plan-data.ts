import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { loadClientHub } from "./clients-data";
import { createSolicitacao, getBrandBySlug } from "./reach-data";
import {
  cleanDocument,
  finaExample,
  fromLegacy,
  publicDocument,
  type VisualPlan,
  type VisualDocument,
  type PlanKind,
} from "./visual-plan-model";
import type { PlanData } from "./plan-data";

const db = supabase as any;
const key = (id: string, published = false) =>
  `echo.visual-plan.v1.${published ? "published." : ""}${id}`;
export type PlanEvent = {
  id: string;
  brand_id: string;
  section_id: string | null;
  kind: "comentario" | "versao" | "sugestao";
  author_name: string;
  body: string;
  created_at: string;
};
function storageRead<T>(name: string): T | null {
  const raw = localStorage.getItem(name);
  return raw ? (JSON.parse(raw) as T) : null;
}
function failure(error: { code?: string; message: string }): never {
  throw new Error(
    ["42P01", "PGRST205", "42703", "PGRST204"].includes(error.code ?? "")
      ? "O editor visual precisa da migração de Planos e Consultas neste banco. Os campos existentes continuam disponíveis."
      : error.message,
  );
}
export async function planKind(slug: string): Promise<PlanKind> {
  if (isDemoMode()) return (await loadClientHub(slug))?.client.planKind ?? "plano";
  const brand = await getBrandBySlug(slug);
  return (brand as unknown as { plan_kind?: PlanKind })?.plan_kind ?? "plano";
}
export async function loadVisualPlan(plan: PlanData, team: boolean): Promise<VisualPlan | null> {
  const kind = await planKind(plan.brand.slug);
  if (!team && kind === "consulta") return null;
  if (isDemoMode()) {
    let row = storageRead<VisualPlan>(key(plan.brand.id, !team));
    if (!row && team) {
      row = {
        brand_id: plan.brand.id,
        kind,
        document: plan.brand.slug === "fina-fragrancia" ? finaExample() : fromLegacy(plan),
        version: 1,
        updated_at: new Date().toISOString(),
        published_at: null,
      };
      localStorage.setItem(key(plan.brand.id), JSON.stringify(row));
    }
    return row ? { ...row, kind, document: cleanDocument(row.document) } : null;
  }
  const { data, error } = await db
    .from(team ? "brand_plan_documents" : "brand_plan_publications")
    .select("*")
    .eq("brand_id", plan.brand.id)
    .maybeSingle();
  if (error) {
    // Permite operar o primeiro acesso mesmo quando o banco remoto ainda não
    // recebeu a migração visual: o plano legado continua editável e pode ser
    // migrado/publicado depois, sem deixar a tela inutilizável.
    if (team && ["42P01", "PGRST205", "42703", "PGRST204"].includes(error.code ?? "")) {
      return { brand_id: plan.brand.id, kind, document: fromLegacy(plan), version: 0, updated_at: new Date().toISOString(), published_at: null };
    }
    failure(error);
  }
  if (!data)
    return team
      ? {
          brand_id: plan.brand.id,
          kind,
          document: fromLegacy(plan),
          version: 0,
          updated_at: new Date().toISOString(),
          published_at: null,
        }
      : null;
  return { ...data, kind, document: cleanDocument(data.document) };
}
export async function saveVisualPlan(row: VisualPlan, author: string): Promise<VisualPlan> {
  const document = cleanDocument(row.document);
  const patch = { document, version: row.version + 1, updated_at: new Date().toISOString() };
  if (isDemoMode()) {
    const before = storageRead<VisualPlan>(key(row.brand_id));
    if (before && before.version !== row.version)
      throw new Error(
        "O documento foi alterado em outra aba. Exporte sua cópia antes de recarregar.",
      );
    const saved = { ...row, ...patch };
    localStorage.setItem(key(row.brand_id), JSON.stringify(saved));
    try {
      await addPlanEvent(row.brand_id, null, "versao", `Salvou a versão ${saved.version}`, author);
    } catch (error) {
      if (before) localStorage.setItem(key(row.brand_id), JSON.stringify(before));
      else localStorage.removeItem(key(row.brand_id));
      throw error;
    }
    return saved;
  }
  const query =
    row.version === 0
      ? db
          .from("brand_plan_documents")
          .insert({ brand_id: row.brand_id, ...patch })
          .select()
          .single()
      : db
          .from("brand_plan_documents")
          .update(patch)
          .eq("brand_id", row.brand_id)
          .eq("version", row.version)
          .select()
          .maybeSingle();
  const { data, error } = await query;
  if (error) failure(error);
  if (!data)
    throw new Error(
      "O documento mudou ou seu acesso foi alterado. Exporte sua cópia antes de recarregar.",
    );
  return { ...row, ...data };
}
export async function publishVisualPlan(row: VisualPlan) {
  if (row.kind === "consulta") throw new Error("Consultas são entregues somente em PDF.");
  const document = publicDocument(row.document);
  if (!document.sections.length) throw new Error("Escolha ao menos uma seção para o cliente.");
  if (isDemoMode()) {
    const draft = storageRead<VisualPlan>(key(row.brand_id));
    if (!draft || draft.version !== row.version)
      throw new Error("O documento mudou em outra aba. Recarregue antes de publicar.");
    const published = { ...row, document, published_at: new Date().toISOString() };
    localStorage.setItem(key(row.brand_id), JSON.stringify({ ...draft, published_at: published.published_at }));
    try {
      localStorage.setItem(key(row.brand_id, true), JSON.stringify(published));
    } catch (error) {
      localStorage.setItem(key(row.brand_id), JSON.stringify(draft));
      throw error;
    }
    return published;
  }
  // A RPC publica a versão persistida, retirando notas e seções internas no servidor.
  const { data, error } = await db.rpc("publish_visual_plan", {
    p_brand: row.brand_id,
    p_version: row.version,
  });
  if (error) failure(error);
  return data as VisualPlan;
}
export async function listPlanEvents(brandId: string): Promise<PlanEvent[]> {
  if (isDemoMode()) return storageRead<PlanEvent[]>(`echo.plan-events.${brandId}`) ?? [];
  const { data, error } = await db
    .from("brand_plan_events")
    .select("*")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) failure(error);
  return data ?? [];
}
export async function addPlanEvent(
  brandId: string,
  sectionId: string | null,
  kind: PlanEvent["kind"],
  body: string,
  author: string,
) {
  if (!body.trim()) return;
  if (isDemoMode()) {
    const events = await listPlanEvents(brandId);
    localStorage.setItem(
      `echo.plan-events.${brandId}`,
      JSON.stringify(
        [
          {
            id: crypto.randomUUID(),
            brand_id: brandId,
            section_id: sectionId,
            kind,
            body,
            author_name: author,
            created_at: new Date().toISOString(),
          },
          ...events,
        ].slice(0, 100),
      ),
    );
    return;
  }
  const { error } = await db
    .from("brand_plan_events")
    .insert({ brand_id: brandId, section_id: sectionId, kind, body, author_name: author });
  if (error) failure(error);
}
export async function sendPlanSuggestion(
  brandId: string,
  sectionTitle: string,
  text: string,
  author: string,
) {
  if (!isDemoMode())
    await createSolicitacao({
      brand_id: brandId,
      title: `Sugestão no Plano: ${sectionTitle}`,
      description: text,
      tipo: "plano",
      status: "nova",
      priority: "media",
    } as never);
  await addPlanEvent(brandId, null, "sugestao", `${sectionTitle}: ${text}`, author);
}
export function exportSections(
  d: VisualDocument,
  ids: string[],
  incomplete: boolean,
): VisualDocument {
  return {
    ...structuredClone(d),
    sections: d.sections
      .filter((s) => ids.includes(s.id))
      .map((s) => ({
        ...structuredClone(s),
        notes: "",
        blocks: incomplete
          ? s.blocks
          : s.blocks.filter(
              (b) =>
                Object.values(b.fields).some((v) => v.trim()) ||
                b.files.length ||
                b.items.some((i) => i.text || i.value) ||
                b.rows.some((r) => r.some(Boolean)),
            ),
      }))
      .filter((s) => incomplete || s.blocks.length),
  };
}
