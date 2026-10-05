import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useBlocker } from "@tanstack/react-router";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  useReactFlow,
  type NodeProps,
  type Connection,
} from "@xyflow/react";
import { toast } from "sonner";
import { Button, Badge } from "../primitives";
import { Field, Select, TextArea } from "../controls";
import {
  MAP_KINDS,
  MAP_STATUS,
  mapNode,
  organizeMap,
  mapChecks,
  type MapNode,
  type MapKind,
  type MapDocument,
  type MapNodeData,
} from "@/lib/brand-map-model";
import { saveBrandMap, listBrandMaps, type BrandMap } from "@/lib/brand-map-data";
import type { PlanData } from "@/lib/plan-data";

function StrategyNode({ data, selected, isConnectable }: NodeProps<MapNode>) {
  const kind = MAP_KINDS.find((k) => k.value === data.kind)!;
  return (
    <div
      className={`map-node${selected ? " selected" : ""}`}
      style={{ "--map-color": kind.color } as CSSProperties}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={isConnectable}
        aria-label="Entrada do bloco"
      />
      <span className="map-node-kind">
        {kind.label}
        {data.source && <span title="Vinculado ao planejamento"> ↗</span>}
      </span>
      <strong>{data.title}</strong>
      {data.description && <p>{data.description}</p>}
      <div className="map-node-meta">
        <span>{MAP_STATUS.find((s) => s.value === data.status)?.label}</span>
        {data.owner && <span>{data.owner}</span>}
        {data.due && <time dateTime={data.due}>{data.due.split("-").reverse().join("/")}</time>}
      </div>
      {data.metric && <small className="map-node-metric">↗ {data.metric}</small>}
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
        aria-label="Saída do bloco"
      />
    </div>
  );
}
const nodeTypes = { brandMap: StrategyNode };
function fingerprint(m: BrandMap) {
  return JSON.stringify({
    title: m.title,
    description: m.description,
    visibility: m.visibility,
    archived: m.archived,
    document: {
      nodes: m.document.nodes.map(({ id, type, position, data }) => ({ id, type, position, data })),
      edges: m.document.edges.map(({ id, source, target, label, type }) => ({
        id,
        source,
        target,
        label,
        type,
      })),
      viewport: m.document.viewport,
    },
  });
}
export function MapEditor(props: {
  initial: BrandMap;
  plan: PlanData;
  canEdit: boolean;
  onSaved: (map: BrandMap) => void;
  onBack: () => void;
}) {
  return (
    <ReactFlowProvider>
      <Editor {...props} />
    </ReactFlowProvider>
  );
}
function Editor({
  initial,
  plan,
  canEdit,
  onSaved,
  onBack,
}: {
  initial: BrandMap;
  plan: PlanData;
  canEdit: boolean;
  onSaved: (map: BrandMap) => void;
  onBack: () => void;
}) {
  const [map, setMap] = useState(() => structuredClone(initial));
  const [saved, setSaved] = useState(() => fingerprint(initial));
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Tela cheia: o MAPA ocupa a tela toda para desenhar os quadros com espaço.
  const [full, setFull] = useState(false);
  const [details, setDetails] = useState(true);
  const [error, setError] = useState("");
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [kind, setKind] = useState<MapKind>("acao");
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [importId, setImportId] = useState("");
  const history = useRef<MapDocument[]>([]);
  const future = useRef<MapDocument[]>([]);
  const flow = useReactFlow<MapNode>();
  const dirty = fingerprint(map) !== saved;
  const editable = canEdit && !busy && !map.archived;
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm("Há alterações não salvas neste painel. Sair e descartá-las?"),
    enableBeforeUnload: dirty,
  });
  const selected = map.document.nodes.find((n) => n.id === nodeId);
  const edge = map.document.edges.find((e) => e.id === edgeId);
  const checks = useMemo(() => mapChecks(map.document.nodes, map.document.edges), [map.document]);
  const remember = () => {
    history.current = [...history.current.slice(-39), structuredClone(map.document)];
    future.current = [];
  };
  const changeDoc = (fn: (d: MapDocument) => MapDocument, track = true) => {
    if (!editable) return;
    if (track) remember();
    setMap((m) => ({ ...m, document: fn(m.document) }));
  };
  const updateNode = (patch: Partial<MapNodeData>) =>
    changeDoc((d) => ({
      ...d,
      nodes: d.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
    }));
  const undo = () => {
    const doc = history.current.pop();
    if (!doc) return;
    future.current.push(structuredClone(map.document));
    setMap((m) => ({ ...m, document: doc }));
  };
  const redo = () => {
    const doc = future.current.pop();
    if (!doc) return;
    history.current.push(structuredClone(map.document));
    setMap((m) => ({ ...m, document: doc }));
  };
  const add = (k: MapKind, title?: string, data?: Partial<MapNodeData>) => {
    if (!editable) return;
    if (map.document.nodes.length >= 500) { toast.error("Este painel chegou a 500 blocos. Continue em outro painel da marca."); return; }
    const center = flow.screenToFlowPosition({
      x: window.innerWidth * 0.53,
      y: window.innerHeight * 0.46,
    });
    while (map.document.nodes.some(n => Math.abs(n.position.x - center.x) < 270 && Math.abs(n.position.y - center.y) < 220)) center.y += 240;
    const n = mapNode(
      k,
      title ?? `Novo ${MAP_KINDS.find((x) => x.value === k)!.label.toLowerCase()}`,
      center,
    );
    n.data = { ...n.data, ...data };
    changeDoc((d) => ({ ...d, nodes: [...d.nodes, n] }));
    setNodeId(n.id);
    setEdgeId(null);
    void flow.setCenter(n.position.x + 121, n.position.y + 100, { zoom: Math.max(flow.getZoom(), 0.7) });
  };
  const connect = (c: Connection) => {
    if (!editable || !c.source || !c.target || c.source === c.target) return;
    if (!map.document.nodes.some(n => n.id === c.source) || !map.document.nodes.some(n => n.id === c.target)) { toast.error("Escolha dois blocos que ainda estejam no painel."); return; }
    changeDoc((d) => ({
      ...d,
      edges: addEdge(
        { ...c, id: crypto.randomUUID(), type: "smoothstep", label: "orienta" },
        d.edges,
      ),
    }));
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await saveBrandMap(map);
      setMap(next);
      setSaved(fingerprint(next));
      history.current = [];
      future.current = [];
      onSaved(next);
      toast.success("Painel salvo");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar o painel.");
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    if (!window.confirm("Recarregar a versão salva e descartar as alterações abertas? Exporte sua cópia primeiro se precisar preservá-las.")) return;
    setBusy(true);
    try {
      const latest = (await listBrandMaps(map.brand_id)).find(m => m.id === map.id);
      if (!latest) throw new Error("O painel não está mais disponível para este acesso.");
      setMap(latest); setSaved(fingerprint(latest)); setError("");
      history.current = []; future.current = []; onSaved(latest);
      void flow.setViewport(latest.document.viewport);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível recarregar."); }
    finally { setBusy(false); }
  };
  const exportMap = () => {
    const blob = new Blob(
      [JSON.stringify({ format: "echo-brand-map-v1", brand: plan.brand.name, ...map }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${map.title.replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 80) || "mapa"}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const resources = [
    ...plan.objectives.map((o) => ({
      value: `objetivo:${o.id}`,
      label: `Objetivo · ${o.title}`,
      kind: "objetivo" as const,
      id: o.id,
      title: o.title,
      description: o.description ?? "",
      metric: `${o.target_value ?? ""} ${o.unit ?? ""}`.trim(),
    })),
    ...plan.initiatives.map((i) => ({
      value: `estrategia:${i.id}`,
      label: `Estratégia · ${i.title}`,
      kind: "estrategia" as const,
      id: i.id,
      title: i.title,
      description: i.description ?? "",
      metric: "",
    })),
    ...plan.campaigns.map((c) => ({
      value: `campanha:${c.id}`,
      label: `Campanha · ${c.title}`,
      kind: "campanha" as const,
      id: c.id,
      title: c.title,
      description: c.description ?? "",
      metric: "",
    })),
  ];
  const hasReference =
    selected?.data.source &&
    resources.some(
      (r) => r.kind === selected.data.source?.kind && r.id === selected.data.source?.id,
    );
  const back = onBack;
  // Tela cheia dentro do Echo (cobre a janela toda). O modo de tela cheia do navegador não é
  // usado porque esconderia os menus e seleções, que abrem numa camada própria.
  const enterFull = () => setFull(true);
  const exitFull = () => setFull(false);
  useEffect(() => {
    document.body.classList.toggle("map-full-open", full);
    const t = window.setTimeout(() => flow.fitView({ padding: 0.15 }), 80);
    if (!full) return () => window.clearTimeout(t);
    // Escape sai da tela cheia, a não ser que um menu esteja aberto (aí fecha só o menu).
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".e-pop-float")) exitFull(); };
    document.addEventListener("keydown", key);
    return () => { window.clearTimeout(t); document.removeEventListener("keydown", key); document.body.classList.remove("map-full-open"); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, details]);
  return (
    <section className={`brand-map-editor${expanded ? " expanded" : ""}${full ? " full" : ""}${full && !details ? " no-details" : ""}`} aria-label={full ? "MAPA em tela cheia" : undefined}>
      <header className="map-editor-heading">
        <div>
          <button type="button" className="e-link" onClick={back}>
            ← Todos os painéis
          </button>
          <h2 className="e-h3">{map.title}</h2>
          <span className="e-caption" role="status">
            {busy ? "Salvando…" : dirty ? "Alterações não salvas" : "Salvo"} ·{" "}
            {map.visibility === "interno" ? "Interno da equipe" : "Compartilhado com o cliente"}
            {map.archived ? " · Arquivado" : ""}
          </span>
        </div>
        <div className="e-row wrap" style={{ gap: 8 }}>
          {!full && <Button variant="ghost" size="sm" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Recolher área" : "Ampliar área"}</Button>}
          {full && <Button variant="ghost" size="sm" aria-pressed={!details} onClick={() => setDetails(!details)}>{details ? "Ocultar detalhes" : "Mostrar detalhes"}</Button>}
          <Button variant={full ? "secondary" : "ghost"} size="sm" icon="expand" aria-pressed={full} onClick={() => (full ? exitFull() : enterFull())}>{full ? "Sair da tela cheia" : "Tela cheia"}</Button>
          <Button variant="secondary" size="sm" onClick={exportMap}>
            Exportar cópia
          </Button>
          {canEdit && !map.archived && (
            <Button icon="check" onClick={save} loading={busy} disabled={!dirty}>
              Salvar painel
            </Button>
          )}
        </div>
      </header>
      {error && (
        <div role="alert" className="map-save-error">
          <b>O painel não foi salvo.</b> {error} Suas alterações continuam abertas aqui.
          <Button variant="ghost" size="sm" onClick={exportMap}>
            Exportar minhas alterações
          </Button>
          <Button variant="secondary" size="sm" disabled={busy} onClick={reload}>Recarregar versão salva</Button>
        </div>
      )}
      <div className="map-workbench">
        <div className="map-stage">
          {canEdit && !map.archived && (
            <div className="map-toolbar">
              <Select
                label="Tipo de bloco"
                value={kind}
                onChange={(v) => setKind(v as MapKind)}
                options={[...MAP_KINDS]}
              />
              <Button
                size="sm"
                variant="secondary"
                icon="plus"
                disabled={!editable}
                onClick={() => add(kind)}
              >
                Adicionar bloco
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!editable || !history.current.length}
                onClick={undo}
              >
                Desfazer
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!editable || !future.current.length}
                onClick={redo}
              >
                Refazer
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!editable || !map.document.nodes.length}
                onClick={() => {
                  changeDoc((d) => ({ ...d, nodes: organizeMap(d.nodes) }));
                  setTimeout(() => flow.fitView({ padding: 0.2 }), 40);
                }}
              >
                Organizar
              </Button>
            </div>
          )}
          <div className="map-canvas" aria-label="Painel visual da marca">
            <ReactFlow<MapNode>
              nodes={map.document.nodes}
              edges={map.document.edges}
              nodeTypes={nodeTypes}
              onNodesChange={(changes) => {
                const permitted = editable
                  ? changes
                  : changes.filter((c) => c.type === "select" || c.type === "dimensions");
                setMap((m) => ({
                  ...m,
                  document: { ...m.document, nodes: applyNodeChanges(permitted, m.document.nodes) },
                }));
              }}
              onEdgesChange={(changes) => {
                if (!editable) return;
                if (changes.some((c) => c.type === "remove")) remember();
                setMap((m) => ({
                  ...m,
                  document: { ...m.document, edges: applyEdgeChanges(changes, m.document.edges) },
                }));
              }}
              onNodeDragStart={remember}
              onConnect={connect}
              onNodeClick={(_, n) => {
                setNodeId(n.id);
                setEdgeId(null);
              }}
              onEdgeClick={(_, e) => {
                setEdgeId(e.id);
                setNodeId(null);
              }}
              onPaneClick={() => {
                setNodeId(null);
                setEdgeId(null);
              }}
              onMoveEnd={(_, viewport) => {
                if (editable) setMap((m) => ({ ...m, document: { ...m.document, viewport } }));
              }}
              defaultViewport={map.document.viewport}
              fitView={map.version === 1}
              minZoom={0.1}
              maxZoom={3}
              nodesDraggable={editable}
              nodesConnectable={editable}
              edgesReconnectable={false}
              deleteKeyCode={null}
              defaultEdgeOptions={{
                markerEnd: { type: MarkerType.ArrowClosed },
                style: { strokeWidth: 2 },
              }}
              connectionRadius={28}
              snapToGrid
              snapGrid={[16, 16]}
              ariaLabelConfig={{
                "controls.zoomIn.ariaLabel": "Aproximar",
                "controls.zoomOut.ariaLabel": "Afastar",
                "controls.fitView.ariaLabel": "Enquadrar painel",
                "minimap.ariaLabel": "Visão geral do painel",
              }}
            >
              <Background gap={24} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) =>
                  MAP_KINDS.find((k) => k.value === (n.data as MapNodeData).kind)?.color ??
                  "#7c7d87"
                }
              />
            </ReactFlow>
            {!map.document.nodes.length && (
              <div className="map-empty-canvas">
                <b>Espaço para a próxima ideia da marca</b>
                <span>
                  {canEdit
                    ? "Adicione um bloco para começar seu mapa."
                    : "Este painel ainda não tem blocos."}
                </span>
              </div>
            )}
          </div>
          <p className="e-caption map-canvas-help">
            Arraste para explorar · selecione um bloco para ver os detalhes
            {editable
              ? " · conecte os pontos ou use o formulário de conexão"
              : " · somente leitura"}
          </p>
        </div>
        <aside className="map-inspector" aria-label="Detalhes do painel">
          <fieldset disabled={!editable}>
            {selected ? (
              <>
                <span className="e-label">Bloco selecionado</span>
                <Field
                  label="Título do bloco"
                  value={selected.data.title}
                  maxLength={180}
                  onChange={(e) => updateNode({ title: e.target.value })}
                />
                <Select
                  label="Tipo"
                  value={selected.data.kind}
                  options={[...MAP_KINDS]}
                  onChange={(v) => updateNode({ kind: v as MapKind })}
                />
                <TextArea
                  label="Descrição e raciocínio"
                  rows={4}
                  maxLength={5000}
                  value={selected.data.description}
                  onChange={(e) => updateNode({ description: e.target.value })}
                />
                <Select
                  label="Status"
                  value={selected.data.status}
                  options={MAP_STATUS}
                  onChange={(v) => updateNode({ status: v as MapNodeData["status"] })}
                />
                <Field
                  label="Responsável"
                  maxLength={120}
                  value={selected.data.owner}
                  onChange={(e) => updateNode({ owner: e.target.value })}
                />
                <Field
                  label="Prazo"
                  type="date"
                  value={selected.data.due}
                  onChange={(e) => updateNode({ due: e.target.value })}
                />
                <Field
                  label="Indicador e meta"
                  maxLength={300}
                  placeholder="Ex.: 300 leads qualificados"
                  value={selected.data.metric}
                  onChange={(e) => updateNode({ metric: e.target.value })}
                />
                <Field
                  label="Investimento previsto"
                  maxLength={120}
                  placeholder="Ex.: R$ 2.000 no mês"
                  value={selected.data.budget}
                  onChange={(e) => updateNode({ budget: e.target.value })}
                />
                {canEdit && (
                  <div className="e-row wrap" style={{ gap: 8 }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const n = {
                          ...structuredClone(selected),
                          id: crypto.randomUUID(),
                          selected: false,
                          position: { x: selected.position.x + 48, y: selected.position.y + 80 },
                        };
                        changeDoc((d) => ({ ...d, nodes: [...d.nodes, n] }));
                        setNodeId(n.id);
                      }}
                    >
                      Duplicar bloco
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        changeDoc((d) => ({
                          ...d,
                          nodes: d.nodes.filter((n) => n.id !== selected.id),
                          edges: d.edges.filter(
                            (e) => e.source !== selected.id && e.target !== selected.id,
                          ),
                        }));
                        setNodeId(null);
                      }}
                    >
                      Remover bloco
                    </Button>
                  </div>
                )}
              </>
            ) : edge ? (
              <>
                <span className="e-label">Conexão selecionada</span>
                <Field
                  label="Relação entre os blocos"
                  maxLength={120}
                  value={String(edge.label ?? "")}
                  onChange={(e) =>
                    changeDoc((d) => ({
                      ...d,
                      edges: d.edges.map((x) =>
                        x.id === edge.id ? { ...x, label: e.target.value } : x,
                      ),
                    }))
                  }
                />
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      changeDoc((d) => ({ ...d, edges: d.edges.filter((e) => e.id !== edge.id) }));
                      setEdgeId(null);
                    }}
                  >
                    Remover conexão
                  </Button>
                )}
              </>
            ) : (
              <>
                <span className="e-label">Sobre o painel</span>
                <Field
                  label="Nome do painel"
                  value={map.title}
                  maxLength={160}
                  onChange={(e) => setMap({ ...map, title: e.target.value })}
                />
                <TextArea
                  label="Contexto do painel"
                  rows={3}
                  maxLength={5000}
                  value={map.description}
                  onChange={(e) => setMap({ ...map, description: e.target.value })}
                />
                <Select
                  label="Visibilidade"
                  value={map.visibility}
                  options={[
                    { value: "interno", label: "Somente equipe" },
                    { value: "cliente", label: "Cliente pode visualizar" },
                  ]}
                  onChange={(v) => setMap({ ...map, visibility: v as BrandMap["visibility"] })}
                />
                <p className="e-caption">
                  O cliente vê apenas os painéis compartilhados, em leitura. A mudança de
                  visibilidade vale ao salvar.
                </p>
              </>
            )}
          </fieldset>
          {selected?.data.source &&
            (hasReference ? (
              <Link
                className="e-link"
                to={
                  (selected.data.source.kind === "campanha"
                    ? `/b/${plan.brand.slug}/campanha/${selected.data.source.id}`
                    : `/b/${plan.brand.slug}/plano`) as never
                }
                search={
                  (selected.data.source.kind === "campanha"
                    ? {}
                    : {
                        tab: selected.data.source.kind === "objetivo" ? "objetivos" : "estrategia",
                      }) as never
                }
              >
                Abrir registro no planejamento ↗
              </Link>
            ) : (
              <p className="e-caption">
                O registro vinculado não está mais disponível. O bloco foi preservado.
              </p>
            ))}
          {canEdit && !map.archived && (
            <details className="map-tools">
              <summary>Trazer do planejamento</summary>
              <Select
                label="Registro existente"
                value={importId}
                placeholder="Escolher objetivo, estratégia ou campanha"
                onChange={setImportId}
                options={resources}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!editable || !importId}
                onClick={() => {
                  const r = resources.find((r) => r.value === importId);
                  if (!r) return;
                  add(r.kind, r.title, {
                    description: r.description,
                    metric: r.metric,
                    source: { kind: r.kind, id: r.id },
                  });
                  setImportId("");
                }}
              >
                Adicionar ao mapa
              </Button>
              <p className="e-caption">
                Cria um bloco vinculado. Alterar o mapa não modifica o cadastro original.
              </p>
            </details>
          )}
          {canEdit && !map.archived && (
            <details className="map-tools">
              <summary>Conectar blocos</summary>
              <Select
                label="Bloco de origem"
                value={source}
                onChange={setSource}
                options={map.document.nodes.map((n) => ({ value: n.id, label: n.data.title }))}
              />
              <Select
                label="Bloco de destino"
                value={target}
                onChange={setTarget}
                options={map.document.nodes
                  .filter((n) => n.id !== source)
                  .map((n) => ({ value: n.id, label: n.data.title }))}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!editable || !source || !target || source === target}
                onClick={() => {
                  connect({ source, target, sourceHandle: null, targetHandle: null });
                  setSource("");
                  setTarget("");
                }}
              >
                Criar conexão
              </Button>
            </details>
          )}
          <details className="map-tools">
            <summary>
              Revisar planejamento <Badge tone="glass">{checks.length}</Badge>
            </summary>
            {checks.length ? (
              <ul>
                {checks.slice(0, 12).map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="e-caption">
                Objetivo, indicador, conexões e responsáveis estão preenchidos. Revise a coerência
                estratégica com a equipe.
              </p>
            )}
          </details>
          <p className="e-caption">
            {map.document.nodes.length} blocos · {map.document.edges.length} conexões · v
            {map.version}
          </p>
        </aside>
      </div>
    </section>
  );
}
