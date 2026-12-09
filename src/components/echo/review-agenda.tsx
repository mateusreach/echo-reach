// ---------------------------------------------------------------------------
// Echo · Agenda das avaliações — peças compartilhadas
// Fluxo curto "Agendar avaliação" e o indicador da reserva, usados no material,
// nas tarefas do dia, na Liderança e na página de Avaliações. Tudo lê a mesma
// consulta (["review-agenda"]) e é atualizado em tempo real.
// ---------------------------------------------------------------------------
import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge, Button } from "./primitives";
import { Checkbox, DateInput, Select, TextArea } from "./controls";
import { Modal } from "./overlays";
import { Icon } from "./icon";
import { useAccess } from "./session";
import { listPickable } from "@/lib/team-data";
import type { OpsTask } from "@/lib/ops-data";
import {
  AGENDA_MISSING, bookReview, cancelBooking, defaultReviewerFor, listReviewerIds, loadAgenda, loadTaskBookings, moveBooking, subscribeAgenda, updateBooking, type Agenda,
} from "@/lib/review-agenda-data";
import {
  addDaysISO, alternativesFor, bookingCondition, CONDITION_LABEL, dayName, isPending, isWorkday, loadOf, needsReview, orderedWindows, queueOf, readyAfterWindow, suggestBooking,
  slotText, STAGES, stageLabel, stageOf, suggestSlots, windowEnded, windowHours, zonedNow, type Booking, type Condition, type Stage, type WindowKey, type ZonedNow,
} from "@/lib/review-agenda";

// ----- dados compartilhados ---------------------------------------------------------------------

