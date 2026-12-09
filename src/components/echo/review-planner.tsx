// ---------------------------------------------------------------------------
// Echo · Planejar avaliações da semana.
// A pessoa vê o que precisa de avaliação (briefing, roteiro, arte, vídeo…), agrupado por
// demanda, e encaixa cada etapa num dia e numa janela (manhã/tarde) da agenda de avaliação.
// - Clique para selecionar e clique na janela; ou arraste o material até a janela.
// - "Encaixar em sequência": propõe briefing → arte → vídeo em janelas seguidas com vaga,
//   respeitando a previsão de cada etapa. Só reserva depois de confirmar.
// - A mesma agenda aparece para todos (Avaliações, Liderança, material, Agenda).
// ---------------------------------------------------------------------------
import { Link } from "@tanstack/react-router";
import { useMemo, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { Badge, Button, ClientLogo, EmptyState } from "./primitives";
import { Select } from "./controls";
import { Modal } from "./overlays";
import { Icon } from "./icon";
import { BookReviewModal, activeBookingOf, useAgenda, useAgendaNow, useAgendaRefresh, useReviewRights, useReviewers } from "./review-agenda";
import { bookReview, moveBooking } from "@/lib/review-agenda-data";
import {
  addDaysISO, bookingCondition, CONDITION_LABEL, dayName, dayShort, ddmm, isWorkday, loadOf, mondayOfISO, needsReview, orderedWindows, planSequence, queueOf,
  slotText, STAGE_ORDER, stageLabel, stageOf, suggestSlots, windowEnded, windowHours, type Booking, type Proposal, type WindowKey,
} from "@/lib/review-agenda";
import { DONE, type OpsTask } from "@/lib/ops-data";

type Who = "eu" | "todos";
type Group = { key: string; title: string; brand: string; items: OpsTask[] };
const HALVES: { label: string; keys: WindowKey[] }[] = [
  { label: "Manhã", keys: ["manha_inicio", "manha_fim"] },
  { label: "Tarde", keys: ["tarde_inicio", "tarde_fim"] },
];
const stageRank = (t: OpsTask) => STAGE_ORDER.indexOf(stageOf(t.title, t.likeMaterial));
const cleanTitle = (s: string | null | undefined) => (s ?? "").replace(/[[\]]/g, "");

/** Materiais que precisam de avaliação e ainda não têm reserva, agrupados por demanda (cliente + entrega). */
function toBook(tasks: OpsTask[], agendaHas: (id: string) => boolean, mine: (t: OpsTask) => boolean, who: Who): Group[] {
  const list = tasks.filter((t) => t.status !== DONE && needsReview(t) && !agendaHas(t.id) && (who === "todos" || mine(t)));
  const map = new Map<string, Group>();
  for (const t of list) {
    const key = `${t.brand.id}|${t.workOrderId ?? t.frontName ?? ""}`;
    const g = map.get(key) ?? { key, brand: t.brand.name, title: cleanTitle(t.orderTitle) || t.frontName || "Avulsas", items: [] };
    g.items.push(t);
    map.set(key, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, items: g.items.sort((a, b) => stageRank(a) - stageRank(b) || (a.due ?? "9").localeCompare(b.due ?? "9")) }))
    .sort((a, b) => (a.items[0].due ?? "9").localeCompare(b.items[0].due ?? "9") || a.brand.localeCompare(b.brand));
}

