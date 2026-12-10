// ---------------------------------------------------------------------------
// Echo · Like · Calendário de posts da agência
// A porta de entrada do Like para a equipe: os posts de todos os clientes ativos
// (hoje, na semana e no mês), as datas comemorativas do período e a esteira de
// avaliação (briefing → produção → avaliação → cliente → aprovado). Escolher um
// cliente abre o calendário do mês dele.
// ---------------------------------------------------------------------------
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Badge, ClientLogo, EmptyState, Skeleton } from "./primitives";
import { Chip, Field, Segmented, Select } from "./controls";
import { Icon } from "./icon";
import { PeriodNavigator } from "./operations";
import { listBrands } from "@/lib/reach-data";
import { isDemoMode } from "@/lib/home-data";
import { FORMATS, POST_STAGES, isActiveClient, loadAgencyPosts, stageOf, type AgencyEntry, type PostStage } from "@/lib/content-calendar-data";
import type { CalDate } from "@/lib/commercial-dates";

const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (iso: string) => new Date(`${iso}T12:00`);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const DATE_TONE: Record<string, string> = { feriado: "var(--danger)", comercial: "var(--env-like)", segmento: "var(--env-360)", aniversario: "var(--env-brand)", marca: "var(--env-brand)", outro: "var(--ink-3)" };
const stageMeta = (s: PostStage) => POST_STAGES.find((x) => x.value === s)!;
const byTime = (a: AgencyEntry, b: AgencyEntry) => a.start.localeCompare(b.start) || (a.time ?? "").localeCompare(b.time ?? "") || a.brand.name.localeCompare(b.brand.name, "pt-BR");
const formatLabel = (e: AgencyEntry) => FORMATS.find((f) => f.value === e.format)?.label ?? "Post";

function mondayOf(d: Date) { const m = new Date(d); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }
function monthGrid(cursor: Date) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12);
  const start = mondayOf(first);
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 12);
  const total = Math.ceil(((first.getDay() + 6) % 7 + last.getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return isoOf(x); });
}

function useOpenPost() {
  const navigate = useNavigate();
  return (e: AgencyEntry) => navigate({ to: `/like/${e.brand.slug}/calendario` as never, search: { mes: e.start.slice(0, 7), post: e.id } as never });
}

/** Clientes ativos (sem arquivados, encerrados ou pausados). */
export function useActiveClients() {
  return useQuery({
    queryKey: ["like", "active-clients"],
    queryFn: async () => {
      if (isDemoMode()) return [{ name: "Fina Fragrância", slug: "fina-fragrancia", logoUrl: null as string | null, segment: "Perfumaria" as string | null }];
      return (await listBrands()).filter((b: any) => isActiveClient(b.status)).map((b) => ({ name: b.name, slug: b.slug, logoUrl: b.logo_url ?? null, segment: b.segment ?? null }));
    },
  });
}

/** Seletor compacto: escolhe o cliente e abre o calendário do mês dele. */
export function ClientSwitcher({ current, month }: { current?: string; month?: string }) {
  const navigate = useNavigate();
  const clients = useActiveClients();
  const list = clients.data ?? [];
  return (
    <div className="lp-switch">
      <Select aria-label="Abrir calendário do cliente" icon="users" value={current ?? ""} placeholder={clients.isLoading ? "Carregando clientes…" : "Abrir calendário do cliente"}
        options={list.map((c) => ({ value: c.slug, label: c.name }))}
        onChange={(slug) => slug && navigate({ to: `/like/${slug}/calendario` as never, search: (month ? { mes: month } : {}) as never })} />
      {current && <button type="button" className="e-btn ghost sm" onClick={() => navigate({ to: "/like" as never })}><Icon name="calendar" size="sm" /> Todos os clientes</button>}
    </div>
  );
}

