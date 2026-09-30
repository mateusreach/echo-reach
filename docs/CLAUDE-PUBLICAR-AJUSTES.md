# Claude — concluir publicação dos ajustes do Echo

## Pedido de Mateus

O Codex deve atualizar apenas a pasta local. Você, Claude, é o responsável pela publicação via GitHub. Use as alterações existentes; não recrie a aplicação nem substitua o design. A referência funcional é `/Users/mateusviana/Downloads/Ajustes Echo 30 09.pdf`.

## Pasta e documentos

- Repositório: `/Users/mateusviana/Documents/Echo 1.0/echo-app`.
- Relatório: `docs/ajustes-2026-09-30.md`.
- Guia da estrutura: `docs/SISTEMA.md`.
- Leia `AGENTS.md` antes de operar o Git. Não reescreva o histórico publicado.

## Antes de publicar

1. Leia o diff e inclua também os novos componentes/documentos/migrações não rastreados. Preserve alterações e commits que já existiam na pasta.
2. Confirme o repositório e a branch efetivamente conectados ao Lovable. Há dois remotos: `origin` aponta para `mateusreach/echo-reach`; `lovable` aponta para `mateusreach/echo-reach-platform`. A branch local `main` já estava 19 commits à frente de `origin/main` antes deste pacote; não faça push indiscriminado dos dois remotos nem use force push.
3. Use a autenticação de publicação disponível na sua sessão. O Codex não fez commit, push ou deploy deste pacote.
4. Instale dependências com o gerenciador/lockfile do projeto apenas se necessário. Na sessão do Codex, o wrapper de pnpm tentou reinstalar dependências; não use o wrapper empacotado do Codex para isso.
5. Execute checagem de tipos, build e a validação adequada dos fluxos antes da publicação. Não exponha chaves administrativas no frontend.

## Banco: ordem obrigatória

Confira o histórico e o esquema do banco conectado ao projeto. As migrações consolidadas 01–05 são anteriores; não as reaplique cegamente sobre um banco existente.

Aplique os arquivos completos, nesta ordem, depois de confirmar os pré-requisitos:

1. `supabase/migrations/20260930000006_echo_operacao_completa.sql`
2. `supabase/migrations/20260930000007_echo_cadastros_reach.sql`

A 06 depende das tabelas de Workspace, solicitações, Like, perfis e das funções existentes `is_agency_for_brand` e `like_notify`. Adiciona:

- `workspace_tasks.like_approval`, `material_type`, `source_template_id`, `template_position` e índice para não duplicar etapas do mesmo modelo.
- Cinco modelos editáveis do PDF, sem sobrescrever modelos existentes de mesmo nome.
- Fila de solicitações, preservação de rascunhos e atribuição atômica via `echo_assign_request(p_request_id, p_owner_id, p_due_date, p_member_id)`.
- Revisão interna antes de enviar ao cliente, sincronização da etapa de avaliação externa, atualização de nomes de perfis e lembrete real via `echo_remind_task`.

A 07 usa a organização do perfil `mateus@reachbrasil.com.br`, com fallback para slug `reach`. Se não encontrar organização, interrompe com erro. Não troque esse destino por uma organização arbitrária.

A migração prepara **cadastros operacionais** de Mateus Viana, Guilherme, Júlia e João. Se não houver conta vinculada, as tarefas podem ser organizadas por nome; isso não equivale a acesso autenticado. Complete o fluxo de acesso da equipe com Mateus conforme necessário, sem inventar senhas. Não anuncie que convites foram enviados sem confirmar o envio.

Regenera os tipos Supabase depois da aplicação, mantendo compatibilidade com os novos campos/RPCs. Os tipos locais já incluem as alterações para compilar antes da aplicação.

Confirme a existência do bucket privado `reach-files` e das políticas previstas para upload. Não torne o bucket público como atalho.

## Validação funcional na sua etapa

Use registros identificados de validação em ambiente adequado, sem alterar entregas reais apenas para testar:

- Criar cliente sem tarefas; editar logo/capa; criar demanda sem modelo e vê-la na lista.
- Criar demanda com cada modelo, conferir ordem, prazos e total de etapas; aplicar novamente e confirmar que não duplica; editar uma etapa do ciclo.
- Criar tarefa avulsa e vinculada; atribuir a perfil e cadastro operacional; conferir agenda e cronograma.
- Enviar solicitação pelo cliente, confirmar demanda e fila; delegar e confirmar saída da fila e atribuição. Salvar rascunho deve ficar fora da execução.
- Encaminhar tarefa/reunião do Espaço 360 ao Workspace; reenviar a mesma origem não pode duplicar demanda.
- Criar/editar estratégia e campanha com usuário autorizado, incluindo descrição e canais online/offline.
- Guardar ideia pelo cliente e pela agência sem categoria; classificar depois na biblioteca.
- Preparar material no Workspace/Like; envio antes de revisão deve falhar; depois da revisão deve permitir. Decisão do cliente deve atualizar o material e a avaliação externa da demanda.
- Registrar lembrete e conferir a notificação, respeitando preferências e deduplicação diária.
- Conferir metas, dados reais da Home, fotos da equipe e navegação em celular.

## Publicar

Após validar e resolver eventual divergência de esquema, faça commit e push no destino conectado, publique pelo fluxo habitual do projeto e informe a Mateus o commit, migrações aplicadas e URL final. Não declare pronto em produção se migrações, uploads ou autenticação da equipe ainda estiverem pendentes.

## Evidência deixada pelo Codex

- Alterações somente locais, sem commit/push/publicação neste pacote.
- TypeScript e build de produção executados; veja seção de resultados finais ao fim deste documento.
- As migrações novas não foram executadas em PostgreSQL pelo Codex; sua execução e validação são parte da sua entrega.

## Resultados finais locais — 30/09/2026

- `tsc --noEmit -p .`: concluído com código 0, após as últimas alterações de código.
- `vite build`: cliente e servidor compilados, código 0.
- `git diff --check`: sem erros de whitespace.
- Build ainda emite avisos de dependências/configuração: depreciação de `inputValidator`, resolução por `vite-tsconfig-paths` e diretivas `use client` durante o empacotamento. Não impediram a compilação.
- Não foram executados testes automatizados ou migrações em PostgreSQL nesta entrega. A validação funcional com banco atualizado permanece necessária antes da sua publicação.

## Prompt curto para iniciar

Trabalhe no repositório `/Users/mateusviana/Documents/Echo 1.0/echo-app`. Leia `AGENTS.md`, `docs/ajustes-2026-09-30.md` e este documento. Revise o pacote local do Codex, aplique as migrações 06 e 07 no banco correto, valide os fluxos do anexo e publique pelo GitHub conectado ao Lovable, preservando o histórico e as alterações existentes. Informe o commit publicado, as migrações aplicadas e quaisquer pendências reais.
