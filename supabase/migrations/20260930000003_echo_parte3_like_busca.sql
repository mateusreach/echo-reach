-- =========================================================================
-- Echo · Parte 3 de 3 · aparência, Like, notificações, links externos, busca e índices
-- Gerado por scripts/juntar-migracoes.py a partir de supabase/migrations-fonte/.
-- Contém, em ordem: 20260929090000_echo_profile_appearance.sql, 20260929120000_echo_keep_one_admin.sql, 20260929130000_echo_agency_settings_like_defaults.sql, 20260929140000_echo_plan_comments_versions.sql, 20260929150000_echo_like.sql, 20260929160000_echo_like_notify_links.sql, 20260929170000_echo_search.sql, 20260929180000_echo_perf_indexes.sql
-- =========================================================================


-- >>>>>>>>>> 20260929090000_echo_profile_appearance.sql >>>>>>>>>>
-- Echo · Aparência por pessoa (página 02, F5).
-- Base (clara/escura/automática) e caminho de cor (Céu, Blush, Íris, Solar),
-- com mistura, ângulo e intensidade da aura. Idempotente; não altera dados.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ui_base text NOT NULL DEFAULT 'system';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ui_path text NOT NULL DEFAULT 'iris';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ui_mix text NOT NULL DEFAULT 'auto';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ui_angle smallint NOT NULL DEFAULT 135;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ui_aura smallint NOT NULL DEFAULT 90;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_ui_base_check') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_ui_base_check CHECK (ui_base IN ('light', 'dark', 'system'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_ui_path_check') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_ui_path_check CHECK (ui_path IN ('ceu', 'blush', 'iris', 'solar'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_ui_mix_check') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_ui_mix_check CHECK (ui_mix IN ('auto', 'azul', 'rosa', 'lilas', 'laranja', 'perola'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_ui_ranges_check') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_ui_ranges_check CHECK (ui_angle BETWEEN 0 AND 360 AND ui_aura BETWEEN 0 AND 100);
  END IF;
END;
$$;

-- A própria pessoa pode atualizar seu perfil (política já existente no piloto
-- para profiles). Nenhuma política nova é necessária para estas colunas.


-- >>>>>>>>>> 20260929120000_echo_keep_one_admin.sql >>>>>>>>>>
-- Echo · página 07: a agência nunca fica sem administrador.
-- Bloqueia remover/rebaixar o último agency_admin de uma organização e
-- desativar o perfil do último administrador ativo.

create or replace function public.echo_keep_one_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  remaining int;
begin
  if old.role <> 'agency_admin' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'agency_admin' then
    return new;
  end if;
  select count(*) into remaining
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.role = 'agency_admin'
    and ur.id <> old.id
    and ur.organization_id is not distinct from old.organization_id
    and p.active is not false;
  if remaining = 0 then
    raise exception 'A agência precisa de pelo menos um administrador ativo.';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists echo_keep_one_admin on public.user_roles;
create trigger echo_keep_one_admin
  before update or delete on public.user_roles
  for each row execute function public.echo_keep_one_admin();

create or replace function public.echo_keep_one_active_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.active is false and old.active is not false
     and exists (select 1 from public.user_roles where user_id = new.id and role = 'agency_admin')
     and not exists (
       select 1 from public.user_roles ur
       join public.profiles p on p.id = ur.user_id
       where ur.role = 'agency_admin' and ur.user_id <> new.id and p.active is not false
         and ur.organization_id is not distinct from new.organization_id
     ) then
    raise exception 'A agência precisa de pelo menos um administrador ativo.';
  end if;
  return new;
end;
$$;

drop trigger if exists echo_keep_one_active_admin on public.profiles;
create trigger echo_keep_one_active_admin
  before update of active on public.profiles
  for each row execute function public.echo_keep_one_active_admin();


-- >>>>>>>>>> 20260929130000_echo_agency_settings_like_defaults.sql >>>>>>>>>>
-- Echo · página 08: tema padrão por base/caminho e padrões do Like.
alter table public.app_settings add column if not exists default_base text not null default 'system'
  check (default_base in ('light', 'dark', 'system'));
alter table public.app_settings add column if not exists default_path text not null default 'iris'
  check (default_path in ('ceu', 'blush', 'iris', 'solar'));
alter table public.app_settings add column if not exists like_defaults jsonb not null default
  '{"decisionDays":2,"remindBefore":true,"remindOnDay":true,"remindLate":true,"requireCommentOnAdjust":true,"allowDownload":false,"watermark":true}'::jsonb;
alter table public.app_settings add column if not exists agency_description text;
alter table public.app_settings add column if not exists agency_email text;
alter table public.app_settings add column if not exists agency_phone text;
alter table public.app_settings add column if not exists agency_site text;
alter table public.app_settings add column if not exists agency_address text;

comment on column public.app_settings.like_defaults is
  'Valores iniciais de cada rodada do Like (prazo em dias úteis, lembretes, comentário obrigatório no ajuste, download, marca d''água). Cada cliente pode sobrescrever.';


-- >>>>>>>>>> 20260929140000_echo_plan_comments_versions.sql >>>>>>>>>>
-- Echo · página 11: comentários da equipe e histórico de versões por seção do Plano.

CREATE TABLE IF NOT EXISTS public.brand_section_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES public.brand_home_sections(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid(),
  author_name text,
  body text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS brand_section_comments_section_idx ON public.brand_section_comments (section_id, created_at);
ALTER TABLE public.brand_section_comments ENABLE ROW LEVEL SECURITY;
-- Comentários internos: só a equipe da agência lê e escreve.
DROP POLICY IF EXISTS brand_section_comments_agency ON public.brand_section_comments;
CREATE POLICY brand_section_comments_agency ON public.brand_section_comments
  FOR ALL TO authenticated USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));

CREATE TABLE IF NOT EXISTS public.brand_section_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES public.brand_home_sections(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid(),
  author_name text,
  field_key text NOT NULL,
  field_label text,
  before_value text,
  after_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS brand_section_versions_section_idx ON public.brand_section_versions (section_id, created_at DESC);
ALTER TABLE public.brand_section_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS brand_section_versions_agency ON public.brand_section_versions;
CREATE POLICY brand_section_versions_agency ON public.brand_section_versions
  FOR ALL TO authenticated USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id));
DROP POLICY IF EXISTS brand_section_versions_member_read ON public.brand_section_versions;
CREATE POLICY brand_section_versions_member_read ON public.brand_section_versions
  FOR SELECT TO authenticated USING (public.is_brand_member(brand_id));


-- >>>>>>>>>> 20260929150000_echo_like.sql >>>>>>>>>>
-- ===========================================================================
-- Echo · Like (página 18): aprovação de materiais pelo cliente.
-- Idempotente. Tabelas, RLS, decisão com integrações (Workspace, Biblioteca,
-- cobertura, agenda do 360) e desfazer. Decisões e atividade são imutáveis.
-- ===========================================================================

