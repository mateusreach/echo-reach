-- =========================================================================
-- Echo · Parte 2 de 3 · Workspace, Espaço 360, carteira de clientes e arquivo da Fina
-- Gerado por scripts/juntar-migracoes.py a partir de supabase/migrations-fonte/.
-- Contém, em ordem: 20260916142753_4937ea72-24c2-435e-a55d-3bce86a66deb.sql, 20260916145555_4f443bce-b06a-4ced-937c-03c749c4ce5f.sql, 20260917120000_brand_workspace_task_bridge.sql, 20260917143000_restore_fina_fragrancia_plan_360.sql, 20260917221429_8b6f476d-0066-47e9-b067-84f51201a7c2.sql, 20260917221450_9ed7a8e1-a44a-4a4a-a9c2-f66f0c967f2f.sql, 20260917230842_52596cc0-9254-4498-914a-d60ea8cbcc71.sql, 20260917230902_fe015f67-487c-427c-a55a-d8bdab3a85df.sql, 20260918120000_reach_client_roster_and_coverage.sql, 20260918181500_fina_archive_restore_rpc.sql, 20260918183000_espaco360_request_task_delivery.sql, 20260918190000_workspace_order_completes_espaco360.sql, 20260921120000_task_models_client_owners_weekly_goals.sql
-- =========================================================================


-- >>>>>>>>>> 20260916142753_4937ea72-24c2-435e-a55d-3bce86a66deb.sql >>>>>>>>>>
-- ===== FASE 4: cliente único com módulos =====
UPDATE public.brands
SET modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object(
  'brand', coalesce((modules->>'brand')::boolean, true),
  'workspace', coalesce((modules->>'workspace')::boolean, true)
);

ALTER TABLE public.brands ALTER COLUMN modules SET DEFAULT '{"brand": true, "workspace": true}'::jsonb;

-- ===== Equipe global: campos vindos do Workspace =====
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS palette text NOT NULL DEFAULT 'purple';
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS is_leader boolean NOT NULL DEFAULT false;

-- ===== Modelos de demanda operacional =====
CREATE TABLE IF NOT EXISTS public.workspace_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id),
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'Entrega',
  tasks jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_templates TO authenticated;
GRANT ALL ON public.workspace_templates TO service_role;
ALTER TABLE public.workspace_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace_templates_agency" ON public.workspace_templates
  FOR ALL TO authenticated USING (public.is_agency_org(organization_id)) WITH CHECK (public.is_agency_org(organization_id));

-- ===== Setores / áreas =====
CREATE TABLE IF NOT EXISTS public.workspace_sectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id),
  name text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_sectors TO authenticated;
GRANT ALL ON public.workspace_sectors TO service_role;
ALTER TABLE public.workspace_sectors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace_sectors_agency" ON public.workspace_sectors
  FOR ALL TO authenticated USING (public.is_agency_org(organization_id)) WITH CHECK (public.is_agency_org(organization_id));

-- ===== Notas rápidas da equipe =====
CREATE TABLE IF NOT EXISTS public.workspace_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id),
  text text NOT NULL,
  author text,
  likes integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_notes TO authenticated;
GRANT ALL ON public.workspace_notes TO service_role;
ALTER TABLE public.workspace_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace_notes_agency" ON public.workspace_notes
  FOR ALL TO authenticated USING (public.is_agency_org(organization_id)) WITH CHECK (public.is_agency_org(organization_id));

-- ===== Frentes de conteúdo (cliente nunca sem post) =====
CREATE TABLE IF NOT EXISTS public.workspace_fronts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  name text NOT NULL,
  recurrence text NOT NULL DEFAULT 'weekly' CHECK (recurrence IN ('weekly','biweekly','monthly','oneoff')),
  lead_days integer NOT NULL DEFAULT 3,
  approved_until date,
  pending_start date,
  pending_end date,
  one_off_date date,
  template_id uuid REFERENCES public.workspace_templates(id) ON DELETE SET NULL,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_fronts TO authenticated;
GRANT ALL ON public.workspace_fronts TO service_role;
ALTER TABLE public.workspace_fronts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace_fronts_agency" ON public.workspace_fronts
  FOR ALL TO authenticated USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE POLICY "workspace_fronts_member_read" ON public.workspace_fronts
  FOR SELECT TO authenticated USING (public.is_brand_member(brand_id));

-- ===== Tarefas operacionais =====
CREATE TABLE IF NOT EXISTS public.workspace_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  front_id uuid REFERENCES public.workspace_fronts(id) ON DELETE CASCADE,
  title text NOT NULL,
  sector text,
  owner_id uuid REFERENCES public.profiles(id),
  owner_name text,
  status text NOT NULL DEFAULT 'Parada' CHECK (status IN (
    'Parada','Iniciada','Avaliação interna','Aguardando retorno externo','Ajuste','Avaliação externa','Concluído')),
  priority integer NOT NULL DEFAULT 999,
  urgency text,
  month text,
  due_date date,
  started_at date,
  completed_at date,
  event_time time,
  location text,
  highlighted boolean NOT NULL DEFAULT false,
  pinned boolean NOT NULL DEFAULT false,
  requires_review boolean NOT NULL DEFAULT false,
  review_text text,
  review_checklist text,
  note text,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_tasks TO authenticated;
GRANT ALL ON public.workspace_tasks TO service_role;
ALTER TABLE public.workspace_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace_tasks_agency" ON public.workspace_tasks
  FOR ALL TO authenticated USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE POLICY "workspace_tasks_member_read" ON public.workspace_tasks
  FOR SELECT TO authenticated USING (public.is_brand_member(brand_id));

CREATE INDEX IF NOT EXISTS idx_workspace_tasks_brand ON public.workspace_tasks(brand_id);
CREATE INDEX IF NOT EXISTS idx_workspace_tasks_front ON public.workspace_tasks(front_id);
CREATE INDEX IF NOT EXISTS idx_workspace_tasks_owner ON public.workspace_tasks(owner_id);
CREATE INDEX IF NOT EXISTS idx_workspace_fronts_brand ON public.workspace_fronts(brand_id);

