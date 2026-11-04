import { MyAvailability, TeamAvailability, slotLabel, useReviewSlots } from "@/components/echo/review-availability";
import { freeTimes, nextFreeTime, planDistribution } from "@/lib/review-queue";
import { listPickable } from "@/lib/team-data";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Chip, Select, LineTabs, TextArea } from "@/components/echo/controls";
import { Drawer, Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { StatusMenu, TaskDrawer } from "@/components/echo/task-drawer";
import { ReviewContentView } from "@/components/echo/review-content";
import { useAccess } from "@/components/echo/session";
import { REVIEW_PHRASES } from "@/lib/workspace-data";
import { daysSince, listTaskReviews, patchTask, listOpsTasks, registerOutsideApproval, remindClient, submitInternalReview, taskContext, DONE, type OpsTask, type TaskPatch } from "@/lib/ops-data";
import { loadIdentity } from "@/lib/brand-settings-data";

export const Route = createFileRoute("/workspace/avaliacoes")({
  head: () => ({ meta: [{ title: "Avaliações · Workspace · Echo" }, { name: "description", content: "Avaliação interna da equipe e materiais com o cliente." }] }),
  validateSearch: (s: Record<string, unknown>): { avaliar?: string } => ({ avaliar: typeof s.avaliar === "string" ? s.avaliar : undefined }),
  component: Reviews,
});

/**
 * Avaliações, separadas por papel:
 * - Minhas avaliações: a fila do avaliador, uma peça por vez, na ordem definida pela liderança.
 * - Organizar fila: a liderança distribui (avaliador), prioriza, ordena e agenda; vê a carga e a disponibilidade de cada um.
 * - Com o cliente: o que está no Like aguardando decisão.
 */
type Tab = "quadro" | "minhas" | "organizar" | "cliente";
const ADJUST = ["Ajustar texto", "Ajustar informação", "Ajustar estratégia", "Ajustar CTA", "Rever briefing", "Rever formato", "Falta informação", "Precisa complementar"];
const FORMAT_OF: Record<string, string> = { carrossel: "carrossel", post: "estatico", peca: "estatico", stories: "stories", video: "stories" };
const PRIORITY = [{ value: "0", label: "Normal" }, { value: "1", label: "Alta" }, { value: "2", label: "Urgente" }];
const PRIORITY_TONE: Record<number, "glass" | "review" | "late"> = { 0: "glass", 1: "review", 2: "late" };
const when = (iso: string | null | undefined) => (iso ? slotLabel({ starts_at: iso, ends_at: iso }).replace(/–.*/, "") : null);
const queueSort = (a: OpsTask, b: OpsTask) => (b.reviewPriority ?? 0) - (a.reviewPriority ?? 0) || (a.reviewPosition ?? 0) - (b.reviewPosition ?? 0) || (a.reviewAt ?? "9999").localeCompare(b.reviewAt ?? "9999") || a.since.localeCompare(b.since);

function Reviews() {
  const qc = useQueryClient();
  const { session } = useAccess();
  // Toda a equipe vê e organiza a fila (não só administradores).
  const lead = true;
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const search = Route.useSearch();
  const [reviewing, setReviewing] = useState<string | null>(search.avaliar ?? null);
  const [outside, setOutside] = useState<OpsTask | null>(null);
  useEffect(() => setReady(true), []);
  const q = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: ready, staleTime: 60_000 });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["ops-tasks"] }); qc.invalidateQueries({ queryKey: ["task-reviews"] }); };
  // Aba inicial decidida uma vez, ao abrir: quem tem avaliações marcadas começa nelas; senão, no quadro.
  useEffect(() => {
    if (tab !== null || !q.data) return;
    setTab("quadro");
  }, [q.data, tab, session?.userId]);
  if (!ready || q.isLoading) return <div className="stack-lg"><Skeleton h={44} r={14} /><Skeleton h={300} r={22} /></div>;
  if (q.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as avaliações" actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar novamente</Button>} /></div>;
  const all = q.data ?? [];
  const internal = all.filter((t) => t.status === "Avaliação interna").sort(queueSort);
  const external = all.filter((t) => t.status === "Avaliação externa").sort((a, b) => daysSince(b.since) - daysSince(a.since));
  const mine = session?.userId ? internal.filter((t) => t.reviewOwnerId === session.userId) : [];
  const current: Tab = tab ?? "quadro";
  const reviewTask = internal.find((t) => t.id === reviewing) ?? null;

  return (
    <div className="stack-lg">
      <LineTabs<Tab> value={current} onChange={setTab} items={[
        { value: "quadro", label: "Quadro", icon: "kanban", count: internal.length },
        ...(mine.length || current === "minhas" ? [{ value: "minhas" as const, label: "Agendadas comigo", icon: "eye" as const, count: mine.length }] : []),
        ...(lead ? [{ value: "organizar" as const, label: "Organizar fila", icon: "list" as const, count: internal.length }] : []),
        { value: "cliente", label: "Com o cliente", icon: "heart", count: external.length },
      ]} />

      {current === "quadro" && <p className="e-small" style={{ margin: 0, display: "flex", gap: 6, alignItems: "center" }}><Icon name="users" size="sm" /> Tudo o que a equipe envia para avaliação interna aparece aqui para todos. Qualquer pessoa pode abrir e avaliar, mesmo sem estar escalada e sem criar outro card.</p>}
      {current === "quadro" && <ReviewBoard all={all} people={(people.data ?? []).filter((p) => !p.id.startsWith("member:"))} onOpen={setOpen} onReview={setReviewing} onChanged={refresh} />}
      {current === "minhas" && <MyQueue tasks={mine} all={internal} onReview={setReviewing} onOpen={setOpen} />}
      {current === "organizar" && lead && <OrganizeQueue tasks={internal} people={(people.data ?? []).filter((p) => !p.id.startsWith("member:"))} onOpen={setOpen} onReview={setReviewing} onChanged={refresh} />}
      {current === "cliente" && (
        <div className="stack">
          <p className="e-small" style={{ margin: 0 }}><Icon name="lock" size="sm" /> A decisão é do cliente, no Like. Aqui a equipe acompanha e lembra quem precisa decidir.</p>
          {external.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="heart" title="Nada com o cliente agora" /></div> : external.map((t) => (
            <div key={t.id} className="ops-row" role="button" tabIndex={0} onClick={() => setOpen(t.id)} onKeyDown={(e) => e.key === "Enter" && setOpen(t.id)}>
              <ClientLogo name={t.brand.name} size="sm" />
              <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><span className="e-caption">{t.brand.name}{t.frontName ? ` · ${t.frontName}` : ""} · no Like: aguardando decisão</span></span>
              <Badge tone={daysSince(t.since) >= 2 ? "late" : "review"}>há {daysSince(t.since)} {daysSince(t.since) === 1 ? "dia" : "dias"}</Badge>
              <span className="e-row" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
                <Button size="sm" variant={t.remindedAt ? "ghost" : "secondary"} icon={t.remindedAt ? "check" : "bell"} disabled={!!t.remindedAt} onClick={async () => { try { await remindClient(t); toast.success("Notificação registrada no Like", { description: t.brand.name }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível lembrar o cliente."); } }}>{t.remindedAt ? "Lembrado" : "Lembrar cliente"}</Button>
                {session?.isAdmin && <Button size="sm" variant="ghost" icon="more" aria-label="Registrar aprovação por outro canal" title="Registrar aprovação por outro canal" onClick={() => setOutside(t)} />}
              </span>
            </div>
          ))}
        </div>
      )}
      <ReviewDrawer task={reviewTask} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); refresh(); }} onOpen={() => reviewTask && setOpen(reviewTask.id)} />
      <TaskDrawer task={all.find((t) => t.id === open) ?? null} onClose={() => setOpen(null)} onChanged={refresh} />
      <OutsideApproval task={outside} onClose={() => setOutside(null)} onDone={refresh} />
    </div>
  );
}

// ----- Quadro: o caminho de cada peça, para toda a equipe ----------------------------------------

function ReviewBoard({ all, people, onOpen, onReview, onChanged }: { all: OpsTask[]; people: { id: string; name: string }[]; onOpen: (id: string) => void; onReview: (id: string) => void; onChanged: () => void }) {
  const slots = useReviewSlots();
  const nameOf = (id: string | null | undefined) => people.find((p) => p.id === id)?.name;
  const internal = all.filter((t) => t.status === "Avaliação interna").sort(queueSort);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const cols: { key: string; title: string; hint: string; tone: string; items: OpsTask[] }[] = [
    { key: "organizar", title: "A organizar", hint: "Sem avaliador ou sem horário", tone: "var(--warn, #d97706)", items: internal.filter((t) => !t.reviewOwnerId || !t.reviewAt) },
    { key: "agendadas", title: "Agendadas", hint: "Na ordem do horário", tone: "var(--review-ink, #7c3aed)", items: internal.filter((t) => t.reviewOwnerId && t.reviewAt).sort((a, b) => (a.reviewAt ?? "").localeCompare(b.reviewAt ?? "")) },
    { key: "ajuste", title: "Em ajuste", hint: "Voltou para a equipe", tone: "var(--danger, #dc2626)", items: all.filter((t) => t.status === "Ajuste" && !!t.reviewOwnerId) },
    { key: "aprovadas", title: "Aprovadas", hint: "Últimos 7 dias", tone: "var(--ok, #16a34a)", items: all.filter((t) => t.status === DONE && !!t.reviewOwnerId && (t.completedAt ?? "").slice(0, 10) >= weekAgo).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")) },
  ];
  const assign = async (t: OpsTask, reviewerId: string) => {
    const free = reviewerId ? nextFreeTime(reviewerId, slots.data ?? [], internal.filter((x) => x.id !== t.id)) : null;
    try { await patchTask(t.id, { reviewOwnerId: reviewerId || null, reviewAt: free?.at ?? null }); toast.success(reviewerId ? `Com ${nameOf(reviewerId)}${free ? ` · ${when(free.at)}` : " · sem horário livre"}` : "Avaliador removido", { description: t.title }); onChanged(); }
    catch { toast.error("Não foi possível atribuir avaliador"); }
  };
  const lastAdjust = (t: OpsTask) => (t.note ?? "").split("\n").reverse().find((l) => l.startsWith("Ajuste pedido:"))?.replace("Ajuste pedido:", "").trim();
  return (
    <div className="rb-board" role="list" aria-label="Quadro de avaliações">
      {cols.map((c) => (
        <section key={c.key} className="rb-col" role="listitem" aria-label={c.title} style={{ ["--c" as string]: c.tone }}>
          <header><i /><b>{c.title}</b><span className="e-badge glass tnum">{c.items.length}</span><small>{c.hint}</small></header>
          <div className="rb-cards">
            {c.items.length === 0 && <span className="rb-empty">Nada aqui</span>}
            {c.items.map((t) => (
              <article key={t.id} className="rb-card e-glass">
                <button type="button" className="rb-card-main" onClick={() => onOpen(t.id)}>
                  <span className="e-row" style={{ gap: 8, minWidth: 0 }}><ClientLogo name={t.brand.name} size="sm" /><span style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><small className="e-caption rb-context">{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}</small></span></span>
                </button>
                <div className="rb-meta">
                  {t.owner && <span title="Responsável pela peça"><Avatar name={t.owner} size="xs" />{t.owner.split(" ")[0]}</span>}
                  {t.reviewOwnerId && <span title="Avaliador"><Icon name="eye" size="sm" />{nameOf(t.reviewOwnerId)?.split(" ")[0] ?? "Avaliador"}</span>}
                  {c.key === "agendadas" && t.reviewAt && <span className="rb-when"><Icon name="clock" size="sm" />{when(t.reviewAt)}</span>}
                  {(t.reviewPriority ?? 0) > 0 && <Badge tone={PRIORITY_TONE[t.reviewPriority ?? 0]}>{PRIORITY[t.reviewPriority ?? 0].label}</Badge>}
                  {!(t.attachments?.length) && !t.reviewText && c.key !== "aprovadas" && c.key !== "ajuste" && <span className="rb-warn" title="Sem material anexado"><Icon name="alert" size="sm" />sem material</span>}
                </div>
                {c.key === "ajuste" && lastAdjust(t) && <p className="rb-adjust">{lastAdjust(t)}</p>}
                {c.key === "organizar" && <Select aria-label="Avaliador" value={t.reviewOwnerId ?? ""} onChange={(v) => assign(t, v)} options={[{ value: "", label: "Escolher avaliador" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} icon="user" />}
                {(c.key === "organizar" || c.key === "agendadas") && <Button size="sm" variant={c.key === "agendadas" ? "primary" : "secondary"} icon="eye" onClick={() => onReview(t.id)}>Avaliar</Button>}
                {c.key === "ajuste" && <span className="rb-actions"><StatusMenu task={t} onChanged={onChanged} /></span>}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ----- Avaliador: a minha fila ---------------------------------------------------------------

function MyQueue({ tasks, all, onReview, onOpen }: { tasks: OpsTask[]; all: OpsTask[]; onReview: (id: string) => void; onOpen: (id: string) => void }) {
  const unassigned = all.filter((t) => !t.reviewOwnerId).length;
  const scheduled = (t: OpsTask) => when(t.reviewAt);
  return (
    <div className="review-layout">
      <div className="stack">
        {tasks.length === 0
          ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="checkCircle" title="Nada para você avaliar" text={unassigned ? `${unassigned} ${unassigned === 1 ? "material aguarda" : "materiais aguardam"} a liderança definir o avaliador.` : "Quando a liderança atribuir um material a você, ele aparece aqui na ordem de avaliação."} /></div>
          : <>
            <p className="e-small" style={{ margin: 0 }}>Na ordem definida pela liderança. Abra um por vez, avalie e siga para o próximo.</p>
            <ol className="rq-list">
              {tasks.map((t, i) => (
                <li key={t.id} className={`rq-row e-glass${i === 0 ? " next" : ""}`}>
                  <span className="review-pos tnum">{i + 1}</span>
                  <ClientLogo name={t.brand.name} size="sm" />
                  <span className="e-grow" style={{ minWidth: 0 }}>
                    <b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b>
                    <span className="e-caption e-ellipsis" style={{ display: "block" }}>{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}{t.owner ? ` · feito por ${t.owner}` : ""}{t.reviewAt ? ` · avaliar ${scheduled(t)}` : " · sem horário marcado"}</span>
                  </span>
                  {(t.reviewPriority ?? 0) > 0 && <Badge tone={PRIORITY_TONE[t.reviewPriority ?? 0]}>{PRIORITY[t.reviewPriority ?? 0].label}</Badge>}
                  <Button size="sm" variant="ghost" icon="info" aria-label={`Detalhes de ${t.title}`} onClick={() => onOpen(t.id)} />
                  <Button size="sm" variant={i === 0 ? "primary" : "secondary"} icon="eye" onClick={() => onReview(t.id)}>Avaliar</Button>
                </li>
              ))}
            </ol>
          </>}
      </div>
      <aside className="stack"><MyAvailability /></aside>
    </div>
  );
}

// ----- Liderança: organizar a fila --------------------------------------------------------------

function OrganizeQueue({ tasks, people, onOpen, onReview, onChanged }: { tasks: OpsTask[]; people: { id: string; name: string }[]; onOpen: (id: string) => void; onReview: (id: string) => void; onChanged: () => void }) {
  const slots = useReviewSlots();
  const [moving, setMoving] = useState(false);
  const [filter, setFilter] = useState<string>("todas");
  const [plan, setPlan] = useState<ReturnType<typeof planDistribution> | null>(null);
  const [applying, setApplying] = useState(false);
  const all = slots.data ?? [];
  const nameOf = (id: string | null | undefined) => people.find((p) => p.id === id)?.name;
  const save = async (t: OpsTask, patch: TaskPatch, fail: string, ok?: string) => { try { await patchTask(t.id, patch); if (ok) toast.success(ok, { description: t.title }); onChanged(); } catch { toast.error(fail); } };
  // Ao escolher o avaliador, a peça já vai para o próximo horário livre dele.
  const assign = (t: OpsTask, reviewerId: string) => {
    if (!reviewerId) return save(t, { reviewOwnerId: null, reviewAt: null }, "Não foi possível tirar o avaliador");
    const free = nextFreeTime(reviewerId, all, tasks.filter((x) => x.id !== t.id));
    return save(t, { reviewOwnerId: reviewerId, reviewAt: free?.at ?? null }, "Não foi possível atribuir avaliador",
      free ? `Com ${nameOf(reviewerId)} · ${when(free.at)}` : `Com ${nameOf(reviewerId)} · sem horário livre (peça para marcar disponibilidade)`);
  };
  // Reordena dentro da mesma prioridade: a fila é renumerada e só o que mudou é gravado.
  const move = async (t: OpsTask, dir: -1 | 1) => {
    const group = tasks.filter((x) => (x.reviewPriority ?? 0) === (t.reviewPriority ?? 0));
    const i = group.findIndex((x) => x.id === t.id), j = i + dir;
    if (j < 0 || j >= group.length) return;
    const next = [...group]; [next[i], next[j]] = [next[j], next[i]];
    setMoving(true);
    try { for (const [k, x] of next.entries()) if ((x.reviewPosition ?? 0) !== k) await patchTask(x.id, { reviewPosition: k }); onChanged(); }
    catch { toast.error("Não foi possível reordenar a fila."); } finally { setMoving(false); }
  };
  const reviewers = [...new Set(all.map((s) => s.user_id))];
  const unassigned = tasks.filter((t) => !t.reviewOwnerId);
  const loadBy = people.map((p) => ({ ...p, count: tasks.filter((t) => t.reviewOwnerId === p.id).length, next: nextFreeTime(p.id, all, tasks) })).filter((p) => p.count || all.some((s) => s.user_id === p.id));
  const shown = filter === "todas" ? tasks : filter === "sem" ? unassigned : tasks.filter((t) => t.reviewOwnerId === filter);
  const apply = async () => {
    if (!plan) return;
    setApplying(true);
    try { for (const p of plan) await patchTask(p.taskId, { reviewOwnerId: p.reviewerId, reviewAt: p.at }); toast.success(`${plan.length} ${plan.length === 1 ? "avaliação distribuída" : "avaliações distribuídas"}`); setPlan(null); onChanged(); }
    catch { toast.error("Não foi possível distribuir. Parte pode ter sido salva; confira a fila."); onChanged(); } finally { setApplying(false); }
  };

  return (
    <div className="review-layout">
      <div className="stack">
        <div className="oq-toolbar">
          <Select aria-label="Mostrar" value={filter} onChange={setFilter} icon="user" options={[{ value: "todas", label: `Toda a fila (${tasks.length})` }, { value: "sem", label: `Sem avaliador (${unassigned.length})` }, ...people.filter((p) => tasks.some((t) => t.reviewOwnerId === p.id)).map((p) => ({ value: p.id, label: `${p.name} (${tasks.filter((t) => t.reviewOwnerId === p.id).length})` }))]} />
          <Button variant="secondary" icon="sparkle" disabled={!tasks.some((t) => !t.reviewOwnerId || !t.reviewAt)} onClick={() => { const p = planDistribution(tasks, reviewers, all); if (!p.length) { toast.error(reviewers.length ? "Os avaliadores não têm horário livre. Peça para marcarem disponibilidade." : "Nenhum avaliador marcou horários ainda."); return; } setPlan(p); }}>Distribuir e agendar</Button>
        </div>
        <p className="e-caption" style={{ margin: 0 }}>Prioridade primeiro; dentro dela, a ordem das setas. Ao escolher o avaliador, a peça vai para o próximo horário livre dele, que entra na agenda dele.</p>
        {shown.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState compact icon="checkCircle" title={tasks.length ? "Nada neste filtro" : "Fila vazia"} text={tasks.length ? undefined : "Quando alguém mover uma tarefa para Avaliação interna, ela aparece aqui."} /></div> : (
          <ol className="oq-list">
            {shown.map((t) => {
              const group = tasks.filter((x) => (x.reviewPriority ?? 0) === (t.reviewPriority ?? 0));
              const gi = group.findIndex((x) => x.id === t.id);
              const open = t.reviewOwnerId ? freeTimes(t.reviewOwnerId, all, tasks.filter((x) => x.id !== t.id)).slice(0, 30) : [];
              return (
                <li key={t.id} className={`oq-row e-glass${t.reviewOwnerId ? "" : " unassigned"}`}>
                  <div className="oq-top">
                    <span className="review-pos tnum">{tasks.indexOf(t) + 1}</span>
                    <span className="review-move">
                      <Button size="sm" variant="ghost" icon="chevUp" aria-label="Subir na fila" disabled={gi <= 0 || moving || filter !== "todas"} onClick={() => move(t, -1)} />
                      <Button size="sm" variant="ghost" icon="chevDown" aria-label="Descer na fila" disabled={gi >= group.length - 1 || moving || filter !== "todas"} onClick={() => move(t, 1)} />
                    </span>
                    <button type="button" className="oq-main" onClick={() => onOpen(t.id)}>
                      <ClientLogo name={t.brand.name} size="sm" />
                      <span style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><span className="e-caption e-ellipsis" style={{ display: "block" }}>{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}{t.owner ? ` · feito por ${t.owner}` : ""} · na fila há {daysSince(t.since)} {daysSince(t.since) === 1 ? "dia" : "dias"}</span></span>
                    </button>
                    {(t.reviewPriority ?? 0) > 0 && <Badge tone={PRIORITY_TONE[t.reviewPriority ?? 0]}>{PRIORITY[t.reviewPriority ?? 0].label}</Badge>}
                    <Button size="sm" variant="ghost" icon="eye" onClick={() => onReview(t.id)}>Avaliar</Button>
                  </div>
                  <div className="oq-fields">
                    <Select label="Avaliador" value={t.reviewOwnerId ?? ""} onChange={(v) => assign(t, v)} options={[{ value: "", label: "Sem avaliador" }, ...people.map((p) => ({ value: p.id, label: `${p.name}${all.some((s) => s.user_id === p.id) ? "" : " · sem horários"}` }))]} />
                    <Select label="Prioridade" value={String(t.reviewPriority ?? 0)} onChange={(v) => save(t, { reviewPriority: Number(v), reviewPosition: 0 }, "Não foi possível alterar prioridade")} options={PRIORITY} />
                    <Select label="Quando" value={t.reviewAt ?? ""} disabled={!t.reviewOwnerId} onChange={(v) => save(t, { reviewAt: v || null }, "Não foi possível salvar o horário")}
                      placeholder={t.reviewOwnerId ? "Sem horário" : "Escolha o avaliador"}
                      options={[{ value: "", label: "A combinar" }, ...(t.reviewAt ? [{ value: t.reviewAt, label: when(t.reviewAt)! }] : []), ...open.filter((f) => f.at !== t.reviewAt).map((f) => ({ value: f.at, label: when(f.at)! }))]} />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <aside className="stack">
        <section className="settings-section e-glass oq-load">
          <h3 className="e-h4" style={{ margin: 0 }}>Carga dos avaliadores</h3>
          {unassigned.length > 0 && <button type="button" className={`oq-load-row warn${filter === "sem" ? " on" : ""}`} onClick={() => setFilter(filter === "sem" ? "todas" : "sem")}><Icon name="alert" size="sm" /><span className="e-grow">Sem avaliador</span><b className="tnum">{unassigned.length}</b></button>}
          {loadBy.length === 0 ? <span className="e-caption">Ninguém com avaliações ou horários ainda.</span> : loadBy.map((p) => (
            <button key={p.id} type="button" className={`oq-load-row${filter === p.id ? " on" : ""}`} onClick={() => setFilter(filter === p.id ? "todas" : p.id)}>
              <Avatar name={p.name} size="xs" />
              <span className="e-grow" style={{ minWidth: 0 }}><span className="e-ellipsis" style={{ display: "block" }}>{p.name}</span><span className="e-caption">{p.next ? `próximo livre: ${when(p.next.at)}` : "sem horário livre"}</span></span>
              <b className="tnum">{p.count}</b>
            </button>
          ))}
        </section>
        <TeamAvailability />
      </aside>

      <Modal open={!!plan} onClose={() => !applying && setPlan(null)} title="Distribuir e agendar avaliações" sub="Pelo horário livre mais cedo e pela menor carga"
        footer={<><Button variant="secondary" disabled={applying} onClick={() => setPlan(null)}>Cancelar</Button><Button icon="check" loading={applying} onClick={apply}>Aplicar</Button></>}>
        <ul className="oq-plan">{(plan ?? []).map((p) => { const t = tasks.find((x) => x.id === p.taskId); return <li key={p.taskId}><b>{t?.title}</b><span className="e-caption">{t?.brand.name}</span><span>→ {nameOf(p.reviewerId)} · {when(p.at)}</span></li>; })}</ul>
        {tasks.filter((t) => !t.reviewOwnerId || !t.reviewAt).length > (plan?.length ?? 0) && <p className="e-caption" style={{ margin: "8px 0 0" }}>{tasks.filter((t) => !t.reviewOwnerId || !t.reviewAt).length - (plan?.length ?? 0)} ficam como estão por falta de horário livre.</p>}
      </Modal>
    </div>
  );
}

// ----- Avaliar uma peça ----------------------------------------------------------------------

function ReviewDrawer({ task: t, onClose, onDone, onOpen }: { task: OpsTask | null; onClose: () => void; onDone: () => void; onOpen: () => void }) {
  const identity = useQuery({ queryKey: ["identity", t?.brand.slug], queryFn: () => loadIdentity(t!.brand.slug, t!.brand.id), staleTime: 60_000, enabled: !!t });
  const [checked, setChecked] = useState<string[]>([]);
  const [phrases, setPhrases] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"aprovado" | "ajuste" | null>(null);
  const history = useQuery({ queryKey: ["task-reviews", t?.id], queryFn: () => listTaskReviews(t!.id), enabled: !!t });
  useEffect(() => { setChecked([]); setPhrases([]); setComment(""); }, [t?.id]);
  if (!t) return <Drawer open={false} onClose={onClose} title="" />;
  const format = t.likeMaterial ? FORMAT_OF[t.likeMaterial] : null;
  const models = (identity.data?.channels ?? []).filter((c) => c.active).flatMap((c) => c.models.filter((m) => m.status !== "inativo" && (!format || m.format === format)));
  const modelItems = [...new Set(models.flatMap((m) => (m.carousel_required_elements ?? "").split("\n").map((x) => x.trim()).filter(Boolean)))];
  const taskItems = (t.reviewChecklist ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const items = [...taskItems.map((i) => ({ item: i, from: "tarefa" })), ...modelItems.map((i) => ({ item: i, from: "modelo" }))];
  const toggle = (p: string) => setPhrases((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
  const decide = async (decision: "aprovado" | "ajuste") => {
    if (decision === "ajuste" && !phrases.some((p) => ADJUST.includes(p)) && !comment.trim()) { toast.error("Diga o que ajustar: escolha uma frase ou escreva um comentário."); return; }
    setBusy(decision);
    try {
      await submitInternalReview(t, { decision, phrases, comment, checklist: items.map((i) => ({ item: i.item, ok: checked.includes(i.item) })) });
      toast.success(decision === "ajuste" ? "Ajuste pedido" : "Aprovado e concluído", { description: t.title });
      onDone();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível registrar."); } finally { setBusy(null); }
  };
  return (
    <Drawer open={!!t} onClose={onClose} eyebrow={`Avaliação interna · ${t.brand.name}${taskContext(t) ? ` · ${taskContext(t)}` : ""}`} title={t.title}
      footer={<><Button variant="secondary" icon="edit" loading={busy === "ajuste"} disabled={!!busy} onClick={() => decide("ajuste")}>Pedir ajuste</Button><Button icon="check" loading={busy === "aprovado"} disabled={!!busy} onClick={() => decide("aprovado")}>Aprovar e concluir</Button></>}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="e-row wrap" style={{ gap: 6 }}>
          {t.owner && <Badge tone="glass" icon="user">Feito por {t.owner}</Badge>}
          {(t.reviewPriority ?? 0) > 0 && <Badge tone={PRIORITY_TONE[t.reviewPriority ?? 0]}>{PRIORITY[t.reviewPriority ?? 0].label}</Badge>}
          {t.likeMaterial ? <Badge tone="glass" icon="heart">Envio ao Like é manual · {t.likeMaterial}</Badge> : <Badge tone="glass">Conclui ao aprovar</Badge>}
          <button type="button" className="e-link" onClick={onOpen}>Abrir tarefa</button>
        </div>
        {t.note && <div className="review-note"><span className="e-label">Observações da equipe</span><p className="e-small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.note}</p></div>}
        <div className="e-stack" style={{ gap: 6 }}>
          <span className="e-label">Conteúdo para avaliar</span>
          <ReviewContentView attachments={t.attachments} text={t.reviewText} />
        </div>
        {(history.data ?? []).length > 0 && <div className="e-stack" style={{ gap: 6 }}>
          <span className="e-label">Passo a passo</span>
          <ol className="rv-history">{(history.data ?? []).slice().reverse().map((r) => (
            <li key={r.id} className={r.decision}>
              <b>{r.decision === "aprovado" ? "Aprovado" : "Ajuste pedido"}{r.scope !== "interna" ? " (cliente)" : ""}</b>
              <span className="e-caption">{new Date(r.at).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}{r.reviewer ? ` · ${r.reviewer}` : ""}</span>
              {(r.phrases.length > 0 || r.comment) && <span className="e-small">{[...r.phrases, r.comment].filter(Boolean).join(" · ")}</span>}
            </li>
          ))}<li className="now"><b>Agora</b><span className="e-caption">nova versão para avaliar</span></li></ol>
        </div>}
        {items.length > 0 && <div className="e-stack" style={{ gap: 4 }}>
          <span className="e-label">Checklist</span>
          {items.map((i) => <Checkbox key={i.item} checked={checked.includes(i.item)} onChange={(v) => setChecked(v ? [...checked, i.item] : checked.filter((x) => x !== i.item))} label={<span>{i.item} <span className="e-caption">· {i.from === "modelo" ? "modelo de peça" : "tarefa"}</span></span>} />)}
        </div>}
        <div className="e-stack" style={{ gap: 6 }}>
          <span className="e-label">Frases rápidas</span>
          <div className="e-row wrap" style={{ gap: 6 }}>{REVIEW_PHRASES.map((p) => <Chip key={p} pressed={phrases.includes(p)} onClick={() => toggle(p)}>{p}</Chip>)}</div>
        </div>
        <TextArea label="Comentário" optional rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
    </Drawer>
  );
}

function OutsideApproval({ task, onClose, onDone }: { task: OpsTask | null; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(""), [task?.id]);
  return (
    <Modal open={!!task} onClose={onClose} icon="alert" tone="soft" title="Aprovado por outro canal?" sub={task?.title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button loading={busy} disabled={text.trim().length < 10} onClick={async () => { if (!task) return; setBusy(true); try { await registerOutsideApproval(task, text); toast.success("Aprovação registrada com justificativa"); onDone(); onClose(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível registrar."); } finally { setBusy(false); } }}>Registrar e concluir</Button></>}>
      <p className="e-small" style={{ margin: "0 0 10px" }}>Use só quando o cliente aprovou fora do Echo (por exemplo, em uma reunião). O registro fica no histórico, com o seu nome.</p>
      <TextArea label="Justificativa" rows={3} value={text} autoFocus help="Como, quando e com quem foi a aprovação." onChange={(e) => setText(e.target.value)} />
    </Modal>
  );
}