let listeners = 0;
let unsubscribe: (() => void) | null = null;
/** Agenda (configuração, janelas e reservas) com atualização em tempo real entre telas. */
export function useAgenda() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["review-agenda"], queryFn: loadAgenda, staleTime: 15_000 });
  useEffect(() => {
    listeners++;
    if (!unsubscribe) unsubscribe = subscribeAgenda(() => { void qc.invalidateQueries({ queryKey: ["review-agenda"] }); void qc.invalidateQueries({ queryKey: ["ops-tasks"] }); void qc.invalidateQueries({ queryKey: ["task-bookings"] }); });
    return () => { listeners--; if (!listeners && unsubscribe) { unsubscribe(); unsubscribe = null; } };
  }, [qc]);
  return q;
}
export function useAgendaRefresh() {
  const qc = useQueryClient();
  return () => { for (const k of ["review-agenda", "ops-tasks", "task-bookings", "task-reviews"]) void qc.invalidateQueries({ queryKey: [k] }); };
}
/** "Agora" no fuso da agenda, atualizado a cada minuto (para virar pendência quando a janela termina). */
export function useAgendaNow(timezone: string): ZonedNow {
  const [tick, setTick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setTick((x) => x + 1), 60_000); return () => window.clearInterval(id); }, []);
  return useMemo(() => zonedNow(timezone), [timezone, tick]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Direção configura e decide; avaliador autorizado decide; a equipe organiza (no seu escopo). */
export function useReviewRights() {
  const { session } = useAccess();
  const perms = session?.permissions ?? [];
  const admin = !!session?.isAdmin;
  return {
    isDirector: admin || perms.includes("avaliacoes.administrar"),
    canDecide: admin || perms.includes("avaliacoes.administrar") || perms.includes("avaliacoes.aprovar"),
    canOrganize: session?.role === "team",
  };
}

export function useReviewers() {
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const ids = useQuery({ queryKey: ["reviewer-ids"], queryFn: listReviewerIds, staleTime: 60_000 });
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  return { team, reviewers: team.filter((p) => ids.data?.has(p.id)), nameOf: (id: string | null | undefined) => team.find((p) => p.id === id)?.name ?? null };
}

export const activeBookingOf = (agenda: Agenda | undefined, taskId: string) => agenda?.bookings.find((b) => b.taskId === taskId && b.state === "ativo") ?? null;
export const CONDITION_TONE: Record<Condition, "glass" | "review" | "late" | "adjust"> = { previsto: "glass", pronto: "review", previsao_nao_cumprida: "late", avaliacao_pendente: "late" };
const ord = (n: number) => `${n}º`;

// ----- Agendar / reagendar ----------------------------------------------------------------------

export function BookReviewModal({ task, booking, open, onClose, onDone, preset }: {
  task: OpsTask | null; booking?: Booking | null; open: boolean; onClose: () => void; onDone?: () => void; preset?: { date: string; window: WindowKey } | null;
}) {
  const agenda = useAgenda();
  const refresh = useAgendaRefresh();
  const { reviewers, nameOf } = useReviewers();
  const a = agenda.data;
  const now = useAgendaNow(a?.settings.timezone ?? "America/Sao_Paulo");
  const windows = orderedWindows(a?.windows ?? []);
  const def = useQuery({ queryKey: ["default-reviewer", task?.brand.id], queryFn: () => defaultReviewerFor(task!.brand.id), enabled: open && !!task && !booking, staleTime: 60_000 });
  const [date, setDate] = useState("");
  const [win, setWin] = useState<WindowKey | "">("");
  const [reviewer, setReviewer] = useState("");
  const [stage, setStage] = useState<Stage>("outro");
  const [note, setNote] = useState("");
  const [top, setTop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");

  const suggestions = useMemo(() => (task && a ? suggestSlots(task, a.settings, windows, a.bookings, now, 3, booking?.id) : []), [task, a, now, booking?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || !task) return;
    setDate(preset?.date ?? booking?.date ?? suggestions[0]?.date ?? "");
    setWin(preset?.window ?? booking?.window ?? suggestions[0]?.window ?? "");
    setReviewer(booking?.reviewerId ?? "");
    setStage((booking?.stage as Stage) ?? stageOf(task.title, task.likeMaterial));
    setNote(booking?.note ?? ""); setTop(false); setCancelling(false); setReason("");
  }, [open, task?.id, booking?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && !booking && !reviewer && def.data) setReviewer(def.data); }, [def.data, open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) return null;
  if (a && !a.available) return <Modal open={open} onClose={onClose} title="Agendar avaliação" sub={task.title} icon="alert" tone="soft"><p className="e-small" style={{ margin: 0 }}>{AGENDA_MISSING}</p></Modal>;
  const chosen = windows.find((w) => w.key === win);
  const load = a && chosen && date ? loadOf(a.bookings, date, chosen, booking?.id) : null;
  const full = !!load?.full;
  const alts = a && full && win ? alternativesFor(date, win, a.settings, windows, a.bookings, now, booking?.id) : [];
  const dayOff = !!a && !!date && !isWorkday(a.settings, date);
  const past = !!date && date < now.date;
  const ended = !!date && !!chosen && windowEnded(date, chosen, now);
  const moving = !!booking && (booking.date !== date || booking.window !== win);
  const quickDays = a ? Array.from({ length: 10 }, (_, i) => addDaysISO(now.date, i)).filter((d) => isWorkday(a.settings, d)).slice(0, 5) : [];
  const queue = a && date && win ? queueOf(a.bookings, date, win).filter((b) => b.id !== booking?.id) : [];
  const invalid = !date || !win || dayOff || past || ended || !!(chosen && !chosen.active);

  const submit = async () => {
    if (invalid || !win) return;
    setBusy(true);
    try {
      if (booking) {
        if (moving || top) await moveBooking(booking.id, date, win, top ? queue[0]?.id ?? null : null);
        if ((reviewer || null) !== booking.reviewerId || (note.trim() || null) !== booking.note) await updateBooking(booking.id, reviewer || null, note);
        toast.success(moving ? "Avaliação reagendada" : "Reserva atualizada", { description: `${task.title} · ${slotText(date, win, windows, now)}` });
      } else {
        await bookReview({ taskId: task.id, date, window: win, reviewerId: reviewer || null, note, stage, beforeId: top ? queue[0]?.id ?? null : null });
        toast.success("Avaliação agendada", { description: `${slotText(date, win, windows, now)} · o material segue em ${task.status}` });
      }
      refresh(); onDone?.(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível agendar."); refresh(); } finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!booking) return;
    setBusy(true);
    try { await cancelBooking(booking.id, reason); toast.success("Reserva cancelada", { description: "A vaga foi liberada. O material continua como estava." }); refresh(); onDone?.(); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível cancelar."); } finally { setBusy(false); }
  };

  if (cancelling && booking) return (
    <Modal open={open} onClose={() => !busy && setCancelling(false)} icon="alert" tone="soft" title="Cancelar a reserva?" sub={task.title}
      footer={<><Button variant="secondary" disabled={busy} onClick={() => setCancelling(false)}>Voltar</Button><Button loading={busy} onClick={cancel}>Cancelar reserva</Button></>}>
      <p className="e-small" style={{ margin: "0 0 10px" }}>Libera a vaga de {slotText(booking.date, booking.window, windows, now)}. A entrega não muda: o material continua em <b>{task.status}</b>.</p>
      <TextArea label="Motivo" optional rows={2} value={reason} onChange={(e) => setReason(e.target.value)} help="Ex.: o material não vai ficar pronto a tempo." />
    </Modal>
  );

  return (
    <Modal open={open} onClose={() => !busy && onClose()} icon="calendar" title={booking ? "Reagendar avaliação" : "Agendar avaliação"} sub={task.title}
      footer={<>
        {booking && <Button variant="ghost" icon="x" disabled={busy} onClick={() => setCancelling(true)}>Cancelar reserva</Button>}
        <span className="e-grow" />
        <Button variant="secondary" disabled={busy} onClick={onClose}>Voltar</Button>
        <Button icon="check" loading={busy} disabled={invalid || !a} onClick={submit}>{full ? (booking ? "Mover mesmo assim" : "Agendar mesmo assim") : booking ? (moving ? "Reagendar" : "Salvar") : "Agendar"}</Button>
      </>}>
      <div className="stack ra-form" style={{ gap: 14 }}>
        <div className="ra-material">
          <Icon name="link" size="sm" />
          <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{task.brand.name}{task.orderTitle ? ` · ${task.orderTitle.replace(/[[\]]/g, "")}` : ""}</b>
            <small className="e-caption">Material original vinculado · continua em <b>{task.status}</b>{booking ? ` · ${booking.round}ª rodada` : ""}{task.orderDue ? ` · entrega até ${task.orderDue.slice(8, 10)}/${task.orderDue.slice(5, 7)}` : ""}</small></span>
        </div>
        {suggestions.length > 0 && <div className="e-field">
          <span className="e-field-label">Sugestões <small className="e-caption">· pela previsão de conclusão, prazo e vagas</small></span>
          <div className="ra-chips" role="group" aria-label="Sugestões de janela">{suggestions.map((s) => (
            <button key={s.date + s.window} type="button" className={`ra-opt${date === s.date && win === s.window ? " on" : ""}${s.late ? " late" : ""}`} title={s.reason} onClick={() => { setDate(s.date); setWin(s.window); }}>
              <b>{slotText(s.date, s.window, windows, now)}</b><small>{s.load.capacity === null ? s.reason : `${s.load.free} ${s.load.free === 1 ? "vaga" : "vagas"} · ${s.reason}`}</small>
            </button>))}</div>
        </div>}
        <div className="e-field">
          <span className="e-field-label">Data</span>
          <div className="ra-chips" role="group" aria-label="Dias">{quickDays.map((d) => <button key={d} type="button" className={`ra-day${date === d ? " on" : ""}`} onClick={() => setDate(d)}>{dayName(d, now)}</button>)}
            <DateInput compact value={date} min={now.date} onChange={(v) => setDate(v)} aria-label="Outra data" /></div>
          {dayOff && <small className="ra-warn" role="alert">Sem avaliações neste dia da semana (configuração da direção).</small>}
          {past && <small className="ra-warn" role="alert">Escolha hoje ou uma data futura.</small>}
        </div>
        <div className="e-field">
          <span className="e-field-label">Janela</span>
          <div className="ra-windows" role="radiogroup" aria-label="Janela">
            {windows.map((w) => {
              const l = a && date ? loadOf(a.bookings, date, w, booking?.id) : null;
              const off = !w.active || (!!date && windowEnded(date, w, now));
              return (
                <button key={w.key} type="button" role="radio" aria-checked={win === w.key} disabled={off} className={`ra-win${win === w.key ? " on" : ""}${l?.full ? " full" : ""}`} onClick={() => setWin(w.key)}>
                  <b>{w.label}</b>
                  <small>{windowHours(w) ?? "horário a definir"}</small>
                  <small className="tnum">{!w.active ? "desativada" : off ? "encerrada" : l ? (l.capacity === null ? `${l.used} na fila` : `${l.used}/${l.capacity}${l.full ? " · cheia" : ""}`) : ""}</small>
                </button>
              );
            })}
          </div>
          {full && <div className="ra-full" role="alert">
            <Icon name="alert" size="sm" />
            <span className="e-grow"><b>Capacidade atingida:</b> {chosen?.label} de {dayName(date, now)} já tem {load!.used} de {load!.capacity}. Você pode agendar mesmo assim (fica visível como sobrecarga) ou escolher outra janela:
              {alts.length > 0 ? <span className="ra-chips" style={{ marginTop: 6 }}>{alts.map((s) => <button key={s.date + s.window} type="button" className="ra-day ra-alt" onClick={() => { setDate(s.date); setWin(s.window); }}>{slotText(s.date, s.window, windows, now)}{s.load.capacity !== null ? ` · ${s.load.free} vaga${s.load.free === 1 ? "" : "s"}` : ""}</button>)}</span> : <> nenhuma outra janela com vaga nos próximos dias.</>}
            </span>
          </div>}
        </div>
        <div className="grid-2" style={{ gap: 12 }}>
          <Select label="Avaliador" value={reviewer} onChange={setReviewer} icon="eye"
            options={[...(reviewer && !reviewers.some((p) => p.id === reviewer) ? [{ value: reviewer, label: nameOf(reviewer) ?? "Avaliador" }] : []), ...reviewers.map((p) => ({ value: p.id, label: `${p.name}${p.id === def.data ? " · padrão" : ""}` })), ...(reviewers.length ? [] : [{ value: "", label: "Direção (padrão)" }])]}
            placeholder="Direção (padrão)" />
          <Select label="Etapa" value={stage} disabled={!!booking || a?.mode === "compat"} onChange={(v) => setStage(v as Stage)} options={STAGES.map((s) => ({ value: s.value, label: s.label }))} />
        </div>
        {queue.length > 0 && <Checkbox checked={top} onChange={setTop} label={<span>Urgência: colocar no topo da fila <span className="e-caption">· hoje há {queue.length} {queue.length === 1 ? "material" : "materiais"} nesta janela</span></span>} />}
        {a?.mode !== "compat" && <TextArea label="Observação" optional rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
        <span className="e-caption ra-hint"><Icon name="info" size="sm" /><span>Agendar não muda o status: o material aparece como <b>Previsto</b> e vira <b>Pronto para avaliar</b> quando for para “Avaliação interna”.</span></span>
      </div>
    </Modal>
  );
}

// ----- Indicador no material (linhas e detalhe) ---------------------------------------------------

/**
 * Linha compacta: a reserva (com situação real) ou, se o material passa por avaliação e não tem reserva,
 * a sugestão discreta para agendar. Nunca cria compromisso sozinha.
 */
/** `planning`: telas de planejamento (Liderança) mostram o convite em todo material que precisa de avaliação. */
export function ReviewBookingInline({ task, onChanged, planning }: { task: OpsTask; onChanged?: () => void; planning?: boolean }) {
  const agenda = useAgenda();
  const [open, setOpen] = useState(false);
  const a = agenda.data;
  const now = useAgendaNow(a?.settings.timezone ?? "America/Sao_Paulo");
  if (!a?.available) return null;
  const b = activeBookingOf(a, task.id);
  const windows = orderedWindows(a.windows);
  if (!b && !(planning ? needsReview(task) : suggestBooking(task, now.date))) return null;
  const stop = (e: SyntheticEvent) => e.stopPropagation();
  if (!b) return (
    <span className="ra-inline" onClick={stop}>
      <button type="button" className={`ra-suggest${task.status === "Avaliação interna" ? " ready" : ""}`} onClick={() => setOpen(true)}>
        <Icon name="calendar" size="sm" />{task.status === "Avaliação interna" ? "Pronto sem agendamento · agendar" : "Pretende concluir? Agende a avaliação"}
      </button>
      <BookReviewModal task={task} open={open} onClose={() => setOpen(false)} onDone={onChanged} />
    </span>
  );
  const c = bookingCondition(b, task, windows, now);
  const pos = queueOf(a.bookings, b.date, b.window).findIndex((x) => x.id === b.id) + 1;
  return (
    <span className="ra-inline" onClick={stop}>
      <button type="button" className={`ra-tag c-${c}`} onClick={() => setOpen(true)} title={`${CONDITION_LABEL[c]} · clique para reagendar ou cancelar`}>
        <Icon name={c === "pronto" ? "eye" : isPending(c) ? "alert" : "calendar"} size="sm" />
        <span>{isPending(c) ? CONDITION_LABEL[c] : `Avaliação ${slotText(b.date, b.window, windows, now)}`}</span>
        {!isPending(c) && <small className="tnum">{ord(pos)} · {c === "pronto" ? "pronto" : "previsto"}</small>}
      </button>
      <BookReviewModal task={task} booking={b} open={open} onClose={() => setOpen(false)} onDone={onChanged} />
    </span>
  );
}

/** Bloco no detalhe do material: reserva atual, ações e rodadas anteriores (histórico). */
export function TaskReviewAgenda({ task, onChanged }: { task: OpsTask; onChanged?: () => void }) {
  const agenda = useAgenda();
  const { nameOf } = useReviewers();
  const history = useQuery({ queryKey: ["task-bookings", task.id], queryFn: () => loadTaskBookings(task.id), staleTime: 15_000 });
  const [open, setOpen] = useState(false);
  const a = agenda.data;
  const now = useAgendaNow(a?.settings.timezone ?? "America/Sao_Paulo");
  if (agenda.isLoading) return null;
  if (a && !a.available) return <div className="ra-panel"><span className="e-label">Avaliação interna</span><span className="e-caption">{AGENDA_MISSING}</span></div>;
  if (!a) return null;
  const windows = orderedWindows(a.windows);
  const b = activeBookingOf(a, task.id);
  const past = (history.data?.bookings ?? []).filter((x) => x.state !== "ativo");
  const c = b ? bookingCondition(b, task, windows, now) : null;
  const pos = b ? queueOf(a.bookings, b.date, b.window).findIndex((x) => x.id === b.id) + 1 : 0;
  const late = b ? readyAfterWindow(b, windows.find((w) => w.key === b.window), a.settings.timezone) : false;
  return (
    <div className="ra-panel">
      <div className="e-row between" style={{ gap: 8 }}>
        <span className="e-label">Avaliação interna</span>
        {b ? <Button size="sm" variant="secondary" icon="calendar" onClick={() => setOpen(true)}>Reagendar</Button>
          : !["Concluído", "Avaliação externa"].includes(task.status) && <Button size="sm" variant={task.status === "Avaliação interna" ? "primary" : "secondary"} icon="calendar" onClick={() => setOpen(true)}>Agendar avaliação</Button>}
      </div>
      {b && c ? <div className={`ra-current c-${c}`}>
        <Badge tone={CONDITION_TONE[c]} dot>{CONDITION_LABEL[c]}</Badge>
        <b>{slotText(b.date, b.window, windows, now)}{windowHours(windows.find((w) => w.key === b.window)!) ? ` (${windowHours(windows.find((w) => w.key === b.window)!)})` : ""}</b>
        <span className="e-caption">{ord(pos)} na fila · {stageLabel(b.stage)} · {b.round}ª rodada · avaliador: {nameOf(b.reviewerId) ?? "direção"}{b.note ? ` · “${b.note}”` : ""}</span>
        {late && <span className="ra-warn">Ficou pronto depois da janela: reorganize na agenda.</span>}
      </div> : <span className="e-caption">{task.status === "Avaliação interna" ? "Pronto sem agendamento: aparece em “Prontos sem agendamento” na página de Avaliações." : needsReview(task) && !["Concluído", "Avaliação externa"].includes(task.status) ? "Sem reserva. Agende enquanto produz: o material continua no status atual." : "Sem avaliação agendada."}</span>}
      {past.length > 0 && <ul className="ra-rounds">{past.map((x) => (
        <li key={x.id}><b>{x.round}ª rodada · {x.state === "cancelado" ? "reserva cancelada" : x.outcome === "aprovado" ? "aprovado" : "ajustes pedidos"}</b><span className="e-caption">{slotText(x.date, x.window, windows, now)}{x.cancelReason ? ` · ${x.cancelReason}` : ""}</span></li>
      ))}</ul>}
      <BookReviewModal task={task} booking={b} open={open} onClose={() => setOpen(false)} onDone={onChanged} />
    </div>
  );
}

/** Quantos materiais de uma lista precisam de avaliação e ainda não têm reserva. */
export function useUnbookedCount(tasks: OpsTask[]) {
  const agenda = useAgenda();
  const a = agenda.data;
  if (!a?.available) return 0;
  return tasks.filter((t) => needsReview(t) && !activeBookingOf(a, t.id)).length;
}


/** Na confirmação de "Enviar para avaliação interna": diz se a reserva existente será usada. */
/** Reserva ativa do material (ou null), para telas que só precisam saber se existe. */
export function useActiveBooking(taskId: string) {
  const a = useAgenda().data;
  return a?.available ? activeBookingOf(a, taskId) ?? null : null;
}

export function BookingNote({ task }: { task: OpsTask }) {
  const agenda = useAgenda();
  const { nameOf } = useReviewers();
  const a = agenda.data;
  const now = useAgendaNow(a?.settings.timezone ?? "America/Sao_Paulo");
  if (!a?.available) return null;
  const b = activeBookingOf(a, task.id);
  const windows = orderedWindows(a.windows);
  if (!b) return <span className="e-caption ra-hint"><Icon name="inbox" size="sm" /> Sem reserva: entra em “Prontos sem agendamento” e continua visível até ser organizado.</span>;
  const pos = queueOf(a.bookings, b.date, b.window).findIndex((x) => x.id === b.id) + 1;
  const late = windowEnded(b.date, windows.find((w) => w.key === b.window), now);
  return <span className="e-caption ra-hint ok"><Icon name="calendar" size="sm" /> Usa a reserva existente: {slotText(b.date, b.window, windows, now)} · {ord(pos)} na fila{b.reviewerId ? ` · avaliador(a): ${nameOf(b.reviewerId) ?? "definido na reserva"}` : ""}{late ? " (janela já encerrada: vai aparecer em pendências para reorganizar)" : ""}. Nenhum card novo é criado.</span>;
}

/** No cronograma da Liderança: materiais da entrega sem reserva de avaliação (abre a entrega para agendar). */
export function UnbookedTag({ tasks, onClick }: { tasks: OpsTask[]; onClick: () => void }) {
  const n = useUnbookedCount(tasks);
  if (!n) return null;
  return <button type="button" className="ra-suggest" onClick={onClick} title="Pretende concluir? Agende a avaliação de cada material"><Icon name="calendar" size="sm" />{n} sem avaliação agendada</button>;
}
