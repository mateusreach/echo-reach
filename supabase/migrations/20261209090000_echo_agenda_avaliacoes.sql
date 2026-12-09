-- ---------------------------------------------------------------------------
-- Echo · Agenda preventiva das avaliações internas
--
-- A equipe reserva a avaliação enquanto o material ainda está em produção. A reserva
-- fica ligada ao material original (workspace_tasks) e tem ciclo próprio
-- (ativo → realizado | cancelado), sem mudar o status da entrega.
--   · "Previsto" / "Pronto para avaliar" vêm do status real da tarefa (não são guardados).
--   · Quatro janelas por dia; horários, dias e capacidade são configurados pela direção.
--   · Toda mudança de data/janela fica no histórico (review_booking_events).
--   · Escrita só por funções (RPC) que conferem acesso no banco.
--   · Decidir (aprovar/pedir ajuste) exige permissão própria: organizar a agenda não basta.
-- ---------------------------------------------------------------------------

-- 1. Quem dirige e quem pode decidir -------------------------------------------------------
-- Direção: administradores da agência ou quem tem "avaliacoes.administrar".
-- Avaliador autorizado: "avaliacoes.aprovar" (ou direção).
CREATE OR REPLACE FUNCTION public.echo_is_review_director(p_user uuid DEFAULT auth.uid()) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_user IS NOT NULL AND public.has_permission('avaliacoes.administrar', p_user);
$$;
CREATE OR REPLACE FUNCTION public.echo_can_decide_review(p_user uuid DEFAULT auth.uid()) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_user IS NOT NULL AND (public.has_permission('avaliacoes.aprovar', p_user) OR public.has_permission('avaliacoes.administrar', p_user));
$$;
REVOKE ALL ON FUNCTION public.echo_is_review_director(uuid), public.echo_can_decide_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_is_review_director(uuid), public.echo_can_decide_review(uuid) TO authenticated;

-- Compatibilidade: quem já está configurado como avaliador de algum cliente continua podendo avaliar.
INSERT INTO public.user_permissions (user_id, organization_id, permission)
SELECT DISTINCT s.reviewer_id, p.organization_id, 'avaliacoes.aprovar'
FROM public.brand_workflow_settings s JOIN public.profiles p ON p.id = s.reviewer_id
WHERE s.reviewer_id IS NOT NULL AND NOT public.has_permission('avaliacoes.aprovar', s.reviewer_id);

-- 2. Configuração da agenda (por organização) ----------------------------------------------
CREATE TABLE public.review_agenda_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  -- Fuso do sistema (o mesmo usado na agenda e no Like); a direção pode mudar.
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  -- Dias com avaliação (0 = domingo … 6 = sábado).
  weekdays smallint[] NOT NULL DEFAULT '{1,2,3,4,5}' CHECK (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  default_reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Quatro janelas por dia. Horário e capacidade ficam vazios até a direção configurar
-- (nada de horário presumido): sem capacidade definida, a janela não tem limite.
CREATE TABLE public.review_windows (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key IN ('manha_inicio', 'manha_fim', 'tarde_inicio', 'tarde_fim')),
  label text NOT NULL CHECK (length(trim(label)) > 0),
  starts_at time,
  ends_at time,
  capacity integer CHECK (capacity IS NULL OR capacity BETWEEN 0 AND 50),
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, key),
  CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)
);

INSERT INTO public.review_agenda_settings (organization_id, updated_by)
SELECT id, NULL FROM public.organizations ON CONFLICT DO NOTHING;
INSERT INTO public.review_windows (organization_id, key, label)
SELECT o.id, w.key, w.label FROM public.organizations o
CROSS JOIN (VALUES ('manha_inicio', 'Início da manhã'), ('manha_fim', 'Final da manhã'), ('tarde_inicio', 'Início da tarde'), ('tarde_fim', 'Final da tarde')) AS w(key, label)
ON CONFLICT DO NOTHING;