-- ===== Avaliações internas/externas =====
CREATE TABLE IF NOT EXISTS public.workspace_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.workspace_tasks(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  scope text NOT NULL DEFAULT 'interna' CHECK (scope IN ('interna','externa')),
  decision text NOT NULL DEFAULT 'ajuste' CHECK (decision IN ('aprovado','ajuste')),
  phrases text[] NOT NULL DEFAULT '{}',
  comment text,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  reviewer_id uuid REFERENCES public.profiles(id),
  reviewer_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_reviews TO authenticated;
GRANT ALL ON public.workspace_reviews TO service_role;
ALTER TABLE public.workspace_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace_reviews_agency" ON public.workspace_reviews
  FOR ALL TO authenticated USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
CREATE POLICY "workspace_reviews_member_read" ON public.workspace_reviews
  FOR SELECT TO authenticated USING (public.is_brand_member(brand_id));

-- ===== updated_at =====
CREATE TRIGGER trg_ws_templates_touch BEFORE UPDATE ON public.workspace_templates FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ws_sectors_touch BEFORE UPDATE ON public.workspace_sectors FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ws_notes_touch BEFORE UPDATE ON public.workspace_notes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ws_fronts_touch BEFORE UPDATE ON public.workspace_fronts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ws_tasks_touch BEFORE UPDATE ON public.workspace_tasks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ws_reviews_touch BEFORE UPDATE ON public.workspace_reviews FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


-- >>>>>>>>>> 20260916145555_4f443bce-b06a-4ced-937c-03c749c4ce5f.sql >>>>>>>>>>
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: usuários já criados sem organização/perfil/papel
do $$
declare u record; new_org_id uuid;
begin
  for u in select * from auth.users where id not in (select id from public.profiles) loop
    insert into public.organizations (name, slug, owner_id)
    values (split_part(u.email,'@',1), 'org-' || replace(u.id::text,'-',''), u.id)
    returning id into new_org_id;

    insert into public.app_settings (id, organization_id)
    values (new_org_id::text, new_org_id) on conflict do nothing;

    insert into public.profiles (id, display_name, role, email, organization_id)
    values (u.id, split_part(u.email,'@',1), 'agency', u.email, new_org_id);

    insert into public.user_roles (user_id, role, organization_id)
    values (u.id, 'agency_admin', new_org_id) on conflict do nothing;
  end loop;
end $$;


-- >>>>>>>>>> 20260917120000_brand_workspace_task_bridge.sql >>>>>>>>>>
-- Ponte interna Reach Brand → Reach Workspace (versão original).
--
-- SUBSTITUÍDA por 20260917221429_*.sql, que já criou public.workspace_task_sources
-- e a função public.dispatch_brand_item_to_workspace(...) com SECURITY DEFINER e
-- validação de permissão. Executar a versão original agora falharia (as políticas
-- já existem) e, pior, recolocaria a função como SECURITY INVOKER.
--
-- Este arquivo foi mantido apenas para preservar a ordem histórica e não altera
-- mais nada no banco.
SELECT 1;


-- >>>>>>>>>> 20260917143000_restore_fina_fragrancia_plan_360.sql >>>>>>>>>>
-- Restaura o conteúdo de referência da Fina Fragrância no modelo relacional
-- do Reach OS. A origem foi preservada em src/lib/brand-data.ts durante a
-- reconstrução do produto, mas as rotas atuais leem estas tabelas do banco.
--
-- A migração é aditiva e idempotente: ela só acrescenta registros ausentes e
-- nunca atualiza ou remove decisões, campanhas ou dados já cadastrados pela
-- equipe da Fina Fragrância.

DO $$
DECLARE
  v_brand_id uuid;
  v_meeting_id uuid;
BEGIN
  SELECT id
    INTO v_brand_id
  FROM public.brands
  WHERE slug = 'fina-fragrancia'
     OR lower(name) IN ('fina fragrância', 'fina fragrancia')
  ORDER BY created_at
  LIMIT 1;

  IF v_brand_id IS NULL THEN
    RAISE NOTICE 'Fina Fragrância não encontrada; restauração não aplicada.';
    RETURN;
  END IF;

  -- Plano: seções que alimentam Fundação e Estratégia.
  INSERT INTO public.brand_home_sections (brand_id, stage, section_key, title, order_index, fields)
  SELECT v_brand_id, source.stage, source.section_key, source.title, source.order_index, source.fields
  FROM (
    VALUES
      (
        'minha_empresa', 'fina_empresa', 'Fina Fragrância', 0,
        jsonb_build_array(
          jsonb_build_object('key', 'descricao_institucional', 'label', 'Descrição institucional', 'type', 'textarea', 'value', 'Uma loja para criar, sentir e cuidar. Especialista em perfumaria artesanal, cosmética, velas, sabonetes e aromatização em Betim/MG.'),
          jsonb_build_object('key', 'segmento', 'label', 'Segmento', 'type', 'text', 'value', 'Perfumaria artesanal & cosmética · Betim/MG')
        )
      ),
      (
        'alicerce', 'fina_proposito', 'Propósito e posicionamento', 0,
        jsonb_build_array(
          jsonb_build_object('key', 'proposito', 'label', 'Propósito', 'type', 'textarea', 'value', 'Capacitar pessoas a transformar o cuidado com o lar e o corpo em experiências de criação, bem-estar e autonomia — entregando conhecimento, matéria-prima e inspiração para criar cosméticos, velas, sabonetes e aromatizadores.'),
          jsonb_build_object('key', 'essencia', 'label', 'Essência', 'type', 'text', 'value', 'Criar experiências através dos aromas.'),
          jsonb_build_object('key', 'posicionamento', 'label', 'Posicionamento 2026', 'type', 'textarea', 'value', 'Uma loja para criar, sentir e cuidar: de loja de essências para o lugar onde se aprende a criar, perfumar e cuidar.')
        )
      ),
      (
        'estrutura', 'fina_territorios', 'Territórios e personalidade', 0,
        jsonb_build_array(
          jsonb_build_object('key', 'arquetipos', 'label', 'Arquétipos', 'type', 'textarea', 'value', 'Criador (principal) · Sábio (secundário)'),
          jsonb_build_object('key', 'personalidade', 'label', 'Personalidade', 'type', 'textarea', 'value', 'Acolhedora · Criativa · Especialista · Prática · Inspiradora'),
          jsonb_build_object('key', 'valores', 'label', 'Valores', 'type', 'textarea', 'value', 'Criação · Sensorialidade · Cuidado · Conhecimento'),
          jsonb_build_object('key', 'territorios', 'label', 'Territórios de valor', 'type', 'textarea', 'value', 'Economia doméstica · Empreendedorismo artesanal · Experiência sensorial')
        )
      ),
      (
        'comunicacao', 'fina_narrativa', 'Direção de comunicação', 0,
        jsonb_build_array(
          jsonb_build_object('key', 'pilares_editoriais', 'label', 'Pilares editoriais', 'type', 'textarea', 'value', 'Criar (25%) · Perfumar / Sentir (20%) · Cuidar (20%) · Empreender com Aromas (20%) · Conhecimento e Técnica (15%)'),
          jsonb_build_object('key', 'tom_de_voz', 'label', 'Tom de voz', 'type', 'textarea', 'value', 'Didático e acessível · Acolhedor e próximo · Confiante e experiente · Inspirador'),
          jsonb_build_object('key', 'formatos_fixos', 'label', 'Formatos fixos', 'type', 'textarea', 'value', 'Receita da Semana · Essência da Semana · Dica Fina · Ideia para Criar · Produtos que Vendem Muito · Bastidores da #FF · Pergunta do Cliente · Explorando Fragrâncias · Antes e Depois · Criação dos Clientes')
        )
      )
  ) AS source(stage, section_key, title, order_index, fields)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.brand_home_sections existing
    WHERE existing.brand_id = v_brand_id AND existing.section_key = source.section_key
  );

  -- Espaço 360: estratégias/iniciativas do Plano 360 de 2026.
  INSERT INTO public.espaco360_initiatives (brand_id, title, status, priority, semester, description, order_index)
  SELECT v_brand_id, source.title, source.status, 'sem_prioridade', source.semester, source.description, source.order_index
  FROM (
    VALUES
      ('Cursos caros com tráfego para leads', 'em_andamento', 'A definir', NULL, 0),
      ('Copa com MaxBio', 'em_andamento', 'A definir', NULL, 1),
      ('Material de apresentação institucional da loja', 'em_andamento', 'A definir', NULL, 2),
      ('Grupo de Curso Comunidade de Curadoria', 'em_andamento', 'A definir', NULL, 3),
      ('Cartão de aniversário / Experiência na loja', 'em_andamento', '2º semestre 2026', NULL, 4),
      ('Fracionamento de produtos', 'concluida', 'A definir', NULL, 5),
      ('Lives de Novidades na loja', 'em_andamento', 'A definir', NULL, 6),
      ('Catálogo Digital - Loja Online', 'em_andamento', 'A definir', NULL, 7),
      ('Workshops Gratuitos', 'em_andamento', 'A definir', NULL, 8),
      ('Lançamentos Perfumaria Nova', 'em_andamento', '1º semestre 2026', 'Lançamento de produto/kit', 9),
      ('Exposição de produtos na loja', 'em_andamento', 'A definir', NULL, 10),
      ('Moeda Fragrância', 'em_andamento', 'A definir', 'Sistema de fidelização/troca', 11),
      ('Kit essências para troca com caixa personalizada', 'em_andamento', 'A definir', NULL, 12),
      ('Treinamento da Equipe', 'em_andamento', 'A definir', NULL, 13),
      ('Cursos por área de produtos vendidos na loja', 'em_andamento', 'A definir', 'Workshops gratuitos, custo apenas dos kits usados', 14),
      ('Bônus para trabalhadores da região', 'em_andamento', 'A definir', NULL, 15),
      ('Presskit para lojistas (bodysplash)', 'em_andamento', 'A definir', NULL, 16),
      ('Embalagem para kits ao longo do ano', 'em_andamento', 'A definir', NULL, 17),
      ('Essência da Loja', 'em_andamento', 'A definir', 'Produto de marca própria', 18)
  ) AS source(title, status, semester, description, order_index)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.espaco360_initiatives existing
    WHERE existing.brand_id = v_brand_id AND existing.title = source.title
  );

  -- Calendário de campanhas Q2 2026. Datas abertas no material-fonte foram
  -- convertidas para o início do próximo período, para permanecerem editáveis.
  INSERT INTO public.espaco360_campaigns (
    brand_id, title, start_date, end_date, status, stage, priority, quarter, description, message
  )
  SELECT v_brand_id, source.title, source.start_date, source.end_date, 'planejada', 'planejamento', 'sem_prioridade', 'Q2 2026', source.objective, source.action
  FROM (
    VALUES
      ('12 anos criando, perfumando e cuidando', DATE '2026-04-01', DATE '2026-04-10', 'Autoridade e história da marca', 'Kits de aniversário'),
      ('Prepare seus produtos para vender no Dia das Mães', DATE '2026-04-08', DATE '2026-05-01', 'Empreendedorismo artesanal', 'Kits para produzir e vender'),
      ('Aromas que viram presente', DATE '2026-05-01', DATE '2026-05-11', 'Conversão no Dia das Mães', 'Kits presenteáveis'),
      ('Crie experiências para o Dia dos Namorados', DATE '2026-05-13', DATE '2026-06-01', 'Antecipar produção dos clientes', 'Kits românticos'),
      ('Experiências que começam com um aroma', DATE '2026-06-01', DATE '2026-06-12', 'Dia dos Namorados', 'Kits e curadoria de fragrâncias'),
      ('Casa Aconchegante', DATE '2026-06-15', DATE '2026-07-01', 'Território de inverno', 'Aromatizadores e velas para o lar')
  ) AS source(title, start_date, end_date, objective, action)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.espaco360_campaigns existing
    WHERE existing.brand_id = v_brand_id AND existing.title = source.title
  );

  INSERT INTO public.espaco360_channels (brand_id, name, status, description, order_index)
  SELECT v_brand_id, source.name, 'ativo', source.description, source.order_index
  FROM (
    VALUES
      ('Instagram', 'Canal principal de narrativa e conteúdo educativo', 0),
      ('WhatsApp', 'Atendimento, pedidos e relacionamento', 1),
      ('Loja física', 'Betim/MG — experiência, curadoria e atendimento especialista', 2)
  ) AS source(name, description, order_index)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.espaco360_channels existing
    WHERE existing.brand_id = v_brand_id AND existing.name = source.name
  );

  INSERT INTO public.espaco360_monthly_tracking (
    brand_id, month_ref, decisoes_tomadas, insights, ponto_atencao, resultados_internos
  )
  SELECT v_brand_id, source.month_ref, source.decisoes, source.insights, source.atencao, source.resultados
  FROM (
    VALUES
      ('2026-01', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-02', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-03', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-04', 'Lançar a campanha de 12 anos e antecipar os kits do Dia das Mães.', 'O cliente valoriza a narrativa de autoridade e a história da marca.', 'Dependência do atendimento manual via WhatsApp nos picos.', 'Aumento de fluxo na loja física e alta procura pelos kits de aniversário.'),
      ('2026-05', 'Priorizar kits presenteáveis e iniciar a comunicação de Dia dos Namorados em 13/05.', 'Kits prontos convertem melhor que itens avulsos para quem compra para presentear.', 'Falta de produtos de entrada padronizados limita o ticket inicial.', 'Melhor desempenho de conteúdo nos quadros Ideia para Criar e Produtos que Vendem Muito.'),
      ('2026-06', 'Emendar Dia dos Namorados com o território de inverno (Casa Aconchegante).', 'Aroma associado a memória afetiva sustenta as duas campanhas na mesma narrativa.', 'Estoque de essências sazonais e prazo de embalagens personalizadas.', 'Crescimento de aromatizadores e velas; base de WhatsApp mais engajada.'),
      ('2026-07', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-08', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-09', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-10', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-11', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda'),
      ('2026-12', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda', 'Sem registro ainda')
  ) AS source(month_ref, decisoes, insights, atencao, resultados)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.espaco360_monthly_tracking existing
    WHERE existing.brand_id = v_brand_id AND existing.month_ref = source.month_ref
  );

  -- Reuniões e tarefas vinculadas, igualmente sem substituir registros criados depois.
  INSERT INTO public.espaco360_meetings (brand_id, title, meeting_date, participants, notes)
  SELECT v_brand_id, source.title, source.meeting_date, source.participants, source.notes
  FROM (
    VALUES
      ('Kickoff Campanha 12 Anos', DATE '2026-03-24', jsonb_build_array('Reach', 'Direção Fina Fragrância'), 'Decisões: Aprovar o conceito 12 anos criando, perfumando e cuidando e os kits de aniversário. Responsáveis: Reach (criação) · Loja (produção dos kits).'),
      ('Alinhamento Dia das Mães', DATE '2026-04-06', jsonb_build_array('Reach', 'Equipe de loja'), 'Decisões: Antecipar a comunicação para empreendedoras a partir de 08/04 com kits para produzir e vender. Responsáveis: Loja (estoque) · Reach (conteúdo).'),
      ('Planejamento Junho / Inverno', DATE '2026-05-18', jsonb_build_array('Reach', 'Direção Fina Fragrância'), 'Decisões: Emendar Dia dos Namorados com o território Casa Aconchegante. Responsáveis: Reach (calendário) · Loja (curadoria).')
  ) AS source(title, meeting_date, participants, notes)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.espaco360_meetings existing
    WHERE existing.brand_id = v_brand_id AND existing.title = source.title
  );

  SELECT id INTO v_meeting_id FROM public.espaco360_meetings
  WHERE brand_id = v_brand_id AND title = 'Kickoff Campanha 12 Anos' LIMIT 1;
  IF v_meeting_id IS NOT NULL THEN
    INSERT INTO public.espaco360_meeting_tasks (meeting_id, brand_id, description, due_date, assignee, status)
    SELECT v_meeting_id, v_brand_id, source.description, source.due_date, source.assignee, source.status
    FROM (VALUES
      ('Fechar composição dos kits de aniversário', DATE '2026-03-31', 'Loja', 'concluida'),
      ('Produzir peças da campanha de 12 anos', DATE '2026-04-01', 'Reach', 'concluida')
    ) AS source(description, due_date, assignee, status)
    WHERE NOT EXISTS (SELECT 1 FROM public.espaco360_meeting_tasks existing WHERE existing.meeting_id = v_meeting_id AND existing.description = source.description);
  END IF;

  SELECT id INTO v_meeting_id FROM public.espaco360_meetings
  WHERE brand_id = v_brand_id AND title = 'Alinhamento Dia das Mães' LIMIT 1;
  IF v_meeting_id IS NOT NULL THEN
    INSERT INTO public.espaco360_meeting_tasks (meeting_id, brand_id, description, due_date, assignee, status)
    SELECT v_meeting_id, v_brand_id, source.description, source.due_date, source.assignee, source.status
    FROM (VALUES
      ('Definir mix dos kits para vender no Dia das Mães', DATE '2026-04-10', 'Loja', 'concluida'),
      ('Roteirizar conteúdos Aromas que viram presente', DATE '2026-04-28', 'Reach', 'em_andamento')
    ) AS source(description, due_date, assignee, status)
    WHERE NOT EXISTS (SELECT 1 FROM public.espaco360_meeting_tasks existing WHERE existing.meeting_id = v_meeting_id AND existing.description = source.description);
  END IF;

  SELECT id INTO v_meeting_id FROM public.espaco360_meetings
  WHERE brand_id = v_brand_id AND title = 'Planejamento Junho / Inverno' LIMIT 1;
  IF v_meeting_id IS NOT NULL THEN
    INSERT INTO public.espaco360_meeting_tasks (meeting_id, brand_id, description, due_date, assignee, status)
    SELECT v_meeting_id, v_brand_id, source.description, source.due_date, source.assignee, source.status
    FROM (VALUES
      ('Orçar embalagens personalizadas para junho', DATE '2026-05-22', 'Loja', 'em_andamento'),
      ('Montar curadoria de aromas de inverno', DATE '2026-06-05', 'Reach + Loja', 'a_fazer')
    ) AS source(description, due_date, assignee, status)
    WHERE NOT EXISTS (SELECT 1 FROM public.espaco360_meeting_tasks existing WHERE existing.meeting_id = v_meeting_id AND existing.description = source.description);
  END IF;
END;
$$;


-- >>>>>>>>>> 20260917221429_8b6f476d-0066-47e9-b067-84f51201a7c2.sql >>>>>>>>>>
CREATE TABLE IF NOT EXISTS public.workspace_task_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_task_id uuid NOT NULL REFERENCES public.workspace_tasks(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  source_module text NOT NULL,
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, source_module, source_type, source_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_task_sources TO authenticated;
GRANT ALL ON public.workspace_task_sources TO service_role;

ALTER TABLE public.workspace_task_sources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_task_sources_agency ON public.workspace_task_sources;
CREATE POLICY workspace_task_sources_agency ON public.workspace_task_sources
  FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id))
  WITH CHECK (public.is_agency_for_brand(brand_id));

