// ---------------------------------------------------------------------------
// Echo · Organização do mês (dentro do "Planejamento do mês")
// O que a equipe precisa ter à mão para tocar o mês: checklist e tarefas
// importantes, datas das gravações, links de documentos, roteiros e mídias e
// anotações livres. Tudo fica salvo no mês do cliente e é salvo sozinho.
// Qualquer item (tarefa, atendimento, gravação, link ou lembrete das anotações)
// pode virar uma tarefa da agenda do Workspace, com dia, horário e responsável.
// ---------------------------------------------------------------------------
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "./primitives";
import { Checkbox, Chip, Field, Floating, LineTabs, Select, TextArea, DateInput, InlineTime, usePopover } from "./controls";
import { Icon } from "./icon";
import { listPickable } from "@/lib/team-data";
import { createOpsTask, myName } from "@/lib/ops-data";
import {
  LABEL_COLORS, PLAN_LINK_KINDS, SUGGESTED_LABELS, loadClientLabels, monthEnd, newLabelId, newPlanId, readPlan, saveClientLabels, saveMonth,
  type CalendarData, type MonthPlan, type PlanLabel, type PlanLink, type PlanLinkKind, type PlanReminder, type PlanShoot, type PlanTask,
} from "@/lib/content-calendar-data";

type Tab = "tarefas" | "atendimento" | "gravacoes" | "links" | "notas";
const pad = (n: number) => String(n).padStart(2, "0");
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const weekday = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
const normUrl = (u: string) => { const t = u.trim(); return !t ? "" : /^https?:\/\//i.test(t) ? t : `https://${t}`; };

/** Passos que se repetem todo mês: um clique e entram no checklist. */
const SUGGESTED = [
  "Reunião de pauta com o cliente", "Fechar os roteiros", "Agendar as gravações", "Separar o material bruto no Drive",
  "Editar os vídeos", "Criar as artes", "Enviar a pauta para avaliação", "Agendar as publicações", "Relatório do mês",
];
/** Pedidos e combinados com o cliente que costumam aparecer todo mês. */
const SUGGESTED_CARE = [
  "Solicitar fotos ao cliente", "Pedir aprovação da pauta", "Confirmar data da gravação", "Cobrar materiais do cliente",
  "Enviar relatório ao cliente", "Reunião de alinhamento", "Responder dúvidas do cliente", "Pedir depoimentos e avaliações",
];

export function MonthPlanPanel({ data, cursor, onSaved }: { data: CalendarData; cursor: string; onSaved: () => void }) {
  const [plan, setPlan] = useState<MonthPlan>(data.month.plan);
  const [notes, setNotes] = useState(data.month.notes ?? "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>("tarefas");
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("echo:month-plan-open") !== "0"; } catch { return true; } });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: open, staleTime: 60_000 });
  const me = useQuery({ queryKey: ["ops-me"], queryFn: myName, enabled: open, staleTime: Infinity });
  const labelsQ = useQuery({ queryKey: ["client-labels", data.brand.id], queryFn: () => loadClientLabels(data.brand.id), enabled: open, staleTime: 60_000 });
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [filter, setFilter] = useState<string[]>([]);
  const latest = useRef({ plan, notes });
  latest.current = { plan, notes };

  // Trocou de mês (ou de cliente): começa do que está salvo.
  // Se havia alterações que não chegaram ao banco (falha, aba fechada), elas voltam e são salvas.
  const draftKey = `echo:month-plan-draft:${data.brand.id}:${data.month.month}`;
  useEffect(() => {
    let draft: { plan: MonthPlan; notes: string } | null = null;
    try { const raw = localStorage.getItem(draftKey); if (raw) draft = JSON.parse(raw); } catch { /* sem armazenamento */ }
    if (draft?.plan) { setPlan(readPlan(draft.plan)); setNotes(draft.notes ?? ""); setDirty(true); }
    else { setPlan(data.month.plan); setNotes(data.month.notes ?? ""); setDirty(false); }
  }, [data.brand.id, data.month.month]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!dirty) return;
    try { localStorage.setItem(draftKey, JSON.stringify({ plan, notes })); } catch { /* sem armazenamento */ }
  }, [dirty, plan, notes, draftKey]);

  // Salva sozinho, um instante depois da última mudança.
  useEffect(() => {
    if (!dirty) return;
    const t = window.setTimeout(async () => {
      setSaving(true);
      try {
        await saveMonth(data.brand.id, data.brand.slug, cursor, { plan: latest.current.plan, notes: latest.current.notes });
        setDirty(false); onSaved();
        try { localStorage.removeItem(draftKey); } catch { /* sem armazenamento */ }
      } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível salvar a organização do mês."); }
      finally { setSaving(false); }
    }, 800);
    return () => window.clearTimeout(t);
  }, [dirty, plan, notes]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (fn: (p: MonthPlan) => MonthPlan) => { setPlan((p) => fn(p)); setDirty(true); };
  const toggleOpen = () => { setOpen((v) => { try { localStorage.setItem("echo:month-plan-open", v ? "0" : "1"); } catch { /* sem armazenamento */ } return !v; }); };

  const labels = labelsQ.data ?? [];
  const ctx: AgendaCtx = {
    brand: { id: data.brand.id, name: data.brand.name, slug: data.brand.slug }, people: (people.data ?? []).map((p) => p.name), me: me.data ?? null,
    labels, filter: filter.filter((id) => labels.some((l) => l.id === id)), openLabels: () => setLabelsOpen(true),
  };
  const doneTasks = plan.tasks.filter((t) => t.done).length;
  const important = plan.tasks.filter((t) => t.important && !t.done).length;
  const late = plan.tasks.filter((t) => !t.done && t.due && t.due < todayIso()).length;
  const careOpen = plan.care.filter((t) => !t.done).length;
  const nextShoot = [...plan.shoots].filter((s) => !s.done && s.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <section className="mplan" aria-label="Organização do mês">
      <header className="mplan-head">
        <button type="button" className="mplan-toggle" aria-expanded={open} onClick={toggleOpen}>
          <Icon name={open ? "chevDown" : "chevRight"} size="sm" />
          <b>Organização do mês</b>
        </button>
        <div className="mplan-sum e-caption tnum">
          <span><Icon name="checks" size="sm" /> {doneTasks}/{plan.tasks.length} tarefa(s)</span>
          {careOpen > 0 && <span><Icon name="message" size="sm" /> {careOpen} de atendimento</span>}
          {important > 0 && <span className="warn"><Icon name="flag" size="sm" /> {important} importante(s)</span>}
          {late > 0 && <span className="danger"><Icon name="alert" size="sm" /> {late} atrasada(s)</span>}
          <span><Icon name="video" size="sm" /> {nextShoot ? `Próxima gravação ${ddmm(nextShoot.date)}${nextShoot.time ? ` · ${nextShoot.time}` : ""}` : `${plan.shoots.length} gravação(ões)`}</span>
          <span><Icon name="link" size="sm" /> {plan.links.length} link(s)</span>
          {open && <button type="button" className={`e-btn ${labelsOpen ? "secondary" : "ghost"} sm mplan-labels-btn`} aria-expanded={labelsOpen} onClick={() => setLabelsOpen(!labelsOpen)}><Icon name="tag" size="sm" /> Etiquetas{labels.length ? ` (${labels.length})` : ""}</button>}
          <span className="mplan-save" aria-live="polite">{saving ? "Salvando…" : dirty ? "Alterações não salvas" : ""}</span>
        </div>
      </header>
      {open && (
        <div className="mplan-body">
          <LineTabs value={tab} onChange={setTab} items={[
            { value: "tarefas", label: "Checklist e tarefas", icon: "checks", count: plan.tasks.filter((t) => !t.done).length },
            { value: "atendimento", label: "Atendimento", icon: "message", count: careOpen },
            { value: "gravacoes", label: "Gravações", icon: "video", count: plan.shoots.length },
            { value: "links", label: "Documentos, roteiros e mídias", icon: "link", count: plan.links.length },
            { value: "notas", label: "Anotações", icon: "fileText" },
          ]} />
          {labelsOpen && <LabelManager brandId={data.brand.id} labels={labels} loading={labelsQ.isLoading} onClose={() => setLabelsOpen(false)} />}
          {labels.length > 0 && (tab === "tarefas" || tab === "atendimento" || tab === "gravacoes") && (
            <div className="mplan-filter" role="group" aria-label="Filtrar por etiqueta">
              <span className="e-caption"><Icon name="filter" size="sm" /> Filtrar:</span>
              {labels.map((l) => { const on = ctx.filter.includes(l.id); return (
                <button key={l.id} type="button" className={`mplan-label pick${on ? " on" : ""}`} style={{ ["--lc" as string]: l.color }} aria-pressed={on}
                  onClick={() => setFilter(on ? filter.filter((x) => x !== l.id) : [...filter, l.id])}>{l.name}</button>
              ); })}
              {ctx.filter.length > 0 && <button type="button" className="e-link" style={{ fontSize: 12 }} onClick={() => setFilter([])}>Limpar</button>}
            </div>
          )}
          <p className="e-caption mplan-hint"><Icon name="calendar" size="sm" /> Use o botão de agenda em cada item para incluí-lo na agenda do Workspace (sua ou de alguém da equipe), com dia e horário.</p>
          {tab === "tarefas" && <Tasks key="tarefas" field="tasks" plan={plan} change={change} ctx={ctx} cursor={cursor} />}
          {tab === "atendimento" && <Tasks key="atendimento" field="care" plan={plan} change={change} ctx={ctx} cursor={cursor} />}
          {tab === "gravacoes" && <Shoots plan={plan} change={change} cursor={cursor} ctx={ctx} />}
          {tab === "links" && <Links plan={plan} change={change} ctx={ctx} cursor={cursor} />}
          {tab === "notas" && (
            <div className="mplan-pane">
              <TextArea label="Anotações do mês" optional max={8000} rows={6} value={notes}
                placeholder="Combinados com o cliente, ideias soltas, pontos de atenção, metas e números do mês…"
                onChange={(e) => { setNotes(e.target.value); setDirty(true); }} />
              <Reminders plan={plan} change={change} ctx={ctx} cursor={cursor} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

type Change = (fn: (p: MonthPlan) => MonthPlan) => void;

function Tasks({ field, plan, change, ctx, cursor }: { field: "tasks" | "care"; plan: MonthPlan; change: Change; ctx: AgendaCtx; cursor: string }) {
  const care = field === "care";
  const [text, setText] = useState("");
  const [imp, setImp] = useState(false);
  const [due, setDue] = useState("");
  const [sched, setSched] = useState<string | null>(null);
  const items = plan[field];
  const add = (t = text, important = imp) => {
    const v = t.trim(); if (!v) return;
    change((p) => ({ ...p, [field]: [...p[field], { id: newPlanId(care ? "pa" : "pt"), text: v, done: false, important, due: due || null, owner: null, agendaId: null }] }));
    if (t === text) { setText(""); setImp(false); setDue(""); }
  };
  const upd = (id: string, patch: Partial<PlanTask>) => change((p) => ({ ...p, [field]: p[field].map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  const del = (id: string) => change((p) => ({ ...p, [field]: p[field].filter((t) => t.id !== id) }));
  // Importantes primeiro, depois por prazo; feitas vão para o fim.
  const list = [...items].filter((t) => passes(ctx, t.labels)).sort((a, b) => Number(a.done) - Number(b.done) || Number(b.important) - Number(a.important) || (a.due ?? "9").localeCompare(b.due ?? "9"));
  const missing = (care ? SUGGESTED_CARE : SUGGESTED).filter((s) => !items.some((t) => t.text.toLowerCase() === s.toLowerCase()));
  const today = todayIso();
  const noun = care ? "pedido" : "tarefa";

  return (
    <div className="mplan-pane">
      {care && <p className="e-caption mplan-empty">O que precisa ser feito com o cliente: pedir fotos, cobrar material, confirmar datas. Fica aqui na página do cliente e, se quiser, vira tarefa na agenda.</p>}
      <form className="mplan-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field aria-label={care ? "Novo item de atendimento" : "Nova tarefa"} placeholder={care ? "O que precisa ser feito com o cliente? (ex.: solicitar fotos)" : "O que precisa ser feito neste mês?"} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className={`mplan-star${imp ? " on" : ""}`} aria-pressed={imp} title="Marcar como importante" onClick={() => setImp(!imp)}><Icon name="flag" size="sm" /></button>
        <DateInput compact inputClassName="mplan-date" aria-label="Prazo" value={due} min={cursor} max={monthEnd(cursor)} clearable onChange={setDue} />
        <Button type="submit" icon="plus" disabled={!text.trim()}>Adicionar</Button>
      </form>
      {missing.length > 0 && (
        <div className="mplan-sugg"><span className="e-caption">Sugestões:</span>{missing.slice(0, 6).map((s) => <Chip key={s} icon="plus" onClick={() => add(s, false)}>{s}</Chip>)}</div>
      )}
      {list.length === 0 ? <p className="e-caption mplan-empty">{ctx.filter.length ? "Nenhum item com essas etiquetas." : care ? "Nenhum item de atendimento ainda." : "Nenhuma tarefa ainda. Monte o checklist do mês acima."}</p> : (
        <ul className="mplan-list">
          {list.map((t) => (
            <Fragment key={t.id}>
              <li className={`mplan-task${t.done ? " done" : ""}${t.important ? " imp" : ""}`}>
                <Checkbox checked={t.done} onChange={(v) => upd(t.id, { done: v })} />
                <input className="mplan-inline" aria-label={care ? "Atendimento" : "Tarefa"} value={t.text} onChange={(e) => upd(t.id, { text: e.target.value })} />
                <LabelChips ctx={ctx} ids={t.labels} />
                <LabelPicker ctx={ctx} ids={t.labels ?? []} onChange={(ids) => upd(t.id, { labels: ids })} />
                <button type="button" className={`mplan-star${t.important ? " on" : ""}`} aria-pressed={t.important} title={t.important ? "Importante" : "Marcar como importante"} onClick={() => upd(t.id, { important: !t.important })}><Icon name="flag" size="sm" /></button>
                <DateInput compact inputClassName={`mplan-date${!t.done && t.due && t.due < today ? " late" : ""}`} aria-label="Prazo" value={t.due ?? ""} clearable onChange={(v) => upd(t.id, { due: v || null })} />
                <div className="mplan-owner">
                  <Select aria-label="Responsável" placeholder="Responsável" value={t.owner ?? ""} onChange={(v) => upd(t.id, { owner: v || null })}
                    options={[{ value: "", label: "Sem responsável" }, ...ctx.people.map((n) => ({ value: n, label: n }))]} />
                </div>
                <AgendaButton linked={!!t.agendaId} open={sched === t.id} onClick={() => setSched(sched === t.id ? null : t.id)} />
                <button type="button" className="plan-check-x" aria-label={`Remover ${noun}`} onClick={() => del(t.id)}><Icon name="x" size="sm" /></button>
              </li>
              {sched === t.id && (
                <AgendaForm ctx={ctx} cursor={cursor} sector={care ? "Atendimento" : null}
                  initial={{ title: t.text, due: t.due ?? "", time: "", owner: t.owner ?? "" }}
                  note={`${care ? "Atendimento" : "Checklist"} da organização do mês do cliente ${ctx.brand.name}.`}
                  onCancel={() => setSched(null)}
                  onDone={(agendaId, picked) => { upd(t.id, { agendaId, due: t.due ?? picked.due, owner: t.owner ?? (picked.owner || null) }); setSched(null); }} />
              )}
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}

function Shoots({ plan, change, cursor, ctx }: { plan: MonthPlan; change: Change; cursor: string; ctx: AgendaCtx }) {
  const today = todayIso();
  const [sched, setSched] = useState<string | null>(null);
  const first = today >= cursor && today <= monthEnd(cursor) ? today : cursor;
  const blank = { date: first, time: "", title: "", place: "" };
  const [f, setF] = useState(blank);
  useEffect(() => { setF(blank); }, [cursor]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = () => {
    if (!f.date) return;
    change((p) => ({ ...p, shoots: [...p.shoots, { id: newPlanId("ps"), date: f.date, time: f.time || null, title: f.title.trim() || "Gravação", place: f.place.trim() || null, notes: null, done: false, agendaId: null }] }));
    setF({ ...blank, date: f.date });
  };
  const upd = (id: string, patch: Partial<PlanShoot>) => change((p) => ({ ...p, shoots: p.shoots.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const del = (id: string) => change((p) => ({ ...p, shoots: p.shoots.filter((s) => s.id !== id) }));
  const list = [...plan.shoots].filter((s) => passes(ctx, s.labels)).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));

  return (
    <div className="mplan-pane">
      <form className="mplan-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <DateInput compact inputClassName="mplan-date" aria-label="Data da gravação" value={f.date} onChange={(v) => setF({ ...f, date: v })} />
        <InlineTime className="mplan-date" aria-label="Horário" value={f.time} onCommit={(v) => setF({ ...f, time: v ?? "" })} />
        <Field aria-label="O que será gravado" placeholder="O que será gravado (ex.: Reels do lançamento)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <Field aria-label="Local" icon="pin" placeholder="Local" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />
        <Button type="submit" icon="plus">Adicionar</Button>
      </form>
      {list.length === 0 ? <p className="e-caption mplan-empty">{ctx.filter.length ? "Nenhuma gravação com essas etiquetas." : "Nenhuma gravação marcada. As datas aparecem também no calendário."}</p> : (
        <ul className="mplan-list">
          {list.map((s) => (
            <Fragment key={s.id}>
            <li className={`mplan-shoot${s.done ? " done" : ""}${!s.done && s.date < today ? " late" : ""}`}>
              <Checkbox checked={s.done} onChange={(v) => upd(s.id, { done: v })} />
              <span className="mplan-when tnum"><b>{ddmm(s.date)}</b><small>{weekday(s.date)}{s.time ? ` · ${s.time}` : ""}</small></span>
              <div className="mplan-shoot-fields">
                <div className="mplan-shoot-title">
                  <input className="mplan-inline strong" aria-label="O que será gravado" value={s.title} onChange={(e) => upd(s.id, { title: e.target.value })} />
                  <LabelChips ctx={ctx} ids={s.labels} />
                  <LabelPicker ctx={ctx} ids={s.labels ?? []} onChange={(ids) => upd(s.id, { labels: ids })} />
                </div>
                <div className="mplan-shoot-meta">
                  <DateInput compact inputClassName="mplan-date" aria-label="Data" value={s.date} onChange={(v) => v && upd(s.id, { date: v })} />
                  <InlineTime className="mplan-date" aria-label="Horário" value={s.time ?? ""} onCommit={(v) => upd(s.id, { time: v })} />
                  <input className="mplan-inline" aria-label="Local" placeholder="Local" value={s.place ?? ""} onChange={(e) => upd(s.id, { place: e.target.value || null })} />
                  <input className="mplan-inline" aria-label="Observações" placeholder="Observações (roupa, equipamento, quem vai…)" value={s.notes ?? ""} onChange={(e) => upd(s.id, { notes: e.target.value || null })} />
                </div>
              </div>
              <AgendaButton linked={!!s.agendaId} open={sched === s.id} onClick={() => setSched(sched === s.id ? null : s.id)} />
              <button type="button" className="plan-check-x" aria-label="Remover gravação" onClick={() => del(s.id)}><Icon name="x" size="sm" /></button>
            </li>
            {sched === s.id && (
              <AgendaForm ctx={ctx} cursor={cursor} sector={null}
                initial={{ title: `Gravação: ${s.title || "Gravação"}`, due: s.date, time: s.time ?? "", owner: "" }}
                note={[`Gravação do cliente ${ctx.brand.name}.`, s.place ? `Local: ${s.place}.` : "", s.notes ?? ""].filter(Boolean).join(" ")}
                onCancel={() => setSched(null)}
                onDone={(agendaId) => { upd(s.id, { agendaId }); setSched(null); }} />
            )}
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}

function Links({ plan, change, ctx, cursor }: { plan: MonthPlan; change: Change; ctx: AgendaCtx; cursor: string }) {
  const [sched, setSched] = useState<string | null>(null);
  const upd = (id: string, patch: Partial<PlanLink>) => change((p) => ({ ...p, links: p.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const [kind, setKind] = useState<PlanLinkKind>("documento");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const valid = (() => { try { const u = new URL(normUrl(url)); return /^https?:$/.test(u.protocol) && u.hostname.includes("."); } catch { return false; } })();
  const add = () => {
    if (!valid) { toast.error("Cole um link válido (ex.: https://docs.google.com/…)."); return; }
    const u = normUrl(url);
    change((p) => ({ ...p, links: [...p.links, { id: newPlanId("pl"), kind, url: u, label: label.trim() || new URL(u).hostname.replace(/^www\./, ""), agendaId: null }] }));
    setLabel(""); setUrl("");
  };
  const del = (id: string) => change((p) => ({ ...p, links: p.links.filter((l) => l.id !== id) }));
  const groups = PLAN_LINK_KINDS.map((k) => ({ ...k, items: plan.links.filter((l) => l.kind === k.value) })).filter((g) => g.items.length);

  return (
    <div className="mplan-pane">
      <form className="mplan-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="mplan-kind"><Select aria-label="Tipo de link" value={kind} onChange={(v) => setKind(v as PlanLinkKind)} options={PLAN_LINK_KINDS.map((k) => ({ value: k.value, label: k.label, icon: k.icon }))} /></div>
        <Field aria-label="Nome" placeholder="Nome (ex.: Roteiros de dezembro)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Field aria-label="Link" icon="link" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button type="submit" icon="plus" disabled={!url.trim()}>Adicionar</Button>
      </form>
      {groups.length === 0 ? <p className="e-caption mplan-empty">Guarde aqui os links do mês: documentos, roteiros, pastas de mídia e referências.</p> : (
        <div className="mplan-links">
          {groups.map((g) => (
            <div key={g.value} className="mplan-link-group">
              <span className="e-label"><Icon name={g.icon} size="sm" /> {g.label}</span>
              {g.items.map((l) => (
                <Fragment key={l.id}>
                  <div className="mplan-link">
                    <a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url}><Icon name="external" size="sm" /><span>{l.label}</span></a>
                    <AgendaButton linked={!!l.agendaId} open={sched === l.id} onClick={() => setSched(sched === l.id ? null : l.id)} />
                    <button type="button" className="plan-check-x" aria-label={`Remover ${l.label}`} onClick={() => del(l.id)}><Icon name="x" size="sm" /></button>
                  </div>
                  {sched === l.id && (
                    <AgendaForm ctx={ctx} cursor={cursor} sector={null} as="div"
                      initial={{ title: `${g.label}: ${l.label}`, due: "", time: "", owner: "" }}
                      note={`${g.label} do cliente ${ctx.brand.name}: ${l.url}`}
                      onCancel={() => setSched(null)}
                      onDone={(agendaId) => { upd(l.id, { agendaId }); setSched(null); }} />
                  )}
                </Fragment>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Reminders({ plan, change, ctx, cursor }: { plan: MonthPlan; change: Change; ctx: AgendaCtx; cursor: string }) {
  const [adding, setAdding] = useState(false);
  const del = (id: string) => change((p) => ({ ...p, reminders: p.reminders.filter((r) => r.id !== id) }));
  const list = [...plan.reminders].sort((a, b) => a.due.localeCompare(b.due));
  return (
    <div className="mplan-pane">
      <div className="e-row between wrap" style={{ gap: 8 }}>
        <span className="e-label"><Icon name="bell" size="sm" /> Lembretes na agenda</span>
        {!adding && <Button variant="secondary" size="sm" icon="calendar" onClick={() => setAdding(true)}>Criar lembrete na agenda</Button>}
      </div>
      {adding && (
        <AgendaForm ctx={ctx} cursor={cursor} sector={null} as="div"
          initial={{ title: "", due: "", time: "", owner: "" }}
          note={`Lembrete das anotações do mês do cliente ${ctx.brand.name}.`}
          onCancel={() => setAdding(false)}
          onDone={(agendaId, picked) => {
            const r: PlanReminder = { id: newPlanId("pr"), text: picked.title, due: picked.due, owner: picked.owner || null, agendaId };
            change((p) => ({ ...p, reminders: [...p.reminders, r] })); setAdding(false);
          }} />
      )}
      {list.length === 0 && !adding ? <p className="e-caption mplan-empty">Algo das anotações que precisa ser feito num dia certo (ex.: pedir uma foto ao cliente)? Crie um lembrete e ele aparece na agenda no dia.</p> : (
        <ul className="mplan-list">
          {list.map((r) => (
            <li key={r.id} className="mplan-task">
              <span className="mplan-when tnum"><b>{ddmm(r.due)}</b><small>{weekday(r.due)}</small></span>
              <span className="e-grow e-ellipsis">{r.text}</span>
              {r.owner && <span className="e-caption">{r.owner}</span>}
              <span className="mplan-onagenda" title="Já está na agenda"><Icon name="checkCircle" size="sm" /> Na agenda</span>
              <button type="button" className="plan-check-x" aria-label={`Remover lembrete ${r.text}`} title="Remove daqui (a tarefa continua na agenda)" onClick={() => del(r.id)}><Icon name="x" size="sm" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ----- Incluir na agenda -------------------------------------------------------------------
type AgendaCtx = { brand: { id: string; name: string; slug: string }; people: string[]; me: string | null; labels: PlanLabel[]; filter: string[]; openLabels: () => void };
type AgendaPick = { title: string; due: string; time: string; owner: string };

function AgendaButton({ linked, open, onClick }: { linked: boolean; open: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`mplan-star mplan-agenda-btn${linked ? " linked" : ""}${open ? " open" : ""}`} aria-expanded={open}
      title={linked ? "Já está na agenda · clique para incluir de novo" : "Incluir na agenda"} aria-label={linked ? "Já está na agenda; incluir de novo" : "Incluir na agenda"} onClick={onClick}>
      <Icon name={linked ? "checkCircle" : "calendar"} size="sm" />
    </button>
  );
}

/** Formulário curto (na própria linha) que cria a tarefa na agenda do Workspace. */
function AgendaForm({ ctx, cursor, initial, note, sector, onDone, onCancel, as = "li" }: { ctx: AgendaCtx; cursor: string; initial: AgendaPick; note: string; sector: string | null; onDone: (agendaId: string | null, picked: AgendaPick) => void; onCancel: () => void; as?: "li" | "div" }) {
  const qc = useQueryClient();
  const today = todayIso();
  const [f, setF] = useState<AgendaPick>(() => ({ ...initial, due: initial.due || (today >= cursor && today <= monthEnd(cursor) ? today : cursor), owner: initial.owner || ctx.me || "" }));
  const [busy, setBusy] = useState(false);
  const people = ctx.me && !ctx.people.includes(ctx.me) ? [ctx.me, ...ctx.people] : ctx.people;
  const submit = async () => {
    if (!f.title.trim()) { toast.error("Escreva o que precisa ser feito."); return; }
    if (!f.due) { toast.error("Escolha o dia em que isso aparece na agenda."); return; }
    setBusy(true);
    try {
      const id = await createOpsTask({ brand: ctx.brand, workOrderId: null, title: f.title.trim(), sector, owner: f.owner || null, due: f.due, time: f.time || null, note });
      qc.invalidateQueries({ queryKey: ["ops-tasks"] });
      toast.success(`Na agenda${f.owner ? ` de ${f.owner === ctx.me ? "você" : f.owner}` : " da equipe"} em ${ddmm(f.due)}${f.time ? ` às ${f.time}` : ""}.`);
      onDone(id, { ...f, title: f.title.trim() });
    } catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível incluir na agenda."); }
    finally { setBusy(false); }
  };
  const Tag = as;
  return (
    <Tag className="mplan-agenda">
      <span className="mplan-agenda-title"><Icon name="calendar" size="sm" /> Incluir na agenda</span>
      <div className="mplan-add">
        <Field aria-label="O que aparece na agenda" placeholder="O que aparece na agenda (ex.: Solicitar foto ao cliente)" value={f.title} autoFocus={!initial.title} onChange={(e) => setF({ ...f, title: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } if (e.key === "Escape") onCancel(); }} />
        <DateInput compact inputClassName="mplan-date" aria-label="Dia na agenda" value={f.due} onChange={(v) => setF({ ...f, due: v })} />
        <InlineTime className="mplan-date" aria-label="Horário (opcional)" value={f.time} onCommit={(v) => setF({ ...f, time: v ?? "" })} />
        <div className="mplan-owner">
          <Select aria-label="Na agenda de" placeholder="Na agenda de" value={f.owner} onChange={(v) => setF({ ...f, owner: v })}
            options={[{ value: "", label: "Equipe (sem responsável)" }, ...people.map((n) => ({ value: n, label: n === ctx.me ? `${n} (você)` : n }))]} />
        </div>
        <Button type="button" icon="calendar" loading={busy} onClick={submit}>Incluir</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
      </div>
    </Tag>
  );
}

// ----- Etiquetas (estilo Trello) -----------------------------------------------------------
/** Com filtro ativo, o item precisa ter todas as etiquetas escolhidas. */
const passes = (ctx: AgendaCtx, ids: string[] | undefined) => ctx.filter.every((f) => ids?.includes(f));

function LabelChips({ ctx, ids }: { ctx: AgendaCtx; ids?: string[] }) {
  const list = ctx.labels.filter((l) => ids?.includes(l.id));
  if (!list.length) return null;
  return <span className="mplan-labels">{list.map((l) => <span key={l.id} className="mplan-label" style={{ ["--lc" as string]: l.color }} title={l.name}>{l.name}</span>)}</span>;
}

function LabelPicker({ ctx, ids, onChange }: { ctx: AgendaCtx; ids: string[]; onChange: (ids: string[]) => void }) {
  const p = usePopover();
  const toggle = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  return (
    <div className="e-select" ref={p.wrap} style={{ display: "inline-block", flex: "none" }}>
      <button type="button" className={`mplan-star${ids.length ? " on-tag" : ""}`} aria-expanded={p.open} aria-haspopup="true" title="Etiquetas" aria-label="Etiquetas" onClick={() => (p.open ? p.close() : p.setOpen(true))}>
        <Icon name="tag" size="sm" />
      </button>
      {p.open && (
        <Floating p={p} align="right" className="mplan-label-pop" aria-label="Etiquetas">
          <span className="e-label" style={{ padding: "4px 6px" }}>Etiquetas</span>
          {ctx.labels.length === 0 && <p className="e-caption" style={{ margin: "2px 6px 6px" }}>Nenhuma etiqueta criada para este cliente.</p>}
          {ctx.labels.map((l) => { const on = ids.includes(l.id); return (
            <button key={l.id} type="button" role="menuitemcheckbox" aria-checked={on} className="e-menu-item mplan-label-opt" onClick={() => toggle(l.id)}>
              <span className="mplan-label wide" style={{ ["--lc" as string]: l.color }}>{l.name}</span>
              <span className="mplan-label-check">{on && <Icon name="check" size="sm" />}</span>
            </button>
          ); })}
          <div className="e-menu-sep" />
          <button type="button" className="e-menu-item" onClick={() => { p.close(); ctx.openLabels(); }}><Icon name="sliders" /><span className="e-grow">{ctx.labels.length ? "Configurar etiquetas" : "Criar etiquetas"}</span></button>
        </Floating>
      )}
    </div>
  );
}

/** Configuração das etiquetas do cliente: nome e cor. Valem para todos os meses. */
function LabelManager({ brandId, labels, loading, onClose }: { brandId: string; labels: PlanLabel[]; loading: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [list, setList] = useState<PlanLabel[]>(labels);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(LABEL_COLORS[0].value);
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => { if (!dirty) setList(labels); }, [labels]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!dirty) return;
    const t = window.setTimeout(async () => {
      setSaving(true);
      try { await saveClientLabels(brandId, list); qc.setQueryData(["client-labels", brandId], list); setDirty(false); }
      catch (err) { toast.error(err instanceof Error ? err.message : "Não foi possível salvar as etiquetas."); }
      finally { setSaving(false); }
    }, 500);
    return () => window.clearTimeout(t);
  }, [dirty, list]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (next: PlanLabel[]) => { setList(next); setDirty(true); };
  const add = (n = name, c = color) => {
    const v = n.trim(); if (!v) return;
    if (list.some((l) => l.name.toLowerCase() === v.toLowerCase())) { toast.error("Já existe uma etiqueta com esse nome."); return; }
    set([...list, { id: newLabelId(), name: v, color: c }]);
    if (n === name) { setName(""); setColor(LABEL_COLORS[(LABEL_COLORS.findIndex((x) => x.value === c) + 1) % LABEL_COLORS.length].value); }
  };
  const upd = (id: string, patch: Partial<PlanLabel>) => set(list.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const del = (id: string) => set(list.filter((l) => l.id !== id));
  const missing = SUGGESTED_LABELS.filter((s) => !list.some((l) => l.name.toLowerCase() === s.name.toLowerCase()));

  return (
    <div className="mplan-lblmgr">
      <div className="e-row between wrap" style={{ gap: 8 }}>
        <span className="mplan-agenda-title" style={{ color: "var(--ink)" }}><Icon name="tag" size="sm" /> Etiquetas deste cliente</span>
        <span className="e-row" style={{ gap: 8, alignItems: "center" }}>
          <span className="e-caption" aria-live="polite">{saving ? "Salvando…" : dirty ? "Alterações não salvas" : ""}</span>
          <Button variant="ghost" size="sm" onClick={onClose}>Fechar</Button>
        </span>
      </div>
      <p className="e-caption" style={{ margin: 0 }}>Valem para todos os meses deste cliente. Use o ícone de etiqueta em cada tarefa ou gravação para marcar uma ou mais.</p>
      {loading ? <p className="e-caption">Carregando…</p> : (
        <ul className="mplan-list">
          {list.map((l) => (
            <li key={l.id} className="mplan-lblrow">
              <span className="mplan-label wide" style={{ ["--lc" as string]: l.color }}>{l.name || "Sem nome"}</span>
              <input className="mplan-inline" aria-label="Nome da etiqueta" value={l.name} onChange={(e) => upd(l.id, { name: e.target.value })} onBlur={(e) => !e.target.value.trim() && upd(l.id, { name: "Etiqueta" })} />
              <button type="button" className="e-btn ghost sm" aria-expanded={editing === l.id} onClick={() => setEditing(editing === l.id ? null : l.id)}><span className="mplan-swatch" style={{ background: l.color }} /> Cor</button>
              <button type="button" className="plan-check-x" aria-label={`Excluir etiqueta ${l.name}`} title="Excluir etiqueta" onClick={() => del(l.id)}><Icon name="trash" size="sm" /></button>
              {editing === l.id && <Swatches value={l.color} onChange={(c) => upd(l.id, { color: c })} />}
            </li>
          ))}
        </ul>
      )}
      <form className="mplan-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field aria-label="Nova etiqueta" placeholder="Nova etiqueta (ex.: Reels, Anúncio, Carrossel)" value={name} onChange={(e) => setName(e.target.value)} />
        <Swatches value={color} onChange={setColor} />
        <Button type="submit" icon="plus" disabled={!name.trim()}>Criar</Button>
      </form>
      {missing.length > 0 && (
        <div className="mplan-sugg"><span className="e-caption">Sugestões:</span>{missing.map((x) => (
          <button key={x.name} type="button" className="mplan-label pick" style={{ ["--lc" as string]: x.color }} onClick={() => add(x.name, x.color)}>+ {x.name}</button>
        ))}</div>
      )}
    </div>
  );
}

function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="mplan-swatches" role="radiogroup" aria-label="Cor da etiqueta">
      {LABEL_COLORS.map((c) => (
        <button key={c.value} type="button" role="radio" aria-checked={value === c.value} aria-label={c.label} title={c.label}
          className={`mplan-swatch btn${value === c.value ? " on" : ""}`} style={{ background: c.value }} onClick={() => onChange(c.value)} />
      ))}
    </div>
  );
}
