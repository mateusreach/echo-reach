-- Fluxos operacionais do anexo de 30/09. Aplicação aditiva e idempotente.
ALTER TABLE public.workspace_tasks ADD COLUMN IF NOT EXISTS like_approval boolean NOT NULL DEFAULT false;
ALTER TABLE public.workspace_tasks ADD COLUMN IF NOT EXISTS material_type text;
ALTER TABLE public.workspace_tasks ADD COLUMN IF NOT EXISTS source_template_id uuid REFERENCES public.workspace_templates(id) ON DELETE SET NULL;
ALTER TABLE public.workspace_tasks ADD COLUMN IF NOT EXISTS template_position integer;
CREATE UNIQUE INDEX IF NOT EXISTS workspace_tasks_template_position_key ON public.workspace_tasks(work_order_id,source_template_id,template_position);

-- Modelos novos não alteram modelos personalizados nem tarefas em execução.
DO $$
DECLARE o uuid; item jsonb;
BEGIN
 FOR o IN SELECT id FROM public.organizations LOOP
  FOR item IN SELECT value FROM jsonb_array_elements($models$[{"name": "Feed do Instagram", "kind": "content_cycle", "tasks": [{"title": "Estratégia Direção", "sector": "Planejamento", "days_before": 22, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Estratégia Equipe", "sector": "Planejamento", "days_before": 21, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Conteúdo", "sector": "Planejamento", "days_before": 20, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 1", "sector": "Planejamento", "days_before": 19, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Troca com Cliente", "sector": "Planejamento", "days_before": 18, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Documento de Conteúdo", "sector": "Planejamento", "days_before": 17, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Roteiros", "sector": "Planejamento", "days_before": 16, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 2", "sector": "Planejamento", "days_before": 15, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Agendamento de Produção", "sector": "Planejamento", "days_before": 14, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Produção de Conteúdo", "sector": "Planejamento", "days_before": 13, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Briefing", "sector": "Criação / Entrega", "days_before": 12, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 3", "sector": "Criação / Entrega", "days_before": 11, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Legendas", "sector": "Criação / Entrega", "days_before": 10, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Vídeos", "sector": "Criação / Entrega", "days_before": 9, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Artes", "sector": "Criação / Entrega", "days_before": 8, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Apresentação", "sector": "Criação / Entrega", "days_before": 7, "requires_review": false, "like_approval": true, "material_type": "carrossel"}, {"title": "Avaliação Interna Final", "sector": "Criação / Entrega", "days_before": 6, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Avaliação Externa", "sector": "Criação / Entrega", "days_before": 5, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Agendamento", "sector": "Criação / Entrega", "days_before": 2, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Controle de Métricas", "sector": "Criação / Entrega", "days_before": 0, "requires_review": false, "like_approval": false, "material_type": null}]}, {"name": "Stories Posts Fixos", "kind": "content_cycle", "tasks": [{"title": "Definição de Estratégia e Conteúdo", "sector": "Planejamento", "days_before": 14, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 1", "sector": "Planejamento", "days_before": 13, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Troca com Cliente", "sector": "Planejamento", "days_before": 12, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Recepção de Material", "sector": "Planejamento", "days_before": 11, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Briefing", "sector": "Criação / Entrega", "days_before": 10, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Vídeos", "sector": "Criação / Entrega", "days_before": 9, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Artes", "sector": "Criação / Entrega", "days_before": 8, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Apresentação", "sector": "Criação / Entrega", "days_before": 7, "requires_review": false, "like_approval": true, "material_type": "stories"}, {"title": "Avaliação Interna Final", "sector": "Criação / Entrega", "days_before": 6, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Avaliação Externa", "sector": "Criação / Entrega", "days_before": 5, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Agendamento", "sector": "Criação / Entrega", "days_before": 2, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Controle de Métricas", "sector": "Criação / Entrega", "days_before": 0, "requires_review": false, "like_approval": false, "material_type": null}]}, {"name": "Stories Gravação Semanal", "kind": "content_cycle", "tasks": [{"title": "Definição de Estratégia e Conteúdo", "sector": "Planejamento", "days_before": 17, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 1", "sector": "Planejamento", "days_before": 16, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Troca com Cliente", "sector": "Planejamento", "days_before": 15, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Recepção de Material", "sector": "Planejamento", "days_before": 14, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Planejamento de Gravação", "sector": "Planejamento", "days_before": 13, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Agendamento do Cliente", "sector": "Planejamento", "days_before": 12, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Produção de Conteúdo", "sector": "Planejamento", "days_before": 11, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Briefing", "sector": "Criação / Entrega", "days_before": 10, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Vídeos", "sector": "Criação / Entrega", "days_before": 9, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Artes", "sector": "Criação / Entrega", "days_before": 8, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Apresentação", "sector": "Criação / Entrega", "days_before": 7, "requires_review": false, "like_approval": true, "material_type": "stories"}, {"title": "Avaliação Interna Final", "sector": "Criação / Entrega", "days_before": 6, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Avaliação Externa", "sector": "Criação / Entrega", "days_before": 5, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Agendamento", "sector": "Criação / Entrega", "days_before": 2, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Controle de Métricas", "sector": "Criação / Entrega", "days_before": 0, "requires_review": false, "like_approval": false, "material_type": null}]}, {"name": "Stories Dicas", "kind": "content_cycle", "tasks": [{"title": "Definição de Estratégia e Conteúdo", "sector": "Planejamento", "days_before": 12, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 1", "sector": "Planejamento", "days_before": 11, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Troca com Cliente", "sector": "Planejamento", "days_before": 10, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Recepção de Material", "sector": "Planejamento", "days_before": 9, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Briefing", "sector": "Criação / Entrega", "days_before": 8, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Apresentação", "sector": "Criação / Entrega", "days_before": 7, "requires_review": false, "like_approval": true, "material_type": "stories"}, {"title": "Avaliação Interna Final", "sector": "Criação / Entrega", "days_before": 6, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Avaliação Externa", "sector": "Criação / Entrega", "days_before": 5, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Controle de Métricas", "sector": "Criação / Entrega", "days_before": 0, "requires_review": false, "like_approval": false, "material_type": null}]}, {"name": "Gestão do TikTok", "kind": "content_cycle", "tasks": [{"title": "Estratégia Direção", "sector": "Planejamento", "days_before": 23, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Estratégia Equipe", "sector": "Planejamento", "days_before": 22, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Conteúdo", "sector": "Planejamento", "days_before": 21, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 1", "sector": "Planejamento", "days_before": 20, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Troca com Cliente", "sector": "Planejamento", "days_before": 19, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Documento de Conteúdo", "sector": "Planejamento", "days_before": 18, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Roteiros", "sector": "Planejamento", "days_before": 17, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 2", "sector": "Planejamento", "days_before": 16, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Agendamento de Produção", "sector": "Planejamento", "days_before": 15, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Produção de Conteúdo", "sector": "Planejamento", "days_before": 14, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Briefing", "sector": "Criação / Entrega", "days_before": 13, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Avaliação Interna 3", "sector": "Criação / Entrega", "days_before": 12, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Edição de Fotos Cadastro Produtos", "sector": "Criação / Entrega", "days_before": 11, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Solicitação Cadastro de Produtos", "sector": "Criação / Entrega", "days_before": 10, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Legendas", "sector": "Criação / Entrega", "days_before": 9, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Vídeos", "sector": "Criação / Entrega", "days_before": 8, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Apresentação", "sector": "Criação / Entrega", "days_before": 7, "requires_review": false, "like_approval": true, "material_type": "video"}, {"title": "Avaliação Interna Final", "sector": "Criação / Entrega", "days_before": 6, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Avaliação Externa", "sector": "Criação / Entrega", "days_before": 5, "requires_review": true, "like_approval": false, "material_type": null}, {"title": "Confirmação Cadastro de Produtos", "sector": "Criação / Entrega", "days_before": 4, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Agendamento", "sector": "Criação / Entrega", "days_before": 2, "requires_review": false, "like_approval": false, "material_type": null}, {"title": "Controle de Métricas", "sector": "Criação / Entrega", "days_before": 0, "requires_review": false, "like_approval": false, "material_type": null}]}]$models$::jsonb) LOOP
   INSERT INTO public.workspace_templates(organization_id,name,kind,tasks)
   SELECT o,item->>'name',item->>'kind',item->'tasks'
   WHERE NOT EXISTS(SELECT 1 FROM public.workspace_templates WHERE organization_id=o AND name=item->>'name');
  END LOOP;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.ensure_espaco360_request_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task_brand uuid;