/** Todos os clientes ativos à vista: um clique abre o calendário do mês do cliente. */
export function ClientGrid() {
  const clients = useActiveClients();
  const [q, setQ] = useState("");
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const list = (clients.data ?? []).filter((c) => !q.trim() || norm(c.name).includes(norm(q.trim()))).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return (
    <section className="lp-clients settings-section e-glass" aria-label="Clientes">
      <div className="lp-clients-head">
        <div><h2 className="e-h3" style={{ margin: 0 }}>Clientes</h2><span className="e-caption">Escolha um cliente para abrir o calendário do mês dele.</span></div>
        {(clients.data?.length ?? 0) > 8 && <div className="lp-clients-search"><Field aria-label="Buscar cliente" icon="search" placeholder="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      </div>
      {clients.isLoading ? <div className="lp-clients-grid">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={58} r={18} />)}</div>
        : clients.isError ? <EmptyState compact kind="error" title="Não foi possível carregar os clientes" />
        : list.length === 0 ? <EmptyState compact icon="users" title={q ? "Nenhum cliente com esse nome" : "Nenhum cliente ativo"} />
        : (
          <div className="lp-clients-grid">
            {list.map((c) => (
              <Link key={c.slug} to={`/like/${c.slug}/calendario` as never} className="lp-client">
                <ClientLogo name={c.name} logoUrl={c.logoUrl ?? undefined} />
                <span className="lp-client-txt"><b>{c.name}</b><span>{c.segment || "Calendário do mês"}</span></span>
                <Icon name="chevRight" size="sm" />
              </Link>
            ))}
          </div>
        )}
    </section>
  );
}

// ----- Calendário de posts --------------------------------------------------------------------
type View = "dia" | "semana" | "mes";