-- ----- Tabelas ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.like_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  title text NOT NULL,
  front_id uuid REFERENCES public.workspace_fronts(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.espaco360_campaigns(id) ON DELETE SET NULL,
  period_start date, period_end date,
  due_at timestamptz,
  message text,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','concluida','vencida','cancelada')),
  created_by uuid DEFAULT auth.uid(),
  sent_at timestamptz,
  is_example boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.like_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  round_id uuid REFERENCES public.like_rounds(id) ON DELETE SET NULL,
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'post' CHECK (kind IN ('post','carrossel','video','stories','roteiro','texto','peca','outro')),
  channel_id uuid REFERENCES public.brand_identity_channels(id) ON DELETE SET NULL,
  preset_id uuid REFERENCES public.brand_identity_presets(id) ON DELETE SET NULL,
  front_id uuid REFERENCES public.workspace_fronts(id) ON DELETE SET NULL,
  work_order_id uuid REFERENCES public.workspace_work_orders(id) ON DELETE SET NULL,
  task_id uuid REFERENCES public.workspace_tasks(id) ON DELETE SET NULL,
  conteudo_id uuid REFERENCES public.conteudos(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.espaco360_campaigns(id) ON DELETE SET NULL,
  solicitacao_id uuid REFERENCES public.solicitacoes(id) ON DELETE SET NULL,
  publish_at timestamptz,
  due_at timestamptz,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','aguardando','em_revisao','aprovado','ajustes','nova_versao','reprovado','agendado','publicado','cancelado')),
  current_version_id uuid,
  priority text NOT NULL DEFAULT 'media',
  order_index int NOT NULL DEFAULT 0,
  sent_at timestamptz, decided_at timestamptz,
  published_link text,
  cover_tone text,
  is_example boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.like_items ADD COLUMN IF NOT EXISTS cover_tone text;
CREATE INDEX IF NOT EXISTS like_items_brand_status_idx ON public.like_items (brand_id, status);
CREATE INDEX IF NOT EXISTS like_items_round_idx ON public.like_items (round_id);

CREATE TABLE IF NOT EXISTS public.like_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.like_items(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  number int NOT NULL,
  assets jsonb NOT NULL DEFAULT '[]'::jsonb,
  caption text, hashtags text, cta text,
  script jsonb NOT NULL DEFAULT '[]'::jsonb,
  text_body text,
  changes_note text,
  sent boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (item_id, number)
);
DO $$ BEGIN
  ALTER TABLE public.like_items ADD CONSTRAINT like_items_current_version_fk FOREIGN KEY (current_version_id) REFERENCES public.like_versions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.like_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.like_items(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.like_versions(id) ON DELETE SET NULL,
  parent_id uuid REFERENCES public.like_comments(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid(),
  author_name text,
  author_kind text NOT NULL DEFAULT 'agency' CHECK (author_kind IN ('agency','client','guest')),
  body text NOT NULL CHECK (length(trim(body)) > 0),
  mentions uuid[] NOT NULL DEFAULT '{}',
  anchor jsonb,
  internal boolean NOT NULL DEFAULT false,
  resolved_at timestamptz, resolved_by uuid,
  edited_at timestamptz, deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS like_comments_item_idx ON public.like_comments (item_id, created_at);

CREATE TABLE IF NOT EXISTS public.like_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.like_items(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.like_versions(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approved','changes_requested','rejected','undone')),
  decided_by uuid DEFAULT auth.uid(),
  decider_name text,
  decider_kind text NOT NULL DEFAULT 'client' CHECK (decider_kind IN ('agency','client','guest')),
  note text,
  phrases text[] NOT NULL DEFAULT '{}',
  via text NOT NULL DEFAULT 'like' CHECK (via IN ('like','outro_canal')),
  justification text,
  undoes uuid REFERENCES public.like_decisions(id),
  prior_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (via = 'like' OR length(coalesce(trim(justification), '')) >= 10)
);
CREATE INDEX IF NOT EXISTS like_decisions_item_idx ON public.like_decisions (item_id, created_at);

CREATE TABLE IF NOT EXISTS public.like_approvers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'aprovador' CHECK (role IN ('aprovador','revisor','observador')),
  order_index int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.like_settings (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  rule text NOT NULL DEFAULT 'qualquer' CHECK (rule IN ('qualquer','todos','sequencial')),
  decision_days int NOT NULL DEFAULT 2,
  remind_before boolean NOT NULL DEFAULT true,
  remind_on_day boolean NOT NULL DEFAULT true,
  remind_late boolean NOT NULL DEFAULT true,
  require_comment_on_adjust boolean NOT NULL DEFAULT true,
  allow_download boolean NOT NULL DEFAULT false,
  watermark boolean NOT NULL DEFAULT true,
  allow_share_links boolean NOT NULL DEFAULT false,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.like_views (
  item_id uuid NOT NULL REFERENCES public.like_items(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.like_versions(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, version_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.like_share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  round_id uuid REFERENCES public.like_rounds(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.like_items(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  can_view boolean NOT NULL DEFAULT true,
  can_comment boolean NOT NULL DEFAULT true,
  can_decide boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_by uuid DEFAULT auth.uid(),
  last_used_at timestamptz,
  uses int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (round_id IS NOT NULL OR item_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, read_at, created_at DESC);

CREATE TABLE IF NOT EXISTS public.like_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.like_items(id) ON DELETE CASCADE,
  round_id uuid REFERENCES public.like_rounds(id) ON DELETE CASCADE,
  actor_id uuid DEFAULT auth.uid(),
  actor_name text,
  event text NOT NULL CHECK (event IN ('criado','enviado','visto','comentado','decidido','nova_versao','lembrado','agendado','publicado','cancelado','desfeito')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS like_activity_item_idx ON public.like_activity (item_id, created_at);

-- Vínculo evento da agenda ↔ material (para não duplicar e para desfazer).
ALTER TABLE public.espaco360_calendar_events ADD COLUMN IF NOT EXISTS like_item_id uuid REFERENCES public.like_items(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS espaco360_calendar_events_like_item_uq ON public.espaco360_calendar_events (like_item_id) WHERE like_item_id IS NOT NULL;

-- ----- Imutabilidade --------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.like_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Registro imutável: % não pode ser alterado nem apagado.', TG_TABLE_NAME; END $$;
DROP TRIGGER IF EXISTS like_decisions_immutable ON public.like_decisions;
CREATE TRIGGER like_decisions_immutable BEFORE UPDATE OR DELETE ON public.like_decisions FOR EACH ROW EXECUTE FUNCTION public.like_immutable();
DROP TRIGGER IF EXISTS like_activity_immutable ON public.like_activity;
CREATE TRIGGER like_activity_immutable BEFORE UPDATE OR DELETE ON public.like_activity FOR EACH ROW EXECUTE FUNCTION public.like_immutable();

-- Versão enviada não muda.
CREATE OR REPLACE FUNCTION public.like_version_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.sent AND (NEW.assets IS DISTINCT FROM OLD.assets OR NEW.caption IS DISTINCT FROM OLD.caption OR NEW.script IS DISTINCT FROM OLD.script OR NEW.text_body IS DISTINCT FROM OLD.text_body OR NEW.cta IS DISTINCT FROM OLD.cta OR NEW.hashtags IS DISTINCT FROM OLD.hashtags) THEN
    RAISE EXCEPTION 'Esta versão já foi enviada ao cliente. Crie uma nova versão.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS like_versions_frozen ON public.like_versions;
CREATE TRIGGER like_versions_frozen BEFORE UPDATE ON public.like_versions FOR EACH ROW EXECUTE FUNCTION public.like_version_frozen();

-- ----- RLS ------------------------------------------------------------------------

ALTER TABLE public.like_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_approvers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.like_activity ENABLE ROW LEVEL SECURITY;

-- O cliente só enxerga material já enviado (nunca rascunho interno).
CREATE OR REPLACE FUNCTION public.like_client_can_see(p_item uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM like_items i WHERE i.id = p_item AND i.status <> 'rascunho'
    AND public.is_brand_member(i.brand_id) AND public.has_brand_permission('like.visualizar', i.brand_id));
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['like_rounds','like_items','like_versions','like_comments','like_approvers','like_settings','like_views','like_share_links','like_activity'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_agency', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_agency_for_brand(brand_id)) WITH CHECK (public.is_agency_for_brand(brand_id))', t || '_agency', t);
  END LOOP;
END $$;

-- Decisões: equipe lê e insere; cliente lê as da marca e insere se for aprovador.
DROP POLICY IF EXISTS like_decisions_agency_read ON public.like_decisions;
CREATE POLICY like_decisions_agency_read ON public.like_decisions FOR SELECT TO authenticated USING (public.is_agency_for_brand(brand_id));
DROP POLICY IF EXISTS like_decisions_client_read ON public.like_decisions;
CREATE POLICY like_decisions_client_read ON public.like_decisions FOR SELECT TO authenticated USING (public.like_client_can_see(item_id));

DROP POLICY IF EXISTS like_rounds_client ON public.like_rounds;
CREATE POLICY like_rounds_client ON public.like_rounds FOR SELECT TO authenticated USING (sent_at IS NOT NULL AND public.is_brand_member(brand_id) AND public.has_brand_permission('like.visualizar', brand_id));
DROP POLICY IF EXISTS like_items_client ON public.like_items;
CREATE POLICY like_items_client ON public.like_items FOR SELECT TO authenticated USING (public.like_client_can_see(id));
DROP POLICY IF EXISTS like_versions_client ON public.like_versions;
CREATE POLICY like_versions_client ON public.like_versions FOR SELECT TO authenticated USING (sent AND public.like_client_can_see(item_id));
DROP POLICY IF EXISTS like_comments_client_read ON public.like_comments;
CREATE POLICY like_comments_client_read ON public.like_comments FOR SELECT TO authenticated USING (NOT internal AND deleted_at IS NULL AND public.like_client_can_see(item_id));
DROP POLICY IF EXISTS like_comments_client_write ON public.like_comments;
CREATE POLICY like_comments_client_write ON public.like_comments FOR INSERT TO authenticated WITH CHECK (NOT internal AND author_kind = 'client' AND author_id = auth.uid() AND public.like_client_can_see(item_id) AND public.has_brand_permission('like.comentar', brand_id));
DROP POLICY IF EXISTS like_comments_client_edit ON public.like_comments;
CREATE POLICY like_comments_client_edit ON public.like_comments FOR UPDATE TO authenticated USING (author_id = auth.uid() AND NOT internal) WITH CHECK (author_id = auth.uid() AND NOT internal);
DROP POLICY IF EXISTS like_approvers_client ON public.like_approvers;
CREATE POLICY like_approvers_client ON public.like_approvers FOR SELECT TO authenticated USING (public.is_brand_member(brand_id));
DROP POLICY IF EXISTS like_settings_client ON public.like_settings;
CREATE POLICY like_settings_client ON public.like_settings FOR SELECT TO authenticated USING (public.is_brand_member(brand_id));
DROP POLICY IF EXISTS like_views_client ON public.like_views;
CREATE POLICY like_views_client ON public.like_views FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND public.like_client_can_see(item_id));
DROP POLICY IF EXISTS like_activity_client ON public.like_activity;
CREATE POLICY like_activity_client ON public.like_activity FOR SELECT TO authenticated USING (item_id IS NOT NULL AND public.like_client_can_see(item_id) AND coalesce((payload->>'internal')::boolean, false) = false);
DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ----- Estado e integrações ------------------------------------------------------------

-- Envio: material sai do rascunho; tarefa em Avaliação externa; solicitação aguardando cliente.
CREATE OR REPLACE FUNCTION public.like_send_items(p_items uuid[]) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN SELECT * FROM like_items WHERE id = ANY(p_items) AND status IN ('rascunho','ajustes','nova_versao') LOOP
    IF NOT public.is_agency_for_brand(r.brand_id) THEN RAISE EXCEPTION 'Sem permissão para enviar.'; END IF;
    IF r.current_version_id IS NULL THEN RAISE EXCEPTION 'O material "%" não tem versão para enviar.', r.title; END IF;
    UPDATE like_versions SET sent = true WHERE id = r.current_version_id;
    UPDATE like_items SET status = 'aguardando', sent_at = coalesce(sent_at, now()), updated_at = now() WHERE id = r.id;
    IF r.task_id IS NOT NULL THEN UPDATE workspace_tasks SET status = 'Avaliação externa', updated_at = now() WHERE id = r.task_id; END IF;
    IF r.solicitacao_id IS NOT NULL THEN UPDATE solicitacoes SET status = 'aguardando_cliente' WHERE id = r.solicitacao_id; END IF;
    INSERT INTO like_activity (brand_id, item_id, round_id, event, payload) VALUES (r.brand_id, r.id, r.round_id, CASE WHEN r.status = 'rascunho' THEN 'enviado' ELSE 'nova_versao' END, '{}'::jsonb);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- Aprovação: aplica as integrações uma única vez por versão (idempotente).
CREATE OR REPLACE FUNCTION public.like_apply_approval(p_item uuid, p_version uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i like_items; v like_versions;
BEGIN
  SELECT * INTO i FROM like_items WHERE id = p_item;
  SELECT * INTO v FROM like_versions WHERE id = p_version;
  UPDATE like_items SET status = 'aprovado', decided_at = now(), updated_at = now() WHERE id = p_item;
  IF i.task_id IS NOT NULL THEN
    UPDATE workspace_tasks SET status = 'Concluído', completed_at = coalesce(completed_at, now()), updated_at = now() WHERE id = i.task_id AND status <> 'Concluído';
  END IF;
  IF i.conteudo_id IS NOT NULL THEN
    UPDATE conteudos SET status = 'aprovada', legenda = coalesce(v.caption, legenda), cta = coalesce(v.cta, cta),
      roteiro = CASE WHEN jsonb_array_length(v.script) > 0 THEN (SELECT string_agg('## ' || (s->>'nome') || E'\n' || coalesce(s->>'texto', ''), E'\n\n') FROM jsonb_array_elements(v.script) s) ELSE roteiro END
    WHERE id = i.conteudo_id;
  END IF;
  IF i.front_id IS NOT NULL AND i.publish_at IS NOT NULL THEN
    UPDATE workspace_fronts SET approved_until = greatest(coalesce(approved_until, i.publish_at::date), i.publish_at::date), updated_at = now() WHERE id = i.front_id;
  END IF;
  IF i.publish_at IS NOT NULL THEN
    INSERT INTO espaco360_calendar_events (brand_id, campaign_id, title, event_type, event_date, start_time, status, like_item_id)
    VALUES (i.brand_id, i.campaign_id, i.title, 'publicacao', i.publish_at::date, to_char(i.publish_at, 'HH24:MI'), 'agendado', i.id)
    ON CONFLICT (like_item_id) WHERE like_item_id IS NOT NULL DO UPDATE SET status = 'agendado', event_date = EXCLUDED.event_date;
  END IF;
END $$;

-- Maior publicação aprovada de uma frente (usado ao desfazer).
CREATE OR REPLACE FUNCTION public.like_recompute_front(p_front uuid, p_base date) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE workspace_fronts SET approved_until = greatest(p_base, coalesce((SELECT max(publish_at::date) FROM like_items WHERE front_id = p_front AND status IN ('aprovado','agendado','publicado')), p_base)), updated_at = now() WHERE id = p_front;
$$;

/**
 * Decisão sobre uma versão. Respeita a regra do cliente (qualquer, todos,
 * sequencial). Aprovar duas vezes a mesma versão não duplica nada.
 */
CREATE OR REPLACE FUNCTION public.like_decide(p_item uuid, p_version uuid, p_decision text, p_note text DEFAULT NULL, p_phrases text[] DEFAULT '{}', p_via text DEFAULT 'like', p_justification text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i like_items; s like_settings; kind text; approvers int; approved int; next_ok boolean; prior jsonb; dec_id uuid;
BEGIN
  SELECT * INTO i FROM like_items WHERE id = p_item FOR UPDATE;
  IF i.id IS NULL THEN RAISE EXCEPTION 'Material não encontrado.'; END IF;
  IF i.current_version_id IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Existe uma versão mais nova deste material.'; END IF;
  IF p_decision NOT IN ('approved','changes_requested','rejected') THEN RAISE EXCEPTION 'Decisão inválida.'; END IF;

  IF p_via = 'outro_canal' THEN
    IF NOT public.has_role(auth.uid(), 'agency_admin') OR NOT public.is_agency_for_brand(i.brand_id) THEN RAISE EXCEPTION 'Só um administrador da agência registra aprovação por outro canal.'; END IF;
    kind := 'agency';
  ELSIF public.is_agency_for_brand(i.brand_id) THEN
    RAISE EXCEPTION 'A decisão é do cliente, no Like.';
  ELSE
    IF NOT (public.like_client_can_see(p_item) AND public.has_brand_permission('like.aprovar', i.brand_id)
      AND EXISTS (SELECT 1 FROM like_approvers a WHERE a.brand_id = i.brand_id AND a.user_id = auth.uid() AND a.role = 'aprovador')) THEN
      RAISE EXCEPTION 'Você não está entre os aprovadores deste cliente.';
    END IF;
    kind := 'client';
  END IF;
  IF i.status NOT IN ('aguardando','em_revisao','nova_versao') THEN
    IF i.status = 'aprovado' AND p_decision = 'approved' THEN RETURN i.status; END IF; -- idempotente
    RAISE EXCEPTION 'Este material não está aguardando decisão.';
  END IF;

  SELECT * INTO s FROM like_settings WHERE brand_id = i.brand_id;
  IF p_decision = 'changes_requested' AND coalesce(s.require_comment_on_adjust, true) AND coalesce(trim(p_note), '') = '' AND coalesce(array_length(p_phrases, 1), 0) = 0
     AND NOT EXISTS (SELECT 1 FROM like_comments c WHERE c.item_id = p_item AND c.version_id = p_version AND NOT c.internal AND c.resolved_at IS NULL) THEN
    RAISE EXCEPTION 'Diga o que ajustar: comente no material ou escolha uma frase.';
  END IF;

  prior := jsonb_build_object('item_status', i.status,
    'task_status', (SELECT status FROM workspace_tasks WHERE id = i.task_id),
    'task_completed_at', (SELECT completed_at FROM workspace_tasks WHERE id = i.task_id),
    'conteudo', (SELECT to_jsonb(c) - 'updated_at' FROM conteudos c WHERE id = i.conteudo_id),
    'front_until', (SELECT approved_until FROM workspace_fronts WHERE id = i.front_id),
    'solicitacao_status', (SELECT status FROM solicitacoes WHERE id = i.solicitacao_id));

  INSERT INTO like_decisions (item_id, brand_id, version_id, decision, decider_kind, note, phrases, via, justification, prior_state,
    decider_name) VALUES (p_item, i.brand_id, p_version, p_decision, kind, p_note, p_phrases, p_via, p_justification, prior,
    (SELECT coalesce(display_name, email) FROM profiles WHERE id = auth.uid())) RETURNING id INTO dec_id;
  INSERT INTO like_activity (brand_id, item_id, round_id, event, payload) VALUES (i.brand_id, p_item, i.round_id, 'decidido', jsonb_build_object('decision', p_decision, 'decision_id', dec_id));

  IF p_decision = 'approved' THEN
    SELECT count(*) INTO approvers FROM like_approvers WHERE brand_id = i.brand_id AND role = 'aprovador';
    SELECT count(DISTINCT d.decided_by) INTO approved FROM like_decisions d WHERE d.item_id = p_item AND d.version_id = p_version AND d.decision = 'approved'
      AND NOT EXISTS (SELECT 1 FROM like_decisions u WHERE u.undoes = d.id);
    next_ok := coalesce(s.rule, 'qualquer') = 'qualquer' OR p_via = 'outro_canal' OR approved >= greatest(approvers, 1);
    IF next_ok THEN
      PERFORM public.like_apply_approval(p_item, p_version);
      IF i.task_id IS NOT NULL THEN
        INSERT INTO workspace_reviews (task_id, brand_id, scope, decision, phrases, comment, reviewer_name, checklist)
        VALUES (i.task_id, i.brand_id, CASE WHEN p_via = 'outro_canal' THEN 'externa_excecao' ELSE 'externa' END, 'aprovado', p_phrases, coalesce(p_justification, p_note), (SELECT coalesce(display_name, email) FROM profiles WHERE id = auth.uid()), '[]'::jsonb);
      END IF;
    ELSE
      UPDATE like_items SET status = 'em_revisao', updated_at = now() WHERE id = p_item;
    END IF;
  ELSIF p_decision = 'changes_requested' THEN
    UPDATE like_items SET status = 'ajustes', decided_at = now(), updated_at = now() WHERE id = p_item;
    IF i.task_id IS NOT NULL THEN
      UPDATE workspace_tasks SET status = 'Ajuste', updated_at = now() WHERE id = i.task_id;
      INSERT INTO workspace_reviews (task_id, brand_id, scope, decision, phrases, comment, reviewer_name, checklist)
      VALUES (i.task_id, i.brand_id, 'externa', 'ajuste', p_phrases,
        concat_ws(E'\n', p_note, (SELECT string_agg('• ' || body, E'\n') FROM like_comments WHERE item_id = p_item AND version_id = p_version AND NOT internal AND resolved_at IS NULL)),
        (SELECT coalesce(display_name, email) FROM profiles WHERE id = auth.uid()), '[]'::jsonb);
    END IF;
    IF i.solicitacao_id IS NOT NULL THEN UPDATE solicitacoes SET status = 'em_execucao' WHERE id = i.solicitacao_id; END IF;
  ELSE -- rejected
    UPDATE like_items SET status = 'reprovado', decided_at = now(), updated_at = now() WHERE id = p_item;
    IF i.task_id IS NOT NULL THEN UPDATE workspace_tasks SET status = 'Ajuste', note = concat_ws(E'\n', note, 'Reprovado pelo cliente: ' || coalesce(p_note, '')) WHERE id = i.task_id; END IF;
    IF i.conteudo_id IS NOT NULL THEN UPDATE conteudos SET status = 'rascunho' WHERE id = i.conteudo_id; END IF;
  END IF;
  RETURN (SELECT status FROM like_items WHERE id = p_item);
END $$;

-- Desfazer (até 5 minutos, só quem decidiu): restaura o estado anterior sem apagar nada.
CREATE OR REPLACE FUNCTION public.like_undo(p_decision uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d like_decisions; i like_items; p jsonb;
BEGIN
  SELECT * INTO d FROM like_decisions WHERE id = p_decision;
  IF d.id IS NULL OR d.decision = 'undone' THEN RAISE EXCEPTION 'Decisão não encontrada.'; END IF;
  IF d.decided_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Só quem decidiu pode desfazer.'; END IF;
  IF now() - d.created_at > interval '5 minutes' THEN RAISE EXCEPTION 'O prazo para desfazer (5 minutos) terminou.'; END IF;
  IF EXISTS (SELECT 1 FROM like_decisions WHERE undoes = d.id) THEN RETURN 'ja_desfeita'; END IF;
  SELECT * INTO i FROM like_items WHERE id = d.item_id FOR UPDATE;
  p := d.prior_state;
  INSERT INTO like_decisions (item_id, brand_id, version_id, decision, decider_kind, via, undoes, note)
  VALUES (d.item_id, d.brand_id, d.version_id, 'undone', d.decider_kind, 'like', d.id, 'Decisão desfeita');
  UPDATE like_items SET status = p->>'item_status', decided_at = NULL, updated_at = now() WHERE id = d.item_id;
  IF i.task_id IS NOT NULL AND p ? 'task_status' THEN
    UPDATE workspace_tasks SET status = p->>'task_status', completed_at = (p->>'task_completed_at')::timestamptz WHERE id = i.task_id;
  END IF;
  IF i.conteudo_id IS NOT NULL AND p->'conteudo' IS NOT NULL AND p->'conteudo' <> 'null'::jsonb THEN
    UPDATE conteudos SET status = p->'conteudo'->>'status', legenda = p->'conteudo'->>'legenda', cta = p->'conteudo'->>'cta', roteiro = p->'conteudo'->>'roteiro' WHERE id = i.conteudo_id;
  END IF;
  IF i.solicitacao_id IS NOT NULL AND p ? 'solicitacao_status' THEN UPDATE solicitacoes SET status = p->>'solicitacao_status' WHERE id = i.solicitacao_id; END IF;
  IF d.decision = 'approved' THEN
    DELETE FROM espaco360_calendar_events WHERE like_item_id = i.id;
    IF i.front_id IS NOT NULL THEN PERFORM public.like_recompute_front(i.front_id, (p->>'front_until')::date); END IF;
  END IF;
  INSERT INTO like_activity (brand_id, item_id, round_id, event, payload) VALUES (i.brand_id, i.id, i.round_id, 'desfeito', jsonb_build_object('decision_id', d.id));
  RETURN p->>'item_status';
END $$;

-- Primeiro comentário do cliente: Aguardando → Em revisão.
CREATE OR REPLACE FUNCTION public.like_comment_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.author_kind IN ('client','guest') AND NOT NEW.internal THEN
    UPDATE like_items SET status = 'em_revisao', updated_at = now() WHERE id = NEW.item_id AND status IN ('aguardando','nova_versao');
  END IF;
  INSERT INTO like_activity (brand_id, item_id, event, payload) VALUES (NEW.brand_id, NEW.item_id, 'comentado', jsonb_build_object('internal', NEW.internal));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS like_comments_status ON public.like_comments;
CREATE TRIGGER like_comments_status AFTER INSERT ON public.like_comments FOR EACH ROW EXECUTE FUNCTION public.like_comment_status();

-- Publicado: conteúdo vira Publicada e o evento da agenda é concluído.
CREATE OR REPLACE FUNCTION public.like_mark_published(p_item uuid, p_link text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i like_items;
BEGIN
  SELECT * INTO i FROM like_items WHERE id = p_item;
  IF NOT public.is_agency_for_brand(i.brand_id) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  IF i.status NOT IN ('aprovado','agendado','publicado') THEN RAISE EXCEPTION 'Só materiais aprovados podem ser publicados.'; END IF;
  UPDATE like_items SET status = 'publicado', published_link = p_link, updated_at = now() WHERE id = p_item;
  IF i.conteudo_id IS NOT NULL THEN UPDATE conteudos SET status = 'publicada', published_link = p_link WHERE id = i.conteudo_id; END IF;
  UPDATE espaco360_calendar_events SET status = 'concluido' WHERE like_item_id = p_item;
  INSERT INTO like_activity (brand_id, item_id, round_id, event, payload) VALUES (i.brand_id, i.id, i.round_id, 'publicado', jsonb_build_object('link', p_link));
END $$;

-- Rodada: concluída quando todos têm decisão final; vencida quando passa do prazo.
CREATE OR REPLACE FUNCTION public.like_round_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.round_id IS NOT NULL THEN
    UPDATE like_rounds r SET status = CASE
      WHEN NOT EXISTS (SELECT 1 FROM like_items x WHERE x.round_id = r.id AND x.status IN ('rascunho','aguardando','em_revisao','ajustes','nova_versao')) THEN 'concluida'
      WHEN r.due_at < now() THEN 'vencida' ELSE 'aberta' END, updated_at = now()
    WHERE r.id = NEW.round_id AND r.status <> 'cancelada';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS like_items_round_status ON public.like_items;
CREATE TRIGGER like_items_round_status AFTER UPDATE OF status ON public.like_items FOR EACH ROW EXECUTE FUNCTION public.like_round_status();

-- ----- Storage -----------------------------------------------------------------------
-- Pasta de arquivos 'like-assets' (privada): criada pelo painel do Lovable Cloud / Supabase Storage,
-- porque o backend não aceita criar pastas de arquivos dentro de uma migração.
DROP POLICY IF EXISTS like_assets_agency ON storage.objects;
CREATE POLICY like_assets_agency ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'like-assets' AND public.is_agency_for_brand(((storage.foldername(name))[1])::uuid))
  WITH CHECK (bucket_id = 'like-assets' AND public.is_agency_for_brand(((storage.foldername(name))[1])::uuid));
DROP POLICY IF EXISTS like_assets_client_read ON storage.objects;
CREATE POLICY like_assets_client_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'like-assets' AND public.like_client_can_see(((storage.foldername(name))[2])::uuid));

-- Tempo real para comentários, decisões e status.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.like_items, public.like_comments, public.like_decisions, public.workspace_fronts;
EXCEPTION WHEN others THEN NULL; END $$;


-- >>>>>>>>>> 20260929160000_echo_like_notify_links.sql >>>>>>>>>>
-- ===========================================================================
-- Echo · Like: notificações, preferências, lembretes e links externos (página 23)
-- ---------------------------------------------------------------------------
-- • notification_prefs: eventos, canais e horário silencioso por pessoa.
-- • like_notify(): grava na tabela notifications (sino em tempo real); o e-mail
--   sai pela função de servidor supabase/functions/like-notify.
-- • Gatilhos: nova rodada, nova versão, comentário, resposta, menção, decisão.
-- • like_send_reminders(): lembretes 1 dia antes, no dia e depois do prazo,
--   no máximo 1 por pessoa por dia, fora do horário silencioso (pg_cron, a cada hora).
-- • Links externos: token de 32 bytes guardado só como hash, validade, revogação,
--   e-mail restrito com código, limite de tentativas; convidado age como 'guest'.
-- ===========================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Preferências ----------
CREATE TABLE IF NOT EXISTS public.notification_prefs (
  user_id uuid PRIMARY KEY DEFAULT auth.uid(),
  events jsonb NOT NULL DEFAULT '{}'::jsonb,          -- { "like.nova_rodada": false, ... } (ausente = ligado)
  in_app boolean NOT NULL DEFAULT true,
  email boolean NOT NULL DEFAULT true,
  daily_digest boolean NOT NULL DEFAULT false,
  quiet_start time,
  quiet_end time,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_prefs_own ON public.notification_prefs;
CREATE POLICY notification_prefs_own ON public.notification_prefs FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'pendente';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS dedupe_key text;
DO $$ BEGIN
  ALTER TABLE public.notifications ADD CONSTRAINT notifications_email_status_chk CHECK (email_status IN ('pendente','enviado','resumo','ignorado'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe_idx ON public.notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- Convidados: identidade informada fica registrada junto da ação.
ALTER TABLE public.like_comments ADD COLUMN IF NOT EXISTS guest_email text;
ALTER TABLE public.like_decisions ADD COLUMN IF NOT EXISTS guest_email text;
ALTER TABLE public.like_share_links ADD COLUMN IF NOT EXISTS label text;
ALTER TABLE public.like_share_links ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.like_share_links ADD COLUMN IF NOT EXISTS failed_attempts int NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.like_link_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES public.like_share_links(id) ON DELETE CASCADE,
  email text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  verified_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.like_link_codes ENABLE ROW LEVEL SECURITY; -- só funções SECURITY DEFINER acessam

-- ---------- Envio de notificações ----------
CREATE OR REPLACE FUNCTION public.like_wants(p_user uuid, p_kind text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT (events ->> p_kind)::boolean FROM notification_prefs WHERE user_id = p_user), true)
     AND coalesce((SELECT in_app OR email FROM notification_prefs WHERE user_id = p_user), true);
$$;

CREATE OR REPLACE FUNCTION public.like_notify(p_users uuid[], p_brand uuid, p_kind text, p_title text, p_body text, p_link text, p_dedupe text DEFAULT NULL, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO notifications (user_id, brand_id, kind, title, body, link, payload, dedupe_key)
  SELECT DISTINCT u, p_brand, p_kind, p_title, p_body, p_link, p_payload, p_dedupe
  FROM unnest(p_users) u
  WHERE u IS NOT NULL AND u IS DISTINCT FROM auth.uid() AND public.like_wants(u, p_kind)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.like_client_recipients(p_brand uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(user_id), '{}') FROM like_approvers WHERE brand_id = p_brand AND role IN ('aprovador','revisor');
$$;
-- Equipe do material: quem criou o material e quem enviou versões.
CREATE OR REPLACE FUNCTION public.like_team_recipients(p_item uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT u), '{}') FROM (
    SELECT created_by u FROM like_items WHERE id = p_item
    UNION SELECT created_by FROM like_versions WHERE item_id = p_item
  ) x WHERE u IS NOT NULL;
$$;

-- Material enviado (rascunho → aguardando): uma notificação por rodada por dia.
CREATE OR REPLACE FUNCTION public.like_notify_items() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE slug text;
BEGIN
  SELECT b.slug INTO slug FROM brands b WHERE b.id = NEW.brand_id;
  IF OLD.status = 'rascunho' AND NEW.status = 'aguardando' THEN
    PERFORM public.like_notify(public.like_client_recipients(NEW.brand_id), NEW.brand_id, 'like.nova_rodada', 'Novos materiais para aprovar',
      'A Reach enviou materiais para você revisar.', '/like/' || slug || coalesce('/rodada/' || NEW.round_id, ''),
      'rodada:' || coalesce(NEW.round_id::text, NEW.id::text) || ':' || current_date, jsonb_build_object('item_id', NEW.id));
  ELSIF NEW.status = 'nova_versao' AND OLD.status IS DISTINCT FROM 'nova_versao' THEN
    PERFORM public.like_notify(public.like_client_recipients(NEW.brand_id), NEW.brand_id, 'like.nova_versao', 'Nova versão: ' || NEW.title,
      (SELECT changes_note FROM like_versions WHERE id = NEW.current_version_id), '/like/' || slug || '/m/' || NEW.id, NULL, jsonb_build_object('item_id', NEW.id));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS like_items_notify ON public.like_items;
CREATE TRIGGER like_items_notify AFTER UPDATE OF status ON public.like_items FOR EACH ROW EXECUTE FUNCTION public.like_notify_items();

-- Comentários: do cliente para a equipe; resposta da equipe para quem comentou; menções.
CREATE OR REPLACE FUNCTION public.like_notify_comment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i like_items; slug text; link text; parent_author uuid; parent_kind text;
BEGIN
  SELECT * INTO i FROM like_items WHERE id = NEW.item_id;
  SELECT b.slug INTO slug FROM brands b WHERE b.id = i.brand_id;
  link := '/like/' || slug || '/m/' || i.id;
  IF NEW.author_kind IN ('client','guest') AND NOT NEW.internal THEN
    PERFORM public.like_notify(public.like_team_recipients(i.id), i.brand_id, 'like.comentario', coalesce(NEW.author_name, 'Cliente') || ' comentou em ' || i.title, left(NEW.body, 180), link, NULL, jsonb_build_object('item_id', i.id));
  END IF;
  IF NEW.parent_id IS NOT NULL AND NOT NEW.internal THEN
    SELECT author_id, author_kind INTO parent_author, parent_kind FROM like_comments WHERE id = NEW.parent_id;
    IF parent_kind = 'client' THEN
      PERFORM public.like_notify(ARRAY[parent_author], i.brand_id, 'like.resposta', coalesce(NEW.author_name, 'A Reach') || ' respondeu seu comentário', left(NEW.body, 180), link, NULL, jsonb_build_object('item_id', i.id));
    END IF;
  END IF;
  IF array_length(NEW.mentions, 1) > 0 THEN
    PERFORM public.like_notify(NEW.mentions, i.brand_id, 'like.mencao', coalesce(NEW.author_name, 'Alguém') || ' mencionou você', left(NEW.body, 180), link, NULL, jsonb_build_object('item_id', i.id));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS like_comments_notify ON public.like_comments;
CREATE TRIGGER like_comments_notify AFTER INSERT ON public.like_comments FOR EACH ROW EXECUTE FUNCTION public.like_notify_comment();

-- Decisões: avisa a equipe (aprovado, ajuste, reprovado).
CREATE OR REPLACE FUNCTION public.like_notify_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i like_items; slug text;
BEGIN
  IF NEW.decision = 'undone' THEN RETURN NEW; END IF;
  SELECT * INTO i FROM like_items WHERE id = NEW.item_id;
  SELECT b.slug INTO slug FROM brands b WHERE b.id = i.brand_id;
  PERFORM public.like_notify(public.like_team_recipients(i.id), i.brand_id,
    CASE NEW.decision WHEN 'changes_requested' THEN 'like.ajuste' ELSE 'like.decisao' END,
    coalesce(NEW.decider_name, 'Cliente') || CASE NEW.decision WHEN 'approved' THEN ' aprovou ' WHEN 'changes_requested' THEN ' pediu ajustes em ' ELSE ' reprovou ' END || i.title,
    concat_ws(' · ', array_to_string(NEW.phrases, ', '), NEW.note), '/like/' || slug || '/m/' || i.id, NULL, jsonb_build_object('item_id', i.id, 'decision', NEW.decision));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS like_decisions_notify ON public.like_decisions;
CREATE TRIGGER like_decisions_notify AFTER INSERT ON public.like_decisions FOR EACH ROW EXECUTE FUNCTION public.like_notify_decision();

-- ---------- Lembretes automáticos ----------
CREATE OR REPLACE FUNCTION public.like_in_quiet(p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((
    SELECT CASE
      WHEN quiet_start IS NULL OR quiet_end IS NULL THEN false
      WHEN quiet_start <= quiet_end THEN (now() AT TIME ZONE timezone)::time BETWEEN quiet_start AND quiet_end
      ELSE (now() AT TIME ZONE timezone)::time >= quiet_start OR (now() AT TIME ZONE timezone)::time <= quiet_end END
    FROM notification_prefs WHERE user_id = p_user), false);
$$;

CREATE OR REPLACE FUNCTION public.like_send_reminders() RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; total int := 0; n int; kind text;
BEGIN
  FOR r IN
    SELECT i.id, i.brand_id, i.title, i.due_at, i.current_version_id, b.slug, coalesce(s.remind_before, true) rb, coalesce(s.remind_on_day, true) rd, coalesce(s.remind_late, true) rl, a.user_id
    FROM like_items i
    JOIN brands b ON b.id = i.brand_id
    LEFT JOIN like_settings s ON s.brand_id = i.brand_id
    JOIN like_approvers a ON a.brand_id = i.brand_id AND a.role = 'aprovador'
    WHERE i.status IN ('aguardando','em_revisao','nova_versao') AND i.due_at IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM like_decisions d WHERE d.item_id = i.id AND d.version_id = i.current_version_id AND d.decided_by = a.user_id AND d.decision <> 'undone')
  LOOP
    kind := CASE
      WHEN r.due_at::date = current_date + 1 AND r.rb THEN 'antes'
      WHEN r.due_at::date = current_date AND r.rd THEN 'no_dia'
      WHEN r.due_at < now() AND r.rl THEN 'atrasado' END;
    CONTINUE WHEN kind IS NULL OR public.like_in_quiet(r.user_id);
    -- dedupe por pessoa e dia: nunca mais de um lembrete por dia (A4)
    n := public.like_notify(ARRAY[r.user_id], r.brand_id, 'like.lembrete',
      CASE kind WHEN 'antes' THEN 'Amanhã vence a aprovação' WHEN 'no_dia' THEN 'Hoje vence a aprovação' ELSE 'Aprovação atrasada' END,
      r.title, '/like/' || r.slug, 'lembrete:' || current_date, jsonb_build_object('item_id', r.id, 'kind', kind));
    total := total + n;
  END LOOP;
  -- Rodadas vencidas: avisa a equipe uma vez por rodada.
  FOR r IN SELECT rd.id, rd.brand_id, rd.title, b.slug FROM like_rounds rd JOIN brands b ON b.id = rd.brand_id WHERE rd.status = 'aberta' AND rd.due_at < now() LOOP
    UPDATE like_rounds SET status = 'vencida', updated_at = now() WHERE id = r.id;
    PERFORM public.like_notify((SELECT coalesce(array_agg(DISTINCT created_by), '{}') FROM like_items WHERE round_id = r.id), r.brand_id, 'like.rodada_vencida',
      'Rodada vencida: ' || r.title, 'O prazo de decisão passou.', '/like/' || r.slug || '/rodada/' || r.id, 'vencida:' || r.id);
  END LOOP;
  RETURN total;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('like-reminders') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'like-reminders');
    PERFORM cron.schedule('like-reminders', '5 * * * *', 'SELECT public.like_send_reminders()');
  END IF;
END $$;

-- ---------- Links externos ----------
CREATE OR REPLACE FUNCTION public.like_token_hash(p_token text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT encode(digest(p_token, 'sha256'), 'hex') $$;

CREATE OR REPLACE FUNCTION public.like_link_create(p_brand uuid, p_round uuid, p_item uuid, p_comment boolean, p_decide boolean, p_days int DEFAULT 7, p_email text DEFAULT NULL, p_label text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE token text; link_id uuid;
BEGIN
  IF NOT public.is_agency_for_brand(p_brand) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  IF NOT coalesce((SELECT allow_share_links FROM like_settings WHERE brand_id = p_brand), false) THEN RAISE EXCEPTION 'Links externos estão desligados para este cliente.'; END IF;
  token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO like_share_links (brand_id, round_id, item_id, token_hash, can_view, can_comment, can_decide, expires_at, email, label)
  VALUES (p_brand, p_round, p_item, public.like_token_hash(token), true, p_comment, p_decide, now() + make_interval(days => greatest(1, least(p_days, 60))), nullif(lower(trim(p_email)), ''), p_label)
  RETURNING id INTO link_id;
  RETURN jsonb_build_object('id', link_id, 'token', token); -- o token só aparece aqui, uma vez
END $$;

CREATE OR REPLACE FUNCTION public.like_link_revoke(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE like_share_links SET revoked_at = now() WHERE id = p_id AND public.is_agency_for_brand(brand_id);
END $$;

-- Valida o token. Revogado ou expirado não devolve nada além do motivo (A2).
CREATE OR REPLACE FUNCTION public.like_link_check(p_token text) RETURNS like_share_links LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l like_share_links;
BEGIN
  SELECT * INTO l FROM like_share_links WHERE token_hash = public.like_token_hash(p_token);
  IF l.id IS NULL THEN RAISE EXCEPTION 'link_invalido'; END IF;
  IF l.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'link_revogado'; END IF;
  IF l.expires_at < now() THEN RAISE EXCEPTION 'link_expirado'; END IF;
  IF l.failed_attempts >= 10 THEN RAISE EXCEPTION 'link_bloqueado'; END IF;
  RETURN l;
END $$;

CREATE OR REPLACE FUNCTION public.like_link_open(p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l like_share_links; b brands;
BEGIN
  BEGIN l := public.like_link_check(p_token);
  EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('status', replace(SQLERRM, 'link_', '')); END;
  SELECT * INTO b FROM brands WHERE id = l.brand_id;
  UPDATE like_share_links SET uses = uses + 1, last_used_at = now() WHERE id = l.id;
  RETURN jsonb_build_object('status', 'ok', 'brand', b.name, 'can_comment', l.can_comment, 'can_decide', l.can_decide, 'needs_code', l.email IS NOT NULL, 'expires_at', l.expires_at,
    'items', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'kind', i.kind, 'status', i.status, 'publish_at', i.publish_at, 'preset_dimension', i.preset_dimension,
       'version', (SELECT to_jsonb(v) - 'created_by' FROM like_versions v WHERE v.id = i.current_version_id),
       'comments', (SELECT coalesce(jsonb_agg(jsonb_build_object('author_name', c.author_name, 'body', c.body, 'anchor', c.anchor, 'created_at', c.created_at) ORDER BY c.created_at), '[]') FROM like_comments c WHERE c.item_id = i.id AND NOT c.internal AND c.deleted_at IS NULL)
     ) ORDER BY i.order_index), '[]')
     FROM like_items i WHERE (i.id = l.item_id OR (l.item_id IS NULL AND i.round_id = l.round_id)) AND i.status NOT IN ('rascunho','cancelado')));
END $$;

-- Código de verificação para links restritos a um e-mail. Só a função de servidor
-- (service role) chama isto: ela recebe o código e manda por e-mail; o navegador nunca o vê.
CREATE OR REPLACE FUNCTION public.like_link_request_code(p_token text, p_email text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l like_share_links; code text;
BEGIN
  l := public.like_link_check(p_token);
  IF l.email IS NULL THEN RETURN NULL; END IF;
  IF lower(trim(p_email)) <> l.email THEN
    UPDATE like_share_links SET failed_attempts = failed_attempts + 1 WHERE id = l.id;
    RETURN NULL;
  END IF;
  IF (SELECT count(*) FROM like_link_codes WHERE link_id = l.id AND created_at > now() - interval '1 hour') >= 5 THEN RAISE EXCEPTION 'Muitas tentativas. Tente de novo em uma hora.'; END IF;
  code := lpad((floor(random() * 1000000))::int::text, 6, '0');
  INSERT INTO like_link_codes (link_id, email, code_hash, expires_at) VALUES (l.id, l.email, public.like_token_hash(code || l.id::text), now() + interval '15 minutes');
  RETURN code; -- só o hash fica guardado
END $$;

CREATE OR REPLACE FUNCTION public.like_link_guest_ok(l like_share_links, p_email text, p_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c like_link_codes;
BEGIN
  IF l.email IS NULL THEN RETURN true; END IF;
  IF lower(trim(p_email)) <> l.email THEN RETURN false; END IF;
  SELECT * INTO c FROM like_link_codes WHERE link_id = l.id AND expires_at > now() ORDER BY created_at DESC LIMIT 1;
  IF c.id IS NULL OR c.attempts >= 5 THEN RETURN false; END IF;
  IF c.code_hash <> public.like_token_hash(coalesce(p_code, '') || l.id::text) THEN
    UPDATE like_link_codes SET attempts = attempts + 1 WHERE id = c.id;
    UPDATE like_share_links SET failed_attempts = failed_attempts + 1 WHERE id = l.id;
    RETURN false;
  END IF;
  UPDATE like_link_codes SET verified_at = coalesce(verified_at, now()) WHERE id = c.id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.like_guest_comment(p_token text, p_name text, p_email text, p_code text, p_item uuid, p_body text, p_anchor jsonb DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l like_share_links; i like_items; cid uuid;
BEGIN
  l := public.like_link_check(p_token);
  IF NOT l.can_comment THEN RAISE EXCEPTION 'Este link não permite comentar.'; END IF;
  IF length(trim(coalesce(p_name, ''))) < 2 OR p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Informe seu nome e e-mail.'; END IF;
  IF NOT public.like_link_guest_ok(l, p_email, p_code) THEN RAISE EXCEPTION 'Código inválido.'; END IF;
  SELECT * INTO i FROM like_items WHERE id = p_item AND (id = l.item_id OR (l.item_id IS NULL AND round_id = l.round_id));
  IF i.id IS NULL THEN RAISE EXCEPTION 'Material fora deste link.'; END IF;
  INSERT INTO like_comments (item_id, brand_id, version_id, author_id, author_name, author_kind, body, anchor, guest_email)
  VALUES (i.id, i.brand_id, i.current_version_id, NULL, trim(p_name), 'guest', trim(p_body), p_anchor, lower(trim(p_email))) RETURNING id INTO cid;
  RETURN cid;
END $$;

-- Decisão por convidado: o link com permissão de decidir vale como aprovador.
CREATE OR REPLACE FUNCTION public.like_guest_decide(p_token text, p_name text, p_email text, p_code text, p_item uuid, p_decision text, p_note text DEFAULT NULL, p_phrases text[] DEFAULT '{}')
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l like_share_links; i like_items; dec_id uuid;
BEGIN
  l := public.like_link_check(p_token);
  IF NOT l.can_decide THEN RAISE EXCEPTION 'Este link não permite decidir.'; END IF;
  IF length(trim(coalesce(p_name, ''))) < 2 OR p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Informe seu nome e e-mail.'; END IF;
  IF NOT public.like_link_guest_ok(l, p_email, p_code) THEN RAISE EXCEPTION 'Código inválido.'; END IF;
  SELECT * INTO i FROM like_items WHERE id = p_item AND (id = l.item_id OR (l.item_id IS NULL AND round_id = l.round_id)) FOR UPDATE;
  IF i.id IS NULL THEN RAISE EXCEPTION 'Material fora deste link.'; END IF;
  IF p_decision NOT IN ('approved','changes_requested','rejected') THEN RAISE EXCEPTION 'Decisão inválida.'; END IF;
  IF i.status NOT IN ('aguardando','em_revisao','nova_versao') THEN
    IF i.status = 'aprovado' AND p_decision = 'approved' THEN RETURN i.status; END IF;
    RAISE EXCEPTION 'Este material não está aguardando decisão.';
  END IF;
  IF p_decision <> 'approved' AND coalesce(trim(p_note), '') = '' AND coalesce(array_length(p_phrases, 1), 0) = 0 THEN RAISE EXCEPTION 'Diga o que ajustar.'; END IF;
  INSERT INTO like_decisions (item_id, brand_id, version_id, decision, decided_by, decider_name, decider_kind, note, phrases, via, guest_email)
  VALUES (i.id, i.brand_id, i.current_version_id, p_decision, NULL, trim(p_name), 'guest', p_note, p_phrases, 'like', lower(trim(p_email))) RETURNING id INTO dec_id;
  INSERT INTO like_activity (brand_id, item_id, round_id, actor_name, event, payload) VALUES (i.brand_id, i.id, i.round_id, trim(p_name) || ' (convidado)', 'decidido', jsonb_build_object('decision', p_decision, 'decision_id', dec_id, 'guest_email', lower(trim(p_email))));
  IF p_decision = 'approved' THEN
    PERFORM public.like_apply_approval(i.id, i.current_version_id);
  ELSIF p_decision = 'changes_requested' THEN
    UPDATE like_items SET status = 'ajustes', decided_at = now(), updated_at = now() WHERE id = i.id;
    IF i.task_id IS NOT NULL THEN UPDATE workspace_tasks SET status = 'Ajuste', updated_at = now() WHERE id = i.task_id; END IF;
  ELSE
    UPDATE like_items SET status = 'reprovado', decided_at = now(), updated_at = now() WHERE id = i.id;
    IF i.task_id IS NOT NULL THEN UPDATE workspace_tasks SET status = 'Ajuste', updated_at = now() WHERE id = i.task_id; END IF;
  END IF;
  RETURN (SELECT status FROM like_items WHERE id = i.id);
END $$;

REVOKE ALL ON FUNCTION public.like_link_request_code(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.like_link_request_code(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.like_link_open(text), public.like_guest_comment(text, text, text, text, uuid, text, jsonb), public.like_guest_decide(text, text, text, text, uuid, text, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.like_link_open(text), public.like_guest_comment(text, text, text, text, uuid, text, jsonb), public.like_guest_decide(text, text, text, text, uuid, text, text, text[]) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.like_link_check(text), public.like_link_guest_ok(like_share_links, text, text), public.like_send_reminders(), public.like_notify(uuid[], uuid, text, text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.like_link_create(uuid, uuid, uuid, boolean, boolean, int, text, text), public.like_link_revoke(uuid) TO authenticated;


-- >>>>>>>>>> 20260929170000_echo_search.sql >>>>>>>>>>
-- ===========================================================================
-- Echo · busca global (página 24)
-- Índices de texto em português e echo_search(), que roda como SECURITY INVOKER:
-- a RLS de cada tabela vale, então o cliente só encontra o que pode ver (A2).
-- Tarefas internas e comentários internos nunca entram para o cliente.
-- ===========================================================================

CREATE INDEX IF NOT EXISTS brands_fts ON public.brands USING gin (to_tsvector('portuguese', coalesce(name, '') || ' ' || coalesce(segment, '')));
CREATE INDEX IF NOT EXISTS workspace_tasks_fts ON public.workspace_tasks USING gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(note, '')));
CREATE INDEX IF NOT EXISTS workspace_work_orders_fts ON public.workspace_work_orders USING gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(description, '')));
CREATE INDEX IF NOT EXISTS workspace_fronts_fts ON public.workspace_fronts USING gin (to_tsvector('portuguese', coalesce(name, '')));
CREATE INDEX IF NOT EXISTS biblioteca_ideias_fts ON public.biblioteca_ideias USING gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(description, '')));
CREATE INDEX IF NOT EXISTS conteudos_fts ON public.conteudos USING gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(legenda, '')));
CREATE INDEX IF NOT EXISTS espaco360_campaigns_fts ON public.espaco360_campaigns USING gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(description, '')));
CREATE INDEX IF NOT EXISTS solicitacoes_fts ON public.solicitacoes USING gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(description, '')));
CREATE INDEX IF NOT EXISTS like_items_fts ON public.like_items USING gin (to_tsvector('portuguese', coalesce(title, '')));
CREATE INDEX IF NOT EXISTS brand_home_sections_fts ON public.brand_home_sections USING gin (to_tsvector('portuguese', coalesce(title, '')));
CREATE INDEX IF NOT EXISTS profiles_fts ON public.profiles USING gin (to_tsvector('simple', coalesce(display_name, '') || ' ' || coalesce(job_title, '')));

CREATE OR REPLACE FUNCTION public.echo_search(p_q text, p_limit int DEFAULT 40)
RETURNS TABLE (kind text, id uuid, title text, sub text, brand_slug text, href text, at timestamptz, rank real)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH q AS (SELECT websearch_to_tsquery('portuguese', p_q) AS pt, websearch_to_tsquery('simple', p_q) AS sq,
                    coalesce(public.is_agency_org((SELECT organization_id FROM public.profiles WHERE id = auth.uid())), false) AS team)
  SELECT * FROM (
    SELECT 'cliente', b.id, b.name, b.segment, b.slug, CASE WHEN q.team THEN '/clientes/' || b.slug ELSE '/e360/' || b.slug END, b.updated_at,
           ts_rank(to_tsvector('portuguese', coalesce(b.name, '') || ' ' || coalesce(b.segment, '')), q.pt) + CASE WHEN b.name ILIKE p_q || '%' THEN 1 ELSE 0 END
    FROM brands b, q WHERE to_tsvector('portuguese', coalesce(b.name, '') || ' ' || coalesce(b.segment, '')) @@ q.pt OR b.name ILIKE '%' || p_q || '%'
    UNION ALL
    -- Tarefas: só a equipe (são internas)
    SELECT 'tarefa', t.id, t.title, coalesce(b.name, '') || coalesce(' · ' || t.status, ''), b.slug, '/workspace/cliente/' || b.slug, t.updated_at,
           ts_rank(to_tsvector('portuguese', coalesce(t.title, '') || ' ' || coalesce(t.note, '')), q.pt)
    FROM workspace_tasks t JOIN brands b ON b.id = t.brand_id, q WHERE q.team AND to_tsvector('portuguese', coalesce(t.title, '') || ' ' || coalesce(t.note, '')) @@ q.pt
    UNION ALL
    SELECT 'entrega', o.id, o.title, b.name, b.slug, '/workspace/cliente/' || b.slug, o.updated_at, ts_rank(to_tsvector('portuguese', coalesce(o.title, '') || ' ' || coalesce(o.description, '')), q.pt)
    FROM workspace_work_orders o JOIN brands b ON b.id = o.brand_id, q WHERE q.team AND to_tsvector('portuguese', coalesce(o.title, '') || ' ' || coalesce(o.description, '')) @@ q.pt
    UNION ALL
    SELECT 'frente', f.id, f.name, b.name, b.slug, '/workspace/controle', f.updated_at, ts_rank(to_tsvector('portuguese', coalesce(f.name, '')), q.pt)
    FROM workspace_fronts f JOIN brands b ON b.id = f.brand_id, q WHERE q.team AND to_tsvector('portuguese', coalesce(f.name, '')) @@ q.pt
    UNION ALL
    SELECT 'ideia', i.id, i.title, b.name, b.slug, '/b/' || b.slug || '/biblioteca', i.updated_at, ts_rank(to_tsvector('portuguese', coalesce(i.title, '') || ' ' || coalesce(i.description, '')), q.pt)
    FROM biblioteca_ideias i JOIN brands b ON b.id = i.brand_id, q WHERE to_tsvector('portuguese', coalesce(i.title, '') || ' ' || coalesce(i.description, '')) @@ q.pt
    UNION ALL
    SELECT 'conteudo', c.id, c.title, b.name || coalesce(' · ' || c.formato, ''), b.slug, '/b/' || b.slug || '/biblioteca', c.updated_at, ts_rank(to_tsvector('portuguese', coalesce(c.title, '') || ' ' || coalesce(c.legenda, '')), q.pt)
    FROM conteudos c JOIN brands b ON b.id = c.brand_id, q WHERE to_tsvector('portuguese', coalesce(c.title, '') || ' ' || coalesce(c.legenda, '')) @@ q.pt
    UNION ALL
    SELECT 'campanha', c.id, c.title, b.name, b.slug, '/e360/' || b.slug || '/campanha/' || c.id, c.updated_at, ts_rank(to_tsvector('portuguese', coalesce(c.title, '') || ' ' || coalesce(c.description, '')), q.pt)
    FROM espaco360_campaigns c JOIN brands b ON b.id = c.brand_id, q WHERE to_tsvector('portuguese', coalesce(c.title, '') || ' ' || coalesce(c.description, '')) @@ q.pt
    UNION ALL
    SELECT 'solicitacao', s.id, s.title, b.name || coalesce(' · ' || s.status, ''), b.slug, '/e360/' || b.slug, s.updated_at, ts_rank(to_tsvector('portuguese', coalesce(s.title, '') || ' ' || coalesce(s.description, '')), q.pt)
    FROM solicitacoes s JOIN brands b ON b.id = s.brand_id, q WHERE to_tsvector('portuguese', coalesce(s.title, '') || ' ' || coalesce(s.description, '')) @@ q.pt
    UNION ALL
    -- Materiais do Like: a RLS já esconde rascunhos do cliente; reforçamos aqui.
    SELECT 'material', l.id, l.title, b.name || ' · ' || l.status, b.slug, '/like/' || b.slug || '/m/' || l.id, l.updated_at,
           ts_rank(to_tsvector('portuguese', coalesce(l.title, '')), q.pt) + CASE WHEN l.title ILIKE '%' || p_q || '%' THEN .5 ELSE 0 END
    FROM like_items l JOIN brands b ON b.id = l.brand_id, q WHERE (q.team OR l.status <> 'rascunho') AND (to_tsvector('portuguese', coalesce(l.title, '')) @@ q.pt OR l.title ILIKE '%' || p_q || '%')
    UNION ALL
    SELECT 'secao', h.id, h.title, b.name || ' · Plano', b.slug, '/b/' || b.slug || '/plano', h.updated_at, ts_rank(to_tsvector('portuguese', coalesce(h.title, '')), q.pt)
    FROM brand_home_sections h JOIN brands b ON b.id = h.brand_id, q WHERE to_tsvector('portuguese', coalesce(h.title, '')) @@ q.pt
    UNION ALL
    SELECT 'pessoa', p.id, coalesce(p.display_name, p.email), p.job_title, NULL, '/agencia/equipe', NULL::timestamptz, ts_rank(to_tsvector('simple', coalesce(p.display_name, '') || ' ' || coalesce(p.job_title, '')), q.sq)
    FROM profiles p, q WHERE q.team AND coalesce(p.active, true) AND (to_tsvector('simple', coalesce(p.display_name, '') || ' ' || coalesce(p.job_title, '')) @@ q.sq OR p.display_name ILIKE '%' || p_q || '%')
  ) r (kind, id, title, sub, brand_slug, href, at, rank)
  ORDER BY rank DESC, at DESC NULLS LAST
  LIMIT greatest(1, least(p_limit, 100));
$$;
GRANT EXECUTE ON FUNCTION public.echo_search(text, int) TO authenticated;


-- >>>>>>>>>> 20260929180000_echo_perf_indexes.sql >>>>>>>>>>
-- ===========================================================================
-- Echo · índices de desempenho (página 25, F5)
-- As listas mais usadas filtram por cliente (brand_id) e estado (status), e
-- ordenam por data. Todos são IF NOT EXISTS: rodar de novo não faz mal.
-- ===========================================================================
CREATE INDEX IF NOT EXISTS workspace_tasks_brand_status_idx ON public.workspace_tasks (brand_id, status);
CREATE INDEX IF NOT EXISTS workspace_tasks_due_idx ON public.workspace_tasks (due_date) WHERE status <> 'Concluído';
CREATE INDEX IF NOT EXISTS workspace_work_orders_brand_status_idx ON public.workspace_work_orders (brand_id, status);
CREATE INDEX IF NOT EXISTS workspace_fronts_brand_idx ON public.workspace_fronts (brand_id);
CREATE INDEX IF NOT EXISTS conteudos_brand_status_idx ON public.conteudos (brand_id, status);
CREATE INDEX IF NOT EXISTS biblioteca_ideias_brand_status_idx ON public.biblioteca_ideias (brand_id, status);
CREATE INDEX IF NOT EXISTS solicitacoes_brand_status_idx ON public.solicitacoes (brand_id, status);
CREATE INDEX IF NOT EXISTS espaco360_campaigns_brand_status_idx ON public.espaco360_campaigns (brand_id, status);
CREATE INDEX IF NOT EXISTS espaco360_calendar_events_brand_date_idx ON public.espaco360_calendar_events (brand_id, event_date);
CREATE INDEX IF NOT EXISTS like_rounds_brand_status_idx ON public.like_rounds (brand_id, status);
CREATE INDEX IF NOT EXISTS like_items_publish_idx ON public.like_items (brand_id, publish_at);
CREATE INDEX IF NOT EXISTS like_items_due_pending_idx ON public.like_items (due_at) WHERE status IN ('aguardando','em_revisao','nova_versao');
CREATE INDEX IF NOT EXISTS like_items_task_idx ON public.like_items (task_id) WHERE task_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS like_versions_item_idx ON public.like_versions (item_id, number);
CREATE INDEX IF NOT EXISTS like_decisions_brand_date_idx ON public.like_decisions (brand_id, created_at);
CREATE INDEX IF NOT EXISTS like_approvers_brand_idx ON public.like_approvers (brand_id, role);
CREATE INDEX IF NOT EXISTS like_share_links_brand_idx ON public.like_share_links (brand_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_pending_email_idx ON public.notifications (created_at) WHERE email_status = 'pendente';
