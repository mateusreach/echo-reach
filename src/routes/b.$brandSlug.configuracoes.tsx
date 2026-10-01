import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrandShell } from "@/components/reach/brand-shell";
import { Skeleton } from "@/components/echo/primitives";
import { useAccess } from "@/components/echo/session";
import { ClientAdmin, clientAdminTab, type ClientAdminTab } from "@/components/echo/admin/client-admin";
import { loadBrandInfo } from "@/lib/brand-settings-data";
import { isViewingAsClient } from "@/lib/view-as";

export const Route = createFileRoute("/b/$brandSlug/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações da marca · Echo" }] }),
  validateSearch: (search: Record<string, unknown>) => ({ tab: typeof search.tab === "string" ? search.tab : undefined }),
  component: BrandSettingsRoute,
});

/**
 * A equipe administra o cliente em Configurações → Clientes e marcas (mesmo registro).
 * O administrador do cliente usa aqui o mesmo componente, limitado à própria marca.
 */
function BrandSettingsRoute() {
  const { brandSlug } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { isTeam } = useAccess();
  const [ready, setReady] = useState(false);
  const [viewAs, setViewAs] = useState(false);
  useEffect(() => { setReady(true); setViewAs(isViewingAsClient()); }, []);
  const team = ready && !!isTeam && !viewAs;
  useEffect(() => {
    if (team) navigate({ to: "/agencia/configuracoes", search: { secao: "clientes", cliente: brandSlug, aba: clientAdminTab(search.tab) } as never, replace: true });
  }, [team, brandSlug, search.tab, navigate]);
  const info = useQuery({ queryKey: ["brand-info", brandSlug], queryFn: () => loadBrandInfo(brandSlug), enabled: ready && !team });
  const b = info.data;
  return (
    <BrandShell basePath={`/b/${brandSlug}`} brandName={b?.name} brandLogoUrl={b?.logo_url} primaryColor={b?.primary_color} accentColor={b?.accent_color}>
      {!ready || team ? <Skeleton h={420} r={24} /> : (
        <ClientAdmin brandSlug={brandSlug} scope="client" tab={clientAdminTab(search.tab)}
          onTab={(t: ClientAdminTab) => navigate({ to: "/b/$brandSlug/configuracoes", params: { brandSlug }, search: { tab: t }, replace: true })} />
      )}
    </BrandShell>
  );
}
