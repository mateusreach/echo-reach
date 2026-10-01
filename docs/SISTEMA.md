# Echo 1.0 · leia primeiro

Guia para qualquer pessoa ou IA (ChatGPT, Claude, Lovable) entender o sistema como está **publicado hoje (01/10/2026)**. A pasta local `echo-app/` é igual ao que está no ar: ramo `main` (último commit com mudança de código: `4959beb`; depois dele só documentação) de `mateusreach/echo-reach-platform`. A única coisa local fora do repositório publicado é `echo-app/docs/intro/`, a peça de vídeo de divulgação, que não faz parte do sistema.

## 1. O que é

O Echo é a plataforma da agência Reach. São quatro ambientes numa conta só:

| Ambiente | Para quê | Rotas principais |
|---|---|---|
| **Brand** | Plano estratégico, identidade visual e biblioteca de cada cliente | `/clientes`, `/clientes/$slug`, `/b/$slug/plano`, `/b/$slug/biblioteca`, `/b/$slug/configuracoes` |
| **Workspace** | Operação da agência: entregas, tarefas, prazos e cobertura de conteúdo | `/workspace`, `/workspace/controle`, `/workspace/demandas`, `/workspace/rotinas`, `/workspace/agenda`, `/workspace/avaliacoes`, `/workspace/metas`, `/workspace/cliente/$slug` |
| **Like** | Aprovação de materiais pelo cliente (comentário no ponto exato, versões, decisão) | `/like`, `/like/painel`, `/like/$slug` (caixa do cliente), `/like/$slug/m/$item` (revisão), `/like/$slug/enviar`, `/grade`, `/calendario`, `/historico`, `/configuracoes`, `/l/$token` (convidado sem conta) |
| **Espaço 360** | Visão do cliente: plano, campanhas, agenda, solicitações e resultados | `/e360`, `/e360/$slug`, `/e360/$slug/campanha/$id`, `/e360/$slug/agenda`, `/e360/$slug/resultados` |

Transversais:

- Home por papel: `/`.
- Agência: `/agencia/*` (equipe, modelos, configurações, calendário, comunicação).
- Busca e ⌘K: `/pesquisa`.
- Sino de notificações, na barra do topo.
- Login: `/auth`.
- Meu acesso: `/meu-acesso`.

**Papéis:**

- **Equipe da agência:** `agency_admin` e `agency_member`.
- **Cliente:** pessoas ligadas a uma marca por `brand_members`, com permissões como `like.visualizar`, `like.comentar` e `like.aprovar`.
- **Convidado:** entra por link externo do Like, sem conta.

## 2. Onde está publicado

| Item | Onde |
|---|---|
| Código publicado | GitHub **`mateusreach/echo-reach-platform`** (privado), ramo `main`. |
| Hospedagem | Projeto no **Lovable** ligado a esse repositório. Cada envio ao `main` sincroniza sozinho. |
| Banco | **Lovable Cloud** (Supabase), projeto `ijinxyufumsykqeegnal`. |
| Cópia local | `echo-app/` nesta pasta. É o mesmo repositório: remoto `lovable`. |

O repositório `mateusreach/echo-reach` (público) foi uma tentativa anterior e **não é usado**.

### Estado do banco (conferido no banco publicado em 01/10)

- **Aplicadas:** partes 01, 02 e 03, mais 04 (segurança), 05 (links com pgcrypto), 06 (operação completa: modelos, integração Like e Workspace) e 07 (cadastros da Reach). O Lovable registrou 04 a 07 com outros números de versão (`20260930134517` a `…134725`), mas o conteúdo é o dos arquivos.
- Dados: 1 organização (Reach), 14 marcas, 4 cadastros da equipe, 21 frentes e 5 modelos de processo (78 etapas).
- A **primeira conta** criada em `/auth` (“Criar conta de administrador”) vira `agency_admin`. Depois disso, o acesso é só por convite.
- **Ainda não aplicada:** `20260930150000_echo_seguranca_configuracoes.sql` (migração 08). Ela:
  - limita a leitura de `app_settings` e `plan_templates` à equipe;
  - restringe a pasta `reach-files` a quem enviou e à equipe;
  - fecha as funções de gatilho para chamada direta.

  Sem ela, o sistema funciona, mas essas leituras continuam abertas a qualquer usuário logado. O salvamento da identidade da agência já foi corrigido no código.
- No painel do Cloud ainda falta ligar a proteção contra senhas vazadas.

## 3. Mapa do código (`echo-app/`)

