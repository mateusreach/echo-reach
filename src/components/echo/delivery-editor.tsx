// ---------------------------------------------------------------------------
// Echo · Editor de entrega (demanda)
// Um só editor para a entrega e suas etapas, usado na operação do cliente e na
// lista de Demandas: ajustar nome, responsável e prazo, mudar a ordem pelo número,
// acrescentar etapas novas, apagar uma ou todas. Nada é gravado até "Salvar".
// ---------------------------------------------------------------------------
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Field, Select } from "./controls";
import { Drawer, Modal } from "./overlays";
import { WORK_ORDER_KINDS } from "@/lib/work-orders";
import { patchTask } from "@/lib/ops-data";
import { listPickable } from "@/lib/team-data";
import { createStep, deleteSteps, loadClientOps, reorderSteps, updateOrder, type ClientOps, type Order } from "@/lib/client-ops-data";

type Step = { key: string; id: string | null; title: string; owner: string; due: string; status: string; base: { title: string; owner: string; due: string } | null };

const blank = (): Step => ({ key: `n${Date.now()}${Math.random().toString(36).slice(2, 6)}`, id: null, title: "", owner: "", due: "", status: "Parada", base: null });

/** Editor com os dados já carregados (operação do cliente). */
export function DeliveryEditor({ d, order, onClose, onDone }: { d: ClientOps | null; order: Order | null; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: !!order, staleTime: 60_000 });
  const [f, setF] = useState({ title: "", due: "", kind: "manual", start: "", end: "" });
  const [steps, setSteps] = useState<Step[]>([]);
  const [removed, setRemoved] = useState<Step[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!order) return;
    setF({ title: order.title, due: order.due ?? "", kind: order.kind, start: order.periodStart ?? "", end: order.periodEnd ?? "" });
    setSteps(order.tasks.map((t) => { const base = { title: t.title, owner: t.owner ?? "", due: t.due ?? "" }; return { key: t.id, id: t.id, ...base, status: t.status, base }; }));
    setRemoved([]); setNewTitle("");
  }, [order?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key: string, patch: Partial<Step>) => setSteps((list) => list.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const move = (from: number, to: number) => setSteps((list) => {
    if (to < 0 || to >= list.length || from === to) return list;
    const next = [...list]; const [x] = next.splice(from, 1); next.splice(to, 0, x); return next;
  });
  const remove = (x: Step) => { setSteps((list) => list.filter((y) => y.key !== x.key)); if (x.id) setRemoved((r) => [...r, x]); };
  const add = () => { const t = newTitle.trim(); if (!t) return; setSteps((list) => [...list, { ...blank(), title: t }]); setNewTitle(""); };
  const owners = [...new Set([...(people.data ?? []).map((p) => p.name), ...steps.map((s) => s.owner).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const changed = !!order && (removed.length > 0 || steps.some((s) => !s.id || !s.base || s.title !== s.base.title || s.owner !== s.base.owner || s.due !== s.base.due)
    || steps.filter((s) => s.id).map((s) => s.id).join() !== order.tasks.filter((t) => !removed.some((r) => r.id === t.id)).map((t) => t.id).join());

  const refresh = () => { for (const k of ["client-ops", "ops-tasks", "work-orders", "echo-home"]) void qc.invalidateQueries({ queryKey: [k] }); onDone(); };

  const save = async () => {
    if (!order || !d || !f.title.trim()) return;
    if (steps.some((x) => !x.title.trim())) { toast.error("Toda etapa precisa de um nome."); return; }
    setBusy(true);
    try {
      await updateOrder(d, order.id, { title: f.title.trim(), due: f.due || null, kind: f.kind, periodStart: f.start || null, periodEnd: f.end || null });
      if (removed.length) await deleteSteps(removed.map((x) => x.id!));
      const ids: string[] = [];
      for (const [i, x] of steps.entries()) {
        if (!x.id) {
          ids.push(await createStep(d, order, { title: x.title.trim(), owner: x.owner || null, due: x.due || null }, i + 1));
          continue;
        }
        const b = x.base!;
        const patch: Parameters<typeof patchTask>[1] = {};
        if (x.title.trim() !== b.title) patch.title = x.title.trim();
        if (x.owner !== b.owner) patch.owner = x.owner || null;
        if (x.due !== b.due) patch.due = x.due || null;
        if (Object.keys(patch).length) await patchTask(x.id, patch);
        ids.push(x.id);
      }
      // A numeração é sempre gravada: a ordem fica fixa, independentemente das datas.
      await reorderSteps(ids);
      const created = steps.filter((x) => !x.id).length;
      toast.success("Entrega atualizada", { description: [`${steps.length} etapa(s)`, created ? `${created} nova(s)` : "", removed.length ? `${removed.length} apagada(s)` : ""].filter(Boolean).join(" · ") });
      refresh(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };

  const clearAll = async () => {
    if (!order) return;
    setBusy(true);
    try {
      await deleteSteps(order.tasks.map((t) => t.id));
      toast.success("Etapas apagadas", { description: `${order.tasks.length} etapa(s). A entrega continua.` });
      setClearing(false); refresh(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível apagar."); } finally { setBusy(false); }
  };

  return (
    <>
      <Drawer open={!!order} onClose={() => !busy && onClose()} eyebrow={d ? `Editar entrega · ${d.brand.name}` : "Editar entrega"} title={order?.title ?? "Entrega"}
        footer={<>
          {order && order.tasks.length > 0 && <Button variant="ghost" icon="trash" disabled={busy} onClick={() => setClearing(true)}>Limpar tudo</Button>}
          <span style={{ flex: 1 }} />
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button icon="check" loading={busy} disabled={!f.title.trim()} onClick={save}>Salvar</Button>
        </>}>
        <Field label="Título" value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} />
        <div className="e-row wrap" style={{ gap: 10 }}>
          <div className="e-grow" style={{ minWidth: 180 }}><Select label="Tipo" value={f.kind} onChange={(kind) => setF((x) => ({ ...x, kind }))} options={Object.entries(WORK_ORDER_KINDS).map(([value, label]) => ({ value, label }))} /></div>
          <div className="e-grow" style={{ minWidth: 160 }}><Field label="Prazo final" type="date" value={f.due} onChange={(e) => setF((x) => ({ ...x, due: e.target.value }))} /></div>
        </div>
        <div className="e-row wrap" style={{ gap: 10 }}>
          <div className="e-grow" style={{ minWidth: 160 }}><Field label="Início do período" type="date" optional value={f.start} onChange={(e) => setF((x) => ({ ...x, start: e.target.value }))} /></div>
          <div className="e-grow" style={{ minWidth: 160 }}><Field label="Fim do período" type="date" optional value={f.end} onChange={(e) => setF((x) => ({ ...x, end: e.target.value }))} /></div>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <div className="e-row between" style={{ gap: 8 }}>
            <span className="e-label">Etapas · {steps.length}</span>
            {changed && <Badge tone="review">Alterações não salvas</Badge>}
          </div>
          <p className="e-caption" style={{ margin: 0 }}>A ordem segue o número. Mudar a data não muda a posição.</p>
          {steps.length === 0 && <span className="e-caption">Nenhuma etapa. Acrescente abaixo ou aplique um modelo na operação do cliente.</span>}
          <ol className="step-edit">
            {steps.map((x, i) => (
              <li key={x.key} className={x.status === "Concluído" ? "done" : ""}>
                <input className="e-input sm step-edit-n tnum" type="number" min={1} max={steps.length} value={i + 1} aria-label={`Posição de ${x.title || "nova etapa"}`}
                  onChange={(e) => { const v = Number(e.target.value); if (v >= 1 && v <= steps.length) move(i, v - 1); }} />
                <div className="step-edit-fields">
                  <input className="e-input sm" value={x.title} placeholder="Nome da etapa" aria-label={`Nome da etapa ${i + 1}`} onChange={(e) => set(x.key, { title: e.target.value })} />
                  <div className="step-edit-meta">
                    <select className="e-input sm" value={x.owner} aria-label={`Responsável pela etapa ${i + 1}`} onChange={(e) => set(x.key, { owner: e.target.value })}>
                      <option value="">Sem responsável</option>
                      {owners.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                    <input className="e-input sm tnum" type="date" value={x.due} aria-label={`Prazo da etapa ${i + 1}`} onChange={(e) => set(x.key, { due: e.target.value })} />
                    {!x.id && <Badge tone="glass">Nova</Badge>}
                    {x.status === "Concluído" && <Badge tone="done">Concluída</Badge>}
                  </div>
                </div>
                <div className="step-edit-actions">
                  <Button size="sm" variant="ghost" icon="chevUp" aria-label="Subir" disabled={i === 0} onClick={() => move(i, i - 1)} />
                  <Button size="sm" variant="ghost" icon="chevDown" aria-label="Descer" disabled={i === steps.length - 1} onClick={() => move(i, i + 1)} />
                  <Button size="sm" variant="ghost" icon="trash" aria-label={`Apagar ${x.title || "etapa"}`} onClick={() => remove(x)} />
                </div>
              </li>
            ))}
          </ol>
          <form className="e-row" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); add(); }}>
            <input className="e-input sm e-grow" value={newTitle} placeholder="Nova etapa (ex.: Revisão final)" aria-label="Nome da nova etapa" onChange={(e) => setNewTitle(e.target.value)} />
            <Button size="sm" variant="secondary" icon="plus" type="submit" disabled={!newTitle.trim()}>Acrescentar</Button>
          </form>
          {removed.length > 0 && <div className="e-row wrap" style={{ gap: 6, alignItems: "center" }}>
            <span className="e-caption">Vão ser apagadas ao salvar: {removed.map((x) => x.title).join(", ")}</span>
            <Button size="sm" variant="ghost" icon="history" onClick={() => { setSteps((list) => [...list, ...removed]); setRemoved([]); }}>Desfazer</Button>
          </div>}
        </div>
        {d && <Link to={`/workspace/cliente/${d.brand.slug}` as never} className="e-link">Abrir a operação de {d.brand.name}</Link>}
      </Drawer>
      <Modal open={clearing} onClose={() => !busy && setClearing(false)} icon="trash" tone="danger" title="Apagar todas as etapas desta entrega?" sub={order?.title}
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setClearing(false)}>Manter</Button><Button variant="danger" loading={busy} onClick={clearAll}>Apagar {order?.tasks.length ?? 0} etapa(s)</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>Todas as etapas, responsáveis, prazos e anotações saem desta entrega. A entrega continua. Essa ação não pode ser desfeita.</p>
      </Modal>
    </>
  );
}

/** Abre o editor a partir da lista de Demandas: carrega a operação do cliente e encontra a entrega. */
export function DeliveryEditorLoader({ brandSlug, orderId, onClose }: { brandSlug: string | null; orderId: string | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ["client-ops", brandSlug], queryFn: () => loadClientOps(brandSlug!), enabled: !!brandSlug && !!orderId });
  const order = q.data?.orders.find((o) => o.id === orderId) ?? null;
  if (orderId && (q.isLoading || q.isError || (q.data && !order))) {
    return (
      <Drawer open onClose={onClose} eyebrow="Editar entrega" title="Entrega">
        {q.isLoading ? <Skeleton h={320} r={20} /> : <EmptyState kind="error" title={q.isError ? "Não foi possível carregar a entrega" : "Entrega não encontrada"} actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>} />}
      </Drawer>
    );
  }
  return <DeliveryEditor d={q.data ?? null} order={orderId ? order : null} onClose={onClose} onDone={() => q.refetch()} />;
}
