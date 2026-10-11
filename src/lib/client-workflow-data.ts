import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
export type ClientWorkflow = { brand_id: string; reviewer_id: string | null; coverage_until: string | null; welcome: string; visible_sections: string[] };
export const CLIENT_SECTIONS = [["visao", "Visão geral"], ["estrategias", "Estratégias"], ["campanhas", "Campanhas"], ["tarefas", "Tarefas"], ["solicitacoes", "Solicitações"], ["entregas", "Entregas"], ["reunioes", "Reuniões"], ["notas", "Notas"], ["revisoes", "Revisões"], ["canais", "Canais"], ["agenda", "Agenda"], ["resultados", "Resultados"], ["plano", "Plano"]] as const;
const demo = new Map<string, ClientWorkflow>();
const defaults = (brand_id: string): ClientWorkflow => ({ brand_id, reviewer_id: null, coverage_until: null, welcome: "", visible_sections: CLIENT_SECTIONS.map(([key]) => key) });
export async function loadClientWorkflow(brandId: string): Promise<ClientWorkflow> {
  if (isDemoMode()) return demo.get(brandId) ?? defaults(brandId);
  const { data, error } = await (supabase as any).from("brand_workflow_settings").select("*").eq("brand_id", brandId).maybeSingle();
  if (error) throw error;
  return data ?? defaults(brandId);
}
export async function saveClientWorkflow(value: ClientWorkflow) {
  if (isDemoMode()) { demo.set(value.brand_id, { ...value }); return; }
  const { error } = await (supabase as any).from("brand_workflow_settings").upsert(value);
  if (error) throw error;
}