CREATE OR REPLACE FUNCTION public.dispatch_brand_item_to_workspace(
  p_brand_id uuid,
  p_source_module text,
  p_source_type text,
  p_source_id uuid,
  p_title text,
  p_description text DEFAULT NULL,
  p_sector text DEFAULT NULL,
  p_owner_id uuid DEFAULT NULL,
  p_owner_name text DEFAULT NULL,
  p_due_date date DEFAULT NULL,
  p_priority integer DEFAULT 999,
  p_note text DEFAULT NULL,
  p_source_url text DEFAULT NULL
)
RETURNS TABLE (workspace_task_id uuid, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing uuid;
  new_task uuid;
  full_note text;
BEGIN
  IF NOT (public.is_agency_for_brand(p_brand_id) OR public.is_brand_member(p_brand_id)) THEN
    RAISE EXCEPTION 'Sem permissão para enviar itens deste cliente para o Workspace.';
  END IF;

  SELECT s.workspace_task_id INTO existing
  FROM public.workspace_task_sources s
  WHERE s.brand_id = p_brand_id
    AND s.source_module = p_source_module
    AND s.source_type = p_source_type
    AND s.source_id = p_source_id;

  IF existing IS NOT NULL THEN
    RETURN QUERY SELECT existing, false;
    RETURN;
  END IF;

  full_note := NULLIF(concat_ws(E'\n\n', NULLIF(btrim(coalesce(p_description, '')), ''), NULLIF(btrim(coalesce(p_note, '')), '')), '');

  INSERT INTO public.workspace_tasks (brand_id, title, sector, owner_id, owner_name, due_date, month, priority, note, status)
  VALUES (
    p_brand_id,
    p_title,
    NULLIF(btrim(coalesce(p_sector, '')), ''),
    p_owner_id,
    NULLIF(btrim(coalesce(p_owner_name, '')), ''),
    p_due_date,
    to_char(p_due_date, 'YYYY-MM'),
    greatest(coalesce(p_priority, 999), 1),
    full_note,
    'Parada'
  )
  RETURNING id INTO new_task;

  INSERT INTO public.workspace_task_sources (workspace_task_id, brand_id, source_module, source_type, source_id, source_url)
  VALUES (new_task, p_brand_id, p_source_module, p_source_type, p_source_id, p_source_url);

  RETURN QUERY SELECT new_task, true;
END;
$$;

DROP POLICY IF EXISTS workspace_fronts_member_read ON public.workspace_fronts;
DROP POLICY IF EXISTS workspace_tasks_member_read ON public.workspace_tasks;
DROP POLICY IF EXISTS workspace_reviews_member_read ON public.workspace_reviews;


-- >>>>>>>>>> 20260917221450_9ed7a8e1-a44a-4a4a-a9c2-f66f0c967f2f.sql >>>>>>>>>>
REVOKE EXECUTE ON FUNCTION public.dispatch_brand_item_to_workspace(uuid, text, text, uuid, text, text, text, uuid, text, date, integer, text, text) FROM anon;


-- >>>>>>>>>> 20260917230842_52596cc0-9254-4498-914a-d60ea8cbcc71.sql >>>>>>>>>>
-- ============ ENTREGAS (WORK ORDERS) ============
CREATE TABLE IF NOT EXISTS public.workspace_work_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  front_id uuid REFERENCES public.workspace_fronts(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'manual',
  title text NOT NULL,
  description text,
  period_start date,
  period_end date,
  requested_due_date date,
  internal_due_date date,
  priority integer NOT NULL DEFAULT 999,
  status text NOT NULL DEFAULT 'Aberta',
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_work_orders TO authenticated;
GRANT ALL ON public.workspace_work_orders TO service_role;
ALTER TABLE public.workspace_work_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_work_orders_agency ON public.workspace_work_orders;
CREATE POLICY workspace_work_orders_agency ON public.workspace_work_orders
  FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id))
  WITH CHECK (public.is_agency_for_brand(brand_id));

CREATE UNIQUE INDEX IF NOT EXISTS workspace_work_orders_cycle_key
  ON public.workspace_work_orders (front_id, period_start, period_end)
  WHERE front_id IS NOT NULL AND period_start IS NOT NULL AND period_end IS NOT NULL;

CREATE INDEX IF NOT EXISTS workspace_work_orders_brand_idx ON public.workspace_work_orders (brand_id);

DROP TRIGGER IF EXISTS trg_ws_work_orders_touch ON public.workspace_work_orders;
CREATE TRIGGER trg_ws_work_orders_touch BEFORE UPDATE ON public.workspace_work_orders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ ORIGEM DAS ENTREGAS ============
CREATE TABLE IF NOT EXISTS public.workspace_work_order_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id uuid NOT NULL REFERENCES public.workspace_work_orders(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  source_module text NOT NULL,
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, source_module, source_type, source_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_work_order_sources TO authenticated;
GRANT ALL ON public.workspace_work_order_sources TO service_role;
ALTER TABLE public.workspace_work_order_sources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_work_order_sources_agency ON public.workspace_work_order_sources;
CREATE POLICY workspace_work_order_sources_agency ON public.workspace_work_order_sources
  FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id))
  WITH CHECK (public.is_agency_for_brand(brand_id));

-- ============ TAREFA PASSA A PERTENCER A UMA ENTREGA ============
ALTER TABLE public.workspace_tasks
  ADD COLUMN IF NOT EXISTS work_order_id uuid REFERENCES public.workspace_work_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS workspace_tasks_work_order_idx ON public.workspace_tasks (work_order_id);

