import { z } from "zod";
import type { Node, Edge, Viewport } from "@xyflow/react";

export const MAP_KINDS = [
  { value: "objetivo", label: "Objetivo", color: "#7661dc" },
  { value: "estrategia", label: "Estratégia", color: "#5078d5" },
  { value: "campanha", label: "Campanha", color: "#d28435" },
  { value: "acao", label: "Ação", color: "#2e927b" },
  { value: "anuncio", label: "Anúncio", color: "#bf6388" },
  { value: "conteudo", label: "Conteúdo", color: "#937044" },
  { value: "publico", label: "Público", color: "#697caa" },
  { value: "indicador", label: "Indicador", color: "#64833c" },
  { value: "nota", label: "Nota livre", color: "#7c7d87" },
] as const;
export type MapKind = (typeof MAP_KINDS)[number]["value"];
export const MAP_STATUS = [
  { value: "ideia", label: "Ideia" },
  { value: "planejado", label: "Planejado" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "concluido", label: "Concluído" },
];
const text = (max: number) => z.string().max(max);
const dataSchema = z.object({
  title: z.string().trim().min(1, "Dê um título a cada bloco.").max(180),
  kind: z.enum([
    "objetivo",
    "estrategia",
    "campanha",
    "acao",
    "anuncio",
    "conteudo",
    "publico",
    "indicador",
    "nota",
  ]),
  description: text(5000).default(""),
  owner: text(120).default(""),
  due: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/)
    .default(""),
  status: z.enum(["ideia", "planejado", "em_andamento", "concluido"]).default("ideia"),
  metric: text(300).default(""),
  budget: text(120).default(""),
  source: z
    .object({ kind: z.enum(["objetivo", "estrategia", "campanha"]), id: text(100).min(1) })
    .optional(),
});
export type MapNodeData = z.infer<typeof dataSchema> & Record<string, unknown>;
export type MapNode = Node<MapNodeData, "brandMap">;
export type MapEdge = Edge;
export type MapDocument = { nodes: MapNode[]; edges: MapEdge[]; viewport: Viewport };
const coordinate = z.number().finite().min(-1000000).max(1000000);
const documentSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: text(100).min(1),
        type: z.literal("brandMap"),
        position: z.object({ x: coordinate, y: coordinate }),
        data: dataSchema,
      }),
    )
    .max(500),
  edges: z
    .array(
      z.object({
        id: text(220).min(1),
        source: text(100),
        target: text(100),
        label: text(120).optional(),
        type: z.literal("smoothstep").default("smoothstep"),
      }),
    )
    .max(1500),
  viewport: z.object({ x: coordinate, y: coordinate, zoom: z.number().min(0.1).max(3) }),
});
export function cleanMap(doc: MapDocument): MapDocument {
  const parsed = documentSchema.parse(doc);
  const ids = new Set(parsed.nodes.map((n) => n.id));
  if (ids.size !== parsed.nodes.length) throw new Error("Há blocos com o mesmo identificador.");
  const edgeIds = new Set(parsed.edges.map((e) => e.id));
  if (
    edgeIds.size !== parsed.edges.length ||
    parsed.edges.some((e) => !ids.has(e.source) || !ids.has(e.target) || e.source === e.target)
  )
    throw new Error("Há conexões inválidas no painel.");
  return parsed as MapDocument;
}
export function mapNode(kind: MapKind, title: string, position = { x: 0, y: 0 }): MapNode {
  return {
    id: crypto.randomUUID(),
    type: "brandMap",
    position,
    data: {
      kind,
      title,
      description: "",
      owner: "",
      due: "",
      status: "ideia",
      metric: "",
      budget: "",
    },
  };
}
export const MAP_TEMPLATES = [
  { value: "livre", label: "Painel livre", description: "Comece do zero e conecte suas ideias." },
  {
    value: "estrategia",
    label: "Estratégia da marca",
    description: "Objetivo → estratégia → campanha → ações e indicadores.",
  },
  {
    value: "campanha",
    label: "Campanha de lançamento",
    description: "Público, mensagem, conteúdo, mídia e mensuração.",
  },
  {
    value: "anuncios",
    label: "Mídia paga",
    description: "Públicos, hipóteses de criativos, verba e resultado esperado.",
  },
  {
    value: "conteudo",
    label: "Plano de conteúdo",
    description: "Estratégia editorial, ideias, distribuição e aprendizado.",
  },
] as const;
export function mapTemplate(template: string): MapDocument {
  const specs: Record<string, [MapKind, string, number | null][]> = {
    livre: [],
    estrategia: [
      ["objetivo", "Qual resultado queremos alcançar?", null],
      ["estrategia", "Como a marca vai chegar lá?", 0],
      ["campanha", "Qual campanha materializa a estratégia?", 1],
      ["acao", "Próxima ação e responsável", 2],
      ["indicador", "Como medir o resultado?", 0],
    ],
    campanha: [
      ["campanha", "Nome e proposta da campanha", null],
      ["publico", "Para quem e qual necessidade?", 0],
      ["conteudo", "Mensagem e conteúdo principal", 0],
      ["anuncio", "Distribuição e investimento", 2],
      ["acao", "Lançamento e próximos passos", 0],
      ["indicador", "Critério de sucesso", 0],
    ],
    anuncios: [
      ["objetivo", "Resultado esperado da mídia", null],
      ["publico", "Público e etapa da jornada", 0],
      ["anuncio", "Hipótese de criativo A", 1],
      ["anuncio", "Hipótese de criativo B", 1],
      ["acao", "Teste, verba e período", 2],
      ["indicador", "Métrica para decidir o próximo teste", 4],
    ],
    conteudo: [
      ["estrategia", "Pilar e mensagem da marca", null],
      ["publico", "Dúvida ou desejo do público", 0],
      ["conteudo", "Ideia e formato", 1],
      ["acao", "Produção, revisão e distribuição", 2],
      ["indicador", "O que vamos aprender?", 3],
    ],
  };
  const rows = specs[template] ?? specs.livre;
  const nodes = rows.map(([kind, title], i) =>
    mapNode(kind, title, { x: (i % 3) * 310, y: Math.floor(i / 3) * 260 }),
  );
  const edges = rows.flatMap(([, , parent], i) =>
    parent === null
      ? []
      : [
          {
            id: crypto.randomUUID(),
            source: nodes[parent].id,
            target: nodes[i].id,
            type: "smoothstep",
            label: "orienta",
          },
        ],
  );
  return { nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } };
}
/** Organização previsível por etapa. Ciclos são permitidos para representar aprendizado. */
export function organizeMap(nodes: MapNode[]): MapNode[] {
  const column: Record<MapKind, number> = {
    objetivo: 0,
    publico: 0,
    estrategia: 1,
    campanha: 2,
    conteudo: 3,
    anuncio: 3,
    acao: 4,
    indicador: 5,
    nota: 5,
  };
  const rows = new Map<number, number>();
  return nodes.map((n) => {
    const col = column[n.data.kind];
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    return { ...n, position: { x: col * 310, y: row * 260 } };
  });
}
export function mapChecks(nodes: MapNode[], edges: MapEdge[]) {
  const active = nodes.filter((n) => n.data.status !== "concluido");
  return [
    ...(!nodes.some((n) => n.data.kind === "objetivo")
      ? ["Defina um objetivo para orientar as decisões."]
      : []),
    ...(!nodes.some((n) => n.data.kind === "indicador" || n.data.metric.trim())
      ? ["Escolha um indicador para medir o resultado."]
      : []),
    ...active
      .filter(
        (n) =>
          ["acao", "anuncio", "conteudo"].includes(n.data.kind) &&
          (!n.data.owner.trim() || !n.data.due),
      )
      .map(
        (n) => `“${n.data.title}” precisa de ${!n.data.owner.trim() ? "responsável" : "prazo"}.`,
      ),
    ...nodes
      .filter((n) => nodes.length > 1 && !edges.some((e) => e.source === n.id || e.target === n.id))
      .map((n) => `“${n.data.title}” ainda está sem conexão.`),
  ];
}
