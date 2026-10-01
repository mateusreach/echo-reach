# Ajustes do PDF — revisão direta no código

Referência: “Ajustes Echo 01 10.pdf”, sete páginas, e relatos posteriores de navegação/metas. Alterações realizadas na pasta `echo-app`, com envio ao GitHub conectado ao Lovable autorizado pelo usuário. Nenhum convite real foi disparado para a equipe.

## Conferência por pedido

| Pedido | Alteração / situação |
| --- | --- |
| Campo de e-mail perde aparência com autofill (p. 1) | A correção anterior em `components.css` já trata os estados autofill; mantida. Validação com preenchimento real de gerenciador de senhas ainda necessária. |
| Meta sem conclusão/checklist (p. 1) | Novo controle compartilhado na Home e Workspace: meta manual com concluir/reabrir, checklist com etapas nomeadas, progresso automático mantido para tarefas/entregas. Metas antigas podem mudar modalidade pelo botão Configurar conclusão. Ocorrências semanais preservam as etapas já iniciadas. Requer a nova migração para persistir no banco publicado. |
| Home muito larga, agenda lateral, metas visuais (p. 2) | Largura limitada a 1200 px, miniagenda lateral de 320 px, metas com anel e controles, fluxo em coluna no celular. |
| Nome em itálico (p. 2) | Removido `em` decorativo e a regra de itálico; nome usa `span.home-person` com estilo normal. |
| Solicitações para delegar fora da Home (p. 2) | `RequestInbox` retirado da Home e preservado no Workspace. |
| Atalhos úteis (p. 2) | Tarefas, agenda e planejamento no conteúdo; criação de trabalho permanece no Workspace. |
| Brand poluído por cobertura/contrato (p. 3) | Galeria `/brand` implementada anteriormente foi preservada; nova entrada da marca concentra plano, pilares, ideias e campanhas. |
| Abrir cliente já dentro do Brand (p. 4) | `/b/:slug/` agora é a visão geral do Brand, com ligações diretas. Retorno à galeria não passa pelo cadastro administrativo. |
| Categoria clicável para alimentar ideias (p. 5) | Nome abre ideias filtradas por categoria; botão contextual cria ideia com categoria definida. Hierarquia existente de pilares/categorias preservada. |
| Filtros delicados e cores (p. 5) | Busca/pilar/categoria em primeiro nível, demais filtros recolhidos; preferências da lista preservadas na sessão. Cor configurável de categoria, com marcador e nome. Requer coluna `color` da nova migração. |
| Plano no Brand e 360 (p. 5) | Rotas e `PlanView` compartilhado existentes preservados; campanhas permanecem no ambiente em que foram abertas, entrada do Brand destaca Plano, textos extensos usam editor maior e objetivos incluem semestre. Isso não equivale a um sistema novo de versões publicadas por ciclo. |
| MAPA (pedido posterior substitui p. 5) | React Flow instalado; painéis estratégicos por marca, modelos, conexões, edição, referência ao planejamento, compartilhamento de leitura e arquivamento. Ver `mapa-brand.md`. Requer migração `20261001130000_brand_maps.sql`. |
| Menus repetidos e dock apagado (p. 6) | Dock preservado, contrastado e sem Criar; lateral compartilhada por contexto. Subáreas da Biblioteca e do Espaço 360 ficam na lateral; Configurações não duplica sua própria navegação. Mobile expande seções por botão. |
| Menu de status cortado (p. 7) | Primitivo flutuante com portal já corrigido anteriormente; preservado para selects, menus e drawers. |
| Like suspenso | Mantida suspensão; leitura de seu estado foi separada da sessão. Falha/timeout de configuração do Like fecha apenas o Like e não impede resolver os outros acessos. |
| Convites e gestão única | Fluxos anteriores de cadastro/envio/reenvio e central preservados. Envio real depende de implantação, configuração do Auth e teste em caixa controlada; nenhum convite real foi enviado nesta revisão. |

## Banco

Aplicar, após conferir o histórico do ambiente, as migrações novas:
`supabase/migrations/20261001120000_echo_metas_checklist_categorias.sql` e
`supabase/migrations/20261001130000_brand_maps.sql`.

Ela amplia os tipos de meta, adiciona as etapas, cria ocorrências semanais com RLS e uma função autorizada de marcar/desmarcar, e acrescenta cor à categoria. Não apaga registros. As migrações anteriores de convites, Brand e bloqueio do Like continuam dependendo de conferência no ambiente publicado; não foram aplicadas por esta sessão.

## Validação

- Testes unitários: progresso, recorrência, snapshot das etapas, reabertura, vazio e metas automáticas.
- Banco PostgreSQL de teste (PGlite): migração, repetição idempotente, separação de semanas, reabertura, rejeição de etapa/semana inválida e isolamento de outra agência. Não é validação do banco real.
- Checagem de RLS: todas as 71 tabelas com RLS; nenhuma função SECURITY DEFINER sem search_path.
- Tipos: `tsc --noEmit -p .` aprovado incluindo a campanha compartilhada e o menu 360.
- Build de produção aprovado após a última revisão (`vite build`, saída Nitro).
- Navegador real, dados de demonstração: nome sem itálico, dock, checklist 0/2 → 1/2 → 2/2 → 1/2, concluir/reabrir meta, criar meta, Brand direto, categoria filtrada, central de convites e navegação mobile sem transbordamento. Nenhum erro JavaScript.
- Campanhas no Brand e 360: contexto preservado, aba Like desativada, dez seções do 360 navegáveis, lateral mobile recolhida após escolha e nenhuma rolagem horizontal. Nenhum erro JavaScript após corrigir a renderização inicial da galeria Brand.
- 10 verificações de metas e 6 testes de escala de calendário aprovados.

Scripts reproduzíveis: `tests/ui/agency-flows.cjs` e `tests/ui/campaign-flows.cjs`. Exigem Playwright (`playwright/test`) e servidor **em modo demonstração**, sem credenciais Supabase. Use `ECHO_URL` para a URL local; `PLAYWRIGHT_MODULE` e `CHROME_EXECUTABLE` permitem usar uma instalação externa. Não executar esses testes de escrita em produção.

## Limites explícitos

Os recursos adicionais propostos no documento anterior — ciclos completos de planos com publicação de snapshots, controle editorial de rascunhos compartilhados e revisão integral das integrações externas — não estavam todos implementados no código recebido. Não foram declarados concluídos nesta correção. O foco desta entrega é resolver as regressões e os pedidos concretos do PDF preservando os fluxos existentes.