export function PostCalendar() {
  const [view, setView] = useState<View>("semana");
  const [cursor, setCursor] = useState(() => new Date());
  const [stage, setStage] = useState<PostStage | "">("");
  const open = useOpenPost();
  const today = isoOf(new Date());

  const { from, to, days } = useMemo(() => {
    if (view === "dia") { const iso = isoOf(cursor); return { from: iso, to: iso, days: [iso] }; }
    if (view === "semana") { const m = mondayOf(cursor); const list = Array.from({ length: 7 }, (_, i) => { const x = new Date(m); x.setDate(m.getDate() + i); return isoOf(x); }); return { from: list[0], to: list[6], days: list }; }
    const list = monthGrid(cursor); return { from: list[0], to: list[list.length - 1], days: list };
  }, [view, cursor]);
  const q = useQuery({ queryKey: ["agency-posts", from, to], queryFn: () => loadAgencyPosts(from, to) });

  const step = (n: number) => setCursor((c) => { const d = new Date(c); if (view === "dia") d.setDate(d.getDate() + n); else if (view === "semana") d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n, 1); return d; });
  const monthKey = isoOf(cursor).slice(0, 7);
  const label = view === "dia"
    ? (isoOf(cursor) === today ? "Hoje, " : "") + cursor.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })
    : view === "semana" ? `${ddmm(days[0])} a ${ddmm(days[6])}` : cursor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const isCurrent = view === "dia" ? isoOf(cursor) === today : view === "semana" ? days.includes(today) : monthKey === today.slice(0, 7);

  // Contagem da esteira no período visível (no mês, só os dias do mês).
  const inPeriod = (q.data?.entries ?? []).filter((e) => view !== "mes" || e.start.startsWith(monthKey));
  const shown = inPeriod.filter((e) => !stage || stageOf(e) === stage).sort(byTime);
  const dates = (q.data?.dates ?? []);
  const datesOn = (iso: string) => dates.filter((x) => x.span === "dia" ? x.start === iso : x.start <= iso && x.end >= iso && (x.start === iso || at(iso).getDay() === 1 || iso === days[0]));
  const periodDates = dates.filter((x) => x.end >= (view === "mes" ? `${monthKey}-01` : from) && x.start <= (view === "mes" ? `${monthKey}-31` : to));

  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 10 }}>
        <Segmented value={view} onChange={(v) => { setView(v); }} label="Período" items={[{ value: "dia", label: "Hoje", icon: "clock" }, { value: "semana", label: "Semana", icon: "kanban" }, { value: "mes", label: "Mês", icon: "calendar" }]} />
        <PeriodNavigator label={label} unit={view === "semana" ? "semana" : view === "mes" ? "mês" : "período"} onPrevious={() => step(-1)} onNext={() => step(1)} onToday={() => setCursor(new Date())} current={isCurrent} />
      </div>

      <div className="lp-stages" role="group" aria-label="Filtrar por etapa">
        {POST_STAGES.map((s) => {
          const n = inPeriod.filter((e) => stageOf(e) === s.value).length;
          const on = stage === s.value;
          return (
            <button key={s.value} type="button" className={`lp-stage t-${s.tone}${on ? " on" : ""}`} aria-pressed={on} onClick={() => setStage(on ? "" : s.value)} title={s.hint}>
              <span className="lp-stage-top"><Icon name={s.icon} size="sm" /><span className="e-kpi tnum">{q.isLoading ? "–" : n}</span></span>
              <span className="lp-stage-lbl">{s.label}</span>
            </button>
          );
        })}
      </div>

      {periodDates.length > 0 && (
        <div className="plan-month-dates"><span className="e-label">Datas {view === "dia" ? "de hoje" : view === "semana" ? "da semana" : "do mês"}</span>
          {periodDates.slice(0, 14).map((x) => <span key={x.key} className={`plan-date k-${x.kind}`} style={{ ["--c" as string]: DATE_TONE[x.kind] }} title={x.span === "dia" ? ddmm(x.start) : `${ddmm(x.start)}–${ddmm(x.end)}`}>{x.span === "dia" ? `${ddmm(x.start)} · ` : ""}{x.title}</span>)}
        </div>
      )}

      {q.isLoading ? <Skeleton h={420} r={24} />
        : q.isError ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar os posts" text={q.error instanceof Error ? q.error.message : undefined} /></div>
        : view === "dia" ? <DayList entries={shown} onOpen={open} empty={stage ? "Nenhum post nessa etapa hoje" : "Nenhum post previsto para este dia"} />
        : view === "semana" ? (
          <div className="cw-week">
            {days.map((iso, n) => { const list = shown.filter((e) => e.start === iso); return (
              <div key={iso} className={`cw-day${iso === today ? " today" : ""}`}>
                <header><span>{WEEK[n]}</span><b className="tnum">{Number(iso.slice(8))}</b><span className="e-caption" style={{ marginLeft: "auto" }}>{list.length || ""}</span></header>
                {datesOn(iso).map((x) => <DateTag key={x.key} x={x} />)}
                {list.map((e) => <PostCard key={e.id} e={e} onOpen={open} />)}
                {!list.length && <span className="e-caption cw-empty">—</span>}
              </div>
            ); })}
          </div>
        ) : (
          <div className="plan-grid" role="grid" aria-label={`Posts de ${label}`}>
            {WEEK.map((w) => <span key={w} className="plan-wd e-label" role="columnheader">{w}</span>)}
            {days.map((iso) => {
              const list = shown.filter((e) => e.start === iso);
              return (
                <div key={iso} role="gridcell" className={`plan-day${iso.startsWith(monthKey) ? "" : " out"}${iso === today ? " today" : ""}`}>
                  <header><b className="tnum">{Number(iso.slice(8))}</b>{list.length > 0 && <span className="e-caption tnum">{list.length}</span>}</header>
                  {datesOn(iso).filter((x) => x.span !== "mes").map((x) => <DateTag key={x.key} x={x} />)}
                  {list.map((e) => { const st = stageMeta(stageOf(e)); return (
                    <button key={e.id} type="button" className="plan-chip k-conteudo" style={{ ["--c" as string]: e.brand.primary ?? "var(--env-like)" }} onClick={() => open(e)} title={`${e.brand.name} · ${e.title} · ${st.label}`}>
                      <span className="plan-chip-txt">{e.time && <small className="tnum">{e.time}</small>}<b className="lp-chip-brand">{e.brand.name}</b> {e.title}</span>
                      <i className={`plan-st t-${st.tone}`} aria-label={st.label} />
                    </button>
                  ); })}
                </div>
              );
            })}
          </div>
        )}
      {q.data && <p className="e-caption" style={{ margin: 0 }}>{shown.length} post(s){stage ? ` em “${stageMeta(stage).label}”` : ""} · {q.data.brands.length} clientes ativos · toque num post para abrir no calendário do cliente.</p>}
    </div>
  );
}

function DateTag({ x }: { x: CalDate }) {
  return <span className={`plan-date k-${x.kind}`} style={{ ["--c" as string]: DATE_TONE[x.kind] }} title={x.span === "dia" ? x.title : `${x.title} (${ddmm(x.start)}–${ddmm(x.end)})`}>{x.title}</span>;
}

