-- Anotações do cliente: informações importantes, acordos, comunicados e instruções.
-- Texto ou checklist, com comentários (quem publicou, data e hora). Só a equipe da agência vê.
CREATE TABLE public.client_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'informacao' CHECK (kind IN ('informacao', 'acordo', 'comunicado', 'instrucao')),
  format text NOT NULL DEFAULT 'texto' CHECK (format IN ('texto', 'checklist')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  body text CHECK (body IS NULL OR length(body) <= 8000),
  -- Checklist: [{ "id": "...", "text": "...", "done": false, "doneBy": "uuid", "doneAt": "iso" }]
  items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  pinned boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX client_notes_brand ON public.client_notes(brand_id, pinned DESC, created_at DESC);
ALTER TABLE public.client_notes ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_notes TO authenticated;
GRANT ALL ON public.client_notes TO service_role;
CREATE POLICY client_notes_team ON public.client_notes FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE TRIGGER trg_client_notes_touch BEFORE UPDATE ON public.client_notes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.client_note_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id uuid NOT NULL REFERENCES public.client_notes(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 4000),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX client_note_comments_note ON public.client_note_comments(note_id, created_at);
ALTER TABLE public.client_note_comments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.client_note_comments TO authenticated;
GRANT ALL ON public.client_note_comments TO service_role;
CREATE POLICY client_note_comments_read ON public.client_note_comments FOR SELECT TO authenticated
  USING (public.is_agency_for_brand(brand_id));
-- Comenta quem é da equipe, sempre em nome próprio; apaga só o próprio comentário.
CREATE POLICY client_note_comments_insert ON public.client_note_comments FOR INSERT TO authenticated
  WITH CHECK (public.is_agency_for_brand(brand_id) AND created_by = auth.uid()
    AND EXISTS (SELECT 1 FROM public.client_notes n WHERE n.id = note_id AND n.brand_id = client_note_comments.brand_id));
CREATE POLICY client_note_comments_delete ON public.client_note_comments FOR DELETE TO authenticated
  USING (public.is_agency_for_brand(brand_id) AND created_by = auth.uid());
