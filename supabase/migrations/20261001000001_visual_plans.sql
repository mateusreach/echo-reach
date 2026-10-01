-- Rascunho interno e publicação sanitizada são registros distintos.
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS plan_kind text NOT NULL DEFAULT 'plano'
  CHECK (plan_kind IN ('plano', 'consulta'));

CREATE TABLE public.brand_plan_documents (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  document jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
ALTER TABLE public.brand_plan_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY visual_plan_agency ON public.brand_plan_documents FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));

CREATE FUNCTION public.bump_visual_plan_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.brand_id <> OLD.brand_id THEN RAISE EXCEPTION 'Um plano não pode mudar de marca'; END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER bump_visual_plan_version BEFORE UPDATE OF document, version, brand_id ON public.brand_plan_documents
FOR EACH ROW EXECUTE FUNCTION public.bump_visual_plan_version();

CREATE TABLE public.brand_plan_publications (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  document jsonb NOT NULL,
  version integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.brand_plan_publications ENABLE ROW LEVEL SECURITY;
CREATE POLICY visual_publication_agency_read ON public.brand_plan_publications FOR SELECT TO authenticated
  USING (public.is_agency_for_brand(brand_id));

CREATE OR REPLACE FUNCTION public.can_read_visual_plan(p_brand uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_agency_for_brand(p_brand) OR (
    public.is_brand_member(p_brand)
    AND public.has_brand_permission('plano.visualizar', p_brand)
    AND EXISTS (SELECT 1 FROM public.brands WHERE id = p_brand AND plan_kind = 'plano'
      AND coalesce((modules->>'plano')::boolean, true))
  );
$$;
CREATE POLICY visual_publication_client_read ON public.brand_plan_publications FOR SELECT TO authenticated
  USING (public.can_read_visual_plan(brand_id));

CREATE TABLE public.brand_plan_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  section_id text,
  kind text NOT NULL CHECK (kind IN ('comentario', 'versao', 'sugestao')),
  author_id uuid NOT NULL DEFAULT auth.uid(),
  author_name text NOT NULL,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 20000),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.brand_plan_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY visual_events_team ON public.brand_plan_events FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id) AND author_id = auth.uid());
CREATE POLICY visual_suggestion_client ON public.brand_plan_events FOR INSERT TO authenticated
  WITH CHECK (kind = 'sugestao' AND author_id = auth.uid() AND public.can_read_visual_plan(brand_id)
    AND EXISTS (SELECT 1 FROM public.brand_plan_publications p WHERE p.brand_id = brand_plan_events.brand_id));

