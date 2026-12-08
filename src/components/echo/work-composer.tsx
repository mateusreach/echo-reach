import { useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Drawer } from "./overlays";
import { Button } from "./primitives";
import { Checkbox, DateInput, Field, normalizeText, Select, Segmented, Switch, TextArea } from "./controls";
import { Icon } from "./icon";
import { listSectorsFull } from "@/lib/settings-data";
import { listPortfolio } from "@/lib/clients-data";
import { listPickable } from "@/lib/team-data";
import { loadClientOps, createOrder, applyExecTemplate, findRecentTwin, type ClientOps } from "@/lib/client-ops-data";
import { createOpsTask } from "@/lib/ops-data";

type Kind = "demanda" | "tarefa" | "offline";
type Step = { title: string; owner: string; due: string };
/** Resultado de cada cliente num lote: criado agora, já existia (não duplica), falhou (pode repetir) ou em andamento. */
type Outcome = { state: "running" | "ok" | "exists" | "error"; message?: string };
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
/** Em lote, o modelo é escolhido pelo nome: cada cliente usa o modelo dele com esse nome (e os responsáveis dele). */
const templateByName = (d: ClientOps | undefined, name: string) => (name ? d?.templates.find((t) => normalizeText(t.name) === normalizeText(name)) : undefined);