CREATE FUNCTION public.echo_review_settings_validate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'Fuso horário inválido: %', NEW.timezone;
  END IF;
  IF NEW.default_reviewer_id IS NOT NULL AND NOT (
    public.echo_can_decide_review(NEW.default_reviewer_id)
    AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = NEW.default_reviewer_id AND p.organization_id = NEW.organization_id AND p.active IS DISTINCT FROM false)
  ) THEN RAISE EXCEPTION 'O avaliador padrão precisa ser da equipe e ter permissão para avaliar.'; END IF;
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END $$;
CREATE TRIGGER review_settings_validate BEFORE INSERT OR UPDATE ON public.review_agenda_settings
FOR EACH ROW EXECUTE FUNCTION public.echo_review_settings_validate();
CREATE TRIGGER review_windows_touch BEFORE UPDATE ON public.review_windows
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.review_agenda_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_windows ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.review_agenda_settings, public.review_windows TO authenticated;
GRANT ALL ON public.review_agenda_settings, public.review_windows TO service_role;
CREATE POLICY review_settings_read ON public.review_agenda_settings FOR SELECT TO authenticated USING (public.is_agency_org(organization_id));
CREATE POLICY review_settings_write ON public.review_agenda_settings FOR INSERT TO authenticated WITH CHECK (public.is_agency_org(organization_id) AND public.echo_is_review_director());
CREATE POLICY review_settings_update ON public.review_agenda_settings FOR UPDATE TO authenticated
  USING (public.is_agency_org(organization_id) AND public.echo_is_review_director()) WITH CHECK (public.is_agency_org(organization_id) AND public.echo_is_review_director());
CREATE POLICY review_windows_read ON public.review_windows FOR SELECT TO authenticated USING (public.is_agency_org(organization_id));
CREATE POLICY review_windows_write ON public.review_windows FOR INSERT TO authenticated WITH CHECK (public.is_agency_org(organization_id) AND public.echo_is_review_director());
CREATE POLICY review_windows_update ON public.review_windows FOR UPDATE TO authenticated
  USING (public.is_agency_org(organization_id) AND public.echo_is_review_director()) WITH CHECK (public.is_agency_org(organization_id) AND public.echo_is_review_director());

-- 3. Reservas e histórico -------------------------------------------------------------------
CREATE TABLE public.review_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  -- O material original: a reserva nunca cria outra tarefa nem outro card.
  task_id uuid NOT NULL REFERENCES public.workspace_tasks(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'outro' CHECK (stage IN ('arte', 'video', 'briefing', 'roteiro', 'legenda', 'pauta', 'outro')),
  -- Rodada de avaliação do material (1ª, 2ª depois de ajustes…).
  round integer NOT NULL DEFAULT 1 CHECK (round >= 1),
  review_date date NOT NULL,
  window_key text NOT NULL CHECK (window_key IN ('manha_inicio', 'manha_fim', 'tarde_inicio', 'tarde_fim')),
  position integer NOT NULL DEFAULT 0,
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text,
  state text NOT NULL DEFAULT 'ativo' CHECK (state IN ('ativo', 'realizado', 'cancelado')),
  outcome text CHECK (outcome IN ('aprovado', 'ajuste')),
  review_id uuid REFERENCES public.workspace_reviews(id) ON DELETE SET NULL,
  -- Quando o material entrou em "Avaliação interna" com esta reserva ativa (limpo se sair antes da decisão).
  ready_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  cancel_reason text,
  CHECK ((state = 'realizado') = (outcome IS NOT NULL)),
  CHECK ((state = 'ativo') = (closed_at IS NULL))
);
-- Um único agendamento ativo por material (logo, por material, etapa e rodada), mesmo com cliques simultâneos.
CREATE UNIQUE INDEX review_bookings_one_active ON public.review_bookings(task_id) WHERE state = 'ativo';
CREATE UNIQUE INDEX review_bookings_round ON public.review_bookings(task_id, stage, round) WHERE state = 'ativo';
CREATE INDEX review_bookings_slot ON public.review_bookings(organization_id, review_date, window_key, position) WHERE state = 'ativo';
CREATE INDEX review_bookings_task ON public.review_bookings(task_id, created_at);
CREATE TRIGGER review_bookings_touch BEFORE UPDATE ON public.review_bookings
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.review_booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.review_bookings(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('agendado', 'reagendado', 'cancelado', 'pronto', 'saiu_pronto', 'avaliado', 'avaliador', 'observacao')),
  from_date date,
  from_window text,
  to_date date,
  to_window text,
  detail text,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX review_booking_events_booking ON public.review_booking_events(booking_id, created_at);

