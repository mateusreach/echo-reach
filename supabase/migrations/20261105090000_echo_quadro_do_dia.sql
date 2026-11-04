-- Quadro do dia (substitui a página do Notion da equipe):
-- entregas do dia, ajustes, demandas offline e a coluna de cada pessoa, com check e passagem de responsável.

-- 1. Ordem de trabalho do dia de cada pessoa (arrastar para cima/baixo no quadro).
ALTER TABLE public.workspace_tasks ADD COLUMN day_position integer;

-- 2. Demandas offline: o que surge no dia e não é uma tarefa de cliente (ligação, conferir gravação, PC…).
CREATE TABLE public.team_day_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  day date NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 300),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  event_time time,
  position integer NOT NULL DEFAULT 0,
  done_at timestamptz,
  done_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_day_items_day ON public.team_day_items(organization_id, day);
ALTER TABLE public.team_day_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_day_items TO authenticated;
GRANT ALL ON public.team_day_items TO service_role;
-- Toda a equipe da agência vê, cria, conclui e passa adiante; clientes não têm acesso.
CREATE POLICY team_day_items_team ON public.team_day_items FOR ALL TO authenticated
  USING (public.is_agency_org(organization_id))
  WITH CHECK (public.is_agency_org(organization_id));
CREATE TRIGGER trg_team_day_items_touch BEFORE UPDATE ON public.team_day_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
