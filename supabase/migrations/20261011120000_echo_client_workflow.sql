-- Configuração por marca, independente do estado do módulo Like.
CREATE TABLE public.brand_workflow_settings (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES public.profiles(id),
  coverage_until date,
  welcome text NOT NULL DEFAULT ''
);
ALTER TABLE public.brand_workflow_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brand_workflow_settings TO authenticated;
CREATE POLICY workflow_team ON public.brand_workflow_settings FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE POLICY workflow_client ON public.brand_workflow_settings FOR SELECT TO authenticated
  USING (public.is_brand_member(brand_id));

ALTER TABLE public.workspace_tasks
  ADD COLUMN review_owner_id uuid REFERENCES public.profiles(id),
  ADD COLUMN review_priority integer NOT NULL DEFAULT 0,
  ADD COLUMN review_position integer NOT NULL DEFAULT 0 CHECK (review_position >= 0),
  ADD COLUMN review_at timestamptz;
CREATE INDEX workspace_internal_review_queue ON public.workspace_tasks(review_priority DESC, review_at) WHERE status = 'Avaliação interna';

-- A configuração não pode apontar para um usuário de outra organização.
CREATE FUNCTION public.echo_validate_workflow_reviewer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.reviewer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles p JOIN brands b ON b.organization_id = p.organization_id
    JOIN user_roles r ON r.user_id = p.id AND r.role IN ('agency_admin', 'agency_member')
    WHERE b.id = NEW.brand_id AND p.id = NEW.reviewer_id AND p.active IS DISTINCT FROM false
  ) THEN RAISE EXCEPTION 'Escolha um avaliador ativo da equipe desta marca.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER workflow_validate BEFORE INSERT OR UPDATE ON public.brand_workflow_settings
FOR EACH ROW EXECUTE FUNCTION public.echo_validate_workflow_reviewer();

CREATE FUNCTION public.echo_task_defaults() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.owner_name IS NULL AND NEW.owner_id IS NULL THEN
    SELECT o.owner_name, o.owner_id INTO NEW.owner_name, NEW.owner_id
    FROM workspace_client_task_owners o
    WHERE o.brand_id = NEW.brand_id AND lower(trim(o.task_title)) = lower(trim(NEW.title)) LIMIT 1;
  END IF;
  IF NEW.status = 'Avaliação interna' AND NEW.review_owner_id IS NULL THEN
    SELECT reviewer_id INTO NEW.review_owner_id FROM brand_workflow_settings WHERE brand_id = NEW.brand_id;
  END IF;
  IF NEW.review_owner_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.review_owner_id IS DISTINCT FROM OLD.review_owner_id) AND NOT EXISTS (
    SELECT 1 FROM profiles p JOIN brands b ON b.organization_id = p.organization_id
    JOIN user_roles r ON r.user_id = p.id AND r.role IN ('agency_admin', 'agency_member')
    WHERE b.id = NEW.brand_id AND p.id = NEW.review_owner_id AND p.active IS DISTINCT FROM false
  ) THEN RAISE EXCEPTION 'Avaliador inválido para esta marca.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_defaults BEFORE INSERT OR UPDATE ON public.workspace_tasks
FOR EACH ROW EXECUTE FUNCTION public.echo_task_defaults();

CREATE FUNCTION public.echo_notify_task_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE slug text; assigned boolean; reviewing boolean;
BEGIN
  SELECT b.slug INTO slug FROM brands b WHERE b.id = NEW.brand_id;
  IF TG_OP = 'INSERT' THEN
    assigned := NEW.owner_id IS NOT NULL;
    reviewing := NEW.status = 'Avaliação interna';
  ELSE
    assigned := NEW.owner_id IS NOT NULL AND NEW.owner_id IS DISTINCT FROM OLD.owner_id;
    reviewing := NEW.status = 'Avaliação interna' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.review_owner_id IS DISTINCT FROM OLD.review_owner_id);
  END IF;
  -- Quem atribui a si mesmo não precisa ser avisado.
  IF assigned AND NEW.owner_id IS DISTINCT FROM auth.uid() AND EXISTS (SELECT 1 FROM profiles p JOIN brands b ON b.organization_id=p.organization_id WHERE p.id=NEW.owner_id AND b.id=NEW.brand_id) THEN
    INSERT INTO notifications(user_id,brand_id,kind,title,body,link)
    VALUES(NEW.owner_id,NEW.brand_id,'workspace.atribuicao','Uma tarefa foi atribuída a você',NEW.title,'/workspace/cliente/'||slug);
  END IF;
  IF reviewing AND NEW.review_owner_id IS NOT NULL AND NEW.review_owner_id IS DISTINCT FROM auth.uid() THEN
    INSERT INTO notifications(user_id,brand_id,kind,title,body,link)
    VALUES(NEW.review_owner_id,NEW.brand_id,'workspace.avaliacao','Material pronto para avaliação interna',NEW.title,'/workspace/avaliacoes');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_assignment_notification AFTER INSERT OR UPDATE ON public.workspace_tasks