BEGIN
  IF NEW.status = 'rascunho' THEN RETURN NEW; END IF;
  IF NEW.task_id IS NULL THEN
    -- Usar o UUID da solicitação torna reprocessamentos seguros. Se um UUID
    -- legado já estiver ocupado, gera-se outro sem tocar na tarefa existente.
    IF EXISTS (SELECT 1 FROM public.espaco360_tasks WHERE id = NEW.id) THEN
      SELECT brand_id INTO v_task_brand FROM public.espaco360_tasks WHERE id = NEW.id;
      IF v_task_brand = NEW.brand_id THEN
        NEW.task_id := NEW.id;
      END IF;
    END IF;
    IF NEW.task_id IS NULL THEN
      INSERT INTO public.espaco360_tasks (
        id, brand_id, campaign_id, initiative_id, title, description,
        due_date, priority, owner_scope
      ) VALUES (
        CASE WHEN EXISTS (SELECT 1 FROM public.espaco360_tasks WHERE id = NEW.id)
          THEN gen_random_uuid() ELSE NEW.id END,
        NEW.brand_id, NEW.campaign_id, NEW.initiative_id, NEW.title,
        NEW.description, NEW.due_date, NEW.priority, 'agencia'
      ) RETURNING id INTO NEW.task_id;
    END IF;
  ELSE
    SELECT brand_id INTO v_task_brand FROM public.espaco360_tasks WHERE id = NEW.task_id;
    IF v_task_brand IS NULL OR v_task_brand <> NEW.brand_id THEN
      RAISE EXCEPTION 'A tarefa da solicitação deve pertencer ao mesmo cliente.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Um rascunho não entra na execução; um envio entra na triagem uma única vez.
