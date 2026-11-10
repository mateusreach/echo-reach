import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Drawer } from "./overlays";
import { Button } from "./primitives";
import { Checkbox, Field, Select, Segmented, Switch, TextArea } from "./controls";
import { Icon } from "./icon";
import { listSectorsFull } from "@/lib/settings-data";
import { listPortfolio } from "@/lib/clients-data";
import { listPickable } from "@/lib/team-data";
import { loadClientOps, createOrder, applyExecTemplate } from "@/lib/client-ops-data";
import { createOpsTask } from "@/lib/ops-data";

type Kind = "demanda" | "tarefa" | "offline";
type Step = { title: string; owner: string; due: string };
const TODAY = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** Tipos de demanda e as etapas sugeridas para cada um (a pessoa edita à vontade). */
const ORDER_KINDS: { value: string; label: string; steps: string[] }[] = [
  { value: "manual", label: "Demanda avulsa", steps: [] },
  { value: "strategy", label: "Estratégia", steps: ["Diagnóstico", "Definição da estratégia", "Apresentação ao cliente"] },
  { value: "research", label: "Pesquisa", steps: ["Levantamento", "Análise", "Apresentação dos resultados"] },
  { value: "report", label: "Relatório", steps: ["Coleta de dados", "Análise", "Montagem do relatório", "Revisão e envio"] },
  { value: "campaign", label: "Campanha", steps: ["Planejamento", "Criação", "Aprovação", "Publicação"] },
  { value: "meeting_action", label: "Reunião", steps: ["Pauta", "Reunião", "Ata e próximos passos"] },
];

