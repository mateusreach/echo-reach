// ---------------------------------------------------------------------------
// Echo · Rotinas de hoje (Workspace › Hoje)
// As ocorrências do dia das rotinas fixas (e as tarefas recorrentes que ficaram para trás),
// com iniciar, concluir, adiar, cancelar (com justificativa) e anotação. Um card por
// ocorrência, mesmo quando cada pessoa conclui a sua parte.
// ---------------------------------------------------------------------------
import { useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { DateInput, Menu, Segmented, TextArea } from "./controls";
import { Modal } from "./overlays";
import { Icon } from "./icon";
import { Panel } from "./blocks";
import { useAccess } from "./session";
import { listPickable } from "@/lib/team-data";
import { OCC_LABEL, routineFor, saveOccurrence, useRoutineOccurrences, type OccPatch, type Occurrence } from "@/lib/agenda-data";
import { addDays, toISO, today } from "@/lib/workspace-data";

const LATE_DAYS = 14;
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
type Dialog = { kind: "adiar" | "cancelar" | "nota"; occ: Occurrence; date: string; text: string };

export function RoutineToday() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { session } = useAccess();
  const me = session?.userId ?? null;
  const t = today();
  const todayISO = toISO(t);
  const from = toISO(addDays(t, -LATE_DAYS));
  const occ = useRoutineOccurrences(from, todayISO, me);
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const clients = useQuery({ queryKey: ["client-identities"], queryFn: async () => { const { listClientIdentities } = await import("@/lib/client-identity"); return listClientIdentities(); }, staleTime: 120_000 });
  const [scope, setScope] = useState<"minhas" | "equipe">("minhas");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const inflight = useRef(new Set<string>());
  const nameOf = (id: string | null) => (id ? (people.data ?? []).find((p) => p.id === id)?.name ?? null : null);

  if (occ.loading) return <Skeleton h={120} r={22} />;
  if (occ.error) return null; // Rotinas indisponíveis não podem travar a página Hoje; a aba Rotinas mostra o erro.
  const visible = occ.list.filter((o) => scope === "equipe" || routineFor(o.routine, me));
  const todays = visible.filter((o) => o.date === todayISO);
  const late = visible.filter((o) => o.late && o.date < todayISO);
  // Atrasadas agrupadas por rotina: a mais recente aparece; as anteriores, ao expandir (continuam visíveis e acionáveis).
  const lateGroups = [...late.reduce((m, o) => m.set(o.routine.id, [...(m.get(o.routine.id) ?? []), o]), new Map<string, Occurrence[]>()).values()].map((g) => g.sort((a, b) => b.date.localeCompare(a.date)));
  const pending = todays.filter((o) => o.routine.kind === "tarefa" && o.status !== "concluida" && o.status !== "cancelada").length;

  // Uma ação por ocorrência por vez (duplo clique não grava duas vezes); Hoje e Agenda recarregam juntos.
  const act = async (o: Occurrence, patch: OccPatch, ok: string) => {
    if (inflight.current.has(o.key)) return false;
    inflight.current.add(o.key); setBusy(o.key);
    try {
      await saveOccurrence(o.routine.id, o.ruleDate, patch);
      await qc.invalidateQueries({ queryKey: ["routine-occ"] });
      toast.success(ok, { description: `${o.routine.title} · ${dm(o.date)}` });
      return true;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); return false; }
    finally { inflight.current.delete(o.key); setBusy(null); }
  };
  const now = () => new Date().toISOString();
  const complete = (o: Occurrence) => {
    if (o.routine.completion === "individual") {
      if (!me) return;
      const done_by = [...new Set([...(o.row?.done_by ?? []), me])];
      const all = o.routine.people.length > 0 && o.routine.people.every((p) => done_by.includes(p));
      return act(o, { done_by, ...(all ? { status: "concluida", done_at: now() } : {}) }, all ? "Todos concluíram" : "Sua parte foi concluída");
    }
    return act(o, { status: "concluida", done_at: now(), done_by: me ? [me] : [] }, "Rotina concluída");
  };
  const undo = (o: Occurrence) => o.routine.completion === "individual" && me
    ? act(o, { done_by: (o.row?.done_by ?? []).filter((x) => x !== me), status: o.row?.moved_to ? "adiada" : "pendente", done_at: null }, "Conclusão desfeita")
    : act(o, { status: o.row?.moved_to ? "adiada" : "pendente", done_at: null, done_by: [] }, "Conclusão desfeita");
  const confirm = async () => {
    if (!dialog) return;
    const { occ: o, kind, date, text } = dialog;
    const ok = kind === "nota" ? await act(o, { note: text.trim() || null }, "Anotação salva")
      : kind === "cancelar" ? await act(o, { status: "cancelada", reason: text.trim() }, "Ocorrência cancelada")
      : await act(o, { status: "adiada", moved_to: date, reason: text.trim() }, `Adiada para ${dm(date)}`);
    if (ok) setDialog(null);
  };

  const card = (o: Occurrence) => {
    const r = o.routine;
    const done = o.status === "concluida";
    const isTask = r.kind === "tarefa";
    const brands = r.brand_ids.map((id) => clients.data?.find((c) => c.id === id)?.name).filter(Boolean) as string[];
    const doneCount = o.row?.done_by.length ?? 0;
    return (
      <div key={o.key} className={`rt-row${done ? " done" : ""}${o.status === "cancelada" ? " cancelled" : ""}${o.late ? " late" : ""}`}>
        <span className="rt-ic" aria-hidden><Icon name={done ? "checkCircle" : isTask ? "checks" : "refresh"} size="sm" /></span>
        <span className="e-grow" style={{ minWidth: 0 }}>
          <b className="rt-title">{o.time && <em className="tnum">{o.time} </em>}{r.title}</b>
          <span className="e-caption rt-meta">
            <Badge tone="glass" icon="refresh">Recorrente</Badge>
            {o.late ? <Badge tone="late" dot>Atrasada · era {dm(o.date)}</Badge> : <Badge tone={done ? "done" : o.status === "em_andamento" ? "review" : "glass"}>{isTask ? OCC_LABEL[o.status] : o.status === "cancelada" ? "Cancelada" : "Compromisso"}</Badge>}
            {isTask && r.completion === "individual" && <span>{o.mineDone ? "você concluiu" : "falta você"}{r.people.length ? ` · ${doneCount} de ${r.people.length}` : doneCount ? ` · ${doneCount} concluíram` : ""}</span>}
            {o.moved && <span>adiada de {dm(o.ruleDate)}</span>}
            {nameOf(r.owner_id) && <span>resp. {nameOf(r.owner_id)}</span>}
            {brands.length > 0 && <span className="e-ellipsis">{brands.slice(0, 2).join(", ")}{brands.length > 2 ? ` +${brands.length - 2}` : ""}</span>}
          </span>
          {(o.row?.note || (o.status === "cancelada" && o.row?.reason)) && <span className="e-small rt-note">{o.status === "cancelada" && o.row?.reason ? `Cancelada: ${o.row.reason}` : o.row?.note}</span>}
        </span>
        <span className="e-row rt-actions" style={{ gap: 4 }}>
          {isTask && !done && o.status !== "cancelada" && o.status !== "em_andamento" && <Button size="sm" variant="ghost" icon="play" disabled={!!busy || occ.missing} onClick={() => act(o, { status: "em_andamento", started_at: now() }, "Rotina iniciada")}>Iniciar</Button>}
          {isTask && !done && o.status !== "cancelada" && <Button size="sm" variant="secondary" icon="check" loading={busy === o.key} disabled={(!!busy && busy !== o.key) || occ.missing} onClick={() => complete(o)}>{r.completion === "individual" ? "Concluir a minha" : "Concluir"}</Button>}
          {(done || (r.completion === "individual" && o.mineDone)) && <Button size="sm" variant="ghost" disabled={!!busy || occ.missing} onClick={() => undo(o)}>Desfazer</Button>}
          <Menu align="right" items={[
            ...(o.status !== "cancelada" ? [{ label: "Adiar esta ocorrência…", icon: "calendar" as const, onSelect: () => setDialog({ kind: "adiar", occ: o, date: toISO(addDays(today(), 1)), text: "" }) }, { label: "Cancelar esta ocorrência…", icon: "ban" as const, onSelect: () => setDialog({ kind: "cancelar", occ: o, date: "", text: "" }) }] : [{ label: "Reabrir", icon: "refresh" as const, onSelect: () => void act(o, { status: "pendente", reason: null }, "Ocorrência reaberta") }]),
            { label: o.row?.note ? "Editar anotação…" : "Anotar…", icon: "edit" as const, onSelect: () => setDialog({ kind: "nota", occ: o, date: "", text: o.row?.note ?? "" }) },
            "-" as const,
            { label: "Ver a rotina (série)", icon: "refresh" as const, onSelect: () => void navigate({ to: "/workspace/rotinas", search: { aba: "fixas" } as never }) },
          ]} trigger={({ toggle }) => <button type="button" className="ag-row-more rt-more" aria-label={`Mais ações: ${r.title} em ${dm(o.date)}`} disabled={occ.missing} onClick={toggle}><Icon name="more" size="sm" /></button>} />
        </span>
      </div>
    );
  };

  if (!occ.list.length && !occ.routines.data?.length) return null;
  return (
    <Panel title="Rotinas de hoje" icon="refresh" count={pending + late.length} tone="var(--env-workspace)"
      action={<span className="e-row" style={{ gap: 8 }}><Segmented label="Quais rotinas" value={scope} onChange={setScope} items={[{ value: "minhas", label: "Minhas" }, { value: "equipe", label: "Equipe" }]} /><Link to="/workspace/rotinas" search={{ aba: "fixas" } as never} className="e-link" style={{ fontSize: 13 }}>Rotinas <Icon name="arrowRight" size="sm" /></Link></span>}>
      {occ.missing && <p className="e-caption" role="status" style={{ margin: "0 0 8px", color: "var(--warn)" }}>Concluir, adiar e cancelar rotinas fica disponível quando a atualização do banco “rotinas recorrentes” for aplicada. A lista abaixo já vale.</p>}
      {late.length > 0 && <div className="rt-group"><span className="e-label">Ficaram para trás ({late.length})</span><div className="now-list">{lateGroups.map((g) => {
        const open = expanded.has(g[0].routine.id);
        return <div key={g[0].routine.id}>{(open ? g : g.slice(0, 1)).map(card)}{g.length > 1 && <button type="button" className="e-link rt-more-days" aria-expanded={open} onClick={() => setExpanded((x) => { const n = new Set(x); if (open) n.delete(g[0].routine.id); else n.add(g[0].routine.id); return n; })}>{open ? "Mostrar só a mais recente" : `+${g.length - 1} ${g.length - 1 === 1 ? "dia anterior" : "dias anteriores"} sem conclusão`}</button>}</div>;
      })}</div></div>}
      {todays.length ? <div className="now-list">{todays.map(card)}</div> : <EmptyState compact icon="refresh" title={scope === "minhas" ? "Nenhuma rotina sua hoje" : "Nenhuma rotina da equipe hoje"} text={scope === "minhas" ? "Veja as da equipe no seletor acima." : undefined} />}

      <Modal open={!!dialog} onClose={() => !busy && setDialog(null)}
        title={dialog?.kind === "adiar" ? "Adiar só esta ocorrência" : dialog?.kind === "cancelar" ? "Cancelar só esta ocorrência" : "Anotação da ocorrência"}
        sub={dialog ? `${dialog.occ.routine.title} · ${dm(dialog.occ.date)}` : ""}
        footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Voltar</Button><Button icon="check" loading={!!busy}
          disabled={!dialog || (dialog.kind !== "nota" && !dialog.text.trim()) || (dialog.kind === "adiar" && (!dialog.date || dialog.date <= dialog.occ.date))}
          onClick={confirm}>{dialog?.kind === "adiar" ? "Adiar" : dialog?.kind === "cancelar" ? "Cancelar ocorrência" : "Salvar"}</Button></>}>
        {dialog && <div className="stack" style={{ gap: 12 }}>
          {dialog.kind !== "nota" && <p className="e-small" style={{ margin: 0 }}>Só o dia {dm(dialog.occ.date)} muda. As próximas ocorrências da rotina continuam como estão; para mudar a série, edite a rotina.</p>}
          {dialog.kind === "adiar" && <div style={{ maxWidth: 220 }}><DateInput label="Novo dia" value={dialog.date} min={toISO(addDays(new Date(`${dialog.occ.date}T12:00:00`), 1))} onChange={(v) => setDialog({ ...dialog, date: v })} /></div>}
          <TextArea label={dialog.kind === "nota" ? "Anotação" : "Justificativa"} rows={3} autoFocus value={dialog.text} onChange={(e) => setDialog({ ...dialog, text: e.target.value })}
            placeholder={dialog.kind === "cancelar" ? "Ex.: feriado interno, cliente pausou as postagens" : dialog.kind === "adiar" ? "Ex.: cliente pediu para conferir amanhã" : "Ex.: post das 18h do cliente X saiu sem legenda; avisei a criação"} />
        </div>}
      </Modal>
    </Panel>
  );
}