CREATE OR REPLACE FUNCTION public.echo_queue_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE order_id uuid;
BEGIN
 IF NEW.status NOT IN ('nova','em_analise','aprovada','em_execucao') THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.id::text, 30));
 SELECT work_order_id INTO order_id FROM public.workspace_work_order_sources
  WHERE brand_id=NEW.brand_id AND source_module='espaco360' AND source_type='solicitacao' AND source_id=NEW.id;
 IF order_id IS NULL AND NEW.task_id IS NOT NULL THEN
  SELECT work_order_id INTO order_id FROM public.workspace_work_order_sources
  WHERE brand_id=NEW.brand_id AND source_module='espaco360' AND source_type='tarefa' AND source_id=NEW.task_id;
 END IF;
 IF order_id IS NULL THEN
  INSERT INTO public.workspace_work_orders(brand_id,kind,title,description,requested_due_date,status,created_by)
  VALUES(NEW.brand_id,'brand_request',NEW.title,NEW.description,NEW.due_date,'Aberta',auth.uid()) RETURNING id INTO order_id;
 END IF;
 INSERT INTO public.workspace_work_order_sources(work_order_id,brand_id,source_module,source_type,source_id)
  VALUES(order_id,NEW.brand_id,'espaco360','solicitacao',NEW.id)
 ON CONFLICT (brand_id,source_module,source_type,source_id) DO NOTHING;
 IF NEW.task_id IS NOT NULL THEN
  INSERT INTO public.workspace_work_order_sources(work_order_id,brand_id,source_module,source_type,source_id)
  VALUES(order_id,NEW.brand_id,'espaco360','tarefa',NEW.task_id)
  ON CONFLICT (brand_id,source_module,source_type,source_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS echo_queue_request ON public.solicitacoes;
CREATE TRIGGER echo_queue_request AFTER INSERT OR UPDATE OF status ON public.solicitacoes
FOR EACH ROW EXECUTE FUNCTION public.echo_queue_request();

-- A atribuição, criação da etapa e saída da caixa de entrada são atômicas.
CREATE OR REPLACE FUNCTION public.echo_assign_request(p_request_id uuid,p_owner_id uuid,p_due_date date DEFAULT NULL,p_member_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.solicitacoes%ROWTYPE; wo uuid; v_task_id uuid; v_owner_name text; v_owner_id uuid := p_owner_id;
BEGIN
 SELECT * INTO r FROM public.solicitacoes WHERE id=p_request_id FOR UPDATE;
 IF r.id IS NULL OR NOT public.is_agency_for_brand(r.brand_id) THEN RAISE EXCEPTION 'Sem acesso à solicitação.'; END IF;
 IF r.status IN ('rascunho','cancelada','concluida') THEN RAISE EXCEPTION 'Esta solicitação não pode ser atribuída.'; END IF;
 IF p_member_id IS NOT NULL THEN
  SELECT m.name,m.user_id INTO v_owner_name,v_owner_id FROM public.team_members m
  JOIN public.brands b ON b.organization_id=m.organization_id
  WHERE m.id=p_member_id AND b.id=r.brand_id AND m.kind='agency' AND m.active;
  IF v_owner_name IS NULL THEN RAISE EXCEPTION 'Escolha um cadastro operacional ativo da agência.'; END IF;
 END IF;
 IF v_owner_id IS NOT NULL THEN
  SELECT coalesce(p.display_name,p.email) INTO v_owner_name FROM public.profiles p
  JOIN public.brands b ON b.organization_id=p.organization_id
   WHERE b.id=r.brand_id AND p.id=v_owner_id AND p.active IS DISTINCT FROM false
  AND EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p.id AND ur.role IN ('agency_admin','agency_member'));
 END IF;
 IF v_owner_name IS NULL THEN RAISE EXCEPTION 'Escolha um colaborador ativo da agência.'; END IF;
 -- Atualizar dispara também o reparo da fila para solicitações antigas.
 UPDATE public.solicitacoes SET status='em_execucao' WHERE id=r.id;
 SELECT work_order_id INTO wo FROM public.workspace_work_order_sources
 WHERE brand_id=r.brand_id AND source_module='espaco360' AND source_type='solicitacao' AND source_id=r.id;
 SELECT id INTO v_task_id FROM public.workspace_tasks WHERE work_order_id=wo ORDER BY created_at LIMIT 1;
 IF v_task_id IS NULL THEN
   INSERT INTO public.workspace_tasks(brand_id,work_order_id,title,note,status,owner_id,owner_name,due_date)
  VALUES(r.brand_id,wo,r.title,r.description,'Parada',v_owner_id,v_owner_name,coalesce(p_due_date,r.due_date)) RETURNING id INTO v_task_id;
 ELSE
  UPDATE public.workspace_tasks SET owner_id=v_owner_id,owner_name=v_owner_name,due_date=coalesce(p_due_date,due_date,r.due_date) WHERE id=v_task_id;
 END IF;
 RETURN v_task_id;
END $$;
REVOKE ALL ON FUNCTION public.echo_assign_request(uuid,uuid,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.echo_assign_request(uuid,uuid,date,uuid) TO authenticated;

-- Reparar pedidos existentes ainda pendentes, preservando andamento e decisões.
UPDATE public.solicitacoes SET status=status WHERE status IN ('nova','em_analise','aprovada');


-- O cliente recebe materiais somente após a avaliação interna final da demanda.
CREATE OR REPLACE FUNCTION public.echo_like_ready() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE final_stage boolean; review_decision text; task_review boolean;
BEGIN
 IF NEW.status NOT IN ('aguardando','em_revisao','nova_versao') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 -- Só barra o ENVIO ao cliente (sair do rascunho ou reenviar após ajuste/reprovação).
 -- Mudanças de quem já está com o cliente (comentário → em_revisao) seguem livres.
 IF TG_OP='UPDATE' AND OLD.status NOT IN ('rascunho','ajustes','reprovado') THEN RETURN NEW; END IF;
 SELECT EXISTS(SELECT 1 FROM public.workspace_tasks WHERE work_order_id=NEW.work_order_id AND lower(title)='avaliação interna final') INTO final_stage;
 IF final_stage AND EXISTS (
  SELECT 1 FROM public.workspace_tasks WHERE work_order_id=NEW.work_order_id
  AND lower(title)='avaliação interna final' AND status <> 'Concluído'
 ) THEN RAISE EXCEPTION 'Conclua a Avaliação Interna Final da demanda antes de enviar ao cliente.'; END IF;
 IF NOT final_stage AND NEW.task_id IS NOT NULL THEN
   SELECT requires_review INTO task_review FROM public.workspace_tasks WHERE id=NEW.task_id;
  IF task_review THEN
   SELECT decision INTO review_decision FROM public.workspace_reviews WHERE task_id=NEW.task_id AND scope='interna' ORDER BY created_at DESC,id DESC LIMIT 1;
   IF review_decision IS DISTINCT FROM 'aprovado' THEN RAISE EXCEPTION 'Aprove internamente esta tarefa antes de enviar o material ao cliente.'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS echo_like_ready ON public.like_items;
CREATE TRIGGER echo_like_ready BEFORE INSERT OR UPDATE OF status ON public.like_items FOR EACH ROW EXECUTE FUNCTION public.echo_like_ready();

-- A etapa de avaliação externa acompanha todos os materiais da mesma demanda.
CREATE OR REPLACE FUNCTION public.echo_sync_external_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE next_status text;
BEGIN
 IF NEW.work_order_id IS NULL OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.like_items WHERE work_order_id=NEW.work_order_id AND status <> 'cancelado') THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.like_items WHERE work_order_id=NEW.work_order_id AND status NOT IN ('aprovado','agendado','publicado','cancelado')) THEN
   next_status := 'Concluído';
 ELSIF EXISTS (SELECT 1 FROM public.like_items WHERE work_order_id=NEW.work_order_id AND status IN ('ajustes','reprovado')) THEN
  next_status := 'Ajuste';
 ELSIF EXISTS (SELECT 1 FROM public.like_items WHERE work_order_id=NEW.work_order_id AND status IN ('aguardando','em_revisao','nova_versao')) THEN
  next_status := 'Avaliação externa';
 ELSE
  next_status := 'Parada';
 END IF;
 UPDATE public.workspace_tasks SET status=next_status,
 completed_at=CASE WHEN next_status='Concluído' THEN current_date ELSE NULL END
  WHERE work_order_id=NEW.work_order_id AND lower(title)='avaliação externa' AND id IS DISTINCT FROM NEW.task_id AND status IS DISTINCT FROM next_status;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS echo_sync_external_stage ON public.like_items;
