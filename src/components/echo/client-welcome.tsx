import { useQuery } from "@tanstack/react-query";
import { coverageNotice, loadClientWorkflow } from "@/lib/client-workflow-data";
import { loadBrandInfo } from "@/lib/brand-settings-data";
import { Badge } from "./primitives";
import { Icon } from "./icon";

/** Boas-vindas do cliente e cobertura do plano ("coberto até …", aviso abaixo de 50 dias). */
export function ClientWelcome({ brandId }: { brandId: string }) {
  const q = useQuery({ queryKey: ["client-workflow", brandId], queryFn: () => loadClientWorkflow(brandId) });
  if (!q.data) return null;
  const { welcome, coverage_until: until } = q.data;
  const notice = coverageNotice(until);
  if (!welcome && !notice) return null;
  return <section className="client-welcome e-glass">
    {welcome && <p className="e-body" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{welcome}</p>}
    {notice && until && <div className="e-row wrap" style={{ gap: 10 }}>
      <span className="e-small"><Icon name="checkCircle" size="sm" /> Plano coberto até <b>{new Date(`${until}T12:00:00`).toLocaleDateString("pt-BR")}</b></span>
      {notice.warn && <Badge tone={notice.tone === "late" ? "late" : "review"}>{notice.label}</Badge>}
    </div>}
  </section>;
}

/** Início do cliente: mesma mensagem e cobertura do plano, a partir do endereço da marca. */
export function ClientWelcomeBySlug({ slug }: { slug: string }) {
  const info = useQuery({ queryKey: ["brand-info", slug], queryFn: () => loadBrandInfo(slug), staleTime: 60_000 });
  return info.data ? <ClientWelcome brandId={info.data.id} /> : null;
}
