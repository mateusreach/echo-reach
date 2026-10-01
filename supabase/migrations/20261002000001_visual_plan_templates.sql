-- Reutiliza o cadastro existente; modelos antigos continuam compativeis.
ALTER TABLE public.plan_templates
  ADD COLUMN IF NOT EXISTS visual_document jsonb;
ALTER TABLE public.plan_templates
  ADD CONSTRAINT plan_templates_visual_document_object
  CHECK (visual_document IS NULL OR jsonb_typeof(visual_document) = 'object');
