import { FramedImage } from "../reach/framed-image";
import { useQuery } from "@tanstack/react-query";
import { loadBrandInfo } from "@/lib/brand-settings-data";
import { ClientLogo } from "./primitives";

/** Identidade do mesmo cadastro em todos os ambientes. */
export function ClientHeader({ slug }: { slug: string }) {
  const q = useQuery({ queryKey: ["brand-info", slug], queryFn: () => loadBrandInfo(slug), staleTime: 60_000 });
  const b = q.data;
  if (!b) return null;
  return <header className="space-preview">
    <div className="space-cover">{b.cover_url ? <FramedImage src={b.cover_url} frame={b.cover_frame} className="space-cover-img" /> : <span className="space-cover-fallback" />}</div>
    <div className="space-id"><ClientLogo name={b.name} logoUrl={b.logo_url} size="lg" /><div><h2 className="e-h3" style={{ margin: 0 }}>{b.name}</h2><span className="e-caption">{b.segment}</span></div></div>
  </header>;
}
