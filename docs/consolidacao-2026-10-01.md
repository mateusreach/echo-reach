# Consolidação Echo · 01/10/2026 (comando “corrigir e consolidar”)

Execução em lotes. Este arquivo registra o que já está no código, o que falta aplicar no banco
e como validar. Referência histórica: HEAD analisado `0f29d9b`, último commit de código anterior `4959beb`.

## Lote 1 · Like suspenso (`0de1258`)
- Migração `20261001090000_echo_like_suspenso.sql`: tabela `platform_modules` (Like começa **suspenso**),
  `module_suspended()`, gatilho que bloqueia escrita nas 11 tabelas do Like, leitura do cliente bloqueada
  (equipe mantém o histórico), links de convidado (`like_link_check`), `like_notify` e `echo_remind_task` parados.
- App: `/like/*` e `/l/$token` mostram “temporariamente indisponível” antes de carregar qualquer material;
  busca, sino, Home, ⌘K, biblioteca, tarefas e dock não oferecem o Like. Modelos não criam “Avaliação externa”
  nem material do Like; produção aprovada internamente é concluída **sem** presumir aprovação do cliente.
  Tarefas já em “Avaliação externa” continuam pendentes (não podem ser concluídas pela equipe).
- Sem a migração aplicada, o app trata o Like como suspenso (falha fechada).
- Testado em Postgres (PGlite): escrita bloqueada, decisão por outro canal bloqueada, cliente sem leitura,
  link de convidado → `like_suspenso`, notificação = 0, material segue “aguardando”, reativação funciona.

### Reativar o Like (somente quando decidido)
```sql
UPDATE public.platform_modules SET status = 'active', reason = NULL, updated_at = now() WHERE module = 'like';
```
Depois, conferir as marcas que devem ter o Like em Configurações → Clientes e marcas → Ambientes habilitados.

## Lote 2 · Menus, autofill, Brand, central de Configurações, convites, dock (`d9c30c7`, `885254f`)
- Menus/seleções em camada própria (não são cortados em painéis; Escape fecha só o menu).
- Autofill: o input fica transparente; sem retângulo dentro do campo arredondado (não reproduzível no
  navegador automatizado; corrigido na causa).
- Brand: equipe sempre vê Plano e Biblioteca. Reach Publi e Teu Viana tinham `modules = {"brand": true}`
  (chave não reconhecida): app passa a entender e a migração `20261001091000_…` corrige só as duas.
  **Todas** as marcas tinham `plano: false` — por isso o Plano sumia do menu.
- Central única em `/agencia/configuracoes?secao=…` (agencia, equipe, clientes[&cliente=slug&aba=…],
  modelos, processos, integracoes). Rotas antigas redirecionam para a mesma seção/registro.
- Convites (migração `20261001093000_echo_convites_equipe.sql` + `src/lib/team-invites.functions.ts`):
  Cadastrar pessoa / Convidar por e-mail, estados, reenvio/cancelamento na linha, aceite em `/convite`
  (`echo_accept_agency_invite`) que liga o mesmo cadastro operacional à conta e reconcilia tarefas por nome
  sem ambiguidade. Conta de outra agência não é movida. Testado em PGlite (10 cenários).
- Dock como navegação principal (sem “Criar”); topo sem ambientes duplicados; `/brand` = galeria.

## Pendente fora do código (precisa do Lovable ou de ação do administrador)
1. Aplicar no banco, nesta ordem: `20260930150000_echo_seguranca_configuracoes.sql` (08),
   `20261001090000_echo_like_suspenso.sql`, `20261001091000_echo_brand_reach_publi_teu_viana.sql`,
   `20261001093000_echo_convites_equipe.sql`.
2. Auth: envio de e-mail ligado, remetente, e liberar `https://<endereço publicado>/auth` e `/convite`
   nas URLs de redirecionamento. Opcional: variável de servidor `SITE_URL` com o endereço oficial.
3. Teste real do convite com uma caixa de e-mail controlada (não disparar para a equipe toda).

## Próximos lotes
3. Metas com checklist e ocorrências semanais; Home pessoal compacta.
4. Brand (visão geral, plano por período, compartilhamento, biblioteca contextual).
5. Workspace ↔ Espaço 360.
6. Permissões reais, regressões visuais, telas 390/768/1440.
