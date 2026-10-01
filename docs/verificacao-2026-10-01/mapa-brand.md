# MAPA do Brand

Implementação solicitada posteriormente pelo usuário; substitui o item “MAPA em breve” da revisão inicial.

## Uso

Em **Brand → marca → MAPA**, crie um painel livre ou use um modelo de estratégia, lançamento, mídia paga ou conteúdo. Cada marca possui seus próprios painéis. Também há um atalho na visão geral do Brand.

- Adicione blocos de objetivo, estratégia, campanha, ação, anúncio, conteúdo, público, indicador ou nota.
- Arraste os blocos e conecte os pontos. O formulário “Conectar blocos” oferece a mesma operação por seleção, inclusive no celular.
- Selecione um bloco para editar título, raciocínio, responsável, prazo, status, indicador e investimento previsto. Selecione uma conexão para nomear sua relação.
- “Trazer do planejamento” cria um bloco com referência a objetivo, estratégia ou campanha existente. O vínculo abre o cadastro original; alterações no mapa não modificam o cadastro. Títulos e detalhes copiados são um retrato daquele momento.
- “Revisar planejamento” aponta ausências de objetivo, indicador, responsável, prazo e conexões. É uma revisão determinística de preenchimento, não geração por IA nem validação automática de estratégia.
- Use “Ampliar área” para aproveitar a largura do ambiente. Novos blocos são posicionados sem sobreposição e focalizados no canvas.
- Organize visualmente, desfaça/refaça mudanças no grafo, duplique blocos e exporte uma cópia JSON.
- Clique em **Salvar painel**. O estado indica alterações pendentes, salvamento e falha. Sair com alterações pede confirmação. A exportação continua disponível se houver erro ou conflito.
- Na galeria, duplique painéis e arquive/restaure sem excluir seu conteúdo.

## Acessos e salvamento

Painéis começam **internos**. A equipe escolhe “Cliente pode visualizar” e salva quando desejar liberar a leitura. O cliente precisa pertencer à marca e ter acesso de visualização ao Plano. Não pode escrever no painel, mesmo via API. Arquivar retira o painel da visão do cliente.

A equipe da agência da marca edita. O banco aplica RLS. A atualização compara a versão carregada com a versão atual para impedir sobrescrita silenciosa entre pessoas. Não há edição colaborativa em tempo real. Em conflito, exporte sua cópia e use “Recarregar versão salva” antes de reconciliar as alterações.

A migração `20261001130000_brand_maps.sql` cria tabela, índice, políticas e controle de versão. Aplicada em 01/10/2026 ao banco conectado `ijinxyufumsykqeegnal` pelo editor SQL do Lovable Cloud, junto de `20261001120000_echo_metas_checklist_categorias.sql`. Ambas registradas em `supabase_migrations.schema_migrations`. A API passou de PGRST205 para HTTP 200 nas duas tabelas. Criação, gravação, leitura e rejeição de atualização com versão antiga foram verificadas em transação revertida, sem manter dados de teste. RLS ativa nas duas tabelas. Essa verificação de persistência usou o editor administrativo; não equivale a teste de sessão do cliente na interface.

No modo demonstração os dados ficam em memória e não sobrevivem ao recarregamento, conforme o aviso do aplicativo. Em produção, o salvamento é no Supabase. Limites por painel: 500 blocos, 1.500 conexões e 2 MB de documento.

## Biblioteca e verificação

React Flow `@xyflow/react` instalado, com lockfiles npm e Bun atualizados. A interface usa controles e tokens do Echo, incluindo cores clara/escura. O editor é carregado na rota MAPA; o CSS está na folha global, depois do Tailwind, conforme a [documentação de instalação](https://reactflow.dev/learn). Os blocos seguem a API de [custom nodes](https://reactflow.dev/learn/customization/custom-nodes); nós, conexões e viewport são persistidos, conforme o padrão de [save and restore](https://reactflow.dev/examples/interaction/save-and-restore).

Testes:

- `node tests/unit/brand-maps.test.mjs`: modelos, organização, limpeza de propriedades do editor, validação de conexões, revisão, leitura após salvamento, isolamento por marca e conflito de versões. Aprovado.
- `PGLITE_MODULE=... node tests/unit/brand-maps-database.test.mjs`: migração em PostgreSQL de teste, RLS, permissões, compartilhamento, arquivamento e controle de versão. Aprovado.
- `tests/ui/map-flows.cjs`: criação, edição, salvamento/reabertura, desfazer/refazer, vínculos com campanhas, compartilhamento, arquivamento/restauração e isolamento por marca aprovados no navegador, sem erros JavaScript. Desktop e celular sem overflow. Executar somente em modo demonstração. Variáveis: `ECHO_URL`, `PLAYWRIGHT_MODULE`, `CHROME_EXECUTABLE`.

Entrega ao GitHub não equivale à confirmação de implantação no Lovable ou aplicação das migrações. Conferir a versão recebida no ambiente publicado antes de usar com dados reais.
