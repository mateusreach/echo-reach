// ---------------------------------------------------------------------------
// Echo · Galeria do Brand
// Só o que importa para entrar na estratégia da marca: logo, capa, nome e resumo.
// Cobertura, risco, contrato e tarefas ficam no Workspace e na administração.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
import { listPortfolio } from "@/lib/clients-data";
import { brandModules, myBrands } from "@/lib/reach-data";
import { getAccess } from "@/lib/agency-data";

export type GalleryBrand = { id: string; name: string; slug: string; logoUrl: string | null; coverUrl: string | null; summary: string | null; onboarding: boolean };

export async function listBrandGallery(): Promise<GalleryBrand[]> {
  if (isDemoMode()) {
    return (await listPortfolio()).filter((c) => c.status !== "encerrado").map((c) => ({ id: c.id, name: c.name, slug: c.slug, logoUrl: c.logoUrl, coverUrl: c.coverUrl ?? null, summary: c.segment, onboarding: c.status === "onboarding" }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }
  const access = await getAccess();
  let rows: any[];
  if (access.isAgency) {
    // Equipe: todas as marcas ativas da organização (a RLS limita à organização).
    const { data, error } = await supabase.from("brands").select("id, name, slug, logo_url, cover_url, description, segment, status, modules").not("status", "in", "(encerrado,arquivado)").eq("is_example", false);
    if (error) throw error;
    rows = data ?? [];
  } else {
    // Cliente: só as próprias marcas com Brand contratado.
    rows = (await myBrands()).filter((b) => { const m = brandModules(b); return m.biblioteca || m.plano; });
  }
  return rows.map((b) => ({ id: b.id, name: b.name, slug: b.slug, logoUrl: b.logo_url ?? null, coverUrl: b.cover_url ?? null, summary: (b.description || b.segment || null) as string | null, onboarding: b.status === "onboarding" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
