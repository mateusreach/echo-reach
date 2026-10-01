import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../primitives";
import { Field, TextArea, Select } from "../controls";
import { Drawer } from "../overlays";
import { blockMeta, newId, moveItem, type PlanBlock } from "@/lib/visual-plan-model";
import { loadLibrary } from "@/lib/library-data";
import { uploadPlanFile } from "@/lib/plan-assets";
import type { PlanData } from "@/lib/plan-data";
import { BlockView, EVIDENCE } from "./block-view";

export function ToolButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className="e-btn ghost sm icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function BlockEditor({
  initial,
  plan,
  onClose,
  onSave,
}: {
  initial: PlanBlock;
  plan: PlanData;
  onClose: () => void;
  onSave: (b: PlanBlock) => void;
}) {
  const [b, setB] = useState<PlanBlock>(() => structuredClone(initial));
  const [library, setLibrary] = useState(false);
  const [search, setSearch] = useState("");
  const [upload, setUpload] = useState<{ done: number; total: number; error?: string } | null>(
    null,
  );
  const input = useRef<HTMLInputElement>(null);
  const q = useQuery({
    queryKey: ["plan-library", plan.brand.slug],
    queryFn: () => loadLibrary(plan.brand.slug),
    enabled: library,
  });
  const meta = blockMeta(b.type);
  const uploadFiles = async (files: File[]) => {
    setUpload({ done: 0, total: files.length });
    try {
      for (let i = 0; i < files.length; i++) {
        const file = await uploadPlanFile(files[i], plan.brand.id);
        setB((current) => ({ ...current, files: [...current.files, file] }));
        setUpload({ done: i + 1, total: files.length });
      }
    } catch (error) {
      setUpload((current) => ({
        ...current!,
        error: error instanceof Error ? error.message : "Falha ao enviar arquivo.",
      }));
    }
  };
  const links = [
    ...plan.objectives.map((o) => ({ value: `objetivo:${o.id}`, label: `Objetivo · ${o.title}` })),
    ...plan.initiatives.map((s) => ({
      value: `estrategia:${s.id}`,
      label: `Estratégia · ${s.title}`,
    })),
    ...plan.campaigns.map((c) => ({ value: `campanha:${c.id}`, label: `Campanha · ${c.title}` })),
  ];
  const setField = (label: string, value: string) =>
    setB((current) => ({ ...current, fields: { ...current.fields, [label]: value } }));
  return (
    <Drawer
      open
      onClose={onClose}
      title={b.title || meta.label}
      eyebrow={meta.label}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            icon="check"
            disabled={!b.title.trim() || (!!upload && upload.done < upload.total && !upload.error)}
            onClick={() => onSave(b)}
          >
            Aplicar alterações
          </Button>
        </>
      }
    >
      <Field
        label="Título do bloco"
        value={b.title}
        maxLength={300}
        onChange={(e) => setB({ ...b, title: e.target.value })}
      />
      <div className="grid-2">
        <Select
          label="Composição"
          value={b.layout}
          onChange={(v) => setB({ ...b, layout: v as PlanBlock["layout"] })}
          options={[
            { value: "inteiro", label: "Largura completa" },
            { value: "colunas", label: "Duas colunas" },
            { value: "imagem-texto", label: "Imagem e texto" },
          ]}
        />
        <Select
          label="Natureza da informação"
          value={b.evidence}
          onChange={(v) => setB({ ...b, evidence: v as PlanBlock["evidence"] })}
          options={Object.entries(EVIDENCE).map(([value, label]) => ({ value, label }))}
        />
      </div>
      {b.type === "texto" && (
        <Select
          label="Formatação"
          value={b.fields.__formato || "paragrafos"}
          onChange={(v) => setField("__formato", v)}
          options={[
            { value: "paragrafos", label: "Parágrafos" },
            { value: "lista", label: "Lista" },
            { value: "citacao", label: "Citação" },
            { value: "destaque", label: "Destaque" },
          ]}
        />
      )}
      {meta.fields.map((label) =>
        label === "Status" ? (
          <Select
            key={label}
            label={label}
            value={b.fields[label] || ""}
            onChange={(v) => setField(label, v)}
            options={["Planejada", "Em andamento", "Bloqueada", "Concluída"].map((label) => ({
              label,
              value: label,
            }))}
          />
        ) : label === "Prioridade" ? (
          <Select
            key={label}
            label={label}
            value={b.fields[label] || ""}
            onChange={(v) => setField(label, v)}
            options={["Baixa", "Média", "Alta"].map((label) => ({ label, value: label }))}
          />
        ) : (
          <TextArea
            key={label}
            label={label}
            value={b.fields[label] ?? ""}
            rows={label === "Texto" ? 8 : 3}
            maxLength={50000}
            onChange={(e) => setField(label, e.target.value)}
          />
        ),
      )}
      {["funil", "pilares", "maturidade", "indicadores", "cronograma"].includes(b.type) && (
        <div className="vp-editor-items">
          {b.type === "indicadores" && (
            <Select
              label="Visualização"
              value={b.chart}
              onChange={(v) => setB({ ...b, chart: v as PlanBlock["chart"] })}
              options={[
                { value: "barras", label: "Barras" },
                { value: "linhas", label: "Linhas" },
                { value: "distribuicao", label: "Distribuição" },
                { value: "numeros", label: "Somente indicadores" },
              ]}
            />
          )}
          {b.items.map((item, i) => (
            <div key={item.id} className="vp-editor-item">
              <div className="vp-inline-tools">
                <b>{String(i + 1).padStart(2, "0")}</b>
                <ToolButton
                  label={`Mover item ${i + 1} para cima`}
                  disabled={i === 0}
                  onClick={() => setB({ ...b, items: moveItem(b.items, item.id, i - 1) })}
                >
                  <ArrowUp size={16} />
                </ToolButton>
                <ToolButton
                  label={`Mover item ${i + 1} para baixo`}
                  disabled={i === b.items.length - 1}
                  onClick={() => setB({ ...b, items: moveItem(b.items, item.id, i + 1) })}
                >
                  <ArrowDown size={16} />
                </ToolButton>
                <ToolButton
                  label={`Remover item ${i + 1}`}
                  onClick={() => setB({ ...b, items: b.items.filter((x) => x.id !== item.id) })}
                >
                  <Trash2 size={16} />
                </ToolButton>
              </div>
              <Field
                label={`Nome do item ${i + 1}`}
                value={item.label}
                onChange={(e) =>
                  setB({
                    ...b,
                    items: b.items.map((x) =>
                      x.id === item.id ? { ...x, label: e.target.value } : x,
                    ),
                  })
                }
              />
              {b.type === "indicadores" ? (
                <Field
                  label={`Valor do item ${i + 1}`}
                  type="number"
                  step="any"
                  value={item.value}
                  onChange={(e) =>
                    setB({
                      ...b,
                      items: b.items.map((x) =>
                        x.id === item.id ? { ...x, value: e.target.value } : x,
                      ),
                    })
                  }
                />
              ) : (
                <TextArea
                  label={`Descrição do item ${i + 1}`}
                  value={item.text}
                  rows={3}
                  onChange={(e) =>
                    setB({
                      ...b,
                      items: b.items.map((x) =>
                        x.id === item.id ? { ...x, text: e.target.value } : x,
                      ),
                    })
                  }
                />
              )}
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            icon="plus"
            disabled={b.items.length >= 100}
            onClick={() =>
              setB({ ...b, items: [...b.items, { id: newId(), label: "", text: "", value: "" }] })
            }
          >
            Adicionar item
          </Button>
        </div>
      )}
      {b.type === "tabela" && (
        <div className="vp-table-editor">
          <div className="vp-table-wrap">
            <table>
              <thead>
                <tr>
                  {b.columns.map((c, j) => (
                    <th key={j}>
                      <Field
                        label={`Coluna ${j + 1}`}
                        value={c}
                        onChange={(e) =>
                          setB({
                            ...b,
                            columns: b.columns.map((x, k) => (k === j ? e.target.value : x)),
                          })
                        }
                      />
                      <ToolButton
                        label={`Remover coluna ${j + 1}`}
                        disabled={b.columns.length === 1}
                        onClick={() =>
                          setB({
                            ...b,
                            columns: b.columns.filter((_, k) => k !== j),
                            rows: b.rows.map((r) => r.filter((_, k) => k !== j)),
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </ToolButton>
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, i) => (
                  <tr key={i}>
                    {b.columns.map((_, j) => (
                      <td key={j}>
                        <textarea
                          className="e-input"
                          aria-label={`Linha ${i + 1}, coluna ${j + 1}`}
                          value={row[j] || ""}
                          onChange={(e) =>
                            setB({
                              ...b,
                              rows: b.rows.map((r, k) =>
                                k === i
                                  ? b.columns.map((_, col) =>
                                      col === j ? e.target.value : r[col] || "",
                                    )
                                  : r,
                              ),
                            })
                          }
                        />
                      </td>
                    ))}
                    <td>
                      <ToolButton
                        label={`Remover linha ${i + 1}`}
                        onClick={() => setB({ ...b, rows: b.rows.filter((_, k) => k !== i) })}
                      >
                        <Trash2 size={16} />
                      </ToolButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="vp-inline-tools">
            <Button
              size="sm"
              variant="secondary"
              icon="plus"
              disabled={b.rows.length >= 300}
              onClick={() => setB({ ...b, rows: [...b.rows, b.columns.map(() => "")] })}
            >
              Adicionar linha
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon="plus"
              disabled={b.columns.length >= 20}
              onClick={() =>
                setB({ ...b, columns: [...b.columns, ""], rows: b.rows.map((r) => [...r, ""]) })
              }
            >
              Adicionar coluna
            </Button>
          </div>
        </div>
      )}
      <Field
        label="Fonte da análise"
        value={b.source}
        placeholder="Pesquisa, briefing ou documento de referência"
        onChange={(e) => setB({ ...b, source: e.target.value })}
      />
      <Select
        label="Vínculo com o planejamento"
        value={b.link ? `${b.link.kind}:${b.link.id}` : ""}
        onChange={(v) => {
          const [kind, id] = v.split(":");
          setB({
            ...b,
            link: v ? { kind: kind as NonNullable<PlanBlock["link"]>["kind"], id } : null,
          });
        }}
        options={[{ value: "", label: "Sem vínculo" }, ...links]}
      />
      <div
        className="vp-uploads"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void uploadFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <div className="vp-inline-tools">
          <Button
            variant="secondary"
            icon="upload"
            disabled={!!upload && upload.done < upload.total && !upload.error}
            onClick={() => input.current?.click()}
          >
            Anexar arquivos
          </Button>
          <Button variant="ghost" icon="layers" onClick={() => setLibrary(!library)}>
            Biblioteca da marca
          </Button>
        </div>
        <input
          type="file"
          multiple
          hidden
          ref={input}
          onChange={(e) => {
            void uploadFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {upload && (
          <div role="status" className="e-caption">
            {upload.error || `${upload.done} de ${upload.total} arquivos enviados`}
            <progress value={upload.done} max={upload.total} />
          </div>
        )}
      </div>
      {library && (
        <div className="vp-library-picker">
          <Field
            label="Buscar referência"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            icon="search"
          />
          {q.isLoading ? (
            <p>Carregando referências…</p>
          ) : q.error ? (
            <Button variant="secondary" onClick={() => q.refetch()}>
              Tentar novamente
            </Button>
          ) : (
            <>
              {(q.data?.refs ?? [])
                .filter((r) => r.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
                .map((r) => (
                  <button
                    key={r.id}
                    className="vp-reference-pick"
                    onClick={() => {
                      const url = r.cover_url || r.attachments?.[0]?.url;
                      if (!url) {
                        toast.error("Esta referência não possui arquivo anexado.");
                        return;
                      }
                      setB((current) => ({
                        ...current,
                        files: [
                          ...current.files,
                          {
                            id: newId(),
                            name: r.title,
                            caption: r.description || r.title,
                            source: "Biblioteca da marca",
                            link: r.links?.[0]?.url || "",
                            url,
                            mime: "image/jpeg",
                          },
                        ],
                      }));
                      setLibrary(false);
                    }}
                  >
                    {r.cover_url && <img src={r.cover_url} alt="" />}
                    <span>{r.title}</span>
                    <Plus size={16} />
                  </button>
                ))}
              {!(q.data?.refs ?? []).some((r) =>
                r.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
              ) && <p className="e-caption">Nenhuma referência encontrada.</p>}
            </>
          )}
        </div>
      )}
      {b.files.map((file, i) => (
        <div className="vp-editor-item" key={file.id}>
          <div className="vp-inline-tools">
            <b>{file.name}</b>
            <ToolButton
              label={`Mover arquivo ${i + 1} para cima`}
              disabled={!i}
              onClick={() => setB({ ...b, files: moveItem(b.files, file.id, i - 1) })}
            >
              <ArrowUp size={16} />
            </ToolButton>
            <ToolButton
              label={`Remover arquivo ${i + 1}`}
              onClick={() => setB({ ...b, files: b.files.filter((f) => f.id !== file.id) })}
            >
              <Trash2 size={16} />
            </ToolButton>
          </div>
          {["caption", "source", "link"].map((field) => (
            <Field
              key={field}
              label={{ caption: "Legenda", source: "Origem", link: "Link da origem" }[field]}
              value={file[field as "caption" | "source" | "link"]}
              onChange={(e) =>
                setB({
                  ...b,
                  files: b.files.map((f) =>
                    f.id === file.id ? { ...f, [field]: e.target.value } : f,
                  ),
                })
              }
            />
          ))}
        </div>
      ))}
      <details className="vp-live-preview">
        <summary>Prévia do bloco</summary>
        <BlockView block={b} />
      </details>
    </Drawer>
  );
}
