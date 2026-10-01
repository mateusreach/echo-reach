import type { PlanTemplate, TemplateStage } from "./agency-data";
import { cleanDocument, newBlock, newId, newSection, template360, type VisualDocument } from "./visual-plan-model";

export function instantiateTemplate(document: VisualDocument, structureOnly = false): VisualDocument {
  const copy = cleanDocument(structuredClone(document));
  copy.status = "rascunho";
  copy.sections = copy.sections.map((section) => ({
    ...section, id: newId(), legacyId: undefined, notes: "", visible: false,
    ...(structureOnly ? { description: "" } : {}),
    blocks: section.blocks.map((block) => ({
      ...block, id: newId(), link: null,
      ...(structureOnly ? {
        fields: Object.fromEntries(Object.keys(block.fields).map((key) => [key, ""])),
        files: [], source: "", evidence: "hipotese" as const,
        items: block.items.map((item, index) => ({ ...item, id: newId(), label: newBlock(block.type).items[index]?.label ?? `Item ${index + 1}`, text: "", value: "" })),
        rows: block.rows.map((row) => row.map(() => "")),
      } : { items: block.items.map((item) => ({ ...item, id: newId() })) }),
    })),
  }));
  return cleanDocument(copy);
}

export function visualFromTemplate(template: PlanTemplate): VisualDocument {
  if (template.visual_document) return instantiateTemplate(template.visual_document);
  return {
    title: template.name, period: "", status: "rascunho",
    sections: template.stages.flatMap((stage) => stage.sections.map((section) => ({
      ...newSection(section.title, stage.key), description: section.description ?? "",
      blocks: section.fields.map((field) => ({
        ...newBlock("texto", field.label), fields: { Texto: String(field.value ?? "") },
      })),
    }))),
  };
}

export function templateStages(document: VisualDocument): TemplateStage[] {
  return document.sections.map((section) => ({
    key: section.id, title: section.title,
    sections: [{ key: section.id, title: section.title, description: section.description,
      fields: section.blocks.map((block) => ({ key: block.id, label: block.title, type: "texto_longo", value: "" })),
    }],
  }));
}

export function starterTemplate(type: string): VisualDocument {
  if (type === "360") return template360();
  const definitions: [string, Parameters<typeof newBlock>[0], string][] = type === "comunicacao"
    ? [["Diagnóstico", "canal", "Canais e comunicação"], ["Marca e público", "publico", "Público prioritário"], ["Estratégia", "pilares", "Pilares de comunicação"], ["Plano de ação", "cronograma", "Ações e calendário"]]
    : type === "publicitario"
      ? [["Diagnóstico", "comparacao", "Cenário e objetivos"], ["Conceito", "campanha", "Conceito publicitário"], ["Mídia e execução", "tabela", "Canais e investimentos"], ["Resultados", "indicadores", "Indicadores"]]
      : [["Diagnóstico", "texto", "Diagnóstico"], ["Objetivos", "texto", "Objetivos"], ["Ações", "acao", "Plano de ação"]];
  return { title: type === "impulse" ? "Impulse" : "Novo modelo", period: "", status: "rascunho",
    sections: definitions.map(([title, block, label]) => ({ ...newSection(title), blocks: [newBlock(block, label)] })),
  };
}
