// ---------------------------------------------------------------------------
// Echo · Organização do mês (dentro do "Planejamento do mês")
// O que a equipe precisa ter à mão para tocar o mês: checklist e tarefas
// importantes, datas das gravações, links de documentos, roteiros e mídias e
// anotações livres. Tudo fica salvo no mês do cliente e é salvo sozinho.
// ---------------------------------------------------------------------------
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "./primitives";
import { Checkbox, Chip, Field, LineTabs, Select, TextArea } from "./controls";
import { Icon } from "./icon";
import { listPickable } from "@/lib/team-data";
import {
  PLAN_LINK_KINDS, monthEnd, newPlanId, readPlan, saveMonth,
  type CalendarData, type MonthPlan, type PlanLinkKind, type PlanShoot, type PlanTask,
} from "@/lib/content-calendar-data";

type Tab = "tarefas" | "gravacoes" | "links" | "notas";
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

export function MonthPlanPanel({ data, cursor, onSaved }: { data: CalendarData; cursor: string; onSaved: () => void }) {
  const [plan, setPlan] = useState<MonthPlan>(data.month.plan);
  const [notes, setNotes] = useState(data.month.notes ?? "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>("tarefas");
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("echo:month-plan-open") !== "0"; } catch { return true; } });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: open, staleTime: 60_000 });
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

  const doneTasks = plan.tasks.filter((t) => t.done).length;
  const important = plan.tasks.filter((t) => t.important && !t.done).length;
  const late = plan.tasks.filter((t) => !t.done && t.due && t.due < todayIso()).length;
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
          {important > 0 && <span className="warn"><Icon name="flag" size="sm" /> {important} importante(s)</span>}
          {late > 0 && <span className="danger"><Icon name="alert" size="sm" /> {late} atrasada(s)</span>}
          <span><Icon name="video" size="sm" /> {nextShoot ? `Próxima gravação ${ddmm(nextShoot.date)}${nextShoot.time ? ` · ${nextShoot.time}` : ""}` : `${plan.shoots.length} gravação(ões)`}</span>
          <span><Icon name="link" size="sm" /> {plan.links.length} link(s)</span>
          <span className="mplan-save" aria-live="polite">{saving ? "Salvando…" : dirty ? "Alterações não salvas" : ""}</span>
        </div>
      </header>
      {open && (
        <div className="mplan-body">
          <LineTabs value={tab} onChange={setTab} items={[
            { value: "tarefas", label: "Checklist e tarefas", icon: "checks", count: plan.tasks.filter((t) => !t.done).length },
            { value: "gravacoes", label: "Gravações", icon: "video", count: plan.shoots.length },
            { value: "links", label: "Documentos, roteiros e mídias", icon: "link", count: plan.links.length },
            { value: "notas", label: "Anotações", icon: "fileText" },
          ]} />
          {tab === "tarefas" && <Tasks plan={plan} change={change} people={(people.data ?? []).map((p) => p.name)} cursor={cursor} />}
          {tab === "gravacoes" && <Shoots plan={plan} change={change} cursor={cursor} />}
          {tab === "links" && <Links plan={plan} change={change} />}
          {tab === "notas" && (
            <TextArea label="Anotações do mês" optional max={8000} rows={6} value={notes}
              placeholder="Combinados com o cliente, ideias soltas, pontos de atenção, metas e números do mês…"
              onChange={(e) => { setNotes(e.target.value); setDirty(true); }} />
          )}
        </div>
      )}
    </section>
  );
}

type Change = (fn: (p: MonthPlan) => MonthPlan) => void;

