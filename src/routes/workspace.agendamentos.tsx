import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, DateInput, Field, Floating, Menu, Segmented, Select, TextArea, usePopover } from "@/components/echo/controls";
import { Drawer, Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { TaskDrawer } from "@/components/echo/task-drawer";
import { usePointerDrag } from "@/components/echo/pointer-drag";
import { listPortfolio } from "@/lib/clients-data";
import { listPickable } from "@/lib/team-data";
import { DONE, listOpsTasks, type OpsTask } from "@/lib/ops-data";
import {
  addItems, addLine, deleteItem, deleteLine, effectiveStatus, KINDS, kindLabel, loadScheduleRange, MAX_RANGE_DAYS, monthDays, monthOf, moveBefore, orderBrands, periodRange, rangeDays, repeatPattern, saveBrandOrder, shiftMonth, shiftPeriod, STATUSES, statusLabel, toCSV, updateItem,
  type ContentKind, type PeriodMode, type ContentStatus, type ScheduleItem, type ScheduleLine,
} from "@/lib/schedule-data";

type Search = { periodo?: PeriodMode; data?: string; de?: string; ate?: string; cliente?: string; formato?: string; situacao?: string; resp?: string };
const isoRe = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export const Route = createFileRoute("/workspace/agendamentos")({
  head: () => ({ meta: [{ title: "Agendamentos · Workspace · Echo" }, { name: "description", content: "A grade do período: o que cada cliente posta em cada dia, com formato e situação." }] }),
  // Período e filtros ficam no endereço: abrir uma demanda e voltar (ou recarregar) mantém a mesma visão.
  validateSearch: (s: Record<string, unknown>): Search => ({
    periodo: ["dia", "semana", "mes", "periodo"].includes(String(s.periodo)) ? (s.periodo as PeriodMode) : undefined,
    data: isoRe.test(String(s.data)) ? String(s.data) : undefined,
    de: isoRe.test(String(s.de)) ? String(s.de) : undefined,
    ate: isoRe.test(String(s.ate)) ? String(s.ate) : undefined,
    cliente: str(s.cliente), formato: str(s.formato), situacao: str(s.situacao), resp: str(s.resp),
  }),
  component: SchedulePage,
});

const pad = (n: number) => String(n).padStart(2, "0");
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthLabel = (m: string) => { const s = new Date(`${m}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); };
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
type Row = { key: string; brandId: string; line: string; name: string; logoUrl: string | null; lineRef: ScheduleLine | null };
const PERIODS: { value: PeriodMode; label: string }[] = [{ value: "dia", label: "Dia" }, { value: "semana", label: "Semana" }, { value: "mes", label: "Mês" }, { value: "periodo", label: "Personalizado" }];

function periodTitle(mode: PeriodMode, from: string, to: string) {
  if (mode === "mes") return monthLabel(from);
  if (mode === "dia") { const s = new Date(`${from}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); }
  return `${dm(from)}${from.slice(0, 4) !== to.slice(0, 4) ? `/${from.slice(0, 4)}` : ""} – ${dm(to)}/${to.slice(0, 4)}`;
}

