import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Drawer } from "./overlays";
import { Button } from "./primitives";
import { Field, Select, Segmented, TextArea } from "./controls";
import { listPortfolio } from "@/lib/clients-data";
import { listPickable } from "@/lib/team-data";
import { loadClientOps, createOrder, applyExecTemplate } from "@/lib/client-ops-data";
import { createOpsTask } from "@/lib/ops-data";

export function WorkComposer({ open, onClose, brandSlug, date, owner, initialKind = "demanda" }: { open: boolean; onClose: () => void; brandSlug?: string; date?: string; owner?: string; initialKind?: "demanda" | "tarefa" }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState(initialKind);
  const [f, setF] = useState({ slug: "", title: "", due: "", time: "", owner: "", order: "", model: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: open });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: open });
  const ops = useQuery({ queryKey: ["client-ops", f.slug], queryFn: () => loadClientOps(f.slug), enabled: open && !!f.slug });
  // Reinicia só ao ABRIR: valores iniciais vêm das props naquele momento. Se as
  // props mudarem com o painel aberto (dados recarregando), nada do que a pessoa
  // digitou é apagado.
  useEffect(() => { if (open) { setKind(initialKind); setF({ slug: brandSlug ?? "", title: "", due: date ?? "", time: "", owner: owner ?? "", order: "", model: "", note: "" }); setError(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!ops.data || !f.title.trim() || busy) return;
    setBusy(true); setError("");
    let orderCreated = false;
    try {
      const d = ops.data;
      if (kind === "tarefa") await createOpsTask({ brand: d.brand, title: f.title.trim(), workOrderId: f.order || null, due: f.due || null, time: f.time || null, owner: f.owner || null, sector: null, note: f.note || null });
      else {
        // Com modelo, é uma pauta de conteúdo; sem modelo, uma demanda avulsa.
        const template = d.templates.find((t) => t.id === f.model);
        const order = await createOrder(d, { title: f.title.trim(), due: f.due || null, kind: template ? "content_cycle" : "manual" });
        orderCreated = true;
        if (template) await applyExecTemplate(d, order, template);
      }
      toast.success(kind === "demanda" ? "Demanda criada" : "Tarefa criada");
      onClose();
    } catch (e) {
      if (orderCreated) { toast.warning("Demanda criada; o modelo não foi aplicado", { description: "Abra a demanda no cliente para aplicar as etapas." }); onClose(); }
      else setError(e instanceof Error ? e.message : "Não foi possível salvar. Tente novamente.");
    } finally {
      for (const key of ["ops-tasks", "work-orders", "client-ops", "ops-fronts", "portfolio", "echo-home", "team"]) void qc.invalidateQueries({ queryKey: [key] });
      setBusy(false);
    }
  };
  return <Drawer open={open} onClose={() => !busy && onClose()} eyebrow="Workspace" title={kind === "demanda" ? "Nova demanda" : "Nova tarefa"} footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>Cancelar</Button><Button icon="check" loading={busy} disabled={!ops.data || !f.title.trim() || (kind === "demanda" && !!f.model && !f.due)} onClick={save}>Criar {kind}</Button></>}>
    <Segmented label="O que criar" value={kind} onChange={setKind} items={[{ value: "demanda", label: "Demanda / entrega" }, { value: "tarefa", label: "Tarefa / etapa" }]} />
    <p className="e-small">{kind === "demanda" ? "Uma entrega contratada ou extra. Aplique um modelo para organizar suas etapas." : "Uma etapa executável, vinculada a uma demanda ou avulsa."}</p>
    <Select label="Cliente" value={f.slug} onChange={(slug) => setF((f) => ({ ...f, slug, order: "", model: "" }))} options={(clients.data ?? []).map((c) => ({ value: c.slug, label: c.name }))} />
    <Field label="Título" value={f.title} onChange={(e) => setF((f) => ({ ...f, title: e.target.value }))} autoFocus />
    {kind === "demanda" ? <Select label="Modelo de execução" value={f.model} onChange={(model) => setF((f) => ({ ...f, model }))} options={[{ value: "", label: "Definir etapas depois" }, ...(ops.data?.templates ?? []).map((t) => ({ value: t.id, label: `${t.name} · ${t.tasks.length} etapas` }))]} /> : <><Select label="Demanda" value={f.order} onChange={(order) => setF((f) => ({ ...f, order }))} options={[{ value: "", label: "Tarefa avulsa" }, ...(ops.data?.orders ?? []).map((o) => ({ value: o.id, label: o.title }))]} /><Select label="Responsável" value={f.owner} onChange={(owner) => setF((f) => ({ ...f, owner }))} options={[{ value: "", label: "Atribuir depois" }, ...(people.data ?? []).map((p) => ({ value: p.name, label: p.name }))]} /><TextArea label="Observações" value={f.note} onChange={(e) => setF((f) => ({ ...f, note: e.target.value }))} /></>}
    {kind === "demanda"
      ? <Field label="Data de entrega / publicação" type="date" value={f.due} onChange={(e) => setF((f) => ({ ...f, due: e.target.value }))} help={f.model ? "As etapas serão programadas com a antecedência definida no modelo e no cliente." : undefined} />
      : <div className="e-row" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="e-grow"><Field label="Prazo da tarefa" type="date" value={f.due} onChange={(e) => setF((f) => ({ ...f, due: e.target.value }))} /></div>
          <div style={{ width: 140 }}><Field label="Hora" type="time" optional value={f.time} onChange={(e) => setF((f) => ({ ...f, time: e.target.value }))} /></div>
        </div>}
    {(error || clients.isError || ops.isError || people.isError) && <p role="alert" className="e-help error">{error || "Não foi possível carregar os dados. Feche e tente novamente."}</p>}
  </Drawer>;
}
