-- Agendamentos: grade do mês com os clientes nas linhas e os dias nas colunas
-- (modelo da planilha do Guilherme), visível e editável por toda a equipe.

-- Linhas extras de um cliente (ex.: "TikTok", "Stories") além da linha principal.
CREATE TABLE public.content_schedule_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 40),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, name)
);
ALTER TABLE public.content_schedule_lines ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_schedule_lines TO authenticated;
GRANT ALL ON public.content_schedule_lines TO service_role;
CREATE POLICY content_schedule_lines_team ON public.content_schedule_lines FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));

-- Cada conteúdo agendado: cliente (e linha), dia, formato e situação.
-- Collab: postado em um perfil, ligado aos outros perfis (aparece nas linhas deles como ligado).
CREATE TABLE public.content_schedule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  line text NOT NULL DEFAULT '',
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('estatico', 'carrossel', 'reels', 'stories', 'video')),
  status text NOT NULL DEFAULT 'em_branco' CHECK (status IN ('em_branco', 'a_definir', 'pendente_interna', 'pendente_externa', 'agendado')),
  collab_brand_ids uuid[] NOT NULL DEFAULT '{}',
  task_id uuid REFERENCES public.workspace_tasks(id) ON DELETE SET NULL,
  note text CHECK (note IS NULL OR length(note) <= 500),
  event_time time,
  position integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX content_schedule_day ON public.content_schedule(day, brand_id);
CREATE INDEX content_schedule_collab ON public.content_schedule USING gin (collab_brand_ids);
ALTER TABLE public.content_schedule ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_schedule TO authenticated;
GRANT ALL ON public.content_schedule TO service_role;
-- Toda a equipe da agência vê e edita; clientes não acessam a grade interna.
CREATE POLICY content_schedule_team ON public.content_schedule FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE TRIGGER trg_content_schedule_touch BEFORE UPDATE ON public.content_schedule
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
