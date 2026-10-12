-- O que o cliente vê no Brand: a equipe esconde áreas específicas por cliente.
-- Lista de áreas OCULTAS (vazia = cliente vê tudo que o acesso dele já permite), para não mudar nada de quem já usa.
ALTER TABLE public.brand_workflow_settings ADD COLUMN client_hidden text[] NOT NULL DEFAULT '{}';

CREATE FUNCTION public.echo_client_area_visible(p_brand uuid, p_area text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_agency_for_brand(p_brand) OR NOT coalesce(
    (SELECT p_area = ANY(s.client_hidden) FROM brand_workflow_settings s WHERE s.brand_id = p_brand), false);
$$;
REVOKE ALL ON FUNCTION public.echo_client_area_visible(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_client_area_visible(uuid, text) TO authenticated;

-- Vale também para acesso direto à API: área oculta não é lida nem alterada pelo cliente.
DO $$
DECLARE entry record;
BEGIN
  FOR entry IN SELECT * FROM (VALUES
    ('biblioteca_ideias', 'brand.ideias'),
    ('conteudos', 'brand.conteudos'),
    ('referencias', 'brand.referencias'),
    ('brand_maps', 'brand.mapa')
  ) AS areas(table_name, area) LOOP
    IF to_regclass('public.' || entry.table_name) IS NOT NULL THEN
      EXECUTE format('CREATE POLICY client_area_visibility ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.echo_client_area_visible(brand_id, %L)) WITH CHECK (public.echo_client_area_visible(brand_id, %L))', entry.table_name, entry.area, entry.area);
    END IF;
  END LOOP;
END $$;
