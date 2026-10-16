-- Cada horário de disponibilidade guarda quanto tempo o avaliador leva por peça:
-- o período vira horários exatos (ex.: 9h–12h com 45 min → 09:00, 09:45, 10:30, 11:15).
ALTER TABLE public.workspace_review_availability
  ADD COLUMN minutes_per_review integer NOT NULL DEFAULT 30 CHECK (minutes_per_review BETWEEN 10 AND 240);
