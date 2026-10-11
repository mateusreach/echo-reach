-- Responsáveis fixos por tipo de etapa, para toda a agência (ex.: Artes → Guilherme em todos os clientes).
-- A configuração do cliente (workspace_client_task_owners) continua valendo como exceção (ex.: Vídeos da Gabi → João).
CREATE TABLE public.workspace_task_owner_defaults (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  task_title text NOT NULL CHECK (length(trim(task_title)) > 0),
  task_key text GENERATED ALWAYS AS (lower(trim(task_title))) STORED,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  owner_name text,
  days_before integer CHECK (days_before IS NULL OR days_before BETWEEN 0 AND 60),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, task_key)
);
ALTER TABLE public.workspace_task_owner_defaults ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_task_owner_defaults TO authenticated;
GRANT ALL ON public.workspace_task_owner_defaults TO service_role;
CREATE POLICY task_owner_defaults_agency ON public.workspace_task_owner_defaults FOR ALL TO authenticated
  USING (public.is_agency_org(organization_id)) WITH CHECK (public.is_agency_org(organization_id));
CREATE TRIGGER trg_task_owner_defaults_touch BEFORE UPDATE ON public.workspace_task_owner_defaults
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- O responsável precisa ser da mesma agência.
CREATE FUNCTION public.echo_validate_owner_default() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.owner_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = NEW.owner_id AND p.organization_id = NEW.organization_id
  ) THEN RAISE EXCEPTION 'Escolha alguém da equipe desta agência.'; END IF;
  IF NEW.owner_id IS NOT NULL THEN
    SELECT coalesce(display_name, email) INTO NEW.owner_name FROM profiles WHERE id = NEW.owner_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_owner_defaults_validate BEFORE INSERT OR UPDATE ON public.workspace_task_owner_defaults
  FOR EACH ROW EXECUTE FUNCTION public.echo_validate_owner_default();
REVOKE ALL ON FUNCTION public.echo_validate_owner_default() FROM PUBLIC, anon, authenticated;

-- Nova tarefa sem responsável: primeiro a exceção do cliente, depois o padrão da agência.
CREATE OR REPLACE FUNCTION public.echo_task_defaults() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.owner_name IS NULL AND NEW.owner_id IS NULL THEN
    SELECT o.owner_name, o.owner_id INTO NEW.owner_name, NEW.owner_id
    FROM workspace_client_task_owners o
    WHERE o.brand_id = NEW.brand_id AND lower(trim(o.task_title)) = lower(trim(NEW.title))
      AND (o.owner_id IS NOT NULL OR o.owner_name IS NOT NULL) LIMIT 1;
    IF NEW.owner_name IS NULL AND NEW.owner_id IS NULL THEN
      SELECT d.owner_name, d.owner_id INTO NEW.owner_name, NEW.owner_id
      FROM workspace_task_owner_defaults d JOIN brands b ON b.organization_id = d.organization_id
      WHERE b.id = NEW.brand_id AND d.task_key = lower(trim(NEW.title)) AND d.owner_id IS NOT NULL LIMIT 1;
    END IF;
  END IF;
  IF NEW.status = 'Avaliação interna' AND NEW.review_owner_id IS NULL THEN
    SELECT reviewer_id INTO NEW.review_owner_id FROM brand_workflow_settings WHERE brand_id = NEW.brand_id;
  END IF;
  IF NEW.review_owner_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.review_owner_id IS DISTINCT FROM OLD.review_owner_id) AND NOT EXISTS (
    SELECT 1 FROM profiles p JOIN brands b ON b.organization_id = p.organization_id
    JOIN user_roles r ON r.user_id = p.id AND r.role IN ('agency_admin', 'agency_member')
    WHERE b.id = NEW.brand_id AND p.id = NEW.review_owner_id AND p.active IS DISTINCT FROM false
  ) THEN RAISE EXCEPTION 'Avaliador inválido para esta marca.'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.echo_task_defaults() FROM PUBLIC, anon, authenticated;

-- Avaliação interna passa a ser só um status: as etapas "Avaliação interna 1/2/3/final" saem dos modelos.
-- Cópia dos modelos antes da limpeza, para conferência ou reversão (sem acesso pela API).
CREATE TABLE public.workspace_templates_backup_20261011 AS SELECT id, name, tasks, now() AS copied_at FROM public.workspace_templates;
ALTER TABLE public.workspace_templates_backup_20261011 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_templates_backup_20261011 FROM anon, authenticated;
UPDATE public.workspace_templates t
SET tasks = coalesce((
  SELECT jsonb_agg(item ORDER BY ord)
  FROM jsonb_array_elements(t.tasks) WITH ORDINALITY AS e(item, ord)
  WHERE NOT (trim(item->>'title') ~* '^avaliação interna( [0-9]+| final)?$')
), '[]'::jsonb)
WHERE jsonb_typeof(t.tasks) = 'array'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(t.tasks) e(item) WHERE trim(item->>'title') ~* '^avaliação interna( [0-9]+| final)?$');
