import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEchoSession } from "./session";
import { ENVS } from "./shell";
import { Icon } from "./icon";
import { Button } from "./primitives";
import { Field, Select, TextArea } from "./controls";
import { Drawer } from "./overlays";
import { loadLibrary, saveIdeia, suggestIdeia } from "@/lib/library-data";
import { WorkComposer } from "./work-composer";
import { myBrands, brandModules } from "@/lib/reach-data";

export function OperationalNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { data: session } = useEchoSession();
  const qc = useQueryClient();
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [workOpen, setWorkOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [ideaBrand, setIdeaBrand] = useState("");
  const routeSlug = path.match(/^\/(?:b|e360|like|clientes)\/([^/]+)/)?.[1] ?? path.match(/^\/workspace\/cliente\/([^/]+)/)?.[1];
  const slug = routeSlug && !["painel", "diagnostico", "novo", "configuracoes"].includes(routeSlug) ? routeSlug : undefined;
  const visible = !!session?.signedIn && path !== "/auth" && !path.startsWith("/l/");
  const brands = useQuery({ queryKey: ["idea-brands", session?.userId, session?.mode], queryFn: async () => session?.mode === "demo" ? [{ slug: "fina-fragrancia", name: "Fina Fragrância" }] : (await myBrands()).filter((b) => brandModules(b).biblioteca), enabled: visible && session?.role === "client" });
  const selectedSlug = slug ?? (brands.data?.some((b) => b.slug === ideaBrand) ? ideaBrand : brands.data?.[0]?.slug);
  const library = useQuery({ queryKey: ["library", selectedSlug], queryFn: () => loadLibrary(selectedSlug!), enabled: visible && !!selectedSlug && ideaOpen });
  if (!visible) return null;
  const team = session.role === "team";
  const links = ENVS.filter((e) => session.envs[e.id]?.available).map((e) => ({ ...e, href: slug ? e.id === "brand" ? `/b/${slug}/biblioteca` : e.id === "workspace" ? `/workspace/cliente/${slug}` : e.id === "like" ? `/like/${slug}` : `/e360/${slug}` : e.href! }));
  return <>
    <nav className="echo-dock e-glass" aria-label="Navegação principal">
      <Link to="/" className={`echo-dock-link${path === "/" ? " on" : ""}`} aria-current={path === "/" ? "page" : undefined} style={{ ["--c" as string]: "var(--e-accent)" }}><span className="dock-ic"><Icon name="home" /></span><span className="dock-lbl">Início</span></Link>
      {session.envs.like?.suspended && <span className="echo-dock-link off" aria-disabled="true" title={`Like · ${session.envs.like.reason ?? "Em ajustes"}`} style={{ ["--c" as string]: "var(--env-like)" }}><span className="dock-ic"><Icon name="lock" /></span><span className="dock-lbl">Like</span><small className="dock-note">{session.envs.like.reason ?? "Em ajustes"}</small></span>}
      {links.map((e) => { const on = path.startsWith(e.id === "brand" ? "/b/" : `/${e.id}`); return <Link key={e.id} to={e.href as never} className={`echo-dock-link${on ? " on" : ""}`} aria-current={on ? "page" : undefined} style={{ ["--c" as string]: e.color }}><span className="dock-ic"><Icon name={e.icon} /></span><span className="dock-lbl">{e.name}</span></Link>; })}
      {team && session.envs.workspace?.available && <button type="button" className="echo-dock-link" onClick={() => setWorkOpen(true)} style={{ ["--c" as string]: "var(--e-accent)" }}><span className="dock-ic"><Icon name="plus" /></span><span className="dock-lbl">Criar</span></button>}
    </nav>
    {selectedSlug && session.envs.brand?.available && <Button className="echo-quick-idea" icon="sparkle" variant="secondary" onClick={() => setIdeaOpen(true)}>Nova ideia</Button>}
    <WorkComposer open={workOpen} onClose={() => setWorkOpen(false)} brandSlug={slug} />
    <Drawer open={ideaOpen} onClose={() => !busy && setIdeaOpen(false)} title="Guardar uma ideia" eyebrow={library.data?.brand.name ?? "Brand"} footer={<><Button variant="ghost" disabled={busy} onClick={() => setIdeaOpen(false)}>Cancelar</Button><Button icon="check" loading={busy} disabled={!title.trim() || !library.data} onClick={async () => { if (!library.data || !selectedSlug) return; setBusy(true); try { const input = { title: title.trim(), description: description.trim(), format: "" }; if (team) await saveIdeia(selectedSlug, library.data.brand.id, null, { ...input, categoria_id: null }); else await suggestIdeia(selectedSlug, library.data.brand.id, input); await qc.invalidateQueries({ queryKey: ["library", selectedSlug] }); toast.success("Ideia guardada", { description: "Disponível em A construir para classificar depois." }); setTitle(""); setDescription(""); setIdeaOpen(false); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); } }}>Guardar ideia</Button></>}>
      {!slug && (brands.data?.length ?? 0) > 1 && <Select label="Marca" value={selectedSlug ?? ""} onChange={setIdeaBrand} options={(brands.data ?? []).map((b) => ({ value: b.slug, label: b.name }))} />}
      <Field label="Ideia" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="O que você imaginou para esta marca?" />
      <TextArea label="Contexto e referências" optional value={description} onChange={(e) => setDescription(e.target.value)} />
      {library.isError && <p role="alert" className="e-help error">Não foi possível carregar a biblioteca. Tente novamente.</p>}
    </Drawer>
  </>;
}
