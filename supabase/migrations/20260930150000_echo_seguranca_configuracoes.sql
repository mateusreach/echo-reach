-- ===========================================================================
-- Echo · segurança e configurações da agência (checagem do Lovable, 30/09)
-- 1. app_settings: o código (src/lib/branding.ts) procura a linha com
--    id = organization_id. A migração-base criou com id aleatório: a identidade
--    não era encontrada e salvar gerava duplicidade. Alinha o id.
-- 2. app_settings: só a equipe da própria agência lê (tinha telefones/e-mails
--    abertos a qualquer pessoa logada, inclusive clientes).
-- 3. plan_templates: só a equipe da agência lê.
-- 4. reach-files: cada pessoa vê e mexe nos arquivos que enviou; a equipe da
--    agência vê e mexe em todos. Links já assinados continuam valendo.
-- 5. Funções de gatilho não podem ser chamadas diretamente por ninguém.
-- ===========================================================================

-- 1. id = organization_id (sem perder dados; só se não houver outra linha com esse id)
UPDATE public.app_settings s SET id = s.organization_id
WHERE s.organization_id IS NOT NULL AND s.id <> s.organization_id
  AND NOT EXISTS (SELECT 1 FROM public.app_settings x WHERE x.id = s.organization_id);

-- 2. app_settings
DROP POLICY IF EXISTS app_settings_read ON public.app_settings;
CREATE POLICY app_settings_read ON public.app_settings FOR SELECT TO authenticated
  USING (public.is_agency_org(organization_id));

-- 3. plan_templates
DROP POLICY IF EXISTS plan_templates_read ON public.plan_templates;
CREATE POLICY plan_templates_read ON public.plan_templates FOR SELECT TO authenticated USING (public.is_agency());

-- 4. reach-files
DROP POLICY IF EXISTS reach_files_read ON storage.objects;
DROP POLICY IF EXISTS reach_files_write ON storage.objects;
DROP POLICY IF EXISTS reach_files_update ON storage.objects;
DROP POLICY IF EXISTS reach_files_delete ON storage.objects;
CREATE POLICY reach_files_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'reach-files' AND (owner = auth.uid() OR public.is_agency()));
CREATE POLICY reach_files_write ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'reach-files' AND auth.uid() IS NOT NULL);
CREATE POLICY reach_files_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'reach-files' AND (owner = auth.uid() OR public.is_agency()));
CREATE POLICY reach_files_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'reach-files' AND (owner = auth.uid() OR public.is_agency()));

-- 5. Funções de gatilho: fechadas para chamada direta.
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prorettype = 'trigger'::regtype
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon, authenticated', f.proname, f.args);
  END LOOP;
END $$;
