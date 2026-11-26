-- Calendário · briefing mais completo e avaliação interna do conteúdo.
-- Nada do que já foi escrito muda: todas as colunas novas são opcionais.
--   objective        → objetivo do post (o que ele precisa provocar).
--   drive_url        → link da pasta do Drive com o material bruto para a equipe editar.
--   reference_links  → referências visuais e de texto.
--   review           → avaliação da equipe antes de ir ao cliente:
--                      { status: pendente | aprovado | ajustes, notes: [{ id, kind: ajuste | instrucao, text, author, at, done }] }

ALTER TABLE public.calendar_entries
  ADD COLUMN IF NOT EXISTS objective text CHECK (objective IS NULL OR char_length(objective) <= 2000),
  ADD COLUMN IF NOT EXISTS drive_url text CHECK (drive_url IS NULL OR (char_length(drive_url) <= 1000 AND drive_url ~ '^https://')),
  ADD COLUMN IF NOT EXISTS reference_links text CHECK (reference_links IS NULL OR char_length(reference_links) <= 4000),
  ADD COLUMN IF NOT EXISTS review jsonb NOT NULL DEFAULT '{"status":"pendente","notes":[]}'::jsonb CHECK (jsonb_typeof(review) = 'object');
