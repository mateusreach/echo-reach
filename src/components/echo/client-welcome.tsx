import { useQuery } from "@tanstack/react-query";
import { loadClientWorkflow } from "@/lib/client-workflow-data";
import { loadBrandInfo } from "@/lib/brand-settings-data";
import { Badge } from "./primitives";
export function ClientWelcome({ brandId }: { brandId: string }) {
  const q = useQuery({ queryKey: ["client-workflow", brandId], queryFn: () => loadClientWorkflow(brandId) });
  if (!q.data) return null;
  const { welcome, coverage_until: until } = q.data;
  const now = new Date();
  const date = until ? new Date(`${until}T00:00:00`) : null;
  const days = date ? Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000) : null;
  if (!welcome && !until) return null;
  return <section className="e-glass" style={{ padding: 20, borderRadius: 20 }}>
    {welcome && <p style={{ whiteSpace: "pre-wrap" }}>{welcome}</p>}
    {date && <p>Plano coberto até <b>{date.toLocaleDateString("pt-BR")}</b>.</p>}
    {days !== null && days < 50 && <Badge tone={days < 0 ? "late" : "review"}>{days < 0 ? `Cobertura encerrada há ${-days} dias` : days === 0 ? "A cobertura termina hoje" : `A cobertura expira em ${days} dias`}</Badge>}
  </section>;
}

/** Início do cliente: mesma mensagem e cobertura do plano, a partir do endereço da marca. */
export function ClientWelcomeBySlug({ slug }: { slug: string }) {
  const info = useQuery({ queryKey: ["brand-info", slug], queryFn: () => loadBrandInfo(slug), staleTime: 60_000 });
  return info.data ? <ClientWelcome brandId={info.data.id} /> : null;
}
