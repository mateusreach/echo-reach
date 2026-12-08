-- Echo · Rotinas recorrentes (série + ocorrências)
-- Amplia team_routines sem perder nada do que já existe:
--   • novas repetições: todo dia, dias úteis e dias da semana escolhidos;
--   • fim opcional, tipo (compromisso x tarefa a cumprir), conclusão por equipe ou por pessoa,
--     responsável, clientes ligados e o que fazer em fim de semana/feriado;
--   • parent_id liga a série nova à antiga quando alguém muda “desta data em diante”.
-- Cria team_routine_occurrences: só existe linha quando alguém AGE numa ocorrência (iniciou,
-- concluiu, adiou, cancelou, anotou). As ocorrências “normais” são calculadas, então uma rotina
-- diária não gera milhares de linhas. Uma linha por (rotina, dia) — repetir o clique não duplica.

-- 1) Série -----------------------------------------------------------------------------------
ALTER TABLE public.team_routines
  ADD COLUMN IF NOT EXISTS weekdays smallint[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS end_date date,
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'compromisso',
  ADD COLUMN IF NOT EXISTS completion text NOT NULL DEFAULT 'equipe',
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS brand_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS off_days text NOT NULL DEFAULT 'manter',
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.team_routines(id) ON DELETE SET NULL;

-- Os CHECKs antigos (frequência e “mensal exige dia do mês / demais exigem dia da semana”) não
-- comportam as novas repetições: troca por versões nomeadas, que continuam aceitando as linhas antigas.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.team_routines'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%frequency%'
  LOOP
    EXECUTE format('ALTER TABLE public.team_routines DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_frequency_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_frequency_ok
  CHECK (frequency IN ('diaria', 'dias_uteis', 'dias_semana', 'semanal', 'quinzenal', 'mensal'));
ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_rule_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_rule_ok CHECK (
  (frequency = 'mensal' AND month_day IS NOT NULL)
  OR (frequency IN ('semanal', 'quinzenal') AND weekday IS NOT NULL)
  OR (frequency = 'dias_semana' AND cardinality(weekdays) > 0)
  OR frequency IN ('diaria', 'dias_uteis')
);
ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_weekdays_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_weekdays_ok CHECK (weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]);
ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_kind_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_kind_ok CHECK (kind IN ('compromisso', 'tarefa'));
ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_completion_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_completion_ok CHECK (completion IN ('equipe', 'individual'));
ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_off_days_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_off_days_ok CHECK (off_days IN ('manter', 'pular', 'adiar'));
ALTER TABLE public.team_routines DROP CONSTRAINT IF EXISTS team_routines_end_ok;
ALTER TABLE public.team_routines ADD CONSTRAINT team_routines_end_ok CHECK (end_date IS NULL OR end_date >= start_date);

-- 2) Ocorrências ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_routine_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  routine_id uuid NOT NULL REFERENCES public.team_routines(id) ON DELETE CASCADE,
  occurrence_date date NOT NULL,                    -- o dia previsto pela regra (identidade da ocorrência)
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'em_andamento', 'concluida', 'adiada', 'cancelada')),
  moved_to date,                                    -- adiada: o novo dia
  moved_time time,
  note text,
  reason text,                                      -- justificativa de adiar/cancelar
  done_by uuid[] NOT NULL DEFAULT '{}',             -- conclusão por pessoa: quem já concluiu
  done_at timestamptz,
  started_at timestamptz,
  updated_by uuid REFERENCES public.profiles(id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (routine_id, occurrence_date),
  CHECK (status <> 'adiada' OR moved_to IS NOT NULL)
);
ALTER TABLE public.team_routine_occurrences ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_routine_occurrences TO authenticated;
GRANT ALL ON public.team_routine_occurrences TO service_role;
DROP POLICY IF EXISTS team_routine_occurrences_agency ON public.team_routine_occurrences;
CREATE POLICY team_routine_occurrences_agency ON public.team_routine_occurrences FOR ALL TO authenticated
  USING (public.is_agency_org(organization_id)) WITH CHECK (public.is_agency_org(organization_id));
DROP TRIGGER IF EXISTS trg_team_routine_occurrences_touch ON public.team_routine_occurrences;
CREATE TRIGGER trg_team_routine_occurrences_touch BEFORE UPDATE ON public.team_routine_occurrences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX IF NOT EXISTS team_routine_occ_day ON public.team_routine_occurrences(organization_id, occurrence_date);
CREATE INDEX IF NOT EXISTS team_routine_occ_moved ON public.team_routine_occurrences(organization_id, moved_to) WHERE moved_to IS NOT NULL;

-- A ocorrência pertence sempre à mesma agência da rotina (impede gravar numa rotina de outra agência).
CREATE OR REPLACE FUNCTION public.team_routine_occ_org()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT organization_id INTO NEW.organization_id FROM public.team_routines WHERE id = NEW.routine_id;
  IF NEW.organization_id IS NULL THEN RAISE EXCEPTION 'Rotina não encontrada'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_team_routine_occ_org ON public.team_routine_occurrences;
CREATE TRIGGER trg_team_routine_occ_org BEFORE INSERT OR UPDATE OF routine_id ON public.team_routine_occurrences
  FOR EACH ROW EXECUTE FUNCTION public.team_routine_occ_org();
