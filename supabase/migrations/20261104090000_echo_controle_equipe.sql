-- Controle de cobertura: além do último aprovado pelo cliente, o que a equipe já concluiu
-- e enviou (ex.: posts de 01 a 10 prontos, aguardando aprovação) e em que situação está com o cliente.
ALTER TABLE public.workspace_fronts
  ADD COLUMN team_done_until date,
  ADD COLUMN client_status text CHECK (client_status IN ('nao_enviado', 'enviado', 'em_analise', 'ajustes')),
  ADD COLUMN client_status_at timestamptz;
