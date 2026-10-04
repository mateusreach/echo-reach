import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "../primitives";
import { Field, Select, TextArea } from "../controls";
import { Modal } from "../overlays";
import { listPlans } from "@/lib/settings-data";
import { starterTemplate, visualFromTemplate } from "@/lib/visual-plan-templates";
import { newSection, type PlanKind, type VisualDocument } from "@/lib/visual-plan-model";

export function TemplatePicker({ open, onClose, name, kind, append, linkOnly = false, onApply }: {
  open: boolean; onClose: () => void; name: string; kind: PlanKind; append: boolean; linkOnly?: boolean;
  onApply: (document: VisualDocument, kind: PlanKind) => Promise<void>;
}) {
  const [selected, setSelected] = useState("starter:360");
  const [documentKind, setKind] = useState(kind);
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState("");
  const [source, setSource] = useState<"echo" | "figma" | "documento">("echo");
  const [sourceUrl, setSourceUrl] = useState("");
  const [approvalPath, setApprovalPath] = useState("Cliente revisa no Espaço 360 e aprova pelo Like");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const templates = useQuery({ queryKey: ["plan-templates"], queryFn: listPlans, enabled: open });
  useEffect(() => { if (open) { setKind(kind); setTitle(`${kind === "consulta" ? "Consulta" : "Plano"} · ${name}`); setSource(linkOnly ? "figma" : "echo"); setSourceUrl(""); setError(""); } }, [open, name, kind, linkOnly]);
  const document: VisualDocument | null = linkOnly ? { title: `${kind === "consulta" ? "Consulta" : "Plano"} · ${name}`, period: "", status: "rascunho", sections: [] } : selected === "blank"
    ? { title: "Novo documento", period: "", status: "rascunho" as const, sections: [newSection("Primeiro capítulo")] }
    : selected.startsWith("starter:") ? starterTemplate(selected.slice(8))
      : templates.data?.find((template) => template.id === selected)
        ? visualFromTemplate(templates.data.find((template) => template.id === selected)!) : null;
  return <Modal open={open} onClose={onClose} title={linkOnly ? "Vincular Figma ou arquivo" : append ? "Aplicar modelo" : "Criar plano ou consulta"}
    footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button icon={linkOnly ? "link" : "plus"} loading={busy} disabled={!document || !title.trim()} onClick={async () => {
      if (!document) return;
      setBusy(true); setError("");
      try { if (source !== "echo" && !/^https?:\/\//i.test(sourceUrl.trim())) throw new Error("Informe um link válido para o arquivo externo."); await onApply({ ...document, title: title.trim(), period, ...(source !== "echo" ? { external: { type: source, url: sourceUrl.trim(), label: source === "figma" ? "Arquivo do Figma" : "Documento externo", approvalPath: approvalPath.trim() || "Cliente revisa no link e aprova pelo Like" } } : {}) }, documentKind); onClose(); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível criar."); }
      finally { setBusy(false); }
    }}>{linkOnly ? "Salvar vínculo" : append ? "Adicionar estrutura" : "Criar documento"}</Button></>}>
    {!append && <Select label="Documento" value={documentKind} onChange={(value) => {
      if (title === `Plano · ${name}` || title === `Consulta · ${name}`)
        setTitle(`${value === "consulta" ? "Consulta" : "Plano"} · ${name}`);
      setKind(value as PlanKind);
    }} options={[
      { value: "plano", label: "Plano · pode ser publicado para o cliente" },
      { value: "consulta", label: "Consulta · interna, entregue em PDF" },
    ]} />}
    {!append && <Field label="Nome" value={title} maxLength={300} onChange={(event) => setTitle(event.target.value)} />}
    {!append && <Field label="Período" value={period} maxLength={300} onChange={(event) => setPeriod(event.target.value)} placeholder="Ex.: outubro a dezembro de 2026" />}
    {!linkOnly && <Select label="Modelo" value={selected} onChange={setSelected} options={[
      { value: "blank", label: "Em branco" },
      { value: "starter:360", label: "Plano 360 · estrutura base" },
      { value: "starter:impulse", label: "Impulse · estrutura inicial personalizável" },
      { value: "starter:comunicacao", label: "Comunicação · estrutura base" },
      { value: "starter:publicitario", label: "Publicitário · estrutura base" },
      ...(templates.data ?? []).filter((template) => template.active).map((template) => ({ value: template.id, label: template.name })),
    ]} />}
    <Select label={linkOnly ? "Tipo de arquivo" : "Como construir o plano"} value={source} onChange={(v) => setSource(v as typeof source)} options={[...(!linkOnly ? [{ value: "echo", label: "Construir no Echo" }] : []), { value: "figma", label: "Vincular arquivo do Figma" }, { value: "documento", label: "Vincular documento ou arquivo" }]} />
    {source !== "echo" && <><Field label={source === "figma" ? "Link do arquivo do Figma" : "Link do documento ou arquivo"} value={sourceUrl} placeholder="https://..." onChange={(e) => setSourceUrl(e.target.value)} /><TextArea label="Caminho de aprovação do cliente" value={approvalPath} onChange={(e) => setApprovalPath(e.target.value)} help="Fica salvo no plano para orientar onde o cliente revisa e aprova." rows={3} /></>}
    {!linkOnly && document && <div className="vp-template-preview"><span className="e-caption">{document.sections.length} capítulos · {document.sections.reduce((total, section) => total + section.blocks.length, 0)} blocos</span>
      {document.sections.map((section) => <div key={section.id}>{section.title}</div>)}
    </div>}
    {append && !linkOnly && <p className="e-caption">Os capítulos serão adicionados sem apagar o conteúdo atual.</p>}
    {templates.error && <p role="alert" className="e-caption">Não foi possível carregar os modelos da agência. <button className="e-link" onClick={() => templates.refetch()}>Tentar novamente</button></p>}
    {error && <p role="alert">{error}</p>}
    <a className="e-link" href="/agencia/configuracoes?secao=modelos">Gerenciar modelos da agência</a>
  </Modal>;
}
