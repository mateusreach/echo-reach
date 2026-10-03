// ---------------------------------------------------------------------------
// Echo · Estado dos módulos da plataforma (tabela platform_modules).
// O servidor é quem garante a suspensão (gatilhos, RLS e funções); aqui o app só
// lê o estado para não oferecer o que está indisponível. Na dúvida, fecha:
// sem resposta do banco (ou antes da migração), o Like é tratado como suspenso.
// ---------------------------------------------------------------------------
import { withTimeout } from "./with-timeout";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";

export type PlatformModule = "like";
export type ModuleState = { suspended: boolean; reason: string };

const SUSPENDED: ModuleState = { suspended: true, reason: "Em ajustes" };

export async function getModuleState(module: PlatformModule): Promise<ModuleState> {
  if (isDemoMode()) return { suspended: false, reason: "" };
  const { data, error } = await withTimeout((supabase as any).from("platform_modules").select("status, reason").eq("module", module).maybeSingle(), 4000, "Módulo indisponível").catch(() => ({ data: null, error: true })) as any;
  if (error || !data) return SUSPENDED;
  return data.status === "suspended" ? { suspended: true, reason: data.reason || SUSPENDED.reason } : { suspended: false, reason: "" };
}

/** Estado de um módulo, consultado no navegador (o link de convidado também usa). */
export function useModuleState(module: PlatformModule) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return useQuery({ queryKey: ["platform-module", module], queryFn: () => getModuleState(module), enabled: ready, staleTime: 60_000 });
}

/** Atalho: o Like está suspenso? Enquanto carrega, responde que sim (nada do Like é oferecido). */
export function useLikeSuspended(): boolean {
  return useModuleState("like").data?.suspended ?? true;
}
