-- Calendário · organização interna do mês (aba "Planejamento do mês").
-- Coluna opcional; nada do que já existe muda.
--   plan → { tasks:  [{ id, text, done, important, due, owner }],
--            shoots: [{ id, date, time, title, place, notes, done }],
--            links:  [{ id, label, url, kind: documento | roteiro | midia | drive | referencia | outro }] }
-- As anotações livres do mês usam a coluna notes, que já existia.

ALTER TABLE public.calendar_months
  ADD COLUMN IF NOT EXISTS plan jsonb NOT NULL DEFAULT '{"tasks":[],"shoots":[],"links":[]}'::jsonb
    CHECK (jsonb_typeof(plan) = 'object' AND pg_column_size(plan) <= 200000);
