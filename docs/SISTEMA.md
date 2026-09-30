# Echo 1.0 · leia primeiro

Guia da estrutura do Echo. **A pasta local contém ajustes de 30/09/2026 ainda não publicados pelo Codex.** Consulte `docs/ajustes-2026-09-30.md` e `docs/CLAUDE-PUBLICAR-AJUSTES.md` antes de publicar; o estado local não confirma o estado do site ou do banco remoto.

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

### Estado do banco

- Aplicadas pelo Lovable: as 3 partes em `echo-app/supabase/migrations/` (`20260930000001`, `…02`, `…03`). O banco tem 1 organização (Reach), 11 clientes e 16 frentes, e o arquivo da Fina Fragrância está restaurado.
- A **primeira conta** criada em `/auth` (“Criar conta de administrador”) vira `agency_admin`. Depois disso, o acesso é só por convite.
- Enviadas e **ainda a aplicar pelo Lovable:**
  - `20260930000004_echo_seguranca.sql`: fecha as funções para quem não entrou;
  - `20260930000005_echo_links_pgcrypto.sql`: faz os links de convidado funcionarem.

## 3. Mapa do código (`echo-app/`)

| Pasta ou arquivo | Conteúdo |
|---|---|
| `src/routes/` | Uma rota por arquivo (TanStack Start). O nome do arquivo é a URL: `like.$brandSlug.m.$itemId.tsx` → `/like/:slug/m/:id`. |
| `src/components/echo/` | Biblioteca visual Echo: `primitives`, `controls`, `overlays`, `layout`, `shell` (barra, ⌘K, sino), `blocks` (inclui `LoadFailed`), `operations` (Controle), `like-*` (telas do Like), `task-drawer`, `plan`, `identity`, `people`, `notifications`. |
| `src/lib/*-data.ts` | Camadas de dados. Cada uma tem dois ramos: **banco real** (Supabase) e **modo demonstração** (memória, quando não há chaves do Supabase). Exemplos: `like-data.ts`, `ops-data.ts`, `space-data.ts`, `plan-data.ts`, `library-data.ts`, `team-data.ts`, `settings-data.ts`, `notify-data.ts`, `search-data.ts`. |
| `src/lib/like-report.ts` | Números do histórico e do relatório do Like, calculados a partir das decisões. |
| `src/styles/echo/` | Estilos. Tokens de cor em `tokens.css`: `--warn`/`--danger`/`--ok` são para **texto**; para faixas e pílulas use `--warn-fill`, `--danger-fill` e as demais `--*-fill`. |
| `src/integrations/supabase/types.ts` | Tipos gerados do banco pelo Lovable. |
| `supabase/migrations/` | O que o banco aplica: 3 partes + segurança + pgcrypto. |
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
| Páginas 02–25 e avaliação 99 | ✅ Construídas e testadas no modo demonstração. As 134 consultas do sistema foram conferidas contra o banco real, sem erro de estrutura. |
| Like no banco real | ✅ Corrigido em 30/09 (junção de versões e aprovadores). Confirmar depois de aplicar as migrações 04 e 05. |
| Segurança (avisos do Lovable) | 🟡 Migração `…04` enviada, falta aplicar. |
| Links de convidado | 🟡 Migração `…05` enviada, falta aplicar. |
| Lembretes automáticos do Like | ⏸ O agendador `pg_cron` não está ligado no Cloud. O botão “Lembrar” funciona manualmente. |
| E-mails (notificações, códigos) | ⏸ Faltam a chave do Resend e a publicação das funções. |
| Equipe e cadastros reais | ⏳ A fazer pelo sistema: convites, dados dos clientes, logos e capas. Os arquivos do projeto antigo não foram migrados. |
| Playwright e testes SQL | ⏳ Escritos, falta rodar. |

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
