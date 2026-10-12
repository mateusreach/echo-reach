import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
export type ClientWorkflow = { brand_id: string; reviewer_id: string | null; coverage_until: string | null; welcome: string; visible_sections: string[]; client_hidden: string[] };
/** Áreas do Brand que a equipe pode esconder de um cliente (o banco também bloqueia as que têm dados próprios). */
export const BRAND_AREAS = [
  ["brand.ideias", "Banco de ideias e A construir"], ["brand.estrutura", "Pilares e categorias"], ["brand.conteudos", "Conteúdos"],
  ["brand.referencias", "Referências"], ["brand.plano", "Plano / Consulta"], ["brand.mapa", "MAPA"],
] as const;
/** Área do Brand por endereço/aba, para esconder menu e conteúdo do cliente. */
export function brandAreaOf(pathname: string, tab?: string): string | null {
  if (pathname.includes("/biblioteca")) return ({ construir: "brand.ideias", estrutura: "brand.estrutura", conteudos: "brand.conteudos", referencias: "brand.referencias" } as Record<string, string>)[tab ?? ""] ?? "brand.ideias";
  if (pathname.includes("/plano")) return "brand.plano";
  if (pathname.includes("/mapa")) return "brand.mapa";
  return null;
}
export const CLIENT_SECTIONS = [["visao", "Visão geral"], ["estrategias", "Estratégias"], ["campanhas", "Campanhas"], ["tarefas", "Tarefas"], ["solicitacoes", "Solicitações"], ["entregas", "Entregas"], ["reunioes", "Reuniões"], ["notas", "Notas"], ["revisoes", "Revisões"], ["canais", "Canais"], ["agenda", "Agenda"], ["resultados", "Resultados"], ["plano", "Plano"]] as const;
const demo = new Map<string, ClientWorkflow>();
const defaults = (brand_id: string): ClientWorkflow => ({ brand_id, reviewer_id: null, coverage_until: null, welcome: "", visible_sections: CLIENT_SECTIONS.map(([key]) => key), client_hidden: [] });
export async function loadClientWorkflow(brandId: string): Promise<ClientWorkflow> {
  if (isDemoMode()) return demo.get(brandId) ?? defaults(brandId);
  const { data, error } = await (supabase as any).from("brand_workflow_settings").select("*").eq("brand_id", brandId).maybeSingle();
  if (error) throw error;
  return data ? { ...data, client_hidden: data.client_hidden ?? [] } : defaults(brandId);
}
export async function saveClientWorkflow(value: ClientWorkflow) {
  if (isDemoMode()) { demo.set(value.brand_id, { ...value }); return; }
  const { error } = await (supabase as any).from("brand_workflow_settings").upsert(value);
  if (error) throw error;
}

/** Cobertura do plano: dias restantes e o aviso quando faltam menos de 50 dias. */
export function coverageNotice(until: string | null, now = new Date()): { days: number; label: string; warn: boolean; tone: "late" | "review" | "ok" } | null {
  if (!until) return null;
  const [y, m, d] = until.split("-").map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (days < 0) return { days, label: `Cobertura encerrada há ${-days} ${-days === 1 ? "dia" : "dias"}`, warn: true, tone: "late" };
  if (days === 0) return { days, label: "A cobertura termina hoje", warn: true, tone: "late" };
  if (days < 50) return { days, label: `A cobertura expira em ${days} ${days === 1 ? "dia" : "dias"}`, warn: true, tone: "review" };
  return { days, label: `Faltam ${days} dias`, warn: false, tone: "ok" };
}
