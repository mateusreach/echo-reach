import { z } from "zod";
import type { PlanData } from "./plan-data";

export const BLOCK_TYPES = [
  {
    value: "texto",
    label: "Texto e manifesto",
    icon: "fileText",
    group: "Narrativa",
    fields: ["Texto"],
  },
  {
    value: "imagem",
    label: "Imagem e texto",
    icon: "image",
    group: "Referências",
    fields: ["Descrição"],
  },
  {
    value: "galeria",
    label: "Galeria e moodboard",
    icon: "image",
    group: "Referências",
    fields: ["Direção visual"],
  },
  {
    value: "canal",
    label: "Diagnóstico por canal",
    icon: "chart",
    group: "Análise",
    fields: ["Canal", "Situação atual", "Evidências", "Pontos de atenção", "Oportunidades"],
  },
  {
    value: "comparacao",
    label: "Atual e desejado",
    icon: "layers",
    group: "Análise",
    fields: ["Cenário atual", "Cenário desejado"],
  },
  {
    value: "concorrente",
    label: "Concorrente e benchmark",
    icon: "search",
    group: "Análise",
    fields: ["Posicionamento", "Forças", "Limitações", "Evidências", "Oportunidades"],
  },
  {
    value: "publico",
    label: "Público e persona",
    icon: "users",
    group: "Análise",
    fields: [
      "Perfil",
      "Motivações",
      "Comportamento",
      "Dores",
      "Desejos",
      "Objeções",
      "Oportunidades",
    ],
  },
  {
    value: "matriz",
    label: "Matriz estratégica",
    icon: "grid",
    group: "Análise",
    fields: ["Forças", "Fraquezas", "Rupturas", "Oportunidades"],
  },
  {
    value: "funil",
    label: "Funil e jornada",
    icon: "compass",
    group: "Estratégia",
    fields: ["Leitura estratégica"],
  },
  {
    value: "pilares",
    label: "Pilares e territórios",
    icon: "layers",
    group: "Estratégia",
    fields: ["Síntese"],
  },
  {
    value: "maturidade",
    label: "Evolução da marca",
    icon: "target",
    group: "Estratégia",
    fields: ["Estágio atual", "Critérios de evolução"],
  },
  {
    value: "indicadores",
    label: "Indicadores e gráficos",
    icon: "chart",
    group: "Análise",
    fields: ["Unidade", "Período", "Leitura estratégica"],
  },
  {
    value: "tabela",
    label: "Tabela de análise",
    icon: "grid",
    group: "Análise",
    fields: ["Leitura estratégica"],
  },
  {
    value: "campanha",
    label: "Campanha e proposta",
    icon: "megaphone",
    group: "Estratégia",
    fields: [
      "Objetivo",
      "Público",
      "Narrativa",
      "Conceito",
      "Formatos",
      "Período",
      "Ação comercial",
      "Resultado esperado",
    ],
  },
  {
    value: "cronograma",
    label: "Cronograma comercial",
    icon: "calendar",
    group: "Execução",
    fields: ["Período"],
  },
  {
    value: "acao",
    label: "Plano de ação",
    icon: "checkCircle",
    group: "Execução",
    fields: ["Ação", "Vínculo estratégico", "Responsável", "Prazo", "Prioridade", "Status"],
  },
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number]["value"];
export type PlanKind = "plano" | "consulta";
const short = z.string().max(300);
const attachment = z.object({
  id: short,
  name: short,
  url: z.string().max(4000000),
  caption: short,
  source: short,
  link: z.string().max(2000),
  mime: short,
});
const blockSchema = z.object({
  id: short,
  type: z.enum(BLOCK_TYPES.map((t) => t.value) as [BlockType, ...BlockType[]]),
  title: short,
  layout: z.enum(["inteiro", "colunas", "imagem-texto"]),
  fields: z.record(z.string().max(50000)),
  items: z
    .array(
      z.object({
        id: short,
        label: short,
        text: z.string().max(10000),
        value: z.string().max(100),
      }),
    )
    .max(100),
  columns: z.array(short).max(20),
  rows: z.array(z.array(z.string().max(5000)).max(20)).max(300),
  files: z.array(attachment).max(50),
  chart: z.enum(["barras", "linhas", "distribuicao", "numeros"]),
  evidence: z.enum(["observado", "meta", "hipotese", "projecao"]),
  source: z.string().max(2000),
  link: z.object({ kind: z.enum(["objetivo", "estrategia", "campanha"]), id: short }).nullable(),
});
export type PlanBlock = z.infer<typeof blockSchema>;
export type PlanFile = z.infer<typeof attachment>;
const sectionSchema = z.object({
  id: short,
  title: short,
  stage: short,
  description: z.string().max(5000),
  visible: z.boolean(),
  notes: z.string().max(20000),
  blocks: z.array(blockSchema).max(200),
  legacyId: short.optional(),
});
export type VisualSection = z.infer<typeof sectionSchema>;
const documentSchema = z.object({
  title: z.string().min(1).max(300),
  period: short,
  status: z.enum(["rascunho", "revisao", "concluido"]),
  external: z.object({ type: z.enum(["echo", "figma", "documento"]), url: z.string().url().max(2000), label: short, approvalPath: short }).optional(),
  sections: z.array(sectionSchema).max(100),
});
export type VisualDocument = z.infer<typeof documentSchema>;
export type VisualPlan = {
  brand_id: string;
  kind: PlanKind;
  document: VisualDocument;
  version: number;
  updated_at: string;
  published_at: string | null;
};
export const newId = () => crypto.randomUUID();
export const cleanDocument = (d: VisualDocument) => documentSchema.parse(d);
export const blockMeta = (type: BlockType) => BLOCK_TYPES.find((b) => b.value === type)!;
export function newBlock(type: BlockType, title?: string): PlanBlock {
  const meta = blockMeta(type);
  const labels =
    type === "funil"
      ? ["Atrair", "Ensinar", "Inspirar", "Converter"]
      : type === "pilares"
        ? ["Pilar 1", "Pilar 2", "Pilar 3"]
        : type === "maturidade"
          ? ["Atual", "Próximo passo", "Longo prazo"]
          : type === "cronograma"
            ? ["Abril", "Maio", "Junho"]
            : type === "indicadores"
              ? ["Indicador 1", "Indicador 2", "Indicador 3"]
              : [];
  return {
    id: newId(),
    type,
    title: title ?? meta.label,
    layout: "inteiro",
    fields: Object.fromEntries(meta.fields.map((f) => [f, ""])),
    items: labels.map((label) => ({ id: newId(), label, text: "", value: "" })),
    columns: type === "tabela" ? ["Critério", "Atual", "Proposta"] : [],
    rows: type === "tabela" ? [["", "", ""]] : [],
    files: [],
    chart: "barras",
    evidence: "hipotese",
    source: "",
    link: null,
  };
}
export function newSection(title = "Nova seção", stage = "conhecimento"): VisualSection {
  return { id: newId(), title, stage, description: "", visible: false, notes: "", blocks: [] };
}
export function blockFilled(b: PlanBlock): boolean {
  return (
    Object.values(b.fields).some((v) => v.trim()) ||
    b.items.some((i) => i.text.trim() || i.value.trim()) ||
    b.rows.some((r) => r.some((v) => v.trim())) ||
    b.files.length > 0
  );
}
export function documentProgress(d: VisualDocument) {
  const blocks = d.sections.flatMap((s) => s.blocks);
  const filled = blocks.filter(blockFilled).length;
  return {
    filled,
    total: blocks.length,
    percent: blocks.length ? Math.round((filled / blocks.length) * 100) : 0,
  };
}
export function publicDocument(d: VisualDocument): VisualDocument {
  return {
    ...structuredClone(d),
    sections: d.sections
      .filter((s) => s.visible)
      .map((s) => ({ ...structuredClone(s), notes: "" })),
  };
}
export function moveItem<T extends { id: string }>(items: T[], id: string, to: number): T[] {
  const from = items.findIndex((i) => i.id === id);
  if (from < 0 || to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
export function fromLegacy(plan: PlanData): VisualDocument {
  return {
    title: `Plano estratégico · ${plan.brand.name}`,
    period: "2026",
    status: "rascunho",
    sections: plan.sections.map((s) => ({
      ...newSection(s.title, s.stage),
      id: s.id,
      legacyId: s.id,
      visible: true,
      blocks: ((s.fields ?? []) as unknown as { label: string; value?: string }[]).map((f) => ({
        ...newBlock("texto", f.label),
        fields: { Texto: String(f.value ?? "") },
      })),
    })),
  };
}

export function template360(): VisualDocument {
  const section = (title: string, stage: string, types: [BlockType, string][]) => ({
    ...newSection(title, stage),
    blocks: types.map(([type, name]) => newBlock(type, name)),
  });
  return {
    title: "Plano Publicitário 360",
    period: "2026",
    status: "rascunho",
    sections: [
      section("Diagnóstico profundo da marca", "conhecimento", [
        ["canal", "Comunicação atual"],
        ["funil", "Jornada de compra"],
        ["comparacao", "Percepção da marca"],
        ["concorrente", "Concorrência e referências"],
        ["publico", "Público, dores e desejos"],
        ["matriz", "Forças, fraquezas, rupturas e oportunidades"],
        ["maturidade", "Maturidade da marca"],
      ]),
      section("Base estratégica", "estrutura", [
        ["pilares", "DNA da marca"],
        ["texto", "Propósito"],
        ["pilares", "Atributos e personalidade"],
        ["pilares", "Arquétipos e territórios emocionais"],
        ["pilares", "Pilares narrativos"],
        ["comparacao", "Posicionamento"],
        ["texto", "Tom de voz e vocabulário"],
        ["texto", "Manifesto"],
      ]),
      section("Estratégia de comunicação", "comunicacao", [
        ["funil", "Lógica dos conteúdos"],
        ["tabela", "Pilares e jornada"],
        ["texto", "Diretrizes de comunicação"],
      ]),
      section("Direção de conteúdo e criação", "acabamento", [
        ["pilares", "Formatos e vídeos"],
        ["campanha", "Modelos de campanha"],
        ["pilares", "Quadros fixos"],
        ["texto", "Práticas a evitar"],
        ["galeria", "Linguagem visual"],
      ]),
      section("Plano comercial", "comunicacao", [
        ["cronograma", "Prioridades do 2º trimestre"],
        ["campanha", "Campanha prioritária"],
        ["acao", "Ações comerciais"],
        ["texto", "3º trimestre · a preencher"],
        ["texto", "4º trimestre · a preencher"],
      ]),
    ],
  };
}

/** Conteúdo qualitativo do PDF; indicadores numéricos permanecem em aberto. */
export function finaExample(): VisualDocument {
  const d = template360();
  d.title = "Fina Fragrância · Plano Publicitário 360";
  const find = (type: BlockType) =>
    d.sections.flatMap((s) => s.blocks).find((b) => b.type === type)!;
  const channel = find("canal");
  channel.fields = {
    Canal: "Instagram, WhatsApp e loja física",
    "Situação atual":
      "O Instagram apresenta produtos, conteúdos institucionais e vídeos simples. O WhatsApp oferece atendimento individual e didático. A loja física foi repaginada e organizada.",
    Evidências: "Diagnóstico qualitativo do Plano Publicitário 360 da Fina Fragrância.",
    "Pontos de atenção":
      "Os produtos de maior giro não ficam claros no primeiro contato. A comunicação ainda precisa mostrar as aplicações das matérias-primas.",
    Oportunidades: "Ensinar receitas, apresentar produtos finais e facilitar a compra por kits.",
  };
  channel.evidence = "observado";
  const comparison = find("comparacao");
  comparison.fields = {
    "Cenário atual":
      "Casa das essências, reconhecida pela qualidade dos produtos e pelo atendimento.",
    "Cenário desejado":
      "O lugar onde se aprende a criar, perfumar e cuidar. Referência criativa e educacional na região.",
  };
  const competitor = find("concorrente");
  competitor.title = "Big Essências · referência regional";
  competitor.fields = {
    Posicionamento: "Variedade, e-commerce e empreendedorismo artesanal.",
    Forças: "Estrutura digital\nVariedade de produtos\nCursos e eventos",
    Limitações: "Comunicação transacional e pouco sensorial, segundo a análise do plano.",
    Evidências:
      "Análise qualitativa presente no documento de referência; validar antes da publicação.",
    Oportunidades: "Construir autoridade técnica, curadoria e experiência sensorial.",
  };
  const audience = find("publico");
  audience.title = "Empreendedoras da perfumaria artesanal";
  audience.fields = {
    Perfil: "Mulheres entre 25 e 50 anos, interessadas em empreender ou complementar renda.",
    Motivações: "Criar produtos para vender e encontrar fornecedores confiáveis.",
    Comportamento: "Compram essências, frascos e insumos; valorizam orientação técnica.",
    Dores: "Medo de errar na produção e desperdiçar ingredientes.",
    Desejos: "Autonomia, renda extra e produtos autorais.",
    Objeções: "Complexidade, preço e insegurança para começar.",
    Oportunidades: "Cursos, kits de produção e conteúdo educativo.",
  };
  find("matriz").fields = {
    Forças: "Autoridade técnica\nDiversidade de produtos\nRelacionamento com clientes",
    Fraquezas: "Comunicação pouco estratégica\nAtendimento manual\nEnsino não estruturado",
    Rupturas: "Venda por kits\nTrilhas de aprendizado\nClube de benefícios",
    Oportunidades: "Comunidade de criadores\nConteúdo educativo\nExperimentação de essências",
  };
  const maturity = find("maturidade");
  maturity.fields = {
    "Estágio atual": "Marca especialista local em consolidação",
    "Critérios de evolução":
      "Estruturar soluções, ensino e comunidade antes de ampliar a presença regional.",
  };
  maturity.items.forEach((item, i) => {
    item.label = ["Especialista local", "Especialista estruturada", "Autoridade regional"][i];
    item.text = [
      "Reconhecimento e atendimento",
      "Kits e trilhas de aprendizado",
      "Comunidade e expansão",
    ][i];
  });
  const dna = d.sections[1].blocks[0];
  dna.fields.Síntese = "Criar experiências através dos aromas.";
  dna.items = ["Criação", "Sensorialidade", "Cuidado", "Conhecimento"].map((label) => ({
    id: newId(),
    label,
    text: "",
    value: "",
  }));
  d.sections[1].blocks[1].fields.Texto =
    "Permitir que pessoas criem, perfumem e cuidem, com conhecimento, matéria-prima e inspiração.";
  const funnel = d.sections[2].blocks[0];
  funnel.items.forEach((item, i) => {
    item.text = [
      "Despertar curiosidade",
      "Mostrar como produzir",
      "Gerar desejo de criar",
      "Apresentar o kit para começar",
    ][i];
  });
  const campaign = d.sections[4].blocks[1];
  campaign.title = "Aromas que viram presente";
  campaign.fields = {
    Objetivo: "Facilitar a compra de kits e presentes aromáticos.",
    Público: "Clientes que buscam presentes com significado.",
    Narrativa: "Alguns presentes não se compram prontos. Eles são criados.",
    Conceito: "Criação, cuidado e experiência sensorial.",
    Formatos: "Vídeos educativos, kits e referências de aplicação.",
    Período: "1 a 11 de maio · conforme documento de referência",
    "Ação comercial": "Kits presenteáveis de aromatizador, vela e perfume para casa.",
    "Resultado esperado":
      "Aumento de ticket médio, venda de kits e fluxo na loja; metas numéricas a definir.",
  };
  const schedule = find("cronograma");
  schedule.items.forEach((item, i) => {
    item.text = [
      "12 anos da Fina Fragrância; produção para o Dia das Mães",
      "Aromas que viram presente; preparação para o Dia dos Namorados",
      "Experiências aromáticas; Casa Aconchegante",
    ][i];
  });
  const gallery = find("galeria");
  gallery.files = [
    {
      id: newId(),
      name: "Espaço 360",
      url: "/echo/plano-360-referencia.png",
      caption: "Identidade de apresentação presente no PDF de referência",
      source: "PLANO 360 FF.pdf",
      link: "",
      mime: "image/png",
    },
  ];
  d.sections.forEach((s) => {
    s.visible = true;
    s.blocks.forEach((b) => {
      b.source = "Plano Publicitário 360 · Fina Fragrância · 2026";
    });
  });
  return d;
}