function PostCard({ e, onOpen }: { e: AgencyEntry; onOpen: (e: AgencyEntry) => void }) {
  const st = stageMeta(stageOf(e));
  const art = e.files.find((f) => f.type === "image")?.url;
  return (
    <button type="button" className="cw-card lp-card" onClick={() => onOpen(e)}>
      <span className="cw-thumb">{art ? <img src={art} alt="" draggable={false} /> : <ClientLogo name={e.brand.name} logoUrl={e.brand.logoUrl} size="sm" />}</span>
      <span className="cw-body"><small className="lp-brand">{e.brand.name}</small><b>{e.title}</b><small>{[e.time, formatLabel(e), e.channel].filter(Boolean).join(" · ")}</small><Badge tone={st.tone} dot>{st.label}</Badge></span>
    </button>
  );
}

function DayList({ entries, onOpen, empty }: { entries: AgencyEntry[]; onOpen: (e: AgencyEntry) => void; empty: string }) {
  if (!entries.length) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="calendar" title={empty} /></div>;
  return (
    <section className="settings-section e-glass">
      {entries.map((e) => { const st = stageMeta(stageOf(e)); return (
        <button key={e.id} type="button" className="ops-row lp-row" onClick={() => onOpen(e)}>
          <span className="tnum lp-time">{e.time ?? "—"}</span>
          <ClientLogo name={e.brand.name} logoUrl={e.brand.logoUrl} size="sm" />
          <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{e.title}</b><span className="e-caption">{[e.brand.name, formatLabel(e), e.channel, e.owner].filter(Boolean).join(" · ")}</span></span>
          <Badge tone={st.tone} dot>{st.label}</Badge>
        </button>
      ); })}
    </section>
  );
}

// ----- Avaliações: a esteira do mês por etapa ------------------------------------------------
export function ReviewBoard() {
  const [cursor, setCursor] = useState(() => new Date());
  const [client, setClient] = useState("");
  const open = useOpenPost();
  const monthKey = isoOf(cursor).slice(0, 7);
  const from = `${monthKey}-01`;
  const to = isoOf(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 12));
  const q = useQuery({ queryKey: ["agency-posts", from, to], queryFn: () => loadAgencyPosts(from, to) });
  const step = (n: number) => setCursor((c) => { const d = new Date(c); d.setMonth(d.getMonth() + n, 1); return d; });
  const all = (q.data?.entries ?? []).filter((e) => !client || e.brand.slug === client).sort(byTime);
  const brandsWithPosts = [...new Map((q.data?.entries ?? []).map((e) => [e.brand.slug, e.brand.name])).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const today = isoOf(new Date());

  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 10 }}>
        <PeriodNavigator label={cursor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })} unit="mês" onPrevious={() => step(-1)} onNext={() => step(1)} onToday={() => setCursor(new Date())} current={monthKey === today.slice(0, 7)} />
        {brandsWithPosts.length > 1 && (
          <div className="e-row wrap" style={{ gap: 6 }}>
            <Chip pressed={!client} onClick={() => setClient("")}>Todos</Chip>
            {brandsWithPosts.map(([slug, name]) => <Chip key={slug} pressed={client === slug} onClick={() => setClient(client === slug ? "" : slug)}>{name}</Chip>)}
          </div>
        )}
      </div>
      {q.isLoading ? <Skeleton h={420} r={24} />
        : q.isError ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as avaliações" text={q.error instanceof Error ? q.error.message : undefined} /></div>
        : (
          <div className="lp-board">
            {POST_STAGES.map((s) => { const list = all.filter((e) => stageOf(e) === s.value); return (
              <section key={s.value} className={`lp-col e-glass t-${s.tone}`} aria-label={s.label}>
                <header><span className="e-row" style={{ gap: 6, alignItems: "center" }}><Icon name={s.icon} size="sm" /><b>{s.label}</b></span><span className="e-caption tnum">{list.length}</span></header>
                <p className="e-caption" style={{ margin: 0 }}>{s.hint}</p>
                {list.map((e) => (
                  <button key={e.id} type="button" className="lp-col-card" onClick={() => open(e)}>
                    <ClientLogo name={e.brand.name} logoUrl={e.brand.logoUrl} size="sm" />
                    <span style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{e.title}</b><span className="e-caption">{e.brand.name} · {ddmm(e.start)}{e.time ? ` ${e.time}` : ""}{e.start < today && s.value !== "aprovado" ? " · atrasado" : ""}</span></span>
                  </button>
                ))}
                {!list.length && <span className="e-caption cw-empty">Nada aqui</span>}
              </section>
            ); })}
          </div>
        )}
    </div>
  );
}