function SchedulePage() {
  const qc = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const set = (patch: Partial<Search>) => navigate({ search: (prev: Search) => ({ ...prev, ...patch }), replace: true });
  const [ready, setReady] = useState(false);
  const today = todayISO();
  const mode: PeriodMode = search.periodo ?? "mes";
  const anchor = search.data ?? today;
  const { from, to } = periodRange(mode, anchor, { from: search.de, to: search.ate });
  const client = search.cliente ?? "", kind = search.formato ?? "", status = search.situacao ?? "", resp = search.resp ?? "";
  const [editing, setEditing] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [newLine, setNewLine] = useState<{ brandId: string; name: string } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [full, setFull] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const centered = useRef<string | null>(null);
  useEffect(() => setReady(true), []);
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: ready, staleTime: 60_000 });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: ready, staleTime: 60_000 });
  const active = useMemo(() => (clients.data ?? []).filter((c) => c.modules.workspace && c.status !== "arquivado"), [clients.data]);
  // Carrega só o período visível (nunca a operação inteira); trocar de período não mistura dados antigos.
  const data = useQuery({ queryKey: ["content-schedule", from, to], queryFn: () => loadScheduleRange(from, to, active.map((b) => b.id)), enabled: ready && !!clients.data, retry: 0, placeholderData: (prev) => prev });
  const prevMonth = shiftMonth(monthOf(from), -1);
  const prev = useQuery({ queryKey: ["content-schedule", prevMonth, monthDays(prevMonth).at(-1)!.date], queryFn: () => loadScheduleRange(prevMonth, monthDays(prevMonth).at(-1)!.date, active.map((b) => b.id)), enabled: repeat });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const refresh = () => qc.invalidateQueries({ queryKey: ["content-schedule"] });
  const days = useMemo(() => rangeDays(from, to), [from, to]);
  const brands = useMemo(() => orderBrands(active, data.data?.order ?? {}), [active, data.data?.order]);
  const stale = data.isPlaceholderData;
  const posKey = `echo.ag-scroll:${from}:${to}`;

  // Ao abrir ou trocar de período: volta para onde a pessoa estava (se já viu esse período nesta aba) ou centraliza hoje.
  useEffect(() => {
    if (!data.data || stale || centered.current === posKey || !scroller.current) return;
    centered.current = posKey;
    const saved = (() => { try { return JSON.parse(sessionStorage.getItem(posKey) ?? "null") as { x: number; y: number } | null; } catch { return null; } })();
    if (saved) { scroller.current.scrollLeft = saved.x; scroller.current.scrollTop = saved.y; return; }
    const el = scroller.current.querySelector<HTMLElement>("th.today");
    scroller.current.scrollLeft = el ? Math.max(0, el.offsetLeft - 280) : 0;
    scroller.current.scrollTop = 0;
  }, [data.data, stale, posKey]);
  useEffect(() => { setSelected([]); }, [from, to]);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".e-layer")) setFull(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full]);
  // A grade ocupa a altura que sobra na tela (sem ficar por baixo da barra de navegação flutuante).
  useEffect(() => {
    const fit = () => {
      const el = scroller.current;
      if (!el || full) { if (el) el.style.height = ""; return; }
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.height = `${Math.max(340, window.innerHeight - top - (window.innerWidth <= 600 ? 112 : 108))}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    const head = document.querySelector(".ag-head");
    if (ro && head) ro.observe(head);
    return () => { window.removeEventListener("resize", fit); ro?.disconnect(); };
  });

  const items = data.data?.items ?? [];
  const lines = data.data?.lines ?? [];
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast.success(ok); await refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } };

  // Arrastar conteúdo para outra célula (outro dia e/ou outro cliente).
  const itemDrag = usePointerDrag((id, t) => {
    const [brandId, line, day] = t.col.split("|");
    const it = items.find((x) => x.id === id);
    if (!it) return;
    const same = it.brandId === brandId && it.line === line && it.day === day;
    const cell = items.filter((x) => x.brandId === brandId && x.line === line && x.day === day && x.id !== id).sort((a, b) => a.position - b.position);
    const order = moveBefore(cell.map((x) => x.id), id, t.before);
    void run(async () => {
      await updateItem(id, { brandId, line, day, position: order.indexOf(id) });
      for (const [i, x] of order.entries()) { const c = cell.find((y) => y.id === x); if (c && c.position !== i) await updateItem(c.id, { position: i }); }
    }, same ? undefined : `${kindLabel(it.kind)} movido para ${dm(day)}${brandId !== it.brandId ? ` · ${brands.find((b) => b.id === brandId)?.name ?? ""}` : ""}`);
  }, { row: "ag-item", col: "ag-cell" });
  // Arrastar o cliente para cima/baixo na grade.
  const rowDrag = usePointerDrag((id, t) => { void run(() => saveBrandOrder(moveBefore(brands.map((b) => b.id), id, t.before)), "Ordem dos clientes salva"); }, { row: "ag-row", col: "ag-rows" });

  if (!ready || clients.isLoading || (data.isLoading && !data.data)) return <div className="stack-lg"><Skeleton h={60} r={16} /><Skeleton h={420} r={20} /></div>;
  if (data.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Agendamentos indisponíveis" text="Não foi possível carregar a grade deste período. Verifique a conexão e tente de novo." actions={<Button variant="secondary" icon="refresh" onClick={() => data.refetch()}>Tentar novamente</Button>} /></div>;

  const taskOf = (id: string | null) => (id ? (tasks.data ?? []).find((t) => t.id === id) ?? null : null);
  const st = (i: ScheduleItem) => effectiveStatus(i, taskOf(i.taskId)?.status ?? null);
  const nameOf = (id: string) => brands.find((b) => b.id === id)?.name ?? "Cliente";
  // Filtros de conteúdo (formato, situação, responsável da demanda ligada) valem para as células, os totais e as contagens.
  const contentFilter = !!(kind || status || resp);
  const pass = (i: ScheduleItem) => (!kind || i.kind === kind) && (!status || st(i) === status) && (!resp || (resp === "__none" ? !taskOf(i.taskId)?.owner : taskOf(i.taskId)?.owner === resp));
  const visibleBrand = (id: string) => !client || id === client;
  const shownItems = items.filter((i) => visibleBrand(i.brandId) && pass(i));
  const allRows: Row[] = brands.filter((b) => visibleBrand(b.id)).flatMap((b) => [
    { key: b.id, brandId: b.id, line: "", name: b.name, logoUrl: b.logoUrl, lineRef: null },
    ...lines.filter((l) => l.brandId === b.id).sort((x, y) => x.position - y.position || x.name.localeCompare(y.name)).map((l) => ({ key: `${b.id}:${l.name}`, brandId: b.id, line: l.name, name: b.name, logoUrl: b.logoUrl, lineRef: l })),
    ...[...new Set(items.filter((i) => i.brandId === b.id && i.line && !lines.some((l) => l.brandId === b.id && l.name === i.line)).map((i) => i.line))].map((line) => ({ key: `${b.id}:${line}`, brandId: b.id, line, name: b.name, logoUrl: b.logoUrl, lineRef: null })),
  ]);
  // Com filtro de conteúdo, só os clientes/linhas que têm algo que passa no filtro (o resto só ocuparia espaço).
  const rows = contentFilter ? allRows.filter((r) => shownItems.some((i) => i.brandId === r.brandId && (i.line === r.line || (!r.line && i.collab.length > 0)))) : allRows;
  const cellItems = (r: Row, day: string) => items.filter((i) => i.brandId === r.brandId && i.line === r.line && i.day === day && pass(i)).sort((a, b) => a.position - b.position);
  const collabIn = (r: Row, day: string) => (r.line ? [] : items.filter((i) => i.day === day && i.collab.includes(r.brandId) && pass(i)));
  const counts = STATUSES.map((s) => ({ ...s, n: items.filter((i) => visibleBrand(i.brandId) && (!kind || i.kind === kind) && st(i) === s.value).length }));
  const add = (r: Row, day: string, k: ContentKind) => run(() => addItems([{ brandId: r.brandId, line: r.line, day, kind: k, position: cellItems(r, day).length }]), `${kindLabel(k)} · ${r.name}${r.line ? ` ${r.line}` : ""} · ${dm(day)}`);
  const moveRow = (brandId: string, dir: "up" | "down" | "top") => {
    const ids = brands.map((b) => b.id);
    const i = ids.indexOf(brandId);
    const next = dir === "top" ? moveBefore(ids, brandId, ids[0]) : dir === "up" ? moveBefore(ids, brandId, ids[Math.max(0, i - 1)]) : moveBefore(ids, brandId, ids[i + 2] ?? null);
    void run(() => saveBrandOrder(next));
  };
  const toggleSel = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const bulk = (label: string, fn: (id: string) => Promise<unknown>) => { const ids = selected; void run(async () => { for (const id of ids) await fn(id); }, `${label} · ${ids.length} ${ids.length === 1 ? "conteúdo" : "conteúdos"}`).then(() => setSelected([])); };
  const download = () => {
    const csv = toCSV(days, rows.map((r) => ({ label: r.line ? `${r.name} · ${r.line}` : r.name, brandId: r.brandId, line: r.line })), shownItems);
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `agendamentos-${from}${to !== from ? `_${to}` : ""}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const editingItem = items.find((i) => i.id === editing) ?? null;
  const month = monthOf(from);
  const repeatList = repeat && prev.data ? repeatPattern(prev.data.items.filter((i) => !items.some((x) => x.brandId === i.brandId && x.line === i.line)), month) : [];
  const go = (n: number) => { const r = shiftPeriod(mode, anchor, n, { from: search.de, to: search.ate }); set({ data: r.anchor, ...(mode === "periodo" ? { de: r.from, ate: r.to } : {}) }); };
  const live = from <= today && today <= to;
  // No personalizado, "a partir de hoje" mantém o mesmo tamanho de período, começando hoje.
  const goToday = () => {
    if (mode !== "periodo") return set({ data: undefined });
    const end = new Date(`${today}T12:00:00`); end.setDate(end.getDate() + days.length - 1);
    set({ de: today, ate: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}` });
  };
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const activeFilters = [
    client && { key: "cliente", label: `Cliente: ${nameOf(client)}` },
    resp && { key: "resp", label: `Responsável: ${resp === "__none" ? "sem responsável" : resp}` },
    kind && { key: "formato", label: `Formato: ${kindLabel(kind as ContentKind)}` },
    status && { key: "situacao", label: `Situação: ${statusLabel(status as ContentStatus)}` },
  ].filter(Boolean) as { key: keyof Search; label: string }[];
  const clearFilters = () => set({ cliente: undefined, resp: undefined, formato: undefined, situacao: undefined });
  const onScroll = () => { const el = scroller.current; if (!el) return; try { sessionStorage.setItem(posKey, JSON.stringify({ x: el.scrollLeft, y: el.scrollTop })); } catch { /* ok */ } };

  const chip = (i: ScheduleItem, ghost = false) => (
    <ChipPanel key={`${i.id}${ghost ? "g" : ""}`} item={i} status={st(i)} ghost={ghost} owner={nameOf(i.brandId)} linked={taskOf(i.taskId)} collabNames={i.collab.map(nameOf)}
      selected={selected.includes(i.id)} dragging={itemDrag.dragId === i.id} dragProps={ghost ? {} : { "data-ag-item": i.id, ...itemDrag.handle(i.id) }}
      onSelectToggle={selecting || selected.length > 0 ? () => toggleSel(i.id) : null} onModifierClick={() => toggleSel(i.id)}
      onStatus={(s) => run(() => updateItem(i.id, { status: s }))} onKind={(k) => run(() => updateItem(i.id, { kind: k }))}
      onDetails={() => setEditing(i.id)} onOpenTask={(id) => setOpenTask(id)} onDelete={() => run(() => deleteItem(i.id), "Conteúdo removido")}
      onDuplicate={() => run(() => addItems([{ brandId: i.brandId, line: i.line, day: i.day, kind: i.kind, collab: i.collab, position: i.position + 1 }]), "Conteúdo duplicado")} />
  );
  const nav = (
    <div className="e-row ag-nav" style={{ gap: 6 }}>
      <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Período anterior" onClick={() => go(-1)} />
      <b className="ld-month tnum" aria-live="polite">{periodTitle(mode, from, to)}</b>
      <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próximo período" onClick={() => go(1)} />
      {!live && <button type="button" className="e-link" onClick={goToday}>{mode === "dia" ? "Hoje" : mode === "semana" ? "Esta semana" : mode === "mes" ? "Este mês" : "A partir de hoje"}</button>}
      {stale && <span className="e-spin-sm" role="status" aria-label="Carregando o período" />}
    </div>
  );

  return (
    <div className="stack ag-page" style={{ gap: 12 }}>
      <div className="ag-head stack" style={{ gap: 10 }}>
        <div className="ld-bar">
          {nav}
          <div className="e-row wrap" style={{ gap: 8 }}>
            <Segmented<PeriodMode> label="Período" value={mode} onChange={(v) => set({ periodo: v === "mes" ? undefined : v, ...(v === "periodo" ? { de: from, ate: to } : { de: undefined, ate: undefined }), data: v === "periodo" ? undefined : live ? undefined : from })} items={PERIODS} />
            <Button variant={selecting ? "primary" : "ghost"} icon="checks" onClick={() => { setSelecting(!selecting); if (selecting) setSelected([]); }}>{selecting ? "Selecionando" : "Selecionar vários"}</Button>
            <Menu align="right" items={[
              ...(mode === "mes" ? [{ label: "Repetir o padrão do mês anterior", icon: "refresh" as const, onSelect: () => setRepeat(true) }] : []),
              { label: "Baixar planilha do período", icon: "download" as const, onSelect: download },
            ]} trigger={({ toggle }) => <Button variant="ghost" icon="more" aria-label="Mais ações" onClick={toggle}>Mais</Button>} />
            <Button variant="secondary" icon="expand" onClick={() => setFull(true)} title="A grade ocupa a tela inteira, sem os menus. Mesmo período e mesmos filtros: não carrega registros além do período escolhido.">Visão completa</Button>
          </div>
        </div>
        {mode === "periodo" && <div className="e-row wrap ag-custom" style={{ gap: 10, alignItems: "flex-end" }}>
          <div style={{ width: 180 }}><DateInput label="Início" value={from} onChange={(v) => v && set({ de: v, ate: v > to ? v : to })} /></div>
          <div style={{ width: 180 }}><DateInput label="Fim" value={to} min={from} onChange={(v) => v && set({ ate: v })} /></div>
          <span className="e-caption">Até {MAX_RANGE_DAYS} dias por vez ({rangeDays(from, to).length} {rangeDays(from, to).length === 1 ? "dia" : "dias"} agora).</span>
        </div>}
        <div className="ag-filters">
          <Select aria-label="Cliente" icon="briefcase" value={client} onChange={(v) => set({ cliente: v || undefined })} searchable options={[{ value: "", label: "Todos os clientes" }, ...brands.map((b) => ({ value: b.id, label: b.name }))]} />
          <Select aria-label="Responsável" icon="user" value={resp} onChange={(v) => set({ resp: v || undefined })} options={[{ value: "", label: "Todos os responsáveis" }, ...team.map((p) => ({ value: p.name, label: p.name })), { value: "__none", label: "Sem demanda/responsável" }]} />
          <Select aria-label="Formato" value={kind} onChange={(v) => set({ formato: v || undefined })} options={[{ value: "", label: "Todos os formatos" }, ...KINDS.map((k) => ({ value: k.value, label: k.label }))]} />
          <Select aria-label="Situação" value={status} onChange={(v) => set({ situacao: v || undefined })} options={[{ value: "", label: "Todas as situações" }, ...STATUSES.map((s) => ({ value: s.value, label: s.label }))]} />
          <div className="ag-legend" aria-label="Situações no período (clique para filtrar)">
            {counts.map((s) => <button key={s.value} type="button" className={`ag-leg s-${s.value}${status === s.value ? " on" : ""}`} title={s.hint} aria-pressed={status === s.value} onClick={() => set({ situacao: status === s.value ? undefined : s.value })}><i />{s.label}<b className="tnum">{s.n}</b></button>)}
          </div>
        </div>
        {activeFilters.length > 0 && <div className="ag-active" role="status">
          <span className="e-caption">Filtros ativos:</span>
          {activeFilters.map((f) => <button key={f.key} type="button" className="wc-pick" onClick={() => set({ [f.key]: undefined })} aria-label={`Tirar filtro ${f.label}`}>{f.label}<Icon name="x" size="sm" /></button>)}
          <button type="button" className="e-link" onClick={clearFilters}>Limpar filtros</button>
          <span className="e-caption tnum">· {shownItems.length} de {items.length} conteúdos do período{contentFilter ? " · só clientes com conteúdo no filtro" : ""}</span>
        </div>}
        <p className="e-caption" style={{ margin: 0 }}>Clique no dia para adicionar; clique no conteúdo para mudar situação, formato ou dia (“Mover, collab e detalhes”); arraste o conteúdo para outro dia ou cliente; ⋯ do cliente muda a ordem. Ctrl/⌘ + clique (ou “Selecionar vários”) marca vários conteúdos.</p>
      </div>

      {selected.length > 0 && (
        <div className="ag-bulk e-glass" role="toolbar" aria-label="Ações nos conteúdos selecionados">
          <b className="tnum">{selected.length} {selected.length === 1 ? "selecionado" : "selecionados"}</b>
          {STATUSES.map((s) => <button key={s.value} type="button" className={`ag-leg s-${s.value}`} onClick={() => bulk(s.label, (id) => updateItem(id, { status: s.value }))}><i />{s.label}</button>)}
          <Menu items={[{ title: "Formato" }, ...KINDS.map((k) => ({ label: k.label, onSelect: () => bulk(k.label, (id) => updateItem(id, { kind: k.value })) }))]} trigger={({ toggle }) => <Button size="sm" variant="secondary" onClick={toggle}>Formato</Button>} />
          <Button size="sm" variant="ghost" icon="trash" onClick={() => { if (window.confirm(`Excluir ${selected.length} conteúdos?`)) bulk("Excluídos", (id) => deleteItem(id)); }}>Excluir</Button>
          <span style={{ flex: 1 }} />
          <Button size="sm" variant="ghost" icon="x" onClick={() => setSelected([])}>Limpar seleção</Button>
        </div>
      )}

      {rows.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}>{
        activeFilters.length ? <EmptyState icon="filter" title="Nada com esses filtros" text={`Há ${items.length} ${items.length === 1 ? "conteúdo" : "conteúdos"} neste período, mas nenhum passa nos filtros escolhidos.`} actions={<Button variant="secondary" icon="x" onClick={clearFilters}>Limpar filtros</Button>} />
          : <EmptyState icon="calendar" title="Nenhum cliente no Workspace" text="Ative o Workspace no cadastro do cliente para ele aparecer na grade." />
      }</div> : (
        <div className={`ag-scroll e-glass ag-${mode}${full ? " full" : ""}${stale ? " is-stale" : ""}`} ref={scroller} data-drag-scroll onScroll={onScroll}>
          {full && <div className="ag-full-bar">{nav}<span className="e-caption">Visão completa · mesmo período e filtros · Esc para sair</span><Button size="sm" variant="secondary" icon="x" onClick={() => setFull(false)}>Sair da visão completa</Button></div>}
          {items.length === 0 && !stale && <div className="ag-empty-note" role="status">Nenhum conteúdo programado {mode === "dia" ? "neste dia" : "neste período"}. Clique em um dia para adicionar{mode === "mes" ? " ou use Mais → Repetir o padrão do mês anterior" : ""}.</div>}
          <table className="ag-grid">
            <thead>
              <tr>
                <th className="ag-corner">Cliente <small className="tnum">{rows.filter((r) => !r.line).length}</small></th>
                {days.map((d) => <th key={d.date} className={`${d.weekday === 0 || d.weekday === 6 ? "wknd" : ""}${d.date === today ? " today" : ""}${d.date.endsWith("-01") ? " month-start" : ""}`}><b className="tnum">{dm(d.date)}</b><small>{WD[d.weekday]}{d.date.endsWith("-01") || d.date === from ? ` · ${new Date(`${d.date}T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}${d.date.slice(5) === "01-01" ? ` ${d.date.slice(0, 4)}` : ""}` : ""}</small></th>)}
              </tr>
            </thead>
            <tbody data-ag-rows="all">
              {rows.map((r) => {
                const n = items.filter((i) => i.brandId === r.brandId && i.line === r.line && pass(i)).length;
                const isDropRow = !r.line && rowDrag.over?.before === r.brandId && rowDrag.dragId !== r.brandId;
                return (
                  <tr key={r.key} className={`${r.line ? "sub" : ""}${rowDrag.dragId === r.brandId ? " dragging" : ""}${isDropRow ? " drop-before" : ""}`} {...(!r.line ? { "data-ag-row": r.brandId } : {})}>
                    <th className="ag-client" scope="row">
                      <span className="ag-client-in">
                        {!r.line && !client && !contentFilter && <span className="ag-grip" aria-label={`Arrastar ${r.name} para mudar a ordem`} title="Arraste para mudar a ordem" {...rowDrag.handle(r.brandId)}><Icon name="grip" size="sm" /></span>}
                        {!r.line ? <ClientLogo name={r.name} logoUrl={r.logoUrl} size="sm" /> : <Icon name="chevRight" size="sm" />}
                        <span className="ag-client-name" title={r.line ? `${r.name} · ${r.line}` : r.name}><b>{r.line ? r.line : r.name}</b><small className="tnum">{n} {mode === "mes" ? "no mês" : mode === "dia" ? "no dia" : "no período"}</small></span>
                        <Menu align="left" items={[
                          ...(!r.line ? [
                            { label: "Subir", icon: "chevUp" as const, onSelect: () => moveRow(r.brandId, "up") },
                            { label: "Descer", icon: "chevDown" as const, onSelect: () => moveRow(r.brandId, "down") },
                            { label: "Levar para o topo", icon: "arrowUpRight" as const, onSelect: () => moveRow(r.brandId, "top") },
                            "-" as const,
                            { label: "Ver só este cliente", icon: "filter" as const, onSelect: () => set({ cliente: r.brandId }) },
                            { label: "Adicionar linha (TikTok, Stories…)", icon: "plus" as const, onSelect: () => setNewLine({ brandId: r.brandId, name: "" }) },
                          ] : []),
                          ...(r.lineRef ? [{ label: `Remover a linha ${r.line}`, icon: "trash" as const, danger: true, onSelect: () => { if (window.confirm(`Remover a linha ${r.line} de ${r.name} e os conteúdos dela?`)) void run(() => deleteLine(r.lineRef!), "Linha removida"); } }] : []),
                        ]} trigger={({ toggle }) => <button type="button" className="ag-row-more" aria-label={`Opções de ${r.name}${r.line ? ` ${r.line}` : ""}`} onClick={toggle}><Icon name="more" size="sm" /></button>} />
                      </span>
                    </th>
                    {days.map((d) => {
                      const list = cellItems(r, d.date);
                      const ghosts = collabIn(r, d.date);
                      const cellKey = `${r.brandId}|${r.line}|${d.date}`;
                      return (
                        <td key={d.date} data-ag-cell={cellKey} className={`${d.weekday === 0 || d.weekday === 6 ? "wknd" : ""}${d.date === today ? " today" : ""}${d.date.endsWith("-01") ? " month-start" : ""}${itemDrag.dragId && itemDrag.over?.col === cellKey ? " drop" : ""}`}>
                          <div className="ag-cell">
                            {list.map((i) => chip(i))}
                            {ghosts.map((i) => chip(i, true))}
                            <Menu items={[{ title: `Adicionar em ${dm(d.date)}` }, ...KINDS.map((k) => ({ label: k.label, onSelect: () => void add(r, d.date, k.value) }))]}
                              trigger={({ toggle }) => <button type="button" className={`ag-add${list.length || ghosts.length ? " more" : ""}`} aria-label={`Adicionar conteúdo para ${r.name}${r.line ? ` ${r.line}` : ""} em ${dm(d.date)}`} onClick={toggle}>{list.length || ghosts.length ? <Icon name="plus" size="sm" /> : "-"}</button>} />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th className="ag-client">Total do dia{activeFilters.length ? " (com filtros)" : ""}</th>
                {days.map((d) => { const n = shownItems.filter((i) => i.day === d.date).length; return <td key={d.date} className={`tnum${d.date === today ? " today" : ""}`}>{n || ""}</td>; })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <ItemDrawer item={editingItem} brands={brands} tasks={(tasks.data ?? []).filter((t) => editingItem && t.brand.id === editingItem.brandId && (t.status !== DONE || t.id === editingItem.taskId))} lines={lines}
        onClose={() => setEditing(null)} onSave={(patch) => editingItem && run(() => updateItem(editingItem.id, patch), patch.day && patch.day !== editingItem.day ? `Conteúdo movido para ${dm(patch.day)}` : "Conteúdo atualizado").then(() => setEditing(null))}
        onDelete={() => editingItem && run(() => deleteItem(editingItem.id), "Conteúdo removido").then(() => setEditing(null))} onOpenTask={setOpenTask} />
      <Modal open={repeat} onClose={() => setRepeat(false)} title="Repetir o padrão do mês anterior" sub={`${monthLabel(prevMonth)} → ${monthLabel(month)}`}
        footer={<><Button variant="ghost" onClick={() => setRepeat(false)}>Cancelar</Button><Button icon="check" disabled={!repeatList.length} onClick={() => run(() => addItems(repeatList), `${repeatList.length} conteúdos programados em ${monthLabel(month)}`).then(() => setRepeat(false))}>Copiar {repeatList.length} conteúdos</Button></>}>
        {prev.isLoading ? <Skeleton h={60} r={12} /> : <p className="e-small" style={{ margin: 0 }}>
          Cada conteúdo vai para o mesmo dia da semana na mesma ocorrência (2ª terça → 2ª terça), em branco, para a equipe confirmar. Clientes e linhas que já têm algo neste mês ficam como estão.
          {" "}<b>{repeatList.length}</b> conteúdos de <b>{new Set(repeatList.map((r) => r.brandId)).size}</b> clientes serão criados.
        </p>}
      </Modal>
      <Modal open={!!newLine} onClose={() => setNewLine(null)} title="Nova linha do cliente" sub={newLine ? nameOf(newLine.brandId) : ""}
        footer={<><Button variant="ghost" onClick={() => setNewLine(null)}>Cancelar</Button><Button icon="check" disabled={!newLine?.name.trim()} onClick={() => newLine && run(() => addLine(newLine.brandId, newLine.name), "Linha criada").then(() => setNewLine(null))}>Criar linha</Button></>}>
        <Field label="Nome da linha" placeholder="Ex.: TikTok, Stories" value={newLine?.name ?? ""} onChange={(e) => setNewLine((x) => x && { ...x, name: e.target.value })} autoFocus help="Use quando o cliente tem outro perfil ou um formato que vocês acompanham à parte (como FF TikTok e Zelus Stories na planilha)." />
      </Modal>
      <TaskDrawer task={(tasks.data ?? []).find((t) => t.id === openTask) ?? null} onClose={() => setOpenTask(null)} onChanged={() => void qc.invalidateQueries({ queryKey: ["ops-tasks"] })} />
    </div>
  );
}

/**
 * Um conteúdo na grade. Clique abre um painel em 3 colunas (situação · formato · outras ações),
 * sempre inteiro na tela. Ctrl/⌘/Shift + clique (ou o modo “Selecionar vários”) marca para ações em lote.
 */
function ChipPanel({ item, status, ghost, owner, linked, collabNames, selected, dragging, dragProps, onSelectToggle, onModifierClick, onStatus, onKind, onDetails, onOpenTask, onDelete, onDuplicate }: {
  item: ScheduleItem; status: ContentStatus; ghost: boolean; owner: string; linked: OpsTask | null; collabNames: string[]; selected: boolean; dragging: boolean; dragProps: Record<string, unknown>;
  onSelectToggle: (() => void) | null; onModifierClick: () => void; onStatus: (s: ContentStatus) => void; onKind: (k: ContentKind) => void; onDetails: () => void; onOpenTask: (id: string) => void; onDelete: () => void; onDuplicate: () => void;
}) {
  const p = usePopover();
  const title = `${kindLabel(item.kind)} · ${statusLabel(status)}${item.time ? ` · ${item.time}` : ""}${collabNames.length ? ` · collab com ${collabNames.join(", ")}` : ""}${ghost ? ` · postado no perfil de ${owner}` : ""}${linked ? ` · demanda: ${linked.title}` : ""}${item.note ? ` · ${item.note}` : ""}`;
  const pick = (fn: () => void) => () => { fn(); p.close(); };
  return (
    <div className="ag-chip-wrap" ref={p.wrap}>
      <button type="button" className={`ag-chip s-${status}${ghost ? " ghost" : ""}${selected ? " sel" : ""}${dragging ? " dragging" : ""}`} title={title} aria-label={title} aria-pressed={selected || undefined} {...dragProps}
        onClick={(e) => {
          e.stopPropagation();
          if (!ghost && (e.metaKey || e.ctrlKey || e.shiftKey)) { onModifierClick(); return; }
          if (!ghost && onSelectToggle) { onSelectToggle(); return; }
          if (p.open) p.close(); else p.setOpen(true);
        }}>
        {selected && <Icon name="check" size="sm" />}{kindLabel(item.kind).toUpperCase()}{(item.collab.length > 0 || ghost) && <Icon name="link" size="sm" />}{linked && <Icon name="kanban" size="sm" />}{item.note && !ghost && <i className="ag-dot" />}
      </button>
      {p.open && (
        <Floating p={p} className="ag-panel" aria-label={`Opções de ${kindLabel(item.kind)}`}>
          {ghost ? (
            <div className="ag-panel-col"><span className="e-label">Collab</span><p className="e-small" style={{ margin: 0 }}>Postado no perfil de <b>{owner}</b>.</p><button type="button" className="e-menu-item" onClick={pick(onDetails)}><Icon name="edit" size="sm" />Abrir detalhes</button></div>
          ) : <>
            <div className="ag-panel-col">
              <span className="e-label">Situação</span>
              {STATUSES.map((s) => <button key={s.value} type="button" className={`e-menu-item ag-opt s-${s.value}`} onClick={pick(() => onStatus(s.value))}><i className="ag-swatch" />{s.label}{item.status === s.value && <Icon name="check" size="sm" />}</button>)}
            </div>
            <div className="ag-panel-col">
              <span className="e-label">Formato</span>
              {KINDS.map((k) => <button key={k.value} type="button" className="e-menu-item" onClick={pick(() => onKind(k.value))}>{k.label}{item.kind === k.value && <Icon name="check" size="sm" />}</button>)}
            </div>
            <div className="ag-panel-col">
              <span className="e-label">Outras</span>
              <button type="button" className="e-menu-item" onClick={pick(onDetails)}><Icon name="calendar" size="sm" />Mover, collab e detalhes</button>
              {linked && <button type="button" className="e-menu-item" onClick={pick(() => onOpenTask(linked.id))}><Icon name="external" size="sm" />Abrir a demanda</button>}
              <button type="button" className="e-menu-item" onClick={pick(onDuplicate)}><Icon name="copy" size="sm" />Duplicar no mesmo dia</button>
              <button type="button" className="e-menu-item" onClick={pick(onModifierClick)}><Icon name="checks" size="sm" />Selecionar</button>
              <button type="button" className="e-menu-item danger" onClick={pick(onDelete)}><Icon name="trash" size="sm" />Excluir</button>
            </div>
          </>}
        </Floating>
      )}
    </div>
  );
}

function ItemDrawer({ item, brands, tasks, lines, onClose, onSave, onDelete, onOpenTask }: {
  item: ScheduleItem | null; brands: { id: string; name: string }[]; tasks: { id: string; title: string; status: string; due: string | null }[]; lines: ScheduleLine[];
  onClose: () => void; onSave: (patch: Partial<Omit<ScheduleItem, "id">>) => void; onDelete: () => void; onOpenTask: (id: string) => void;
}) {
  const [f, setF] = useState<ScheduleItem | null>(item);
  useEffect(() => setF(item), [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!item || !f) return <Drawer open={false} onClose={onClose} title="" />;
  const brand = brands.find((b) => b.id === item.brandId)?.name ?? "Cliente";
  const brandLines = ["", ...lines.filter((l) => l.brandId === item.brandId).map((l) => l.name)];
  return (
    <Drawer open={!!item} onClose={onClose} eyebrow={`${brand}${item.line ? ` · ${item.line}` : ""}`} title={`${kindLabel(f.kind)} · ${dm(f.day)}`}
      footer={<><Button variant="ghost" icon="trash" onClick={onDelete}>Excluir</Button><span style={{ flex: 1 }} /><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button icon="check" onClick={() => onSave({ kind: f.kind, status: f.status, day: f.day, line: f.line, collab: f.collab, taskId: f.taskId, note: f.note, time: f.time })}>Salvar</Button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="e-field"><span className="e-field-label">Formato</span><Segmented<ContentKind> label="Formato" value={f.kind} onChange={(kind) => setF({ ...f, kind })} items={KINDS.map((k) => ({ value: k.value, label: k.label }))} /></div>
        <div className="e-field"><span className="e-field-label">Situação</span>
          <div className="ag-status-pick">{STATUSES.map((s) => <button key={s.value} type="button" className={`ag-leg s-${s.value}${f.status === s.value ? " on" : ""}`} onClick={() => setF({ ...f, status: s.value as ContentStatus })}><i />{s.label}</button>)}</div>
        </div>
        <div className="grid-2" style={{ gap: 10 }}>
          <Field label="Dia" type="date" value={f.day} onChange={(e) => e.target.value && setF({ ...f, day: e.target.value })} />
          <Field label="Horário da postagem" type="time" optional value={f.time ?? ""} onChange={(e) => setF({ ...f, time: e.target.value || null })} />
        </div>
        {brandLines.length > 1 && <Select label="Linha" value={f.line} onChange={(line) => setF({ ...f, line })} options={brandLines.map((l) => ({ value: l, label: l || "Principal" }))} />}
        <div className="e-field">
          <span className="e-field-label">Collab: ligado a outros perfis</span>
          <small className="e-caption">Postado só em {brand}, mas aparece ligado na linha dos perfis marcados.</small>
          <div className="ag-collab">{brands.filter((b) => b.id !== item.brandId).map((b) => <Checkbox key={b.id} checked={f.collab.includes(b.id)} onChange={(v) => setF({ ...f, collab: v ? [...f.collab, b.id] : f.collab.filter((x) => x !== b.id) })} label={b.name} />)}</div>
        </div>
        <div className="e-field">
          <Select label="Demanda ligada (opcional)" value={f.taskId ?? ""} onChange={(v) => setF({ ...f, taskId: v || null })} options={[{ value: "", label: "Nenhuma" }, ...tasks.map((t) => ({ value: t.id, label: `${t.title} · ${t.status}${t.due ? ` · ${dm(t.due)}` : ""}` }))]} />
          <small className="e-caption">Com uma demanda ligada, a cor acompanha a avaliação: laranja na interna, vermelho com o cliente.</small>
          {f.taskId && <button type="button" className="e-link" onClick={() => onOpenTask(f.taskId!)}>Abrir a demanda</button>}
        </div>
        <TextArea label="Observação" value={f.note ?? ""} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex.: collab com @perfil, tema da campanha" />
      </div>
    </Drawer>
  );
}