| Pasta ou arquivo | Conteúdo |
|---|---|
| `src/routes/` | Uma rota por arquivo (TanStack Start). O nome do arquivo é a URL: `like.$brandSlug.m.$itemId.tsx` → `/like/:slug/m/:id`. |
| `src/components/echo/` | Biblioteca visual Echo: `primitives`, `controls`, `overlays`, `layout`, `shell` (barra, ⌘K, sino), `blocks` (inclui `LoadFailed`), `operations` (Controle), `front-drawer` (edição rápida da frente), `schedule-view` (Agenda em Dia/3 dias/Semana/Mês), `work-composer` (criar demanda ou tarefa), `like-*` (telas do Like), `task-drawer`, `plan`, `identity`, `people`, `notifications`. |
| `src/lib/*-data.ts` | Camadas de dados. Cada uma tem dois ramos: **banco real** (Supabase) e **modo demonstração** (memória, quando não há chaves do Supabase). Exemplos: `like-data.ts`, `ops-data.ts`, `space-data.ts`, `plan-data.ts`, `library-data.ts`, `team-data.ts`, `settings-data.ts`, `notify-data.ts`, `search-data.ts`. |
| `src/lib/like-report.ts` | Números do histórico e do relatório do Like, calculados a partir das decisões. |
| `src/styles/echo/` | Estilos. Tokens de cor em `tokens.css`: `--warn`/`--danger`/`--ok` são para **texto**; para faixas e pílulas use `--warn-fill`, `--danger-fill` e as demais `--*-fill`. |
| `src/integrations/supabase/types.ts` | Tipos gerados do banco pelo Lovable. |
| `supabase/migrations/` | O que o banco aplica: partes 01–03, 04 (segurança), 05 (pgcrypto), 06 (operação), 07 (cadastros) e 08 (`20260930150000`, segurança das configurações, ainda não aplicada). |
| `supabase/migrations-fonte/` | As 22 migrações originais, só como leitura. As partes são geradas por `scripts/juntar-migracoes.py`. |
| `supabase/functions/` | Funções de servidor: `like-notify` (e-mails e resumo diário, via Resend) e `like-link-code` (código de acesso do link externo). Ainda não publicadas e sem chave de e-mail. |
| `supabase/tests/like_rls.test.sql` | Testes de permissão (pgTAP). |
| `tests/e2e/` | Testes ponta a ponta (Playwright, ainda não instalado). |
| `scripts/` | `check-rls.mjs` (toda tabela com RLS), `gen-base-schema.py` (gerou o esquema-base), `juntar-migracoes.py`. |
| `docs/` | `RLS-MATRIZ.md` (quem pode o quê), `RELATORIO-QUALIDADE.md` (página 25), `AVALIACAO-99.md` (avaliação final). |

## 4. Documentos de planejamento (fora do código)

- `prompts-echo/`: os prompts por página (00–25 e 99), que foram a especificação de cada tela, na ordem de construção.
  - `00-LEIA-PRIMEIRO.md` e `01-contexto-mestre.md` dão o contexto geral.
  - `like-referencia-gpt.md`: ideias do protótipo do GPT incorporadas ao Like.
  - `lovable-ativacao-banco.md`: o prompt usado para ativar o banco no Lovable.
- `HANDOFF.md`: diário de passagem de trabalho, com o que foi feito página a página e o que falta.
- `reach-echo-ds/`: catálogo do design system (HTML/CSS).
- `Referências/`: imagens de referência visual.

## 5. Situação e pendências

| Tema | Situação |
|---|---|
| Páginas 02–25 e avaliação 99 | ✅ Construídas. As 137 consultas do sistema foram conferidas contra o banco real, sem erro de estrutura. |
| Ajustes de 30/09 e 01/10 | ✅ Publicados (ver seção 7). |
| Migrações 04–07 | ✅ Aplicadas. |
| Migração 08 (segurança das configurações) | 🟡 Enviada, falta aplicar pelo Lovable. |
| Proteção contra senhas vazadas | 🟡 Ligar no painel do Cloud. |
| Lembretes automáticos do Like | ⏸ O agendador `pg_cron` não está ligado no Cloud. O botão “Lembrar” funciona manualmente. |
| E-mails (notificações, códigos) | ⏸ Faltam a chave do Resend e a publicação das funções. |
| Convites da equipe e aprovadores do Like | ⏳ A fazer pelo sistema, com contas reais. Nenhum convite foi enviado. |
| Playwright e testes SQL do repositório | ⏳ Escritos, falta rodar. |

