import { ReviewAvailability, slotLabel, useReviewSlots } from "@/components/echo/review-availability";
import { listPickable } from "@/lib/team-data";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Chip, Segmented, Select, LineTabs, TextArea } from "@/components/echo/controls";
import { Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { TaskDrawer } from "@/components/echo/task-drawer";
import { useAccess } from "@/components/echo/session";
import { REVIEW_PHRASES } from "@/lib/workspace-data";
import { daysSince, patchTask, listOpsTasks, registerOutsideApproval, remindClient, submitInternalReview, type OpsTask, type TaskPatch } from "@/lib/ops-data";
import { loadIdentity } from "@/lib/brand-settings-data";

export const Route = createFileRoute("/workspace/avaliacoes")({
  head: () => ({ meta: [{ title: "Avaliações · Workspace · Echo" }, { name: "description", content: "Avaliação interna da equipe e materiais com o cliente." }] }),
  component: Reviews,
});

type Tab = "interna" | "cliente";
const ADJUST = ["Ajustar texto", "Ajustar informação", "Ajustar estratégia", "Ajustar CTA", "Rever briefing", "Rever formato", "Falta informação", "Precisa complementar"];
const FORMAT_OF: Record<string, string> = { carrossel: "carrossel", post: "estatico", peca: "estatico", stories: "stories", video: "stories" };

function Reviews() {
  const qc = useQueryClient();
  const { session } = useAccess();
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("interna");
  const [open, setOpen] = useState<string | null>(null);
  const [outside, setOutside] = useState<OpsTask | null>(null);
  const [mine, setMine] = useState(false);
  const [moving, setMoving] = useState(false);
  useEffect(() => setReady(true), []);
  const q = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["ops-tasks"] }); qc.invalidateQueries({ queryKey: ["task-reviews"] }); };
  if (!ready || q.isLoading) return <div className="stack-lg"><Skeleton h={44} r={14} /><Skeleton h={300} r={22} /></div>;
  if (q.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as avaliações" actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar novamente</Button>} /></div>;
  const all = q.data ?? [];
  const internal = all.filter((t) => t.status === "Avaliação interna").sort((a, b) => (b.reviewPriority ?? 0) - (a.reviewPriority ?? 0) || (a.reviewPosition ?? 0) - (b.reviewPosition ?? 0) || Number(!!b.pinned) - Number(!!a.pinned) || (a.reviewAt ?? "9999").localeCompare(b.reviewAt ?? "9999") || a.since.localeCompare(b.since));
  const external = all.filter((t) => t.status === "Avaliação externa").sort((a, b) => daysSince(b.since) - daysSince(a.since));
  const lead = !!session?.isAdmin;
  const shown = mine ? internal.filter((t) => t.reviewOwnerId === session?.userId || (!t.reviewOwnerId && lead)) : internal;
  // A liderança reordena dentro da mesma prioridade: a fila inteira é renumerada e só o que mudou é gravado.
  const move = async (t: OpsTask, dir: -1 | 1) => {
    const group = internal.filter((x) => (x.reviewPriority ?? 0) === (t.reviewPriority ?? 0));
    const i = group.findIndex((x) => x.id === t.id), j = i + dir;
    if (j < 0 || j >= group.length) return;
    const next = [...group];
    [next[i], next[j]] = [next[j], next[i]];
    setMoving(true);
    try { for (const [k, x] of next.entries()) if ((x.reviewPosition ?? 0) !== k) await patchTask(x.id, { reviewPosition: k }); refresh(); }
    catch { toast.error("Não foi possível reordenar a fila."); } finally { setMoving(false); }
  };

  return (
    <div className="stack-lg">
      <ReviewAvailability />
      <LineTabs<Tab> value={tab} onChange={setTab} items={[{ value: "interna", label: `Avaliação interna · ${internal.length}`, icon: "eye" }, { value: "cliente", label: `Com o cliente · ${external.length}`, icon: "heart" }]} />
      {tab === "interna" && (internal.length === 0
        ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="checkCircle" title="Nada esperando avaliação interna" text="Quando alguém mover uma tarefa para Avaliação interna, ela aparece aqui." /></div>
        : <div className="stack">
          <div className="e-row between wrap" style={{ gap: 8 }}>
            <p className="e-small" style={{ margin: 0 }}>Ordem de avaliação: prioridade primeiro, depois a ordem definida pela liderança.</p>
            <Segmented<"todas" | "minhas"> label="Filtrar a fila" value={mine ? "minhas" : "todas"} onChange={(v) => setMine(v === "minhas")} items={[{ value: "todas", label: "Todas" }, { value: "minhas", label: "Minhas avaliações" }]} />
          </div>
          {shown.length === 0 && <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState compact icon="checkCircle" title="Nada na sua fila" text="Nenhuma tarefa com você como avaliador." /></div>}
          {shown.map((t) => { const group = internal.filter((x) => (x.reviewPriority ?? 0) === (t.reviewPriority ?? 0)); const gi = group.findIndex((x) => x.id === t.id); return (
            <ReviewCard key={t.id} task={t} n={internal.indexOf(t) + 1} lead={lead} onOpen={() => setOpen(t.id)} onDone={refresh}
              onMove={lead && !mine ? { up: gi > 0 ? () => move(t, -1) : undefined, down: gi < group.length - 1 ? () => move(t, 1) : undefined, busy: moving } : undefined} />); })}
        </div>)}
      {tab === "cliente" && (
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
      <TaskDrawer task={all.find((t) => t.id === open) ?? null} onClose={() => setOpen(null)} onChanged={refresh} />
      <OutsideApproval task={outside} onClose={() => setOutside(null)} onDone={refresh} />
    </div>
  );
}

function ReviewCard({ task: t, n, lead, onOpen, onDone, onMove }: { task: OpsTask; n: number; lead: boolean; onOpen: () => void; onDone: () => void; onMove?: { up?: () => void; down?: () => void; busy: boolean } }) {
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const slots = useReviewSlots();
  const save = async (patch: TaskPatch, fail: string) => { try { await patchTask(t.id, patch); onDone(); } catch { toast.error(fail); } };
  const reviewerSlots = (slots.data ?? []).filter((x) => !t.reviewOwnerId || x.user_id === t.reviewOwnerId);
  const reviewer = people.data?.find((p) => p.id === t.reviewOwnerId)?.name;
  const identity = useQuery({ queryKey: ["identity", t.brand.slug], queryFn: () => loadIdentity(t.brand.slug, t.brand.id), staleTime: 60_000 });
  const format = t.likeMaterial ? FORMAT_OF[t.likeMaterial] : null;
  const models = (identity.data?.channels ?? []).filter((c) => c.active).flatMap((c) => c.models.filter((m) => m.status !== "inativo" && (!format || m.format === format)));
  const modelItems = [...new Set(models.flatMap((m) => (m.carousel_required_elements ?? "").split("\n").map((x) => x.trim()).filter(Boolean)))];
  const taskItems = (t.reviewChecklist ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const items = [...taskItems.map((i) => ({ item: i, from: "tarefa" })), ...modelItems.map((i) => ({ item: i, from: "modelo" }))];
  const [checked, setChecked] = useState<string[]>([]);
  const [phrases, setPhrases] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"aprovado" | "ajuste" | null>(null);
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
    <article className="review-card e-glass">
      <header className="e-row" style={{ gap: 10 }}>
        <span className="review-pos tnum" aria-label={`${n}º na fila`}>{n}</span>
        {onMove && <span className="review-move"><Button size="sm" variant="ghost" icon="chevUp" aria-label="Subir na fila" disabled={!onMove.up || onMove.busy} onClick={onMove.up} /><Button size="sm" variant="ghost" icon="chevDown" aria-label="Descer na fila" disabled={!onMove.down || onMove.busy} onClick={onMove.down} /></span>}
        <ClientLogo name={t.brand.name} size="sm" />
        <span className="e-grow" style={{ minWidth: 0 }}><button type="button" className="e-link" onClick={onOpen} style={{ fontSize: 15, fontWeight: 600 }}>{t.title}</button><span className="e-caption" style={{ display: "block" }}>{t.brand.name}{t.frontName ? ` · ${t.frontName}` : ""}{t.owner ? ` · feito por ${t.owner}` : ""}</span></span>
        {t.likeMaterial ? <Badge tone="glass" icon="heart">Envio manual ao Like · {t.likeMaterial}</Badge> : <Badge tone="glass">Conclui ao aprovar</Badge>}
      </header>
      <div className="review-queue-fields">
        {lead
          ? <Select label="Avaliador" value={t.reviewOwnerId ?? ""} options={[{ value: "", label: "Sem avaliador" }, ...(people.data ?? []).filter((p) => !p.id.startsWith("member:")).map((p) => ({ value: p.id, label: p.name }))]} onChange={(value) => save({ reviewOwnerId: value || null }, "Não foi possível atribuir avaliador")} />
          : <div className="e-field"><span className="e-field-label">Avaliador</span><span className="e-small">{reviewer ?? "A liderança distribui"}</span></div>}
        <Select label="Prioridade" value={String(t.reviewPriority ?? 0)} options={[{ value: "0", label: "Normal" }, { value: "1", label: "Alta" }, { value: "2", label: "Urgente" }]} onChange={(value) => save({ reviewPriority: Number(value), reviewPosition: 0 }, "Não foi possível alterar prioridade")} />
        {lead
          ? <Select label="Avaliar em" value={t.reviewAt ?? ""} onChange={(value) => save({ reviewAt: value || null }, "Não foi possível salvar o horário")}
              options={[{ value: "", label: reviewerSlots.length ? "Escolher horário livre" : "Sem horário (registre disponibilidade acima)" }, ...(t.reviewAt && !reviewerSlots.some((x) => x.starts_at === t.reviewAt) ? [{ value: t.reviewAt, label: slotLabel({ starts_at: t.reviewAt, ends_at: t.reviewAt }).replace(/–.*/, "") }] : []), ...reviewerSlots.map((x) => ({ value: x.starts_at, label: `${slotLabel(x)}${t.reviewOwnerId ? "" : ` · ${people.data?.find((p) => p.id === x.user_id)?.name ?? ""}`}` }))]} />
          : <div className="e-field"><span className="e-field-label">Avaliar em</span><span className="e-small">{t.reviewAt ? slotLabel({ starts_at: t.reviewAt, ends_at: t.reviewAt }).replace(/–.*/, "") : "A combinar"}</span></div>}
      </div>
      <div className="review-body">
        <div className="review-preview">
          <span className={`review-frame ${format ?? "estatico"}`}><Icon name="image" /><small>Prévia do material</small></span>
          {(t.attachments ?? []).map((a) => <a key={a.url} className="e-chip" href={a.url} target="_blank" rel="noreferrer"><Icon name="paperclip" size="sm" /> {a.name}</a>)}
          {t.owner && <span className="e-row" style={{ gap: 6 }}><Avatar name={t.owner} size="xs" /><span className="e-caption">{t.owner}</span></span>}
        </div>
        <div className="e-stack" style={{ gap: 12 }}>
          {items.length > 0 && <div className="e-stack" style={{ gap: 4 }}>
            <span className="e-label">Checklist</span>
            {items.map((i) => <Checkbox key={i.item} checked={checked.includes(i.item)} onChange={(v) => setChecked(v ? [...checked, i.item] : checked.filter((x) => x !== i.item))} label={<span>{i.item} <span className="e-caption">· {i.from === "modelo" ? "modelo de peça" : "tarefa"}</span></span>} />)}
          </div>}
          <div className="e-stack" style={{ gap: 6 }}>
            <span className="e-label">Frases rápidas</span>
            <div className="e-row wrap" style={{ gap: 6 }}>{REVIEW_PHRASES.map((p) => <Chip key={p} pressed={phrases.includes(p)} onClick={() => toggle(p)}>{p}</Chip>)}</div>
          </div>
          <TextArea label="Comentário" optional rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
          <div className="e-row" style={{ gap: 8, justifyContent: "flex-end" }}>
            <Button variant="secondary" icon="edit" loading={busy === "ajuste"} disabled={!!busy} onClick={() => decide("ajuste")}>Pedir ajuste</Button>
            <Button icon={t.likeMaterial ? "send" : "check"} loading={busy === "aprovado"} disabled={!!busy} onClick={() => decide("aprovado")}>Aprovar e concluir</Button>
          </div>
        </div>
      </div>
    </article>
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
