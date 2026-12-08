// ---------------------------------------------------------------------------
// Echo · Calendário da agenda: dia, 3 dias, semana e mês na mesma página.
// Tarefas (com hora quando houver), publicações aprovadas no Like e reuniões do
// Espaço 360. Clique no item abre a tarefa; clique no dia cria trabalho nele.
// ---------------------------------------------------------------------------
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Avatar, Badge, ClientLogo } from "./primitives";
import { Chip, Select } from "./controls";
import { Drawer } from "./overlays";
import { Icon } from "./icon";
import { PeriodNavigator } from "./operations";
import { StatusMenu } from "./task-drawer";
import { toISO, today } from "@/lib/workspace-data";
import { DONE, isLateTask, listCalendarLayers, type CalendarLayerItem, type OpsTask } from "@/lib/ops-data";
import { useAgendaExtras, type ExtraEvent } from "@/lib/agenda-data";
import { useAccess } from "./session";

export type ScheduleMode = "dia" | "3dias" | "semana" | "mes";
type Entry = { kind: "tarefa"; date: string; task: OpsTask } | { kind: "camada"; date: string; item: CalendarLayerItem } | { kind: "extra"; date: string; ev: ExtraEvent };
const STATUS_FILL: Record<string, string> = { Parada: "var(--ink-3)", Iniciada: "var(--info-fill)", "Avaliação interna": "var(--review-fill)", "Aguardando retorno externo": "var(--warn-fill)", Ajuste: "var(--warn-fill)", "Avaliação externa": "var(--review-fill)", Concluído: "var(--ok-fill)" };
const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const SPAN: Record<Exclude<ScheduleMode, "mes">, number> = { dia: 1, "3dias": 3, semana: 7 };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

