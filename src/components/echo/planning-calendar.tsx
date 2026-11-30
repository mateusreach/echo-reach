// ---------------------------------------------------------------------------
// Echo · Calendário de planejamento do cliente
// A equipe monta o mês (conteúdos, ações, campanhas, WhatsApp, eventos, datas),
// produz cada conteúdo dentro do card dele, revisa e só então salva e envia os
// conteúdos prontos para aprovação. Feriados, datas comerciais, datas do ramo e
// o aniversário da marca aparecem sozinhos, conforme as configurações.
// ---------------------------------------------------------------------------
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Checkbox, Chip, Field, Menu, Segmented, Select, Switch, TextArea } from "./controls";
import { Drawer, Modal } from "./overlays";
import { Icon } from "./icon";
import { PeriodNavigator } from "./operations";
import { MonthPlanPanel } from "./month-plan";
import { datesBetween, type CalDate } from "@/lib/commercial-dates";
import { listPickable } from "@/lib/team-data";
import { inspectFile, uploadAsset, type ItemKind } from "@/lib/like-data";
import { useLikeSuspended } from "@/lib/modules";
import { driveFolder } from "@/lib/drive-media";
import {
  ENTRY_KINDS, ENTRY_STATUS, FORMATS, REVIEW_STATUS, blankReview, whoAmI, deleteEntry, fillMonth, kindMeta, loadCalendar, monthEnd, monthStart, moveEntry, newChecklist, readiness, saveEntry, saveMonth, sendMonth, blockersFor, sendForReview, stageOf, stageMeta, POST_STAGES, PAUTA_STATUS, type ReviewSend, type ReviewStage,
  type CalEntry, type CalendarData, type EntryInput, type EntryKind, type EntryStatus, type ReviewNote, type ReviewStatus,
} from "@/lib/content-calendar-data";

const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const WEEKDAY_JS = [1, 2, 3, 4, 5, 6, 0];
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const DATE_TONE: Record<string, string> = { feriado: "var(--danger)", comercial: "var(--env-like)", segmento: "var(--env-360)", aniversario: "var(--env-brand)", marca: "var(--env-brand)", outro: "var(--ink-3)" };
const covers = (x: { start: string; end: string | null }, iso: string) => x.start <= iso && (x.end ?? x.start) >= iso;

const blankEntry = (kind: EntryKind, date: string): EntryInput => ({
  kind, title: "", start: date, end: null, time: kind === "conteudo" ? "11:00" : null, color: null, notes: null,
  format: kind === "conteudo" ? "post" : null, channel: kind === "conteudo" ? "Instagram" : null, campaignId: null, status: "rascunho",
  briefing: null, caption: null, cta: null, hashtags: null, owner: null, files: [], checklist: kind === "conteudo" ? newChecklist("post") : [],
  objective: null, driveUrl: null, references: null, review: blankReview(),
});

