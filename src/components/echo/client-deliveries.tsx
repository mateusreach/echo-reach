// ---------------------------------------------------------------------------
// Echo · Entregas do mês na página do cliente
// O que foi acordado com a liderança para este cliente: dia, responsável e situação.
// ---------------------------------------------------------------------------
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button } from "./primitives";
import { Icon } from "./icon";
import { deliveryDay, listDeliverablesForRange } from "@/lib/leadership-data";
import { kindLabel, kindOrder } from "@/lib/leadership-plan";
import { listPickable } from "@/lib/team-data";

const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : null);

export function ClientDeliveries({ brandId }: { brandId: string }) {
  const [month, setMonth] = useState(() => `${new Date().toLocaleDateString("en-CA").slice(0, 7)}-01`);
  const monthEnd = (() => { const d = new Date(`${month}T12:00:00`); d.setMonth(d.getMonth() + 1); d.setDate(0); return d.toLocaleDateString("en-CA"); })();
  // O mês e o que é entregue nele (ex.: o planejamento do mês seguinte), como na Liderança.
  const q = useQuery({ queryKey: ["deliverables", month, "range"], queryFn: () => listDeliverablesForRange(month, monthEnd), retry: 0 });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  if (q.isError) return null;
  const items = (q.data ?? []).filter((d) => d.brandId === brandId && (d.month === month || (deliveryDay(d) ?? "").slice(0, 7) === month.slice(0, 7))).sort((a, b) => (deliveryDay(a) ?? "9").localeCompare(deliveryDay(b) ?? "9") || kindOrder(a.kind) - kindOrder(b.kind) || a.position - b.position);
  const today = new Date().toLocaleDateString("en-CA");
  const done = items.filter((d) => d.doneAt).length;
  const shift = (n: number) => { const d = new Date(`${month}T12:00:00`); d.setMonth(d.getMonth() + n); setMonth(`${d.toLocaleDateString("en-CA").slice(0, 7)}-01`); };
  const label = new Date(`${month}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return (
    <section className="cd-deliveries e-glass" aria-labelledby="cd-del-title">
      <header>
        <h2 id="cd-del-title" className="e-h4" style={{ margin: 0 }}>Entregas de {label}</h2>
        <span className="e-row" style={{ gap: 2 }}><Button size="sm" variant="ghost" icon="chevLeft" aria-label="Mês anterior" onClick={() => shift(-1)} /><Button size="sm" variant="ghost" icon="chevRight" aria-label="Próximo mês" onClick={() => shift(1)} /></span>
        {items.length > 0 && <span className="e-small" style={{ marginLeft: "auto" }}><b className="tnum">{done}</b> de <b className="tnum">{items.length}</b> entregues</span>}
      </header>
      {items.length > 0 && <span className="ld-progress" aria-hidden="true"><i style={{ width: `${(done / items.length) * 100}%` }} /></span>}
      {items.length === 0 ? <p className="e-caption" style={{ margin: 0 }}>A liderança ainda não definiu as entregas deste mês. <Link to="/workspace/lideranca" className="e-link">Abrir Liderança</Link></p> : (
        <ol className="cd-del-list">
          {items.map((d) => {
            const day = deliveryDay(d);
            const late = !d.doneAt && !!day && day < today;
            return (
              <li key={d.id} className={d.doneAt ? "done" : late ? "late" : ""}>
                <span className="cd-del-day tnum">{ddmm(day) ?? "—"}</span>
                <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}><span className={`ld-kchip k-${d.kind}`} style={{ marginRight: 6 }}>{kindLabel(d.kind)}</span>{d.title}</b><small className="e-caption">{d.periodStart ? `${ddmm(d.periodStart)}–${ddmm(d.periodEnd)} · ` : ""}{people.data?.find((p) => p.id === d.ownerId)?.name ?? "sem responsável"}{d.agreedAt ? " · acordada com a liderança" : d.due ? " · a acordar" : d.cardDue ? " · prazo do card, a confirmar" : " · a acordar"}</small></span>
                {d.doneAt ? <Badge tone="done" icon="check">Entregue {ddmm(d.doneAt.slice(0, 10))}</Badge> : late ? <Badge tone="late">Atrasada</Badge> : <Badge tone="glass">{day ? "No prazo" : "Sem dia"}</Badge>}
              </li>
            );
          })}
        </ol>
      )}
      <Link to="/workspace/lideranca" search={{ aba: "semana" } as never} className="e-link" style={{ justifySelf: "start" }}><Icon name="calendar" size="sm" /> Cronograma da liderança</Link>
    </section>
  );
}
