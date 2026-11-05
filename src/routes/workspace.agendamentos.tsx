import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Checkbox, Field, Menu, Segmented, Select, TextArea, type MenuItem } from "@/components/echo/controls";
import { Drawer, Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { TaskDrawer } from "@/components/echo/task-drawer";
import { listPortfolio } from "@/lib/clients-data";
import { DONE, listOpsTasks } from "@/lib/ops-data";
import {
  addItems, addLine, deleteItem, deleteLine, effectiveStatus, KINDS, kindLabel, loadSchedule, monthDays, repeatPattern, shiftMonth, STATUSES, statusLabel, toCSV, updateItem,
  type ContentKind, type ContentStatus, type ScheduleItem, type ScheduleLine,
} from "@/lib/schedule-data";

export const Route = createFileRoute("/workspace/agendamentos")({
  head: () => ({ meta: [{ title: "Agendamentos · Workspace · Echo" }, { name: "description", content: "A grade do mês: o que cada cliente posta em cada dia, com formato e situação." }] }),
  component: SchedulePage,
});

const pad = (n: number) => String(n).padStart(2, "0");
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthLabel = (m: string) => { const s = new Date(`${m}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); };
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
type Row = { key: string; brandId: string; line: string; name: string; logoUrl: string | null; lineRef: ScheduleLine | null };

function SchedulePage() {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [month, setMonth] = useState(() => `${todayISO().slice(0, 7)}-01`);
  const [client, setClient] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [newLine, setNewLine] = useState<{ brandId: string; name: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => setReady(true), []);
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: ready, staleTime: 60_000 });
  const brands = useMemo(() => (clients.data ?? []).filter((c) => c.modules.workspace && c.status !== "arquivado").sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [clients.data]);
  const data = useQuery({ queryKey: ["content-schedule", month], queryFn: () => loadSchedule(month, brands.map((b) => b.id)), enabled: ready && !!clients.data, retry: 0 });
  const prev = useQuery({ queryKey: ["content-schedule", shiftMonth(month, -1)], queryFn: () => loadSchedule(shiftMonth(month, -1), brands.map((b) => b.id)), enabled: repeat });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["content-schedule"] });
  const days = useMemo(() => monthDays(month), [month]);
  const today = todayISO();

  // Abre a grade já no dia de hoje.
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>("th.today");
    if (el && scroller.current) scroller.current.scrollLeft = Math.max(0, el.offsetLeft - 220);
  }, [data.data, month]);

  if (!ready || clients.isLoading || data.isLoading) return <div className="stack-lg"><Skeleton h={60} r={16} /><Skeleton h={420} r={20} /></div>;
  if (data.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Agendamentos indisponíveis" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button variant="secondary" icon="refresh" onClick={() => data.refetch()}>Tentar novamente</Button>} /></div>;

  const items = data.data?.items ?? [];
  const lines = data.data?.lines ?? [];
  const taskStatus = (id: string | null) => (id ? (tasks.data ?? []).find((t) => t.id === id)?.status ?? null : null);
  const st = (i: ScheduleItem) => effectiveStatus(i, taskStatus(i.taskId));
  const nameOf = (id: string) => brands.find((b) => b.id === id)?.name ?? "Cliente";
  const rows: Row[] = brands.filter((b) => !client || b.id === client).flatMap((b) => [
    { key: b.id, brandId: b.id, line: "", name: b.name, logoUrl: b.logoUrl, lineRef: null },
    ...lines.filter((l) => l.brandId === b.id).sort((x, y) => x.position - y.position || x.name.localeCompare(y.name)).map((l) => ({ key: `${b.id}:${l.name}`, brandId: b.id, line: l.name, name: b.name, logoUrl: b.logoUrl, lineRef: l })),
    // Linhas que só existem nos conteúdos (ex.: criadas antes) também aparecem.
    ...[...new Set(items.filter((i) => i.brandId === b.id && i.line && !lines.some((l) => l.brandId === b.id && l.name === i.line)).map((i) => i.line))].map((line) => ({ key: `${b.id}:${line}`, brandId: b.id, line, name: b.name, logoUrl: b.logoUrl, lineRef: null })),
  ]);
  const pass = (i: ScheduleItem) => (!kind || i.kind === kind) && (!status || st(i) === status);
  const cellItems = (r: Row, day: string) => items.filter((i) => i.brandId === r.brandId && i.line === r.line && i.day === day && pass(i)).sort((a, b) => a.position - b.position);
  // Collab: conteúdo postado em outro perfil, ligado a este cliente.
  const collabIn = (r: Row, day: string) => r.line ? [] : items.filter((i) => i.day === day && i.collab.includes(r.brandId) && pass(i));
  const counts = STATUSES.map((s) => ({ ...s, n: items.filter((i) => st(i) === s.value).length }));

  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast.success(ok); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } };
  const add = (r: Row, day: string, k: ContentKind) => run(() => addItems([{ brandId: r.brandId, line: r.line, day, kind: k, position: cellItems(r, day).length }]), `${kindLabel(k)} · ${r.name}${r.line ? ` ${r.line}` : ""} · ${day.slice(8, 10)}/${day.slice(5, 7)}`);
  const download = () => {
    const csv = toCSV(month, rows.map((r) => ({ label: r.line ? `${r.name} · ${r.line}` : r.name, brandId: r.brandId, line: r.line })), items);
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `agendamentos-${month.slice(0, 7)}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const editingItem = items.find((i) => i.id === editing) ?? null;
  const repeatList = repeat && prev.data ? repeatPattern(prev.data.items.filter((i) => !items.some((x) => x.brandId === i.brandId && x.line === i.line)), month) : [];

  const chip = (i: ScheduleItem, ghost = false) => {
    const s = st(i);
    const linked = i.taskId ? (tasks.data ?? []).find((t) => t.id === i.taskId) : null;
    const menu: MenuItem[] = ghost ? [{ label: `Abrir no perfil de ${nameOf(i.brandId)}`, icon: "edit", onSelect: () => setEditing(i.id) }] : [
      { title: "Situação" },
      ...STATUSES.map((x) => ({ label: x.label, icon: x.value === i.status ? ("check" as const) : undefined, onSelect: () => run(() => updateItem(i.id, { status: x.value })) })),
      "-", { title: "Formato" },
      ...KINDS.filter((k) => k.value !== i.kind).map((k) => ({ label: k.label, onSelect: () => run(() => updateItem(i.id, { kind: k.value })) })),
      "-",
      { label: "Detalhes, collab e demanda…", icon: "edit", onSelect: () => setEditing(i.id) },
      ...(linked ? [{ label: "Abrir a demanda ligada", icon: "external" as const, onSelect: () => setOpenTask(linked.id) }] : []),
      { label: "Excluir", icon: "trash", danger: true, onSelect: () => run(() => deleteItem(i.id), "Conteúdo removido") },
    ];
    const title = `${kindLabel(i.kind)} · ${statusLabel(s)}${i.time ? ` · ${i.time}` : ""}${i.collab.length ? ` · collab com ${i.collab.map(nameOf).join(", ")}` : ""}${ghost ? ` · postado no perfil de ${nameOf(i.brandId)}` : ""}${linked ? ` · demanda: ${linked.title}` : ""}${i.note ? ` · ${i.note}` : ""}`;
    return (
      <Menu key={`${i.id}${ghost ? "g" : ""}`} items={menu} trigger={({ toggle }) => (
        <button type="button" className={`ag-chip s-${s}${ghost ? " ghost" : ""}`} title={title} aria-label={title} onClick={(e) => { e.stopPropagation(); toggle(); }}>
          {kindLabel(i.kind).toUpperCase()}{(i.collab.length > 0 || ghost) && <Icon name="link" size="sm" />}{linked && <Icon name="kanban" size="sm" />}{i.note && !ghost && <i className="ag-dot" />}
        </button>
      )} />
    );
  };

  return (
    <div className="stack-lg">
      <div className="ld-bar">
        <div className="e-row" style={{ gap: 6 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))} />
          <b className="ld-month">{monthLabel(month)}</b>
          <Button size="sm" variant="ghost" icon="chevRight" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))} />
          {month !== `${today.slice(0, 7)}-01` && <button type="button" className="e-link" onClick={() => setMonth(`${today.slice(0, 7)}-01`)}>Este mês</button>}
        </div>
        <div className="e-row wrap" style={{ gap: 8 }}>
          <Button variant="secondary" icon="refresh" onClick={() => setRepeat(true)}>Repetir padrão do mês anterior</Button>
          <Button variant="ghost" icon="download" onClick={download}>Baixar planilha</Button>
        </div>
      </div>
      <div className="ag-filters">
        <Select aria-label="Cliente" icon="briefcase" value={client} onChange={setClient} options={[{ value: "", label: "Todos os clientes" }, ...brands.map((b) => ({ value: b.id, label: b.name }))]} />
        <Select aria-label="Formato" value={kind} onChange={setKind} options={[{ value: "", label: "Todos os formatos" }, ...KINDS.map((k) => ({ value: k.value, label: k.label }))]} />
        <Select aria-label="Situação" value={status} onChange={setStatus} options={[{ value: "", label: "Todas as situações" }, ...STATUSES.map((s) => ({ value: s.value, label: s.label }))]} />
        <div className="ag-legend" aria-label="Legenda">
          {counts.map((s) => <button key={s.value} type="button" className={`ag-leg s-${s.value}${status === s.value ? " on" : ""}`} title={s.hint} onClick={() => setStatus(status === s.value ? "" : s.value)}><i />{s.label}<b className="tnum">{s.n}</b></button>)}
        </div>
      </div>
      <p className="e-caption" style={{ margin: 0 }}>Clique num dia para adicionar o formato; clique no conteúdo para mudar a situação. Conteúdos ligados a uma demanda mudam de cor sozinhos quando ela vai para avaliação interna ou externa. <Icon name="link" size="sm" /> = collab (postado em um perfil e ligado ao outro).</p>

      {rows.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="calendar" title="Nenhum cliente no Workspace" /></div> : (
        <div className="ag-scroll e-glass" ref={scroller}>
          <table className="ag-grid">
            <thead>
              <tr>
                <th className="ag-corner">Cliente</th>
                {days.map((d) => <th key={d.date} className={`${d.weekday === 0 || d.weekday === 6 ? "wknd" : ""}${d.date === today ? " today" : ""}`}><b className="tnum">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</b><small>{WD[d.weekday]}</small></th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const n = items.filter((i) => i.brandId === r.brandId && i.line === r.line).length;
                return (
                  <tr key={r.key} className={r.line ? "sub" : ""}>
                    <th className="ag-client" scope="row">
                      <span className="ag-client-in">
                        {!r.line ? <ClientLogo name={r.name} logoUrl={r.logoUrl} size="sm" /> : <Icon name="chevRight" size="sm" />}
                        <span className="ag-client-name"><b className="e-ellipsis">{r.line ? r.line : r.name}</b><small className="tnum">{n} no mês</small></span>
                        <Menu align="left" items={[
                          ...(!r.line ? [{ label: "Adicionar linha (TikTok, Stories…)", icon: "plus" as const, onSelect: () => setNewLine({ brandId: r.brandId, name: "" }) }] : []),
                          ...(r.lineRef ? [{ label: `Remover a linha ${r.line}`, icon: "trash" as const, danger: true, onSelect: () => { if (window.confirm(`Remover a linha ${r.line} de ${r.name} e os conteúdos dela?`)) void run(() => deleteLine(r.lineRef!), "Linha removida"); } }] : []),
                        ]} trigger={({ toggle }) => <button type="button" className="ag-row-more" aria-label={`Opções de ${r.name}${r.line ? ` ${r.line}` : ""}`} onClick={toggle}><Icon name="more" size="sm" /></button>} />
                      </span>
                    </th>
                    {days.map((d) => {
                      const list = cellItems(r, d.date);
                      const ghosts = collabIn(r, d.date);
                      return (
                        <td key={d.date} className={`${d.weekday === 0 || d.weekday === 6 ? "wknd" : ""}${d.date === today ? " today" : ""}`}>
                          <div className="ag-cell">
                            {list.map((i) => chip(i))}
                            {ghosts.map((i) => chip(i, true))}
                            <Menu items={[{ title: `Adicionar em ${d.date.slice(8, 10)}/${d.date.slice(5, 7)}` }, ...KINDS.map((k) => ({ label: k.label, onSelect: () => void add(r, d.date, k.value) }))]}
                              trigger={({ toggle }) => <button type="button" className={`ag-add${list.length || ghosts.length ? " more" : ""}`} aria-label={`Adicionar conteúdo para ${r.name}${r.line ? ` ${r.line}` : ""} em ${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`} onClick={toggle}>{list.length || ghosts.length ? <Icon name="plus" size="sm" /> : "-"}</button>} />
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
                <th className="ag-client">Total do dia</th>
                {days.map((d) => { const n = items.filter((i) => i.day === d.date && (!client || i.brandId === client) && pass(i)).length; return <td key={d.date} className={`tnum${d.date === today ? " today" : ""}`}>{n || ""}</td>; })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <ItemDrawer item={editingItem} brands={brands} tasks={(tasks.data ?? []).filter((t) => editingItem && t.brand.id === editingItem.brandId && (t.status !== DONE || t.id === editingItem.taskId))} lines={lines}
        onClose={() => setEditing(null)} onSave={(patch) => editingItem && run(() => updateItem(editingItem.id, patch), "Conteúdo atualizado").then(() => setEditing(null))}
        onDelete={() => editingItem && run(() => deleteItem(editingItem.id), "Conteúdo removido").then(() => setEditing(null))} onOpenTask={setOpenTask} />
      <Modal open={repeat} onClose={() => setRepeat(false)} title="Repetir o padrão do mês anterior" sub={`${monthLabel(shiftMonth(month, -1))} → ${monthLabel(month)}`}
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
    <Drawer open={!!item} onClose={onClose} eyebrow={`${brand}${item.line ? ` · ${item.line}` : ""}`} title={`${kindLabel(f.kind)} · ${f.day.slice(8, 10)}/${f.day.slice(5, 7)}`}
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
          <Select label="Demanda ligada (opcional)" value={f.taskId ?? ""} onChange={(v) => setF({ ...f, taskId: v || null })} options={[{ value: "", label: "Nenhuma" }, ...tasks.map((t) => ({ value: t.id, label: `${t.title} · ${t.status}${t.due ? ` · ${t.due.slice(8, 10)}/${t.due.slice(5, 7)}` : ""}` }))]} />
          <small className="e-caption">Com uma demanda ligada, a cor acompanha a avaliação: laranja na interna, vermelho com o cliente.</small>
          {f.taskId && <button type="button" className="e-link" onClick={() => onOpenTask(f.taskId!)}>Abrir a demanda</button>}
        </div>
        <TextArea label="Observação" value={f.note ?? ""} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex.: collab com @perfil, tema da campanha" />
      </div>
    </Drawer>
  );
}
