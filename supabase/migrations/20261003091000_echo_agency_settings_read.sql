-- Fix the outstanding Cloud scan finding before reopening client approvals.
-- Only the read-policy subset of the older, unapplied settings migration.
-- Storage policies and existing rows remain unchanged.
DROP POLICY IF EXISTS app_settings_read ON public.app_settings;
CREATE POLICY app_settings_read ON public.app_settings FOR SELECT TO authenticated
  USING (public.is_agency_org(organization_id));
DROP POLICY IF EXISTS plan_templates_read ON public.plan_templates;
CREATE POLICY plan_templates_read ON public.plan_templates FOR SELECT TO authenticated
  USING (public.is_agency());
