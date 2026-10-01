-- Metas manuais e checklists: uma ocorrência independente por semana.
ALTER TABLE public.workspace_goals DROP CONSTRAINT IF EXISTS workspace_goals_metric_check;
ALTER TABLE public.workspace_goals ADD CONSTRAINT workspace_goals_metric_check CHECK (metric IN ('tarefas','entregas','manual','checklist'));
ALTER TABLE public.workspace_goals ADD COLUMN IF NOT EXISTS checklist jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checklist) = 'array');
ALTER TABLE public.biblioteca_categorias ADD COLUMN IF NOT EXISTS color text CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$');
CREATE TABLE public.workspace_goal_occurrences (
  goal_id uuid NOT NULL REFERENCES public.workspace_goals(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  metric text NOT NULL CHECK (metric IN ('manual','checklist')),
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  completed jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(completed) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (goal_id, week_start)
);
ALTER TABLE public.workspace_goal_occurrences ENABLE ROW LEVEL SECURITY;
CREATE POLICY goal_occurrence_read ON public.workspace_goal_occurrences FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.workspace_goals g WHERE g.id = goal_id AND public.is_agency_org(g.organization_id)));
GRANT SELECT ON public.workspace_goal_occurrences TO authenticated;
GRANT ALL ON public.workspace_goal_occurrences TO service_role;

CREATE OR REPLACE FUNCTION public.echo_set_goal_item(p_goal uuid, p_week date, p_item text, p_done boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.workspace_goals; o public.workspace_goal_occurrences; initial_items jsonb;
BEGIN
  SELECT * INTO g FROM public.workspace_goals WHERE id = p_goal FOR UPDATE;
  IF NOT FOUND OR NOT public.is_agency_org(g.organization_id) OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Você não tem permissão para alterar esta meta.';
  END IF;
  IF NOT g.active OR p_week IS NULL OR extract(isodow FROM p_week) <> 1 OR p_week < g.week_start OR (NOT g.recurring AND p_week <> g.week_start) THEN
    RAISE EXCEPTION 'Semana inválida para esta meta.';
  END IF;
  SELECT * INTO o FROM public.workspace_goal_occurrences WHERE goal_id = p_goal AND week_start = p_week;
  IF NOT FOUND THEN
    IF g.metric NOT IN ('manual','checklist') THEN RAISE EXCEPTION 'Esta meta é calculada pelas tarefas ou entregas.'; END IF;
    initial_items := CASE WHEN g.metric = 'manual' THEN jsonb_build_array(jsonb_build_object('id','done','title',g.title)) ELSE g.checklist END;
    INSERT INTO public.workspace_goal_occurrences(goal_id,week_start,metric,items)
    VALUES (p_goal,p_week,g.metric,initial_items) RETURNING * INTO o;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(o.items) x WHERE x->>'id' = p_item) THEN RAISE EXCEPTION 'Etapa não encontrada.'; END IF;
  UPDATE public.workspace_goal_occurrences SET
    completed = CASE WHEN p_done THEN completed || jsonb_build_object(p_item,jsonb_build_object('at',now(),'by',auth.uid())) ELSE completed - p_item END,
    updated_at = now()
  WHERE goal_id = p_goal AND week_start = p_week;
END;
$$;
REVOKE ALL ON FUNCTION public.echo_set_goal_item(uuid,date,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_set_goal_item(uuid,date,text,boolean) TO authenticated;
