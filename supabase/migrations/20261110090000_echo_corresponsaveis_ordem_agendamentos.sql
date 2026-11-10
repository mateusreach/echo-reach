-- 1. Mais de um responsável por demanda: o responsável principal continua em owner_id;
--    quem faz junto (ex.: gravação a dois) fica em co_owner_ids e a tarefa entra na agenda de todos.
ALTER TABLE public.workspace_tasks ADD COLUMN co_owner_ids uuid[] NOT NULL DEFAULT '{}';
CREATE INDEX workspace_tasks_co_owners ON public.workspace_tasks USING gin (co_owner_ids);

-- 2. Agendamentos: ordem dos clientes na grade, escolhida pela equipe (vale para todos).
CREATE TABLE public.content_schedule_order (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.content_schedule_order ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_schedule_order TO authenticated;
GRANT ALL ON public.content_schedule_order TO service_role;
CREATE POLICY content_schedule_order_team ON public.content_schedule_order FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
