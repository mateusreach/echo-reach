import { MATERIAL_TYPES } from "@/lib/settings-data";
// ---------------------------------------------------------------------------
// Echo · Tarefa do Workspace em Drawer (abre sem sair da página)
// ---------------------------------------------------------------------------
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLikeSuspended } from "@/lib/modules";
import { Badge, Button } from "./primitives";
import { Checkbox, Chip, Field, Menu, Select, Switch, TextArea, Tooltip } from "./controls";
import { Drawer, Modal } from "./overlays";
import { loadClientWorkflow } from "@/lib/client-workflow-data";
import { ReviewContentEditor, ReviewContentView, type ReviewContent } from "./review-content";
import { Icon } from "./icon";
import { PinnedClientNotes } from "./client-notes";
import { WORK_TONE } from "./blocks";
import { WORK_STATUSES, type WorkStatus } from "@/lib/workspace-data";
import { daysSince, isLateTask, listTaskReviews, patchTask, setTaskStatus, type OpsTask, type TaskPatch, taskContext } from "@/lib/ops-data";
import { listPickable } from "@/lib/team-data";
import { BookingNote, TaskReviewAgenda, useActiveBooking } from "./review-agenda";

export function StatusMenu({ task, onChanged, size = "sm" }: { task: OpsTask; onChanged: () => void; size?: "sm" | "md" }) {
  const likeOff = useLikeSuspended();
  const [confirmReview, setConfirmReview] = useState(false);
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [priority, setPriority] = useState("0");
  const [content, setContent] = useState<ReviewContent>({ attachments: [], text: "" });
  const hasContent = content.attachments.length > 0 || !!content.text.trim();
  const checks = ["Conferi o material", "A equipe está de acordo", "As observações explicam claramente o que deve ser avaliado"];
  const workflow = useQuery({ queryKey: ["client-workflow", task.brand.id], queryFn: () => loadClientWorkflow(task.brand.id), enabled: confirmReview });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: confirmReview, staleTime: 60_000 });
  const booked = !!useActiveBooking(task.id);
  const reviewer = people.data?.find((p) => p.id === (task.reviewOwnerId ?? workflow.data?.reviewer_id))?.name;
  return (
    <><Menu align="right" trigger={({ toggle }) => (
      <button type="button" className={`status-trigger ${size}`} onClick={(e) => { e.stopPropagation(); toggle(); }} aria-label={`Etapa: ${task.status}. Mudar etapa`}>
        <Badge tone={WORK_TONE[task.status] ?? "todo"} dot>{task.status}</Badge><Icon name="chevDown" size="sm" />
      </button>
    )} items={[
      { title: "Mover para" },
      ...WORK_STATUSES.map((s) => {
        const toExternal = likeOff && s === "Avaliação externa" && task.status !== s;
        const label = toExternal ? "Avaliação externa · Like em ajustes" : s;
        return { label, icon: s === task.status ? ("check" as const) : toExternal ? ("lock" as const) : undefined, disabled: s === task.status || toExternal, onSelect: async () => {
          if (s === "Avaliação interna") { setConfirmed([]); setPriority(String(task.reviewPriority ?? 0)); setContent({ attachments: task.attachments ?? [], text: task.reviewText ?? "" }); setConfirmReview(true); return; }
          try { await setTaskStatus(task.id, s as WorkStatus, { from: task.status }); toast.success(`Movida para ${s}`, { description: task.title }); onChanged(); }
          catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível mudar a etapa."); }
        } };
      }),
    ]} />
    <Modal open={confirmReview} onClose={() => { if (!sending) setConfirmReview(false); }} title="Enviar para avaliação interna" sub={task.title}
      footer={<><Button variant="secondary" disabled={sending} onClick={() => setConfirmReview(false)}>Voltar e ajustar</Button><Button loading={sending} disabled={sending || confirmed.length !== checks.length || !hasContent} onClick={async () => {
        setSending(true);
        try { await patchTask(task.id, { attachments: content.attachments, reviewText: content.text.trim() || null }); await setTaskStatus(task.id, "Avaliação interna", { from: task.status }); if (Number(priority) !== (task.reviewPriority ?? 0)) await patchTask(task.id, { reviewPriority: Number(priority) }); setConfirmReview(false); toast.success("Enviada para avaliação interna", { description: reviewer ? `Avaliação com ${reviewer}` : "A liderança distribui na fila de Avaliações" }); onChanged(); }
        catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível enviar"); } finally { setSending(false); }
      }}>Confirmar e enviar</Button></>}>
      <div className="stack" style={{ gap: 14 }}>
        {taskContext(task) && <span className="e-caption">{task.brand.name} · {taskContext(task)}{task.owner ? ` · ${task.owner}` : ""}</span>}
        <ReviewContentEditor taskId={task.id} value={content} onChange={setContent} />
        {!hasContent && <span className="e-caption" role="status" style={{ color: "var(--warn)" }}>Anexe o material ou escreva o texto: é o que o avaliador vai ver.</span>}
        <p className="e-small" style={{ margin: 0 }}>Antes de enviar, confirme:</p>
        <div className="stack" style={{ gap: 8 }}>{checks.map((label) => <Checkbox key={label} label={label} checked={confirmed.includes(label)} onChange={(v) => setConfirmed((current) => v ? [...current, label] : current.filter((x) => x !== label))} />)}</div>
        <Select label="Prioridade na fila" value={priority} onChange={setPriority} options={[{ value: "0", label: "Normal" }, { value: "1", label: "Alta" }, { value: "2", label: "Urgente" }]} />
        <BookingNote task={task} />
        {!booked && <span className="e-caption">{workflow.isLoading ? "Verificando o avaliador…" : reviewer ? <>Vai para <b>{reviewer}</b>, avaliador(a) configurado(a) para {task.brand.name}.</> : "Sem avaliador definido para este cliente: a tarefa entra na fila de Avaliações e a liderança distribui."}</span>}
      </div>
    </Modal></>
  );
}

