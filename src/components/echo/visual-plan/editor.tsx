import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Pencil,
  GripVertical,
  Eye,
  EyeOff,
  Check,
  Plus,
  LayoutTemplate,
  FileText,
  Presentation,
  Download,
  MessageSquare,
  History,
  ChevronRight,
  RotateCcw,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Skeleton } from "../primitives";
import { Icon } from "../icon";
import { Field, TextArea, Select, Switch } from "../controls";
import { Drawer, Modal } from "../overlays";
import { useAccess } from "../session";
import { Comments, Versions } from "../plan";
import {
  BLOCK_TYPES,
  blockMeta,
  blockFilled,
  newBlock,
  newSection,
  newId,
  moveItem,
  template360,
  documentProgress,
  type BlockType,
  type VisualPlan,
  type VisualDocument,
  type VisualSection,
  type PlanBlock,
} from "@/lib/visual-plan-model";
import {
  loadVisualPlan,
  saveVisualPlan,
  publishVisualPlan,
  listPlanEvents,
  addPlanEvent,
  sendPlanSuggestion,
  exportSections,
} from "@/lib/visual-plan-data";
import { makePlanPdf, downloadPlanPdf } from "@/lib/visual-plan-pdf";
import type { PlanData } from "@/lib/plan-data";
import { BlockView } from "./block-view";
import { BlockEditor, ToolButton } from "./block-editor";
import { TemplatePicker } from "./template-picker";
import { instantiateTemplate, templateStages } from "@/lib/visual-plan-templates";
import { savePlan } from "@/lib/settings-data";
import { PLANNING_TYPES } from "@/lib/agency-data";
import { setClientPlanKind } from "@/lib/clients-data";

export function VisualPlanView({
  plan,
  canEdit,
  canSuggest,
}: {
  plan: PlanData;
  canEdit: boolean;
  canSuggest: boolean;
}) {
  const q = useQuery({
    queryKey: ["visual-plan", plan.brand.id, canEdit ? "team" : "client"],
    queryFn: () => loadVisualPlan(plan, canEdit),
  });
  if (q.isLoading) return <Skeleton h={400} />;
  if (q.error)
    return (
      <EmptyState
        kind="error"
        title="Editor visual indisponível"
        text={q.error.message}
        actions={
          <><Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>
            Tentar novamente
          </Button>{canEdit && <a className="e-link" href="/agencia/configuracoes?secao=modelos">Gerenciar modelos de plano</a>}</>
        }
      />
    );
  if (!q.data)
    return (
      <EmptyState
        icon="lock"
        title="Nenhum plano disponibilizado"
        text="O documento está restrito à equipe ou ainda não foi publicado."
      />
    );
  return (
    <VisualEditor
      key={`${plan.brand.id}-${canEdit}`}
      initial={q.data}
      plan={plan}
      canEdit={canEdit}
      canSuggest={canSuggest}
    />
  );
}

