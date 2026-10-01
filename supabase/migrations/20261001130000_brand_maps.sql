-- Painéis estratégicos por marca. Internos por padrão, leitura do cliente só após compartilhamento.
CREATE TABLE public.brand_maps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 5000),
  visibility text NOT NULL DEFAULT 'interno' CHECK (visibility IN ('interno','cliente')),
  archived boolean NOT NULL DEFAULT false,
  document jsonb NOT NULL DEFAULT '{"nodes":[],"edges":[],"viewport":{"x":0,"y":0,"zoom":1}}'::jsonb,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(document) = 'object' AND jsonb_typeof(document->'nodes') = 'array' AND jsonb_typeof(document->'edges') = 'array' AND jsonb_typeof(document->'viewport') = 'object'),
  CHECK (document ?& ARRAY['nodes','edges','viewport']),
  CHECK (jsonb_array_length(document->'nodes') <= 500 AND jsonb_array_length(document->'edges') <= 1500),
  CHECK (octet_length(document::text) <= 2097152)
);
CREATE INDEX brand_maps_brand_updated ON public.brand_maps(brand_id, updated_at DESC);
ALTER TABLE public.brand_maps ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_maps_team ON public.brand_maps FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE POLICY brand_maps_client_read ON public.brand_maps FOR SELECT TO authenticated
  USING (visibility = 'cliente' AND NOT archived AND public.is_brand_member(brand_id) AND public.has_brand_permission('plano.visualizar', brand_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brand_maps TO authenticated;
GRANT ALL ON public.brand_maps TO service_role;
-- A versão também avança em alterações feitas fora da interface.
CREATE FUNCTION public.brand_map_version() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.brand_id <> OLD.brand_id THEN RAISE EXCEPTION 'Um painel não pode mudar de marca.'; END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER brand_map_version_before_update BEFORE UPDATE ON public.brand_maps FOR EACH ROW EXECUTE FUNCTION public.brand_map_version();
