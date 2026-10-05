// Fotos da equipe por nome: qualquer Avatar que receba só o nome mostra a foto salva no perfil.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";

const norm = (s: string) => s.trim().toLowerCase();

async function loadPhotos(): Promise<Record<string, string>> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return {};
  const db = supabase as any;
  const [p, m] = await Promise.all([
    db.from("profiles").select("display_name, email, avatar_url").not("avatar_url", "is", null),
    db.from("team_members").select("name, email, avatar_url").not("avatar_url", "is", null),
  ]);
  const out: Record<string, string> = {};
  for (const r of [...(m.data ?? []), ...(p.data ?? [])] as { display_name?: string; name?: string; email?: string; avatar_url: string }[]) {
    const name = r.display_name || r.name;
    if (name) out[norm(name)] = r.avatar_url;
    if (r.email) out[norm(r.email)] = r.avatar_url;
  }
  return out;
}

export const AVATAR_PHOTOS_KEY = ["avatar-photos"];

export function useAvatarPhoto(name: string, skip: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(!isDemoMode()), []);
  const q = useQuery({ queryKey: AVATAR_PHOTOS_KEY, queryFn: loadPhotos, enabled: ready && !skip, staleTime: 5 * 60_000, retry: 0 });
  return skip ? null : q.data?.[norm(name)] ?? null;
}
