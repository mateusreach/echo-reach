# Planos e Consultas: verificacao local

## Entrega

- Editor visual integrado ao Brand e ao Espaco 360, usando os componentes e tokens existentes.
- 16 tipos de bloco, capitulos editaveis, ordenacao, duplicacao, exclusao com desfazer, referencias e anexos.
- Modelo 360 vazio e exemplo qualitativo da Fina Fragrancia baseado no PDF fornecido. Dados ainda nao definidos permanecem pendentes.
- Campos, objetivos, estrategias, estudos e historico anteriores preservados.
- Plano/Consulta no cadastro de cliente; Consulta interna sem publicacao para o cliente.
- Publicacao separada do rascunho, retirando notas internas e capitulos privados no servidor.
- Apresentacao e PDF real com capa, sumario, paginacao, imagens e graficos. PDF-lib distribuido localmente com licenca MIT em public/vendor/pdf-lib.
- Salvamento automatico com controle de versao, erros recuperaveis e persistencia no navegador em demonstracao.

## Validacao

- Build de producao e TypeScript: passaram.
- Verificador de hooks: passou, 237 arquivos.
- Testes de modelo: 16 tipos, modelo vazio, exemplo, importacao de legado e sanitizacao.
- Testes de persistencia: falha de quota, rollback de historico/publicacao e conflito entre versoes.
- Testes SQL em PostgreSQL local (PGlite): migracao, versionamento, RPC, RLS, clientes de outras marcas, Consulta, legado e acesso a arquivos publicados.
- Playwright/Chrome: cadastro de Consulta, modelo, edicao/reload, duplicacao/reordenacao/desfazer, grafico, anexo/reload, publicacao, rascunho privado, PDF, apresentacao, falha/retry e cliente bloqueado em Consulta por URL.
- Capturas em desktop e celular; sem overflow horizontal no celular.
- PDF de teste com 14 paginas; texto, sumario e ausencia de notas internas conferidos.

## Integracao

Demonstracao local: http://127.0.0.1:5415/b/fina-fragrancia/plano

A migracao `supabase/migrations/20261001000001_visual_plans.sql` foi preparada e testada localmente, mas NAO aplicada ao banco remoto. A demonstracao usa armazenamento local do navegador, sem modificar dados de producao.

Para ativar no ambiente conectado, aplicar a migracao pelo fluxo habitual de Supabase do projeto e validar com usuarios reais de agencia/cliente. Os avisos existentes de bundle grande e APIs deprecated do TanStack continuam no build; nao impedem a compilacao.
