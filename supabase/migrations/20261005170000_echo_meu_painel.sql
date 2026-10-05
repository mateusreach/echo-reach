-- Echo · Meu Painel (05/10/2026)
-- Blocos que cada pessoa monta na página inicial: texto, imagem ou link (comercial, agenda,
-- documentos, materiais do dia a dia), escolhendo em quais páginas aparecem.
-- "pessoal": só quem criou vê. "equipe": toda a equipe da agência vê; só quem criou ou um
-- administrador da agência edita.

CREATE TABLE IF NOT EXISTS public.user_panel_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT auth.uid(),
  scope text NOT NULL DEFAULT 'pessoal' CHECK (scope IN ('pessoal', 'equipe')),
  kind text NOT NULL CHECK (kind IN ('texto', 'imagem', 'link')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body text CHECK (body IS NULL OR char_length(body) <= 4000),
  url text CHECK (url IS NULL OR (char_length(url) <= 2000 AND url ~* '^(https?://|mailto:|/)')),
  image_url text CHECK (image_url IS NULL OR char_length(image_url) <= 4000),
  pages text[] NOT NULL DEFAULT ARRAY['inicio']::text[]
    CHECK (pages <@ ARRAY['inicio','workspace','brand','espaco360','configuracoes']::text[] AND cardinality(pages) >= 1),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_panel_blocks ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS user_panel_blocks_owner_idx ON public.user_panel_blocks (owner_id);
CREATE INDEX IF NOT EXISTS user_panel_blocks_org_idx ON public.user_panel_blocks (organization_id, scope);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_panel_blocks TO authenticated;

DROP POLICY IF EXISTS user_panel_blocks_read ON public.user_panel_blocks;
CREATE POLICY user_panel_blocks_read ON public.user_panel_blocks FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR (scope = 'equipe' AND public.is_agency_org(organization_id)));

-- Criar: sempre como dono, na própria organização; bloco de equipe só por quem é da agência.
DROP POLICY IF EXISTS user_panel_blocks_insert ON public.user_panel_blocks;
CREATE POLICY user_panel_blocks_insert ON public.user_panel_blocks FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid()
    AND organization_id = (SELECT organization_id FROM public.profiles WHERE id = auth.uid())
    AND (scope = 'pessoal' OR public.is_agency_org(organization_id)));

DROP POLICY IF EXISTS user_panel_blocks_update ON public.user_panel_blocks;
CREATE POLICY user_panel_blocks_update ON public.user_panel_blocks FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR (scope = 'equipe' AND public.has_role(auth.uid(), 'agency_admin') AND public.is_agency_org(organization_id)))
  WITH CHECK (organization_id = (SELECT organization_id FROM public.profiles WHERE id = auth.uid())
    AND (scope = 'pessoal' OR public.is_agency_org(organization_id)));

DROP POLICY IF EXISTS user_panel_blocks_delete ON public.user_panel_blocks;
CREATE POLICY user_panel_blocks_delete ON public.user_panel_blocks FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR (scope = 'equipe' AND public.has_role(auth.uid(), 'agency_admin') AND public.is_agency_org(organization_id)));

CREATE OR REPLACE FUNCTION public.user_panel_blocks_touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS user_panel_blocks_touch ON public.user_panel_blocks;
CREATE TRIGGER user_panel_blocks_touch BEFORE UPDATE ON public.user_panel_blocks FOR EACH ROW EXECUTE FUNCTION public.user_panel_blocks_touch();
