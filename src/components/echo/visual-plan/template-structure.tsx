import { useState } from "react";
import { Button } from "../primitives";
import { Field, Select } from "../controls";
import { BLOCK_TYPES, newBlock, newSection, moveItem, type VisualDocument } from "@/lib/visual-plan-model";
import { starterTemplate } from "@/lib/visual-plan-templates";
import { BlockView } from "./block-view";

export function TemplateStructure({ document, disabled, onChange }: {
  document: VisualDocument; disabled: boolean; onChange: (document: VisualDocument) => void;
}) {
  const [base, setBase] = useState("360");
  const [preview, setPreview] = useState<string | null>(null);
  const patchSection = (index: number, patch: Partial<VisualDocument["sections"][number]>) =>
    onChange({ ...document, sections: document.sections.map((section, i) => i === index ? { ...section, ...patch } : section) });
  return <div className="stack-lg">
    {!disabled && <div className="e-row wrap"><Select label="Estrutura base" value={base} onChange={setBase} options={[
      { value: "360", label: "Plano 360" }, { value: "impulse", label: "Impulse" },
      { value: "comunicacao", label: "Comunicação" }, { value: "publicitario", label: "Publicitário" },
    ]} /><Button variant="secondary" icon="plus" onClick={() => onChange({ ...document, sections: [...document.sections, ...starterTemplate(base).sections] })}>Adicionar estrutura base</Button></div>}
    {document.sections.map((section, index) => <section className="vp-template-section" key={section.id}>
      <div className="e-row wrap">
        <Field label={`Capítulo ${index + 1}`} value={section.title} disabled={disabled} maxLength={300} onChange={(event) => patchSection(index, { title: event.target.value })} />
        {!disabled && <div className="e-row"><Button variant="ghost" icon="chevUp" aria-label="Subir capítulo do modelo" disabled={index === 0} onClick={() => onChange({ ...document, sections: moveItem(document.sections, section.id, index - 1) })} /><Button variant="ghost" icon="chevDown" aria-label="Descer capítulo do modelo" disabled={index === document.sections.length - 1} onClick={() => onChange({ ...document, sections: moveItem(document.sections, section.id, index + 1) })} /><Button variant="ghost" icon="trash" aria-label="Excluir capítulo do modelo" onClick={() => onChange({ ...document, sections: document.sections.filter((item) => item.id !== section.id) })} /></div>}
      </div>
      {section.blocks.map((block, blockIndex) => <div key={block.id} className="vp-template-block">
        <div className="vp-template-block-fields">
          <Field label="Título do bloco" value={block.title} disabled={disabled} maxLength={300} onChange={(event) => patchSection(index, { blocks: section.blocks.map((item) => item.id === block.id ? { ...item, title: event.target.value } : item) })} />
          <Select label="Elemento visual" value={block.type} disabled={disabled} options={BLOCK_TYPES.map((type) => ({ value: type.value, label: type.label }))} onChange={(value) => patchSection(index, { blocks: section.blocks.map((item) => item.id === block.id ? { ...newBlock(value as typeof block.type, item.title), id: item.id } : item) })} />
          <Select label="Apresentação" value={block.layout} disabled={disabled} options={[{ value: "inteiro", label: "Inteiro" }, { value: "colunas", label: "Colunas" }, { value: "imagem-texto", label: "Imagem e texto" }]} onChange={(value) => patchSection(index, { blocks: section.blocks.map((item) => item.id === block.id ? { ...item, layout: value as typeof block.layout } : item) })} />
        </div>
        <div className="e-row"><Button variant="ghost" icon="eye" aria-label="Prévia do bloco" onClick={() => setPreview(preview === block.id ? null : block.id)} />
          {!disabled && <><Button variant="ghost" icon="chevUp" aria-label="Subir bloco do modelo" disabled={blockIndex === 0} onClick={() => patchSection(index, { blocks: moveItem(section.blocks, block.id, blockIndex - 1) })} /><Button variant="ghost" icon="chevDown" aria-label="Descer bloco do modelo" disabled={blockIndex === section.blocks.length - 1} onClick={() => patchSection(index, { blocks: moveItem(section.blocks, block.id, blockIndex + 1) })} /><Button variant="ghost" icon="trash" aria-label="Excluir bloco do modelo" onClick={() => patchSection(index, { blocks: section.blocks.filter((item) => item.id !== block.id) })} /></>}
        </div>
        {preview === block.id && <BlockView block={block} />}
      </div>)}
      {!disabled && <Button variant="secondary" icon="plus" onClick={() => patchSection(index, { blocks: [...section.blocks, newBlock("texto")] })}>Adicionar bloco</Button>}
    </section>)}
    {!disabled && <Button variant="secondary" icon="plus" onClick={() => onChange({ ...document, sections: [...document.sections, newSection("Novo capítulo")] })}>Adicionar capítulo</Button>}
  </div>;
}