CREATE OR REPLACE FUNCTION public.publish_visual_plan(p_brand uuid, p_version integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.brand_plan_documents; published jsonb; result public.brand_plan_publications;
BEGIN
  IF NOT public.is_agency_for_brand(p_brand) THEN RAISE EXCEPTION 'Sem acesso ao plano'; END IF;
  PERFORM 1 FROM public.brands WHERE id = p_brand AND plan_kind = 'plano' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consultas são entregues somente em PDF'; END IF;
  SELECT * INTO d FROM public.brand_plan_documents WHERE brand_id = p_brand FOR UPDATE;
  IF NOT FOUND OR d.version <> p_version THEN RAISE EXCEPTION 'A versão do plano mudou. Salve novamente antes de publicar.'; END IF;
  SELECT coalesce(jsonb_agg(s - 'notes' ORDER BY ord), '[]'::jsonb) INTO published
    FROM jsonb_array_elements(d.document->'sections') WITH ORDINALITY sections(s, ord)
    WHERE s->>'visible' = 'true';
  IF jsonb_array_length(published) = 0 THEN RAISE EXCEPTION 'Escolha ao menos uma seção para o cliente'; END IF;
  -- notes volta vazio para manter o contrato do leitor; nunca inclui o conteúdo interno.
  SELECT jsonb_agg(s || '{"notes":""}'::jsonb ORDER BY ord) INTO published
    FROM jsonb_array_elements(published) WITH ORDINALITY sections(s, ord);
  INSERT INTO public.brand_plan_publications (brand_id, document, version)
    VALUES (p_brand, jsonb_set(d.document, '{sections}', published), d.version)
    ON CONFLICT (brand_id) DO UPDATE SET document = EXCLUDED.document, version = EXCLUDED.version,
      updated_at = now(), published_at = now() RETURNING * INTO result;
  UPDATE public.brand_plan_documents SET published_at = result.published_at WHERE brand_id = p_brand;
  RETURN to_jsonb(result);
END;
$$;
REVOKE ALL ON FUNCTION public.publish_visual_plan(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_visual_plan(uuid, integer) TO authenticated;

-- Clientes administradores da marca não podem transformar Consulta em Plano.
CREATE OR REPLACE FUNCTION public.guard_visual_plan_kind() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.plan_kind IS DISTINCT FROM OLD.plan_kind AND auth.uid() IS NOT NULL
    AND NOT public.is_agency_for_brand(OLD.id) THEN RAISE EXCEPTION 'Somente a agência altera o tipo do documento'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_visual_plan_kind BEFORE UPDATE ON public.brands
FOR EACH ROW EXECUTE FUNCTION public.guard_visual_plan_kind();

CREATE OR REPLACE FUNCTION public.audit_visual_plan() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.brand_plan_events (brand_id, kind, author_id, author_name, body)
    VALUES (NEW.brand_id, 'versao', auth.uid(), coalesce((SELECT display_name FROM public.profiles WHERE id = auth.uid()), 'Equipe'), 'Salvou a versão ' || NEW.version);
  RETURN NEW;
END;
$$;
CREATE TRIGGER audit_visual_plan AFTER INSERT OR UPDATE OF document ON public.brand_plan_documents
FOR EACH ROW EXECUTE FUNCTION public.audit_visual_plan();

-- A busca global usa SECURITY INVOKER: estas restrições também ocultam o legado.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['brand_home_sections', 'objectives', 'espaco360_initiatives', 'espaco360_campaigns', 'brand_section_versions'] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (public.can_read_visual_plan(brand_id))', t || '_consultation_guard', t);
  END LOOP;
  -- Depois da migração visual, o cliente lê somente a publicação, nunca campos do rascunho.
  EXECUTE 'CREATE POLICY section_visual_draft_guard ON public.brand_home_sections AS RESTRICTIVE FOR SELECT TO authenticated USING (public.is_agency_for_brand(brand_id) OR NOT EXISTS (SELECT 1 FROM public.brand_plan_publications p WHERE p.brand_id = brand_home_sections.brand_id))';
END;
$$;

INSERT INTO storage.buckets (id, name, public) VALUES ('plan-assets', 'plan-assets', false)
  ON CONFLICT (id) DO NOTHING;
CREATE POLICY plan_assets_team ON storage.objects FOR ALL TO authenticated
  USING (CASE WHEN bucket_id = 'plan-assets' THEN public.is_agency_for_brand((storage.foldername(name))[1]::uuid) ELSE false END)
  WITH CHECK (CASE WHEN bucket_id = 'plan-assets' THEN public.is_agency_for_brand((storage.foldername(name))[1]::uuid) ELSE false END);
CREATE POLICY plan_assets_published ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'plan-assets' AND EXISTS (
    SELECT 1 FROM public.brand_plan_publications p,
      jsonb_array_elements(p.document->'sections') s,
      jsonb_array_elements(s->'blocks') b,
      jsonb_array_elements(b->'files') f
    WHERE public.can_read_visual_plan(p.brand_id) AND f->>'url' = 'storage://' || storage.objects.name
  ));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.brand_plan_documents, public.brand_plan_events TO authenticated;
GRANT SELECT ON public.brand_plan_publications TO authenticated;
GRANT ALL ON public.brand_plan_documents, public.brand_plan_publications, public.brand_plan_events TO service_role;
