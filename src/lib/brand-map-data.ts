import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import { cleanMap, mapTemplate, type MapDocument } from "./brand-map-model";
export type BrandMap = {
  id: string;
  brand_id: string;
  title: string;
  description: string;
  visibility: "interno" | "cliente";
  archived: boolean;
  document: MapDocument;
  version: number;
  updated_at: string;
};
const db = supabase as any;
const demo = new Map<string, BrandMap[]>();
function failure(error: { code?: string; message: string }): never {
  throw new Error(
    ["42P01", "PGRST205"].includes(error.code ?? "")
      ? "O MAPA ainda precisa da atualização do banco deste ambiente. Seus dados foram preservados."
      : error.message,
  );
}
export async function listBrandMaps(brandId: string): Promise<BrandMap[]> {
  if (isDemoMode()) return structuredClone(demo.get(brandId) ?? []);
  const { data, error } = await db
    .from("brand_maps")
    .select("*")
    .eq("brand_id", brandId)
    .order("updated_at", { ascending: false });
  if (error) failure(error);
  return (data ?? []).map((m: BrandMap) => ({ ...m, document: cleanMap(m.document) }));
}
export async function createBrandMap(
  brandId: string,
  title: string,
  template: string,
  document?: MapDocument,
): Promise<BrandMap> {
  if (!title.trim() || title.length > 160)
    throw new Error("Dê um nome ao painel com até 160 caracteres.");
  const row = {
    brand_id: brandId,
    title: title.trim(),
    description: "",
    visibility: "interno" as const,
    archived: false,
    document: cleanMap(document ?? mapTemplate(template)),
  };
  if (isDemoMode()) {
    const map = {
      ...row,
      id: crypto.randomUUID(),
      version: 1,
      updated_at: new Date().toISOString(),
    };
    demo.set(brandId, [map, ...(demo.get(brandId) ?? [])]);
    return structuredClone(map);
  }
  const { data, error } = await db.from("brand_maps").insert(row).select().single();
  if (error) failure(error);
  return data;
}
export async function saveBrandMap(map: BrandMap): Promise<BrandMap> {
  if (!map.title.trim() || map.title.length > 160)
    throw new Error("Dê um nome ao painel com até 160 caracteres.");
  const patch = {
    title: map.title.trim(),
    description: map.description,
    visibility: map.visibility,
    archived: map.archived,
    document: cleanMap(map.document),
    version: map.version + 1,
    updated_at: new Date().toISOString(),
  };
  if (isDemoMode()) {
    const rows = demo.get(map.brand_id) ?? [];
    const found = rows.find((m) => m.id === map.id);
    if (!found || found.version !== map.version)
      throw new Error(
        "Este painel foi atualizado por outra pessoa. Exporte sua cópia antes de recarregar.",
      );
    const saved = { ...found, ...patch };
    demo.set(
      map.brand_id,
      rows.map((m) => (m.id === map.id ? saved : m)),
    );
    return structuredClone(saved);
  }
  // Compare-and-swap: duas pessoas não sobrescrevem silenciosamente a mesma versão.
  const { data, error } = await db
    .from("brand_maps")
    .update(patch)
    .eq("id", map.id)
    .eq("brand_id", map.brand_id)
    .eq("version", map.version)
    .select()
    .maybeSingle();
  if (error) failure(error);
  if (!data)
    throw new Error(
      "Este painel mudou ou seu acesso foi alterado. Exporte sua cópia antes de recarregar.",
    );
  return data;
}
