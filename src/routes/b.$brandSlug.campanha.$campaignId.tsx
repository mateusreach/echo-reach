import { createFileRoute } from "@tanstack/react-router";
import { CampaignView } from "@/components/echo/campaign-page";
export const Route = createFileRoute("/b/$brandSlug/campanha/$campaignId")({ component: CampaignPage });
function CampaignPage() { return <CampaignView {...Route.useParams()} environment="brand" />; }
