// ---------------------------------------------------------------------------
// Echo · Google Agenda (funções de servidor)
// O endereço secreto iCal fica no banco, legível só pela própria pessoa; o
// servidor busca a agenda (o navegador não consegue, por CORS) e devolve os
// compromissos já com as repetições expandidas. O endereço nunca volta ao navegador.
// ---------------------------------------------------------------------------
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseICS, type AgendaEvent } from "./ical";

const range = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export const GOOGLE_ICS = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^\s]+\.ics$/;

export const getGoogleEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => range.parse(d))
  .handler(async ({ data, context }): Promise<{ connected: boolean; events: AgendaEvent[]; error: string | null }> => {
    const { data: link } = await (context.supabase as any).from("user_calendar_links").select("google_ics_url").eq("user_id", context.userId).maybeSingle();
    const url = link?.google_ics_url as string | null | undefined;
    if (!url) return { connected: false, events: [], error: null };
    if (!GOOGLE_ICS.test(url)) return { connected: true, events: [], error: "O endereço salvo não é um endereço iCal do Google." };
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10_000);
      const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "text/calendar" } }).finally(() => clearTimeout(timer));
      if (!res.ok) return { connected: true, events: [], error: res.status === 404 ? "O Google não encontrou esta agenda. O endereço pode ter sido redefinido: copie o novo em Configurações da agenda." : `O Google respondeu ${res.status}.` };
      const text = await res.text();
      if (text.length > 5_000_000) return { connected: true, events: [], error: "A agenda é grande demais para ler." };
      return { connected: true, events: parseICS(text, data.from, data.to), error: null };
    } catch {
      return { connected: true, events: [], error: "Não foi possível falar com o Google agora. Tente de novo em instantes." };
    }
  });