export function TaskDrawer({ task, onClose, onChanged }: { task: OpsTask | null; onClose: () => void; onChanged: () => void }) {
  // Hooks must run even while the drawer has no selected task.
  const likeOff = useLikeSuspended();
  type Draft = { attachments: { name: string; url: string }[]; clientVisible: boolean; likeMaterial: string; title: string; sector: string; owner: string; due: string; note: string; time: string; location: string; urgency: string; highlighted: boolean; pinned: boolean; requiresReview: boolean; reviewChecklist: string; reviewText: string; coOwners: string[] };
  const [d, setD] = useState<Draft | null>(null);
  const [more, setMore] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [last, setLast] = useState<OpsTask | null>(null);
  const [saving, setSaving] = useState(false);
  if (task && task !== last) setLast(task);
  const t = task ?? last;
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const reviews = useQuery({ queryKey: ["task-reviews", t?.id, t?.status], queryFn: () => listTaskReviews(t!.id), enabled: !!task, staleTime: 30_000 });
  const draftOf = (x: OpsTask): Draft => ({ attachments: x.attachments ?? [], clientVisible: !!x.clientVisible, likeMaterial: x.likeMaterial ?? "", title: x.title, sector: x.sector ?? "", owner: x.owner ?? "", due: x.due ?? "", note: x.note ?? "", time: x.time ?? "", location: x.location ?? "", urgency: x.urgency ?? "", highlighted: !!x.highlighted, pinned: !!x.pinned, requiresReview: !!x.requiresReview, reviewChecklist: x.reviewChecklist ?? "", reviewText: x.reviewText ?? "", coOwners: x.coOwnerIds ?? [] });
  useEffect(() => { if (task) { setD(draftOf(task)); setMore(!!(task.time || task.location || task.requiresReview)); setChecked([]); } }, [task?.id]);
  if (!t || !d) return <Drawer open={false} onClose={onClose} title="" />;
  const dirty = !!task && JSON.stringify(d) !== JSON.stringify(draftOf(task));
  const checklist = d.reviewChecklist.split("\n").map((x) => x.trim()).filter(Boolean);
  const canSendLike = !likeOff && !!t.likeMaterial && ["Avaliação interna", "Ajuste", "Aguardando retorno externo", "Concluído"].includes(t.status);
  const idx = WORK_STATUSES.indexOf(t.status);
  const owners = [...new Set([...(people.data ?? []).map((p) => p.name), ...(t.owner ? [t.owner] : [])])];
  return (
    <Drawer open={!!task} onClose={onClose} eyebrow={`${t.brand.name}${taskContext(t) ? ` · ${taskContext(t)}` : t.offline ? " · demanda offline" : " · tarefa avulsa"}`} title={t.title}
      footer={<><Button variant="ghost" onClick={onClose}>Fechar</Button><Button icon="check" loading={saving} disabled={!dirty || !d.title.trim()} onClick={async () => {
        setSaving(true);
        try { const p: TaskPatch = { attachments: d.attachments, clientVisible: d.clientVisible, likeMaterial: d.likeMaterial || null, title: d.title.trim(), sector: d.sector.trim() || null, owner: d.owner || null, due: d.due || null, note: d.note || null, time: d.time || null, location: d.location || null, urgency: d.urgency || null, highlighted: d.highlighted, pinned: d.pinned, requiresReview: d.requiresReview, reviewChecklist: d.reviewChecklist || null, reviewText: d.reviewText || null, coOwnerIds: d.coOwners.filter((id) => (people.data ?? []).find((x) => x.id === id)?.name !== (d.owner || null)) }; await patchTask(t.id, p); toast.success("Tarefa atualizada"); onChanged(); onClose(); }
        catch { toast.error("Não foi possível salvar."); } finally { setSaving(false); }
      }}>Salvar</Button></>}>
      <div className="drawer-actions">
        <StatusMenu task={t} onChanged={onChanged} size="md" />
        {isLateTask(t) && <Badge tone="late" dot>Atrasada</Badge>}
        {t.status === "Avaliação externa" && <Badge tone="glass" icon="heart">Com o cliente há {daysSince(t.since)} {daysSince(t.since) === 1 ? "dia" : "dias"}</Badge>}
        {t.status === "Avaliação externa" && likeOff && <Badge tone="review" icon="lock">Decisão pendente · Like em ajustes</Badge>}
        {t.likeMaterial && <Badge tone="glass" icon="heart">Vai para o Like · {t.likeMaterial}</Badge>}
      </div>
      <PinnedClientNotes brandId={t.brand.id} brandSlug={t.brand.slug} />
      <TaskReviewAgenda task={t} onChanged={onChanged} />
      <ol className="flow-steps" aria-label="Etapas">
        {WORK_STATUSES.map((s, i) => <li key={s} className={i < idx ? "done" : i === idx ? "now" : ""} title={s}><i />{i === idx && <span>{s}</span>}</li>)}
      </ol>
      <Field label="Nome da etapa" value={d.title} onChange={(e) => setD((d) => d && ({ ...d, title: e.target.value }))} />
      <Field label="Setor" value={d.sector} onChange={(e) => setD((d) => d && ({ ...d, sector: e.target.value }))} />
      <Select label="Responsável" value={d.owner} placeholder="Sem responsável" onChange={(v) => setD((d) => d && ({ ...d, owner: v }))} options={[{ value: "", label: "Sem responsável" }, ...owners.map((o) => ({ value: o, label: o }))]} icon="user" />
      <div className="e-field">
        <span className="e-field-label">Também fazem junto <small className="e-caption">(opcional · entra na agenda de cada um)</small></span>
        <div className="co-owners" role="group" aria-label="Também fazem junto">
          {(people.data ?? []).filter((p) => !p.id.startsWith("member:") && p.name !== d.owner).map((p) => (
            <Chip key={p.id} icon={d.coOwners.includes(p.id) ? "check" : "plus"} pressed={d.coOwners.includes(p.id)} onClick={() => setD((x) => x && ({ ...x, coOwners: x.coOwners.includes(p.id) ? x.coOwners.filter((i) => i !== p.id) : [...x.coOwners, p.id] }))}>{p.name}</Chip>
          ))}
        </div>
      </div>
      <div className="grid-2" style={{ gap: 12, alignItems: "start" }}>
        <Field label="Prazo" type="date" value={d.due} onChange={(e) => setD((d) => d && ({ ...d, due: e.target.value }))} />
        <Field label="Hora" type="time" optional value={d.time} onChange={(e) => setD((d) => d && ({ ...d, time: e.target.value }))} />
      </div>
      <Switch label={likeOff ? "Preparar material para aprovação no Like (em ajustes)" : "Preparar material para aprovação no Like"} disabled={likeOff && !d.likeMaterial} checked={!!d.likeMaterial} onChange={(v) => setD((d) => d && ({ ...d, likeMaterial: v ? "post" : "", requiresReview: v ? true : d.requiresReview }))} />
      {!!d.likeMaterial && <Select label="Tipo de material" value={d.likeMaterial} onChange={(v) => setD((d) => d && ({ ...d, likeMaterial: v }))} options={MATERIAL_TYPES.map((m) => ({ value: m.value, label: m.label }))} />}
      <Switch label="Mostrar esta tarefa no Workspace do cliente" checked={d.clientVisible} onChange={(v) => setD((d) => d && ({ ...d, clientVisible: v }))} />
      <TextArea label="Observações" optional rows={3} value={d.note} onChange={(e) => setD((d) => d && ({ ...d, note: e.target.value }))} />
      <ReviewContentEditor taskId={t.id} value={{ attachments: d.attachments, text: d.reviewText }} onChange={(v) => setD((d) => d && ({ ...d, attachments: v.attachments, reviewText: v.text }))} />
      <button type="button" className="plan-toggle" aria-expanded={more} onClick={() => setMore(!more)} style={{ justifySelf: "start" }}><Icon name={more ? "chevUp" : "chevDown"} size="sm" /> Mais detalhes</button>
      {more && <div className="e-stack" style={{ gap: 12 }}>
        <div className="grid-2" style={{ gap: 12 }}>
          <Field label="Local" optional icon="pin" value={d.location} onChange={(e) => setD((d) => d && ({ ...d, location: e.target.value }))} />
          <Select label="Urgência" value={d.urgency} placeholder="Normal" onChange={(v) => setD((d) => d && ({ ...d, urgency: v }))} options={[{ value: "", label: "Normal" }, { value: "alta", label: "Alta" }, { value: "urgente", label: "Urgente" }]} />
        </div>
        <div className="e-row wrap" style={{ gap: 16 }}>
          <Switch checked={d.highlighted} onChange={(v) => setD((d) => d && ({ ...d, highlighted: v }))} label="Destacar" />
          <Switch checked={d.pinned} onChange={(v) => setD((d) => d && ({ ...d, pinned: v }))} label="Fixar no topo" />
          <Switch checked={d.requiresReview} onChange={(v) => setD((d) => d && ({ ...d, requiresReview: v }))} label="Requer avaliação" />
        </div>
        {d.requiresReview && <>
          <TextArea label="Checklist da avaliação" optional rows={3} help="Um item por linha. Aparece para quem avalia." value={d.reviewChecklist} onChange={(e) => setD((d) => d && ({ ...d, reviewChecklist: e.target.value }))} />
          {checklist.length > 0 && <div className="e-stack" style={{ gap: 4 }}>{checklist.map((c) => <Checkbox key={c} checked={checked.includes(c)} onChange={(v) => setChecked(v ? [...checked, c] : checked.filter((x) => x !== c))} label={c} />)}</div>}
        </>}
        {(t.attachments ?? []).length > 0 && <div className="e-row wrap" style={{ gap: 6 }}>{t.attachments!.map((a) => <a key={a.url} className="e-chip" href={a.url} target="_blank" rel="noreferrer"><Icon name="paperclip" size="sm" /> {a.name}</a>)}</div>}
      </div>}
      {t.likeMaterial && <div className="like-send">
        <Icon name="heart" />
        <span className="e-grow"><b>Material para aprovação</b><span className="e-caption" style={{ display: "block" }}>{likeOff ? "O Like está em ajustes. A produção pode ser concluída normalmente; a aprovação do cliente fica pendente até a reativação." : canSendLike ? "Prepare os arquivos no Like. O envio ao cliente depende da avaliação interna." : "Fica disponível depois da avaliação interna."}</span></span>
        {likeOff ? <Badge tone="review" icon="lock">Em ajustes</Badge> : canSendLike ? <Link to={`/like/${t.brand.slug}/enviar?tarefa=${t.id}` as never} className="e-btn primary sm"><Icon name="send" size="sm" /> Preparar no Like</Link> : <Tooltip text="Disponível depois da avaliação interna"><span><Button size="sm" icon="send" disabled>Enviar para aprovação</Button></span></Tooltip>}
      </div>}
      {(reviews.data ?? []).length > 0 && <div className="e-stack" style={{ gap: 6 }}>
        <span className="e-label">Histórico de avaliações</span>
        {reviews.data!.map((r) => (
          <div key={r.id} className={`review-log ${r.decision}`}>
            <b>{r.scope === "externa_excecao" ? "Aprovado pelo cliente por outro canal" : r.scope === "externa" ? (r.decision === "aprovado" ? "Cliente aprovou" : "Cliente pediu ajustes") : r.decision === "aprovado" ? "Aprovado internamente" : "Ajuste pedido internamente"}</b>
            <span className="e-caption">{r.reviewer ?? "Equipe"} · {new Date(r.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
            {r.phrases.length > 0 && <span className="e-row wrap" style={{ gap: 4 }}>{r.phrases.map((p) => <span key={p} className="member-tag">{p}</span>)}</span>}
            {r.comment && <p>{r.comment}</p>}
          </div>
        ))}
      </div>}
      <Link to={`/workspace/cliente/${t.brand.slug}` as never} className="e-btn ghost sm" style={{ justifySelf: "start" }}><Icon name="external" size="sm" /> Abrir operação de {t.brand.name}</Link>
    </Drawer>
  );
}