function Tasks({ plan, change, people, cursor }: { plan: MonthPlan; change: Change; people: string[]; cursor: string }) {
  const [text, setText] = useState("");
  const [imp, setImp] = useState(false);
  const [due, setDue] = useState("");
  const add = (t = text, important = imp) => {
    const v = t.trim(); if (!v) return;
    change((p) => ({ ...p, tasks: [...p.tasks, { id: newPlanId("pt"), text: v, done: false, important, due: due || null, owner: null }] }));
    if (t === text) { setText(""); setImp(false); setDue(""); }
  };
  const upd = (id: string, patch: Partial<PlanTask>) => change((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  const del = (id: string) => change((p) => ({ ...p, tasks: p.tasks.filter((t) => t.id !== id) }));
  // Importantes primeiro, depois por prazo; feitas vão para o fim.
  const list = [...plan.tasks].sort((a, b) => Number(a.done) - Number(b.done) || Number(b.important) - Number(a.important) || (a.due ?? "9").localeCompare(b.due ?? "9"));
  const missing = SUGGESTED.filter((s) => !plan.tasks.some((t) => t.text.toLowerCase() === s.toLowerCase()));
  const today = todayIso();

  return (
    <div className="mplan-pane">
      <form className="mplan-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field aria-label="Nova tarefa" placeholder="O que precisa ser feito neste mês?" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className={`mplan-star${imp ? " on" : ""}`} aria-pressed={imp} title="Marcar como importante" onClick={() => setImp(!imp)}><Icon name="flag" size="sm" /></button>
        <input type="date" className="mplan-date" aria-label="Prazo" value={due} min={cursor} max={monthEnd(cursor)} onChange={(e) => setDue(e.target.value)} />
        <Button type="submit" icon="plus" disabled={!text.trim()}>Adicionar</Button>
      </form>
      {missing.length > 0 && (
        <div className="mplan-sugg"><span className="e-caption">Sugestões:</span>{missing.slice(0, 6).map((s) => <Chip key={s} icon="plus" onClick={() => add(s, false)}>{s}</Chip>)}</div>
      )}
      {list.length === 0 ? <p className="e-caption mplan-empty">Nenhuma tarefa ainda. Monte o checklist do mês acima.</p> : (
        <ul className="mplan-list">
          {list.map((t) => (
            <li key={t.id} className={`mplan-task${t.done ? " done" : ""}${t.important ? " imp" : ""}`}>
              <Checkbox checked={t.done} onChange={(v) => upd(t.id, { done: v })} />
              <input className="mplan-inline" aria-label="Tarefa" value={t.text} onChange={(e) => upd(t.id, { text: e.target.value })} />
              <button type="button" className={`mplan-star${t.important ? " on" : ""}`} aria-pressed={t.important} title={t.important ? "Importante" : "Marcar como importante"} onClick={() => upd(t.id, { important: !t.important })}><Icon name="flag" size="sm" /></button>
              <input type="date" className={`mplan-date${!t.done && t.due && t.due < today ? " late" : ""}`} aria-label="Prazo" value={t.due ?? ""} onChange={(e) => upd(t.id, { due: e.target.value || null })} />
              <div className="mplan-owner">
                <Select aria-label="Responsável" placeholder="Responsável" value={t.owner ?? ""} onChange={(v) => upd(t.id, { owner: v || null })}
                  options={[{ value: "", label: "Sem responsável" }, ...people.map((n) => ({ value: n, label: n }))]} />
              </div>
              <button type="button" className="plan-check-x" aria-label="Remover tarefa" onClick={() => del(t.id)}><Icon name="x" size="sm" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Shoots({ plan, change, cursor }: { plan: MonthPlan; change: Change; cursor: string }) {
  const today = todayIso();
  const first = today >= cursor && today <= monthEnd(cursor) ? today : cursor;
  const blank = { date: first, time: "", title: "", place: "" };
  const [f, setF] = useState(blank);
  useEffect(() => { setF(blank); }, [cursor]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = () => {
    if (!f.date) return;
    change((p) => ({ ...p, shoots: [...p.shoots, { id: newPlanId("ps"), date: f.date, time: f.time || null, title: f.title.trim() || "Gravação", place: f.place.trim() || null, notes: null, done: false }] }));
    setF({ ...blank, date: f.date });
  };
  const upd = (id: string, patch: Partial<PlanShoot>) => change((p) => ({ ...p, shoots: p.shoots.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const del = (id: string) => change((p) => ({ ...p, shoots: p.shoots.filter((s) => s.id !== id) }));
  const list = [...plan.shoots].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));

  return (
    <div className="mplan-pane">
      <form className="mplan-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input type="date" className="mplan-date" aria-label="Data da gravação" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <input type="time" className="mplan-date" aria-label="Horário" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        <Field aria-label="O que será gravado" placeholder="O que será gravado (ex.: Reels do lançamento)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <Field aria-label="Local" icon="pin" placeholder="Local" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />
        <Button type="submit" icon="plus">Adicionar</Button>
      </form>
      {list.length === 0 ? <p className="e-caption mplan-empty">Nenhuma gravação marcada. As datas aparecem também no calendário.</p> : (
        <ul className="mplan-list">
          {list.map((s) => (
            <li key={s.id} className={`mplan-shoot${s.done ? " done" : ""}${!s.done && s.date < today ? " late" : ""}`}>
              <Checkbox checked={s.done} onChange={(v) => upd(s.id, { done: v })} />
              <span className="mplan-when tnum"><b>{ddmm(s.date)}</b><small>{weekday(s.date)}{s.time ? ` · ${s.time}` : ""}</small></span>
              <div className="mplan-shoot-fields">
                <input className="mplan-inline strong" aria-label="O que será gravado" value={s.title} onChange={(e) => upd(s.id, { title: e.target.value })} />
                <div className="mplan-shoot-meta">
                  <input type="date" className="mplan-date" aria-label="Data" value={s.date} onChange={(e) => e.target.value && upd(s.id, { date: e.target.value })} />
                  <input type="time" className="mplan-date" aria-label="Horário" value={s.time ?? ""} onChange={(e) => upd(s.id, { time: e.target.value || null })} />
                  <input className="mplan-inline" aria-label="Local" placeholder="Local" value={s.place ?? ""} onChange={(e) => upd(s.id, { place: e.target.value || null })} />
                  <input className="mplan-inline" aria-label="Observações" placeholder="Observações (roupa, equipamento, quem vai…)" value={s.notes ?? ""} onChange={(e) => upd(s.id, { notes: e.target.value || null })} />
                </div>
              </div>
              <button type="button" className="plan-check-x" aria-label="Remover gravação" onClick={() => del(s.id)}><Icon name="x" size="sm" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Links({ plan, change }: { plan: MonthPlan; change: Change }) {
  const [kind, setKind] = useState<PlanLinkKind>("documento");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const valid = (() => { try { const u = new URL(normUrl(url)); return /^https?:$/.test(u.protocol) && u.hostname.includes("."); } catch { return false; } })();
  const add = () => {
    if (!valid) { toast.error("Cole um link válido (ex.: https://docs.google.com/…)."); return; }
    const u = normUrl(url);
    change((p) => ({ ...p, links: [...p.links, { id: newPlanId("pl"), kind, url: u, label: label.trim() || new URL(u).hostname.replace(/^www\./, "") }] }));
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
                <div key={l.id} className="mplan-link">
                  <a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url}><Icon name="external" size="sm" /><span>{l.label}</span></a>
                  <button type="button" className="plan-check-x" aria-label={`Remover ${l.label}`} onClick={() => del(l.id)}><Icon name="x" size="sm" /></button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
