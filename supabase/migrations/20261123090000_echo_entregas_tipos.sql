-- Liderança: tipo e período de cada entrega do mês, e datas que conversam com o Workspace.
-- 1. kind: planejamento (estratégia do mês), feed, stories, video, relatorio, reuniao, outro.
--    period_start/period_end: a parte do mês que a entrega cobre (ex.: Feed · 1ª quinzena = 01–15).
-- 2. Dia acordado na Liderança vira o prazo final do card do Workspace ligado (mesma data nas duas páginas).
-- 3. Prazo do card mudou no Workspace depois do acordo → a entrega volta para "a confirmar" com a data nova.

ALTER TABLE public.monthly_deliverables
  ADD COLUMN kind text NOT NULL DEFAULT 'outro',
  ADD COLUMN period_start date,
  ADD COLUMN period_end date,
  ADD CONSTRAINT monthly_deliverables_period CHECK (period_start IS NULL OR period_end IS NULL OR period_start <= period_end);
CREATE INDEX monthly_deliverables_kind ON public.monthly_deliverables(brand_id, month, kind);

-- Entregas que já existem: tipo pelo título/frente/classificação do card; período pelo card.
UPDATE public.monthly_deliverables d SET
  kind = CASE
    WHEN lower(concat_ws(' ', d.title, w.title, f.name)) ~ '(planej|estrat|estratég)' OR w.kind = 'strategy' THEN 'planejamento'
    WHEN lower(concat_ws(' ', d.title, w.title, f.name)) ~ 'stor' THEN 'stories'
    WHEN lower(concat_ws(' ', d.title, w.title, f.name)) ~ '(reels|video|vídeo|youtube|tiktok)' THEN 'video'
    WHEN lower(concat_ws(' ', d.title, w.title, f.name)) ~ '(feed|post|carross|estátic|estatic)' THEN 'feed'
    WHEN lower(d.title) ~ 'relat' OR w.kind = 'report' THEN 'relatorio'
    WHEN lower(d.title) ~ '(reuni|alinhamento)' OR w.kind = 'meeting_action' THEN 'reuniao'
    ELSE 'outro' END,
  period_start = w.period_start,
  period_end = w.period_end
FROM public.monthly_deliverables d2
LEFT JOIN public.workspace_work_orders w ON w.id = d2.work_order_id
LEFT JOIN public.workspace_fronts f ON f.id = w.front_id
WHERE d.id = d2.id;

-- 2. Liderança → Workspace
CREATE FUNCTION public.echo_deliverable_to_card() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.work_order_id IS NOT NULL AND NEW.agreed_at IS NOT NULL AND NEW.due_date IS NOT NULL THEN
    UPDATE public.workspace_work_orders SET internal_due_date = NEW.due_date
     WHERE id = NEW.work_order_id AND internal_due_date IS DISTINCT FROM NEW.due_date;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.echo_deliverable_to_card() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_deliverable_to_card AFTER INSERT OR UPDATE OF due_date, agreed_at, work_order_id ON public.monthly_deliverables
  FOR EACH ROW EXECUTE FUNCTION public.echo_deliverable_to_card();

-- 3. Workspace → Liderança (o card manda quando alguém muda o prazo final por lá)
CREATE FUNCTION public.echo_card_to_deliverable() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.internal_due_date IS DISTINCT FROM OLD.internal_due_date THEN
    UPDATE public.monthly_deliverables SET due_date = NULL, agreed_at = NULL
     WHERE work_order_id = NEW.id AND done_at IS NULL AND due_date IS DISTINCT FROM NEW.internal_due_date;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.echo_card_to_deliverable() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_card_to_deliverable AFTER UPDATE OF internal_due_date ON public.workspace_work_orders
  FOR EACH ROW EXECUTE FUNCTION public.echo_card_to_deliverable();