CREATE TRIGGER echo_sync_external_stage AFTER UPDATE OF status ON public.like_items FOR EACH ROW EXECUTE FUNCTION public.echo_sync_external_stage();

-- Manter os nomes exibidos em tarefas já vinculadas ao perfil.
CREATE OR REPLACE FUNCTION public.echo_sync_profile_name() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.display_name IS DISTINCT FROM OLD.display_name THEN
  UPDATE public.workspace_tasks SET owner_name=coalesce(NEW.display_name,NEW.email) WHERE owner_id=NEW.id;
  UPDATE public.workspace_client_task_owners SET owner_name=coalesce(NEW.display_name,NEW.email) WHERE owner_id=NEW.id;
  UPDATE public.team_members SET name=coalesce(NEW.display_name,NEW.email) WHERE user_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS echo_sync_profile_name ON public.profiles;
CREATE TRIGGER echo_sync_profile_name AFTER UPDATE OF display_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.echo_sync_profile_name();

CREATE OR REPLACE FUNCTION public.echo_remind_task(p_task uuid) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.workspace_tasks%ROWTYPE; item record; n int := 0; recipients uuid[];
BEGIN
 SELECT * INTO t FROM public.workspace_tasks WHERE id=p_task;
 IF t.id IS NULL OR NOT public.is_agency_for_brand(t.brand_id) THEN RAISE EXCEPTION 'Sem acesso à tarefa.'; END IF;
 SELECT array_agg(user_id) INTO recipients FROM public.like_approvers WHERE brand_id=t.brand_id AND role='aprovador';
 IF coalesce(array_length(recipients,1),0)=0 THEN RAISE EXCEPTION 'Cadastre um aprovador no Like deste cliente.'; END IF;
 FOR item IN SELECT i.id,i.title,b.slug FROM public.like_items i JOIN public.brands b ON b.id=i.brand_id WHERE i.task_id=t.id AND i.status IN ('aguardando','em_revisao','nova_versao') LOOP
  n := n + public.like_notify(recipients,t.brand_id,'like.lembrete','Material aguardando avaliação',item.title,'/like/'||item.slug||'/m/'||item.id,'manual:'||item.id||':'||current_date,'{}'::jsonb);
  END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.echo_remind_task(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.echo_remind_task(uuid) TO authenticated;