export function WorkComposer({ open, onClose, brandSlug, date, owner, initialKind = "demanda" }: { open: boolean; onClose: () => void; brandSlug?: string; date?: string; owner?: string; initialKind?: Kind }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [f, setF] = useState({ slug: "", title: "", due: "", time: "", owner: "", order: "", model: "", note: "", sector: "", urgency: "", review: false, orderKind: "manual" });
  const [many, setMany] = useState(false);
  const [slugs, setSlugs] = useState<string[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: open });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: open });
  const sectors = useQuery({ queryKey: ["sectors"], queryFn: listSectorsFull, enabled: open, staleTime: 60_000 });
  const ops = useQuery({ queryKey: ["client-ops", f.slug], queryFn: () => loadClientOps(f.slug), enabled: open && !!f.slug && !many });
  const active = (clients.data ?? []).filter((c) => c.modules.workspace && c.status !== "arquivado");
  // Reinicia só ao ABRIR: valores iniciais vêm das props naquele momento.
  useEffect(() => { if (open) { setKind(initialKind); setF({ slug: brandSlug ?? "", title: "", due: date ?? (initialKind === "offline" ? TODAY() : ""), time: "", owner: owner ?? "", order: "", model: "", note: "", sector: "", urgency: "", review: false, orderKind: "manual" }); setMany(false); setSlugs([]); setSteps([]); setError(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const targets = many ? slugs : f.slug ? [f.slug] : [];
  const cleanSteps = steps.filter((s) => s.title.trim());
  const save = async () => {
    if (!targets.length || !f.title.trim() || busy) return;
    setBusy(true); setError("");
    let done = 0;
    try {
      for (const slug of targets) {
        const d = !many && ops.data ? ops.data : await loadClientOps(slug);
        if (!d) continue;
        if (kind === "tarefa" || kind === "offline") {
          await createOpsTask({ brand: d.brand, title: f.title.trim(), workOrderId: many ? null : f.order || null, due: f.due || null, time: f.time || null, owner: f.owner || null, sector: kind === "offline" ? f.sector || null : null, note: f.note || null, offline: kind === "offline", requiresReview: kind === "offline" && f.review, urgency: kind === "offline" ? f.urgency || null : null });
        } else {
          // Com modelo, as etapas do modelo; as etapas escritas aqui entram junto (ou sozinhas, sem modelo).
          const template = d.templates.find((t) => t.id === f.model);
          const order = await createOrder(d, { title: f.title.trim(), due: f.due || null, kind: template ? "content_cycle" : f.orderKind });
          if (template) await applyExecTemplate(d, order, template);
          const base = template ? template.tasks.length : 0;
          for (const [i, s] of cleanSteps.entries()) await createOpsTask({ brand: d.brand, title: s.title.trim(), workOrderId: order.id, due: s.due || f.due || null, owner: s.owner || null, sector: null, order: base + i + 1 });
        }
        done++;
      }
      const label = kind === "demanda" ? "Demanda criada" : kind === "offline" ? "Demanda offline criada" : "Tarefa criada";
      toast.success(targets.length > 1 ? `${label} para ${done} clientes` : label, kind === "demanda" && cleanSteps.length ? { description: `${cleanSteps.length} ${cleanSteps.length === 1 ? "etapa criada" : "etapas criadas"} dentro da demanda.` } : kind === "offline" ? { description: `Aparece no Hoje em ${f.due ? f.due.split("-").reverse().slice(0, 2).join("/") : "sem prazo"}, em Demandas e na página do cliente.` } : undefined);
      onClose();
    } catch (e) {
      setError(`${done ? `Criado para ${done} de ${targets.length} clientes. ` : ""}${e instanceof Error ? e.message : "Não foi possível salvar. Tente novamente."}`);
    } finally {
      for (const key of ["ops-tasks", "work-orders", "client-ops", "ops-fronts", "portfolio", "echo-home", "team", "deliverables", "deliverables-range"]) void qc.invalidateQueries({ queryKey: [key] });
      setBusy(false);
    }
  };
  const label = kind === "demanda" ? "demanda" : kind === "offline" ? "demanda offline" : "tarefa";
  const names = (people.data ?? []).map((p) => p.name);
  const canSave = targets.length > 0 && !!f.title.trim() && (many || !!ops.data) && !(kind === "demanda" && !!f.model && !f.due) && !(kind === "offline" && !f.due);
  return <Drawer open={open} onClose={() => !busy && onClose()} eyebrow="Workspace" title={`Nova ${label}`} footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>Cancelar</Button><Button icon="check" loading={busy} disabled={!canSave} onClick={save}>{targets.length > 1 ? `Criar para ${targets.length} clientes` : `Criar ${label}`}</Button></>}>
    <Segmented label="O que criar" value={kind} onChange={(k) => { setKind(k); if (k === "offline" && !f.due) setF((x) => ({ ...x, due: TODAY() })); }} items={[{ value: "demanda", label: "Demanda / entrega" }, { value: "tarefa", label: "Tarefa / etapa" }, { value: "offline", label: "Demanda offline" }]} />
    <p className="e-small">{kind === "demanda" ? "Uma entrega contratada ou extra (estratégia, pesquisa, relatório, campanha…). Monte as etapas aqui mesmo ou aplique um modelo." : kind === "offline" ? "O que surge fora do planejamento (pedido por WhatsApp, ligação, gravação, ajuste rápido). É uma tarefa completa: tem responsável, prazo, material e pode ir para avaliação. Aparece no Hoje no dia do vencimento, em Demandas e na página do cliente." : "Uma etapa executável, vinculada a uma demanda ou avulsa."}</p>

    {!brandSlug && <Switch label="Criar para vários clientes de uma vez" checked={many} onChange={(v) => { setMany(v); if (v && f.slug && !slugs.length) setSlugs([f.slug]); }} />}
    {many ? (
      <div className="e-field">
        <span className="e-field-label">Clientes <small className="e-caption">· {slugs.length} de {active.length}</small></span>
        <div className="e-row" style={{ gap: 10 }}>
          <button type="button" className="e-link" onClick={() => setSlugs(active.map((c) => c.slug))}>Todos</button>
          <button type="button" className="e-link" onClick={() => setSlugs([])}>Nenhum</button>
        </div>
        <div className="wc-clients">{active.map((c) => <Checkbox key={c.slug} checked={slugs.includes(c.slug)} onChange={(v) => setSlugs(v ? [...slugs, c.slug] : slugs.filter((x) => x !== c.slug))} label={c.name} />)}</div>
      </div>
    ) : <Select label="Cliente" value={f.slug} onChange={(slug) => setF((f) => ({ ...f, slug, order: "", model: "" }))} options={active.map((c) => ({ value: c.slug, label: c.name }))} />}

    <Field label="Título" value={f.title} onChange={(e) => setF((f) => ({ ...f, title: e.target.value }))} autoFocus placeholder={kind === "offline" ? "Ex.: Confirmar gravação com o cliente" : kind === "demanda" ? "Ex.: Relatório de resultados de novembro" : undefined} />

    {kind === "demanda" ? <>
      <div className="grid-2" style={{ gap: 10 }}>
        <Select label="Tipo" value={f.orderKind} onChange={(orderKind) => setF((x) => ({ ...x, orderKind }))} options={ORDER_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
        <Field label="Data de entrega" type="date" value={f.due} onChange={(e) => setF((f) => ({ ...f, due: e.target.value }))} />
      </div>
      {!many && <Select label="Modelo de execução (opcional)" value={f.model} onChange={(model) => setF((f) => ({ ...f, model }))} options={[{ value: "", label: "Sem modelo: monto as etapas abaixo" }, ...(ops.data?.templates ?? []).map((t) => ({ value: t.id, label: `${t.name} · ${t.tasks.length} etapas` }))]} />}
      <div className="e-field">
        <span className="e-field-label">Etapas desta demanda{f.model ? " (além das do modelo)" : ""}</span>
        <div className="wc-steps">
          {steps.map((s, i) => (
            <div key={i} className="wc-step">
              <span className="wc-n tnum">{i + 1}</span>
              <input className="e-input" placeholder="Nome da etapa" value={s.title} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} aria-label={`Etapa ${i + 1}`} />
              <Select aria-label={`Responsável da etapa ${i + 1}`} value={s.owner} onChange={(v) => setSteps(steps.map((x, j) => (j === i ? { ...x, owner: v } : x)))} options={[{ value: "", label: "Sem responsável" }, ...names.map((n) => ({ value: n, label: n }))]} />
              <input className="e-input" type="date" value={s.due} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))} aria-label={`Prazo da etapa ${i + 1}`} />
              <span className="wc-step-tools">
                <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => setSteps(steps.map((x, j) => (j === i - 1 ? steps[i] : j === i ? steps[i - 1] : x)))}><Icon name="chevUp" size="sm" /></button>
                <button type="button" aria-label="Remover etapa" onClick={() => setSteps(steps.filter((_, j) => j !== i))}><Icon name="x" size="sm" /></button>
              </span>
            </div>
          ))}
        </div>
        <div className="e-row wrap" style={{ gap: 8 }}>
          <Button size="sm" variant="secondary" icon="plus" onClick={() => setSteps([...steps, { title: "", owner: "", due: f.due }])}>Adicionar etapa</Button>
          {(ORDER_KINDS.find((k) => k.value === f.orderKind)?.steps.length ?? 0) > 0 && <Button size="sm" variant="ghost" icon="sparkle" onClick={() => setSteps([...steps, ...ORDER_KINDS.find((k) => k.value === f.orderKind)!.steps.map((title) => ({ title, owner: "", due: f.due }))])}>Sugerir etapas de {ORDER_KINDS.find((k) => k.value === f.orderKind)!.label.toLowerCase()}</Button>}
        </div>
        <small className="e-caption">Cada etapa vira uma tarefa dentro da demanda, com responsável e prazo; depois dá para editar tudo na página do cliente.</small>
      </div>
    </> : <>
      {!many && <Select label={kind === "offline" ? "Ligada a uma demanda (opcional)" : "Demanda"} value={f.order} onChange={(order) => setF((f) => ({ ...f, order }))} options={[{ value: "", label: kind === "offline" ? "Não está ligada a uma demanda" : "Tarefa avulsa" }, ...(ops.data?.orders ?? []).map((o) => ({ value: o.id, label: o.title }))]} />}
      <Select label="Responsável" value={f.owner} onChange={(owner) => setF((f) => ({ ...f, owner }))} options={[{ value: "", label: "Atribuir depois" }, ...names.map((n) => ({ value: n, label: n }))]} />
      {kind === "offline" && <div className="grid-2" style={{ gap: 10 }}>
        <Select label="Setor" value={f.sector} onChange={(sector) => setF((f) => ({ ...f, sector }))} options={[{ value: "", label: "Sem setor" }, ...(sectors.data ?? []).map((s) => ({ value: s.name, label: s.name }))]} />
        <Select label="Urgência" value={f.urgency} onChange={(urgency) => setF((f) => ({ ...f, urgency }))} options={[{ value: "", label: "Normal" }, { value: "alta", label: "Alta" }, { value: "urgente", label: "Urgente" }]} />
      </div>}
      <TextArea label={kind === "offline" ? "O que precisa ser feito" : "Observações"} value={f.note} onChange={(e) => setF((f) => ({ ...f, note: e.target.value }))} />
      {kind === "offline" && <Switch label="Precisa de avaliação interna antes de concluir" checked={f.review} onChange={(review) => setF((f) => ({ ...f, review }))} />}
      <div className="e-row" style={{ gap: 10, alignItems: "flex-start" }}>
        <div className="e-grow"><Field label={kind === "offline" ? "Vencimento (pode ser qualquer dia)" : "Prazo da tarefa"} type="date" value={f.due} onChange={(e) => setF((f) => ({ ...f, due: e.target.value }))} /></div>
        <div style={{ width: 140 }}><Field label="Hora" type="time" optional value={f.time} onChange={(e) => setF((f) => ({ ...f, time: e.target.value }))} /></div>
      </div>
    </>}
    {(error || clients.isError || ops.isError || people.isError) && <p role="alert" className="e-help error">{error || "Não foi possível carregar os dados. Feche e tente novamente."}</p>}
  </Drawer>;
}
