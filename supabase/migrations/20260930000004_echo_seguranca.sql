-- ===========================================================================
-- Echo · segurança das funções (avisos da checagem do Lovable Cloud)
-- 1. Por padrão o Postgres deixa QUALQUER pessoa (inclusive sem login) executar
--    funções. Aqui: sem login, só as 4 que precisam (primeiro acesso e link de
--    convidado); funções internas do Like, só o servidor; o resto, só logado.
-- 2. Fixa o search_path das 3 funções que não tinham.
-- 3. like_link_codes: regra explícita de "ninguém acessa direto" (só funções).
-- Não muda comportamento das telas.
-- ===========================================================================

ALTER FUNCTION public.like_immutable() SET search_path = public;
ALTER FUNCTION public.like_version_frozen() SET search_path = public;
ALTER FUNCTION public.like_token_hash(text) SET search_path = public, extensions;

DROP POLICY IF EXISTS like_link_codes_sem_acesso ON public.like_link_codes;
CREATE POLICY like_link_codes_sem_acesso ON public.like_link_codes FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);

DO $$
DECLARE
  f record;
  sem_login text[] := ARRAY['echo_needs_first_admin', 'like_link_open', 'like_guest_comment', 'like_guest_decide'];
  so_servidor text[] := ARRAY['like_apply_approval', 'like_recompute_front', 'like_link_check', 'like_link_guest_ok', 'like_notify',
    'like_send_reminders', 'like_client_recipients', 'like_team_recipients', 'like_wants', 'like_in_quiet', 'like_link_request_code',
    'restore_fina_fragrancia_archive'];
BEGIN
  FOR f IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef AND p.prorettype <> 'trigger'::regtype
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon', f.proname, f.args);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO service_role', f.proname, f.args);
    IF f.proname = ANY (so_servidor) THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM authenticated', f.proname, f.args);
    ELSE
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated', f.proname, f.args);
    END IF;
    IF f.proname = ANY (sem_login) THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO anon', f.proname, f.args);
    END IF;
  END LOOP;
END $$;

-- Funções criadas depois desta migração também nascem fechadas para quem não entrou.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