export function WorkComposer({ open, onClose, brandSlug, date, owner, initialKind = "demanda", initialMany = false }: { open: boolean; onClose: () => void; brandSlug?: string; date?: string; owner?: string; initialKind?: Kind; initialMany?: boolean }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [f, setF] = useState({ slug: "", title: "", due: "", time: "", owner: "", order: "", model: "", modelName: "", note: "", sector: "", urgency: "", review: false, orderKind: "manual" });
  const [many, setMany] = useState(false);
  const [slugs, setSlugs] = useState<string[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [results, setResults] = useState<Record<string, Outcome>>({});
  const running = useRef(false);
  const [batchSize, setBatchSize] = useState(0);
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, enabled: open });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: open });
  const sectors = useQuery({ queryKey: ["sectors"], queryFn: listSectorsFull, enabled: open, staleTime: 60_000 });
  const ops = useQuery({ queryKey: ["client-ops", f.slug], queryFn: () => loadClientOps(f.slug), enabled: open && !!f.slug && !many });
  const active = useMemo(() => (clients.data ?? []).filter((c) => c.modules.workspace && c.status !== "arquivado").sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [clients.data]);
  // Em lote, os dados de cada cliente escolhido (modelos e responsáveis dele) só carregam na revisão de demandas.
  const needBatchOps = open && many && kind === "demanda" && slugs.length > 0;
  const batchOps = useQueries({ queries: slugs.map((slug) => ({ queryKey: ["client-ops", slug], queryFn: () => loadClientOps(slug), enabled: needBatchOps, staleTime: 60_000 })) });
  const opsOf = (slug: string) => batchOps[slugs.indexOf(slug)]?.data ?? undefined;
  // Reinicia só ao ABRIR: valores iniciais vêm das props naquele momento.
  useEffect(() => { if (open) { setKind(initialKind); setF({ slug: brandSlug ?? "", title: "", due: date ?? (initialKind === "offline" ? TODAY() : ""), time: "", owner: owner ?? "", order: "", model: "", modelName: "", note: "", sector: "", urgency: "", review: false, orderKind: "manual" }); setMany(!brandSlug && initialMany); setSlugs([]); setSteps([]); setError(""); setReviewing(false); setResults({}); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mudou o conteúdo depois de um lote parcial: o que já foi criado continua registrado, mas a revisão volta.
  const targets = many ? slugs : f.slug ? [f.slug] : [];
  const cleanSteps = steps.filter((s) => s.title.trim());
  const nameOf = (slug: string) => active.find((c) => c.slug === slug)?.name ?? slug;
  const pending = targets.filter((s) => results[s]?.state !== "ok" && results[s]?.state !== "exists");
  const failed = targets.filter((s) => results[s]?.state === "error");
  const finished = Object.keys(results).length > 0 && pending.length === 0;

  /** Cria para um cliente. Em lote, confere antes se já existe igual (evita duplicar por clique repetido ou recarga). */
  const createFor = async (slug: string): Promise<Outcome> => {
    const d = !many && ops.data ? ops.data : opsOf(slug) ?? await qc.fetchQuery({ queryKey: ["client-ops", slug], queryFn: () => loadClientOps(slug) });
    if (!d) return { state: "error", message: "Cliente não encontrado ou sem acesso." };
    const title = f.title.trim();
    if (kind === "tarefa" || kind === "offline") {
      if (many && await findRecentTwin(d.brand.id, "task", title, f.due || null)) return { state: "exists", message: "Já existia uma igual: não foi criada de novo." };
      await createOpsTask({ brand: d.brand, title, workOrderId: many ? null : f.order || null, due: f.due || null, time: f.time || null, owner: f.owner || null, sector: kind === "offline" ? f.sector || null : null, note: f.note || null, offline: kind === "offline", requiresReview: kind === "offline" && f.review, urgency: kind === "offline" ? f.urgency || null : null });
      return { state: "ok" };
    }
    if (many && await findRecentTwin(d.brand.id, "order", title, f.due || null)) return { state: "exists", message: "Já existia uma igual: não foi criada de novo." };
    // Com modelo, as etapas do modelo do próprio cliente (com os responsáveis dele); as escritas aqui entram junto.
    const template = many ? templateByName(d, f.modelName) : d.templates.find((t) => t.id === f.model);
    const order = await createOrder(d, { title, due: f.due || null, kind: template ? "content_cycle" : f.orderKind });
    try {
      if (template) await applyExecTemplate(d, order, template);
      const base = template ? template.tasks.length : 0;
      for (const [i, s] of cleanSteps.entries()) await createOpsTask({ brand: d.brand, title: s.title.trim(), workOrderId: order.id, due: s.due || f.due || null, owner: s.owner || null, sector: null, order: base + i + 1 });
    } catch (e) {
      // A demanda foi criada; faltaram etapas. Repetir não cria outra demanda (ela já existe), então avisamos.
      return { state: "exists", message: `Demanda criada, mas faltaram etapas: ${e instanceof Error ? e.message : "erro ao salvar"}. Complete na página do cliente.` };
    }
    return { state: "ok" };
  };

  const save = async () => {
    if (!targets.length || !f.title.trim() || busy || running.current) return;
    running.current = true; setBusy(true); setError("");
    const todo = pending;
    try {
      if (!many) {
        await createFor(todo[0]);
        const label = kind === "demanda" ? "Demanda criada" : kind === "offline" ? "Demanda offline criada" : "Tarefa criada";
        toast.success(label, kind === "demanda" && cleanSteps.length ? { description: `${cleanSteps.length} ${cleanSteps.length === 1 ? "etapa criada" : "etapas criadas"} dentro da demanda.` } : kind === "offline" ? { description: `Aparece no Hoje em ${f.due ? f.due.split("-").reverse().slice(0, 2).join("/") : "sem prazo"}, em Demandas e na página do cliente.` } : undefined);
        onClose();
        return;
      }
      // Lote: três clientes por vez; cada resultado aparece assim que termina (a tela continua respondendo).
      setBatchSize(todo.length);
      setResults((r) => ({ ...r, ...Object.fromEntries(todo.map((s) => [s, { state: "running" as const }])) }));
      const queue = [...todo];
      const out: Record<string, Outcome> = {};
      const worker = async () => {
        for (let slug = queue.shift(); slug; slug = queue.shift()) {
          let o: Outcome;
          try { o = await createFor(slug); } catch (e) { o = { state: "error", message: e instanceof Error ? e.message : "Não foi possível salvar." }; }
          out[slug] = o;
          setResults((r) => ({ ...r, [slug!]: o }));
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      const ok = Object.values(out).filter((o) => o.state === "ok").length;
      const same = Object.values(out).filter((o) => o.state === "exists").length;
      const bad = Object.values(out).filter((o) => o.state === "error").length;
      if (!bad) toast.success(`${label[0].toUpperCase()}${label.slice(1)} criada para ${ok} ${ok === 1 ? "cliente" : "clientes"}`, same ? { description: `${same} já tinham igual e não foram duplicados.` } : undefined);
      else setError(`${bad} ${bad === 1 ? "cliente falhou" : "clientes falharam"}. O preenchimento foi mantido: corrija se precisar e repita só os que falharam.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar. Tente novamente.");
    } finally {
      for (const key of ["ops-tasks", "work-orders", "client-ops", "ops-fronts", "portfolio", "echo-home", "team", "deliverables", "deliverables-range"]) void qc.invalidateQueries({ queryKey: [key] });
      running.current = false; setBusy(false);
    }
  };
  const label = kind === "demanda" ? "demanda" : kind === "offline" ? "demanda offline" : "tarefa";
  const names = (people.data ?? []).map((p) => p.name);
  const formOk = targets.length > 0 && !!f.title.trim() && !(kind === "offline" && !f.due);
  const canSave = formOk && (many || !!ops.data) && !(kind === "demanda" && !!(many ? f.modelName : f.model) && !f.due);
  // Modelos disponíveis em lote: nomes que existem em pelo menos um cliente escolhido.
  const modelNames = [...new Set(slugs.flatMap((s) => (opsOf(s)?.templates ?? []).map((t) => t.name)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const lockForm = busy || (many && Object.values(results).some((r) => r.state === "ok" || r.state === "exists"));

  const footer = many ? (
    finished ? <><span className="e-caption e-grow">Pronto: veja o resultado de cada cliente.</span><Button icon="check" onClick={onClose}>Fechar</Button></>
    : reviewing ? <>
        <Button variant="ghost" disabled={busy} onClick={() => setReviewing(false)}>Voltar e editar</Button>
        <Button icon={failed.length ? "refresh" : "check"} loading={busy} disabled={!canSave || busy} onClick={save}>
          {busy ? `Criando… ${batchSize - Object.values(results).filter((r) => r.state === "running").length} de ${batchSize}` : failed.length ? `Repetir ${failed.length === 1 ? "o que falhou" : `os ${failed.length} que falharam`}` : `Confirmar: criar para ${pending.length} ${pending.length === 1 ? "cliente" : "clientes"}`}
        </Button>
      </>
    : <><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button icon="eye" disabled={!formOk} onClick={() => setReviewing(true)}>Revisar {targets.length ? `${targets.length} ${targets.length === 1 ? "cliente" : "clientes"}` : "clientes"}</Button></>
  ) : <><Button variant="ghost" disabled={busy} onClick={onClose}>Cancelar</Button><Button icon="check" loading={busy} disabled={!canSave} onClick={save}>{`Criar ${label}`}</Button></>;

  return <Drawer open={open} onClose={() => !busy && onClose()} eyebrow="Workspace" title={`Nova ${label}${many ? " para vários clientes" : ""}`} footer={footer}>
    {reviewing && many ? (
      <BatchReview kind={kind} label={label} title={f.title} due={f.due} owner={f.owner} steps={cleanSteps.length} modelName={kind === "demanda" ? f.modelName : ""} slugs={slugs} nameOf={nameOf}
        opsOf={opsOf} loading={batchOps.some((q) => q.isLoading)} results={results} />
    ) : <>
    <Segmented label="O que criar" value={kind} onChange={(k) => { if (lockForm) return; setKind(k); if (k === "offline" && !f.due) setF((x) => ({ ...x, due: TODAY() })); }} items={[{ value: "demanda", label: "Demanda / entrega" }, { value: "tarefa", label: "Tarefa / etapa" }, { value: "offline", label: "Demanda offline" }]} />
    <p className="e-small">{kind === "demanda" ? "Uma entrega contratada ou extra (estratégia, pesquisa, relatório, campanha…). Monte as etapas aqui mesmo ou aplique um modelo." : kind === "offline" ? "O que surge fora do planejamento (pedido por WhatsApp, ligação, gravação, ajuste rápido). É uma tarefa completa: tem responsável, prazo, material e pode ir para avaliação. Aparece no Hoje no dia do vencimento, em Demandas e na página do cliente." : "Uma etapa executável, vinculada a uma demanda ou avulsa."}</p>

    {!brandSlug && <div className="e-field">
      <span className="e-field-label">Para quem</span>
      <Segmented<"um" | "varios"> label="Para quem" value={many ? "varios" : "um"} onChange={(v) => { if (lockForm) return; setMany(v === "varios"); if (v === "varios" && f.slug && !slugs.length) setSlugs([f.slug]); setReviewing(false); }} items={[{ value: "um", label: "Um cliente", icon: "user" }, { value: "varios", label: "Vários clientes", icon: "users" }]} />
    </div>}
    {many ? (
      <ClientMultiPicker clients={active.map((c) => ({ value: c.slug, label: c.name }))} value={slugs} onChange={(v) => !lockForm && setSlugs(v)} loading={clients.isLoading} error={clients.isError} onRetry={() => clients.refetch()} disabled={lockForm} />
    ) : <Select label="Cliente" value={f.slug} onChange={(slug) => setF((f) => ({ ...f, slug, order: "", model: "" }))} options={active.map((c) => ({ value: c.slug, label: c.name }))} searchable loading={clients.isLoading} loadError={clients.isError} onRetry={() => clients.refetch()} emptyText="Nenhum cliente com Workspace ativo." placeholder="Escolha o cliente" />}

    <Field label="Título" value={f.title} disabled={lockForm} onChange={(e) => setF((f) => ({ ...f, title: e.target.value }))} autoFocus={!!brandSlug} placeholder={kind === "offline" ? "Ex.: Confirmar gravação com o cliente" : kind === "demanda" ? "Ex.: Relatório de resultados de novembro" : undefined} />

    {kind === "demanda" ? <>
      <div className="grid-2" style={{ gap: 10 }}>
        <Select label="Tipo" value={f.orderKind} onChange={(orderKind) => setF((x) => ({ ...x, orderKind }))} options={ORDER_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
        <Field label="Data de entrega" type="date" value={f.due} onChange={(e) => setF((f) => ({ ...f, due: e.target.value }))} />
      </div>
      {!many ? <Select label="Modelo de execução (opcional)" value={f.model} onChange={(model) => setF((f) => ({ ...f, model }))} options={[{ value: "", label: "Sem modelo: monto as etapas abaixo" }, ...(ops.data?.templates ?? []).map((t) => ({ value: t.id, label: `${t.name} · ${t.tasks.length} etapas` }))]} />
        : <div className="e-field">
            <Select label="Modelo de execução (opcional)" value={f.modelName} onChange={(modelName) => setF((f) => ({ ...f, modelName }))} loading={batchOps.some((q) => q.isLoading)}
              options={[{ value: "", label: "Sem modelo: as etapas abaixo para todos" }, ...modelNames.map((n) => ({ value: n, label: `${n} · em ${slugs.filter((s) => !!templateByName(opsOf(s), n)).length} de ${slugs.length}` }))]} emptyText="Escolha os clientes para ver os modelos." />
            <small className="e-caption">Cada cliente usa o modelo dele com esse nome, com os responsáveis e prazos configurados para ele. Quem não tem o modelo recebe só as etapas escritas abaixo (aparece na revisão).</small>
          </div>}
      <div className="e-field">
        <span className="e-field-label">Etapas desta demanda{(many ? f.modelName : f.model) ? " (além das do modelo)" : ""}</span>
        <div className="wc-steps">
          {steps.map((s, i) => (
            <div key={i} className="wc-step">
              <span className="wc-n tnum">{i + 1}</span>
              <input className="e-input" placeholder="Nome da etapa" value={s.title} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} aria-label={`Etapa ${i + 1}`} />
              <Select aria-label={`Responsável da etapa ${i + 1}`} value={s.owner} onChange={(v) => setSteps(steps.map((x, j) => (j === i ? { ...x, owner: v } : x)))} options={[{ value: "", label: "Sem responsável" }, ...names.map((n) => ({ value: n, label: n }))]} />
              <DateInput compact value={s.due} clearable onChange={(v) => setSteps(steps.map((x, j) => (j === i ? { ...x, due: v } : x)))} aria-label={`Prazo da etapa ${i + 1}`} />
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
    {many && Object.keys(results).length > 0 && <BatchResults slugs={targets} results={results} nameOf={nameOf} />}
    </>}
    {(error || ops.isError || people.isError) && <p role="alert" className="e-help error">{error || "Não foi possível carregar os dados. Feche e tente novamente."}</p>}
  </Drawer>;
}

/**
 * Escolha de vários clientes: busca por nome, marcar os resultados da busca ou a carteira inteira
 * (ações separadas e com a quantidade), e a lista do que está marcado antes de criar.
 */
export function ClientMultiPicker({ clients, value, onChange, loading, error, onRetry, disabled }: { clients: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; loading?: boolean; error?: boolean; onRetry?: () => void; disabled?: boolean }) {
  const [q, setQ] = useState("");
  const shown = q ? clients.filter((c) => normalizeText(c.label).includes(normalizeText(q))) : clients;
  const sel = new Set(value);
  const shownOff = shown.filter((c) => !sel.has(c.value));
  const toggle = (slug: string, on: boolean) => onChange(on ? [...value, slug] : value.filter((x) => x !== slug));
  const label = (slug: string) => clients.find((c) => c.value === slug)?.label ?? slug;
  return (
    <div className="e-field wc-multi">
      <span className="e-field-label">Clientes <small className="e-caption tnum">· {value.length} de {clients.length} marcados</small></span>
      <Field icon="search" type="search" placeholder="Buscar cliente pelo nome" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" disabled={disabled} />
      <div className="e-row wrap" style={{ gap: 6 }}>
        {q ? <Button size="sm" variant="secondary" icon="checks" disabled={disabled || !shownOff.length} onClick={() => onChange([...value, ...shownOff.map((c) => c.value)])}>Marcar os {shown.length} resultados da busca</Button>
          : <Button size="sm" variant="secondary" icon="checks" disabled={disabled || value.length === clients.length || !clients.length} onClick={() => onChange(clients.map((c) => c.value))}>Marcar toda a carteira ({clients.length})</Button>}
        {value.length > 0 && <Button size="sm" variant="ghost" icon="x" disabled={disabled} onClick={() => onChange([])}>Desmarcar todos</Button>}
      </div>
      {loading ? <span className="e-caption" role="status">Carregando clientes…</span>
        : error ? <span className="e-help error" role="alert">Não foi possível carregar os clientes. {onRetry && <button type="button" className="e-link" onClick={onRetry}>Tentar novamente</button>}</span>
        : !clients.length ? <span className="e-caption" role="status">Nenhum cliente com Workspace ativo.</span>
        : !shown.length ? <span className="e-caption" role="status">Nenhum cliente com “{q}”. <button type="button" className="e-link" onClick={() => setQ("")}>Limpar busca</button></span>
        : <div className="wc-clients" role="group" aria-label="Clientes">{shown.map((c) => <Checkbox key={c.value} disabled={disabled} checked={sel.has(c.value)} onChange={(v) => toggle(c.value, v)} label={c.label} />)}</div>}
      {value.length > 0 && <div className="wc-picked" aria-label="Clientes marcados">
        <small className="e-caption">Vai criar para:</small>
        {value.map((slug) => <span key={slug} className="wc-pick">{label(slug)}{!disabled && <button type="button" aria-label={`Tirar ${label(slug)}`} onClick={() => toggle(slug, false)}><Icon name="x" size="sm" /></button>}</span>)}
      </div>}
    </div>
  );
}

/** Revisão antes de criar em lote: o que cada cliente vai receber (modelo dele ou só as etapas escritas). */
function BatchReview({ kind, label, title, due, owner, steps, modelName, slugs, nameOf, opsOf, loading, results }: { kind: Kind; label: string; title: string; due: string; owner: string; steps: number; modelName: string; slugs: string[]; nameOf: (s: string) => string; opsOf: (s: string) => ClientOps | undefined; loading: boolean; results: Record<string, Outcome> }) {
  const dd = due ? due.split("-").reverse().join("/") : "sem data";
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="wc-review-head">
        <b>{title}</b>
        <span className="e-caption">{label} · {dd}{kind !== "demanda" ? ` · ${owner || "sem responsável"}` : ""}{kind === "demanda" && steps ? ` · ${steps} ${steps === 1 ? "etapa escrita" : "etapas escritas"}` : ""}</span>
        <span className="e-caption">Será criada uma {label} separada para cada um dos <b className="tnum">{slugs.length}</b> clientes abaixo. Confira e confirme.</span>
      </div>
      {loading && modelName && <span className="e-caption" role="status">Conferindo os modelos de cada cliente…</span>}
      <BatchResults slugs={slugs} results={results} nameOf={nameOf} detail={(slug) => {
        if (kind !== "demanda" || !modelName) return null;
        const d = opsOf(slug);
        if (!d) return "carregando o modelo…";
        const t = templateByName(d, modelName);
        return t ? `modelo “${t.name}” do cliente · ${t.tasks.length} etapas` : steps ? `não tem o modelo “${modelName}”: só as ${steps} etapas escritas` : `não tem o modelo “${modelName}”: demanda sem etapas`;
      }} />
    </div>
  );
}

function BatchResults({ slugs, results, nameOf, detail }: { slugs: string[]; results: Record<string, Outcome>; nameOf: (s: string) => string; detail?: (slug: string) => string | null }) {
  const icon = { running: "clock", ok: "checkCircle", exists: "info", error: "alert" } as const;
  const word = { running: "criando…", ok: "criada", exists: "já existia", error: "falhou" } as const;
  return (
    <ul className="wc-results" aria-live="polite">
      {slugs.map((slug) => { const r = results[slug]; const extra = detail?.(slug); return (
        <li key={slug} className={r ? `is-${r.state}` : ""}>
          {r ? <Icon name={icon[r.state]} size="sm" /> : <Icon name="circle" size="sm" />}
          <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{nameOf(slug)}</b>{(r?.message || extra) && <small>{r?.message ?? extra}</small>}</span>
          <span className="e-caption">{r ? word[r.state] : "a criar"}</span>
        </li>
      ); })}
    </ul>
  );
}
