// ---------------------------------------------------------------------------
// Echo · Identidade do cliente
// Uma fonte só para nome, segmento, logo, capa e cores em todos os ambientes:
// o mesmo cliente aparece igual no Brand, Workspace, Like, Espaço 360 e Clientes.
// ---------------------------------------------------------------------------
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";

export type ClientIdentity = {
  id: string; name: string; slug: string; segment: string | null;
  logoUrl: string | null; coverUrl: string | null; coverFrame: unknown;
  primary: string | null; accent: string | null;
};

export async function listClientIdentities(): Promise<ClientIdentity[]> {
  if (isDemoMode()) {
    const [{ listPortfolio }, { loadBrandInfo }] = await Promise.all([import("./clients-data"), import("./brand-settings-data")]);
    // No exemplo, logo/capa editadas ficam no cadastro de identidade: o mesmo lugar que o banco real usa.
    return Promise.all((await listPortfolio()).map(async (c) => {
      const info = await loadBrandInfo(c.slug).catch(() => null);
      return { id: c.id, name: c.name, slug: c.slug, segment: c.segment, logoUrl: info?.logo_url ?? c.logoUrl, coverUrl: info?.cover_url ?? c.coverUrl ?? null, coverFrame: info?.cover_frame ?? null, primary: info?.primary_color ?? c.primary, accent: info?.accent_color ?? c.accent };
    }));
  }
  const { data, error } = await (supabase as any).from("brands").select("id, name, slug, segment, logo_url, cover_url, cover_frame, primary_color, accent_color");
  if (error) throw error;
  return ((data ?? []) as any[]).map((b) => ({ id: b.id, name: b.name, slug: b.slug, segment: b.segment ?? null, logoUrl: b.logo_url ?? null, coverUrl: b.cover_url ?? null, coverFrame: b.cover_frame ?? null, primary: b.primary_color ?? null, accent: b.accent_color ?? null }));
}

/** Identidade cadastrada do cliente; enquanto carrega, usa o que a tela já tem. */
export function useClientIdentity(slug: string, fallback?: Partial<ClientIdentity>): ClientIdentity {
  const q = useQuery({ queryKey: ["client-identities"], queryFn: listClientIdentities, staleTime: 120_000 });
  const found = q.data?.find((c) => c.slug === slug);
  return found ?? { id: fallback?.id ?? slug, name: fallback?.name ?? slug, slug, segment: fallback?.segment ?? null, logoUrl: fallback?.logoUrl ?? null, coverUrl: fallback?.coverUrl ?? null, coverFrame: null, primary: fallback?.primary ?? null, accent: fallback?.accent ?? null };
}