ALTER TABLE public.review_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_booking_events ENABLE ROW LEVEL SECURITY;
-- Só leitura direta; toda escrita passa pelas funções abaixo (validação no banco).
GRANT SELECT ON public.review_bookings, public.review_booking_events TO authenticated;
GRANT ALL ON public.review_bookings, public.review_booking_events TO service_role;
CREATE POLICY review_bookings_read ON public.review_bookings FOR SELECT TO authenticated USING (public.is_agency_for_brand(brand_id));
CREATE POLICY review_booking_events_read ON public.review_booking_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.review_bookings b WHERE b.id = booking_id AND public.is_agency_for_brand(b.brand_id)));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.review_bookings;
  END IF;
END $$;

-- 4. Regras auxiliares ------------------------------------------------------------------------
-- Etapa sugerida a partir do nome da tarefa e do tipo de material (a pessoa pode trocar).
CREATE FUNCTION public.echo_review_stage_of(p_title text, p_material text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN lower(coalesce(p_title, '')) ~ 'roteiro' THEN 'roteiro'
    WHEN lower(coalesce(p_title, '')) ~ 'briefing' THEN 'briefing'
    WHEN lower(coalesce(p_title, '')) ~ 'legenda' THEN 'legenda'
    WHEN lower(coalesce(p_title, '')) ~ 'pauta|documento de conte' OR lower(coalesce(p_title, '')) ~ '^conte[uú]do$' THEN 'pauta'
    WHEN lower(coalesce(p_title, '')) ~ 'v[ií]deo|reels|edi[cç][aã]o' OR p_material = 'video' THEN 'video'
    WHEN lower(coalesce(p_title, '')) ~ 'arte|carross|post|pe[cç]a|apresenta' OR p_material IN ('carrossel', 'post', 'peca', 'stories') THEN 'arte'
    ELSE 'outro' END;
$$;

CREATE FUNCTION public.echo_review_today(p_org uuid) RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (now() AT TIME ZONE coalesce((SELECT timezone FROM review_agenda_settings WHERE organization_id = p_org), 'America/Sao_Paulo'))::date;
$$;

-- Data e janela válidas: não passou, dia disponível e janela ativa.
CREATE FUNCTION public.echo_review_check_slot(p_org uuid, p_date date, p_window text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE days smallint[];
BEGIN
  IF p_date IS NULL OR p_window IS NULL THEN RAISE EXCEPTION 'Escolha a data e a janela.'; END IF;
  IF p_window NOT IN ('manha_inicio', 'manha_fim', 'tarde_inicio', 'tarde_fim') THEN RAISE EXCEPTION 'Janela inválida.'; END IF;
  IF p_date < public.echo_review_today(p_org) THEN RAISE EXCEPTION 'Escolha hoje ou uma data futura.'; END IF;
  SELECT weekdays INTO days FROM review_agenda_settings WHERE organization_id = p_org;
  IF days IS NOT NULL AND NOT (extract(dow FROM p_date)::smallint = ANY (days)) THEN
    RAISE EXCEPTION 'Não há avaliações neste dia da semana. Escolha outro dia.';
  END IF;
  IF EXISTS (SELECT 1 FROM review_windows WHERE organization_id = p_org AND key = p_window AND NOT active) THEN
    RAISE EXCEPTION 'Esta janela está desativada. Escolha outra.';
  END IF;
END $$;

-- Avaliador: da mesma agência, ativo e com permissão para decidir.
CREATE FUNCTION public.echo_review_check_reviewer(p_org uuid, p_reviewer uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_reviewer IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id = p.id AND r.role IN ('agency_admin', 'agency_member')
    WHERE p.id = p_reviewer AND p.organization_id = p_org AND p.active IS DISTINCT FROM false
  ) OR NOT public.echo_can_decide_review(p_reviewer) THEN
    RAISE EXCEPTION 'Escolha um avaliador da equipe com permissão para avaliar.';
  END IF;
END $$;

-- Avaliador padrão, sem nome fixo: o avaliador configurado para o cliente; senão o padrão da agenda;
-- senão a direção pelo cadastro (permissão "avaliacoes.administrar" e, depois, administrador da agência).
CREATE FUNCTION public.echo_review_default_reviewer(p_brand uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE org uuid; r uuid;
BEGIN
  SELECT organization_id INTO org FROM brands WHERE id = p_brand;
  SELECT s.reviewer_id INTO r FROM brand_workflow_settings s WHERE s.brand_id = p_brand AND s.reviewer_id IS NOT NULL AND public.echo_can_decide_review(s.reviewer_id);
  IF r IS NOT NULL THEN RETURN r; END IF;
  SELECT s.default_reviewer_id INTO r FROM review_agenda_settings s WHERE s.organization_id = org AND s.default_reviewer_id IS NOT NULL AND public.echo_can_decide_review(s.default_reviewer_id);
  IF r IS NOT NULL THEN RETURN r; END IF;
  SELECT p.id INTO r FROM profiles p
  WHERE p.organization_id = org AND p.active IS DISTINCT FROM false
    AND EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = p.id AND ur.role IN ('agency_admin', 'agency_member'))
    AND public.echo_is_review_director(p.id)
  ORDER BY EXISTS (SELECT 1 FROM user_permissions up WHERE up.user_id = p.id AND up.permission = 'avaliacoes.administrar') DESC, p.created_at
  LIMIT 1;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.echo_review_default_reviewer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_review_default_reviewer(uuid) TO authenticated;

-- Coloca a reserva na fila da janela (antes de p_before, ou no fim) e renumera.
-- O bloqueio por janela serializa reordenações simultâneas.
CREATE FUNCTION public.echo_review_place(p_booking uuid, p_before uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b review_bookings%ROWTYPE; ids uuid[]; at integer;
BEGIN
  SELECT * INTO b FROM review_bookings WHERE id = p_booking;
  PERFORM pg_advisory_xact_lock(hashtext(b.organization_id::text || ':' || b.review_date::text || ':' || b.window_key));
  SELECT coalesce(array_agg(id ORDER BY position, created_at), '{}') INTO ids FROM review_bookings
  WHERE organization_id = b.organization_id AND review_date = b.review_date AND window_key = b.window_key AND state = 'ativo' AND id <> b.id;
  at := CASE WHEN p_before IS NULL THEN NULL ELSE array_position(ids, p_before) END;
  IF at IS NULL THEN ids := ids || b.id; ELSE ids := ids[1:at - 1] || b.id || ids[at:]; END IF;
  UPDATE review_bookings r SET position = x.ord - 1
  FROM unnest(ids) WITH ORDINALITY AS x(id, ord)
  WHERE r.id = x.id AND r.position IS DISTINCT FROM (x.ord - 1)::integer;
END $$;

CREATE FUNCTION public.echo_review_notify(p_booking uuid, p_title text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b review_bookings%ROWTYPE; task_title text;
BEGIN
  SELECT * INTO b FROM review_bookings WHERE id = p_booking;
  IF b.reviewer_id IS NULL OR b.reviewer_id IS NOT DISTINCT FROM auth.uid() THEN RETURN; END IF;
  SELECT title INTO task_title FROM workspace_tasks WHERE id = b.task_id;
  INSERT INTO notifications(user_id, brand_id, kind, title, body, link)
  VALUES (b.reviewer_id, b.brand_id, 'workspace.agenda_avaliacao', p_title, task_title, '/workspace/avaliacoes');
END $$;

REVOKE ALL ON FUNCTION public.echo_review_stage_of(text, text), public.echo_review_today(uuid), public.echo_review_check_slot(uuid, date, text),
  public.echo_review_check_reviewer(uuid, uuid), public.echo_review_place(uuid, uuid), public.echo_review_notify(uuid, text) FROM PUBLIC, anon, authenticated;

-- 5. Ações da agenda (RPC) --------------------------------------------------------------------
-- Agendar: o material segue no status em que está. Se já está em avaliação interna, entra como pronto.
CREATE FUNCTION public.echo_review_book(p_task uuid, p_date date, p_window text, p_reviewer uuid DEFAULT NULL, p_note text DEFAULT NULL, p_stage text DEFAULT NULL, p_before uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t workspace_tasks%ROWTYPE; org uuid; rid uuid; bid uuid; rnd integer; st text;
BEGIN
  SELECT * INTO t FROM workspace_tasks WHERE id = p_task FOR UPDATE;
  IF t.id IS NULL OR NOT public.is_agency_for_brand(t.brand_id) THEN RAISE EXCEPTION 'Sem acesso a este material.'; END IF;
  IF t.status IN ('Concluído', 'Avaliação externa') THEN RAISE EXCEPTION 'Este material já passou da avaliação interna (%).', t.status; END IF;
  SELECT organization_id INTO org FROM brands WHERE id = t.brand_id;
  PERFORM public.echo_review_check_slot(org, p_date, p_window);
  IF EXISTS (SELECT 1 FROM review_bookings WHERE task_id = t.id AND state = 'ativo') THEN
    RAISE EXCEPTION 'Este material já tem uma avaliação agendada. Reagende a reserva existente.' USING ERRCODE = '23505';
  END IF;
  rid := coalesce(p_reviewer, public.echo_review_default_reviewer(t.brand_id));
  PERFORM public.echo_review_check_reviewer(org, rid);
  st := coalesce(nullif(trim(p_stage), ''), public.echo_review_stage_of(t.title, t.material_type));
  -- Rodada = decisões internas já registradas + 1 (preserva as anteriores).
  SELECT count(*) + 1 INTO rnd FROM workspace_reviews WHERE task_id = t.id AND scope = 'interna';
  INSERT INTO review_bookings(organization_id, brand_id, task_id, stage, round, review_date, window_key, position, reviewer_id, note, ready_at)
  VALUES (org, t.brand_id, t.id, st, rnd, p_date, p_window, 2147483647, rid, nullif(trim(p_note), ''), CASE WHEN t.status = 'Avaliação interna' THEN now() END)
  RETURNING id INTO bid;
  PERFORM public.echo_review_place(bid, p_before);
  INSERT INTO review_booking_events(booking_id, kind, to_date, to_window, detail) VALUES (bid, 'agendado', p_date, p_window, nullif(trim(p_note), ''));
  RETURN bid;
END $$;

-- Reagendar (outro dia/janela) e/ou reposicionar na fila. Reagendar fica no histórico.
CREATE FUNCTION public.echo_review_move(p_booking uuid, p_date date, p_window text, p_before uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b review_bookings%ROWTYPE;
BEGIN
  SELECT * INTO b FROM review_bookings WHERE id = p_booking FOR UPDATE;
  IF b.id IS NULL OR NOT public.is_agency_for_brand(b.brand_id) THEN RAISE EXCEPTION 'Sem acesso a esta reserva.'; END IF;
  IF b.state <> 'ativo' THEN RAISE EXCEPTION 'Esta reserva já foi %. Atualize a agenda.', b.state; END IF;
  IF p_before = b.id THEN RETURN; END IF;
  IF p_date IS DISTINCT FROM b.review_date OR p_window IS DISTINCT FROM b.window_key THEN
    PERFORM public.echo_review_check_slot(b.organization_id, p_date, p_window);
    UPDATE review_bookings SET review_date = p_date, window_key = p_window, position = 2147483647 WHERE id = b.id;
    INSERT INTO review_booking_events(booking_id, kind, from_date, from_window, to_date, to_window)
    VALUES (b.id, 'reagendado', b.review_date, b.window_key, p_date, p_window);
    PERFORM public.echo_review_notify(b.id, 'Avaliação reagendada');
  END IF;
  PERFORM public.echo_review_place(b.id, p_before);
END $$;

-- Cancelar a reserva: libera a capacidade e não toca no material.
CREATE FUNCTION public.echo_review_cancel(p_booking uuid, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b review_bookings%ROWTYPE;
BEGIN
  SELECT * INTO b FROM review_bookings WHERE id = p_booking FOR UPDATE;
  IF b.id IS NULL OR NOT public.is_agency_for_brand(b.brand_id) THEN RAISE EXCEPTION 'Sem acesso a esta reserva.'; END IF;
  IF b.state <> 'ativo' THEN RAISE EXCEPTION 'Esta reserva já foi %. Atualize a agenda.', b.state; END IF;
  UPDATE review_bookings SET state = 'cancelado', closed_at = now(), closed_by = auth.uid(), cancel_reason = nullif(trim(p_reason), '') WHERE id = b.id;
  INSERT INTO review_booking_events(booking_id, kind, from_date, from_window, detail) VALUES (b.id, 'cancelado', b.review_date, b.window_key, nullif(trim(p_reason), ''));
  PERFORM public.echo_review_notify(b.id, 'Avaliação cancelada');
END $$;

-- Trocar avaliador e/ou observação da reserva.
CREATE FUNCTION public.echo_review_update(p_booking uuid, p_reviewer uuid, p_note text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b review_bookings%ROWTYPE;
BEGIN
  SELECT * INTO b FROM review_bookings WHERE id = p_booking FOR UPDATE;
  IF b.id IS NULL OR NOT public.is_agency_for_brand(b.brand_id) THEN RAISE EXCEPTION 'Sem acesso a esta reserva.'; END IF;
  IF b.state <> 'ativo' THEN RAISE EXCEPTION 'Esta reserva já foi %. Atualize a agenda.', b.state; END IF;
  IF p_reviewer IS DISTINCT FROM b.reviewer_id THEN
    PERFORM public.echo_review_check_reviewer(b.organization_id, p_reviewer);
    UPDATE review_bookings SET reviewer_id = p_reviewer WHERE id = b.id;
    INSERT INTO review_booking_events(booking_id, kind, detail) VALUES (b.id, 'avaliador', (SELECT coalesce(display_name, email) FROM profiles WHERE id = p_reviewer));
    PERFORM public.echo_review_notify(b.id, 'Avaliação agendada com você');
  END IF;
  IF nullif(trim(p_note), '') IS DISTINCT FROM b.note THEN
    UPDATE review_bookings SET note = nullif(trim(p_note), '') WHERE id = b.id;
    INSERT INTO review_booking_events(booking_id, kind, detail) VALUES (b.id, 'observacao', nullif(trim(p_note), ''));
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.echo_review_book(uuid, date, text, uuid, text, text, uuid), public.echo_review_move(uuid, date, text, uuid),
  public.echo_review_cancel(uuid, text), public.echo_review_update(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_review_book(uuid, date, text, uuid, text, text, uuid), public.echo_review_move(uuid, date, text, uuid),
  public.echo_review_cancel(uuid, text), public.echo_review_update(uuid, uuid, text) TO authenticated;

-- 6. Sincronização com o material original --------------------------------------------------
-- Entrou em "Avaliação interna": a mesma reserva vira "pronta" (data, janela e posição preservadas)
-- e, sem avaliador na tarefa, o avaliador da reserva assume.
CREATE FUNCTION public.echo_review_booking_reviewer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'Avaliação interna' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.review_owner_id IS NULL THEN
    SELECT reviewer_id INTO NEW.review_owner_id FROM review_bookings WHERE task_id = NEW.id AND state = 'ativo';
  END IF;
  RETURN NEW;
END $$;
-- O nome garante que roda antes de "task_defaults" (que valida o avaliador).
CREATE TRIGGER task_booking_reviewer BEFORE UPDATE OF status ON public.workspace_tasks
FOR EACH ROW EXECUTE FUNCTION public.echo_review_booking_reviewer();

CREATE FUNCTION public.echo_review_booking_sync() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bid uuid;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF NEW.status = 'Avaliação interna' THEN
    UPDATE review_bookings SET ready_at = now() WHERE task_id = NEW.id AND state = 'ativo' RETURNING id INTO bid;
    IF bid IS NOT NULL THEN INSERT INTO review_booking_events(booking_id, kind) VALUES (bid, 'pronto'); END IF;
  ELSIF OLD.status = 'Avaliação interna' THEN
    -- Saiu antes da decisão (a decisão fecha a reserva antes de mudar o status).
    UPDATE review_bookings SET ready_at = NULL WHERE task_id = NEW.id AND state = 'ativo' RETURNING id INTO bid;
    IF bid IS NOT NULL THEN INSERT INTO review_booking_events(booking_id, kind, detail) VALUES (bid, 'saiu_pronto', NEW.status); END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_booking_sync AFTER UPDATE OF status ON public.workspace_tasks
FOR EACH ROW EXECUTE FUNCTION public.echo_review_booking_sync();
REVOKE ALL ON FUNCTION public.echo_review_booking_reviewer(), public.echo_review_booking_sync(), public.echo_review_settings_validate() FROM PUBLIC, anon, authenticated;

-- 7. Decisão interna: exige permissão própria e conclui a rodada da reserva ---------------------
-- Mantém as transições existentes: aprovado → Concluído (só esta tarefa/etapa); ajuste → Ajuste.
CREATE OR REPLACE FUNCTION public.echo_decide_internal_review(p_task uuid, p_decision text, p_phrases text[], p_comment text, p_checklist jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t workspace_tasks%ROWTYPE; next_status text; reviewer text; rid uuid; bid uuid;
BEGIN
  SELECT * INTO t FROM workspace_tasks WHERE id = p_task FOR UPDATE;
  IF t.id IS NULL OR NOT public.is_agency_for_brand(t.brand_id) THEN RAISE EXCEPTION 'Sem acesso à tarefa.'; END IF;
  IF NOT public.echo_can_decide_review() THEN RAISE EXCEPTION 'Você pode organizar a agenda, mas não tem permissão para registrar decisões de avaliação.'; END IF;
  IF t.status <> 'Avaliação interna' THEN RAISE EXCEPTION 'A tarefa já saiu da avaliação interna. Atualize a fila.'; END IF;
  IF p_decision NOT IN ('aprovado', 'ajuste') THEN RAISE EXCEPTION 'Decisão inválida.'; END IF;
  IF p_decision = 'ajuste' AND nullif(trim(p_comment), '') IS NULL AND coalesce(array_length(p_phrases, 1), 0) = 0 THEN RAISE EXCEPTION 'Descreva o ajuste solicitado.'; END IF;
  SELECT coalesce(display_name, email) INTO reviewer FROM profiles WHERE id = auth.uid();
  INSERT INTO workspace_reviews(task_id, brand_id, scope, decision, phrases, comment, checklist, reviewer_id, reviewer_name)
  VALUES (t.id, t.brand_id, 'interna', p_decision, coalesce(p_phrases, '{}'), nullif(trim(p_comment), ''), coalesce(p_checklist, '[]'), auth.uid(), reviewer)
  RETURNING id INTO rid;
  -- Conclui a rodada agendada (se houver) antes de mudar o status, com o histórico.
  UPDATE review_bookings SET state = 'realizado', outcome = p_decision, review_id = rid, closed_at = now(), closed_by = auth.uid()
  WHERE task_id = t.id AND state = 'ativo' RETURNING id INTO bid;
  IF bid IS NOT NULL THEN INSERT INTO review_booking_events(booking_id, kind, detail) VALUES (bid, 'avaliado', p_decision); END IF;
  next_status := CASE WHEN p_decision = 'aprovado' THEN 'Concluído' ELSE 'Ajuste' END;
  UPDATE workspace_tasks SET status = next_status, completed_at = CASE WHEN next_status = 'Concluído' THEN current_date ELSE NULL END,
    review_owner_id = coalesce(review_owner_id, auth.uid()),
    note = CASE WHEN p_decision = 'ajuste' THEN concat_ws(E'\n', note, 'Ajuste pedido: ' || concat_ws(' · ', nullif(array_to_string(p_phrases, ' · '), ''), nullif(trim(p_comment), ''))) ELSE note END
  WHERE id = t.id;
  RETURN next_status;
END $$;
REVOKE ALL ON FUNCTION public.echo_decide_internal_review(uuid, text, text[], text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_decide_internal_review(uuid, text, text[], text, jsonb) TO authenticated;