function VisualEditor({
  initial,
  plan,
  canEdit,
  canSuggest,
}: {
  initial: VisualPlan;
  plan: PlanData;
  canEdit: boolean;
  canSuggest: boolean;
}) {
  const qc = useQueryClient();
  const { session, can } = useAccess();
  const canManageModels = !!session?.isAdmin || can("modelos.editar") || can("modelos.administrar") || can("modelos_plano.gerenciar");
  const [templatePicker, setTemplatePicker] = useState(false);
  const [linkExternal, setLinkExternal] = useState(false);
  const [saveModel, setSaveModel] = useState(false);
  const [modelName, setModelName] = useState("");
  const [modelType, setModelType] = useState("360");
  const [modelError, setModelError] = useState("");
  const [row, setRow] = useState(initial);
  const current = useRef(initial);
  const [revision, setRevision] = useState(0);
  const changes = useRef(0),
    savedChanges = useRef(0);
  const saving = useRef<Promise<VisualPlan> | null>(null);
  useEffect(() => {
    if (initial.version > current.current.version && changes.current === savedChanges.current && !saving.current) {
      current.current = initial;
      setRow(initial);
    } else if (current.current.kind !== initial.kind) {
      current.current = { ...current.current, kind: initial.kind };
      setRow(current.current);
    }
  }, [initial]);
  const [saveState, setSaveState] = useState<"salvo" | "pendente" | "salvando" | "erro">("salvo");
  const [saveError, setSaveError] = useState("");
  const [active, setActive] = useState(initial.document.sections[0]?.id ?? "");
  const [present, setPresent] = useState(!canEdit);
  const [clientPreview, setClientPreview] = useState(false);
  const [picker, setPicker] = useState(false),
    [pickerSearch, setPickerSearch] = useState("");
  const [editBlock, setEditBlock] = useState<PlanBlock | null>(null);
  const [editSection, setEditSection] = useState<VisualSection | null>(null);
  const [setup, setSetup] = useState(false);
  const [newTitle, setNewTitle] = useState(initial.document.title);
  const [newModel, setNewModel] = useState("modelo");
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "bloco" | "secao";
    id: string;
  } | null>(null);
  const [undo, setUndo] = useState<VisualDocument | null>(null);
  const [panel, setPanel] = useState<"comentarios" | "historico" | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportIds, setExportIds] = useState<string[]>([]);
  const [incomplete, setIncomplete] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [exportBlob, setExportBlob] = useState<Blob | null>(null);
  const drag = useRef<{ kind: "bloco" | "secao"; id: string } | null>(null);
  const author = session?.name ?? "Equipe";
  const events = useQuery({
    queryKey: ["visual-plan-events", plan.brand.id],
    queryFn: () => listPlanEvents(plan.brand.id),
    enabled: canEdit && !!panel,
  });
  const publication = useQuery({
    queryKey: ["visual-plan", plan.brand.id, "client"],
    queryFn: () => loadVisualPlan(plan, false),
    enabled: clientPreview,
  });
  const flush = async (): Promise<VisualPlan> => {
    if (saving.current) {
      await saving.current;
      return changes.current > savedChanges.current ? flush() : current.current;
    }
    if (changes.current === savedChanges.current && current.current.version > 0) return current.current;
    const stamp = changes.current;
    setSaveState("salvando");
    setSaveError("");
    const request = saveVisualPlan(current.current, author);
    saving.current = request;
    try {
      const result = await request;
      savedChanges.current = stamp;
      current.current = { ...result, document: current.current.document };
      setRow(current.current);
      qc.setQueryData(["visual-plan", plan.brand.id, "team"], result);
      setSaveState(changes.current === stamp ? "salvo" : "pendente");
      void qc.invalidateQueries({ queryKey: ["visual-plan-events", plan.brand.id] });
      return result;
    } catch (e) {
      setSaveState("erro");
      setSaveError(e instanceof Error ? e.message : "Falha ao salvar.");
      throw e;
    } finally {
      saving.current = null;
    }
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    if (!canEdit || !revision) return;
    const timer = setTimeout(() => {
      void flushRef.current().catch(() => undefined);
    }, 650);
    return () => clearTimeout(timer);
  }, [revision, canEdit]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (changes.current !== savedChanges.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      if (canEdit && changes.current !== savedChanges.current)
        void flushRef.current().catch(() => undefined);
    };
  }, [canEdit]);
  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);
  const change = (document: VisualDocument) => {
    if (!canEdit) return;
    current.current = { ...current.current, document };
    setRow(current.current);
    changes.current++;
    setRevision(changes.current);
    setSaveState("pendente");
    setExportBlob(null);
    setPdfUrl(null);
  };
  const d = clientPreview ? publication.data?.document : row.document;
  const section = d?.sections.find((s) => s.id === active) ?? d?.sections[0];
  const editable = canEdit && !present && !clientPreview;
  const updateSection = (s: VisualSection) =>
    change({
      ...row.document,
      sections: row.document.sections.map((x) => (x.id === s.id ? s : x)),
    });
  const progress = documentProgress(row.document);
  const saveAndPublish = async () => {
    setBusy(true);
    try {
      await flush();
      if (changes.current !== savedChanges.current) await flush();
      const pub = await publishVisualPlan(current.current);
      current.current = { ...current.current, published_at: pub.published_at };
      setRow(current.current);
      await qc.invalidateQueries({ queryKey: ["visual-plan", plan.brand.id, "client"] });
      toast.success("Plano publicado para o cliente");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao publicar.");
    } finally {
      setBusy(false);
    }
  };
  const buildPdf = async (download: boolean) => {
    setBusy(true);
    try {
      const selected = exportSections(row.document, exportIds, incomplete);
      if (!selected.sections.length)
        throw new Error("Selecione capítulos com conteúdo para exportar.");
      const blob = await makePlanPdf(selected, plan.brand.name, row.kind);
      setExportBlob(blob);
      setPdfUrl(URL.createObjectURL(blob));
      if (download) downloadPlanPdf(blob, row.document.title);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao exportar.");
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    if (!pendingDelete) return;
    setUndo(structuredClone(row.document));
    if (pendingDelete.kind === "secao")
      change({
        ...row.document,
        sections: row.document.sections.filter((s) => s.id !== pendingDelete.id),
      });
    else if (section)
      updateSection({
        ...section,
        blocks: section.blocks.filter((b) => b.id !== pendingDelete.id),
      });
    setPendingDelete(null);
    toast.success("Conteúdo removido");
  };
  const send = async () => {
    if (!comment.trim()) return;
    setBusy(true);
    try {
      if (canEdit)
        await addPlanEvent(
          plan.brand.id,
          section?.id ?? null,
          "comentario",
          comment.trim(),
          author,
        );
      else
        await sendPlanSuggestion(plan.brand.id, section?.title ?? "Plano", comment.trim(), author);
      setComment("");
      await events.refetch();
      toast.success(canEdit ? "Comentário registrado" : "Sugestão enviada à equipe");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao enviar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`vp-editor ${present ? "is-presenting" : ""}`}>
      <header className="vp-document-head">
        <div className="vp-document-identity">
          <div className="vp-eyebrow">
            <Badge tone={row.kind === "consulta" ? "blocked" : "doing"}>
              {row.kind === "consulta" ? "Consulta interna" : "Plano"}
            </Badge>
            <span>{row.document.period || "Período a definir"}</span>
          </div>
          <h2>{row.document.title}</h2>
          <div className="vp-save-line" role="status">
            {canEdit ? (
              <>
                <span className={`vp-save-dot ${saveState}`} />
                {
                  {
                    salvo: "Todas as alterações salvas",
                    pendente: "Alterações pendentes",
                    salvando: "Salvando…",
                    erro: "Falha ao salvar",
                  }[saveState]
                }
                <span>v{row.version}</span>
              </>
            ) : (
              <span>Versão disponibilizada pela equipe</span>
            )}
          </div>
        </div>
        <div className="vp-head-actions">
          {canEdit && (
            <>
              <Button size="sm" icon="plus" variant="secondary" onClick={() => { setLinkExternal(false); setTemplatePicker(true); }}>
                {row.document.sections.length ? "Aplicar modelo" : "Criar plano ou consulta"}
              </Button>
              <Button size="sm" icon="link" variant="secondary" onClick={() => { setLinkExternal(true); setTemplatePicker(true); }}>
                Vincular Figma/arquivo
              </Button>
              {canManageModels && row.document.sections.length > 0 && <Button size="sm" icon="layers" variant="secondary" onClick={() => { setModelName(""); setModelError(""); setSaveModel(true); }}>Salvar como modelo</Button>}
              <a className="e-link" href="/agencia/configuracoes?secao=modelos">Modelos</a>
              {row.document.sections.length > 0 && <><Button
                variant="secondary"
                size="sm"
                icon="edit"
                onClick={() => {
                  setNewTitle(row.document.title);
                  setSetup(true);
                }}
              >
                Documento
              </Button>
              <Button
                variant={present ? "tonal" : "secondary"}
                size="sm"
                onClick={() => {
                  setPresent(!present);
                  setClientPreview(false);
                }}
              >
                <Presentation size={16} />
                {present ? "Voltar à edição" : "Apresentar"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setExportIds(row.document.sections.map((s) => s.id));
                  setExportOpen(true);
                  setExportBlob(null);
                  setPdfUrl(null);
                }}
              >
                <Download size={16} />
                Exportar PDF
              </Button>
              {row.kind === "plano" && (
                <Button
                  size="sm"
                  loading={busy}
                  onClick={saveAndPublish}
                  disabled={saveState === "erro"}
                >
                  <Check size={16} />
                  Publicar
                </Button>
              )}
              </>}
            </>
          )}
        </div>
      </header>
      {row.document.external && <div className="e-glass" style={{ padding: 14, borderRadius: 16, display: "flex", gap: 12, alignItems: "center" }}>
        <Icon name={row.document.external.type === "figma" ? "layers" : "file"} />
        <span className="e-grow"><b>{row.document.external.label}</b><small style={{ display: "block" }}>{row.document.external.approvalPath}</small></span>
        <a className="e-btn secondary sm" href={row.document.external.url} target="_blank" rel="noreferrer">Abrir arquivo</a>
      </div>}
      {saveState === "erro" && (
        <div className="vp-error" role="alert">
          <span>{saveError}</span>
          <Button size="sm" variant="secondary" onClick={() => void flush().catch(() => undefined)}>
            Tentar salvar novamente
          </Button>
        </div>
      )}
      {canEdit && (
        <div className="vp-progress-bar">
          <div>
            <span>Preenchimento</span>
            <b>
              {progress.filled}/{progress.total} blocos · {progress.percent}%
            </b>
            <progress max={100} value={progress.percent} />
          </div>
          <span>
            {row.kind === "consulta" ? (
              <>
                <Lock size={14} />
                Entregue somente em PDF
              </>
            ) : row.published_at ? (
              `Publicado em ${new Date(row.published_at).toLocaleDateString("pt-BR")}`
            ) : (
              "Rascunho interno"
            )}
          </span>
          {row.kind === "plano" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setClientPreview(!clientPreview);
                setPresent(!clientPreview);
              }}
            >
              <Eye size={15} />
              {clientPreview ? "Fechar visão do cliente" : "Visão do cliente"}
            </Button>
          )}
        </div>
      )}
      {clientPreview && (
        <div className="vp-preview-banner">
          <Eye size={16} />
          Versão publicada para o cliente. Alterações do rascunho não aparecem aqui.
        </div>
      )}
      <div className="vp-workarea">
        <aside className="vp-index">
          <div className="vp-index-head">
            <span>CAPÍTULOS</span>
            {editable && (
              <ToolButton
                label="Adicionar seção"
                onClick={() => {
                  const s = newSection();
                  change({ ...row.document, sections: [...row.document.sections, s] });
                  setActive(s.id);
                  setEditSection(s);
                }}
              >
                <Plus size={17} />
              </ToolButton>
            )}
          </div>
          <nav aria-label="Capítulos do documento">
            {d?.sections.map((s, i) => (
              <div
                key={s.id}
                className={`vp-index-row ${section?.id === s.id ? "active" : ""}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag.current?.kind === "secao")
                    change({
                      ...row.document,
                      sections: moveItem(row.document.sections, drag.current.id, i),
                    });
                  drag.current = null;
                }}
              >
                <button
                  className="vp-index-link"
                  onClick={() => {
                    setActive(s.id);
                    setPanel(null);
                  }}
                  aria-current={section?.id === s.id ? "step" : undefined}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <b>{s.title}</b>
                    <small>
                      {s.blocks.filter(blockFilled).length}/{s.blocks.length} preenchidos
                    </small>
                  </div>
                  {s.visible ? <Eye size={13} /> : <Lock size={13} />}
                </button>
                {editable && section?.id === s.id && (
                  <div className="vp-index-tools">
                    <span
                      draggable
                      onDragStart={() => {
                        drag.current = { kind: "secao", id: s.id };
                      }}
                      title="Arrastar seção"
                    >
                      <GripVertical size={15} />
                    </span>
                    <ToolButton
                      label="Mover seção para cima"
                      disabled={i === 0}
                      onClick={() =>
                        change({
                          ...row.document,
                          sections: moveItem(row.document.sections, s.id, i - 1),
                        })
                      }
                    >
                      <ArrowUp size={15} />
                    </ToolButton>
                    <ToolButton
                      label="Mover seção para baixo"
                      disabled={i === (d?.sections.length ?? 0) - 1}
                      onClick={() =>
                        change({
                          ...row.document,
                          sections: moveItem(row.document.sections, s.id, i + 1),
                        })
                      }
                    >
                      <ArrowDown size={15} />
                    </ToolButton>
                    <ToolButton
                      label="Duplicar seção"
                      onClick={() => {
                        const copy = {
                          ...structuredClone(s),
                          id: newId(),
                          legacyId: undefined,
                          title: `${s.title} · cópia`,
                          visible: false,
                          blocks: s.blocks.map((b) => ({ ...structuredClone(b), id: newId() })),
                        };
                        change({ ...row.document, sections: [...row.document.sections, copy] });
                        setActive(copy.id);
                      }}
                    >
                      <Copy size={15} />
                    </ToolButton>
                  </div>
                )}
              </div>
            ))}
          </nav>
          {undo && editable && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                change(undo);
                setUndo(null);
              }}
            >
              <RotateCcw size={15} />
              Desfazer exclusão
            </Button>
          )}
        </aside>
        <main className="vp-content">
          {publication.isLoading && clientPreview ? (
            <Skeleton h={300} />
          ) : !section ? (
            <EmptyState
              icon={clientPreview ? "lock" : "layers"}
              title={clientPreview ? "Nenhum capítulo publicado" : "Novo plano ou consulta"}
              actions={
                editable ? (
                  <Button icon="plus" onClick={() => setTemplatePicker(true)}>Criar plano ou consulta</Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <header className="vp-section-head">
                <div>
                  <span className="vp-chapter-number">
                    CAPÍTULO{" "}
                    {String((d?.sections.findIndex((s) => s.id === section.id) ?? 0) + 1).padStart(
                      2,
                      "0",
                    )}
                  </span>
                  <h2>{section.title}</h2>
                  {section.description && <p>{section.description}</p>}
                </div>
                {editable && (
                  <div className="vp-inline-tools">
                    <ToolButton
                      label="Editar seção"
                      onClick={() => setEditSection(structuredClone(section))}
                    >
                      <Pencil size={17} />
                    </ToolButton>
                    <ToolButton
                      label="Excluir seção"
                      onClick={() => setPendingDelete({ kind: "secao", id: section.id })}
                    >
                      <Trash2 size={17} />
                    </ToolButton>
                  </div>
                )}
              </header>
              {section.blocks.map((b, i) => (
                <article
                  key={b.id}
                  className="vp-block"
                  data-block-id={b.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag.current?.kind === "bloco")
                      updateSection({
                        ...section,
                        blocks: moveItem(section.blocks, drag.current.id, i),
                      });
                    drag.current = null;
                  }}
                >
                  {editable && (
                    <div className="vp-block-tools">
                      <span
                        draggable
                        onDragStart={() => {
                          drag.current = { kind: "bloco", id: b.id };
                        }}
                        title="Arrastar bloco"
                      >
                        <GripVertical size={17} />
                      </span>
                      <span>{blockMeta(b.type).label}</span>
                      <div>
                        <ToolButton
                          label={`Mover ${b.title} para cima`}
                          disabled={i === 0}
                          onClick={() =>
                            updateSection({
                              ...section,
                              blocks: moveItem(section.blocks, b.id, i - 1),
                            })
                          }
                        >
                          <ArrowUp size={15} />
                        </ToolButton>
                        <ToolButton
                          label={`Mover ${b.title} para baixo`}
                          disabled={i === section.blocks.length - 1}
                          onClick={() =>
                            updateSection({
                              ...section,
                              blocks: moveItem(section.blocks, b.id, i + 1),
                            })
                          }
                        >
                          <ArrowDown size={15} />
                        </ToolButton>
                        <ToolButton label={`Editar ${b.title}`} onClick={() => setEditBlock(b)}>
                          <Pencil size={15} />
                        </ToolButton>
                        <ToolButton
                          label={`Duplicar ${b.title}`}
                          onClick={() => {
                            const copy = {
                              ...structuredClone(b),
                              id: newId(),
                              title: `${b.title} · cópia`,
                            };
                            const blocks = [...section.blocks];
                            blocks.splice(i + 1, 0, copy);
                            updateSection({ ...section, blocks });
                          }}
                        >
                          <Copy size={15} />
                        </ToolButton>
                        <ToolButton
                          label={`Excluir ${b.title}`}
                          onClick={() => setPendingDelete({ kind: "bloco", id: b.id })}
                        >
                          <Trash2 size={15} />
                        </ToolButton>
                      </div>
                    </div>
                  )}
                  <BlockView block={b} />
                </article>
              ))}
              {editable && (
                <button
                  className="vp-add-block"
                  onClick={() => {
                    setPickerSearch("");
                    setPicker(true);
                  }}
                >
                  <Plus size={18} />
                  Adicionar bloco
                </button>
              )}
              {editable && (
                <div className="vp-section-footer">
                  <button onClick={() => setPanel(panel === "comentarios" ? null : "comentarios")}>
                    <MessageSquare size={16} />
                    Comentários da equipe
                  </button>
                  <button onClick={() => setPanel(panel === "historico" ? null : "historico")}>
                    <History size={16} />
                    Histórico
                  </button>
                </div>
              )}
              {((panel && canEdit) || (!canEdit && canSuggest)) && (
                <div className="vp-discussion">
                  {panel === "historico" ? (
                    <>
                      {(events.data ?? [])
                        .filter((e) => e.kind === "versao")
                        .map((e) => (
                          <div key={e.id}>
                            <b>{e.author_name}</b>
                            <p>{e.body}</p>
                            <time>{new Date(e.created_at).toLocaleString("pt-BR")}</time>
                          </div>
                        ))}
                      {section.legacyId && (
                        <Versions
                          slug={plan.brand.slug}
                          section={plan.sections.find((s) => s.id === section.legacyId)!}
                        />
                      )}
                    </>
                  ) : (
                    <>
                      {canEdit &&
                        (events.data ?? [])
                          .filter(
                            (e) =>
                              e.kind !== "versao" && (!e.section_id || e.section_id === section.id),
                          )
                          .map((e) => (
                            <div key={e.id}>
                              <b>{e.author_name}</b>
                              <p>{e.body}</p>
                              <time>{new Date(e.created_at).toLocaleString("pt-BR")}</time>
                            </div>
                          ))}
                      {canEdit &&
                        section.legacyId &&
                        plan.sections.some((s) => s.id === section.legacyId) && (
                          <Comments
                            slug={plan.brand.slug}
                            section={plan.sections.find((s) => s.id === section.legacyId)!}
                          />
                        )}
                      <TextArea
                        label={canEdit ? "Comentário interno" : "Sugestão para a equipe"}
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                      <Button size="sm" disabled={!comment.trim()} loading={busy} onClick={send}>
                        {canEdit ? "Comentar" : "Enviar sugestão"}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>
      <Modal
        open={picker}
        onClose={() => setPicker(false)}
        title="Adicionar bloco"
        sub={section?.title}
      >
        <Field
          label="Buscar tipo de bloco"
          value={pickerSearch}
          icon="search"
          onChange={(e) => setPickerSearch(e.target.value)}
        />
        <div className="vp-block-picker">
          {BLOCK_TYPES.filter((t) =>
            `${t.label} ${t.group}`.toLocaleLowerCase().includes(pickerSearch.toLocaleLowerCase()),
          ).map((t) => (
            <button
              key={t.value}
              onClick={() => {
                if (!section) return;
                const block = newBlock(t.value as BlockType);
                updateSection({ ...section, blocks: [...section.blocks, block] });
                setPicker(false);
                setEditBlock(block);
              }}
            >
              <div className={`vp-block-mini ${t.value}`} aria-hidden="true">
                <span />
                <i />
                <i />
                <i />
              </div>
              <b>{t.label}</b>
              <small>{t.group}</small>
              <ChevronRight size={15} />
            </button>
          ))}
        </div>
        {!BLOCK_TYPES.some((t) =>
          `${t.label} ${t.group}`.toLocaleLowerCase().includes(pickerSearch.toLocaleLowerCase()),
        ) && <p>Nenhum bloco encontrado.</p>}
      </Modal>
      {editBlock && (
        <BlockEditor
          key={editBlock.id}
          initial={editBlock}
          plan={plan}
          onClose={() => setEditBlock(null)}
          onSave={(b) => {
            if (section)
              updateSection({
                ...section,
                blocks: section.blocks.map((x) => (x.id === b.id ? b : x)),
              });
            setEditBlock(null);
          }}
        />
      )}
      <Drawer
        open={!!editSection}
        onClose={() => setEditSection(null)}
        title="Editar seção"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditSection(null)}>
              Cancelar
            </Button>
            <Button
              disabled={!editSection?.title.trim()}
              onClick={() => {
                if (editSection) updateSection(editSection);
                setEditSection(null);
              }}
            >
              Aplicar alterações
            </Button>
          </>
        }
      >
        {editSection && (
          <>
            <Field
              label="Título da seção"
              value={editSection.title}
              maxLength={300}
              onChange={(e) => setEditSection({ ...editSection, title: e.target.value })}
            />
            <TextArea
              label="Descrição"
              value={editSection.description}
              onChange={(e) => setEditSection({ ...editSection, description: e.target.value })}
            />
            <Select
              label="Etapa do plano"
              value={editSection.stage}
              onChange={(stage) => setEditSection({ ...editSection, stage })}
              options={[
                { value: "alicerce", label: "Alicerce" },
                { value: "estrutura", label: "Base estratégica" },
                { value: "comunicacao", label: "Comunicação e comercial" },
                { value: "acabamento", label: "Direção criativa" },
                { value: "conhecimento", label: "Estudos e diagnóstico" },
              ]}
            />
            {row.kind === "plano" && (
              <Switch
                checked={editSection.visible}
                onChange={(visible) => setEditSection({ ...editSection, visible })}
                label="Incluir na publicação para o cliente"
              />
            )}
            <TextArea
              label="Notas internas"
              value={editSection.notes}
              onChange={(e) => setEditSection({ ...editSection, notes: e.target.value })}
            />
          </>
        )}
      </Drawer>
      <TemplatePicker open={templatePicker} onClose={() => { setTemplatePicker(false); setLinkExternal(false); }} name={plan.brand.name} kind={row.kind} append={row.document.sections.length > 0} linkOnly={linkExternal} onApply={async (document, kind) => {
        await flush();
        const previous = current.current;
        const creating = previous.document.sections.length === 0;
        const next = { ...previous, kind: creating ? kind : previous.kind, document: creating ? document : { ...previous.document, ...(document.external ? { external: document.external } : {}), sections: [...previous.document.sections, ...document.sections] } };
        const saved = await saveVisualPlan(next, author);
        if (creating && kind !== previous.kind) {
          try { await setClientPlanKind(plan.brand.id, kind); }
          catch (error) {
            const restored = await saveVisualPlan({ ...saved, kind: previous.kind, document: previous.document }, author);
            current.current = restored; setRow(restored);
            throw error;
          }
        }
        current.current = saved; setRow(saved); if (document.sections[0]) setActive(document.sections[0].id);
        qc.setQueryData(["visual-plan", plan.brand.id, "team"], saved);
        await qc.invalidateQueries({ queryKey: ["plan-kind"] });
        toast.success(linkExternal ? "Arquivo vinculado ao plano" : creating ? "Documento criado" : "Modelo adicionado");
      }} />
      <Modal open={saveModel} onClose={() => setSaveModel(false)} title="Salvar como modelo" footer={<><Button variant="secondary" onClick={() => setSaveModel(false)}>Cancelar</Button><Button loading={busy} disabled={!modelName.trim()} onClick={async () => {
        setBusy(true); setModelError("");
        try {
          const document = instantiateTemplate(current.current.document, true);
          document.title = modelName.trim(); document.period = "";
          await savePlan(null, { name: modelName.trim(), type: modelType, stages: templateStages(document), visual_document: document });
          await qc.invalidateQueries({ queryKey: ["plan-templates"] });
          setSaveModel(false); toast.success("Modelo salvo para os próximos clientes");
        } catch (error) { setModelError(error instanceof Error ? error.message : "Não foi possível salvar o modelo."); }
        finally { setBusy(false); }
      }}>Salvar modelo</Button></>}>
        <Field label="Nome do modelo" value={modelName} maxLength={300} onChange={(event) => setModelName(event.target.value)} />
        <Select label="Tipo" value={modelType} onChange={setModelType} options={PLANNING_TYPES.map((type) => ({ value: type.key, label: type.label }))} />
        <p className="e-caption">Salva capítulos, blocos e formatos. Textos preenchidos, anexos, vínculos e notas deste cliente não são incluídos.</p>
        {modelError && <p role="alert">{modelError}</p>}
      </Modal>
      <Modal open={setup} onClose={() => setSetup(false)} title="Documento estratégico">
        <Field
          label="Título do documento"
          value={newTitle}
          maxLength={300}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <Field
          label="Período"
          value={row.document.period}
          onChange={(e) => change({ ...row.document, period: e.target.value })}
        />
        <Select
          label="Status do documento"
          value={row.document.status}
          onChange={(v) => change({ ...row.document, status: v as VisualDocument["status"] })}
          options={[
            { value: "rascunho", label: "Rascunho" },
            { value: "revisao", label: "Em revisão" },
            { value: "concluido", label: "Concluído" },
          ]}
        />
        <Button
          disabled={!newTitle.trim()}
          onClick={() => {
            change({ ...row.document, title: newTitle.trim() });
            setSetup(false);
          }}
        >
          Salvar identificação
        </Button>
        <div className="vp-model-options">
          <Select
            label="Adicionar estrutura"
            value={newModel}
            onChange={setNewModel}
            options={[
              { value: "modelo", label: "Modelo Plano 360" },
              { value: "branco", label: "Seção em branco" },
            ]}
          />
          <Button
            variant="secondary"
            onClick={() => {
              const sections = newModel === "modelo" ? template360().sections : [newSection()];
              change({ ...row.document, sections: [...row.document.sections, ...sections] });
              setActive(sections[0].id);
              setSetup(false);
            }}
          >
            {newModel === "modelo" ? <LayoutTemplate size={16} /> : <FileText size={16} />}Adicionar
            ao documento
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        title={`Excluir ${pendingDelete?.kind === "secao" ? "seção" : "bloco"}?`}
        tone="danger"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={remove}>
              Excluir
            </Button>
          </>
        }
      >
        <p>A exclusão pode ser desfeita durante esta edição.</p>
      </Modal>
      <Drawer
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Exportar PDF"
        eyebrow={row.kind === "consulta" ? "Consulta interna" : "Plano estratégico"}
        footer={
          <>
            <Button
              variant="secondary"
              loading={busy}
              disabled={!exportIds.length}
              onClick={() => buildPdf(false)}
            >
              Gerar prévia
            </Button>
            <Button
              loading={busy}
              disabled={!exportIds.length}
              onClick={() =>
                exportBlob ? downloadPlanPdf(exportBlob, row.document.title) : buildPdf(true)
              }
            >
              <Download size={16} />
              Baixar PDF
            </Button>
          </>
        }
      >
        <div className="vp-export-chapters">
          {row.document.sections.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={exportIds.includes(s.id)}
                onChange={(e) => {
                  setExportIds(
                    e.target.checked ? [...exportIds, s.id] : exportIds.filter((id) => id !== s.id),
                  );
                  setExportBlob(null);
                  setPdfUrl(null);
                }}
              />
              <span>{s.title}</span>
            </label>
          ))}
        </div>
        <Switch
          checked={incomplete}
          label="Incluir blocos a preencher"
          onChange={(v) => {
            setIncomplete(v);
            setExportBlob(null);
            setPdfUrl(null);
          }}
        />
        {pdfUrl && <iframe title="Prévia do PDF" src={pdfUrl} className="vp-pdf-preview" />}
      </Drawer>
    </div>
  );
}
