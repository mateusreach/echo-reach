import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Chip, Field, LineTabs, Menu, Select, Switch, TextArea } from "@/components/echo/controls";
import { Drawer, Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { WORK_TONE } from "@/components/echo/blocks";
import { StatusMenu, TaskDrawer } from "@/components/echo/task-drawer";
import { ReviewContentView } from "@/components/echo/review-content";
import { useAccess } from "@/components/echo/session";
import { ReviewPlanner } from "@/components/echo/review-planner";
import { BookReviewModal, CONDITION_TONE, activeBookingOf, useAgenda, useAgendaNow, useAgendaRefresh, useReviewRights, useReviewers } from "@/components/echo/review-agenda";
import { REVIEW_PHRASES } from "@/lib/workspace-data";
import { daysSince, listTaskReviews, listOpsTasks, myName, registerOutsideApproval, remindClient, submitInternalReview, taskContext, DONE, type OpsTask } from "@/lib/ops-data";
import { loadIdentity } from "@/lib/brand-settings-data";
import { moveBooking, saveAgendaSettings, saveWindows } from "@/lib/review-agenda-data";
import {
  addDaysISO, bookingCondition, CONDITION_LABEL, dayName, dayShort, ddmm, isPending, isWorkday, loadOf, mondayOfISO, nextReady, openSlots, orderedWindows, queueOf, readyAfterWindow,
  slotText, stageLabel, WINDOW_KEYS, windowHours, type Booking, type ReviewWindow, type WindowKey, type ZonedNow,
} from "@/lib/review-agenda";
import type { Agenda } from "@/lib/review-agenda-data";

export const Route = createFileRoute("/workspace/avaliacoes")({
  head: () => ({ meta: [{ title: "Avaliações · Workspace · Echo" }, { name: "description", content: "Agenda das avaliações internas e materiais com o cliente." }] }),
  validateSearch: (s: Record<string, unknown>): { avaliar?: string; aba?: Tab } => ({
    avaliar: typeof s.avaliar === "string" ? s.avaliar : undefined,
    aba: ["agendar", "hoje", "semana", "historico", "cliente", "configurar"].includes(String(s.aba)) ? (s.aba as Tab) : undefined,
  }),
  component: Reviews,
});

/**
 * Avaliações internas como agenda:
 * - Agendar: cada pessoa encaixa o que precisa de avaliação nos dias (manhã/tarde) da semana.
 * - Hoje: as quatro janelas do dia, cada uma com a fila na ordem de avaliação (previstos e prontos juntos).
 * - Semana: distribuição e ocupação por dia e janela.
 * - Pendências e "Prontos sem agendamento" sempre visíveis: nada some por falta de reserva.
 * - Histórico (ajustes e aprovados) e "Com o cliente" (avaliação externa) seguem como antes.
 * - Configurar (direção): horários, dias, capacidade e avaliador padrão.
 */
type Tab = "agendar" | "hoje" | "semana" | "historico" | "cliente" | "configurar";
const ADJUST = ["Ajustar texto", "Ajustar informação", "Ajustar estratégia", "Ajustar CTA", "Rever briefing", "Rever formato", "Falta informação", "Precisa complementar"];
const FORMAT_OF: Record<string, string> = { carrossel: "carrossel", post: "estatico", peca: "estatico", stories: "stories", video: "stories" };
const ord = (n: number) => `${n}º`;

function Reviews() {
  const qc = useQueryClient();
  const { session } = useAccess();
  const rights = useReviewRights();
  const [ready, setReady] = useState(false);
  const search = Route.useSearch();
  const [tab, setTab] = useState<Tab>(search.aba ?? "hoje");
  const [open, setOpen] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(search.avaliar ?? null);
  const [outside, setOutside] = useState<OpsTask | null>(null);
  useEffect(() => setReady(true), []);
  const q = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const me = useQuery({ queryKey: ["ops-me"], queryFn: myName, enabled: ready, staleTime: Infinity });
  const agenda = useAgenda();
  const refreshAll = useAgendaRefresh();
  const now = useAgendaNow(agenda.data?.settings.timezone ?? "America/Sao_Paulo");
  const refresh = () => { refreshAll(); void qc.invalidateQueries({ queryKey: ["ops-tasks"] }); };
  if (!ready || q.isLoading || agenda.isLoading) return <div className="stack-lg"><Skeleton h={44} r={14} /><Skeleton h={300} r={22} /></div>;
  if (q.isError || agenda.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as avaliações" actions={<Button variant="secondary" icon="refresh" onClick={() => { q.refetch(); agenda.refetch(); }}>Tentar novamente</Button>} /></div>;
  const all = q.data ?? [];
  const a = agenda.data!;
  const windows = orderedWindows(a.windows);
  const internal = all.filter((t) => t.status === "Avaliação interna");
  const external = all.filter((t) => t.status === "Avaliação externa").sort((x, y) => daysSince(y.since) - daysSince(x.since));
  const taskOf = (id: string) => all.find((t) => t.id === id);
  const active = a.bookings.filter((b) => b.state === "ativo" && taskOf(b.taskId));
  const cond = (b: Booking) => bookingCondition(b, taskOf(b.taskId), windows, now);
  const pending = active.filter((b) => isPending(cond(b))).sort((x, y) => x.date.localeCompare(y.date) || WINDOW_KEYS.indexOf(x.window) - WINDOW_KEYS.indexOf(y.window));
  const nPrev = active.filter((b) => cond(b) === "previsto").length, nReady = active.filter((b) => cond(b) === "pronto").length;
  const unbooked = internal.filter((t) => !activeBookingOf(a, t.id)).sort((x, y) => x.since.localeCompare(y.since));
  const reviewTask = internal.find((t) => t.id === reviewing) ?? null;
  const next = nextReady(a.bookings, all, windows, now);
  const nextUnbooked = unbooked[0];
  const goNext = (except?: string) => {
    const n = nextReady(a.bookings, all, windows, now, except);
    const id = n?.taskId ?? unbooked.find((t) => t.id !== except)?.id ?? null;
    setReviewing(id);
    if (id) toast.message("Próximo pronto para avaliar", { description: taskOf(id)?.title });
  };

  return (
    <div className="stack-lg">
      <LineTabs<Tab> value={tab} onChange={setTab} items={[
        ...(rights.canOrganize ? [{ value: "agendar" as const, label: "Agendar", icon: "plus" as const }] : []),
        { value: "hoje", label: "Hoje", icon: "clock", count: active.filter((b) => b.date === now.date).length },
        { value: "semana", label: "Semana", icon: "calendar" },
        { value: "historico", label: "Ajustes e aprovados", icon: "history" },
        { value: "cliente", label: "Com o cliente", icon: "heart", count: external.length },
        ...(rights.isDirector ? [{ value: "configurar" as const, label: "Configurar", icon: "sliders" as const }] : []),
      ]} />

      {tab === "configurar" && a.mode === "compat" && <div className="ra-full" role="status"><Icon name="info" size="sm" /><span>A agenda já está funcionando: segunda a sexta, quatro janelas por dia (início e final da manhã, início e final da tarde), sem limite de capacidade. Para mudar horários, dias e capacidade, o banco precisa da atualização 20261209090000.</span></div>}

      {(tab === "hoje" || tab === "semana") && <>
        <div className="ra-summary">
          <span><b className="tnum">{nPrev}</b> {nPrev === 1 ? "previsto" : "previstos"}</span>
          <span className="ok"><b className="tnum">{nReady}</b> {nReady === 1 ? "pronto" : "prontos"}</span>
          <span className={pending.length ? "warn" : ""}><b className="tnum">{pending.length}</b> {pending.length === 1 ? "pendência" : "pendências"} de reagendamento</span>
          <span className={unbooked.length ? "warn" : ""}><b className="tnum">{unbooked.length}</b> {unbooked.length === 1 ? "pronto" : "prontos"} sem agendamento</span>
          <span className="e-grow" />
          {rights.canDecide && <Button icon="eye" disabled={!next && !nextUnbooked} onClick={() => setReviewing(next?.taskId ?? nextUnbooked?.id ?? null)}>Avaliar próximo pronto</Button>}
        </div>
        <Attention agenda={a} tasks={all} pending={pending} unbooked={unbooked} now={now} canDecide={rights.canDecide} onOpen={setOpen} onReview={setReviewing} onChanged={refresh} />
        {a.available && (tab === "hoje"
          ? <TodayView agenda={a} tasks={all} now={now} canOrganize={rights.canOrganize} canDecide={rights.canDecide} onOpen={setOpen} onReview={setReviewing} onChanged={refresh} />
          : <WeekView agenda={a} tasks={all} now={now} canOrganize={rights.canOrganize} onOpen={setOpen} onChanged={refresh} />)}
      </>}

      {tab === "agendar" && <ReviewPlanner tasks={all} me={me.data ?? null} myId={session?.userId ?? null} onOpen={setOpen} onChanged={refresh} />}
      {tab === "historico" && <History all={all} onOpen={setOpen} onChanged={refresh} />}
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
      {tab === "configurar" && rights.isDirector && a.mode !== "compat" && <AgendaSettingsPanel agenda={a} onSaved={refresh} />}

      <ReviewDrawer task={reviewTask} canDecide={rights.canDecide} booking={reviewTask ? activeBookingOf(a, reviewTask.id) : null} agenda={a} now={now}
        onClose={() => setReviewing(null)} onDone={(id) => { refresh(); goNext(id); }} onOpen={() => reviewTask && setOpen(reviewTask.id)} />
      <TaskDrawer task={all.find((t) => t.id === open) ?? null} onClose={() => setOpen(null)} onChanged={refresh} />
      <OutsideApproval task={outside} onClose={() => setOutside(null)} onDone={refresh} />
    </div>
  );
}

// ----- Card da fila -------------------------------------------------------------------------------

type CardOpts = { position?: number; showSlot?: boolean; dragging?: boolean; dropBefore?: boolean; canMoveUp?: boolean; canMoveDown?: boolean };
function BookingCard({ b, task, agenda, now, opts, canOrganize, canDecide, onOpen, onReview, onReschedule, onNudge, drag }: {
  b: Booking; task: OpsTask; agenda: Agenda; now: ZonedNow; opts: CardOpts; canOrganize: boolean; canDecide?: boolean;
  onOpen: (id: string) => void; onReview?: (id: string) => void; onReschedule: (b: Booking) => void; onNudge?: (dir: -1 | 1) => void; drag?: Record<string, unknown>;
}) {
  const { nameOf } = useReviewers();
  const windows = orderedWindows(agenda.windows);
  const c = bookingCondition(b, task, windows, now);
  const lateReady = readyAfterWindow(b, windows.find((w) => w.key === b.window), agenda.settings.timezone);
  const deadline = task.orderDue ?? task.due;
  return (
    <article className={`ra-card e-glass c-${c}${opts.dragging ? " dragging" : ""}${opts.dropBefore ? " drop-before" : ""}`} {...drag}>
      {opts.position !== undefined && <span className="review-pos tnum" title="Posição na fila">{opts.position}</span>}
      <div className="ra-card-body">
        <button type="button" className="ra-card-main" onClick={() => onOpen(task.id)} title="Abrir o material original">
          <ClientLogo name={task.brand.name} size="sm" />
          <span style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{task.title}</b><small className="e-caption e-ellipsis" style={{ display: "block" }}>{task.brand.name}{taskContext(task) ? ` · ${taskContext(task)}` : ""}</small></span>
        </button>
        <div className="ra-card-meta">
          <Badge tone={CONDITION_TONE[c]} dot>{CONDITION_LABEL[c]}</Badge>
          <span className="ra-kind">{stageLabel(b.stage)}{b.round > 1 ? ` · ${b.round}ª rodada` : ""}</span>
          <Badge tone={WORK_TONE[task.status] ?? "todo"}>{task.status}</Badge>
          {task.owner && <span className="ra-who" title="Responsável pela produção"><Avatar name={task.owner} size="xs" />{task.owner.split(" ")[0]}</span>}
          {opts.showSlot && <span className="ra-slot"><Icon name="calendar" size="sm" />{slotText(b.date, b.window, windows, now)}</span>}
          {deadline && <span className={`ra-due${deadline < now.date ? " late" : ""}`} title="Prazo de entrega"><Icon name="flag" size="sm" />entrega {ddmm(deadline)}</span>}
          {b.reviewerId && <span className="ra-who" title="Avaliador"><Icon name="eye" size="sm" />{nameOf(b.reviewerId)?.split(" ")[0] ?? "Avaliador"}</span>}
        </div>
        {lateReady && <small className="ra-warn">Ficou pronto depois da janela reservada: precisa de nova organização.</small>}
        {b.note && <small className="e-caption">“{b.note}”</small>}
      </div>
      <div className="ra-card-actions">
        {canOrganize && onNudge && <span className="review-move" role="group" aria-label="Ordem na fila">
          <Button size="sm" variant="ghost" icon="chevUp" aria-label="Subir na fila" disabled={!opts.canMoveUp} onClick={() => onNudge(-1)} />
          <Button size="sm" variant="ghost" icon="chevDown" aria-label="Descer na fila" disabled={!opts.canMoveDown} onClick={() => onNudge(1)} />
        </span>}
        {c !== "previsto" && c !== "previsao_nao_cumprida" && canDecide && onReview && <Button size="sm" icon="eye" onClick={() => onReview(task.id)}>Avaliar</Button>}
        <Menu align="right" trigger={({ toggle }) => <button type="button" className="db-more" aria-label={`Ações de ${task.title}`} onClick={toggle}><Icon name="more" size="sm" /></button>} items={[
          { label: "Abrir material", icon: "external", onSelect: () => onOpen(task.id) },
          ...(canOrganize ? [{ label: "Reagendar ou cancelar", icon: "calendar" as const, onSelect: () => onReschedule(b) }] : []),
        ]} />
      </div>
    </article>
  );
}

// ----- Pendências e prontos sem agendamento (sempre visíveis) -----------------------------------

function Attention({ agenda, tasks, pending, unbooked, now, canDecide, onOpen, onReview, onChanged }: {
  agenda: Agenda; tasks: OpsTask[]; pending: Booking[]; unbooked: OpsTask[]; now: ZonedNow; canDecide: boolean; onOpen: (id: string) => void; onReview: (id: string) => void; onChanged: () => void;
}) {
  const [resched, setResched] = useState<Booking | null>(null);
  const [booking, setBooking] = useState<OpsTask | null>(null);
  const windows = orderedWindows(agenda.windows);
  const taskOf = (id: string) => tasks.find((t) => t.id === id);
  const nextOpen = (ignore?: string) => openSlots(agenda.settings, windows, agenda.bookings, now, { days: 10, ignoreId: ignore }).find((s) => !s.load.full) ?? null;
  const quickMove = async (b: Booking) => {
    const s = nextOpen(b.id);
    if (!s) { setResched(b); return; }
    try { await moveBooking(b.id, s.date, s.window, null); toast.success("Reagendada", { description: `${taskOf(b.taskId)?.title} · ${slotText(s.date, s.window, windows, now)}` }); onChanged(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível reagendar."); onChanged(); }
  };
  if (!pending.length && !unbooked.length) return null;
  const free = nextOpen();
  return (
    <div className="ra-attention">
      {pending.length > 0 && <section className="ra-box warn" aria-label="Pendências de reagendamento">
        <header><Icon name="alert" size="sm" /><b>Pendências</b><span className="e-badge glass tnum">{pending.length}</span><small>A janela terminou. Nada foi marcado como avaliado nem movido sozinho.</small></header>
        <ul>{pending.map((b) => { const t = taskOf(b.taskId)!; const c = bookingCondition(b, t, windows, now); const s = nextOpen(b.id); return (
          <li key={b.id} className="ra-line">
            <ClientLogo name={t.brand.name} size="sm" />
            <button type="button" className="ra-line-main" onClick={() => onOpen(t.id)}><b className="e-ellipsis">{t.title}</b><small className="e-caption">{t.brand.name} · era {slotText(b.date, b.window, windows, now)} · {t.status}</small></button>
            <Badge tone="late">{CONDITION_LABEL[c]}</Badge>
            {c === "avaliacao_pendente" && canDecide && <Button size="sm" icon="eye" onClick={() => onReview(t.id)}>Avaliar</Button>}
            {s && <Button size="sm" variant="secondary" icon="refresh" title="Move só esta reserva, por sua escolha" onClick={() => quickMove(b)}>{slotText(s.date, s.window, windows, now)}</Button>}
            <Button size="sm" variant="ghost" onClick={() => setResched(b)}>Reagendar…</Button>
          </li>
        ); })}</ul>
      </section>}
      {unbooked.length > 0 && <section className="ra-box" aria-label="Prontos sem agendamento">
        <header><Icon name="inbox" size="sm" /><b>Prontos sem agendamento</b><span className="e-badge glass tnum">{unbooked.length}</span><small>Entraram em avaliação interna sem reserva. Continuam aqui até serem organizados ou avaliados.</small></header>
        <ul>{unbooked.map((t) => (
          <li key={t.id} className="ra-line">
            <ClientLogo name={t.brand.name} size="sm" />
            <button type="button" className="ra-line-main" onClick={() => onOpen(t.id)}><b className="e-ellipsis">{t.title}</b><small className="e-caption">{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}{t.owner ? ` · ${t.owner}` : ""} · pronto há {daysSince(t.since)} {daysSince(t.since) === 1 ? "dia" : "dias"}{t.reviewAt ? ` · horário antigo ${new Date(t.reviewAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}</small></button>
            {canDecide && <Button size="sm" variant="ghost" icon="eye" onClick={() => onReview(t.id)}>Avaliar</Button>}
            {agenda.available && <Button size="sm" variant="secondary" icon="calendar" title={free ? `Próxima janela livre: ${slotText(free.date, free.window, windows, now)}` : undefined} onClick={() => setBooking(t)}>Agendar…</Button>}
          </li>
        ))}</ul>
      </section>}
      <BookReviewModal task={resched ? taskOf(resched.taskId) ?? null : null} booking={resched} open={!!resched} onClose={() => setResched(null)} onDone={onChanged} />
      <BookReviewModal task={booking} open={!!booking} onClose={() => setBooking(null)} onDone={onChanged} />
    </div>
  );
}

// ----- Hoje: quatro janelas, fila ordenada --------------------------------------------------------

function useQueueDnD(agenda: Agenda, canOrganize: boolean, onChanged: () => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ date: string; window: WindowKey; before: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const move = async (id: string, date: string, window: WindowKey, before: string | null) => {
    const b = agenda.bookings.find((x) => x.id === id);
    if (!b || before === id || busy) return;
    setBusy(true);
    try { await moveBooking(id, date, window, before); if (b.date !== date || b.window !== window) toast.success("Reagendada", { description: `${dayShort(date)} ${ddmm(date)} · ${orderedWindows(agenda.windows).find((w) => w.key === window)?.label}` }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível mover."); } finally { setBusy(false); onChanged(); }
  };
  const card = (b: Booking) => canOrganize ? {
    draggable: true,
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.id); setDragId(b.id); },
    onDragEnd: () => { setDragId(null); setOver(null); },
    onDragOver: (e: React.DragEvent) => { if (dragId && dragId !== b.id) { e.preventDefault(); e.stopPropagation(); setOver({ date: b.date, window: b.window, before: b.id }); } },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); const id = dragId; setDragId(null); setOver(null); if (id) void move(id, b.date, b.window, b.id); },
  } : {};
  const zone = (date: string, window: WindowKey) => canOrganize ? {
    onDragOver: (e: React.DragEvent) => { if (dragId) { e.preventDefault(); setOver((o) => (o && o.date === date && o.window === window && o.before ? o : { date, window, before: null })); } },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); const id = dragId; setDragId(null); setOver(null); if (id) void move(id, date, window, null); },
  } : {};
  return { dragId, over, move, card, zone, busy };
}

function TodayView({ agenda, tasks, now, canOrganize, canDecide, onOpen, onReview, onChanged }: {
  agenda: Agenda; tasks: OpsTask[]; now: ZonedNow; canOrganize: boolean; canDecide: boolean; onOpen: (id: string) => void; onReview: (id: string) => void; onChanged: () => void;
}) {
  const [day, setDay] = useState(now.date);
  const [resched, setResched] = useState<Booking | null>(null);
  const windows = orderedWindows(agenda.windows);
  const dnd = useQueueDnD(agenda, canOrganize, onChanged);
  const taskOf = (id: string) => tasks.find((t) => t.id === id);
  const step = (n: number) => { let d = addDaysISO(day, n); for (let i = 0; i < 7 && !isWorkday(agenda.settings, d); i++) d = addDaysISO(d, n); setDay(d); };
  const unconfigured = windows.every((w) => !w.start && w.capacity === null);
  return (
    <div className="stack">
      <div className="e-row between wrap" style={{ gap: 10 }}>
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Dia anterior" onClick={() => step(-1)} />
          <b className="db-day">{dayName(day, now)} · {new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" })}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próximo dia" onClick={() => step(1)} />
          {day !== now.date && <button type="button" className="e-link" onClick={() => setDay(now.date)}>Hoje</button>}
        </div>
        <span className="e-caption">Arraste para reordenar ou mudar de janela (as setas fazem o mesmo pelo teclado). A ordem vale para todos.</span>
      </div>
      {!isWorkday(agenda.settings, day) && <span className="e-caption ra-hint"><Icon name="info" size="sm" /> Dia sem avaliações na configuração da direção.</span>}
      {unconfigured && <span className="e-caption ra-hint"><Icon name="info" size="sm" /> Horários e capacidade das janelas ainda não foram configurados pela direção: as janelas aceitam materiais sem limite.</span>}
      <div className="ra-day-grid">
        {windows.map((w) => {
          const queue = queueOf(agenda.bookings, day, w.key).filter((b) => taskOf(b.taskId));
          const load = loadOf(agenda.bookings, day, w);
          const ready = queue.filter((b) => taskOf(b.taskId)?.status === "Avaliação interna").length;
          return (
            <section key={w.key} className={`ra-window e-glass${!w.active ? " off" : ""}${dnd.over?.date === day && dnd.over.window === w.key && !dnd.over.before ? " drop" : ""}`} {...dnd.zone(day, w.key)} aria-label={w.label}>
              <header>
                <b>{w.label}</b><small>{windowHours(w) ?? "horário a definir"}</small>
                <span className={`ra-load${load.over ? " over" : load.full ? " full" : ""}`} title="Previstos e prontos reservam capacidade">{load.capacity === null ? `${load.used} na fila` : `${load.used}/${load.capacity}`}</span>
              </header>
              {load.capacity !== null && <span className="ra-bar"><i style={{ width: `${Math.min(100, (load.used / Math.max(1, load.capacity)) * 100)}%` }} className={load.over ? "over" : ""} /></span>}
              {load.over && <small className="ra-warn" role="alert">Sobrecarga: {load.used - (load.capacity ?? 0)} acima da capacidade. Reagende algum material se precisar.</small>}
              {queue.length > 0 && <small className="e-caption tnum">{ready} pronto{ready === 1 ? "" : "s"} · {queue.length - ready} previsto{queue.length - ready === 1 ? "" : "s"}</small>}
              {queue.length === 0 ? <span className="db-empty">{dnd.dragId ? "Solte aqui" : w.active ? "Livre" : "Janela desativada"}</span> : <div className="ra-queue">
                {queue.map((b, i) => <BookingCard key={b.id} b={b} task={taskOf(b.taskId)!} agenda={agenda} now={now} canOrganize={canOrganize} canDecide={canDecide}
                  opts={{ position: i + 1, dragging: dnd.dragId === b.id, dropBefore: dnd.over?.before === b.id && dnd.dragId !== b.id, canMoveUp: i > 0 && !dnd.busy, canMoveDown: i < queue.length - 1 && !dnd.busy }}
                  onOpen={onOpen} onReview={onReview} onReschedule={setResched} drag={dnd.card(b)}
                  onNudge={(dir) => void dnd.move(b.id, day, w.key, dir === -1 ? queue[i - 1].id : queue[i + 2]?.id ?? null)} />)}
              </div>}
            </section>
          );
        })}
      </div>
      <BookReviewModal task={resched ? taskOf(resched.taskId) ?? null : null} booking={resched} open={!!resched} onClose={() => setResched(null)} onDone={onChanged} />
    </div>
  );
}

// ----- Semana: distribuição e capacidade ----------------------------------------------------------

function WeekView({ agenda, tasks, now, canOrganize, onOpen, onChanged }: { agenda: Agenda; tasks: OpsTask[]; now: ZonedNow; canOrganize: boolean; onOpen: (id: string) => void; onChanged: () => void }) {
  const [week, setWeek] = useState(mondayOfISO(now.date));
  const [resched, setResched] = useState<Booking | null>(null);
  const windows = orderedWindows(agenda.windows);
  const dnd = useQueueDnD(agenda, canOrganize, onChanged);
  const taskOf = (id: string) => tasks.find((t) => t.id === id);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysISO(week, i)).filter((d) => isWorkday(agenda.settings, d) || agenda.bookings.some((b) => b.state === "ativo" && b.date === d)), [week, agenda]);
  return (
    <div className="stack">
      <div className="e-row" style={{ gap: 6 }}>
        <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Semana anterior" onClick={() => setWeek(addDaysISO(week, -7))} />
        <b className="db-day">Semana {ddmm(week)} – {ddmm(addDaysISO(week, 6))}</b>
        <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próxima semana" onClick={() => setWeek(addDaysISO(week, 7))} />
        {week !== mondayOfISO(now.date) && <button type="button" className="e-link" onClick={() => setWeek(mondayOfISO(now.date))}>Esta semana</button>}
      </div>
      <div className="ra-week" style={{ ["--cols" as string]: days.length }} role="table" aria-label="Avaliações da semana por dia e janela">
        <div className="ra-wh" role="row"><span role="columnheader" />{days.map((d) => <span key={d} role="columnheader" className={d === now.date ? "today" : ""}>{dayShort(d)} <b className="tnum">{ddmm(d)}</b></span>)}</div>
        {windows.map((w) => (
          <div key={w.key} className="ra-wr" role="row">
            <span className="ra-wl" role="rowheader"><b>{w.label}</b><small>{windowHours(w) ?? "a definir"}{w.capacity !== null ? ` · até ${w.capacity}` : ""}</small></span>
            {days.map((d) => {
              const queue = queueOf(agenda.bookings, d, w.key).filter((b) => taskOf(b.taskId));
              const load = loadOf(agenda.bookings, d, w);
              return (
                <div key={d} role="cell" className={`ra-cell${load.over ? " over" : load.full ? " full" : ""}${!w.active || !isWorkday(agenda.settings, d) ? " off" : ""}${dnd.over?.date === d && dnd.over.window === w.key ? " drop" : ""}`} {...dnd.zone(d, w.key)}>
                  <span className="ra-cell-load tnum">{load.capacity === null ? (queue.length ? queue.length : "") : `${load.used}/${load.capacity}`}</span>
                  {queue.map((b, i) => { const t = taskOf(b.taskId)!; const c = bookingCondition(b, t, windows, now); return (
                    <button key={b.id} type="button" className={`ra-mini c-${c}${dnd.dragId === b.id ? " dragging" : ""}`} {...dnd.card(b)} onClick={() => onOpen(t.id)} title={`${i + 1}º · ${t.title} · ${t.brand.name} · ${CONDITION_LABEL[c]} · ${t.status}`}>
                      <i aria-hidden="true" /><span className="e-ellipsis">{t.brand.name.split(" ")[0]} · {t.title}</span>
                      {canOrganize && <span className="ra-mini-x" role="button" tabIndex={0} aria-label={`Reagendar ${t.title}`} onClick={(e) => { e.stopPropagation(); setResched(b); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); setResched(b); } }}><Icon name="calendar" size="sm" /></span>}
                    </button>
                  ); })}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="ra-legend e-caption"><span><i className="c-previsto" />Previsto</span><span><i className="c-pronto" />Pronto para avaliar</span><span><i className="c-previsao_nao_cumprida" />Pendência</span><span>Capacidade: previstos + prontos / limite da janela</span></div>
      <BookReviewModal task={resched ? taskOf(resched.taskId) ?? null : null} booking={resched} open={!!resched} onClose={() => setResched(null)} onDone={onChanged} />
    </div>
  );
}

// ----- Histórico: ajustes e aprovados -------------------------------------------------------------

function History({ all, onOpen, onChanged }: { all: OpsTask[]; onOpen: (id: string) => void; onChanged: () => void }) {
  const { nameOf } = useReviewers();
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const lastAdjust = (t: OpsTask) => (t.note ?? "").split("\n").reverse().find((l) => l.startsWith("Ajuste pedido:"))?.replace("Ajuste pedido:", "").trim();
  const cols = [
    { key: "ajuste", title: "Em ajuste", hint: "Voltou para a equipe · agende a nova rodada", tone: "var(--danger, #dc2626)", items: all.filter((t) => t.status === "Ajuste" && !!t.reviewOwnerId) },
    { key: "aprovadas", title: "Aprovadas", hint: "Últimos 7 dias", tone: "var(--ok, #16a34a)", items: all.filter((t) => t.status === DONE && !!t.reviewOwnerId && (t.completedAt ?? "").slice(0, 10) >= weekAgo).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")) },
  ];
  return (
    <div className="rb-board two" role="list" aria-label="Ajustes e aprovados">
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
                </div>
                {c.key === "ajuste" && lastAdjust(t) && <p className="rb-adjust">{lastAdjust(t)}</p>}
                {c.key === "ajuste" && <span className="rb-actions"><StatusMenu task={t} onChanged={onChanged} /></span>}
              </article>
            ))}
          </div>
        </section>
      ))}
      <p className="e-caption" style={{ gridColumn: "1 / -1", margin: 0 }}>O passo a passo de cada material (rodadas, decisões e reservas) fica no detalhe dele. <Link to="/workspace/demandas" className="e-link">Ver todas as demandas</Link></p>
    </div>
  );
}

// ----- Configuração (direção) ---------------------------------------------------------------------

const ZONES = ["America/Sao_Paulo", "America/Manaus", "America/Cuiaba", "America/Recife", "America/Fortaleza", "America/Belem", "America/Rio_Branco", "America/Noronha", "Europe/Lisbon", "UTC"];
function AgendaSettingsPanel({ agenda, onSaved }: { agenda: Agenda; onSaved: () => void }) {
  const { reviewers } = useReviewers();
  const [tz, setTz] = useState(agenda.settings.timezone);
  const [days, setDays] = useState<number[]>(agenda.settings.weekdays);
  const [rev, setRev] = useState(agenda.settings.defaultReviewerId ?? "");
  const [wins, setWins] = useState<ReviewWindow[]>(orderedWindows(agenda.windows));
  const [busy, setBusy] = useState(false);
  const set = (k: WindowKey, patch: Partial<ReviewWindow>) => setWins((list) => list.map((w) => (w.key === k ? { ...w, ...patch } : w)));
  const save = async () => {
    setBusy(true);
    try { await saveAgendaSettings({ timezone: tz, weekdays: days, defaultReviewerId: rev || null }); await saveWindows(wins); toast.success("Agenda configurada", { description: "Vale para toda a equipe a partir de agora. Nenhuma reserva foi movida." }); onSaved(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  return (
    <section className="settings-section e-glass stack" style={{ gap: 16 }}>
      <div><h3 className="e-h4" style={{ margin: 0 }}>Disponibilidade da direção para avaliar</h3><p className="e-caption" style={{ margin: "4px 0 0" }}>Horários, dias e quantos materiais cabem em cada janela. Mudar a capacidade não remaneja reservas: a sobrecarga aparece na agenda.</p></div>
      <div className="grid-2" style={{ gap: 12 }}>
        <Select label="Fuso horário" value={tz} onChange={setTz} options={[...new Set([tz, ...ZONES])].map((z) => ({ value: z, label: z.replace("_", " ") }))} />
        <Select label="Avaliador padrão" value={rev} onChange={setRev} icon="eye" options={[{ value: "", label: "Direção pelo cadastro (automático)" }, ...reviewers.map((p) => ({ value: p.id, label: p.name }))]} />
      </div>
      <div className="e-field"><span className="e-field-label">Dias com avaliação</span>
        <div className="e-row wrap" style={{ gap: 6 }} role="group" aria-label="Dias com avaliação">{[1, 2, 3, 4, 5, 6, 0].map((d) => <Chip key={d} pressed={days.includes(d)} onClick={() => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}>{["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][d]}</Chip>)}</div>
      </div>
      <div className="ra-settings-wins">
        {wins.map((w) => (
          <div key={w.key} className="ra-settings-win">
            <Field label="Janela" value={w.label} onChange={(e) => set(w.key, { label: e.target.value })} />
            <Field label="Início" type="time" value={w.start?.slice(0, 5) ?? ""} onChange={(e) => set(w.key, { start: e.target.value || null })} />
            <Field label="Fim" type="time" value={w.end?.slice(0, 5) ?? ""} onChange={(e) => set(w.key, { end: e.target.value || null })} />
            <Field label="Capacidade" type="number" min={0} max={50} placeholder="sem limite" value={w.capacity === null ? "" : String(w.capacity)} onChange={(e) => set(w.key, { capacity: e.target.value === "" ? null : Math.max(0, Math.min(50, Number(e.target.value))) })} />
            <Switch label="Ativa" checked={w.active} onChange={(v) => set(w.key, { active: v })} />
          </div>
        ))}
      </div>
      <div className="e-row" style={{ gap: 8 }}><Button icon="check" loading={busy} onClick={save}>Salvar configuração</Button><span className="e-caption">Quem pode avaliar: administradores e quem tem “Avaliações internas · Aprovar” (Equipe → permissões).</span></div>
    </section>
  );
}

// ----- Avaliar uma peça ----------------------------------------------------------------------

function ReviewDrawer({ task: t, canDecide, booking, agenda, now, onClose, onDone, onOpen }: { task: OpsTask | null; canDecide: boolean; booking: Booking | null; agenda: Agenda; now: ZonedNow; onClose: () => void; onDone: (id: string) => void; onOpen: () => void }) {
  const identity = useQuery({ queryKey: ["identity", t?.brand.slug], queryFn: () => loadIdentity(t!.brand.slug, t!.brand.id), staleTime: 60_000, enabled: !!t });
  const [checked, setChecked] = useState<string[]>([]);
  const [phrases, setPhrases] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"aprovado" | "ajuste" | null>(null);
  const history = useQuery({ queryKey: ["task-reviews", t?.id], queryFn: () => listTaskReviews(t!.id), enabled: !!t });
  useEffect(() => { setChecked([]); setPhrases([]); setComment(""); }, [t?.id]);
  if (!t) return <Drawer open={false} onClose={onClose} title="" />;
  const windows = orderedWindows(agenda.windows);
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
      toast.success(decision === "ajuste" ? "Ajuste pedido · rodada concluída" : "Aprovado · etapa concluída", { description: decision === "ajuste" ? `${t.title}: a equipe pode agendar a próxima rodada no próprio material.` : t.title });
      onDone(t.id);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível registrar."); } finally { setBusy(null); }
  };
  return (
    <Drawer open={!!t} onClose={onClose} eyebrow={`Avaliação interna · ${t.brand.name}${taskContext(t) ? ` · ${taskContext(t)}` : ""}`} title={t.title}
      footer={canDecide
        ? <><Button variant="secondary" icon="edit" loading={busy === "ajuste"} disabled={!!busy} onClick={() => decide("ajuste")}>Pedir ajuste</Button><Button icon="check" loading={busy === "aprovado"} disabled={!!busy} onClick={() => decide("aprovado")}>Aprovar etapa</Button></>
        : <span className="e-caption ra-hint"><Icon name="lock" size="sm" /> Você pode organizar a agenda; a decisão é da direção ou de um avaliador autorizado.</span>}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="e-row wrap" style={{ gap: 6 }}>
          {t.owner && <Badge tone="glass" icon="user">Feito por {t.owner}</Badge>}
          {booking ? <Badge tone="review" icon="calendar">{slotText(booking.date, booking.window, windows, now)} · {booking.round}ª rodada</Badge> : <Badge tone="glass">Sem reserva</Badge>}
          {t.likeMaterial ? <Badge tone="glass" icon="heart">Envio ao Like é manual · {t.likeMaterial}</Badge> : <Badge tone="glass">Aprovar conclui só esta etapa</Badge>}
          <button type="button" className="e-link" onClick={onOpen}>Abrir material</button>
        </div>
        {t.note && <div className="review-note"><span className="e-label">Observações da equipe</span><p className="e-small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.note}</p></div>}
        {booking?.note && <div className="review-note"><span className="e-label">Observação da reserva</span><p className="e-small" style={{ margin: 0 }}>{booking.note}</p></div>}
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
        {canDecide && <>
          <div className="e-stack" style={{ gap: 6 }}>
            <span className="e-label">Frases rápidas</span>
            <div className="e-row wrap" style={{ gap: 6 }}>{REVIEW_PHRASES.map((p) => <Chip key={p} pressed={phrases.includes(p)} onClick={() => toggle(p)}>{p}</Chip>)}</div>
          </div>
          <TextArea label="Comentário" optional rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </>}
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
