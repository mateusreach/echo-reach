import { FramedImage } from "../reach/framed-image";
import { useQuery } from "@tanstack/react-query";
import { loadBrandInfo } from "@/lib/brand-settings-data";
import { ClientLogo } from "./primitives";
import { ClientEnvNav } from "./client-card";

/** Identidade do mesmo cadastro em todos os ambientes: capa, logo, nome e segmento. */
export function ClientHeader({ slug }: { slug: string }) {
  const q = useQuery({ queryKey: ["brand-info", slug], queryFn: () => loadBrandInfo(slug), staleTime: 60_000 });
  const b = q.data;
  if (!b) return null;
  const colors = { ["--p1" as string]: b.primary_color || "#6B4FE8", ["--p2" as string]: b.accent_color || "#9C80F5" };
  return <header className="space-preview client-header" style={colors}>
    <div className="space-cover">{b.cover_url ? <FramedImage src={b.cover_url} frame={b.cover_frame} shape="rect" className="space-cover-img" /> : <span className="space-cover-fallback" />}</div>
    <div className="space-id">
      <span className="space-avatar">{b.logo_url ? <FramedImage src={b.logo_url} frame={b.logo_frame} shape="circle" className="space-avatar-img" alt="" /> : <ClientLogo name={b.name} size="lg" />}</span>
      <div style={{ minWidth: 0 }}><h2 className="e-h3" style={{ margin: 0 }}>{b.name}</h2>{b.segment && <span className="e-caption">{b.segment}</span>}</div>
    </div>
    <ClientEnvNav slug={slug} />
  </header>;
}
