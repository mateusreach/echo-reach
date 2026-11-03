-- Cronograma de entregas da liderança: cada entrega do mês tem dia combinado (due_date),
-- quem responde por ela perante a liderança e quando o acordo foi feito.
ALTER TABLE public.monthly_deliverables
  ADD COLUMN owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN agreed_at timestamptz;
CREATE INDEX monthly_deliverables_due ON public.monthly_deliverables(due_date) WHERE done_at IS NULL;