export function ScheduleView({ mode, tasks, mine, onOpen, onCreate, onChanged }: {
  mode: ScheduleMode; tasks: OpsTask[]; mine: ((t: OpsTask) => boolean) | null;
  onOpen: (id: string) => void; onCreate: (dateISO: string) => void; onChanged: () => void;
}) {
  const now = today();
  const todayISO = toISO(now);
  const [cursor, setCursor] = useState(now);
  const [brand, setBrand] = useState("");
  const [person, setPerson] = useState("");
  const [layers, setLayers] = useState({ tarefas: true, publicacoes: true, reunioes: true, google: true, rotinas: true, avaliacoes: true, entregas: true });
  const { session } = useAccess();
  const [day, setDay] = useState<string | null>(null);
  const layerQ = useQuery({ queryKey: ["calendar-layers"], queryFn: listCalendarLayers });

  const brands = useMemo(() => [...new Map(tasks.map((t) => [t.brand.slug, t.brand.name])).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")), [tasks]);
  const people = [...new Set(tasks.map((t) => t.owner).filter(Boolean) as string[])].sort();
  const personFilter = !!person || !!mine;
  // Período exibido (calculado antes para buscar Google e rotinas só desse intervalo).
  const start = mode === "mes" ? new Date(cursor.getFullYear(), cursor.getMonth(), 1) : mode === "semana" ? mondayOf(cursor) : cursor;
  const span = mode === "mes" ? 0 : SPAN[mode];
  const rangeFrom = toISO(mode === "mes" ? addDays(start, -7) : start);
  const rangeTo = toISO(mode === "mes" ? addDays(new Date(start.getFullYear(), start.getMonth() + 1, 0), 7) : addDays(start, span - 1));
  // Na visão da equipe as rotinas aparecem todas; na minha, só as que valem para mim.
  const extras = useAgendaExtras(rangeFrom, rangeTo, mine ? session?.userId : null);
  const entries: Entry[] = [
    ...extras.events.filter((x) => (x.kind === "google" ? layers.google : x.kind === "avaliacao" ? layers.avaliacoes : x.kind === "entrega" ? layers.entregas : layers.rotinas) && !person && !brand).map((x) => ({ kind: "extra" as const, date: x.date, ev: x })),
    ...(layers.tarefas ? tasks.filter((t) => t.due && t.status !== DONE && (!brand || t.brand.slug === brand) && (!person || t.owner === person) && (!mine || mine(t))).map((t) => ({ kind: "tarefa" as const, date: t.due!, task: t })) : []),
    ...(layerQ.data ?? []).filter((i) => (i.kind === "publicacao" ? layers.publicacoes : layers.reunioes) && (!brand || i.brand.slug === brand) && !person).map((i) => ({ kind: "camada" as const, date: i.date, item: i })),
  ];
  const byDay = new Map<string, Entry[]>();
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  // Com hora primeiro, na ordem do relógio; depois o "dia todo".
  const timeOf = (e: Entry) => (e.kind === "tarefa" ? e.task.time ?? "" : e.kind === "extra" ? e.ev.time ?? "" : "");
  byDay.forEach((list) => list.sort((a, b) => (timeOf(a) || "99").localeCompare(timeOf(b) || "99")));

  const days = mode === "mes" ? [] : Array.from({ length: span }, (_, i) => addDays(start, i));
  const label = mode === "mes"
    ? (() => { const s = start.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); })()
    : span === 1 ? start.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
    : `${days[0].toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} – ${days[days.length - 1].toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}`;
  const step = (n: number) => setCursor((c) => (mode === "mes" ? new Date(c.getFullYear(), c.getMonth() + n, 1) : addDays(c, n * span)));
  const isCurrent = mode === "mes" ? cursor.getMonth() === now.getMonth() && cursor.getFullYear() === now.getFullYear() : days.some((d) => toISO(d) === todayISO);

  const chip = (e: Entry, compact = true) => e.kind === "extra" ? (
    <span key={e.ev.id} className={`cal-chip ${e.ev.kind}${e.ev.state ? ` is-${e.ev.state}` : ""}`} title={`${e.ev.kind === "google" ? "Google Agenda" : e.ev.kind === "avaliacao" ? "Avaliação interna" : e.ev.kind === "entrega" ? "Entrega ao cliente" : "Rotina da equipe"} · ${e.ev.time ? `${e.ev.time}${e.ev.endTime ? `–${e.ev.endTime}` : ""} · ` : ""}${e.ev.title}${e.ev.detail ? ` · ${e.ev.detail}` : ""}`}>
      <Icon name={e.ev.kind === "google" ? "calendar" : e.ev.kind === "avaliacao" ? "eye" : e.ev.kind === "entrega" ? "target" : "refresh"} size="sm" />{compact ? <>{e.ev.time && <em className="tnum">{e.ev.time}</em>}{e.ev.title}</> : <><b>{e.ev.time && <em className="tnum">{e.ev.time} </em>}{e.ev.title}</b><small>{e.ev.kind === "google" ? "Google Agenda" : e.ev.kind === "avaliacao" ? e.ev.detail ?? "avaliação interna" : e.ev.kind === "entrega" ? e.ev.detail ?? "entrega ao cliente" : "rotina da equipe"}</small></>}
    </span>
  ) : e.kind === "tarefa" ? (
    <button key={e.task.id} type="button" className={`cal-chip task${isLateTask(e.task) ? " late" : ""}`} style={{ ["--c" as string]: STATUS_FILL[e.task.status] ?? "var(--e-accent)" }} onClick={(ev) => { ev.stopPropagation(); onOpen(e.task.id); }} title={`${e.task.time ? e.task.time + " · " : ""}${e.task.title} · ${e.task.brand.name} · ${e.task.status}`}>
      <i />{compact ? <>{e.task.time && <em className="tnum">{e.task.time.slice(0, 5)}</em>}{e.task.title}</> : <><b>{e.task.time && <em className="tnum">{e.task.time.slice(0, 5)} </em>}{e.task.title}</b><small>{e.task.brand.name} · {e.task.owner ?? "sem responsável"}</small></>}
    </button>
  ) : (
    <span key={e.item.id} className={`cal-chip ${e.item.kind}`} title={`${e.item.kind === "publicacao" ? "Publicação aprovada" : "Reunião"} · ${e.item.title} · ${e.item.brand.name}`}>
      <Icon name={e.item.kind === "publicacao" ? "heart" : "users"} size="sm" />{compact ? e.item.title : <><b>{e.item.title}</b><small>{e.item.brand.name} · {e.item.kind === "publicacao" ? "publicação aprovada no Like" : "reunião do 360"}</small></>}
    </span>
  );

  const first = start;
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = mode === "mes" ? Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, i) => { const d = new Date(first.getFullYear(), first.getMonth(), i - offset + 1); return { iso: toISO(d), inMonth: d.getMonth() === first.getMonth(), n: d.getDate() }; }) : [];

  return (
    <div className="stack">
      <div className="cal-bar">
        <PeriodNavigator label={label} unit={mode === "mes" ? "mês" : mode === "semana" ? "semana" : "período"} onPrevious={() => step(-1)} onNext={() => step(1)} onToday={() => setCursor(today())} current={isCurrent} />
        <div className="cal-filters">
          <Select value={brand} onChange={setBrand} options={[{ value: "", label: "Todos os clientes" }, ...brands.map(([slug, name]) => ({ value: slug, label: name }))]} icon="briefcase" />
          {!mine && <Select value={person} onChange={setPerson} options={[{ value: "", label: "Todas as pessoas" }, ...people.map((p) => ({ value: p, label: p }))]} icon="user" />}
        </div>
      </div>
      <div className="e-row wrap" style={{ gap: 6 }} role="group" aria-label="Camadas">
        <Chip pressed={layers.tarefas} color="var(--e-accent)" onClick={() => setLayers((l) => ({ ...l, tarefas: !l.tarefas }))}>Tarefas e entregas</Chip>
        <Chip pressed={layers.publicacoes} color="var(--env-like)" onClick={() => setLayers((l) => ({ ...l, publicacoes: !l.publicacoes }))}>Publicações aprovadas</Chip>
        <Chip pressed={layers.reunioes} color="var(--env-360)" onClick={() => setLayers((l) => ({ ...l, reunioes: !l.reunioes }))}>Reuniões do 360</Chip>
        <Chip pressed={layers.rotinas} color="var(--env-workspace)" onClick={() => setLayers((l) => ({ ...l, rotinas: !l.rotinas }))}>Rotinas da equipe</Chip>
        <Chip pressed={layers.entregas} color="var(--env-workspace)" onClick={() => setLayers((l) => ({ ...l, entregas: !l.entregas }))}>Entregas aos clientes</Chip>
        <Chip pressed={layers.avaliacoes} color="var(--review-ink, #7c3aed)" onClick={() => setLayers((l) => ({ ...l, avaliacoes: !l.avaliacoes }))}>Minhas avaliações</Chip>
        {extras.google?.connected && <Chip pressed={layers.google} color="#1a73e8" onClick={() => setLayers((l) => ({ ...l, google: !l.google }))}>Minha Google Agenda</Chip>}
        {extras.googleError && <span className="e-caption" role="status" style={{ color: "var(--warn)" }}>Google Agenda: {extras.googleError}</span>}
        {personFilter && person && <span className="e-caption">Publicações e reuniões ficam ocultas ao filtrar por pessoa.</span>}
      </div>

      {mode === "mes" ? (
        <div className="cal-month e-glass">
          {WEEK.map((w) => <span key={w} className="cal-wd">{w}</span>)}
          {cells.map((c) => {
            const list = byDay.get(c.iso) ?? [];
            return (
              <div key={c.iso} className={`cal-cell${c.inMonth ? "" : " out"}${c.iso === todayISO ? " today" : ""}${c.iso < todayISO ? " past" : ""}`} role="button" tabIndex={0}
                onClick={() => (list.length ? setDay(c.iso) : onCreate(c.iso))} onKeyDown={(e) => e.key === "Enter" && (list.length ? setDay(c.iso) : onCreate(c.iso))}
                aria-label={`${c.n}: ${list.length ? `${list.length} itens` : "sem itens, criar"}`}>
                <span className="cal-n tnum">{c.n}</span>
                <div className="cal-items">{list.slice(0, 3).map((e) => chip(e))}{list.length > 3 && <span className="cal-more">+{list.length - 3}</span>}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="cal-days e-glass" style={{ ["--n" as string]: span }}>
          {days.map((d) => {
            const iso = toISO(d);
            const list = byDay.get(iso) ?? [];
            const timed = list.filter((e) => timeOf(e));
            const allDay = list.filter((e) => !timeOf(e));
            return (
              <section key={iso} className={`cal-daycol${iso === todayISO ? " today" : ""}${iso < todayISO ? " past" : ""}`} aria-label={d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}>
                <header>
                  <span className="cal-dayname">{d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</span>
                  <b className="tnum">{d.getDate()}</b>
                  <button type="button" className="cal-add" aria-label={`Criar trabalho em ${d.getDate()}`} onClick={() => onCreate(iso)}><Icon name="plus" size="sm" /></button>
                </header>
                {allDay.length > 0 && <div className="cal-allday">{allDay.map((e) => chip(e, span === 7))}</div>}
                <div className="cal-timed">{timed.map((e) => chip(e, span === 7))}</div>
                {list.length === 0 && <button type="button" className="cal-empty" onClick={() => onCreate(iso)}>Livre · adicionar</button>}
              </section>
            );
          })}
        </div>
      )}

      <Drawer open={!!day} onClose={() => setDay(null)} eyebrow="Agenda" title={day ? new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }) : ""}>
        {day && (byDay.get(day) ?? []).map((e) => e.kind === "extra" ? (
          <div key={e.ev.id} className="ops-row">
            <Icon name={e.ev.kind === "google" ? "calendar" : e.ev.kind === "avaliacao" ? "eye" : e.ev.kind === "entrega" ? "target" : "refresh"} />
            <span className="e-grow"><b style={{ display: "block" }}>{e.ev.time ? `${e.ev.time}${e.ev.endTime ? `–${e.ev.endTime}` : ""} · ` : ""}{e.ev.title}</b>{e.ev.detail && <span className="e-caption">{e.ev.detail}</span>}</span>
            <Badge tone="glass">{e.ev.kind === "google" ? "Google Agenda" : e.ev.kind === "avaliacao" ? "Avaliação" : e.ev.kind === "entrega" ? "Entrega" : "Rotina"}</Badge>
          </div>
        ) : e.kind === "tarefa" ? (
          <div key={e.task.id} className="ops-row" onClick={() => { onOpen(e.task.id); setDay(null); }} role="button" tabIndex={0}>
            <ClientLogo name={e.task.brand.name} size="sm" />
            <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{e.task.time ? `${e.task.time.slice(0, 5)} · ` : ""}{e.task.title}</b><span className="e-caption">{e.task.brand.name}</span></span>
            {e.task.owner && <Avatar name={e.task.owner} size="xs" />}
            <span onClick={(ev) => ev.stopPropagation()}><StatusMenu task={e.task} onChanged={onChanged} /></span>
          </div>
        ) : (
          <div key={e.item.id} className="ops-row">
            <Icon name={e.item.kind === "publicacao" ? "heart" : "users"} />
            <span className="e-grow"><b style={{ display: "block" }}>{e.item.title}</b><span className="e-caption">{e.item.brand.name}</span></span>
            <Badge tone="glass">{e.item.kind === "publicacao" ? "Publicação" : "Reunião"}</Badge>
            <Link to={`/workspace/cliente/${e.item.brand.slug}` as never} className="e-btn ghost sm">Cliente</Link>
          </div>
        ))}
        {day && <button type="button" className="e-link" onClick={() => { onCreate(day); setDay(null); }}><Icon name="plus" size="sm" /> Adicionar neste dia</button>}
      </Drawer>
    </div>
  );
}
