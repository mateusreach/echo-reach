-- Liderança: entregas do mês por cliente e acordos de entrega da semana.
-- Quem gere: administradores e quem tem a permissão "lideranca.administrar" (Guilherme).

CREATE FUNCTION public.echo_is_leadership() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_permission('lideranca.administrar', auth.uid());
$$;
REVOKE ALL ON FUNCTION public.echo_is_leadership() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_is_leadership() TO authenticated;

-- 1. Entregas do mês: o que foi combinado com cada cliente no mês e o que já foi entregue.
CREATE TABLE public.monthly_deliverables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  work_order_id uuid REFERENCES public.workspace_work_orders(id) ON DELETE SET NULL,
  due_date date,
  done_at timestamptz,
  done_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX monthly_deliverables_month ON public.monthly_deliverables(month, brand_id);
CREATE UNIQUE INDEX monthly_deliverables_order ON public.monthly_deliverables(brand_id, month, work_order_id) WHERE work_order_id IS NOT NULL;
ALTER TABLE public.monthly_deliverables ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.monthly_deliverables TO authenticated;
GRANT ALL ON public.monthly_deliverables TO service_role;
CREATE POLICY monthly_deliverables_read ON public.monthly_deliverables FOR SELECT TO authenticated
  USING (public.is_agency_for_brand(brand_id));
CREATE POLICY monthly_deliverables_write ON public.monthly_deliverables FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id) AND public.echo_is_leadership())
  WITH CHECK (public.is_agency_for_brand(brand_id) AND public.echo_is_leadership());
CREATE TRIGGER trg_monthly_deliverables_touch BEFORE UPDATE ON public.monthly_deliverables
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 2. Dias sem expediente além dos feriados nacionais (emendas, recesso).
CREATE TABLE public.team_days_off (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  day date NOT NULL,
  label text NOT NULL DEFAULT 'Sem expediente',
  PRIMARY KEY (organization_id, day)
);
ALTER TABLE public.team_days_off ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_days_off TO authenticated;
GRANT ALL ON public.team_days_off TO service_role;
CREATE POLICY team_days_off_read ON public.team_days_off FOR SELECT TO authenticated
  USING (public.is_agency_org(organization_id));
CREATE POLICY team_days_off_write ON public.team_days_off FOR ALL TO authenticated
  USING (public.is_agency_org(organization_id) AND public.echo_is_leadership())
  WITH CHECK (public.is_agency_org(organization_id) AND public.echo_is_leadership());

-- 3. Acordo de entrega: o dia combinado vira o prazo da tarefa (entra na agenda de quem faz);
--    a marca registra que foi acordado pela liderança.
ALTER TABLE public.workspace_tasks
  ADD COLUMN delivery_agreed_at timestamptz,
  ADD COLUMN delivery_agreed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 4. Guilherme Paiva é a liderança: pode configurar, administrar e gerir a página.
INSERT INTO public.user_permissions (user_id, organization_id, permission)
SELECT p.id, p.organization_id, perm
FROM public.profiles p
CROSS JOIN (VALUES ('lideranca.visualizar'), ('lideranca.administrar')) AS v(perm)
WHERE p.display_name = 'Guilherme Paiva'
  AND NOT EXISTS (SELECT 1 FROM public.user_permissions u WHERE u.user_id = p.id AND u.permission = v.perm);
