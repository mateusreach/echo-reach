-- Echo · Calendário de planejamento do cliente (07/10/2026)
--
-- A equipe monta o mês do cliente antes de enviar para aprovação:
--   calendar_months   → o planejamento de um mês (rascunho → em revisão → enviado), com objetivo e notas
--   calendar_entries  → o que acontece no mês: conteúdos (com briefing, legenda, arquivos e checklist
--                       de produção), ações, campanhas (período), cronogramas de WhatsApp, eventos, datas.
--                       Vários por dia. Só o CONTEÚDO vira material de aprovação (like_items) ao enviar.
--   calendar_dates    → datas personalizadas (da agência para todos ou de um cliente), fixas por ano
--                       ou numa data única, com duração de dia, semana ou mês (ex.: aniversário).
--   calendar_settings → o que aparece no calendário: feriados, datas comerciais gerais, ramos do
--                       cliente (saúde, beleza…), datas desligadas e aniversário da marca.
-- Tudo é da equipe da agência. Estas tabelas não são do Like: o planejamento continua mesmo com o
-- Like suspenso; só o envio para aprovação depende do Like.

CREATE TABLE IF NOT EXISTS public.calendar_months (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'em_revisao', 'enviado')),
  goal text CHECK (goal IS NULL OR char_length(goal) <= 2000),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 8000),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sent_at timestamptz,
  sent_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, month)
);

CREATE TABLE IF NOT EXISTS public.calendar_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('conteudo', 'acao', 'campanha', 'whatsapp', 'evento', 'data', 'outro')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  start_date date NOT NULL,
  end_date date,
  time time,
  color text CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 8000),
  -- Conteúdo
  format text CHECK (format IS NULL OR format IN ('post', 'carrossel', 'video', 'stories', 'roteiro', 'texto', 'peca', 'outro')),
  channel text CHECK (channel IS NULL OR char_length(channel) <= 80),
  campaign_id uuid REFERENCES public.calendar_entries(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'em_producao', 'pronto', 'enviado', 'aprovado', 'ajustes')),
  briefing text CHECK (briefing IS NULL OR char_length(briefing) <= 8000),
  caption text CHECK (caption IS NULL OR char_length(caption) <= 8000),
  cta text CHECK (cta IS NULL OR char_length(cta) <= 500),
  hashtags text CHECK (hashtags IS NULL OR char_length(hashtags) <= 2000),
  owner_name text,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  files jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(files) = 'array'),
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checklist) = 'array'),
  like_item_id uuid,
  position integer NOT NULL DEFAULT 0,
  created_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS calendar_entries_brand_date_idx ON public.calendar_entries (brand_id, start_date);
CREATE INDEX IF NOT EXISTS calendar_entries_like_item_idx ON public.calendar_entries (like_item_id) WHERE like_item_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.calendar_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  kind text NOT NULL DEFAULT 'comercial' CHECK (kind IN ('feriado', 'comercial', 'segmento', 'aniversario', 'marca', 'outro')),
  month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  day smallint NOT NULL CHECK (day BETWEEN 1 AND 31),
  year smallint CHECK (year IS NULL OR year BETWEEN 2000 AND 2100),
  span text NOT NULL DEFAULT 'dia' CHECK (span IN ('dia', 'semana', 'mes')),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS calendar_dates_scope_idx ON public.calendar_dates (organization_id, brand_id);

CREATE TABLE IF NOT EXISTS public.calendar_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE,
  show_holidays boolean NOT NULL DEFAULT true,
  show_commercial boolean NOT NULL DEFAULT true,
  segments text[] NOT NULL DEFAULT '{}',
  disabled_keys text[] NOT NULL DEFAULT '{}',
  birthday date,
  birthday_span text NOT NULL DEFAULT 'dia' CHECK (birthday_span IN ('dia', 'semana', 'mes')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Uma configuração da agência (brand_id nulo) e uma por cliente.
CREATE UNIQUE INDEX IF NOT EXISTS calendar_settings_org_uq ON public.calendar_settings (organization_id) WHERE brand_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS calendar_settings_brand_uq ON public.calendar_settings (brand_id) WHERE brand_id IS NOT NULL;

-- Organização preenchida a partir da marca (nunca confiando no navegador).
CREATE OR REPLACE FUNCTION public.calendar_fill_org() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.brand_id IS NOT NULL THEN
    SELECT organization_id INTO NEW.organization_id FROM public.brands WHERE id = NEW.brand_id;
  ELSIF NEW.organization_id IS NULL THEN
    NEW.organization_id := public.current_organization_id();
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['calendar_months', 'calendar_entries', 'calendar_dates', 'calendar_settings'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP TRIGGER IF EXISTS calendar_fill_org ON public.%I', t);
    EXECUTE format('CREATE TRIGGER calendar_fill_org BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.calendar_fill_org()', t);
  END LOOP;
END $$;

-- Planejamento e entradas: equipe da agência da marca.
DROP POLICY IF EXISTS calendar_months_agency ON public.calendar_months;
CREATE POLICY calendar_months_agency ON public.calendar_months FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
DROP POLICY IF EXISTS calendar_entries_agency ON public.calendar_entries;
CREATE POLICY calendar_entries_agency ON public.calendar_entries FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
-- A campanha ligada precisa ser da mesma marca.
CREATE OR REPLACE FUNCTION public.calendar_entry_same_brand() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.campaign_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.calendar_entries c WHERE c.id = NEW.campaign_id AND c.brand_id = NEW.brand_id AND c.kind = 'campanha') THEN
    RAISE EXCEPTION 'A campanha escolhida não é deste cliente.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS calendar_entry_same_brand ON public.calendar_entries;
CREATE TRIGGER calendar_entry_same_brand BEFORE INSERT OR UPDATE OF campaign_id, brand_id ON public.calendar_entries FOR EACH ROW EXECUTE FUNCTION public.calendar_entry_same_brand();

-- Datas e configurações: da agência (brand_id nulo) ou de um cliente.
DROP POLICY IF EXISTS calendar_dates_agency ON public.calendar_dates;
CREATE POLICY calendar_dates_agency ON public.calendar_dates FOR ALL TO authenticated
  USING (CASE WHEN brand_id IS NULL THEN public.is_agency_org(organization_id) ELSE public.is_agency_for_brand(brand_id) END)
  WITH CHECK (CASE WHEN brand_id IS NULL THEN public.is_agency_org(organization_id) ELSE public.is_agency_for_brand(brand_id) END);
DROP POLICY IF EXISTS calendar_settings_agency ON public.calendar_settings;
CREATE POLICY calendar_settings_agency ON public.calendar_settings FOR ALL TO authenticated
  USING (CASE WHEN brand_id IS NULL THEN public.is_agency_org(organization_id) ELSE public.is_agency_for_brand(brand_id) END)
  WITH CHECK (CASE WHEN brand_id IS NULL THEN public.is_agency_org(organization_id) ELSE public.is_agency_for_brand(brand_id) END);
