-- Echo · Like suspenso temporariamente (01/10/2026)
-- Estado central e persistido dos módulos da plataforma. O Like começa SUSPENSO.
-- A trava vale no servidor: nenhuma escrita nas tabelas do Like, nenhum link de
-- convidado, nenhum lembrete e nenhuma leitura pelo cliente enquanto estiver suspenso.
-- Nada é apagado: tabelas, arquivos, decisões e vínculos ficam preservados.
--
-- Reativar (somente quando decidido):
--   UPDATE public.platform_modules SET status = 'active', reason = NULL, updated_at = now() WHERE module = 'like';
-- Para suspender de novo, use status = 'suspended'. Nenhum outro passo é necessário.

CREATE TABLE IF NOT EXISTS public.platform_modules (
  module text PRIMARY KEY,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.platform_modules ENABLE ROW LEVEL SECURITY;

INSERT INTO public.platform_modules (module, status, reason)
VALUES ('like', 'suspended', 'Em ajustes')
ON CONFLICT (module) DO NOTHING;

-- Qualquer pessoa (inclusive o link de convidado) pode saber se o módulo está disponível.
DROP POLICY IF EXISTS platform_modules_read ON public.platform_modules;
CREATE POLICY platform_modules_read ON public.platform_modules FOR SELECT TO anon, authenticated USING (true);
-- Só o administrador da agência muda o estado.
DROP POLICY IF EXISTS platform_modules_admin ON public.platform_modules;
CREATE POLICY platform_modules_admin ON public.platform_modules FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'agency_admin')) WITH CHECK (public.has_role(auth.uid(), 'agency_admin'));
GRANT SELECT ON public.platform_modules TO anon, authenticated;
GRANT UPDATE (status, reason, updated_at, updated_by) ON public.platform_modules TO authenticated;

CREATE OR REPLACE FUNCTION public.module_suspended(p_module text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT status = 'suspended' FROM public.platform_modules WHERE module = p_module), false)
$$;
GRANT EXECUTE ON FUNCTION public.module_suspended(text) TO anon, authenticated;

-- 1. Nenhuma escrita nas tabelas do Like enquanto suspenso (cobre envio, decisão,
--    desfazer, comentário, publicação, links, códigos, aprovadores e configurações).
CREATE OR REPLACE FUNCTION public.like_guard_suspended() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF public.module_suspended('like') THEN
    RAISE EXCEPTION 'O Like está temporariamente indisponível (em ajustes).' USING ERRCODE = 'P0001', HINT = 'like_suspenso';
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['like_rounds','like_items','like_versions','like_comments','like_decisions','like_approvers',
                           'like_settings','like_views','like_share_links','like_activity','like_link_codes'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS like_guard_suspended ON public.%I', t);
      EXECUTE format('CREATE TRIGGER like_guard_suspended BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.like_guard_suspended()', t);
    END IF;
  END LOOP;
END $$;

-- 2. Cliente não lê materiais do Like enquanto suspenso. A equipe mantém a leitura do
--    histórico (políticas restritivas se somam às existentes com AND).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['like_rounds','like_items','like_versions','like_comments','like_decisions','like_activity','like_share_links'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS like_suspended_read ON public.%I', t);
      EXECUTE format('CREATE POLICY like_suspended_read ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated, anon USING (NOT public.module_suspended(''like'') OR public.is_agency())', t);
    END IF;
  END LOOP;
END $$;

-- 3. Links de convidado: toda função de link passa por like_link_check.
CREATE OR REPLACE FUNCTION public.like_link_check(p_token text) RETURNS like_share_links LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l like_share_links;
BEGIN
  IF public.module_suspended('like') THEN RAISE EXCEPTION 'like_suspenso'; END IF;
  SELECT * INTO l FROM like_share_links WHERE token_hash = public.like_token_hash(p_token);
  IF l.id IS NULL THEN RAISE EXCEPTION 'link_invalido'; END IF;
  IF l.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'link_revogado'; END IF;
  IF l.expires_at < now() THEN RAISE EXCEPTION 'link_expirado'; END IF;
  IF l.failed_attempts >= 10 THEN RAISE EXCEPTION 'link_bloqueado'; END IF;
  RETURN l;
END $$;

-- 4. Notificações e lembretes do Like não saem enquanto suspenso.
CREATE OR REPLACE FUNCTION public.like_notify(p_users uuid[], p_brand uuid, p_kind text, p_title text, p_body text, p_link text, p_dedupe text DEFAULT NULL, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF public.module_suspended('like') THEN RETURN 0; END IF;
  INSERT INTO notifications (user_id, brand_id, kind, title, body, link, payload, dedupe_key)
  SELECT DISTINCT u, p_brand, p_kind, p_title, p_body, p_link, p_payload, p_dedupe
  FROM unnest(p_users) u
  WHERE u IS NOT NULL AND u IS DISTINCT FROM auth.uid() AND public.like_wants(u, p_kind)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- Lembrete manual a partir da tarefa: recusa com mensagem clara.
CREATE OR REPLACE FUNCTION public.echo_remind_task(p_task uuid) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.workspace_tasks%ROWTYPE; item record; n int := 0; recipients uuid[];
BEGIN
 IF public.module_suspended('like') THEN RAISE EXCEPTION 'O Like está temporariamente indisponível (em ajustes). Nenhum lembrete foi enviado.'; END IF;
 SELECT * INTO t FROM public.workspace_tasks WHERE id=p_task;
 IF t.id IS NULL OR NOT public.is_agency_for_brand(t.brand_id) THEN RAISE EXCEPTION 'Sem acesso à tarefa.'; END IF;
 SELECT array_agg(user_id) INTO recipients FROM public.like_approvers WHERE brand_id=t.brand_id AND role='aprovador';
 IF coalesce(array_length(recipients,1),0)=0 THEN RAISE EXCEPTION 'Cadastre um aprovador no Like deste cliente.'; END IF;
 FOR item IN SELECT i.id,i.title,b.slug FROM public.like_items i JOIN public.brands b ON b.id=i.brand_id WHERE i.task_id=t.id AND i.status IN ('aguardando','em_revisao','nova_versao') LOOP
  n := n + public.like_notify(recipients,t.brand_id,'like.lembrete','Material aguardando avaliação',item.title,'/like/'||item.slug||'/m/'||item.id,'manual:'||item.id||':'||current_date,'{}'::jsonb);
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.echo_remind_task(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.echo_remind_task(uuid) TO authenticated;
