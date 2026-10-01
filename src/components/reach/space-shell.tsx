import { Link } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { applyBrandColors } from "@/lib/branding";
import { EchoLayout, EchoSubnav } from "@/components/echo/layout";
import { Icon } from "@/components/echo/icon";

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
  const s = { tab: undefined, filtro: undefined };
  return (
    <EchoLayout
      env="e360"
      wide
      demoData={demoData}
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
            { to: "/e360/$brandSlug/plano", params: p, search: s, label: "Plano", icon: "target" },
            { to: "/e360/$brandSlug/agenda", params: p, search: s, label: "Agenda", icon: "calendar" },
            { to: "/e360/$brandSlug/resultados", params: p, search: s, label: "Resultados", icon: "chart" },
            { to: "/e360/$brandSlug/personalizacao", params: p, search: s, label: "Personalização", icon: "palette" },
          ]}
          secondary={[
            { to: "/e360/$brandSlug", params: p, search: { tab: "estrategias" }, label: "Estratégias", exact: true, icon: "compass" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "tarefas" }, label: "Tarefas", exact: true, icon: "checks" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "reunioes" }, label: "Reuniões", exact: true, icon: "users" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "notas" }, label: "Notas", exact: true, icon: "pin" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "revisoes" }, label: "Revisões mensais", exact: true, icon: "chart" },
            { to: "/e360/$brandSlug", params: p, search: { tab: "canais" }, label: "Canais", exact: true, icon: "feed" },
          ]}
        />
      }
    >
      {children}
    </EchoLayout>
  );
}
