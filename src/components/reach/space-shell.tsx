import { loadClientWorkflow } from "@/lib/client-workflow-data";
import { loadBrandInfo } from "@/lib/brand-settings-data";
import { ClientHeader } from "@/components/echo/client-header";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { applyBrandColors } from "@/lib/branding";
import { EchoLayout, EchoSubnav } from "@/components/echo/layout";
import { Icon } from "@/components/echo/icon";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/components/echo/session";
import { planKind } from "@/lib/visual-plan-data";
import { isViewingAsClient } from "@/lib/view-as";

/** Moldura do Espaço 360: barra do Echo, cliente em contexto e navegação do espaço. */
export function SpaceShell({
  children,
  brandSlug,
  brandName,
  primaryColor,
  accentColor,
  demoData,
}: {
  children: ReactNode;
  brandSlug: string;
  brandName: string;
  primaryColor?: string | null;
  accentColor?: string | null;
  /** A página já tem dados de exemplo para o modo demonstração. */
  demoData?: boolean;
}) {
  useEffect(() => {
    applyBrandColors(primaryColor, accentColor);
    return () => applyBrandColors(null, null);
  }, [primaryColor, accentColor]);

  const p = { brandSlug };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { isTeam } = useAccess();
  const kind = useQuery({ queryKey: ["plan-kind", brandSlug], queryFn: () => planKind(brandSlug), enabled: !!brandSlug });
  const info = useQuery({ queryKey: ["brand-info", brandSlug], queryFn: () => loadBrandInfo(brandSlug) });
  const workflow = useQuery({ queryKey: ["client-workflow", info.data?.id], queryFn: () => loadClientWorkflow(info.data!.id), enabled: !!info.data });
  const visible = (tab?: string) => (!!isTeam && !isViewingAsClient()) || !tab || !!workflow.data?.visible_sections.includes(tab);
  const showPlan = kind.data === "plano" || (!!isTeam && !isViewingAsClient());
  const s = { tab: undefined, filtro: undefined };
  return (
    <EchoLayout
      env="e360"
      wide
      demoData={demoData}
      demoPersistent={pathname.endsWith("/plano")}
      eyebrow={<Link to="/e360" className="e-link" style={{ fontSize: "inherit", fontWeight: 500 }}><Icon name="chevLeft" size="sm" /> Espaço 360</Link>}
      title={brandName}
      nav={
        <EchoSubnav
          label="Áreas do cliente"
          items={[
            { to: "/e360/$brandSlug", params: p, search: { tab: "visao" }, label: "Visão geral", exact: true, icon: "grid" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "campanhas" }, label: "Campanhas", exact: true, icon: "megaphone" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "solicitacoes" }, label: "Solicitações", exact: true, icon: "inbox" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "entregas" }, label: "Entregas", exact: true, icon: "checkCircle" },
            ...(showPlan ? [{ to: "/e360/$brandSlug/plano", params: p, search: s, label: kind.data === "consulta" ? "Consulta" : "Plano", icon: "target" as const }] : []),
            { to: "/e360/$brandSlug/agenda", params: p, search: s, label: "Agenda", icon: "calendar" },
            { to: "/e360/$brandSlug/resultados", params: p, search: s, label: "Resultados", icon: "chart" },
            { to: "/e360/$brandSlug/personalizacao", params: p, search: s, label: "Personalização", icon: "palette" },
          ].filter((item) => visible(item.search?.tab))}
          secondary={[
            { to: "/e360/$brandSlug", params: p, search: { tab: "estrategias" }, label: "Estratégias", exact: true, icon: "compass" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "tarefas" }, label: "Tarefas", exact: true, icon: "checks" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "reunioes" }, label: "Reuniões", exact: true, icon: "users" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "notas" }, label: "Notas", exact: true, icon: "pin" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "revisoes" }, label: "Revisões mensais", exact: true, icon: "chart" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "canais" }, label: "Canais", exact: true, icon: "feed" },
          ].filter((item) => visible(item.search?.tab))}
        />
      }
    >
      <ClientHeader slug={brandSlug} />
      {children}
    </EchoLayout>
  );
}
