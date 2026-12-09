// ---------------------------------------------------------------------------
// Entrega ao cliente aberta: dia combinado, responsável e as demandas por trás dela.
// Usada no cronograma da Liderança e nas "Entregas do dia" da página Hoje.
// ---------------------------------------------------------------------------
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Avatar, Button, EmptyState } from "./primitives";
import { Select, DateInput } from "./controls";
import { Icon } from "./icon";
import { Drawer } from "./overlays";
import { StatusMenu, TaskDrawer } from "./task-drawer";
import { ReviewBookingInline, useUnbookedCount } from "./review-agenda";
import { WORK_STATUSES } from "@/lib/workspace-data";
import { DONE, type OpsTask } from "@/lib/ops-data";
import type { Deliverable } from "@/lib/leadership-data";
import { isoOf, kindLabel, type weekDays } from "@/lib/leadership-plan";

export type DeliveryRow = { d: Deliverable; client: { id: string; name: string; slug: string; logoUrl: string | null } | undefined; tasks: OpsTask[]; done: number; late: number; target: string | null };
type Row = DeliveryRow;

const todayISO = () => isoOf(new Date());
const shiftDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };
const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

/** Monta a linha de uma entrega com as demandas do card do Workspace ligado a ela. */
export function deliveryRow(d: Deliverable, tasks: OpsTask[], clients: { id: string; name: string; slug: string; logoUrl?: string | null }[], target: string | null = null): DeliveryRow {
  const today = todayISO();
  const ts = d.workOrderId ? tasks.filter((t) => t.workOrderId === d.workOrderId) : [];
  const c = clients.find((x) => x.id === d.brandId);
  return { d, client: c ? { id: c.id, name: c.name, slug: c.slug, logoUrl: c.logoUrl ?? null } : undefined, tasks: ts, done: ts.filter((t) => t.status === DONE).length, late: ts.filter((t) => t.status !== DONE && !!t.due && t.due < today).length, target };
}

