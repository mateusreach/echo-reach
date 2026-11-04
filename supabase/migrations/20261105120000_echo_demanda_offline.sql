-- Demanda offline = uma tarefa do Workspace como qualquer outra (cliente, responsável, prazo,
-- horário, observações, material, avaliação interna), marcada como surgida fora do planejamento.
-- Aparece em Demandas, na página do cliente, na agenda e no quadro "Hoje" no dia do vencimento.
ALTER TABLE public.workspace_tasks ADD COLUMN offline boolean NOT NULL DEFAULT false;
CREATE INDEX workspace_tasks_offline_open ON public.workspace_tasks(due_date) WHERE offline AND status <> 'Concluído';

-- A lista provisória do quadro do dia (team_day_items) deixa de ser usada pelo app;
-- a tabela fica sem uso, sem apagar dados.
COMMENT ON TABLE public.team_day_items IS 'Descontinuada em 05/11/2026: demandas offline agora são workspace_tasks.offline.';