export function ReviewPlanner({ tasks, me, myId, onOpen, onChanged }: { tasks: OpsTask[]; me: string | null; myId?: string | null; onOpen: (id: string) => void; onChanged: () => void }) {
  const agenda = useAgenda();
  const refresh = useAgendaRefresh();
  const rights = useReviewRights();
  const { reviewers, nameOf } = useReviewers();
  const a = agenda.data;
  const now = useAgendaNow(a?.settings.timezone ?? "America/Sao_Paulo");
  const [week, setWeek] = useState(mondayOfISO(now.date));
  const [who, setWho] = useState<Who>("eu");
  const [selected, setSelected] = useState<string[]>([]);
  const [reviewer, setReviewer] = useState("");
  const [proposal, setProposal] = useState<Proposal[] | null>(null);
  const [drag, setDrag] = useState<{ kind: "task" | "booking"; id: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [overload, setOverload] = useState<{ date: string; window: WindowKey; ids: string[] } | null>(null);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);

  const mine = (t: OpsTask) => (!!myId && t.ownerId === myId) || (!!me && t.owner === me);
  const windows = orderedWindows(a?.windows ?? []);
  const taskOf = (id: string) => tasks.find((t) => t.id === id);
  const groups = useMemo(() => (a ? toBook(tasks, (id) => !!activeBookingOf(a, id), mine, who) : []), [a, tasks, who, me, myId]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = useMemo(() => (a ? Array.from({ length: 7 }, (_, i) => addDaysISO(week, i)).filter((d) => isWorkday(a.settings, d)) : []), [a, week]);
  const single = selected.length === 1 ? taskOf(selected[0]) : null;
  const sug = useMemo(() => (a && single ? suggestSlots(single, a.settings, windows, a.bookings, now, 3) : []), [a, single?.id, now]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return null;

  const closed = (d: string, k: WindowKey) => d < now.date || !isWorkday(a.settings, d) || windowEnded(d, windows.find((w) => w.key === k), now) || windows.find((w) => w.key === k)?.active === false;
  const toggle = (id: string) => { setProposal(null); setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const after = () => { setSelected([]); setProposal(null); refresh(); onChanged(); };

  const book = async (ids: string[], date: string, window: WindowKey) => {
    setBusy(true);
    let ok = 0;
    try {
      for (const id of ids) { await bookReview({ taskId: id, date, window, reviewerId: reviewer || null }); ok++; }
      toast.success(ok === 1 ? "Avaliação agendada" : `${ok} avaliações agendadas`, { description: `${slotText(date, window, windows, now)}${reviewer ? ` · ${nameOf(reviewer)}` : ""} · o status não muda` });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível agendar."); }
    finally { setBusy(false); after(); }
  };
  /** Janela cheia: avisa e deixa a pessoa decidir (nunca remaneja nada sozinho). */
  const tryBook = (ids: string[], date: string, window: WindowKey) => {
    if (!ids.length || closed(date, window)) return;
    const w = windows.find((x) => x.key === window)!;
    const l = loadOf(a.bookings, date, w);
    if (l.capacity !== null && l.used + ids.length > l.capacity) { setOverload({ date, window, ids }); return; }
    void book(ids, date, window);
  };
  const move = async (b: Booking, date: string, window: WindowKey) => {
    if (closed(date, window) || (b.date === date && b.window === window)) return;
    try { await moveBooking(b.id, date, window, null); toast.success("Avaliação reagendada", { description: `${taskOf(b.taskId)?.title} · ${slotText(date, window, windows, now)}` }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível reagendar."); }
    finally { refresh(); onChanged(); }
  };
  const confirmProposal = async () => {
    if (!proposal) return;
    setBusy(true);
    let ok = 0;
    try { for (const p of proposal) { await bookReview({ taskId: p.taskId, date: p.date, window: p.window, reviewerId: reviewer || null }); ok++; } toast.success(`${ok} ${ok === 1 ? "avaliação agendada" : "avaliações agendadas"} em sequência`); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível agendar tudo.", { description: ok ? `${ok} já ficaram agendadas.` : undefined }); }
    finally { setBusy(false); after(); }
  };
  const sequence = (items: OpsTask[]) => {
    const p = planSequence(items, a.settings, windows, a.bookings, now);
    if (!p.length) { toast.error("Não há janelas livres nas próximas semanas."); return; }
    setSelected([]); setProposal(p);
    const first = p[0].date;
    if (first < week || first > addDaysISO(week, 6)) setWeek(mondayOfISO(first));
  };

  // Arrastar: material da lista → janela (agenda); reserva → outra janela (reagenda).
  const dragProps = (kind: "task" | "booking", id: string) => ({
    draggable: kind === "task" || rights.canOrganize,
    onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); setDrag({ kind, id }); },
    onDragEnd: () => { setDrag(null); setOver(null); },
  });
  const dropProps = (d: string, k: WindowKey) => closed(d, k) ? {} : ({
    onDragOver: (e: DragEvent) => { if (!drag) return; e.preventDefault(); setOver(`${d}|${k}`); },
    onDragLeave: () => setOver((o) => (o === `${d}|${k}` ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault(); setOver(null);
      if (!drag) return;
      if (drag.kind === "task") tryBook(selected.includes(drag.id) ? selected : [drag.id], d, k);
      else { const b = a.bookings.find((x) => x.id === drag.id); if (b) void move(b, d, k); }
      setDrag(null);
    },
  });

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const reviewerOptions = [{ value: "", label: "Padrão de cada cliente" }, ...reviewers.map((p) => ({ value: p.id, label: p.name }))];
  const proposalAt = (d: string, k: WindowKey) => (proposal ?? []).filter((p) => p.date === d && p.window === k);

  return (
    <div className="rp">
      <aside className="rp-side e-glass" aria-label="Materiais para agendar">
        <header className="rp-side-h">
          <b>Precisa de avaliação</b><span className="e-badge glass tnum">{total}</span>
          <span className="e-grow" />
          <div className="rp-who" role="group" aria-label="De quem">
            <button type="button" className={who === "eu" ? "on" : ""} onClick={() => { setWho("eu"); setSelected([]); }}>Meus</button>
            <button type="button" className={who === "todos" ? "on" : ""} onClick={() => { setWho("todos"); setSelected([]); }}>Equipe</button>
          </div>
        </header>
        <p className="e-caption" style={{ margin: 0 }}>Selecione e clique na janela, ou arraste. O status do material não muda.</p>
        {groups.length === 0 ? <EmptyState compact icon="checkCircle" title="Tudo agendado" text={who === "eu" ? "Seus materiais que passam por avaliação já têm reserva." : "Nada da equipe esperando reserva."} /> : (
          <div className="rp-groups">
            {groups.map((g) => (
              <section key={g.key} className="rp-group">
                <header>
                  <ClientLogo name={g.brand} size="sm" />
                  <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{g.brand}</b><small className="e-caption e-ellipsis" style={{ display: "block" }}>{g.title}</small></span>
                  {g.items.length > 1 && <Button size="sm" variant="ghost" icon="sparkle" title="Propõe uma janela para cada etapa, em ordem (briefing → arte → vídeo)" onClick={() => sequence(g.items)}>Em sequência</Button>}
                </header>
                {g.items.map((t) => {
                  const on = selected.includes(t.id);
                  return (
                    <button key={t.id} type="button" className={`rp-item${on ? " on" : ""}${drag?.id === t.id ? " dragging" : ""}`} aria-pressed={on} onClick={() => toggle(t.id)} {...dragProps("task", t.id)}>
                      <span className={`rp-stage s-${stageOf(t.title, t.likeMaterial)}`}>{stageLabel(stageOf(t.title, t.likeMaterial))}</span>
                      <span className="e-grow" style={{ minWidth: 0 }}>
                        <b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b>
                        <small className="e-caption e-ellipsis" style={{ display: "block" }}>{t.status}{t.owner && who === "todos" ? ` · ${t.owner.split(" ")[0]}` : ""}{t.due ? ` · conclui ${ddmm(t.due)}` : ""}</small>
                      </span>
                      <Icon name={on ? "checkCircle" : "plus"} size="sm" />
                    </button>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </aside>

      <div className="rp-main stack">
        <div className="e-row wrap" style={{ gap: 8 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Semana anterior" onClick={() => setWeek(addDaysISO(week, -7))} />
          <b className="db-day">Semana {ddmm(week)} – {ddmm(addDaysISO(week, 6))}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próxima semana" onClick={() => setWeek(addDaysISO(week, 7))} />
          {week !== mondayOfISO(now.date) && <button type="button" className="e-link" onClick={() => setWeek(mondayOfISO(now.date))}>Esta semana</button>}
          <span className="e-grow" />
          <div style={{ minWidth: 220 }}><Select label="Quem avalia" value={reviewer} onChange={setReviewer} icon="eye" options={reviewerOptions} /></div>
        </div>

        {selected.length > 0 && !proposal && (
          <div className="rp-bar" role="status">
            <Icon name="calendar" size="sm" />
            <span className="e-grow"><b>{selected.length === 1 ? single?.title : `${selected.length} materiais`}</b> · clique na janela em que a avaliação deve acontecer{sug.length > 0 ? ". As janelas sugeridas estão destacadas." : "."}</span>
            {selected.length > 1 && <Button size="sm" variant="secondary" icon="sparkle" onClick={() => sequence(selected.map(taskOf).filter(Boolean) as OpsTask[])}>Encaixar em sequência</Button>}
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Limpar</Button>
          </div>
        )}
        {proposal && (
          <div className="rp-bar prop" role="status">
            <Icon name="sparkle" size="sm" />
            <span className="e-grow"><b>Proposta: {proposal.length} {proposal.length === 1 ? "avaliação" : "avaliações"} em sequência</b> · {proposal.map((p) => `${stageLabel(stageOf(taskOf(p.taskId)?.title))} ${dayShort(p.date)} ${ddmm(p.date)} ${p.window.startsWith("manha") ? "manhã" : "tarde"}`).join(" → ")}. Nada foi reservado ainda.</span>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setProposal(null)}>Descartar</Button>
            <Button size="sm" icon="check" loading={busy} onClick={confirmProposal}>Confirmar</Button>
          </div>
        )}

        <div className="rp-grid" style={{ ["--cols" as string]: days.length }} role="table" aria-label="Agenda de avaliações da semana: dias, manhã e tarde">
          <div className="rp-row rp-head" role="row">
            <span role="columnheader" />
            {days.map((d) => <span key={d} role="columnheader" className={d === now.date ? "today" : ""}>{dayShort(d)} <b className="tnum">{ddmm(d)}</b></span>)}
          </div>
          {HALVES.map((h) => (
            <div key={h.label} className="rp-half" role="rowgroup" aria-label={h.label}>
              <div className="rp-half-h" role="row"><b role="rowheader">{h.label}</b></div>
              {h.keys.map((k) => {
                const w = windows.find((x) => x.key === k)!;
                return (
                  <div key={k} className="rp-row" role="row">
                    <span className="rp-wl" role="rowheader"><b>{w.label.replace(/ da (manhã|tarde)$/i, "")}</b><small>{windowHours(w) ?? (k.endsWith("inicio") ? "1ª metade" : "2ª metade")}</small></span>
                    {days.map((d) => {
                      const off = closed(d, k);
                      const queue = queueOf(a.bookings, d, k).filter((b) => taskOf(b.taskId));
                      const load = loadOf(a.bookings, d, w);
                      const isSug = sug.some((s) => s.date === d && s.window === k);
                      const props = proposalAt(d, k);
                      const pick = selected.length > 0 && !off && !proposal;
                      return (
                        <div key={d} role="cell"
                          className={`rp-cell${off ? " off" : ""}${pick ? " pick" : ""}${isSug ? " sug" : ""}${load.over ? " over" : load.full ? " full" : ""}${over === `${d}|${k}` ? " drop" : ""}`}
                          onClick={() => pick && tryBook(selected, d, k)}
                          aria-label={`${dayName(d, now)} · ${w.label}${off ? " · encerrada" : ""}`}
                          {...dropProps(d, k)}>
                          {load.capacity !== null && <span className="rp-load tnum">{load.used}/{load.capacity}</span>}
                          {queue.map((b) => {
                            const t = taskOf(b.taskId)!;
                            const c = bookingCondition(b, t, windows, now);
                            return (
                              <button key={b.id} type="button" className={`ra-mini c-${c}${mine(t) ? " mine" : ""}${drag?.id === b.id ? " dragging" : ""}`}
                                title={`${t.brand.name} · ${t.title} · ${CONDITION_LABEL[c]}${b.reviewerId ? ` · avalia ${nameOf(b.reviewerId) ?? ""}` : ""}`}
                                onClick={(e) => { e.stopPropagation(); if (rights.canOrganize) setEditing(b); else onOpen(t.id); }} {...dragProps("booking", b.id)}>
                                <i aria-hidden="true" /><span className="e-ellipsis">{stageLabel(b.stage)} · {t.brand.name.split(" ")[0]}</span>
                              </button>
                            );
                          })}
                          {props.map((p) => { const t = taskOf(p.taskId); return <span key={p.taskId} className="ra-mini rp-ghost"><Icon name="sparkle" size="sm" /><span className="e-ellipsis">{stageLabel(stageOf(t?.title))} · {t?.brand.name.split(" ")[0]}</span></span>; })}
                          {pick && <span className="rp-plus" aria-hidden="true"><Icon name="plus" size="sm" />{isSug ? "Sugerida" : "Agendar"}</span>}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="ra-legend e-caption"><span><i className="c-previsto" />Previsto (ainda produzindo)</span><span><i className="c-pronto" />Pronto para avaliar</span><span><i className="c-previsao_nao_cumprida" />Pendência</span><span>Clique numa reserva para reagendar ou cancelar · arraste para mudar de janela</span></div>
      </div>

      <Modal open={!!overload} onClose={() => setOverload(null)} icon="alert" tone="soft" title="Janela cheia" sub={overload ? slotText(overload.date, overload.window, windows, now) : ""}
        footer={<><Button variant="secondary" onClick={() => setOverload(null)}>Escolher outra janela</Button><Button icon="check" onClick={() => { const o = overload!; setOverload(null); void book(o.ids, o.date, o.window); }}>Agendar mesmo assim</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>Esta janela já atingiu a capacidade definida pela direção. Se agendar mesmo assim, ela aparece como sobrecarga para todos e ninguém é remanejado.</p>
      </Modal>
      <BookReviewModal task={editing ? taskOf(editing.taskId) ?? null : null} booking={editing} open={!!editing} onClose={() => setEditing(null)} onDone={() => { refresh(); onChanged(); }} />
    </div>
  );
}

/**
 * Quadro pequeno na Agenda de cada pessoa: "insira aqui o que precisa de avaliação".
 * Mostra os materiais dela sem reserva (com a melhor janela a um clique) e as próximas avaliações já marcadas.
 */
export function ReviewAgendaCard({ tasks, me, myId, onChanged }: { tasks: OpsTask[]; me: string | null; myId?: string | null; onChanged: () => void }) {
  const agenda = useAgenda();
  const refresh = useAgendaRefresh();
  const a = agenda.data;
  const now = useAgendaNow(a?.settings.timezone ?? "America/Sao_Paulo");
  const [picking, setPicking] = useState<OpsTask | null>(null);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!a) return null;
  const windows = orderedWindows(a.windows);
  const mine = (t: OpsTask) => (!!myId && t.ownerId === myId) || (!!me && t.owner === me);
  const my = tasks.filter(mine);
  const todo = my.filter((t) => t.status !== DONE && needsReview(t) && !activeBookingOf(a, t.id)).sort((x, y) => stageRank(x) - stageRank(y) || (x.due ?? "9").localeCompare(y.due ?? "9"));
  const booked = a.bookings.filter((b) => b.state === "ativo" && my.some((t) => t.id === b.taskId)).sort((x, y) => x.date.localeCompare(y.date) || windows.findIndex((w) => w.key === x.window) - windows.findIndex((w) => w.key === y.window));
  const week = Array.from({ length: 7 }, (_, i) => addDaysISO(mondayOfISO(now.date), i)).filter((d) => isWorkday(a.settings, d));
  const count = (d: string, half: "manha" | "tarde") => booked.filter((b) => b.date === d && b.window.startsWith(half)).length;
  const quick = async (t: OpsTask, date: string, window: WindowKey) => {
    setBusy(t.id);
    try { await bookReview({ taskId: t.id, date, window }); toast.success("Avaliação agendada", { description: `${t.title} · ${slotText(date, window, windows, now)}` }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível agendar."); }
    finally { setBusy(null); refresh(); onChanged(); }
  };

  return (
    <section className="now-panel e-glass rp-card" style={{ ["--c" as string]: "var(--review-ink, #7c3aed)" }} aria-label="Avaliações internas">
      <header>
        <span className="now-ic"><Icon name="eye" size="sm" /></span><h3>Avaliações internas</h3>
        {todo.length > 0 && <Badge tone="review">{todo.length} para agendar</Badge>}
        <span className="e-grow" />
        <Link to={"/workspace/avaliacoes" as never} search={{ aba: "agendar" } as never} className="e-link">Planejar a semana →</Link>
      </header>
      <div className="now-body stack" style={{ gap: 10 }}>
        <div className="rp-mini" style={{ ["--cols" as string]: week.length }} role="table" aria-label="Suas avaliações nesta semana">
          <span role="columnheader" />{week.map((d) => <span key={d} role="columnheader" className={d === now.date ? "today" : ""}>{dayShort(d)}</span>)}
          {(["manha", "tarde"] as const).map((h) => [
            <span key={h} role="rowheader">{h === "manha" ? "Manhã" : "Tarde"}</span>,
            ...week.map((d) => { const n = count(d, h); return <span key={d + h} role="cell" className={n ? "on" : d < now.date ? "past" : ""}>{n || ""}</span>; }),
          ])}
        </div>
        {todo.length > 0 ? (
          <div className="stack" style={{ gap: 6 }}>
            <span className="e-label">Insira aqui o que precisa de avaliação</span>
            {todo.slice(0, 5).map((t) => {
              const s = suggestSlots(t, a.settings, windows, a.bookings, now, 1)[0];
              return (
                <div key={t.id} className="rp-todo">
                  <span className={`rp-stage s-${stageOf(t.title, t.likeMaterial)}`}>{stageLabel(stageOf(t.title, t.likeMaterial))}</span>
                  <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><small className="e-caption e-ellipsis" style={{ display: "block" }}>{t.brand.name} · {t.status}</small></span>
                  {s && <Button size="sm" variant="secondary" loading={busy === t.id} title={s.reason} onClick={() => quick(t, s.date, s.window)}>{s.date === now.date ? "Hoje" : `${dayShort(s.date)} ${ddmm(s.date)}`} · {s.window.startsWith("manha") ? "manhã" : "tarde"}</Button>}
                  <Button size="sm" variant="ghost" icon="calendar" aria-label={`Escolher outro horário para ${t.title}`} title="Escolher dia, janela e avaliador" onClick={() => setPicking(t)} />
                </div>
              );
            })}
            {todo.length > 5 && <Link to={"/workspace/avaliacoes" as never} search={{ aba: "agendar" } as never} className="e-link e-small">Mais {todo.length - 5} para agendar →</Link>}
          </div>
        ) : <span className="e-caption ra-hint"><Icon name="checkCircle" size="sm" /> Tudo que é seu e passa por avaliação já está na agenda.</span>}
        {booked.length > 0 && (
          <div className="stack" style={{ gap: 4 }}>
            <span className="e-label">Já agendadas</span>
            {booked.slice(0, 4).map((b) => { const t = tasks.find((x) => x.id === b.taskId)!; const c = bookingCondition(b, t, windows, now); return (
              <button key={b.id} type="button" className={`ra-mini c-${c}`} onClick={() => setEditing(b)} title={`${CONDITION_LABEL[c]} · clique para reagendar ou cancelar`}>
                <i aria-hidden="true" /><span className="e-ellipsis">{slotText(b.date, b.window, windows, now)} · {t.title} · {t.brand.name}</span>
              </button>
            ); })}
          </div>
        )}
      </div>
      <BookReviewModal task={picking} open={!!picking} onClose={() => setPicking(null)} onDone={onChanged} />
      <BookReviewModal task={editing ? tasks.find((t) => t.id === editing.taskId) ?? null : null} booking={editing} open={!!editing} onClose={() => setEditing(null)} onDone={onChanged} />
    </section>
  );
}