export function PlanningCalendar({ brandSlug, initialMonth, openEntryId }: { brandSlug: string; /** "AAAA-MM" */ initialMonth?: string; openEntryId?: string }) {
  const qc = useQueryClient();
  const [cursor, setCursor] = useState(() => { if (initialMonth && /^\d{4}-\d{2}/.test(initialMonth)) return `${initialMonth.slice(0, 7)}-01`; const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; });
  const [opened, setOpened] = useState<string | null>(null);
  const [view, setView] = useState<"mes" | "status" | "quadro" | "lista">("mes");
  const [kinds, setKinds] = useState<EntryKind[]>([]);
  const [showDates, setShowDates] = useState(true);
  const [editing, setEditing] = useState<EntryInput | null>(null);
  const [filling, setFilling] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [goal, setGoal] = useState<string | null>(null);
  // Seleção de conteúdos para mandar à avaliação (com link próprio).
  // Duas avaliações do cliente: a pauta (ideia, antes de produzir) e o post final (arte e legenda).
  const [selecting, setSelecting] = useState<ReviewStage | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [onlyApproved, setOnlyApproved] = useState(false);
  const key = ["calendar-plan", brandSlug, cursor];
  const q = useQuery({ queryKey: key, queryFn: () => loadCalendar(brandSlug, cursor) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["calendar-plan", brandSlug] });
  const d = q.data;
  useEffect(() => { setGoal(null); }, [cursor]);
  // Veio do calendário de posts da agência: abre o card do post escolhido.
  useEffect(() => {
    if (!openEntryId || opened === openEntryId || !d) return;
    const e = d.entries.find((x) => x.id === openEntryId);
    if (e) { setEditing({ ...e }); setOpened(openEntryId); }
  }, [openEntryId, opened, d]);

  const days = useMemo(() => {
    const first = new Date(`${cursor}T12:00`);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first); start.setDate(first.getDate() - offset);
    const end = new Date(`${monthEnd(cursor)}T12:00`);
    const tail = 6 - ((end.getDay() + 6) % 7);
    const total = offset + end.getDate() + tail;
    return Array.from({ length: total }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return isoOf(x); });
  }, [cursor]);
  const dates: CalDate[] = useMemo(() => (d ? datesBetween(days[0], days[days.length - 1], { agency: d.agency, client: d.client, custom: d.custom }) : []), [d, days]);

  if (q.isLoading) return <Skeleton h={560} r={24} />;
  if (q.isError || !d) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar o planejamento" text={q.error instanceof Error ? q.error.message : undefined} actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>} /></div>;

  const shown = d.entries.filter((e) => (!kinds.length || kinds.includes(e.kind)) && (!onlyApproved || (e.kind === "conteudo" && e.status === "aprovado")));
  const content = d.entries.filter((e) => e.kind === "conteudo" && e.start.startsWith(cursor.slice(0, 7)));
  const ready = content.filter((e) => e.status === "pronto" && !e.likeItemId);
  const ranges = shown.filter((e) => kindMeta(e.kind).range && e.end && e.kind !== "conteudo");
  const singles = (iso: string) => shown.filter((e) => !(kindMeta(e.kind).range && e.end && e.kind !== "conteudo") && e.start === iso).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const step = (n: number) => setCursor((c) => { const [y, m] = c.split("-").map(Number); const x = new Date(y, m - 1 + n, 1); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-01`; });
  const label = new Date(`${cursor}T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const approved = content.filter((e) => e.status === "aprovado");
  const pautaOk = content.filter((e) => e.pauta?.status === "aprovada" && e.status !== "aprovado");
  const canPick = (e: CalEntry) => !!selecting && !blockersFor(selecting)(e).length;
  const eligible = content.filter(canPick);
  const pickedEntries = d.entries.filter((e) => picked.includes(e.id));
  const toggle = (e: CalEntry) => {
    const why = selecting ? blockersFor(selecting)(e) : [];
    if (why.length) { toast.info(`${e.title}: ${why[0]}`); return; }
    setPicked((x) => (x.includes(e.id) ? x.filter((y) => y !== e.id) : [...x, e.id]));
  };
  const stopSelecting = () => { setSelecting(null); setPicked([]); };
  const startSelecting = (st: ReviewStage) => { setSelecting(st); setPicked([]); };
  const open = (e: CalEntry) => (selecting ? toggle(e) : setEditing({ ...e }));
  const moveStage = async (id: string, st: (typeof POST_STAGES)[number]) => {
    const e = d.entries.find((x) => x.id === id);
    if (!e || !st.status || stageOf(e) === st.value) return;
    if (e.likeItemId) { toast.error("Este post já foi enviado ao cliente. O andamento agora vem da aprovação no Like."); return; }
    try { await saveEntry(d.brand.id, { ...e, status: st.status }); refresh(); toast.success(`${e.title} foi para ${st.label}`); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível mover."); }
  };
  const monthContent = shown.filter((e) => e.kind === "conteudo" && e.start.startsWith(cursor.slice(0, 7)));
  const add = (kind: EntryKind, date = d.entries.length ? cursor : isoOf(new Date()) >= cursor && isoOf(new Date()) <= monthEnd(cursor) ? isoOf(new Date()) : cursor) => setEditing(blankEntry(kind, date));
  const drop = async (id: string, iso: string) => {
    const e = d.entries.find((x) => x.id === id);
    if (!e || e.start === iso) return;
    if (e.likeItemId) { toast.error("Este conteúdo já foi enviado ao cliente. Mude a data pelo Like."); return; }
    try { await moveEntry(e, iso); refresh(); toast.success(`${e.title} foi para ${ddmm(iso)}`); } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível mover."); }
  };
  const saveGoal = async () => {
    try { await saveMonth(d.brand.id, d.brand.slug, cursor, { goal: goal ?? d.month.goal ?? "", status: d.month.status === "enviado" ? "enviado" : "rascunho" }); setGoal(null); refresh(); toast.success("Rascunho do mês salvo"); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível salvar."); }
  };
  const statusLabel = d.month.status === "enviado" ? "Enviado para aprovação" : d.month.status === "em_revisao" ? "Em revisão" : "Rascunho";

  return (
    <div className="stack-lg">
      <div className="plan-head e-glass">
        <div className="e-row between wrap" style={{ gap: 10 }}>
          <div className="e-row wrap" style={{ gap: 8, alignItems: "center" }}>
            <Badge tone={d.month.status === "enviado" ? "approved" : d.month.status === "em_revisao" ? "review" : "draft"} dot>{statusLabel}</Badge>
            <span className="e-caption tnum">{content.length} conteúdo(s) · {content.filter((e) => e.pauta?.status === "aprovada" || e.status === "aprovado").length} pauta(s) aprovada(s) · {approved.length} post(s) aprovado(s) · {d.entries.filter((e) => e.kind !== "conteudo").length} ação(ões), campanha(s) e datas</span>
          </div>
          <div className="e-row wrap" style={{ gap: 6 }}>
            <Menu align="right" trigger={({ toggle }) => <Button icon="plus" onClick={toggle}>Novo</Button>}
              items={[{ title: "Adicionar ao mês" }, ...ENTRY_KINDS.map((k) => ({ label: k.label, icon: k.icon, onSelect: () => add(k.value) }))]} />
            <Button variant="secondary" icon="wand" onClick={() => setFilling(true)}>Preencher o mês</Button>
            {selecting ? <Button icon="x" onClick={stopSelecting}>Sair da seleção</Button> : (
              <Menu align="right" trigger={({ toggle }) => <Button variant="secondary" icon="send" iconRight="chevDown" onClick={toggle}>Enviar para avaliação</Button>}
                items={[{ title: "O que o cliente vai avaliar" },
                  { label: "1 · Pauta (ideia, antes de produzir)", icon: "edit", onSelect: () => startSelecting("pauta") },
                  { label: "2 · Post final (arte e legenda)", icon: "image", onSelect: () => startSelecting("post") }]} />
            )}
            <Button variant="secondary" icon="checks" onClick={() => setReviewing(true)}>Revisar o mês</Button>
          </div>
        </div>
        <div className="plan-goal">
          <Field label="Objetivo e foco do mês" optional value={goal ?? d.month.goal ?? ""} placeholder="Ex.: lançar a coleção de verão e reforçar a lista VIP no WhatsApp" onChange={(e) => setGoal(e.target.value)} />
          <Button variant="ghost" icon="check" disabled={goal === null} onClick={saveGoal}>Salvar rascunho</Button>
        </div>
        <MonthPlanPanel data={d} cursor={cursor} onSaved={refresh} />
      </div>

      <div className="e-row between wrap" style={{ gap: 10 }}>
        <PeriodNavigator label={label} unit="mês" onPrevious={() => step(-1)} onNext={() => step(1)} onToday={() => { const n = new Date(); setCursor(`${n.getFullYear()}-${pad(n.getMonth() + 1)}-01`); }} current={cursor.slice(0, 7) === isoOf(new Date()).slice(0, 7)} />
        <div className="e-row wrap" style={{ gap: 6 }}>
          {ENTRY_KINDS.map((k) => <Chip key={k.value} icon={k.icon} pressed={kinds.includes(k.value)} onClick={() => setKinds((x) => (x.includes(k.value) ? x.filter((y) => y !== k.value) : [...x, k.value]))}>{k.label}</Chip>)}
          <Chip icon="checkCircle" pressed={onlyApproved} count={approved.length} onClick={() => setOnlyApproved(!onlyApproved)}>Aprovados</Chip>
          <Chip icon="star" pressed={showDates} onClick={() => setShowDates(!showDates)}>Datas</Chip>
          <Link to="/agencia/configuracoes" search={{ secao: "clientes", cliente: brandSlug, aba: "calendario" } as never} className="e-btn ghost sm" title="Ramo, aniversário e datas deste cliente"><Icon name="sliders" size="sm" /> Datas do cliente</Link>
          <Segmented value={view} onChange={setView} label="Visualização" items={[{ value: "mes", label: "Calendário", icon: "calendar" }, { value: "status", label: "Status", icon: "kanban" }, { value: "quadro", label: "Quadro", icon: "grid" }, { value: "lista", label: "Lista", icon: "list" }]} />
        </div>
      </div>

      {showDates && dates.some((x) => x.span === "mes" && x.start.startsWith(cursor.slice(0, 7))) && (
        <div className="plan-month-dates"><span className="e-label">Neste mês</span>{dates.filter((x) => x.span === "mes" && x.start.startsWith(cursor.slice(0, 7))).map((x) => <span key={x.key} className={`plan-date k-${x.kind}`} style={{ ["--c" as string]: DATE_TONE[x.kind] }}>{x.title}</span>)}</div>
      )}
      {selecting && (
        <div className={`plan-pick-bar e-glass st-${selecting}`} role="region" aria-label="Seleção para avaliação">
          <span className="e-grow" style={{ minWidth: 220 }}>
            <b>{selecting === "pauta" ? "Avaliação da pauta" : "Avaliação do post final"} · {picked.length} selecionado(s)</b>
            <span className="e-caption" style={{ display: "block" }}>{selecting === "pauta" ? "O cliente aprova a ideia antes da produção. Não precisa de arte: basta o objetivo ou o roteiro." : "O cliente aprova o post pronto. Vão os que têm arte (ou texto, em roteiros e textos)."}</span>
          </span>
          {selecting === "post" && <Button size="sm" variant="ghost" onClick={() => setPicked(eligible.filter((e) => e.status === "pronto").map((e) => e.id))}>Marcar os prontos</Button>}
          <Button size="sm" variant="ghost" disabled={!eligible.length} onClick={() => setPicked(eligible.map((e) => e.id))}>Marcar {selecting === "pauta" ? "todas" : "todos"} do mês ({eligible.length})</Button>
          {picked.length > 0 && <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Limpar</Button>}
          <Button size="sm" icon="send" disabled={!picked.length} onClick={() => setSending(true)}>Enviar {selecting === "pauta" ? "pauta" : "posts"} ({picked.length})</Button>
        </div>
      )}
      {view === "mes" && !selecting && (pautaOk.length > 0 || approved.length > 0 || content.some((e) => e.pauta?.status === "com_cliente")) && (
        <div className="plan-legend e-caption" aria-label="Legenda">
          <span><i className="plan-pauta p-com_cliente"><Icon name="edit" size="sm" /></i> Pauta com o cliente</span>
          <span><i className="plan-pauta p-ajustes"><Icon name="edit" size="sm" /></i> Ajustes na pauta</span>
          <span><i className="plan-pauta p-aprovada"><Icon name="edit" size="sm" /></i> Pauta aprovada · pode produzir</span>
          <span><i className="plan-ok"><Icon name="check" size="sm" /></i> Post aprovado · pronto para publicar</span>
        </div>
      )}
      {view === "mes" ? (
        <div className="plan-grid" role="grid" aria-label={`Planejamento de ${label}`}>
          {WEEK.map((w) => <span key={w} className="plan-wd e-label" role="columnheader">{w}</span>)}
          {days.map((iso) => {
            const inMonth = iso.startsWith(cursor.slice(0, 7));
            // Datas de mês inteiro ficam na linha "Neste mês"; as de semana aparecem no 1º dia e nas segundas.
            const dayDates = showDates ? dates.filter((x) => x.span !== "mes" && covers(x, iso) && (x.span === "dia" || x.start === iso || new Date(`${iso}T12:00`).getDay() === 1)) : [];
            const dayRanges = ranges.filter((e) => covers(e, iso));
            const list = singles(iso);
            const today = iso === isoOf(new Date());
            return (
              <div key={iso} role="gridcell" className={`plan-day${inMonth ? "" : " out"}${today ? " today" : ""}`}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/x-cal"); if (id) drop(id, iso); }}>
                <header>
                  <b className="tnum">{Number(iso.slice(8))}</b>
                  <button type="button" className="plan-add" aria-label={`Adicionar em ${ddmm(iso)}`} onClick={() => setEditing(blankEntry("conteudo", iso))}><Icon name="plus" size="sm" /></button>
                </header>
                {dayRanges.map((e) => (
                  <button key={e.id} type="button" className={`plan-band${e.start === iso ? " first" : ""}${(e.end ?? e.start) === iso ? " last" : ""}`} style={{ ["--c" as string]: e.color ?? kindMeta(e.kind).color }} onClick={() => open(e)} draggable onDragStart={(ev) => ev.dataTransfer.setData("text/x-cal", e.id)}
                    title={`${kindMeta(e.kind).label}: ${e.title} (${ddmm(e.start)}–${ddmm(e.end!)})`}>
                    {(e.start === iso || new Date(`${iso}T12:00`).getDay() === 1) ? e.title : " "}
                  </button>
                ))}
                {d.month.plan.shoots.filter((g) => g.date === iso).map((g) => <span key={g.id} className={`plan-shoot${g.done ? " done" : ""}`} title={`Gravação: ${g.title}${g.time ? ` · ${g.time}` : ""}${g.place ? ` · ${g.place}` : ""}`}><Icon name="video" size="sm" /> {g.time ? `${g.time} ` : ""}{g.title}</span>)}
                {d.month.plan.tasks.filter((t) => t.due === iso && !t.done).map((t) => <span key={t.id} className={`plan-due${t.important ? " imp" : ""}`} title={`Prazo: ${t.text}${t.owner ? ` · ${t.owner}` : ""}`}><Icon name={t.important ? "flag" : "checks"} size="sm" /> {t.text}</span>)}
                {dayDates.map((x) => <span key={x.key} className={`plan-date k-${x.kind}`} style={{ ["--c" as string]: DATE_TONE[x.kind] }} title={`${x.title}${x.span !== "dia" ? ` (${ddmm(x.start)}–${ddmm(x.end)})` : ""}`}>{x.title}</span>)}
                {list.map((e) => <EntryChip key={e.id} e={e} onOpen={() => open(e)} selecting={selecting} picked={picked.includes(e.id)} />)}
              </div>
            );
          })}
        </div>
      ) : view === "status" ? (
        <StageBoard entries={monthContent} onOpen={open} onMove={moveStage} selecting={selecting} picked={picked} />
      ) : view === "quadro" ? (
        <CardBoard entries={monthContent} onOpen={open} selecting={selecting} picked={picked} />
      ) : (
        <PlanList d={d} cursor={cursor} dates={showDates ? dates : []} entries={shown} onOpen={open} picked={selecting ? picked : null} selecting={selecting} />
      )}

      <EntryDrawer data={d} entry={editing} onClose={() => setEditing(null)} onSaved={refresh} />
      <FillMonth open={filling} data={d} cursor={cursor} dates={dates} onClose={() => setFilling(false)} onDone={refresh} />
      <SendReview open={sending} stage={selecting ?? "post"} data={d} entries={pickedEntries} label={label} onClose={() => setSending(false)} onDone={() => { stopSelecting(); refresh(); }} />
      <ReviewDrawer open={reviewing} data={d} cursor={cursor} readyCount={ready.length} onClose={() => setReviewing(false)} onOpen={(e) => { setReviewing(false); open(e); }} onDone={refresh} />
    </div>
  );
}

/** Marca da pauta no card: com o cliente, com ajustes ou aprovada (some quando o post é aprovado). */
function PautaMark({ e }: { e: CalEntry }) {
  const p = e.pauta?.status;
  if (e.kind !== "conteudo" || !p || p === "nao_enviada" || e.status === "aprovado") return null;
  return <span className={`plan-pauta p-${p}`} role="img" aria-label={PAUTA_STATUS[p].label} title={PAUTA_STATUS[p].label}><Icon name="edit" size="sm" /></span>;
}

function EntryChip({ e, onOpen, selecting, picked }: { e: CalEntry; onOpen: () => void; selecting?: ReviewStage | null; picked?: boolean }) {
  const k = kindMeta(e.kind);
  const st = e.kind === "conteudo" ? stageMeta(stageOf(e)) : ENTRY_STATUS[e.status];
  const art = e.files.find((f) => f.type === "image")?.url;
  const why = selecting ? blockersFor(selecting)(e) : [];
  return (
    <button type="button" className={`plan-chip k-${e.kind} s-${e.status}${selecting ? (why.length ? " pick-off" : " pickable") : ""}${picked ? " picked" : ""}`} style={{ ["--c" as string]: e.color ?? k.color }} onClick={onOpen} draggable={!e.likeItemId && !selecting} onDragStart={(ev) => ev.dataTransfer.setData("text/x-cal", e.id)}
      aria-pressed={selecting ? !!picked : undefined}
      title={`${k.label}${e.kind === "conteudo" ? ` · ${st.label}` : ""}: ${e.title}${why.length ? ` (${why[0]})` : ""}`}>
      {selecting && !why.length && <span className="plan-pick-box" aria-hidden="true">{picked && <Icon name="check" size="sm" />}</span>}
      {e.status === "aprovado" && e.kind === "conteudo" && !selecting && <span className="plan-ok" aria-label="Post aprovado, pronto para publicar"><Icon name="check" size="sm" /></span>}
      {!selecting && <PautaMark e={e} />}
      {art ? <img src={art} alt="" className="plan-chip-art" draggable={false} /> : <Icon name={k.icon} size="sm" />}
      <span className="plan-chip-txt">{e.time && <small className="tnum">{e.time}</small>}{e.title}</span>
      {e.kind === "conteudo" && <i className={`plan-st t-${st.tone}`} aria-label={st.label} />}
    </button>
  );
}

function PlanList({ d, cursor, dates, entries, onOpen, picked, selecting }: { d: CalendarData; cursor: string; dates: CalDate[]; entries: CalEntry[]; onOpen: (e: CalEntry) => void; picked: string[] | null; selecting: ReviewStage | null }) {
  const ym = cursor.slice(0, 7);
  const isos = [...new Set([...entries.map((e) => e.start), ...dates.filter((x) => x.start.startsWith(ym)).map((x) => x.start)])].filter((x) => x.startsWith(ym)).sort();
  if (!isos.length) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="calendar" title="Nada planejado neste mês ainda" text="Use “Novo” ou “Preencher o mês” para começar." /></div>;
  return (
    <div className="stack">
      {isos.map((iso) => (
        <section key={iso} className="plan-list-day e-glass">
          <h3 className="e-label" style={{ margin: 0 }}>{new Date(`${iso}T12:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</h3>
          <div className="e-row wrap" style={{ gap: 6 }}>{dates.filter((x) => x.start === iso).map((x) => <Badge key={x.key} tone="glass">{x.title}</Badge>)}</div>
          {entries.filter((e) => e.start === iso).map((e) => {
            const r = e.kind === "conteudo" ? readiness(e) : null;
            return (
              <button key={e.id} type="button" className={`plan-list-row${picked?.includes(e.id) ? " picked" : ""}`} onClick={() => onOpen(e)} aria-pressed={picked ? picked.includes(e.id) : undefined}>
                {picked && selecting && e.kind === "conteudo" && !blockersFor(selecting)(e).length ? <span className="plan-pick-box" aria-hidden="true">{picked.includes(e.id) && <Icon name="check" size="sm" />}</span> : <Icon name={kindMeta(e.kind).icon} />}
                <span className="e-grow" style={{ minWidth: 0 }}>
                  <b className="e-ellipsis" style={{ display: "block" }}>{e.title}</b>
                  <span className="e-caption">{[kindMeta(e.kind).label, e.time, e.format && FORMATS.find((f) => f.value === e.format)?.label, e.channel, e.owner, e.end && `até ${ddmm(e.end)}`].filter(Boolean).join(" · ")}</span>
                  {r && !r.ok && e.status !== "enviado" && e.status !== "aprovado" && <span className="e-caption" style={{ display: "block" }}>Falta: {r.missing.join(", ")}</span>}
                </span>
                {e.kind === "conteudo" && e.pauta && e.pauta.status !== "nao_enviada" && e.status !== "aprovado" && stageOf(e) !== "pauta_cliente" && <Badge tone={PAUTA_STATUS[e.pauta.status].tone}>{PAUTA_STATUS[e.pauta.status].label}</Badge>}
                {e.kind === "conteudo" && <Badge tone={stageMeta(stageOf(e)).tone} dot>{e.status === "aprovado" ? "Aprovado · pronto para publicar" : stageMeta(stageOf(e)).label}</Badge>}
              </button>
            );
          })}
        </section>
      ))}
      <p className="e-caption" style={{ margin: 0 }}>{d.brand.name} · {entries.length} item(ns) no mês</p>
    </div>
  );
}

// ----- Status (como no Trello) e quadro de cards ----------------------------------------
function BoardCard({ e, onOpen, selecting, picked, big }: { e: CalEntry; onOpen: (e: CalEntry) => void; selecting: ReviewStage | null; picked: boolean; big?: boolean }) {
  const art = e.files.find((f) => f.type === "image")?.url ?? e.files.find((f) => f.poster)?.poster;
  const why = selecting ? blockersFor(selecting)(e) : [];
  const st = stageMeta(stageOf(e));
  const fmt = FORMATS.find((f) => f.value === e.format)?.label;
  return (
    <button type="button" className={`plan-card${big ? " big" : ""}${selecting ? (why.length ? " pick-off" : " pickable") : ""}${picked ? " picked" : ""}`} onClick={() => onOpen(e)}
      draggable={!e.likeItemId && !selecting} onDragStart={(ev) => ev.dataTransfer.setData("text/x-cal", e.id)} aria-pressed={selecting ? picked : undefined}
      title={why.length ? `${e.title} (${why[0]})` : e.title}>
      {big && (art ? <img className="plan-card-art" src={art} alt="" loading="lazy" draggable={false} />
        : <span className="plan-card-brief">{e.objective || e.briefing ? <>{e.objective && <b>{e.objective}</b>}{e.briefing && <span>{e.briefing}</span>}</> : <i>Sem briefing ainda</i>}</span>)}
      <span className="plan-card-body">
        <span className="plan-card-top">
          {selecting && !why.length && <span className="plan-pick-box" aria-hidden="true">{picked && <Icon name="check" size="sm" />}</span>}
          {!big && art && <img className="plan-card-thumb" src={art} alt="" draggable={false} />}
          <b className="plan-card-title">{e.title}</b>
        </span>
        <span className="e-caption tnum">{[ddmm(e.start) + (e.time ? ` · ${e.time}` : ""), fmt, e.owner].filter(Boolean).join(" · ")}</span>
        <span className="e-row wrap" style={{ gap: 4 }}>
          {big && <Badge tone={st.tone} dot>{e.status === "aprovado" ? "Aprovado · pronto para publicar" : st.label}</Badge>}
          {e.pauta && e.pauta.status !== "nao_enviada" && e.status !== "aprovado" && stageOf(e) !== "pauta_cliente" && <Badge tone={PAUTA_STATUS[e.pauta.status].tone}>{PAUTA_STATUS[e.pauta.status].label}</Badge>}
        </span>
      </span>
    </button>
  );
}

function StageBoard({ entries, onOpen, onMove, selecting, picked }: { entries: CalEntry[]; onOpen: (e: CalEntry) => void; onMove: (id: string, st: (typeof POST_STAGES)[number]) => void; selecting: ReviewStage | null; picked: string[] }) {
  const [over, setOver] = useState<string | null>(null);
  const sorted = [...entries].sort((a, b) => (a.start + (a.time ?? "")).localeCompare(b.start + (b.time ?? "")));
  if (!entries.length) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="kanban" title="Nenhum conteúdo neste mês" text="Use “Novo” ou “Preencher o mês” para começar." /></div>;
  return (
    <div className="lp-board plan-board" aria-label="Conteúdos por status">
      {POST_STAGES.map((s) => {
        const list = sorted.filter((e) => stageOf(e) === s.value);
        return (
          <section key={s.value} className={`lp-col e-glass t-${s.tone}${over === s.value ? " over" : ""}`} aria-label={s.label}
            onDragOver={(ev) => { if (!s.status) return; ev.preventDefault(); setOver(s.value); }} onDragLeave={() => setOver((o) => (o === s.value ? null : o))}
            onDrop={(ev) => { setOver(null); const id = ev.dataTransfer.getData("text/x-cal"); if (id) onMove(id, s); }}>
            <header><span className="e-row" style={{ gap: 6, alignItems: "center" }}><Icon name={s.icon} size="sm" /><b>{s.label}</b></span><span className="e-caption tnum">{list.length}</span></header>
            <p className="e-caption" style={{ margin: 0 }}>{s.hint}</p>
            {list.map((e) => <BoardCard key={e.id} e={e} onOpen={onOpen} selecting={selecting} picked={picked.includes(e.id)} />)}
            {!list.length && <span className="e-caption cw-empty">{s.status ? "Arraste um post para cá" : "Nada aqui"}</span>}
          </section>
        );
      })}
    </div>
  );
}

function CardBoard({ entries, onOpen, selecting, picked }: { entries: CalEntry[]; onOpen: (e: CalEntry) => void; selecting: ReviewStage | null; picked: string[] }) {
  if (!entries.length) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="grid" title="Nenhum conteúdo neste mês" text="Use “Novo” ou “Preencher o mês” para começar." /></div>;
  // Agrupa por semana (a partir da segunda-feira), na ordem de publicação.
  const weekOf = (iso: string) => { const x = new Date(`${iso}T12:00`); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoOf(x); };
  const sorted = [...entries].sort((a, b) => (a.start + (a.time ?? "")).localeCompare(b.start + (b.time ?? "")));
  const weeks = [...new Set(sorted.map((e) => weekOf(e.start)))];
  return (
    <div className="stack">
      {weeks.map((w) => {
        const list = sorted.filter((e) => weekOf(e.start) === w);
        const end = new Date(`${w}T12:00`); end.setDate(end.getDate() + 6);
        return (
          <section key={w} className="plan-week">
            <h3 className="e-label" style={{ margin: 0 }}>Semana de {ddmm(w)} a {ddmm(isoOf(end))} <span className="tnum">· {list.length}</span></h3>
            <div className="plan-cards">{list.map((e) => <BoardCard key={e.id} big e={e} onOpen={onOpen} selecting={selecting} picked={picked.includes(e.id)} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

// ----- Card da entrada: onde a equipe constrói e avalia o conteúdo ------------------------
const URL_RE = /https?:\/\/[^\s<>"')]+/g;
const STATUS_STEPS = ["rascunho", "em_producao", "pronto"] as const;
const fmtWhen = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

function EntryDrawer({ data, entry, onClose, onSaved }: { data: CalendarData; entry: EntryInput | null; onClose: () => void; onSaved: () => void }) {
  const [e, setE] = useState<EntryInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [newStep, setNewStep] = useState("");
  const [note, setNote] = useState("");
  const [noteKind, setNoteKind] = useState<ReviewNote["kind"]>("ajuste");
  const [dragOver, setDragOver] = useState(false);
  const [broken, setBroken] = useState<string[]>([]);
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: !!entry, staleTime: 60_000 });
  const me = useQuery({ queryKey: ["calendar-me"], queryFn: whoAmI, enabled: !!entry, staleTime: Infinity });
  useEffect(() => {
    setE(entry ? { ...structuredClone(entry), objective: entry.objective ?? null, driveUrl: entry.driveUrl ?? null, references: entry.references ?? null, review: entry.review ?? blankReview() } : null);
    setNewStep(""); setNote(""); setBroken([]); setDragOver(false);
  }, [entry]);
  if (!e) return <Drawer open={false} onClose={onClose} title="">{null}</Drawer>;
  const set = (p: Partial<EntryInput>) => setE((x) => x && ({ ...x, ...p }));
  const k = kindMeta(e.kind);
  const isContent = e.kind === "conteudo";
  const sent = !!(entry && "likeItemId" in entry && (entry as CalEntry).likeItemId);
  const campaigns = data.entries.filter((x) => x.kind === "campanha" && x.id !== e.id);
  const owners = [...new Set([...(people.data ?? []).map((p) => p.name), ...(e.owner ? [e.owner] : [])])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const r = isContent ? readiness({ ...(e as CalEntry), id: e.id ?? "", brandId: data.brand.id, likeItemId: null, position: 0 }) : null;
  const author = me.data ?? "Equipe";
  const review = e.review ?? blankReview();
  const drive = e.driveUrl?.trim() ?? "";
  const driveValid = !drive || /^https:\/\/\S+$/.test(drive);
  const driveIsFolder = !!drive && !!driveFolder(drive);
  const refLinks = [...new Set((e.references ?? "").match(URL_RE) ?? [])];
  const openAdjusts = review.notes.filter((n) => n.kind === "ajuste" && !n.done).length;
  const pauta = isContent ? (entry as CalEntry | null)?.pauta ?? null : null;

  const save = async (status?: EntryStatus) => {
    if (!driveValid) { toast.error("O link do Drive precisa começar com https://"); return; }
    setBusy(true);
    try {
      const next = status ? { ...e, status } : e;
      await saveEntry(data.brand.id, next);
      toast.success(e.id ? "Salvo" : `${k.label} criado`, { description: next.title });
      onSaved(); onClose();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  const upload = async (files: FileList | File[] | null) => {
    const list = files ? Array.from(files).filter((f) => /^(image|video)\//.test(f.type) || f.type === "application/pdf") : [];
    if (!list.length) return;
    setUploading(list.length);
    try {
      const out: Awaited<ReturnType<typeof uploadAsset>>[] = [];
      for (const f of list) { const meta = await inspectFile(f); out.push(await uploadAsset(data.brand.id, f, meta)); }
      setE((x) => x && ({ ...x, files: [...x.files, ...out] }));
    } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível enviar o arquivo."); } finally { setUploading(0); }
  };
  const moveFile = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= e.files.length) return; const f = [...e.files]; [f[i], f[j]] = [f[j], f[i]]; set({ files: f }); };
  const changeKind = (kind: EntryKind) => set({ kind, format: kind === "conteudo" ? e.format ?? "post" : null, checklist: kind === "conteudo" && !e.checklist.length ? newChecklist(e.format ?? "post") : e.checklist, time: kind === "conteudo" ? e.time ?? "11:00" : e.time });
  const setVerdict = (status: ReviewStatus) => set({ review: { ...review, status, by: author, at: new Date().toISOString() } });
  const addNote = () => {
    const text = note.trim();
    if (!text) return;
    const n: ReviewNote = { id: `n${Date.now().toString(36)}`, kind: noteKind, text, author, at: new Date().toISOString(), done: false };
    set({ review: { ...review, status: noteKind === "ajuste" ? "ajustes" : review.status, by: noteKind === "ajuste" ? author : review.by, at: noteKind === "ajuste" ? n.at : review.at, notes: [...review.notes, n] } });
    setNote("");
  };
  const toggleNote = (id: string) => set({ review: { ...review, notes: review.notes.map((n) => (n.id === id ? { ...n, done: !n.done, doneBy: !n.done ? author : null } : n)) } });
  const removeNote = (id: string) => set({ review: { ...review, notes: review.notes.filter((n) => n.id !== id) } });

  const titleInput = <Field label="Título" value={e.title} autoFocus placeholder={isContent ? "Ex.: Carrossel · 5 motivos para…" : e.kind === "whatsapp" ? "Ex.: Disparo para a lista VIP" : e.kind === "campanha" ? "Ex.: Campanha de verão" : "Ex.: Ação na loja"} onChange={(ev) => set({ title: ev.target.value })} />;
  const kindChips = !e.id && <div className="e-row wrap" style={{ gap: 6 }}>{ENTRY_KINDS.map((x) => <Chip key={x.value} icon={x.icon} pressed={e.kind === x.value} onClick={() => changeKind(x.value)}>{x.label}</Chip>)}</div>;
  const dateRow = (
    <div className="e-row wrap" style={{ gap: 10 }}>
      <div className="e-grow" style={{ minWidth: 140 }}><Field label={k.range ? "Início" : "Data"} type="date" value={e.start} onChange={(ev) => set({ start: ev.target.value })} /></div>
      {k.range && <div className="e-grow" style={{ minWidth: 140 }}><Field label="Fim" type="date" optional value={e.end ?? ""} min={e.start} onChange={(ev) => set({ end: ev.target.value || null })} /></div>}
      <div style={{ width: 120 }}><Field label="Hora" type="time" optional value={e.time ?? ""} onChange={(ev) => set({ time: ev.target.value || null })} /></div>
    </div>
  );

  return (
    <>
      <Drawer open={!!entry} size={isContent ? "wide" : undefined} onClose={() => !busy && onClose()} eyebrow={`${data.brand.name} · ${k.label}${isContent && e.format ? ` · ${FORMATS.find((f) => f.value === e.format)?.label ?? ""}` : ""}`} title={e.id ? e.title || k.label : `Novo · ${k.label}`}
        footer={<>
          {e.id && !sent && <Button variant="ghost" icon="trash" disabled={busy} onClick={() => setRemoving(true)}>Apagar</Button>}
          {e.id && <Button variant="ghost" icon="copy" disabled={busy} onClick={() => setE({ ...e, id: undefined, title: `${e.title} (cópia)`, status: "rascunho", files: e.files, review: blankReview(), pauta: undefined })}>Duplicar</Button>}
          <span style={{ flex: 1 }} />
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button>
          {isContent && !sent && e.status !== "pronto" && <Button variant="secondary" icon="checkCircle" disabled={busy} onClick={() => save("pronto")}>Salvar como pronto</Button>}
          <Button icon="check" loading={busy} onClick={() => save()}>{isContent && e.status === "rascunho" ? "Salvar rascunho" : "Salvar"}</Button>
        </>}>
        {isContent ? (
          <div className="brief">
            <div className="brief-main">
              {sent && (e.status === "aprovado"
                ? <div className="plan-sent ok"><Icon name="checkCircle" /> Aprovado pelo cliente. Pronto para a equipe executar e publicar.</div>
                : <div className="plan-sent"><Icon name="send" /> Este conteúdo já foi enviado para aprovação. Ajustes no material são feitos no Like, com nova versão.</div>)}
              {!sent && pauta && pauta.status !== "nao_enviada" && (
                <div className={`plan-sent${pauta.status === "aprovada" ? " ok" : ""}`}>
                  <Icon name={pauta.status === "aprovada" ? "checkCircle" : pauta.status === "ajustes" ? "refresh" : "clock"} />
                  <span className="e-grow">{pauta.status === "aprovada" ? "Pauta aprovada pelo cliente. Pode produzir a arte e a legenda; depois envie o post final para aprovação."
                    : pauta.status === "ajustes" ? "O cliente pediu ajustes na pauta. Veja os comentários, ajuste aqui e envie a pauta de novo."
                    : "Pauta com o cliente. Se mudar a ideia antes da resposta, envie a pauta de novo."}</span>
                  {pauta.itemId && <Link to={`/like/${data.brand.slug}/m/${pauta.itemId}` as never} className="e-btn ghost sm">Ver no Like</Link>}
                </div>
              )}
              {kindChips}
              {titleInput}

              <section className="brief-sec" aria-labelledby="brief-h-1">
                <h4 className="brief-h" id="brief-h-1"><Icon name="edit" size="sm" /> Briefing <small>o que criar</small></h4>
                <Field label="Objetivo do post" optional value={e.objective ?? ""} placeholder="Ex.: gerar autoridade e levar pedidos de orçamento pelo direct" onChange={(ev) => set({ objective: ev.target.value })} />
                <TextArea className="brief-text" label="Roteiro e texto da arte" max={8000} value={e.briefing ?? ""}
                  help={e.format === "video" || e.format === "stories" ? "Escreva cena por cena: o que aparece, o que é falado e o texto na tela." : e.format === "carrossel" ? "Escreva card por card (Card 1, Card 2…): título, texto e o que a imagem mostra." : "O que a arte precisa mostrar, o texto que vai nela e o destaque principal."}
                  placeholder={e.format === "carrossel" ? "Card 1 · capa\nO que pouca gente considera ao construir uma casa de alto padrão.\n\nCard 2\n…" : "Ex.: Arte com a foto do produto em fundo claro, destacar o frasco e o preço de lançamento."}
                  onChange={(ev) => set({ briefing: ev.target.value })} />
                <TextArea className="brief-refs" label="Referências" optional value={e.references ?? ""} placeholder="Links de posts, perfis ou estilos que servem de exemplo, e observações visuais (cores, fontes, fotos)." onChange={(ev) => set({ references: ev.target.value })} />
                {refLinks.length > 0 && <div className="brief-links">{refLinks.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="brief-link"><Icon name="external" size="sm" />{hostOf(u)}</a>)}</div>}
              </section>

              <section className="brief-sec" aria-labelledby="brief-h-2">
                <h4 className="brief-h" id="brief-h-2"><Icon name="folder" size="sm" /> Material</h4>
                <Field label="Pasta do Drive · material para editar" icon="link" value={e.driveUrl ?? ""} disabled={sent} placeholder="Cole o link da pasta do Google Drive com fotos, vídeos e arquivos brutos"
                  error={!driveValid ? "Cole o link completo, começando com https://" : undefined}
                  help={driveValid && drive && !driveIsFolder ? "Este link não parece ser de uma pasta do Google Drive. Confira se está certo." : "Quem vai editar abre a pasta direto daqui. Confira se a pasta está compartilhada com a equipe."}
                  suffix={drive && driveValid ? <a className="e-btn secondary sm" href={drive} target="_blank" rel="noopener noreferrer" style={{ marginRight: -4 }}><Icon name="external" size="sm" /> Abrir</a> : undefined}
                  onChange={(ev) => set({ driveUrl: ev.target.value })} />
                <div className="e-field">
                  <span className="e-field-label">Artes finais <span>{e.files.length ? `${e.files.length} arquivo(s) · vão para o cliente no Like` : "vão para o cliente no Like"}</span></span>
                  <div className="brief-files">
                    {e.files.map((f, i) => {
                      const key = f.url + i;
                      const thumb = f.type === "image" ? f.url : f.type === "video" ? f.poster : undefined;
                      return (
                        <figure key={key} className="brief-file">
                          <a href={f.url} target="_blank" rel="noopener noreferrer" className="brief-file-art" title={`Abrir ${f.name ?? "arquivo"} em tamanho real`}>
                            {thumb && !broken.includes(key) ? <img src={thumb} alt={f.name ?? ""} loading="lazy" onError={() => setBroken((b) => [...b, key])} /> : <span className="brief-file-ph"><Icon name={f.type === "pdf" ? "fileText" : f.type === "video" ? "video" : "image"} size="lg" /><small>{broken.includes(key) ? "Prévia indisponível" : f.type === "pdf" ? "PDF" : "Arquivo"}</small></span>}
                            <span className="brief-file-n tnum">{i + 1}</span>
                            {f.type === "video" && <span className="brief-file-badge"><Icon name="play" size="sm" /></span>}
                          </a>
                          <figcaption className="e-ellipsis" title={f.name ?? ""}>{f.name ?? f.type}</figcaption>
                          {!sent && <div className="brief-file-tools">
                            <button type="button" aria-label="Mover para antes" disabled={i === 0} onClick={() => moveFile(i, -1)}><Icon name="chevLeft" size="sm" /></button>
                            <button type="button" aria-label="Mover para depois" disabled={i === e.files.length - 1} onClick={() => moveFile(i, 1)}><Icon name="chevRight" size="sm" /></button>
                            <button type="button" className="danger" aria-label={`Remover ${f.name ?? "arquivo"}`} onClick={() => set({ files: e.files.filter((_, j) => j !== i) })}><Icon name="x" size="sm" /></button>
                          </div>}
                        </figure>
                      );
                    })}
                    {!sent && <label className={`brief-file add${dragOver ? " over" : ""}`}
                      onDragOver={(ev) => { ev.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)}
                      onDrop={(ev) => { ev.preventDefault(); setDragOver(false); upload(ev.dataTransfer.files); }}>
                      <input type="file" multiple accept="image/*,video/*,application/pdf" hidden onChange={(ev) => { upload(ev.target.files); ev.target.value = ""; }} />
                      <Icon name="upload" size="lg" />
                      {uploading ? <small>Enviando {uploading}…</small> : <><b>Enviar artes ou vídeos</b><small>Clique ou arraste os arquivos para cá</small></>}
                    </label>}
                  </div>
                </div>
              </section>

              <section className="brief-sec" aria-labelledby="brief-h-3">
                <h4 className="brief-h" id="brief-h-3"><Icon name="message" size="sm" /> Texto do post</h4>
                <TextArea className="brief-text sm" label="Legenda" optional max={2200} value={e.caption ?? ""} placeholder="A legenda como vai ser publicada." onChange={(ev) => set({ caption: ev.target.value })} />
                <div className="e-row wrap" style={{ gap: 10 }}>
                  <div className="e-grow" style={{ minWidth: 200 }}><Field label="CTA" optional value={e.cta ?? ""} placeholder="Ex.: Garanta o seu no link da bio" onChange={(ev) => set({ cta: ev.target.value })} /></div>
                  <div className="e-grow" style={{ minWidth: 200 }}><Field label="Hashtags" optional value={e.hashtags ?? ""} placeholder="#exemplo #marca" onChange={(ev) => set({ hashtags: ev.target.value })} /></div>
                </div>
              </section>

              <section className={`brief-sec brief-review v-${review.status}`} aria-labelledby="brief-h-4">
                <div className="e-row between wrap" style={{ gap: 8 }}>
                  <h4 className="brief-h" id="brief-h-4"><Icon name="checks" size="sm" /> Avaliação <small>instruções e ajustes</small></h4>
                  <Badge tone={REVIEW_STATUS[review.status].tone} dot>{REVIEW_STATUS[review.status].label}{openAdjusts ? ` · ${openAdjusts} em aberto` : ""}</Badge>
                </div>
                <p className="e-small" style={{ margin: 0, color: "var(--ink-3)" }}>Quem avalia escreve o que precisa mudar ou instruções para a produção. Quem produz marca cada ajuste como feito. Tudo fica registrado ao salvar.</p>
                {!sent && <div className="brief-verdict" role="radiogroup" aria-label="Resultado da avaliação">
                  {(["pendente", "aprovado", "ajustes"] as ReviewStatus[]).map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={review.status === s} className={`v-${s}${review.status === s ? " on" : ""}`} onClick={() => setVerdict(s)}>
                      <Icon name={s === "aprovado" ? "checkCircle" : s === "ajustes" ? "edit" : "clock"} size="sm" />{s === "pendente" ? "Aguardando" : s === "aprovado" ? "Aprovar" : "Pedir ajustes"}
                    </button>
                  ))}
                </div>}
                {review.by && review.at && <span className="e-caption">{REVIEW_STATUS[review.status].label} por {review.by} · {fmtWhen(review.at)}</span>}
                {review.notes.length > 0 && <ol className="brief-notes">
                  {review.notes.map((n) => (
                    <li key={n.id} className={`brief-note k-${n.kind}${n.done ? " done" : ""}`}>
                      {n.kind === "ajuste"
                        ? <button type="button" className="brief-note-check" aria-pressed={n.done} aria-label={n.done ? "Marcar como pendente" : "Marcar como feito"} disabled={sent} onClick={() => toggleNote(n.id)}>{n.done && <Icon name="check" size="sm" />}</button>
                        : <span className="brief-note-ico"><Icon name="info" size="sm" /></span>}
                      <div className="e-grow" style={{ minWidth: 0 }}>
                        <div className="brief-note-meta"><b>{n.kind === "ajuste" ? "Ajuste" : "Instrução"}</b> · {n.author} · {fmtWhen(n.at)}{n.done && n.doneBy ? ` · feito por ${n.doneBy}` : ""}</div>
                        <p className="brief-note-text">{n.text}</p>
                      </div>
                      {!sent && <button type="button" className="plan-check-x" aria-label="Remover" onClick={() => removeNote(n.id)}><Icon name="x" size="sm" /></button>}
                    </li>
                  ))}
                </ol>}
                {!sent && <div className="brief-composer">
                  <div className="e-row wrap" style={{ gap: 6 }}>
                    <Chip icon="edit" pressed={noteKind === "ajuste"} onClick={() => setNoteKind("ajuste")}>Ajuste</Chip>
                    <Chip icon="info" pressed={noteKind === "instrucao"} onClick={() => setNoteKind("instrucao")}>Instrução</Chip>
                  </div>
                  <TextArea aria-label={noteKind === "ajuste" ? "Novo ajuste" : "Nova instrução"} className="brief-text sm" value={note}
                    placeholder={noteKind === "ajuste" ? "Ex.: Card 3: trocar a foto por uma da fachada e reduzir o texto." : "Ex.: Usar a paleta da campanha e a foto da pasta “Obra Zelus”."}
                    onChange={(ev) => setNote(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); addNote(); } }} />
                  <div className="e-row between wrap" style={{ gap: 8 }}>
                    <span className="e-caption">Ctrl/⌘ + Enter adiciona</span>
                    <Button size="sm" variant="secondary" icon="plus" disabled={!note.trim()} onClick={addNote}>Adicionar {noteKind === "ajuste" ? "ajuste" : "instrução"}</Button>
                  </div>
                </div>}
              </section>
            </div>

            <aside className="brief-side">
              <div className="e-field">
                <span className="e-field-label">Situação</span>
                {sent ? <Badge tone={ENTRY_STATUS[e.status].tone} dot>{ENTRY_STATUS[e.status].label}</Badge> : (
                  <div className="brief-status" role="radiogroup" aria-label="Situação">
                    {STATUS_STEPS.map((s) => (
                      <button key={s} type="button" role="radio" aria-checked={e.status === s} className={e.status === s ? "on" : ""} onClick={() => set({ status: s })}>
                        <i className={`plan-st t-${ENTRY_STATUS[s].tone}`} />{ENTRY_STATUS[s].label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {dateRow}
              <Select label="Formato" value={e.format ?? "post"} onChange={(v) => set({ format: v as ItemKind, checklist: e.checklist.some((c) => c.done) ? e.checklist : newChecklist(v as ItemKind) })} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
              <Field label="Canal" value={e.channel ?? ""} placeholder="Instagram, TikTok…" onChange={(ev) => set({ channel: ev.target.value })} />
              <Select label="Responsável" value={e.owner ?? ""} onChange={(v) => set({ owner: v || null })} options={[{ value: "", label: "Sem responsável" }, ...owners.map((o) => ({ value: o, label: o }))]} />
              <Select label="Campanha" value={e.campaignId ?? ""} onChange={(v) => set({ campaignId: v || null })} options={[{ value: "", label: "Sem campanha" }, ...campaigns.map((c) => ({ value: c.id, label: c.title }))]} />

              <div className="e-field">
                <span className="e-field-label">Produção da equipe <span>{e.checklist.filter((c) => c.done).length}/{e.checklist.length}</span></span>
                <div className="plan-check">
                  {e.checklist.map((c) => (
                    <div key={c.id} className="plan-check-row">
                      <Checkbox label={c.text} checked={c.done} onChange={(v) => set({ checklist: e.checklist.map((x) => (x.id === c.id ? { ...x, done: v } : x)) })} />
                      <button type="button" className="plan-check-x" aria-label={`Remover ${c.text}`} onClick={() => set({ checklist: e.checklist.filter((x) => x.id !== c.id) })}><Icon name="x" size="sm" /></button>
                    </div>
                  ))}
                  <form className="e-row" style={{ gap: 6 }} onSubmit={(ev) => { ev.preventDefault(); if (!newStep.trim()) return; set({ checklist: [...e.checklist, { id: `c${Date.now()}`, text: newStep.trim(), done: false }] }); setNewStep(""); }}>
                    <input className="e-input sm e-grow" value={newStep} placeholder="Nova etapa" aria-label="Nova etapa da produção" onChange={(ev) => setNewStep(ev.target.value)} />
                    <Button size="sm" variant="ghost" icon="plus" type="submit" disabled={!newStep.trim()} aria-label="Acrescentar etapa" />
                  </form>
                </div>
              </div>
              <TextArea label="Notas da equipe" optional value={e.notes ?? ""} onChange={(ev) => set({ notes: ev.target.value })} />
              {r && !sent && (r.ok
                ? <p className="brief-ready ok"><Icon name="checkCircle" size="sm" /> Tudo pronto para ir ao cliente.</p>
                : <p className="brief-ready"><Icon name="info" size="sm" /> Para ir ao cliente ainda falta: {r.missing.join(", ")}.</p>)}
            </aside>
          </div>
        ) : (
          <>
            {kindChips}
            {titleInput}
            {dateRow}
            <div className="e-field">
              <span className="e-field-label">Cor</span>
              <div className="e-row wrap" style={{ gap: 6 }}>
                {["#8E74F0", "#E4671A", "#1F9D5C", "#3F8FEA", "#E9619F", "#C9961A", "#7A7F8E"].map((c) => <button key={c} type="button" className={`plan-swatch${(e.color ?? k.color) === c ? " on" : ""}`} style={{ background: c }} aria-label={`Cor ${c}`} onClick={() => set({ color: c })} />)}
              </div>
            </div>
            <TextArea label={e.kind === "whatsapp" ? "Mensagem e público" : "Notas da equipe"} optional value={e.notes ?? ""} onChange={(ev) => set({ notes: ev.target.value })} />
          </>
        )}
      </Drawer>
      <Modal open={removing} onClose={() => setRemoving(false)} icon="trash" tone="danger" title="Apagar do calendário?" sub={e.title}
        footer={<><Button variant="secondary" onClick={() => setRemoving(false)}>Manter</Button><Button variant="danger" onClick={async () => {
          try { await deleteEntry(e.id!); toast.success("Apagado do calendário"); setRemoving(false); onSaved(); onClose(); } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível apagar."); }
        }}>Apagar</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>Briefing, legenda, arquivos, avaliação e etapas deste item saem do calendário.</p>
      </Modal>
    </>
  );
}

// ----- Preencher o mês ---------------------------------------------------------------------
function FillMonth({ open, data, cursor, dates, onClose, onDone }: { open: boolean; data: CalendarData; cursor: string; dates: CalDate[]; onClose: () => void; onDone: () => void }) {
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [format, setFormat] = useState<ItemKind>("post");
  const [channel, setChannel] = useState("Instagram");
  const [time, setTime] = useState("11:00");
  const [skipHolidays, setSkipHolidays] = useState(true);
  const [busy, setBusy] = useState(false);
  const holidays = new Set(dates.filter((x) => x.kind === "feriado").map((x) => x.start));
  const busyDays = new Set(data.entries.filter((e) => e.kind === "conteudo").map((e) => e.start));
  let count = 0;
  for (let x = new Date(`${cursor}T12:00`); isoOf(x) <= monthEnd(cursor); x.setDate(x.getDate() + 1)) { const iso = isoOf(x); if (days.includes(x.getDay()) && !busyDays.has(iso) && !(skipHolidays && holidays.has(iso))) count++; }
  const run = async () => {
    setBusy(true);
    try {
      const n = await fillMonth(data.brand.id, cursor, { weekdays: days, format, channel, time, skip: skipHolidays ? holidays : new Set() }, data.entries);
      toast.success(`${n} conteúdo(s) criados em rascunho`, { description: "Abra cada um para escrever o briefing e produzir." });
      onDone(); onClose();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível criar."); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={() => !busy && onClose()} icon="wand" title="Preencher o mês" sub={new Date(`${cursor}T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
      footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button><Button icon="plus" loading={busy} disabled={!count} onClick={run}>Criar {count} conteúdo(s)</Button></>}>
      <div className="stack" style={{ gap: 12 }}>
        <p className="e-small" style={{ margin: 0 }}>Cria conteúdos em rascunho nos dias escolhidos, com as etapas de produção do formato. Dias que já têm conteúdo ficam como estão.</p>
        <div className="e-field"><span className="e-field-label">Dias da semana</span>
          <div className="e-row wrap" style={{ gap: 6 }}>{WEEK.map((w, i) => <Chip key={w} pressed={days.includes(WEEKDAY_JS[i])} onClick={() => setDays((x) => (x.includes(WEEKDAY_JS[i]) ? x.filter((y) => y !== WEEKDAY_JS[i]) : [...x, WEEKDAY_JS[i]]))}>{w}</Chip>)}</div>
        </div>
        <div className="e-row wrap" style={{ gap: 10 }}>
          <div className="e-grow" style={{ minWidth: 150 }}><Select label="Formato" value={format} onChange={(v) => setFormat(v as ItemKind)} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} /></div>
          <div className="e-grow" style={{ minWidth: 150 }}><Field label="Canal" value={channel} onChange={(e) => setChannel(e.target.value)} /></div>
          <div style={{ width: 120 }}><Field label="Hora" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
        </div>
        <Checkbox label="Pular feriados" checked={skipHolidays} onChange={setSkipHolidays} />
      </div>
    </Modal>
  );
}

// ----- Revisar e enviar ------------------------------------------------------------------------
function ReviewDrawer({ open, data, cursor, readyCount, onClose, onOpen, onDone }: { open: boolean; data: CalendarData; cursor: string; readyCount: number; onClose: () => void; onOpen: (e: CalEntry) => void; onDone: () => void }) {
  const likeOff = useLikeSuspended();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const ym = cursor.slice(0, 7);
  const content = data.entries.filter((e) => e.kind === "conteudo" && e.start.startsWith(ym)).sort((a, b) => a.start.localeCompare(b.start));
  const pending = content.filter((e) => !e.likeItemId);
  const markReady = async (e: CalEntry) => {
    try { await saveEntry(data.brand.id, { ...e, status: "pronto" }); onDone(); toast.success("Marcado como pronto", { description: e.title }); } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível marcar."); }
  };
  const markReview = async () => {
    try { await saveMonth(data.brand.id, data.brand.slug, cursor, { status: "em_revisao" }); onDone(); toast.success("Calendário salvo em revisão"); } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível salvar."); }
  };
  const send = async () => {
    setBusy(true);
    try {
      const r = await sendMonth(data);
      toast.success(`Calendário enviado para aprovação`, { description: `${r.sent} conteúdo(s) foram para o cliente no Like.` });
      setConfirm(false); onDone(); onClose();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível enviar."); } finally { setBusy(false); }
  };
  return (
    <>
      <Drawer open={open} onClose={onClose} eyebrow={`${data.brand.name} · revisão do mês`} title={new Date(`${cursor}T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
        footer={<>
          <Button variant="ghost" icon="checks" onClick={markReview}>Salvar em revisão</Button>
          <span style={{ flex: 1 }} />
          <Button icon="send" disabled={!readyCount || likeOff} onClick={() => setConfirm(true)}>Salvar calendário e enviar ({readyCount})</Button>
        </>}>
        {likeOff && <div className="plan-sent"><Icon name="lock" /> O Like está em ajustes. O calendário continua sendo construído e salvo; o envio para aprovação volta quando o Like for reativado.</div>}
        <p className="e-small" style={{ margin: 0 }}>Só os conteúdos marcados como <b>Pronto para aprovação</b> vão ao cliente. Ações, campanhas, WhatsApp e datas ficam como planejamento da equipe.</p>
        {content.length === 0 ? <EmptyState compact icon="calendar" title="Nenhum conteúdo neste mês" /> : (
          <div className="stack" style={{ gap: 6 }}>
            {content.map((e) => {
              const r = readiness(e);
              const st = ENTRY_STATUS[e.status];
              return (
                <div key={e.id} className="plan-review-row">
                  <span className="tnum plan-review-date">{ddmm(e.start)}</span>
                  <button type="button" className="e-grow plan-review-open" onClick={() => onOpen(e)}>
                    <b className="e-ellipsis" style={{ display: "block" }}>{e.title}</b>
                    <span className="e-caption">{[FORMATS.find((f) => f.value === e.format)?.label, e.channel, e.owner].filter(Boolean).join(" · ")}{!e.likeItemId && !r.ok ? ` · falta ${r.missing.join(", ")}` : ""}</span>
                  </button>
                  {!e.likeItemId && e.review.status !== "pendente" && <Badge tone={REVIEW_STATUS[e.review.status].tone}>{e.review.status === "aprovado" ? "Avaliado" : "Ajustes internos"}</Badge>}
                  <Badge tone={st.tone} dot>{st.label}</Badge>
                  {!e.likeItemId && e.status !== "pronto" && <Button size="sm" variant="secondary" icon="check" onClick={() => markReady(e)}>Pronto</Button>}
                </div>
              );
            })}
          </div>
        )}
        <p className="e-caption" style={{ margin: 0 }}>{pending.length} conteúdo(s) ainda não enviados · {readyCount} pronto(s) para ir agora.</p>
      </Drawer>
      <Modal open={confirm} onClose={() => !busy && setConfirm(false)} icon="send" title="Salvar o calendário e enviar para aprovação?" sub={`${readyCount} conteúdo(s) para ${data.brand.name}`}
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Voltar</Button><Button icon="send" loading={busy} onClick={send}>Enviar para aprovação</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>Os conteúdos prontos viram materiais do Like numa rodada do mês, com arquivos, legenda e data de publicação. O cliente recebe para aprovar. Conteúdos que não estão prontos continuam no rascunho do calendário.</p>
      </Modal>
    </>
  );
}


// ----- Envio da seleção para avaliação, com link compartilhável ---------------------------
function SendReview({ open, stage, data, entries, label, onClose, onDone }: { open: boolean; stage: ReviewStage; data: CalendarData; entries: CalEntry[]; label: string; onClose: () => void; onDone: () => void }) {
  const isPauta = stage === "pauta";
  const likeOff = useLikeSuspended();
  const [title, setTitle] = useState("");
  const [days, setDays] = useState("7");
  const [canDecide, setCanDecide] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReviewSend | null>(null);
  useEffect(() => { if (open) { setTitle(`${isPauta ? "Pauta" : "Posts"} · ${label}`); setResult(null); } }, [open, label, isPauta]);
  const close = () => { if (busy) return; if (result) onDone(); onClose(); };
  const send = async () => {
    setBusy(true);
    try { const r = await sendForReview(data, entries, { stage, title, days: Number(days), canDecide }); setResult(r); toast.success(isPauta ? `${r.sent} pauta(s) enviadas ao cliente` : `${r.sent} post(s) enviados para avaliação`); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível enviar."); } finally { setBusy(false); }
  };
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); toast.success("Link copiado"); } catch { toast.error("Não deu para copiar. Selecione o link e copie."); } };
  const sorted = [...entries].sort((a, b) => a.start.localeCompare(b.start));
  return (
    <Modal open={open} onClose={close} icon={result ? "checkCircle" : "send"} title={result ? (isPauta ? "Pauta enviada" : "Posts enviados") : isPauta ? "Enviar a pauta para o cliente" : "Enviar os posts finais"} sub={result ? `${result.sent} conteúdo(s) · ${data.brand.name}` : `${entries.length} conteúdo(s) de ${data.brand.name}`}
      footer={result ? <>
        <Link to={`/like/${data.brand.slug}/rodada/${result.roundId}` as never} className="e-btn ghost"><Icon name="inbox" size="sm" /> Ver no Like</Link>
        <span style={{ flex: 1 }} />
        {result.url && <a className="e-btn secondary" href={result.url} target="_blank" rel="noreferrer"><Icon name="external" size="sm" /> Abrir</a>}
        {result.url ? <Button icon="copy" onClick={() => copy(result.url!)}>Copiar link</Button> : <Button onClick={close}>Fechar</Button>}
      </> : <>
        <Button variant="secondary" disabled={busy} onClick={close}>Cancelar</Button>
        <Button icon="send" loading={busy} disabled={likeOff || !entries.length} onClick={send}>{isPauta ? "Enviar pauta e gerar link" : "Enviar posts e gerar link"}</Button>
      </>}>
      {result ? (
        <div className="stack">
          {result.url ? <>
            <p className="e-small" style={{ margin: 0 }}>{isPauta ? "Mande este link para o cliente aprovar as ideias antes da produção. Ele abre só estas pautas, em grade, calendário, quadro e lista, sem precisar de conta." : "Mande este link para quem vai avaliar. Ele abre só estes posts, em grade, calendário, quadro e lista, sem precisar de conta."}</p>
            <div className="plan-link"><input readOnly value={result.url} onFocus={(ev) => ev.currentTarget.select()} aria-label="Link de avaliação" /></div>
            <p className="e-caption" style={{ margin: 0 }}>Válido por {days} dia(s). {isPauta ? "Pauta aprovada aparece no calendário com a marca de pauta aprovada e o post vai para Em produção." : "Post aprovado aparece no calendário com a marca de aprovado, pronto para publicar."}</p>
          </> : <div className="plan-sent"><Icon name="lock" /> Os conteúdos foram para o Like, mas o link não foi gerado: {result.linkError} Gere o link em Like › Configurações.</div>}
        </div>
      ) : (
        <div className="stack">
          {likeOff && <div className="plan-sent"><Icon name="lock" /> O Like está em ajustes. O envio volta quando ele for reativado.</div>}
          <div className={`plan-stage-note st-${stage}`}><Icon name={isPauta ? "edit" : "image"} /><span><b>{isPauta ? "Etapa 1 · pauta" : "Etapa 2 · post final"}</b>{isPauta ? "O cliente lê o formato, a data, o objetivo, o roteiro e as referências de cada post e aprova a ideia. A arte não vai agora." : "O cliente vê a arte e a legenda prontas e aprova para publicar."}</span></div>
          <Field label="Nome da avaliação" value={title} onChange={(ev) => setTitle(ev.target.value)} help="Aparece para quem abrir o link." />
          <div className="e-row wrap" style={{ gap: 10, alignItems: "flex-end" }}>
            <div style={{ width: 180 }}><Select label="Link válido por" value={days} onChange={setDays} options={[{ value: "3", label: "3 dias" }, { value: "7", label: "7 dias" }, { value: "15", label: "15 dias" }, { value: "30", label: "30 dias" }]} /></div>
            <Switch label="Quem abrir pode aprovar e pedir ajustes" checked={canDecide} onChange={setCanDecide} />
          </div>
          <ul className="plan-pick-list">
            {sorted.map((e) => <li key={e.id}><span className="tnum">{ddmm(e.start)}{e.time ? ` · ${e.time}` : ""}</span><b className="e-ellipsis">{e.title}</b><Badge tone={stageMeta(stageOf(e)).tone} dot>{stageMeta(stageOf(e)).label}</Badge></li>)}
          </ul>
        </div>
      )}
    </Modal>
  );
}
