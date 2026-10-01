import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrandShell } from "@/components/reach/brand-shell";
import { Button, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { loadPlan } from "@/lib/plan-data";
import { loadLibrary } from "@/lib/library-data";

export const Route = createFileRoute("/b/$brandSlug/")({ component: BrandOverview });
function BrandOverview() {
  const { brandSlug } = Route.useParams();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const plan = useQuery({ queryKey: ["plan", brandSlug], queryFn: () => loadPlan(brandSlug), enabled: ready });
  const lib = useQuery({ queryKey: ["library", brandSlug], queryFn: () => loadLibrary(brandSlug), enabled: ready });
  const b = plan.data?.brand;
  return <BrandShell basePath={`/b/${brandSlug}`} brandName={b?.name} brandLogoUrl={b?.logoUrl} primaryColor={b?.primary} accentColor={b?.accent}>
    {!ready || plan.isLoading || lib.isLoading ? <Skeleton h={300} r={24} /> : plan.isError || lib.isError || !plan.data ? <EmptyState kind="error" title="Não foi possível abrir o Brand" actions={<Button onClick={() => { plan.refetch(); lib.refetch(); }}>Tentar novamente</Button>} /> : <div className="stack-lg">
      <div><span className="e-label">Da estratégia à criação</span><h2 className="e-h2">Dê vida à marca.</h2><p className="e-small">Construa o plano, organize os temas e transforme ideias em conteúdo.</p></div>
      <div className="brand-start-grid">
        <Link to="/b/$brandSlug/plano" params={{ brandSlug }} search={{ tab: undefined }} className="brand-start-card e-glass"><Icon name="target" /><h3>Continuar plano</h3><p>Fundação, objetivos e estratégias que orientam o trabalho.</p><small>{plan.data.objectives.length} objetivos · {plan.data.initiatives.length} estratégias</small></Link>
        <Link to="/b/$brandSlug/biblioteca" params={{ brandSlug }} search={{ tab: "estrutura" }} className="brand-start-card e-glass"><Icon name="layers" /><h3>Pilares e categorias</h3><p>Organize os temas e capture ideias dentro de cada categoria.</p><small>{lib.data?.pilares.length ?? 0} pilares · {lib.data?.categorias.length ?? 0} categorias</small></Link>
        <Link to="/b/$brandSlug/biblioteca" params={{ brandSlug }} search={{ tab: "ideias" }} className="brand-start-card e-glass"><Icon name="sparkle" /><h3>Biblioteca criativa</h3><p>Desenvolva ideias, roteiros e conteúdos para os canais da marca.</p><small>{lib.data?.ideias.length ?? 0} ideias · {lib.data?.conteudos.length ?? 0} conteúdos</small></Link>
        <Link to="/b/$brandSlug/mapa" params={{ brandSlug }} search={{ painel: undefined }} className="brand-start-card e-glass"><Icon name="compass" /><h3>MAPA estratégico</h3><p>Conecte objetivos, campanhas, ações e anúncios em painéis visuais.</p><small>Painéis próprios desta marca</small></Link>
      </div>
      <section className="stack"><div className="e-row between"><h2 className="e-h3">Campanhas e próximos passos</h2><Link to="/b/$brandSlug/plano" params={{ brandSlug }} search={{ tab: "estrategia" }} className="e-link">Planejar campanhas</Link></div>
        {plan.data.campaigns.length ? plan.data.campaigns.map(c => <Link className="compact-work e-glass" key={c.id} to="/b/$brandSlug/campanha/$campaignId" params={{ brandSlug, campaignId: c.id }}><b>{c.title}</b><small>{c.description || "Abrir estratégia e acompanhar ações"}</small></Link>) : <EmptyState compact title="O próximo movimento começa no plano" text="Defina objetivos e estratégias para organizar as campanhas desta marca." />}
      </section>
    </div>}
  </BrandShell>;
}