FOR EACH ROW EXECUTE FUNCTION public.echo_notify_task_assignment();
REVOKE ALL ON FUNCTION public.echo_validate_workflow_reviewer(), public.echo_task_defaults(), public.echo_notify_task_assignment() FROM PUBLIC, anon, authenticated;

CREATE TABLE public.workspace_review_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) DEFAULT auth.uid(),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  CHECK (ends_at > starts_at)
);
ALTER TABLE public.workspace_review_availability ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_review_availability TO authenticated;
CREATE POLICY review_availability_read ON public.workspace_review_availability FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=user_id AND public.is_agency_org(p.organization_id)));
CREATE POLICY review_availability_write ON public.workspace_review_availability FOR ALL TO authenticated
USING (user_id=auth.uid() AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND public.is_agency_org(p.organization_id)))
WITH CHECK (user_id=auth.uid() AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND public.is_agency_org(p.organization_id)));

-- Visibilidade por área: aplica-se também a acessos diretos à API.
ALTER TABLE public.brand_workflow_settings ADD COLUMN visible_sections text[] NOT NULL DEFAULT ARRAY['visao','estrategias','campanhas','tarefas','solicitacoes','entregas','reunioes','notas','revisoes','canais','agenda','resultados','plano'];
CREATE FUNCTION public.echo_client_section_visible(p_brand uuid, p_section text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.is_agency_for_brand(p_brand) OR (
   public.is_brand_member(p_brand) AND coalesce((SELECT p_section = ANY(s.visible_sections) FROM brand_workflow_settings s WHERE s.brand_id=p_brand),true)
 );
$$;
REVOKE ALL ON FUNCTION public.echo_client_section_visible(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.echo_client_section_visible(uuid,text) TO authenticated;
DO $$
DECLARE entry record;
BEGIN
 FOR entry IN SELECT * FROM (VALUES
  ('espaco360_initiatives','estrategias'),('espaco360_campaigns','campanhas'),
  ('espaco360_tasks','tarefas'),('solicitacoes','solicitacoes'),('deliveries','entregas'),
  ('espaco360_meetings','reunioes'),('espaco360_meeting_tasks','reunioes'),
  ('espaco360_notes','notas'),('espaco360_monthly_tracking','revisoes'),
  ('espaco360_channels','canais'),('espaco360_calendar_events','agenda')
 ) AS sections(table_name, section_name) LOOP
  EXECUTE format('CREATE POLICY client_section_visibility ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.echo_client_section_visible(brand_id,%L)) WITH CHECK (public.echo_client_section_visible(brand_id,%L))',entry.table_name,entry.section_name,entry.section_name);
 END LOOP;
END $$;

-- Avaliar e mover a tarefa é uma única transação, com proteção contra decisão repetida.
CREATE FUNCTION public.echo_decide_internal_review(p_task uuid, p_decision text, p_phrases text[], p_comment text, p_checklist jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t workspace_tasks%ROWTYPE; next_status text; reviewer text;
BEGIN
 SELECT * INTO t FROM workspace_tasks WHERE id=p_task FOR UPDATE;
 IF t.id IS NULL OR NOT public.is_agency_for_brand(t.brand_id) THEN RAISE EXCEPTION 'Sem acesso à tarefa.'; END IF;
 IF t.status <> 'Avaliação interna' THEN RAISE EXCEPTION 'A tarefa já saiu da avaliação interna. Atualize a fila.'; END IF;
 IF p_decision NOT IN ('aprovado','ajuste') THEN RAISE EXCEPTION 'Decisão inválida.'; END IF;
 IF p_decision='ajuste' AND nullif(trim(p_comment),'') IS NULL AND coalesce(array_length(p_phrases,1),0)=0 THEN RAISE EXCEPTION 'Descreva o ajuste solicitado.'; END IF;
 SELECT coalesce(display_name,email) INTO reviewer FROM profiles WHERE id=auth.uid();
 INSERT INTO workspace_reviews(task_id,brand_id,scope,decision,phrases,comment,checklist,reviewer_id,reviewer_name)
 VALUES(t.id,t.brand_id,'interna',p_decision,coalesce(p_phrases,'{}'),nullif(trim(p_comment),''),coalesce(p_checklist,'[]'),auth.uid(),reviewer);
 next_status := CASE WHEN p_decision='aprovado' THEN 'Concluído' ELSE 'Ajuste' END;
 UPDATE workspace_tasks SET status=next_status, completed_at=CASE WHEN next_status='Concluído' THEN current_date ELSE NULL END,
 note=CASE WHEN p_decision='ajuste' THEN concat_ws(E'\n',note,'Ajuste pedido: '||concat_ws(' · ',nullif(array_to_string(p_phrases,' · '),''),nullif(trim(p_comment),''))) ELSE note END
 WHERE id=t.id;
 RETURN next_status;
END $$;
REVOKE ALL ON FUNCTION public.echo_decide_internal_review(uuid,text,text[],text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.echo_decide_internal_review(uuid,text,text[],text,jsonb) TO authenticated;

-- O portal do Workspace expõe apenas dados escolhidos, nunca notas internas ou responsáveis.
ALTER TABLE public.workspace_tasks ADD COLUMN client_visible boolean NOT NULL DEFAULT false;
CREATE POLICY workspace_tasks_internal_details ON public.workspace_tasks AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.is_agency_for_brand(brand_id));
CREATE POLICY workspace_reviews_internal_details ON public.workspace_reviews AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.is_agency_for_brand(brand_id));
CREATE FUNCTION public.echo_client_workspace(p_brand uuid)
RETURNS TABLE(id uuid,title text,status text,due_date date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_agency_for_brand(p_brand) AND NOT EXISTS (
  SELECT 1 FROM brand_members m JOIN brands b ON b.id=m.brand_id
  WHERE m.brand_id=p_brand AND m.user_id=auth.uid()
    AND 'workspace.visualizar'=ANY(m.permissions)
    AND coalesce((b.modules->>'workspace')::boolean,true)
 ) THEN RAISE EXCEPTION 'Acesso ao Workspace não liberado para esta marca.'; END IF;
 RETURN QUERY SELECT t.id,t.title,t.status,t.due_date FROM workspace_tasks t
 WHERE t.brand_id=p_brand AND t.client_visible ORDER BY t.due_date NULLS LAST,t.title;
END $$;
REVOKE ALL ON FUNCTION public.echo_client_workspace(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.echo_client_workspace(uuid) TO authenticated;


-- Etapas históricas ficam preservadas, mas não bloqueiam novas conclusões.
ALTER TABLE public.workspace_tasks ADD COLUMN archived_internal_step boolean NOT NULL DEFAULT false;
UPDATE public.workspace_tasks SET archived_internal_step=true
WHERE trim(title) ~* '^avaliação interna( [0-9]+| final)?$';
CREATE OR REPLACE FUNCTION public.sync_work_order_completion(p_work_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_total integer;
  v_done integer;
  v_status text;
BEGIN
  IF p_work_order_id IS NULL THEN RETURN; END IF;
  SELECT status INTO v_status FROM public.workspace_work_orders WHERE id = p_work_order_id;
  IF v_status IS NULL THEN RETURN; END IF;

  SELECT count(*), count(*) FILTER (WHERE status = 'Concluído')
    INTO v_total, v_done
  FROM public.workspace_tasks WHERE work_order_id = p_work_order_id AND NOT archived_internal_step;

  IF v_total > 0 AND v_total = v_done THEN
    UPDATE public.workspace_work_orders SET status = 'Concluída'
     WHERE id = p_work_order_id AND status <> 'Concluída';

    UPDATE public.espaco360_tasks t SET status = 'concluida'
    FROM public.workspace_work_order_sources src
    WHERE src.work_order_id = p_work_order_id
      AND src.source_module = 'espaco360'
      AND t.status <> 'concluida'
      AND t.id = CASE src.source_type
                   WHEN 'tarefa' THEN src.source_id
                   WHEN 'solicitacao' THEN (SELECT task_id FROM public.solicitacoes WHERE id = src.source_id)
                 END;
  ELSIF v_status = 'Concluída' THEN
    UPDATE public.workspace_work_orders SET status = 'Aberta' WHERE id = p_work_order_id;

    UPDATE public.espaco360_tasks t SET status = 'em_andamento'
    FROM public.workspace_work_order_sources src
    WHERE src.work_order_id = p_work_order_id
      AND src.source_module = 'espaco360'
      AND t.status = 'concluida'
      AND t.id = CASE src.source_type
                   WHEN 'tarefa' THEN src.source_id
                   WHEN 'solicitacao' THEN (SELECT task_id FROM public.solicitacoes WHERE id = src.source_id)
                 END;
  END IF;
END;
$$;


DO $$
DECLARE target uuid;
BEGIN
 FOR target IN SELECT DISTINCT work_order_id FROM public.workspace_tasks WHERE archived_internal_step AND work_order_id IS NOT NULL LOOP
  PERFORM public.sync_work_order_completion(target);
 END LOOP;
END $$;