## 6. Como trabalhar no código sem quebrar o que está no ar

- **Nunca force-push nem reescreva commits** já enviados: o Lovable perde o histórico.
- **Para publicar:** `cd echo-app && git push lovable HEAD:main`. Antes, rode `git fetch lovable` e junte o que o Lovable tiver mudado.
- **Antes de enviar:**
  - `npx tsc --noEmit -p .` (tipos);
  - `node scripts/check-rls.mjs` (RLS);
  - se mudar o banco, crie uma **migração nova** em `supabase/migrations/`, sem editar as já aplicadas.
- **O Lovable Cloud recusa `INSERT` em `storage.buckets` dentro de migração.** Pastas de arquivos são criadas pelo painel.
- **Modo demonstração:** sem `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` no `.env`, o app roda com dados de exemplo em memória. Com o `.env` atual, a cópia local usa o banco real.
- **Textos:** português do Brasil, frases curtas, datas no formato dd/mm/aaaa.

## 7. O que mudou em 30/09 (tarde) e 01/10 — bom ponto de partida para testes

| Commit | Mudança | Onde testar |
|---|---|---|
| `fdc2b23` | **Digitação não perde mais o cursor** em nenhum painel ou janela. A causa era o `useLayer` em `components/echo/overlays.tsx`, que roubava o foco a cada letra. | Criar tarefa (botão “+” da navegação) e digitar um título longo. |
| `fdc2b23` | **Tarefa com hora** (campo “Hora” ao lado do prazo), na criação e no detalhe. | Compositor e detalhe da tarefa. |
| `fdc2b23` | **Foto maior que 2 MB** é reduzida no navegador (`lib/image-optimize.ts`), em vez de ser recusada. Só um GIF animado acima de 2 MB gera aviso. | Meu acesso, Equipe, Configurações e logo ou capa do cliente. |
| `fdc2b23` | **Agenda única** com visões Lista, Dia, 3 dias, Semana e Mês, mais “Só as minhas”. `/workspace/cronograma` redireciona para `/workspace/agenda`. | `/workspace/agenda`. |
| `fdc2b23` | **Edição rápida no Controle e na Home:** clicar numa frente abre um painel (`front-drawer.tsx`) com último aprovado, antecedência, prazo e status das tarefas e criar a entrega do ciclo. Na Home, “Minhas para hoje” abre a tarefa e “Cobertura em risco” abre a frente. | `/workspace/controle` e `/`. |
| `fdc2b23` | Identidade da agência lida e salva por `organization_id`; dock com o ícone ativo destacado. | `/agencia/configuracoes`. |
| `80fc931` | **Tipografia:** a Instrument Serif saiu. Os títulos editoriais usam a fonte do sistema da Apple (SF Pro) em peso leve, sem itálico; fora dos aparelhos Apple, entra a Inter. Interface em Figtree e rótulos em Geist Mono. | Títulos de seção e avatares com inicial. |
| `4959beb` | **Próximo ciclo editável** no painel da frente: ritmo (semanal, quinzenal, mensal, avulsa), início e fim. Datas definidas à mão valem até o ciclo ser coberto pelo último aprovado; depois volta o cálculo pelo ritmo (`frontPeriod` em `lib/workspace-data.ts`). “Criar entrega do ciclo” usa as datas mostradas. | `/workspace/controle` → clicar na frente → bloco “Próximo ciclo”. |

### Como rodar e testar

- `cd echo-app && npm install && npm run dev`. Com o `.env` atual, o app usa o **banco real**: o que for criado fica gravado.
- **Modo demonstração** (dados de exemplo em memória, nada é gravado): rode com as variáveis do Supabase vazias. Exemplo: `VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= SUPABASE_URL= SUPABASE_PUBLISHABLE_KEY= npm run dev -- --port 5411`.
- **Checagens:**
  - `npx tsc --noEmit -p .` (tipos);
  - `npm run build`;
  - `node scripts/check-rls.mjs`.
- **Site publicado:** pelo projeto “Echo Reach Platform” no Lovable. A prévia fica em `https://id-preview--1b63dcb9-2cb9-4b77-aefd-f8f3bb2e8027.lovable.app`.
- **Limites conhecidos ao testar:**
  - e-mails não saem (Resend sem chave);
  - lembretes automáticos não rodam (sem `pg_cron`);
  - com a migração 08 pendente, um cliente logado ainda consegue ler `app_settings` e `plan_templates`.
