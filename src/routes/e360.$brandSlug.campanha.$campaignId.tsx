import { createFileRoute } from "@tanstack/react-router";
import { CampaignView } from "@/components/echo/campaign-page";
export const Route = createFileRoute("/e360/$brandSlug/campanha/$campaignId")({
  component: CampaignPage,
  validateSearch: (s: Record<string, unknown>) => ({ tab: typeof s.tab === "string" ? s.tab : undefined, filtro: typeof s.filtro === "string" ? s.filtro : undefined }),
});
function CampaignPage() { const p = Route.useParams(); const s = Route.useSearch(); return <CampaignView {...p} initialTab={s.tab} />; }
