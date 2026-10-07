import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getClientContext, setClientContext } from "@/lib/ecosystem";
import { isDemoMode } from "@/lib/home-data";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEchoSession } from "./session";
import { ENVS } from "./shell";
import { Icon } from "./icon";
import { Button } from "./primitives";
import { Field, Select, TextArea } from "./controls";
import { Drawer } from "./overlays";
import { loadLibrary, saveIdeia, suggestIdeia } from "@/lib/library-data";
import { myBrands, brandModules } from "@/lib/reach-data";

export function OperationalNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const sessionQuery = useEchoSession();
  const session = sessionQuery.data;
  const qc = useQueryClient();
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [ideaBrand, setIdeaBrand] = useState("");
  const routeSlug = path.match(/^\/(?:b|e360|like|clientes)\/([^/]+)/)?.[1] ?? path.match(/^\/workspace\/cliente\/([^/]+)/)?.[1];
  const slug = routeSlug && !["painel", "diagnostico", "novo", "configuracoes"].includes(routeSlug) ? routeSlug : undefined;
  // Marca em contexto: a da rota ou a última escolhida nesta sessão do navegador.
  const [ctx, setCtx] = useState<string | null>(null);
  useEffect(() => { if (slug) setClientContext(slug); setCtx(getClientContext()); }, [slug]);
  // Contexto salvo não é autorização: some ao sair da conta.
  useEffect(() => {
    if (isDemoMode()) return;
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { setClientContext(null); setCtx(null); } });
    return () => data.subscription.unsubscribe();
  }, []);
  const visible = !!session?.signedIn && path !== "/auth" && !path.startsWith("/l/");
  const brands = useQuery({ queryKey: ["idea-brands", session?.userId, session?.mode], queryFn: async () => session?.mode === "demo" ? [{ slug: "fina-fragrancia", name: "Fina Fragrância" }] : (await myBrands()).filter((b) => brandModules(b).biblioteca), enabled: visible && session?.role === "client" });
  const selectedSlug = slug ?? (brands.data?.some((b) => b.slug === ideaBrand) ? ideaBrand : brands.data?.[0]?.slug);
  const library = useQuery({ queryKey: ["library", selectedSlug], queryFn: () => loadLibrary(selectedSlug!), enabled: visible && !!selectedSlug && ideaOpen });
  if (path === "/auth" || path.startsWith("/l/")) return null;
  if (!session) return <nav className="echo-dock e-glass dock-recovery" aria-label="Navegação principal" aria-busy={!sessionQuery.isError}>
    <Link to="/" className="e-btn ghost sm"><Icon name="home" /> Início</Link>
    <span role="status" className="e-caption">{sessionQuery.isError ? "Não foi possível carregar seus acessos." : "Carregando seus acessos…"}</span>
    {sessionQuery.isError && <Button size="sm" variant="secondary" onClick={() => sessionQuery.refetch()}>Tentar novamente</Button>}
  </nav>;
  if (!visible) return null;
  const team = session.role === "team";
  const isClient = session.role === "client";
  // Cliente só leva a marca em contexto se ela for dele; a equipe é limitada pela RLS da organização.
  const context = slug ?? (ctx && (!isClient || brands.data?.some((b) => b.slug === ctx)) ? ctx : undefined);
  const hrefOf = (id: string, base: string) => !context ? base : id === "brand" ? `/b/${context}` : id === "workspace" ? `/workspace/cliente/${context}` : id === "e360" ? `/e360/${context}` : base;
  const onEnv = (id: string) => id === "brand" ? path.startsWith("/b/") || path === "/brand" : path.startsWith(`/${id}`);
  const links = ENVS.filter((e) => e.id !== "like" && session.envs[e.id]?.available).map((e) => ({ ...e, href: hrefOf(e.id, e.href!) }));
  const like = session.envs.like;
  return <>
    <nav className="echo-dock echo-dock-main e-glass" aria-label="Navegação principal">
      {links.filter((e) => e.id === "brand" || e.id === "workspace").map((e) => { const on = onEnv(e.id); return <Link key={e.id} to={e.href as never} className={`echo-dock-link echo-dock-${e.id}${on ? " on" : ""}`} aria-current={on ? "page" : undefined} style={{ ["--c" as string]: e.color }}><span className="dock-ic"><Icon name={e.icon} /></span><span className="dock-lbl">{e.name}</span></Link>; })}
      <Link to="/" className={`echo-dock-link echo-dock-home${path === "/" ? " on" : ""}`} aria-current={path === "/" ? "page" : undefined} style={{ ["--c" as string]: "var(--e-accent)" }}><span className="dock-ic"><Icon name="home" /></span><span className="dock-lbl">Início</span></Link>
      {like?.suspended && team && context ? <Link to={`/like/${context}/calendario` as never} className={`echo-dock-link echo-dock-like${onEnv("like") ? " on" : ""}`} title="Like em ajustes · planejamento do calendário disponível" style={{ ["--c" as string]: "var(--env-like)" }}><span className="dock-ic"><Icon name="calendar" /></span><span className="dock-lbl">Like</span><small className="dock-note">Planejamento</small></Link>
        : like?.suspended ? <span className="echo-dock-link echo-dock-like off" role="link" aria-disabled="true" title={`Like · ${like.reason ?? "Em ajustes"}`} style={{ ["--c" as string]: "var(--env-like)" }}><span className="dock-ic"><Icon name="lock" /></span><span className="dock-lbl">Like</span><small className="dock-note">{like.reason ?? "Em ajustes"}</small></span>
        : like?.available ? <Link to={(team ? "/like" : context ? `/like/${context}` : "/like") as never} className={`echo-dock-link echo-dock-like${onEnv("like") ? " on" : ""}`} style={{ ["--c" as string]: "var(--env-like)" }}><span className="dock-ic"><Icon name="heart" /></span><span className="dock-lbl">Like</span></Link> : null}
      {links.filter((e) => e.id === "e360").map((e) => { const on = onEnv(e.id); return <Link key={e.id} to={e.href as never} className={`echo-dock-link echo-dock-e360${on ? " on" : ""}`} aria-current={on ? "page" : undefined} style={{ ["--c" as string]: e.color }}><span className="dock-ic"><Icon name={e.icon} /></span><span className="dock-lbl">{e.name}</span></Link>; })}
    </nav>
    {path.startsWith("/b/") && selectedSlug && session.envs.brand?.available && <Button className="echo-quick-idea" icon="sparkle" variant="secondary" onClick={() => setIdeaOpen(true)}>Nova ideia</Button>}
    <Drawer open={ideaOpen} onClose={() => !busy && setIdeaOpen(false)} title="Guardar uma ideia" eyebrow={library.data?.brand.name ?? "Brand"} footer={<><Button variant="ghost" disabled={busy} onClick={() => setIdeaOpen(false)}>Cancelar</Button><Button icon="check" loading={busy} disabled={!title.trim() || !library.data} onClick={async () => { if (!library.data || !selectedSlug) return; setBusy(true); try { const input = { title: title.trim(), description: description.trim(), format: "" }; if (team) await saveIdeia(selectedSlug, library.data.brand.id, null, { ...input, categoria_id: null }); else await suggestIdeia(selectedSlug, library.data.brand.id, input); await qc.invalidateQueries({ queryKey: ["library", selectedSlug] }); toast.success("Ideia guardada", { description: "Disponível em A construir para classificar depois." }); setTitle(""); setDescription(""); setIdeaOpen(false); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); } }}>Guardar ideia</Button></>}>
      {!slug && (brands.data?.length ?? 0) > 1 && <Select label="Marca" value={selectedSlug ?? ""} onChange={setIdeaBrand} options={(brands.data ?? []).map((b) => ({ value: b.slug, label: b.name }))} />}
      <Field label="Ideia" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="O que você imaginou para esta marca?" />
      <TextArea label="Contexto e referências" optional value={description} onChange={(e) => setDescription(e.target.value)} />
      {library.isError && <p role="alert" className="e-help error">Não foi possível carregar a biblioteca. Tente novamente.</p>}
    </Drawer>
  </>;
}
