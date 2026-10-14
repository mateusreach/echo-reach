-- Agenda pessoal ligada ao Google Agenda e rotinas fixas da equipe.

-- 1. Vínculo de agenda de cada pessoa. Privado: só a própria pessoa lê e altera.
--    google_ics_url: "endereço secreto no formato iCal" da agenda Google (leitura, Google → Echo).
--    export_token:   chave do link da agenda do Echo para assinar no Google (Echo → Google).
CREATE TABLE public.user_calendar_links (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT auth.uid(),
  google_ics_url text CHECK (google_ics_url IS NULL OR google_ics_url ~ '^https://calendar\.google\.com/calendar/ical/'),
  export_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_calendar_links ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_calendar_links TO authenticated;
GRANT ALL ON public.user_calendar_links TO service_role;
CREATE POLICY calendar_links_own ON public.user_calendar_links FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE TRIGGER trg_calendar_links_touch BEFORE UPDATE ON public.user_calendar_links
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 2. Rotinas fixas da equipe (agenda compartilhada): semanal, quinzenal ou mensal.
CREATE TABLE public.team_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text,
  frequency text NOT NULL CHECK (frequency IN ('semanal', 'quinzenal', 'mensal')),
  weekday smallint CHECK (weekday BETWEEN 0 AND 6),        -- semanal/quinzenal: 0 = domingo
  month_day smallint CHECK (month_day BETWEEN 1 AND 31),   -- mensal: dia do mês (vale o último dia em meses curtos)
  start_date date NOT NULL DEFAULT current_date,           -- âncora da quinzena e início da rotina
  start_time time,
  duration_min integer CHECK (duration_min IS NULL OR duration_min BETWEEN 5 AND 720),
  people uuid[] NOT NULL DEFAULT '{}',                     -- vazio = equipe toda
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((frequency = 'mensal' AND month_day IS NOT NULL) OR (frequency <> 'mensal' AND weekday IS NOT NULL))
);
ALTER TABLE public.team_routines ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_routines TO authenticated;
GRANT ALL ON public.team_routines TO service_role;
CREATE POLICY team_routines_agency ON public.team_routines FOR ALL TO authenticated
  USING (public.is_agency_org(organization_id)) WITH CHECK (public.is_agency_org(organization_id));
CREATE TRIGGER trg_team_routines_touch BEFORE UPDATE ON public.team_routines
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX team_routines_org ON public.team_routines(organization_id) WHERE active;