/** Desdobramentos de uma entrega: as demandas por trás dela, de quem são e onde estão. */
export function DeliveryDrawer({ row, leader, days, team, draftDay, onClose, onChanged, onDay, onOwner, onDone }: {
  row: Row | null; leader: boolean; days: ReturnType<typeof weekDays>; team: { id: string; name: string }[]; draftDay: string | null;
  onClose: () => void; onChanged: () => void; onDay: (id: string, day: string) => void; onOwner: (id: string, owner: string) => void; onDone: (id: string, v: boolean) => void;
}) {
  const [task, setTask] = useState<string | null>(null);
  if (!row) return <Drawer open={false} onClose={onClose} title="" />;
  const { d, client, tasks } = row;
  const today = todayISO();
  const byStatus = WORK_STATUSES.map((s) => ({ s, list: tasks.filter((t) => t.status === s) })).filter((g) => g.list.length);
  return (
    <Drawer open={!!row} onClose={onClose} eyebrow={client?.name ?? "Entrega"} title={d.title}
      footer={<>{client && <Link to={`/workspace/cliente/${client.slug}` as never} className="e-btn ghost">Abrir cliente</Link>}{leader && <Button variant={d.doneAt ? "secondary" : "primary"} icon={d.doneAt ? "refresh" : "check"} onClick={() => onDone(d.id, !d.doneAt)}>{d.doneAt ? "Reabrir entrega" : "Marcar entregue"}</Button>}</>}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="ds-kind"><span className={`ld-kchip k-${d.kind}`}>{kindLabel(d.kind)}</span>{d.periodStart && <small className="tnum">cobre {ddmm(d.periodStart)}{d.periodEnd && d.periodEnd !== d.periodStart ? ` a ${ddmm(d.periodEnd)}` : ""}</small>}{d.cardTitle && d.cardTitle !== d.title && <small>· card “{d.cardTitle.replace(/[[\]]/g, "")}”</small>}</div>
        <div className="grid-2" style={{ gap: 10 }}>
          {leader ? <div className="e-field ds-day">
              <span className="e-field-label">Dia combinado com a liderança</span>
              <DateInput compact value={draftDay ?? d.due ?? d.cardDue ?? ""} onChange={(v) => v && onDay(d.id, v)} aria-label="Dia combinado com a liderança" />
              <div className="ds-quick" role="group" aria-label="Atalhos de dia">
                {[{ label: "Hoje", date: todayISO() }, { label: "Amanhã", date: shiftDays(todayISO(), 1) }, ...days.filter((x) => !x.off && x.date > shiftDays(todayISO(), 1)).map((x) => ({ label: new Date(`${x.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }).replace(".", ""), date: x.date }))].map((o) => (
                  <button key={o.label + o.date} type="button" className={`ds-chip${(draftDay ?? d.due ?? d.cardDue) === o.date ? " on" : ""}`} onClick={() => onDay(d.id, o.date)}>{o.label}</button>
                ))}
              </div>
            </div>
            : <div className="e-field"><span className="e-field-label">Dia combinado</span><span>{d.due ? ddmm(d.due) : d.cardDue ? `${ddmm(d.cardDue)} (prazo do card, a confirmar)` : "A acordar"}</span></div>}
          {leader ? <Select label="Responsável pela entrega" value={d.ownerId ?? ""} onChange={(v) => onOwner(d.id, v)} options={[{ value: "", label: "Sem responsável" }, ...team.map((p) => ({ value: p.id, label: p.name }))]} />
            : <div className="e-field"><span className="e-field-label">Responsável</span><span>{team.find((p) => p.id === d.ownerId)?.name ?? "—"}</span></div>}
        </div>
        {!d.due && d.cardDue && !draftDay && <span className="e-caption">Sem acordo ainda: vale o prazo do card do Workspace ({ddmm(d.cardDue)}), o mesmo que aparece na página do cliente.</span>}
        {draftDay && <span className="e-caption" role="status">Dia alterado: confirme em “Confirmar acordos” no cronograma.</span>}
        {d.workOrderId && <span className="e-caption">O dia combinado aqui vira o prazo final do card no Workspace (mesma data na página do cliente e na agenda).</span>}
        {(() => { const day = draftDay ?? d.due ?? d.cardDue ?? null; const n = day ? tasks.filter((t) => t.status !== DONE && t.due && t.due > day).length : 0; return n > 0 && !d.doneAt ? <span className="e-caption" style={{ color: "var(--warn, #b45309)", fontWeight: 600 }}>{n} demanda{n > 1 ? "s têm" : " tem"} prazo depois do dia da entrega ({ddmm(day)}): antecipe ou mude o dia.</span> : null; })()}
        {d.agreedAt && <span className="e-caption">Acordada em {new Date(d.agreedAt).toLocaleDateString("pt-BR")}{d.doneAt ? ` · entregue em ${new Date(d.doneAt).toLocaleDateString("pt-BR")}` : ""}</span>}
        <UnbookedHint tasks={tasks} />
        {tasks.length === 0 ? <EmptyState compact icon="list" title="Sem demandas ligadas" text="Esta entrega não vem de um card do Workspace (ex.: relatório, reunião)." /> : <>
          <div className="ds-sum"><span className="ld-progress"><i style={{ width: `${(row.done / tasks.length) * 100}%` }} /></span><span className="e-small"><b>{row.done}</b> de <b>{tasks.length}</b> demandas concluídas{row.late ? ` · ${row.late} atrasadas` : ""}</span></div>
          {byStatus.map((g) => (
            <div key={g.s} className="stack" style={{ gap: 6 }}>
              <span className="e-label">{g.s} · {g.list.length}</span>
              {g.list.map((t) => (
                <div key={t.id} className={`ds-task${t.status !== DONE && t.due && t.due < today ? " late" : ""}`}>
                  <button type="button" className="ds-task-main" onClick={() => setTask(t.id)}><b className="e-ellipsis">{t.title}</b><small>{t.owner ?? "sem responsável"}{t.due ? ` · prazo ${ddmm(t.due)}` : ""}</small></button>
                  {t.status !== DONE && <ReviewBookingInline planning task={t} onChanged={onChanged} />}
                  {t.owner && <Avatar name={t.owner} size="xs" />}
                  <StatusMenu task={t} onChanged={onChanged} />
                </div>
              ))}
            </div>
          ))}
        </>}
      </div>
      <TaskDrawer task={tasks.find((t) => t.id === task) ?? null} onClose={() => setTask(null)} onChanged={onChanged} />
    </Drawer>
  );
}


/** Planejamento das avaliações: quantos materiais desta entrega ainda não têm reserva. */
function UnbookedHint({ tasks }: { tasks: OpsTask[] }) {
  const n = useUnbookedCount(tasks);
  if (!n) return null;
  return <span className="e-caption ra-hint"><Icon name="calendar" size="sm" /> {n} {n === 1 ? "material precisa" : "materiais precisam"} de avaliação e ainda não {n === 1 ? "tem" : "têm"} reserva. Agende em cada um, sem esperar ficar pronto.</span>;
}
