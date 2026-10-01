# Falha ao abrir tarefas na Home

O painel `TaskDrawer` chamava `useLikeSuspended` depois de um retorno antecipado quando não havia tarefa selecionada. Ao selecionar uma tarefa, o componente passava a executar hooks adicionais e violava a ordem exigida pelo React, acionando a tela de erro da rota. A chamada agora ocorre sempre, antes do retorno antecipado. A correção vale para todos os locais que usam esse painel: Home, agenda, demandas e operação do cliente.

A inspeção de todos os componentes encontrou essa violação efetiva. Outros apontamentos eram nomes ambíguos: `useIdeia` era uma ação assíncrona comum, agora denominada `createContentFromIdea`; duas rotas do Like usavam componentes anônimos, agora nomeados. O bloqueio do Like permanece igual.

`npm run check:hooks` verifica os 230 arquivos TypeScript da aplicação e integra `npm run check`, impedindo a reintrodução dessa classe de erro.

O teste `tests/ui/task-drawer-flows.cjs`, apenas em demonstração, cobre selecionar duas tarefas na Home, editar/salvar/reabrir, abrir tarefas pela agenda e Demandas, e acessar o controle de cobertura. Não altera dados publicados.

Validação executada: regras de hooks aprovadas em 230 arquivos; teste de navegador aprovado sem erros JavaScript; seis testes de calendário aprovados; auditoria RLS sem regressões. A verificação de navegador usou dados de demonstração, não a sessão publicada do usuário.
