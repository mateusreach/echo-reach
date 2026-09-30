import type { ExecItem } from "./settings-data";

// Processos do anexo 30/09. Antecedências são padrões editáveis.
export const AGENCY_WORKFLOW_TEMPLATES: { name: string; kind: string; tasks: ExecItem[] }[] = [
  {
    "name": "Feed do Instagram",
    "kind": "content_cycle",
    "tasks": [
      {
        "title": "Estratégia Direção",
        "sector": "Planejamento",
        "days_before": 22,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Estratégia Equipe",
        "sector": "Planejamento",
        "days_before": 21,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Conteúdo",
        "sector": "Planejamento",
        "days_before": 20,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 1",
        "sector": "Planejamento",
        "days_before": 19,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Troca com Cliente",
        "sector": "Planejamento",
        "days_before": 18,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Documento de Conteúdo",
        "sector": "Planejamento",
        "days_before": 17,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Roteiros",
        "sector": "Planejamento",
        "days_before": 16,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 2",
        "sector": "Planejamento",
        "days_before": 15,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento de Produção",
        "sector": "Planejamento",
        "days_before": 14,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Produção de Conteúdo",
        "sector": "Planejamento",
        "days_before": 13,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Briefing",
        "sector": "Criação / Entrega",
        "days_before": 12,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 3",
        "sector": "Criação / Entrega",
        "days_before": 11,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Legendas",
        "sector": "Criação / Entrega",
        "days_before": 10,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Vídeos",
        "sector": "Criação / Entrega",
        "days_before": 9,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Artes",
        "sector": "Criação / Entrega",
        "days_before": 8,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Apresentação",
        "sector": "Criação / Entrega",
        "days_before": 7,
        "requires_review": false,
        "like_approval": true,
        "material_type": "carrossel"
      },
      {
        "title": "Avaliação Interna Final",
        "sector": "Criação / Entrega",
        "days_before": 6,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Externa",
        "sector": "Criação / Entrega",
        "days_before": 5,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento",
        "sector": "Criação / Entrega",
        "days_before": 2,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Controle de Métricas",
        "sector": "Criação / Entrega",
        "days_before": 0,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      }
    ]
  },
  {
    "name": "Stories Posts Fixos",
    "kind": "content_cycle",
    "tasks": [
      {
        "title": "Definição de Estratégia e Conteúdo",
        "sector": "Planejamento",
        "days_before": 14,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 1",
        "sector": "Planejamento",
        "days_before": 13,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Troca com Cliente",
        "sector": "Planejamento",
        "days_before": 12,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Recepção de Material",
        "sector": "Planejamento",
        "days_before": 11,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Briefing",
        "sector": "Criação / Entrega",
        "days_before": 10,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Vídeos",
        "sector": "Criação / Entrega",
        "days_before": 9,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Artes",
        "sector": "Criação / Entrega",
        "days_before": 8,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Apresentação",
        "sector": "Criação / Entrega",
        "days_before": 7,
        "requires_review": false,
        "like_approval": true,
        "material_type": "stories"
      },
      {
        "title": "Avaliação Interna Final",
        "sector": "Criação / Entrega",
        "days_before": 6,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Externa",
        "sector": "Criação / Entrega",
        "days_before": 5,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento",
        "sector": "Criação / Entrega",
        "days_before": 2,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Controle de Métricas",
        "sector": "Criação / Entrega",
        "days_before": 0,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      }
    ]
  },
  {
    "name": "Stories Gravação Semanal",
    "kind": "content_cycle",
    "tasks": [
      {
        "title": "Definição de Estratégia e Conteúdo",
        "sector": "Planejamento",
        "days_before": 17,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 1",
        "sector": "Planejamento",
        "days_before": 16,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Troca com Cliente",
        "sector": "Planejamento",
        "days_before": 15,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Recepção de Material",
        "sector": "Planejamento",
        "days_before": 14,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Planejamento de Gravação",
        "sector": "Planejamento",
        "days_before": 13,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento do Cliente",
        "sector": "Planejamento",
        "days_before": 12,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Produção de Conteúdo",
        "sector": "Planejamento",
        "days_before": 11,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Briefing",
        "sector": "Criação / Entrega",
        "days_before": 10,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Vídeos",
        "sector": "Criação / Entrega",
        "days_before": 9,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Artes",
        "sector": "Criação / Entrega",
        "days_before": 8,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Apresentação",
        "sector": "Criação / Entrega",
        "days_before": 7,
        "requires_review": false,
        "like_approval": true,
        "material_type": "stories"
      },
      {
        "title": "Avaliação Interna Final",
        "sector": "Criação / Entrega",
        "days_before": 6,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Externa",
        "sector": "Criação / Entrega",
        "days_before": 5,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento",
        "sector": "Criação / Entrega",
        "days_before": 2,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Controle de Métricas",
        "sector": "Criação / Entrega",
        "days_before": 0,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      }
    ]
  },
  {
    "name": "Stories Dicas",
    "kind": "content_cycle",
    "tasks": [
      {
        "title": "Definição de Estratégia e Conteúdo",
        "sector": "Planejamento",
        "days_before": 12,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 1",
        "sector": "Planejamento",
        "days_before": 11,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Troca com Cliente",
        "sector": "Planejamento",
        "days_before": 10,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Recepção de Material",
        "sector": "Planejamento",
        "days_before": 9,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Briefing",
        "sector": "Criação / Entrega",
        "days_before": 8,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Apresentação",
        "sector": "Criação / Entrega",
        "days_before": 7,
        "requires_review": false,
        "like_approval": true,
        "material_type": "stories"
      },
      {
        "title": "Avaliação Interna Final",
        "sector": "Criação / Entrega",
        "days_before": 6,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Externa",
        "sector": "Criação / Entrega",
        "days_before": 5,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Controle de Métricas",
        "sector": "Criação / Entrega",
        "days_before": 0,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      }
    ]
  },
  {
    "name": "Gestão do TikTok",
    "kind": "content_cycle",
    "tasks": [
      {
        "title": "Estratégia Direção",
        "sector": "Planejamento",
        "days_before": 23,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Estratégia Equipe",
        "sector": "Planejamento",
        "days_before": 22,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Conteúdo",
        "sector": "Planejamento",
        "days_before": 21,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 1",
        "sector": "Planejamento",
        "days_before": 20,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Troca com Cliente",
        "sector": "Planejamento",
        "days_before": 19,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Documento de Conteúdo",
        "sector": "Planejamento",
        "days_before": 18,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Roteiros",
        "sector": "Planejamento",
        "days_before": 17,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 2",
        "sector": "Planejamento",
        "days_before": 16,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento de Produção",
        "sector": "Planejamento",
        "days_before": 15,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Produção de Conteúdo",
        "sector": "Planejamento",
        "days_before": 14,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Briefing",
        "sector": "Criação / Entrega",
        "days_before": 13,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Interna 3",
        "sector": "Criação / Entrega",
        "days_before": 12,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Edição de Fotos Cadastro Produtos",
        "sector": "Criação / Entrega",
        "days_before": 11,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Solicitação Cadastro de Produtos",
        "sector": "Criação / Entrega",
        "days_before": 10,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Legendas",
        "sector": "Criação / Entrega",
        "days_before": 9,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Vídeos",
        "sector": "Criação / Entrega",
        "days_before": 8,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Apresentação",
        "sector": "Criação / Entrega",
        "days_before": 7,
        "requires_review": false,
        "like_approval": true,
        "material_type": "video"
      },
      {
        "title": "Avaliação Interna Final",
        "sector": "Criação / Entrega",
        "days_before": 6,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Avaliação Externa",
        "sector": "Criação / Entrega",
        "days_before": 5,
        "requires_review": true,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Confirmação Cadastro de Produtos",
        "sector": "Criação / Entrega",
        "days_before": 4,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Agendamento",
        "sector": "Criação / Entrega",
        "days_before": 2,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      },
      {
        "title": "Controle de Métricas",
        "sector": "Criação / Entrega",
        "days_before": 0,
        "requires_review": false,
        "like_approval": false,
        "material_type": null
      }
    ]
  }
];
