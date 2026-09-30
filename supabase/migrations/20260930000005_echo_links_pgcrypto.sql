-- ===========================================================================
-- Echo · links externos: no Supabase a extensão pgcrypto (digest,
-- gen_random_bytes) fica no schema "extensions". As funções dos links
-- precisam enxergá-lo; sem isso, abrir ou criar link dá
-- "function digest(text, unknown) does not exist".
-- ===========================================================================
ALTER FUNCTION public.like_token_hash(text) SET search_path = public, extensions;
ALTER FUNCTION public.like_link_create(uuid, uuid, uuid, boolean, boolean, int, text, text) SET search_path = public, extensions;
ALTER FUNCTION public.like_link_request_code(text, text) SET search_path = public, extensions;
