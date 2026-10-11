import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
async function loadImages(): Promise<Record<string, string | null>> {
  const { data, error } = await supabase.from("brands").select("name, logo_url");
  if (error) throw error;
  const result: Record<string, string | null> = {};
  for (const b of data ?? []) {
    const key = b.name.trim().toLowerCase();
    result[key] = key in result ? null : b.logo_url;
  }
  return result;
}
/** Telas que só receberam o nome recuperam a imagem do cadastro central. Nomes ambíguos não são associados. */
export function useClientLogo(name: string, skip: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(!isDemoMode()), []);
  const q = useQuery({ queryKey: ["client-images"], queryFn: loadImages, enabled: ready && !skip, staleTime: 300_000, retry: 1 });
  return q.data?.[name.trim().toLowerCase()] ?? null;
}
