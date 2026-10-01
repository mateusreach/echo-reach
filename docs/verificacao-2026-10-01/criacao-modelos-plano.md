# Criacao de Planos, Consultas e modelos visuais

## Acesso

- Brand > marca > Plano visual > Criar plano ou consulta.
- Escolher Plano/Consulta, nome, periodo e modelo; confirmar Criar documento.
- Em um documento existente, Aplicar modelo adiciona capitulos sem apagar os atuais.
- Salvar como modelo grava a estrutura sem campos preenchidos, arquivos, notas ou vinculos do cliente.
- Configuracoes > Modelos de plano permite criar, editar, duplicar, arquivar e excluir modelos. Novos modelos usam blocos visuais; os anteriores continuam editaveis e selecionaveis no editor visual.
- Bases disponiveis: 360, Impulse, Comunicacao e Publicitario. Impulse e uma estrutura inicial personalizavel, nao uma metodologia definitiva fornecida pelo cliente.

## Banco conectado: pendencia real

A imagem enviada mostra que o banco publicado ainda nao tem as tabelas do editor visual. O envio pelo GitHub nao executa SQL automaticamente.

Aplicar no Lovable Cloud do projeto `1b63dcb9-2cb9-4b77-aefd-f8f3bb2e8027`, banco conectado `ijinxyufumsykqeegnal`, seguindo o fluxo habitual e conferindo primeiro o historico:

1. `supabase/migrations/20261001000001_visual_plans.sql`
2. `supabase/migrations/20261002000001_visual_plan_templates.sql`

Nao reaplicar as migracoes antigas da base. Registrar as duas novas no historico de migracoes conforme o fluxo do projeto e atualizar os tipos gerados apos aplicar. Nenhuma chave administrativa deve ir para o frontend.

As migracoes foram validadas no PostgreSQL local. Nesta sessao nao havia acesso utilizavel ao Lovable Cloud/SQL: nao foi possivel executar no banco remoto nem confirmar a publicacao do site.

## Verificacao local

- Teste unitario de modelos: legado convertido, quatro bases vazias, IDs novos e ausencia de conteudo do cliente nas estruturas salvas.
- Playwright: criar modelo visual, recarregar, criar Consulta diretamente pela marca, escolher modelo salvo, recarregar Consulta, salvar como modelo e reaplicar sem apagar os capitulos existentes.
- Capturas desktop/celular e teste sem overflow horizontal.
- Teste SQL inclui a nova coluna de modelos e rejeicao de JSON nao objeto, alem das permissoes de Planos/Consultas.