-- ============ MATERIALIZAÇÃO DO PRÓXIMO CICLO ============
CREATE OR REPLACE FUNCTION public.ensure_front_work_order(
  p_front_id uuid,
  p_period_start date,
  p_period_end date,
  p_title text DEFAULT NULL,
  p_internal_due_date date DEFAULT NULL
)
RETURNS TABLE(work_order_id uuid, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_front public.workspace_fronts%ROWTYPE;
  v_existing uuid;
  v_new uuid;
BEGIN
  SELECT * INTO v_front FROM public.workspace_fronts WHERE id = p_front_id;
  IF v_front.id IS NULL THEN RAISE EXCEPTION 'Frente não encontrada.'; END IF;
  IF NOT public.is_agency_for_brand(v_front.brand_id) THEN
    RAISE EXCEPTION 'Sem permissão para criar entregas deste cliente.';
  END IF;

  SELECT id INTO v_existing FROM public.workspace_work_orders
   WHERE front_id = p_front_id AND period_start = p_period_start AND period_end = p_period_end;
  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT v_existing, false; RETURN;
  END IF;

  INSERT INTO public.workspace_work_orders
    (brand_id, front_id, kind, title, period_start, period_end, internal_due_date, created_by)
  VALUES (
    v_front.brand_id, p_front_id, 'content_cycle',
    COALESCE(NULLIF(btrim(COALESCE(p_title, '')), ''),
             v_front.name || ' · ' || to_char(p_period_start, 'DD/MM') || ' a ' || to_char(p_period_end, 'DD/MM')),
    p_period_start, p_period_end, COALESCE(p_internal_due_date, p_period_start), auth.uid()
  )
  RETURNING id INTO v_new;

  RETURN QUERY SELECT v_new, true;
END;
$$;

-- ============ ENVIO INTERNO: ITEM DO BRAND → ENTREGA ============
CREATE OR REPLACE FUNCTION public.dispatch_brand_item_to_work_order(
  p_brand_id uuid,
  p_source_module text,
  p_source_type text,
  p_source_id uuid,
  p_title text,
  p_kind text DEFAULT 'brand_request',
  p_description text DEFAULT NULL,
  p_source_url text DEFAULT NULL,
  p_requested_due_date date DEFAULT NULL,
  p_internal_due_date date DEFAULT NULL,
  p_priority integer DEFAULT 999
)
RETURNS TABLE(work_order_id uuid, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_existing uuid;
  v_new uuid;
BEGIN
  IF NOT public.is_agency_for_brand(p_brand_id) THEN
    RAISE EXCEPTION 'Apenas a equipe da agência pode enviar itens para execução.';
  END IF;

  SELECT s.work_order_id INTO v_existing
  FROM public.workspace_work_order_sources s
  WHERE s.brand_id = p_brand_id AND s.source_module = p_source_module
    AND s.source_type = p_source_type AND s.source_id = p_source_id;
  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT v_existing, false; RETURN;
  END IF;

  INSERT INTO public.workspace_work_orders
    (brand_id, kind, title, description, requested_due_date, internal_due_date, priority, created_by)
  VALUES (p_brand_id, COALESCE(NULLIF(btrim(COALESCE(p_kind,'')),''), 'brand_request'), btrim(p_title),
          NULLIF(btrim(COALESCE(p_description,'')), ''), p_requested_due_date, p_internal_due_date,
          GREATEST(COALESCE(p_priority, 999), 1), auth.uid())
  RETURNING id INTO v_new;

  INSERT INTO public.workspace_work_order_sources
    (work_order_id, brand_id, source_module, source_type, source_id, source_url)
  VALUES (v_new, p_brand_id, p_source_module, p_source_type, p_source_id, p_source_url);

  RETURN QUERY SELECT v_new, true;
END;
$$;

-- ============ ENTRADA DO CLIENTE: SOLICITAÇÃO DO 360 → TRIAGEM ============
CREATE OR REPLACE FUNCTION public.submit_client_request_to_workspace(
  p_source_type text,
  p_source_id uuid,
  p_source_url text DEFAULT NULL
)
RETURNS TABLE(work_order_id uuid, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_brand uuid;
  v_title text;
  v_desc text;
  v_due date;
  v_existing uuid;
  v_new uuid;
BEGIN
  IF p_source_type = 'solicitacao' THEN
    SELECT brand_id, title, description, due_date INTO v_brand, v_title, v_desc, v_due
      FROM public.solicitacoes WHERE id = p_source_id;
  ELSIF p_source_type = 'tarefa' THEN
    SELECT brand_id, title, description, due_date INTO v_brand, v_title, v_desc, v_due
      FROM public.espaco360_tasks WHERE id = p_source_id AND owner_scope IN ('agencia','compartilhada');
  ELSE
    RAISE EXCEPTION 'Este item não pode ser enviado para execução.';
  END IF;

  IF v_brand IS NULL THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
  IF NOT (public.is_brand_member(v_brand) OR public.is_agency_for_brand(v_brand)) THEN
    RAISE EXCEPTION 'Sem permissão sobre este cliente.';
  END IF;

  SELECT s.work_order_id INTO v_existing
  FROM public.workspace_work_order_sources s
  WHERE s.brand_id = v_brand AND s.source_module = 'espaco360'
    AND s.source_type = p_source_type AND s.source_id = p_source_id;
  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT v_existing, false; RETURN;
  END IF;

  INSERT INTO public.workspace_work_orders
    (brand_id, kind, title, description, requested_due_date, priority, status, created_by)
  VALUES (v_brand, 'brand_request', v_title, v_desc, v_due, 999, 'Aberta', auth.uid())
  RETURNING id INTO v_new;

  INSERT INTO public.workspace_work_order_sources
    (work_order_id, brand_id, source_module, source_type, source_id, source_url)
  VALUES (v_new, v_brand, 'espaco360', p_source_type, p_source_id, p_source_url);

  RETURN QUERY SELECT v_new, true;
END;
$$;


-- >>>>>>>>>> 20260917230902_fe015f67-487c-427c-a55a-d8bdab3a85df.sql >>>>>>>>>>
REVOKE EXECUTE ON FUNCTION public.ensure_front_work_order(uuid, date, date, text, date) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dispatch_brand_item_to_work_order(uuid, text, text, uuid, text, text, text, text, date, date, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.submit_client_request_to_workspace(text, uuid, text) FROM anon;


-- >>>>>>>>>> 20260918120000_reach_client_roster_and_coverage.sql >>>>>>>>>>
-- Cadastro único para Brand e Workspace. O Espaço 360 é habilitado somente
-- para Fina Fragrância, Isabela Gomes e Zelus. Esta migração não cria tarefas.
-- Datas informadas em setembro de 2026; uma data já posterior é preservada.
-- Variações de fala/escrita do pedido: Elisa = Eliza; Azelos = Zelus;
-- "O Oão de queijo da Maria" = Pão de Queijo da Maria;
-- "A Spirale" = Spirale. Nenhuma outra informação do cliente é inferida.

CREATE OR REPLACE FUNCTION public.provision_reach_client_roster(p_organization_id uuid)
RETURNS TABLE (clients_created integer, fronts_created integer, fronts_updated integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client record;
  v_front record;
  v_brand_id uuid;
  v_front_id uuid;
  v_slug text;
  v_modules jsonb;
  v_old_approved date;
  v_clients_created integer := 0;
  v_fronts_created integer := 0;
  v_fronts_updated integer := 0;
  v_360_brand_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_organization_id IS NULL THEN
    RAISE EXCEPTION 'A organização é obrigatória.';
  END IF;

  -- A chamada pela aplicação exige administrador da própria organização.
  -- O contexto postgres é usado nesta migração; service_role é usado somente
  -- pelo servidor, depois que a função HTTP verifica agency_admin.
  IF auth.uid() IS NULL THEN
    IF session_user NOT IN ('postgres', 'supabase_admin', 'service_role') AND auth.role() IS DISTINCT FROM 'service_role' THEN
      RAISE EXCEPTION 'Sessão autenticada obrigatória.';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND organization_id = p_organization_id
      AND role = 'agency_admin'
  ) THEN
    RAISE EXCEPTION 'Somente administradores da agência podem provisionar clientes.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = p_organization_id) THEN
    RAISE EXCEPTION 'Organização não encontrada.';
  END IF;

  FOR v_client IN
    SELECT * FROM (VALUES
      ('dra-giuliana', 'Dra. Giuliana', false, ARRAY['dra. giuliana', 'dra giuliana', 'giuliana'], ARRAY['dra-giuliana', 'giuliana']),
      ('fina-fragrancia', 'Fina Fragrância', true, ARRAY['fina fragrância', 'fina fragrancia', 'finofragrance'], ARRAY['fina-fragrancia', 'finofragrance']),
      ('emporium', 'A Emporium', false, ARRAY['a emporium', 'emporium'], ARRAY['a-emporium', 'emporium']),
      ('esense', 'Esense', false, ARRAY['esense'], ARRAY['esense']),
      ('eliza', 'Eliza', false, ARRAY['eliza', 'elisa'], ARRAY['eliza', 'elisa']),
      ('pao-de-queijo-da-maria', 'Pão de Queijo da Maria', false, ARRAY['pão de queijo da maria', 'pao de queijo da maria', 'oão de queijo da maria'], ARRAY['pao-de-queijo-da-maria', 'oao-de-queijo-da-maria']),
      ('gaby-mota-cachos', 'Gaby Mota Cachos', false, ARRAY['gaby mota cachos'], ARRAY['gaby-mota-cachos']),
      ('gamo-atelie', 'Gamô Ateliê', false, ARRAY['gamô ateliê', 'gamo atelie'], ARRAY['gamo-atelie']),
      ('zelus', 'Zelus', true, ARRAY['zelus', 'azelos', 'a zelus'], ARRAY['zelus', 'azelos', 'a-zelus']),
      ('spirale', 'Spirale', false, ARRAY['spirale', 'a spirale'], ARRAY['spirale', 'a-spirale']),
      ('isabela-gomes', 'Isabela Gomes', true, ARRAY['isabela gomes', 'isabela'], ARRAY['isabela-gomes', 'isabela'])
    ) AS seed(slug, name, has_360, name_aliases, slug_aliases)
  LOOP
    SELECT id INTO v_brand_id
    FROM public.brands
    WHERE organization_id = p_organization_id
      AND (slug = ANY(v_client.slug_aliases) OR lower(trim(name)) = ANY(v_client.name_aliases))
    ORDER BY (slug = v_client.slug) DESC, created_at, id
    LIMIT 1;

    IF v_brand_id IS NULL THEN
      v_slug := v_client.slug;
      IF EXISTS (SELECT 1 FROM public.brands WHERE slug = v_slug) THEN
        v_slug := v_slug || '-' || left(replace(p_organization_id::text, '-', ''), 12);
      END IF;
      INSERT INTO public.brands (organization_id, name, slug, modules, status)
      VALUES (
        p_organization_id, v_client.name, v_slug,
        jsonb_build_object('biblioteca', true, 'plano', false, 'workspace', true, 'espaco360', v_client.has_360),
        'ativo'
      )
      RETURNING id INTO v_brand_id;
      v_clients_created := v_clients_created + 1;
    ELSE
      -- Preserva nome, identidade, conteúdo e demais opções já personalizadas.
      v_modules := coalesce((SELECT modules FROM public.brands WHERE id = v_brand_id), '{}'::jsonb)
        || jsonb_build_object('biblioteca', true, 'plano', false, 'workspace', true, 'espaco360', v_client.has_360);
      UPDATE public.brands SET modules = v_modules
      WHERE id = v_brand_id AND modules IS DISTINCT FROM v_modules;
    END IF;

    IF v_client.has_360 THEN
      v_360_brand_ids := array_append(v_360_brand_ids, v_brand_id);
    END IF;

    FOR v_front IN
      SELECT * FROM (VALUES
        ('dra-giuliana', 'Feed', DATE '2026-10-02', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('fina-fragrancia', 'Feed', DATE '2026-10-02', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('fina-fragrancia', 'TikTok', DATE '2026-09-30', ARRAY['tiktok', 'tik tok']),
        ('emporium', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('esense', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('eliza', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('eliza', 'Stories', DATE '2026-09-23', ARRAY['stories', 'stories da eliza', 'stories da elisa']),
        ('pao-de-queijo-da-maria', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('gaby-mota-cachos', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('gamo-atelie', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('zelus', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('zelus', 'Stories', DATE '2026-09-28', ARRAY['stories', 'stories da zelus', 'stories das zelus', 'stories da azelos']),
        ('spirale', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('spirale', 'Stories', DATE '2026-09-30', ARRAY['stories', 'stories da spirale']),
        ('isabela-gomes', 'Feed', DATE '2026-09-30', ARRAY['feed', 'feed instagram', 'instagram feed', 'posts']),
        ('isabela-gomes', 'Stories', DATE '2026-09-30', ARRAY['stories', 'stories isabela', 'stories da isabela'])
      ) AS seed(client_slug, name, approved_until, name_aliases)
      WHERE client_slug = v_client.slug
    LOOP
      v_front_id := NULL;
      v_old_approved := NULL;
      SELECT id, approved_until INTO v_front_id, v_old_approved
      FROM public.workspace_fronts
      WHERE brand_id = v_brand_id AND lower(trim(name)) = ANY(v_front.name_aliases)
      ORDER BY (lower(trim(name)) = lower(v_front.name)) DESC, created_at, id
      LIMIT 1;

      IF v_front_id IS NULL THEN
        INSERT INTO public.workspace_fronts (brand_id, name, approved_until)
        VALUES (v_brand_id, v_front.name, v_front.approved_until);
        v_fronts_created := v_fronts_created + 1;
      ELSIF v_old_approved IS NULL OR v_old_approved < v_front.approved_until THEN
        UPDATE public.workspace_fronts
        SET approved_until = v_front.approved_until
        WHERE id = v_front_id;
        v_fronts_updated := v_fronts_updated + 1;
      END IF;
    END LOOP;
  END LOOP;

  -- Nesta agência o Espaço 360 pertence somente aos três clientes indicados.
  UPDATE public.brands
  SET modules = coalesce(modules, '{}'::jsonb) || '{"espaco360": false}'::jsonb
  WHERE organization_id = p_organization_id
    AND NOT (id = ANY(v_360_brand_ids))
    AND coalesce(modules->>'espaco360', 'false') = 'true';

  RETURN QUERY SELECT v_clients_created, v_fronts_created, v_fronts_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.provision_reach_client_roster(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.provision_reach_client_roster(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_reach_client_roster(uuid) TO service_role;

-- Atualiza a organização identificada pela Fina. Em um projeto com uma única
-- organização, ela é a agência desta instalação mesmo antes de criar a Fina.
-- Em instalação multiagência sem Fina, o admin pode chamar a função com o id.
DO $$
DECLARE
  v_org record;
BEGIN
  FOR v_org IN
    SELECT DISTINCT id FROM (
      SELECT organization_id AS id FROM public.brands
      WHERE organization_id IS NOT NULL
        AND (slug IN ('fina-fragrancia', 'finofragrance')
          OR lower(trim(name)) IN ('fina fragrância', 'fina fragrancia', 'finofragrance'))
      UNION ALL
      SELECT id FROM public.organizations
      WHERE (SELECT count(*) FROM public.organizations) = 1
    ) AS target_organizations
  LOOP
    PERFORM public.provision_reach_client_roster(v_org.id);
  END LOOP;
END;
$$;


-- >>>>>>>>>> 20260918181500_fina_archive_restore_rpc.sql >>>>>>>>>>
-- Fonte: src/lib/brand-data.ts do ZIP reach-brand (1).zip.
-- Restaura conteúdo textual e registros históricos da Fina Fragrância de forma
-- aditiva. Nunca substitui valores existentes nem inventa URLs de mídia.
-- Os resultados e estados de 2026 são registros do arquivo, não métricas
-- validadas do banco atual.

CREATE OR REPLACE FUNCTION public.restore_fina_fragrancia_archive(p_brand_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fina_restore$
DECLARE
  v_archive jsonb := $fina_archive$
{
  "sections": [
    {
      "stage": "minha_empresa",
      "section_key": "fina_empresa",
      "title": "Fina Fragrância",
      "order_index": 0,
      "fields": [
        {
          "key": "segmento",
          "label": "Segmento",
          "type": "textarea",
          "value": "Perfumaria artesanal & cosmética · Betim/MG"
        },
        {
          "key": "assinatura",
          "label": "Assinatura",
          "type": "textarea",
          "value": "Feita para quem ama criar, sentir e cuidar."
        },
        {
          "key": "cliente_desde",
          "label": "Histórico com a Reach no arquivo",
          "type": "textarea",
          "value": "Cliente Reach desde 2014 (11-12 anos de mercado)"
        },
        {
          "key": "essencia",
          "label": "Essência",
          "type": "textarea",
          "value": "Criar experiências através dos aromas."
        },
        {
          "key": "conceito_valor",
          "label": "Conceito de valor",
          "type": "textarea",
          "value": "Criar — Sentir — Cuidar"
        }
      ]
    },
    {
      "stage": "alicerce",
      "section_key": "fina_proposito",
      "title": "Propósito e posicionamento",
      "order_index": 0,
      "fields": [
        {
          "key": "proposito_integral_arquivo",
          "label": "Propósito integral do arquivo",
          "type": "textarea",
          "value": "A Fina Fragrância existe para capacitar pessoas a transformar o cuidado com o lar e o corpo em experiências de criação, bem-estar e autonomia — entregando conhecimento, matéria-prima e inspiração para que cada cliente crie seus próprios cosméticos, velas, sabonetes e aromatizadores."
        },
        {
          "key": "posicionamento_integral_arquivo",
          "label": "Posicionamento integral do arquivo",
          "type": "textarea",
          "value": "Posicionamento 2026: “Uma loja para criar, sentir e cuidar” — de “loja de essências” para “o lugar onde se aprende a criar, perfumar e cuidar”."
        },
        {
          "key": "essencia",
          "label": "Essência",
          "type": "textarea",
          "value": "Criar experiências através dos aromas."
        }
      ]
    },
    {
      "stage": "alicerce",
      "section_key": "fina_dna_2026",
      "title": "DNA da marca",
      "order_index": 1,
      "fields": [
        {
          "key": "pilar_dna_1",
          "label": "Criação · 30%",
          "type": "textarea",
          "value": "Colocar a mão na massa: da essência ao produto pronto."
        },
        {
          "key": "pilar_dna_2",
          "label": "Sensorialidade · 25%",
          "type": "textarea",
          "value": "O aroma como memória, ambiente e emoção."
        },
        {
          "key": "pilar_dna_3",
          "label": "Cuidado · 25%",
          "type": "textarea",
          "value": "Cuidar da casa, do corpo e de quem se ama."
        },
        {
          "key": "pilar_dna_4",
          "label": "Conhecimento · 20%",
          "type": "textarea",
          "value": "Ensinar técnica, dosagem e uso com segurança."
        }
      ]
    },
    {
      "stage": "alicerce",
      "section_key": "fina_manifesto_2026",
      "title": "Manifesto da marca",
      "order_index": 2,
      "fields": [
        {
          "key": "paragrafo_1",
          "label": "Parágrafo 1",
          "type": "textarea",
          "value": "Acreditamos que os aromas têm o poder de transformar o cotidiano. Um perfume pode trazer lembranças, criar sensações, marcar momentos e transformar um ambiente inteiro. É por isso que existimos: para que mais pessoas possam criar, sentir e cuidar através dos aromas."
        },
        {
          "key": "paragrafo_2",
          "label": "Parágrafo 2",
          "type": "textarea",
          "value": "A Fina Fragrância nasceu para ser mais do que uma loja. Somos um lugar onde ideias ganham forma, onde uma essência se transforma em um produto, e onde cada pessoa descobre que também pode criar."
        },
        {
          "key": "paragrafo_3",
          "label": "Parágrafo 3",
          "type": "textarea",
          "value": "Aqui, quem chega encontra conhecimento, ingredientes e possibilidades. Porque acreditamos que qualquer pessoa pode aprender a produzir, perfumar sua casa e até transformar isso em uma nova fonte de renda."
        },
        {
          "key": "paragrafo_4",
          "label": "Parágrafo 4",
          "type": "textarea",
          "value": "Criar é experimentar. Sentir é se conectar. Cuidar é transformar o ambiente onde vivemos."
        },
        {
          "key": "paragrafo_5",
          "label": "Parágrafo 5",
          "type": "textarea",
          "value": "Mais do que vender essências, nossa missão é despertar a capacidade de criar."
        },
        {
          "key": "paragrafo_6",
          "label": "Parágrafo 6",
          "type": "textarea",
          "value": "Fina Fragrância. Feita para quem ama criar, sentir e cuidar."
        }
      ]
    },
    {
      "stage": "alicerce",
      "section_key": "fina_personas_2026",
      "title": "Personas",
      "order_index": 3,
      "fields": [
        {
          "key": "persona_1",
          "label": "Empreendedoras da Perfumaria e Cosmética Artesanal",
          "type": "textarea",
          "value": "Mulheres 25-50 que querem criar para vender; valorizam qualidade e orientação técnica."
        },
        {
          "key": "persona_2",
          "label": "Donas de Casa Econômicas",
          "type": "textarea",
          "value": "Mulheres 25-60 que querem economizar produzindo produtos de limpeza em casa."
        },
        {
          "key": "persona_3",
          "label": "Clientes de Aromatização e Perfume para Casa",
          "type": "textarea",
          "value": "Mulheres 25-55 que buscam casa perfumada e experiência sensorial."
        },
        {
          "key": "persona_4",
          "label": "Artesãs Criativas",
          "type": "textarea",
          "value": "Mulheres 20-45 que fazem velas e sabonetes artesanais; buscam diferenciação e tendências."
        },
        {
          "key": "persona_5",
          "label": "Pequenos Empreendedores da Limpeza",
          "type": "textarea",
          "value": "Produzem para vender; buscam custo competitivo e padronização."
        },
        {
          "key": "persona_6",
          "label": "Consumidor Presenteável",
          "type": "textarea",
          "value": "Compra ocasional para presentear; valoriza estética e praticidade."
        }
      ]
    },
    {
      "stage": "estrutura",
      "section_key": "fina_territorios",
      "title": "Territórios e personalidade",
      "order_index": 0,
      "fields": [
        {
          "key": "arquetipos",
          "label": "Arquétipos",
          "type": "textarea",
          "value": "Criador (principal) · Sábio (secundário)"
        },
        {
          "key": "personalidade",
          "label": "Personalidade",
          "type": "textarea",
          "value": "Acolhedora · Criativa · Especialista · Prática · Inspiradora"
        },
        {
          "key": "valores",
          "label": "Valores",
          "type": "textarea",
          "value": "Criação · Sensorialidade · Cuidado · Conhecimento"
        },
        {
          "key": "atributos",
          "label": "Atributos",
          "type": "textarea",
          "value": "Especialista · Educadora · Criativa · Sensorial · Acessível · Prática · Inspiradora"
        },
        {
          "key": "tom_de_voz",
          "label": "Tom de voz",
          "type": "textarea",
          "value": "Didático e acessível · Acolhedor e próximo · Confiante e experiente · Inspirador"
        },
        {
          "key": "territorios",
          "label": "Territórios de valor",
          "type": "textarea",
          "value": "Economia doméstica · Empreendedorismo artesanal · Experiência sensorial"
        },
        {
          "key": "conceito_valor",
          "label": "Conceito de valor",
          "type": "textarea",
          "value": "Criar — Sentir — Cuidar"
        }
      ]
    },
    {
      "stage": "comunicacao",
      "section_key": "fina_narrativa",
      "title": "Direção de comunicação",
      "order_index": 0,
      "fields": [
        {
          "key": "pilar_editorial_1",
          "label": "Criar · 25%",
          "type": "textarea",
          "value": "Ensinar e inspirar a produzir velas, cosméticos, aromatizadores e sabonetes.\nCategorias: Atrair · Ensinar · Inspirar · Converter"
        },
        {
          "key": "pilar_editorial_2",
          "label": "Perfumar / Sentir · 20%",
          "type": "textarea",
          "value": "O poder dos aromas na criação de ambientes e memórias.\nCategorias: Atrair · Ensinar · Inspirar · Converter"
        },
        {
          "key": "pilar_editorial_3",
          "label": "Cuidar · 20%",
          "type": "textarea",
          "value": "Limpeza, bem-estar e cuidado com a casa e a família.\nCategorias: Atrair · Ensinar · Inspirar · Converter"
        },
        {
          "key": "pilar_editorial_4",
          "label": "Empreender com Aromas · 20%",
          "type": "textarea",
          "value": "Transformar a perfumaria artesanal em fonte de renda.\nCategorias: Atrair · Ensinar · Inspirar · Converter"
        },
        {
          "key": "pilar_editorial_5",
          "label": "Conhecimento e Técnica · 15%",
          "type": "textarea",
          "value": "Posicionar a loja como especialista que ensina e orienta.\nCategorias: Atrair · Ensinar · Inspirar · Converter"
        },
        {
          "key": "formatos_fixos",
          "label": "Quadros fixos",
          "type": "textarea",
          "value": "Receita da Semana\nEssência da Semana\nDica Fina\nIdeia para Criar\nProdutos que Vendem Muito\nBastidores da #FF\nPergunta do Cliente\nExplorando Fragrâncias\nAntes e Depois\nCriação dos Clientes"
        },
        {
          "key": "tom_de_voz",
          "label": "Tom de voz",
          "type": "textarea",
          "value": "Didático e acessível · Acolhedor e próximo · Confiante e experiente · Inspirador"
        }
      ]
    },
    {
      "stage": "conhecimento",
      "section_key": "fina_maturidade_2026",
      "title": "Maturidade e evolução da marca",
      "order_index": 1,
      "fields": [
        {
          "key": "nivel_declarado",
          "label": "Nível declarado",
          "type": "textarea",
          "value": "3"
        },
        {
          "key": "titulo",
          "label": "Título",
          "type": "textarea",
          "value": "Nível 3 — Marca Especialista Local"
        },
        {
          "key": "estagio",
          "label": "Estágio",
          "type": "textarea",
          "value": "Especialista Local em Consolidação"
        },
        {
          "key": "escada_maturidade",
          "label": "Escada de maturidade",
          "type": "textarea",
          "value": "1. Loja de insumos — Estágio inicial\n2. Especialista local — ATUAL — em consolidação\n3. Especialista Estruturada — Próximo passo\n4. Autoridade Regional — Médio prazo\n5. Ecossistema Criativo — Expansão\n6. Referência Nacional — Longo prazo"
        },
        {
          "key": "pontos_fortes",
          "label": "Pontos fortes",
          "type": "textarea",
          "value": "Autoridade técnica no segmento\nGrande diversidade de produtos\nAlta margem em essências\nForte relacionamento com clientes\nLoja física bem localizada e reformada\nConteúdo educativo funciona bem"
        },
        {
          "key": "lacunas",
          "label": "Lacunas",
          "type": "textarea",
          "value": "Comunicação ainda pouco estratégica\nFalta de cursos estruturados\nDependência de atendimento manual (WhatsApp)\nFalta de produtos de entrada (kits)\nAusência de sistema de fidelização"
        }
      ]
    },
    {
      "stage": "conhecimento",
      "section_key": "fina_mercado_2026",
      "title": "Mercado e concorrência",
      "order_index": 2,
      "fields": [
        {
          "key": "oportunidade",
          "label": "Oportunidade estratégica",
          "type": "textarea",
          "value": "Posicionar a Fina Fragrância como “a casa de essências que ensina a criar” — misturando loja + conhecimento + experiência."
        },
        {
          "key": "concorrente_1",
          "label": "Big Essências · Referência regional forte",
          "type": "textarea",
          "value": "Forças: E-commerce · Variedade · Autoridade regional · Cursos\nFraquezas: Comunicação pouco sofisticada · Foco em preço · Pouco educativo profundo · Pouca narrativa emocional"
        },
        {
          "key": "concorrente_2",
          "label": "Efraim Betim · Concorrente direto geográfico",
          "type": "textarea",
          "value": "Forças: Localização · Reconhecimento local · Preço\nFraquezas: Comunicação digital fraca · Marca fraca · Baixa autoridade"
        },
        {
          "key": "concorrente_3",
          "label": "Império das Essências · Referência nacional",
          "type": "textarea",
          "value": "Forças: E-commerce forte · Mix completo · Escala · Marca nacional · Marketplace\nFraquezas: Comunicação impessoal · Pouco humana · Falta narrativa local"
        },
        {
          "key": "concorrente_4",
          "label": "Peter · Formador de mercado",
          "type": "textarea",
          "value": "Forças: Autoridade (100 mil alunos) · Conteúdo didático · Comunidade\nFraquezas: Diferencial: vende conhecimento + sonho, não produto"
        }
      ]
    },
    {
      "stage": "conhecimento",
      "section_key": "fina_linha_do_tempo_2026",
      "title": "Linha do tempo",
      "order_index": 3,
      "fields": [
        {
          "key": "marco_1",
          "label": "2014 · Nascimento da Fina Fragrância",
          "type": "textarea",
          "value": "Loja de essências e matérias-primas em Betim/MG."
        },
        {
          "key": "marco_2",
          "label": "2023 · Reforma e nova loja física",
          "type": "textarea",
          "value": "Espaço reposicionado para experiência e curadoria."
        },
        {
          "key": "marco_3",
          "label": "2025 · Conteúdo educativo ganha tração",
          "type": "textarea",
          "value": "Receitas e dicas viram o formato de maior engajamento."
        },
        {
          "key": "marco_4",
          "label": "2026 · Plano Publicitário 360 | 2026",
          "type": "textarea",
          "value": "Reposicionamento: “Uma loja para criar, sentir e cuidar”."
        },
        {
          "key": "marco_5",
          "label": "Abr 2026 · Campanha de 12 anos",
          "type": "textarea",
          "value": "“12 anos criando, perfumando e cuidando” abre o calendário."
        }
      ]
    },
    {
      "stage": "acabamento",
      "section_key": "fina_direcao_criativa_2026",
      "title": "Direção criativa do arquivo",
      "order_index": 1,
      "fields": [
        {
          "key": "direcao_arte",
          "label": "Direção de arte",
          "type": "textarea",
          "value": "Sensorial e acolhedora: luz quente, texturas de vidro e cera, matéria-prima em primeiro plano."
        },
        {
          "key": "templates_conteudo",
          "label": "Templates de conteúdo",
          "type": "textarea",
          "value": "Layouts dedicados aos quadros fixos: Receita da Semana, Essência da Semana e Dica Fina."
        },
        {
          "key": "kits_embalagens",
          "label": "Kits e embalagens",
          "type": "textarea",
          "value": "Sistema visual para kits de aniversário, Dia das Mães, Namorados e caixa personalizada de troca."
        },
        {
          "key": "bastidores",
          "label": "Bastidores da #FF",
          "type": "textarea",
          "value": "Registro da loja, do fracionamento e da equipe — base do território de autoridade técnica."
        }
      ]
    },
    {
      "stage": "conhecimento",
      "section_key": "fina_radar_2026",
      "title": "Radar do arquivo",
      "order_index": 4,
      "fields": [
        {
          "key": "renda_extra",
          "label": "Renda extra com artesanato",
          "type": "textarea",
          "value": "Busca crescente por produzir para vender — reforça o pilar Empreender com Aromas."
        },
        {
          "key": "economia_domestica",
          "label": "Economia doméstica",
          "type": "textarea",
          "value": "Produção caseira de itens de limpeza segue em alta com o aperto no orçamento."
        },
        {
          "key": "video_curto",
          "label": "Conteúdo educativo em vídeo curto",
          "type": "textarea",
          "value": "Receitas e passo a passo continuam sendo o formato de maior alcance no segmento."
        },
        {
          "key": "cursos",
          "label": "Cursos como produto",
          "type": "textarea",
          "value": "Concorrentes e formadores de mercado monetizam conhecimento antes do produto."
        }
      ]
    },
    {
      "stage": "comunicacao",
      "section_key": "fina_roadmap_original_2026",
      "title": "Roadmap do arquivo · campanhas 2026",
      "order_index": 1,
      "fields": [
        {
          "key": "campanha_1_abril_1",
          "label": "12 anos criando, perfumando e cuidando",
          "type": "textarea",
          "value": "Abril · 1 – 10 de abril\nObjetivo: Autoridade e história da marca\nAção: Kits de aniversário"
        },
        {
          "key": "campanha_1_abril_2",
          "label": "Prepare seus produtos para vender no Dia das Mães",
          "type": "textarea",
          "value": "Abril · 8 de abril – início de maio\nObjetivo: Empreendedorismo artesanal\nAção: Kits para produzir e vender"
        },
        {
          "key": "campanha_1_maio_1",
          "label": "Aromas que viram presente",
          "type": "textarea",
          "value": "Maio · 1 – 11 de maio\nObjetivo: Conversão no Dia das Mães\nAção: Kits presenteáveis"
        },
        {
          "key": "campanha_1_maio_2",
          "label": "Crie experiências para o Dia dos Namorados",
          "type": "textarea",
          "value": "Maio · 13 de maio em diante\nObjetivo: Antecipar produção dos clientes\nAção: Kits românticos"
        },
        {
          "key": "campanha_1_junho_1",
          "label": "Experiências que começam com um aroma",
          "type": "textarea",
          "value": "Junho · 1 – 12 de junho\nObjetivo: Dia dos Namorados\nAção: Kits e curadoria de fragrâncias"
        },
        {
          "key": "campanha_1_junho_2",
          "label": "Casa Aconchegante",
          "type": "textarea",
          "value": "Junho · Meados de junho – início de julho\nObjetivo: Território de inverno\nAção: Aromatizadores e velas para o lar"
        },
        {
          "key": "q3",
          "label": "Q3 2026",
          "type": "textarea",
          "value": "Julho – Setembro · aberto no arquivo"
        },
        {
          "key": "q4",
          "label": "Q4 2026",
          "type": "textarea",
          "value": "Outubro – Dezembro · aberto no arquivo"
        }
      ]
    },
    {
      "stage": "comunicacao",
      "section_key": "fina_iniciativas_original_2026",
      "title": "Iniciativas do arquivo · estados originais",
      "order_index": 2,
      "fields": [
        {
          "key": "iniciativa_1",
          "label": "Cursos caros com tráfego para leads",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_2",
          "label": "Copa com MaxBio",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_3",
          "label": "Material de apresentação institucional da loja",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_4",
          "label": "Grupo de Curso Comunidade de Curadoria",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_5",
          "label": "Cartão de aniversário / Experiência na loja",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: 2º semestre 2026"
        },
        {
          "key": "iniciativa_6",
          "label": "Fracionamento de produtos",
          "type": "textarea",
          "value": "Estado no arquivo: Concluído\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_7",
          "label": "Lives de Novidades na loja",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_8",
          "label": "Catálogo Digital - Loja Online",
          "type": "textarea",
          "value": "Estado no arquivo: Preparação\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_9",
          "label": "Workshops Gratuitos",
          "type": "textarea",
          "value": "Estado no arquivo: Preparação\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_10",
          "label": "Lançamentos Perfumaria Nova",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: 1º semestre 2026\nObservação: Lançamento de produto/kit"
        },
        {
          "key": "iniciativa_11",
          "label": "Exposição de produtos na loja",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_12",
          "label": "Moeda Fragrância",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir\nObservação: Sistema de fidelização/troca"
        },
        {
          "key": "iniciativa_13",
          "label": "Kit essências para troca com caixa personalizada",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_14",
          "label": "Treinamento da Equipe",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_15",
          "label": "Cursos por área de produtos vendidos na loja",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir\nObservação: Workshops gratuitos, custo apenas dos kits usados"
        },
        {
          "key": "iniciativa_16",
          "label": "Bônus para trabalhadores da região",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_17",
          "label": "Presskit para lojistas (bodysplash)",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_18",
          "label": "Embalagem para kits ao longo do ano",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir"
        },
        {
          "key": "iniciativa_19",
          "label": "Essência da Loja",
          "type": "textarea",
          "value": "Estado no arquivo: Planejamento\nPrioridade: Sem prioridade\nSemestre: A definir\nObservação: Produto de marca própria"
        }
      ]
    },
    {
      "stage": "conhecimento",
      "section_key": "fina_resultados_qualitativos_2026",
      "title": "Resultados qualitativos do arquivo",
      "order_index": 5,
      "fields": [
        {
          "key": "campanha_12_anos",
          "label": "Campanha 12 anos · Abr/26",
          "type": "textarea",
          "value": "Aumento de fluxo na loja física e alta procura pelos kits de aniversário."
        },
        {
          "key": "kits_dia_das_maes",
          "label": "Kits para vender no Dia das Mães · Mai/26",
          "type": "textarea",
          "value": "Kits prontos convertem melhor que itens avulsos entre as empreendedoras."
        },
        {
          "key": "conteudo_educativo",
          "label": "Conteúdo educativo",
          "type": "textarea",
          "value": "Ideia para Criar e Produtos que Vendem Muito lideram o engajamento no Instagram."
        },
        {
          "key": "casa_aconchegante",
          "label": "Casa Aconchegante · Jun/26",
          "type": "textarea",
          "value": "Crescimento de aromatizadores e velas; base de WhatsApp mais engajada."
        }
      ]
    }
  ],
  "initiatives": [
    {
      "title": "Cursos caros com tráfego para leads",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 0
    },
    {
      "title": "Copa com MaxBio",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 1
    },
    {
      "title": "Material de apresentação institucional da loja",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 2
    },
    {
      "title": "Grupo de Curso Comunidade de Curadoria",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 3
    },
    {
      "title": "Cartão de aniversário / Experiência na loja",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "2º semestre 2026",
      "description": null,
      "order_index": 4
    },
    {
      "title": "Fracionamento de produtos",
      "status": "concluida",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 5
    },
    {
      "title": "Lives de Novidades na loja",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 6
    },
    {
      "title": "Catálogo Digital - Loja Online",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 7
    },
    {
      "title": "Workshops Gratuitos",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 8
    },
    {
      "title": "Lançamentos Perfumaria Nova",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "1º semestre 2026",
      "description": "Lançamento de produto/kit",
      "order_index": 9
    },
    {
      "title": "Exposição de produtos na loja",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 10
    },
    {
      "title": "Moeda Fragrância",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": "Sistema de fidelização/troca",
      "order_index": 11
    },
    {
      "title": "Kit essências para troca com caixa personalizada",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 12
    },
    {
      "title": "Treinamento da Equipe",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 13
    },
    {
      "title": "Cursos por área de produtos vendidos na loja",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": "Workshops gratuitos, custo apenas dos kits usados",
      "order_index": 14
    },
    {
      "title": "Bônus para trabalhadores da região",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 15
    },
    {
      "title": "Presskit para lojistas (bodysplash)",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 16
    },
    {
      "title": "Embalagem para kits ao longo do ano",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": null,
      "order_index": 17
    },
    {
      "title": "Essência da Loja",
      "status": "em_andamento",
      "priority": "sem_prioridade",
      "semester": "A definir",
      "description": "Produto de marca própria",
      "order_index": 18
    }
  ],
  "campaigns": [
    {
      "title": "12 anos criando, perfumando e cuidando",
      "start_date": "2026-04-01",
      "end_date": "2026-04-10",
      "description": "Autoridade e história da marca",
      "message": "Kits de aniversário",
      "quarter": "Q2 2026"
    },
    {
      "title": "Prepare seus produtos para vender no Dia das Mães",
      "start_date": "2026-04-08",
      "end_date": "2026-05-01",
      "description": "Empreendedorismo artesanal",
      "message": "Kits para produzir e vender",
      "quarter": "Q2 2026"
    },
    {
      "title": "Aromas que viram presente",
      "start_date": "2026-05-01",
      "end_date": "2026-05-11",
      "description": "Conversão no Dia das Mães",
      "message": "Kits presenteáveis",
      "quarter": "Q2 2026"
    },
    {
      "title": "Crie experiências para o Dia dos Namorados",
      "start_date": "2026-05-13",
      "end_date": "2026-06-01",
      "description": "Antecipar produção dos clientes",
      "message": "Kits românticos",
      "quarter": "Q2 2026"
    },
    {
      "title": "Experiências que começam com um aroma",
      "start_date": "2026-06-01",
      "end_date": "2026-06-12",
      "description": "Dia dos Namorados",
      "message": "Kits e curadoria de fragrâncias",
      "quarter": "Q2 2026"
    },
    {
      "title": "Casa Aconchegante",
      "start_date": "2026-06-15",
      "end_date": "2026-07-01",
      "description": "Território de inverno",
      "message": "Aromatizadores e velas para o lar",
      "quarter": "Q2 2026"
    }
  ],
  "channels": [
    {
      "name": "Instagram",
      "status": "ativo",
      "description": "Canal principal de narrativa e conteúdo educativo",
      "order_index": 0
    },
    {
      "name": "WhatsApp",
      "status": "ativo",
      "description": "Atendimento, pedidos e relacionamento",
      "order_index": 1
    },
    {
      "name": "Loja física",
      "status": "ativo",
      "description": "Betim/MG — experiência, curadoria e atendimento especialista",
      "order_index": 2
    }
  ],
  "monthly": [
    {
      "month_ref": "2026-01",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-02",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-03",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-04",
      "decisoes_tomadas": "Lançar a campanha de 12 anos e antecipar os kits do Dia das Mães.",
      "insights": "O cliente valoriza a narrativa de autoridade e a história da marca.",
      "ponto_atencao": "Dependência do atendimento manual via WhatsApp nos picos.",
      "resultados_internos": "Aumento de fluxo na loja física e alta procura pelos kits de aniversário."
    },
    {
      "month_ref": "2026-05",
      "decisoes_tomadas": "Priorizar kits presenteáveis e iniciar a comunicação de Dia dos Namorados em 13/05.",
      "insights": "Kits prontos convertem melhor que itens avulsos para quem compra para presentear.",
      "ponto_atencao": "Falta de produtos de entrada padronizados limita o ticket inicial.",
      "resultados_internos": "Melhor desempenho de conteúdo nos quadros “Ideia para Criar” e “Produtos que Vendem Muito”."
    },
    {
      "month_ref": "2026-06",
      "decisoes_tomadas": "Emendar Dia dos Namorados com o território de inverno (“Casa Aconchegante”).",
      "insights": "Aroma associado a memória afetiva sustenta as duas campanhas na mesma narrativa.",
      "ponto_atencao": "Estoque de essências sazonais e prazo de embalagens personalizadas.",
      "resultados_internos": "Crescimento de aromatizadores e velas; base de WhatsApp mais engajada."
    },
    {
      "month_ref": "2026-07",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-08",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-09",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-10",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-11",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    },
    {
      "month_ref": "2026-12",
      "decisoes_tomadas": "Sem registro ainda",
      "insights": "Sem registro ainda",
      "ponto_atencao": "Sem registro ainda",
      "resultados_internos": "Sem registro ainda"
    }
  ],
  "meetings": [
    {
      "title": "Kickoff Campanha 12 Anos",
      "meeting_date": "2026-03-24",
      "participants": [
        "Reach",
        "Direção Fina Fragrância"
      ],
      "notes": "Decisões: Aprovar o conceito “12 anos criando, perfumando e cuidando” e os kits de aniversário. Responsáveis: Reach (criação) · Loja (produção dos kits)",
      "tasks": [
        {
          "description": "Fechar composição dos kits de aniversário",
          "due_date": "2026-03-31",
          "assignee": "Loja",
          "status": "concluida"
        },
        {
          "description": "Produzir peças da campanha de 12 anos",
          "due_date": "2026-04-01",
          "assignee": "Reach",
          "status": "concluida"
        }
      ]
    },
    {
      "title": "Alinhamento Dia das Mães",
      "meeting_date": "2026-04-06",
      "participants": [
        "Reach",
        "Equipe de loja"
      ],
      "notes": "Decisões: Antecipar a comunicação para empreendedoras a partir de 08/04 com kits para produzir e vender. Responsáveis: Loja (estoque) · Reach (conteúdo)",
      "tasks": [
        {
          "description": "Definir mix dos kits para vender no Dia das Mães",
          "due_date": "2026-04-10",
          "assignee": "Loja",
          "status": "concluida"
        },
        {
          "description": "Roteirizar conteúdos “Aromas que viram presente”",
          "due_date": "2026-04-28",
          "assignee": "Reach",
          "status": "em_andamento"
        }
      ]
    },
    {
      "title": "Planejamento Junho / Inverno",
      "meeting_date": "2026-05-18",
      "participants": [
        "Reach",
        "Direção Fina Fragrância"
      ],
      "notes": "Decisões: Emendar Dia dos Namorados com o território “Casa Aconchegante”. Responsáveis: Reach (calendário) · Loja (curadoria)",
      "tasks": [
        {
          "description": "Orçar embalagens personalizadas para junho",
          "due_date": "2026-05-22",
          "assignee": "Loja",
          "status": "em_andamento"
        },
        {
          "description": "Montar curadoria de aromas de inverno",
          "due_date": "2026-06-05",
          "assignee": "Reach + Loja",
          "status": "a_fazer"
        }
      ]
    }
  ]
}
$fina_archive$::jsonb;
  v_item jsonb;
  v_task jsonb;
  v_section_id uuid;
  v_meeting_id uuid;
  v_existing_fields jsonb;
  v_missing_fields jsonb;
  v_sections_added integer := 0;
  v_fields_added integer := 0;
  v_initiatives_added integer := 0;
  v_campaigns_added integer := 0;
  v_channels_added integer := 0;
  v_monthly_added integer := 0;
  v_meetings_added integer := 0;
  v_meeting_tasks_added integer := 0;
BEGIN
  -- Serializa chamadas simultâneas da restauração para o mesmo cliente.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_brand_id::text, 0));

  IF NOT EXISTS (
    SELECT 1 FROM public.brands
    WHERE id = p_brand_id
      AND (slug = 'fina-fragrancia' OR lower(name) IN ('fina fragrância', 'fina fragrancia'))
  ) THEN
    RAISE EXCEPTION 'Fina Fragrância não encontrada para este id';
  END IF;

  -- Atualiza somente campos cadastrais vazios. Mídia e cores não constam do ZIP.
  UPDATE public.brands
  SET segment = COALESCE(segment, 'Perfumaria artesanal & cosmética · Betim/MG'),
      description = COALESCE(description, 'Uma loja para criar, sentir e cuidar.')
  WHERE id = p_brand_id AND (segment IS NULL OR description IS NULL);

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_archive->'sections') LOOP
    SELECT id, fields INTO v_section_id, v_existing_fields
    FROM public.brand_home_sections
    WHERE brand_id = p_brand_id AND section_key = v_item->>'section_key'
    ORDER BY created_at LIMIT 1;

    IF v_section_id IS NULL THEN
      INSERT INTO public.brand_home_sections (brand_id, stage, section_key, title, order_index, fields)
      VALUES (p_brand_id, v_item->>'stage', v_item->>'section_key', v_item->>'title',
              (v_item->>'order_index')::integer, v_item->'fields');
      v_sections_added := v_sections_added + 1;
      v_fields_added := v_fields_added + jsonb_array_length(v_item->'fields');
    ELSIF v_existing_fields IS NULL OR jsonb_typeof(v_existing_fields) = 'array' THEN
      SELECT COALESCE(jsonb_agg(source.value ORDER BY source.ordinality), '[]'::jsonb)
      INTO v_missing_fields
      FROM jsonb_array_elements(v_item->'fields') WITH ORDINALITY AS source(value, ordinality)
      WHERE NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(v_existing_fields, '[]'::jsonb)) AS existing(value)
        WHERE existing.value->>'key' = source.value->>'key'
      );

      IF jsonb_array_length(v_missing_fields) > 0 THEN
        UPDATE public.brand_home_sections
        SET fields = COALESCE(fields, '[]'::jsonb) || v_missing_fields
        WHERE id = v_section_id;
        v_fields_added := v_fields_added + jsonb_array_length(v_missing_fields);
      END IF;
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_archive->'initiatives') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.espaco360_initiatives WHERE brand_id = p_brand_id AND title = v_item->>'title') THEN
      INSERT INTO public.espaco360_initiatives (brand_id, title, status, priority, semester, description, order_index)
      VALUES (p_brand_id, v_item->>'title', v_item->>'status', v_item->>'priority', v_item->>'semester',
              v_item->>'description', (v_item->>'order_index')::integer);
      v_initiatives_added := v_initiatives_added + 1;
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_archive->'campaigns') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.espaco360_campaigns WHERE brand_id = p_brand_id AND title = v_item->>'title') THEN
      INSERT INTO public.espaco360_campaigns
        (brand_id, title, start_date, end_date, status, stage, priority, quarter, description, message)
      VALUES
        (p_brand_id, v_item->>'title', (v_item->>'start_date')::date, (v_item->>'end_date')::date,
         'planejada', 'planejamento', 'sem_prioridade', v_item->>'quarter', v_item->>'description', v_item->>'message');
      v_campaigns_added := v_campaigns_added + 1;
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_archive->'channels') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.espaco360_channels WHERE brand_id = p_brand_id AND name = v_item->>'name') THEN
      INSERT INTO public.espaco360_channels (brand_id, name, status, description, order_index)
      VALUES (p_brand_id, v_item->>'name', v_item->>'status', v_item->>'description', (v_item->>'order_index')::integer);
      v_channels_added := v_channels_added + 1;
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_archive->'monthly') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.espaco360_monthly_tracking WHERE brand_id = p_brand_id AND month_ref = v_item->>'month_ref') THEN
      INSERT INTO public.espaco360_monthly_tracking
        (brand_id, month_ref, decisoes_tomadas, insights, ponto_atencao, resultados_internos)
      VALUES (p_brand_id, v_item->>'month_ref', v_item->>'decisoes_tomadas', v_item->>'insights',
              v_item->>'ponto_atencao', v_item->>'resultados_internos');
      v_monthly_added := v_monthly_added + 1;
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_archive->'meetings') LOOP
    SELECT id INTO v_meeting_id FROM public.espaco360_meetings
    WHERE brand_id = p_brand_id AND title = v_item->>'title'
    ORDER BY created_at LIMIT 1;
    IF v_meeting_id IS NULL THEN
      INSERT INTO public.espaco360_meetings (brand_id, title, meeting_date, participants, notes)
      VALUES (p_brand_id, v_item->>'title', (v_item->>'meeting_date')::date,
              v_item->'participants', v_item->>'notes') RETURNING id INTO v_meeting_id;
      v_meetings_added := v_meetings_added + 1;
    END IF;
    FOR v_task IN SELECT value FROM jsonb_array_elements(v_item->'tasks') LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.espaco360_meeting_tasks
        WHERE meeting_id = v_meeting_id AND description = v_task->>'description'
      ) THEN
        INSERT INTO public.espaco360_meeting_tasks
          (meeting_id, brand_id, description, due_date, assignee, status)
        VALUES (v_meeting_id, p_brand_id, v_task->>'description', (v_task->>'due_date')::date,
                v_task->>'assignee', v_task->>'status');
        v_meeting_tasks_added := v_meeting_tasks_added + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'sections_added', v_sections_added, 'fields_added', v_fields_added,
    'initiatives_added', v_initiatives_added, 'campaigns_added', v_campaigns_added,
    'channels_added', v_channels_added, 'monthly_added', v_monthly_added,
    'meetings_added', v_meetings_added, 'meeting_tasks_added', v_meeting_tasks_added
  );
END;
$fina_restore$;

REVOKE ALL ON FUNCTION public.restore_fina_fragrancia_archive(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.restore_fina_fragrancia_archive(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.restore_fina_fragrancia_archive(uuid) TO service_role;

-- Completa clientes já existentes; a mesma RPC pode ser chamada após o botão
-- criar a Fina em uma instalação nova.
DO $fina_existing$
DECLARE v_brand_id uuid;
BEGIN
  FOR v_brand_id IN
    SELECT id FROM public.brands
    WHERE slug = 'fina-fragrancia' OR lower(name) IN ('fina fragrância', 'fina fragrancia')
  LOOP
    PERFORM public.restore_fina_fragrancia_archive(v_brand_id);
  END LOOP;
END;
$fina_existing$;


-- >>>>>>>>>> 20260918183000_espaco360_request_task_delivery.sql >>>>>>>>>>
-- Uma solicitação tem uma tarefa de execução. Ao concluir a tarefa vinculada,
-- a entrega da própria solicitação passa a constar no histórico de entregas.
-- Tarefas avulsas e outras entregas da mesma execução continuam independentes.

CREATE OR REPLACE FUNCTION public.ensure_espaco360_request_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task_brand uuid;
BEGIN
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

CREATE OR REPLACE FUNCTION public.complete_espaco360_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'concluida' AND NEW.task_id IS NOT NULL THEN
    UPDATE public.espaco360_tasks
    SET status = 'concluida'
    WHERE id = NEW.task_id AND brand_id = NEW.brand_id AND status <> 'concluida';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_espaco360_request_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_request record;
BEGIN
  IF NEW.status <> 'concluida' THEN
    RETURN NEW;
  END IF;
  FOR v_request IN
    SELECT id, brand_id, campaign_id, title, description, due_date, status
    FROM public.solicitacoes WHERE task_id = NEW.id AND brand_id = NEW.brand_id
  LOOP
    IF v_request.status NOT IN ('concluida', 'cancelada') THEN
      UPDATE public.solicitacoes SET status = 'concluida' WHERE id = v_request.id;
    END IF;
    IF v_request.status = 'cancelada' THEN
      CONTINUE;
    END IF;
    -- A entrega canônica tem o UUID da solicitação. Entregas independentes
    -- podem compartilhar título ou tarefa sem suprimir esta entrega.
    INSERT INTO public.deliveries (
      id, brand_id, campaign_id, task_id, title, description,
      due_date, delivered_at, delivery_type, status
    ) VALUES (
      v_request.id, v_request.brand_id, v_request.campaign_id, NEW.id,
      v_request.title, v_request.description, v_request.due_date,
      now(), 'solicitacao', 'entregue'
    ) ON CONFLICT (id) DO UPDATE
      SET task_id = EXCLUDED.task_id,
          status = CASE WHEN public.deliveries.status = 'publicado' THEN 'publicado' ELSE 'entregue' END,
          delivered_at = COALESCE(public.deliveries.delivered_at, EXCLUDED.delivered_at)
      WHERE public.deliveries.brand_id = EXCLUDED.brand_id;
  END LOOP;
  RETURN NEW;
END;
$$;

-- Reconcilia solicitações históricas sem duplicar tarefas já vinculadas.
-- O vínculo por título entre registros antigos é ambíguo; somente o UUID
-- idêntico da solicitação é reaproveitado automaticamente.
DO $$
DECLARE
  v_request record;
  v_task_id uuid;
BEGIN
  FOR v_request IN
    SELECT * FROM public.solicitacoes WHERE task_id IS NULL ORDER BY created_at, id
  LOOP
    v_task_id := NULL;
    SELECT id INTO v_task_id FROM public.espaco360_tasks
    WHERE id = v_request.id AND brand_id = v_request.brand_id;
    IF v_task_id IS NULL THEN
      INSERT INTO public.espaco360_tasks (
        id, brand_id, campaign_id, initiative_id, title, description,
        due_date, priority, owner_scope, status
      ) VALUES (
        CASE WHEN EXISTS (SELECT 1 FROM public.espaco360_tasks WHERE id = v_request.id)
          THEN gen_random_uuid() ELSE v_request.id END,
        v_request.brand_id, v_request.campaign_id, v_request.initiative_id,
        v_request.title, v_request.description, v_request.due_date,
        v_request.priority, 'agencia',
        CASE WHEN v_request.status = 'concluida' THEN 'concluida' ELSE 'a_fazer' END
      ) RETURNING id INTO v_task_id;
    END IF;
    UPDATE public.solicitacoes SET task_id = v_task_id WHERE id = v_request.id;
  END LOOP;
END;
$$;

-- Só associa entrega legada sem vínculo quando há exatamente uma solicitação
-- e uma entrega concluída com o mesmo título, cliente e campanha.
WITH candidates AS (
  SELECT d.id AS delivery_id, s.task_id,
    count(*) OVER (PARTITION BY d.id) AS request_matches,
    count(*) OVER (PARTITION BY s.id) AS delivery_matches
  FROM public.deliveries d
  JOIN public.solicitacoes s
    ON s.brand_id = d.brand_id
   AND s.campaign_id IS NOT DISTINCT FROM d.campaign_id
   AND lower(trim(s.title)) = lower(trim(d.title))
  WHERE d.task_id IS NULL AND d.status IN ('entregue', 'publicado')
    AND s.task_id IS NOT NULL
)
UPDATE public.deliveries d SET task_id = c.task_id
FROM candidates c
WHERE d.id = c.delivery_id AND c.request_matches = 1 AND c.delivery_matches = 1;

-- Registros históricos concluídos recebem sua entrega canônica. A chave é o
-- UUID da solicitação, então outras entregas da tarefa continuam independentes.
INSERT INTO public.deliveries (
  id, brand_id, campaign_id, task_id, title, description,
  due_date, delivered_at, delivery_type, status
)
SELECT s.id, s.brand_id, s.campaign_id, s.task_id, s.title, s.description,
  s.due_date, NULL, 'solicitacao', 'entregue'
FROM public.solicitacoes s
JOIN public.espaco360_tasks t ON t.id = s.task_id AND t.brand_id = s.brand_id
WHERE (s.status = 'concluida' OR t.status = 'concluida')
  AND s.status <> 'cancelada'
ON CONFLICT (id) DO UPDATE
  SET task_id = EXCLUDED.task_id,
      status = CASE WHEN public.deliveries.status = 'publicado' THEN 'publicado' ELSE 'entregue' END
  WHERE public.deliveries.brand_id = EXCLUDED.brand_id;

DROP TRIGGER IF EXISTS trg_espaco360_request_task ON public.solicitacoes;
CREATE TRIGGER trg_espaco360_request_task
  BEFORE INSERT OR UPDATE ON public.solicitacoes
  FOR EACH ROW EXECUTE FUNCTION public.ensure_espaco360_request_task();

DROP TRIGGER IF EXISTS trg_espaco360_request_completion ON public.solicitacoes;
CREATE TRIGGER trg_espaco360_request_completion
  AFTER INSERT OR UPDATE OF status ON public.solicitacoes
  FOR EACH ROW EXECUTE FUNCTION public.complete_espaco360_request();

DROP TRIGGER IF EXISTS trg_espaco360_task_delivery ON public.espaco360_tasks;
CREATE TRIGGER trg_espaco360_task_delivery
  AFTER INSERT OR UPDATE OF status ON public.espaco360_tasks
  FOR EACH ROW EXECUTE FUNCTION public.record_espaco360_request_delivery();


-- >>>>>>>>>> 20260918190000_workspace_order_completes_espaco360.sql >>>>>>>>>>
-- Ordem de execução do Workspace concluída → origem do Espaço 360 concluída.
--
-- Complementa 20260918183000_espaco360_request_task_delivery.sql: quando todas as
-- tarefas de uma ordem de execução (workspace_work_orders) chegam a "Concluído",
-- a ordem passa a "Concluída" e a tarefa do Espaço 360 que a originou (direta ou
-- via solicitação) também é concluída. Os gatilhos da migração anterior então
-- registram a entrega da solicitação — sempre a mesma, sem duplicar.
-- Reabrir uma etapa no Workspace reabre a ordem e a tarefa do 360.
--
-- Também marca a solicitação como "em execução" quando ela é enviada ao Workspace.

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
  FROM public.workspace_tasks WHERE work_order_id = p_work_order_id;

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

CREATE OR REPLACE FUNCTION public.trg_workspace_task_order_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.sync_work_order_completion(OLD.work_order_id);
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.work_order_id IS DISTINCT FROM NEW.work_order_id THEN
    PERFORM public.sync_work_order_completion(OLD.work_order_id);
  END IF;
  PERFORM public.sync_work_order_completion(NEW.work_order_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspace_task_order_sync ON public.workspace_tasks;
CREATE TRIGGER trg_workspace_task_order_sync
  AFTER INSERT OR DELETE OR UPDATE OF status, work_order_id ON public.workspace_tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_workspace_task_order_sync();

REVOKE EXECUTE ON FUNCTION public.sync_work_order_completion(uuid) FROM PUBLIC, anon, authenticated;

-- Envio ao Workspace: a solicitação passa a "em execução".
CREATE OR REPLACE FUNCTION public.submit_client_request_to_workspace(
  p_source_type text,
  p_source_id uuid,
  p_source_url text DEFAULT NULL
)
RETURNS TABLE(work_order_id uuid, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_brand uuid;
  v_title text;
  v_desc text;
  v_due date;
  v_existing uuid;
  v_new uuid;
BEGIN
  IF p_source_type = 'solicitacao' THEN
    SELECT brand_id, title, description, due_date INTO v_brand, v_title, v_desc, v_due
      FROM public.solicitacoes WHERE id = p_source_id;
  ELSIF p_source_type = 'tarefa' THEN
    SELECT brand_id, title, description, due_date INTO v_brand, v_title, v_desc, v_due
      FROM public.espaco360_tasks WHERE id = p_source_id AND owner_scope IN ('agencia','compartilhada');
  ELSE
    RAISE EXCEPTION 'Este item não pode ser enviado para execução.';
  END IF;

  IF v_brand IS NULL THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
  IF NOT (public.is_brand_member(v_brand) OR public.is_agency_for_brand(v_brand)) THEN
    RAISE EXCEPTION 'Sem permissão sobre este cliente.';
  END IF;

  SELECT s.work_order_id INTO v_existing
  FROM public.workspace_work_order_sources s
  WHERE s.brand_id = v_brand AND s.source_module = 'espaco360'
    AND s.source_type = p_source_type AND s.source_id = p_source_id;
  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT v_existing, false; RETURN;
  END IF;

  INSERT INTO public.workspace_work_orders
    (brand_id, kind, title, description, requested_due_date, priority, status, created_by)
  VALUES (v_brand, 'brand_request', v_title, v_desc, v_due, 999, 'Aberta', auth.uid())
  RETURNING id INTO v_new;

  INSERT INTO public.workspace_work_order_sources
    (work_order_id, brand_id, source_module, source_type, source_id, source_url)
  VALUES (v_new, v_brand, 'espaco360', p_source_type, p_source_id, p_source_url);

  IF p_source_type = 'solicitacao' THEN
    UPDATE public.solicitacoes SET status = 'em_execucao'
     WHERE id = p_source_id AND status IN ('nova', 'em_analise', 'aprovada');
  END IF;

  RETURN QUERY SELECT v_new, true;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_brand_item_to_work_order(
  p_brand_id uuid,
  p_source_module text,
  p_source_type text,
  p_source_id uuid,
  p_title text,
  p_kind text DEFAULT 'brand_request',
  p_description text DEFAULT NULL,
  p_source_url text DEFAULT NULL,
  p_requested_due_date date DEFAULT NULL,
  p_internal_due_date date DEFAULT NULL,
  p_priority integer DEFAULT 999
)
RETURNS TABLE(work_order_id uuid, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_existing uuid;
  v_new uuid;
BEGIN
  IF NOT public.is_agency_for_brand(p_brand_id) THEN
    RAISE EXCEPTION 'Apenas a equipe da agência pode enviar itens para execução.';
  END IF;

  SELECT s.work_order_id INTO v_existing
  FROM public.workspace_work_order_sources s
  WHERE s.brand_id = p_brand_id AND s.source_module = p_source_module
    AND s.source_type = p_source_type AND s.source_id = p_source_id;
  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT v_existing, false; RETURN;
  END IF;

  INSERT INTO public.workspace_work_orders
    (brand_id, kind, title, description, requested_due_date, internal_due_date, priority, created_by)
  VALUES (p_brand_id, COALESCE(NULLIF(btrim(COALESCE(p_kind,'')),''), 'brand_request'), btrim(p_title),
          NULLIF(btrim(COALESCE(p_description,'')), ''), p_requested_due_date, p_internal_due_date,
          GREATEST(COALESCE(p_priority, 999), 1), auth.uid())
  RETURNING id INTO v_new;

  INSERT INTO public.workspace_work_order_sources
    (work_order_id, brand_id, source_module, source_type, source_id, source_url)
  VALUES (v_new, p_brand_id, p_source_module, p_source_type, p_source_id, p_source_url);

  IF p_source_module = 'espaco360' AND p_source_type = 'solicitacao' THEN
    UPDATE public.solicitacoes SET status = 'em_execucao'
     WHERE id = p_source_id AND status IN ('nova', 'em_analise', 'aprovada');
  END IF;

  RETURN QUERY SELECT v_new, true;
END;
$$;


-- >>>>>>>>>> 20260921120000_task_models_client_owners_weekly_goals.sql >>>>>>>>>>
-- 1) Modelo de execução "Feed" (as 7 tarefas predeterminadas do Workspace anterior)
--    e setores. Idempotente: só insere o que ainda não existe.
-- 2) Responsável e antecedência POR CLIENTE para cada tarefa do modelo.
-- 3) Metas semanais (gerais e de tarefa específica) com benefício para a equipe.

DO $$
DECLARE v_org uuid;
BEGIN
  FOR v_org IN SELECT DISTINCT organization_id FROM public.brands WHERE organization_id IS NOT NULL LOOP
    INSERT INTO public.workspace_sectors (organization_id, name, order_index)
    SELECT v_org, s.name, s.ord
    FROM (VALUES ('Planejamento', 1), ('Conteúdo', 2), ('Estratégia', 3), ('Criação / Entrega', 4)) AS s(name, ord)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.workspace_sectors x WHERE x.organization_id = v_org AND lower(x.name) = lower(s.name)
    );

    INSERT INTO public.workspace_templates (organization_id, name, kind, tasks)
    SELECT v_org, 'Feed', 'content_cycle', jsonb_build_array(
      jsonb_build_object('title', 'Estratégia',   'sector', 'Planejamento',     'days_before', 1),
      jsonb_build_object('title', 'Roteiros',     'sector', 'Conteúdo',         'days_before', 0),
      jsonb_build_object('title', 'Pré produção', 'sector', 'Estratégia',       'days_before', 0),
      jsonb_build_object('title', 'Briefing',     'sector', 'Criação / Entrega','days_before', 0),
      jsonb_build_object('title', 'Artes',        'sector', 'Criação / Entrega','days_before', 0),
      jsonb_build_object('title', 'Vídeos',       'sector', 'Criação / Entrega','days_before', 0),
      jsonb_build_object('title', 'Legendas',     'sector', 'Criação / Entrega','days_before', 0)
    )
    WHERE NOT EXISTS (
      SELECT 1 FROM public.workspace_templates t WHERE t.organization_id = v_org AND lower(t.name) = 'feed'
    );
  END LOOP;
END;
$$;

-- Responsável por tarefa, definido por cliente (cada cliente tem sua configuração).
CREATE TABLE IF NOT EXISTS public.workspace_client_task_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  task_title text NOT NULL,
  owner_name text,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  days_before integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, task_title)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_client_task_owners TO authenticated;
GRANT ALL ON public.workspace_client_task_owners TO service_role;
ALTER TABLE public.workspace_client_task_owners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_client_task_owners_agency ON public.workspace_client_task_owners;
CREATE POLICY workspace_client_task_owners_agency ON public.workspace_client_task_owners
  FOR ALL TO authenticated
  USING (public.is_agency_for_brand(brand_id))
  WITH CHECK (public.is_agency_for_brand(brand_id));
DROP TRIGGER IF EXISTS trg_ws_client_task_owners_touch ON public.workspace_client_task_owners;
CREATE TRIGGER trg_ws_client_task_owners_touch BEFORE UPDATE ON public.workspace_client_task_owners
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Metas semanais. Uma meta vale para a semana iniciada em `week_start` (segunda-feira)
-- e, se `recurring`, para todas as semanas seguintes.
--   scope 'geral'  → conta todas as tarefas (ou entregas) concluídas na semana
--   scope 'tarefa' → conta só as tarefas com o título informado (ex.: "Artes")
--   brand_id / member_* opcionais restringem a meta a um cliente ou a uma pessoa.
CREATE TABLE IF NOT EXISTS public.workspace_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  scope text NOT NULL CHECK (scope IN ('geral', 'tarefa')),
  metric text NOT NULL DEFAULT 'tarefas' CHECK (metric IN ('tarefas', 'entregas')),
  task_title text,
  brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE,
  member_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  member_name text,
  target integer NOT NULL CHECK (target > 0),
  reward text,
  week_start date NOT NULL,
  recurring boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_goals_task_scope CHECK (scope <> 'tarefa' OR (task_title IS NOT NULL AND metric = 'tarefas'))
);
CREATE INDEX IF NOT EXISTS workspace_goals_org_week_idx ON public.workspace_goals (organization_id, week_start);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_goals TO authenticated;
GRANT ALL ON public.workspace_goals TO service_role;
ALTER TABLE public.workspace_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_goals_agency ON public.workspace_goals;
CREATE POLICY workspace_goals_agency ON public.workspace_goals
  FOR ALL TO authenticated
  USING (public.is_agency_org(organization_id))
  WITH CHECK (public.is_agency_org(organization_id));
DROP TRIGGER IF EXISTS trg_ws_goals_touch ON public.workspace_goals;
CREATE TRIGGER trg_ws_goals_touch BEFORE UPDATE ON public.workspace_goals
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Equipe: a conta da pessoa administradora e os nomes do Workspace anterior
-- (sem conta ainda; passam a ter acesso quando forem convidados).
INSERT INTO public.team_members (organization_id, user_id, name, email, kind)
SELECT p.organization_id, p.id, 'Mateus Viana', p.email, 'equipe'
FROM public.profiles p
WHERE p.email = 'mateus@reachbrasil.com.br' AND p.organization_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.team_members t WHERE t.user_id = p.id);

INSERT INTO public.team_members (organization_id, name, kind)
SELECT o.id, n.name, 'equipe'
FROM public.organizations o
CROSS JOIN (VALUES ('João'), ('Guilherme'), ('Sara')) AS n(name)
WHERE o.id = 'f9eb8ddb-d3d7-4943-92c2-7eaa91036386'
  AND NOT EXISTS (SELECT 1 FROM public.team_members t WHERE t.organization_id = o.id AND lower(t.name) = lower(n.name));
