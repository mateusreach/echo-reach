import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LoadFailed } from "@/components/echo/blocks";
import { isViewingAsClient, viewingAsClientBrandName } from "@/lib/view-as";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { EchoLayout } from "@/components/echo/layout";
import { Badge, ClientLogo, EmptyState, Skeleton, type Tone } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { useAccess } from "@/components/echo/session";
import { KIND_LABEL, STATUS_LABEL, listItems, listRounds, type ItemStatus } from "@/lib/like-data";
import { listPortfolio } from "@/lib/clients-data";
import { brandModules, myBrands } from "@/lib/reach-data";
import { LineTabs } from "@/components/echo/controls";
import { ClientGrid, ClientSwitcher, PostCalendar, ReviewBoard } from "@/components/echo/like-posts";
import { isActiveClient } from "@/lib/content-calendar-data";
import { useLikeSuspended } from "@/lib/modules";

export const Route = createFileRoute("/like/")({
  head: () => ({ meta: [{ title: "Calendário de posts · Like · Echo" }, { name: "description", content: "Posts de todos os clientes, avaliações e aprovação." }] }),
  component: LikeHome,
});

export const LIKE_TONE: Record<ItemStatus, Tone> = { rascunho: "draft", aguardando: "review", em_revisao: "review", aprovado: "approved", ajustes: "adjust", nova_versao: "doing", reprovado: "late", agendado: "approved", publicado: "done", cancelado: "blocked" };

function LikeHome() {
  const { isTeam } = useAccess();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"calendario" | "avaliacoes">("calendario");
  useEffect(() => setReady(true), []);
  const likeOff = useLikeSuspended();
  // Cliente (ou "ver como cliente") vai direto para a própria caixa de aprovação.
  const asClient = ready && (!isTeam || isViewingAsClient());
  const clientBrands = useQuery({ queryKey: ["like", "client-brands", isTeam], queryFn: async () => isTeam ? (await listPortfolio()).filter((brand) => brand.modules.like && isActiveClient(brand.status)) : (await myBrands()).filter((brand) => brandModules(brand).like), enabled: asClient });
  useEffect(() => { const list = clientBrands.data ?? []; const first = list.find((brand) => brand.name === viewingAsClientBrandName()) ?? list[0]; if (asClient && first) navigate({ to: `/like/${first.slug}` as never, replace: true }); }, [asClient, clientBrands.data, navigate]);
  const likeData = ready && !asClient && tab === "avaliacoes" && !likeOff;
  const rounds = useQuery({ queryKey: ["like-rounds", "all"], queryFn: () => listRounds(), enabled: likeData });
  const items = useQuery({ queryKey: ["like-items", "all"], queryFn: () => listItems(), enabled: likeData });
  if (!ready || asClient) return <EchoLayout env="like" wide demoData eyebrow="Like" title="Calendário de posts"><div className="stack-lg"><Skeleton h={120} r={24} /><Skeleton h={320} r={24} /></div></EchoLayout>;
  const all = items.data ?? [];
  const adjust = all.filter((i) => i.status === "ajustes");
  const openRounds = (rounds.data ?? []).filter((r) => r.status === "aberta" || r.status === "vencida");
  return (
    <EchoLayout env="like" wide demoData eyebrow="Like" title="Calendário de posts"
      titleAside={<div className="e-row wrap" style={{ gap: 8, alignItems: "center" }}><ClientSwitcher />{!likeOff && <Link to={"/like/painel" as never} className="e-btn secondary sm"><Icon name="kanban" size="sm" /> Painel</Link>}</div>}>
      <div className="stack-lg">
        <LineTabs value={tab} onChange={setTab} items={[{ value: "calendario", label: "Calendário de posts", icon: "calendar" }, { value: "avaliacoes", label: "Avaliações", icon: "checks" }]} />
        {tab === "calendario" ? <><ClientGrid /><h2 className="e-h3" style={{ margin: "8px 0 0" }}>Posts de todos os clientes</h2><PostCalendar /></> : (
          <>
            <ReviewBoard />
            {likeOff ? <div className="plan-sent"><Icon name="lock" /> O Like está em ajustes: as rodadas com o cliente voltam a aparecer aqui quando ele for reativado.</div> : <>
              {(rounds.isError || items.isError) && <LoadFailed what="os dados de aprovação" onRetry={() => { rounds.refetch(); items.refetch(); }} />}
              {adjust.length > 0 && (
                <section className="settings-section e-glass">
                  <h2 className="e-h3" style={{ margin: 0 }}>Ajustes pedidos pelo cliente</h2>
                  {adjust.map((i) => (
                    <div key={i.id} className="ops-row" style={{ cursor: "default" }}>
                      <ClientLogo name={i.brandName} size="sm" />
                      <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{i.title}</b><span className="e-caption">{i.brandName} · {KIND_LABEL[i.kind]} · {i.comments.filter((c) => !c.resolvedAt && !c.internal && c.authorKind !== "agency").length} pedidos em aberto</span></span>
                      <Link to={`/like/${i.brandSlug}/enviar?item=${i.id}` as never} className="e-btn primary sm"><Icon name="refresh" size="sm" /> Nova versão</Link>
                    </div>
                  ))}
                </section>
              )}
              <section className="settings-section e-glass">
                <h2 className="e-h3" style={{ margin: 0 }}>Rodadas com o cliente</h2>
                {rounds.isLoading ? <Skeleton h={80} r={16} /> : openRounds.length === 0 ? <EmptyState compact icon="heart" title="Nenhuma rodada aberta" /> : openRounds.map((r) => (
                  <Link key={r.id} to={`/like/${r.brandSlug}/rodada/${r.id}` as never} className="round-row">
                    <ClientLogo name={r.brandName} size="sm" />
                    <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{r.title}</b><span className="e-caption">{r.brandName} · {r.total} {r.total === 1 ? "material" : "materiais"}{r.dueAt ? ` · decidir até ${new Date(r.dueAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}` : ""}</span></span>
                    <span className="e-row wrap" style={{ gap: 4 }}>{Object.entries(r.counts).map(([k, n]) => <Badge key={k} tone={LIKE_TONE[k as ItemStatus]}>{n} {STATUS_LABEL[k as ItemStatus].toLowerCase()}</Badge>)}</span>
                    <Badge tone={r.status === "vencida" ? "late" : "doing"} dot>{r.status === "aberta" ? "Aberta" : "Vencida"}</Badge>
                  </Link>
                ))}
              </section>
            </>}
          </>
        )}
        <Link to="/like/diagnostico" className="e-link" style={{ fontSize: 13 }}><Icon name="sliders" size="sm" /> Diagnóstico do Like</Link>
      </div>
    </EchoLayout>
  );
}
