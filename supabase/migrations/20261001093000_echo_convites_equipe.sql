-- Echo · Convites da equipe com aceite validado no servidor (01/10/2026)
--
-- Antes: o convite só registrava a linha e, ao criar a conta, a pessoa entrava como
-- cliente sem organização (handle_new_user só promove a primeira conta). Agora:
--   cadastro operacional (team_members) → convite (agency_invites, com estado e validade)
--   → e-mail do Auth → login com o e-mail convidado → aceite explícito (echo_accept_agency_invite)
--   → perfil na organização, papel, permissões e o MESMO cadastro operacional ligado à conta,
--     com as tarefas atribuídas por nome reconciliadas quando não houver ambiguidade.
-- Estados do convite: sem_envio · enviado · falha · aceito · cancelado ('pendente' = legado de enviado).
-- Expirado é calculado (expires_at no passado), sem job.

ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS team_member_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS sent_at timestamptz;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS send_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

DO $$ BEGIN
  ALTER TABLE public.agency_invites ADD CONSTRAINT agency_invites_status_chk
    CHECK (status IN ('sem_envio','enviado','falha','aceito','cancelado','pendente')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Um convite aberto por e-mail em cada organização (reenvio reaproveita a mesma linha).
CREATE UNIQUE INDEX IF NOT EXISTS agency_invites_open_email_uq ON public.agency_invites (organization_id, lower(email))
  WHERE status IN ('sem_envio','enviado','falha','pendente');

-- Um cadastro operacional por e-mail na equipe da organização (quando não houver duplicados antigos).
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS team_members_org_email_uq ON public.team_members (organization_id, lower(email))
    WHERE email IS NOT NULL AND kind = 'agency';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'team_members com e-mails repetidos: índice único não criado (revisar na Equipe).'; END $$;

-- Convites abertos para o e-mail de quem está logado (tela de aceite).
CREATE OR REPLACE FUNCTION public.echo_my_invites() RETURNS TABLE (id uuid, organization_name text, name text, job_title text, role text, expires_at timestamptz, expired boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT i.id, o.name, i.name, i.job_title, i.role::text, i.expires_at, coalesce(i.expires_at < now(), false)
  FROM public.agency_invites i
  JOIN public.organizations o ON o.id = i.organization_id
  JOIN auth.users u ON u.id = auth.uid()
  WHERE lower(i.email) = lower(u.email) AND i.status IN ('enviado','pendente')
  ORDER BY i.sent_at DESC NULLS LAST
$$;
REVOKE ALL ON FUNCTION public.echo_my_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_my_invites() TO authenticated;

-- Aceite: só a conta autenticada com o mesmo e-mail do convite, convite enviado, não
-- cancelado nem expirado. Idempotente: aceitar de novo (ou callback repetido) não duplica nada.
CREATE OR REPLACE FUNCTION public.echo_accept_agency_invite(p_invite uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  u_email text;
  inv public.agency_invites%ROWTYPE;
  prof public.profiles%ROWTYPE;
  member public.team_members%ROWTYPE;
  same_name int;
  reconciled int := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Entre com o e-mail que recebeu o convite.'; END IF;
  SELECT lower(trim(email)) INTO u_email FROM auth.users WHERE id = uid;
  SELECT * INTO inv FROM public.agency_invites WHERE id = p_invite FOR UPDATE;
  IF inv.id IS NULL OR lower(trim(inv.email)) IS DISTINCT FROM u_email THEN
    RAISE EXCEPTION 'Este convite não é para o e-mail desta conta.';
  END IF;
  IF inv.status = 'aceito' THEN
    IF inv.accepted_by = uid THEN RETURN jsonb_build_object('ok', true, 'already', true, 'organization_id', inv.organization_id); END IF;
    RAISE EXCEPTION 'Este convite já foi usado.';
  END IF;
  IF inv.status = 'cancelado' THEN RAISE EXCEPTION 'Este convite foi cancelado. Peça um novo ao administrador.'; END IF;
  IF inv.status NOT IN ('enviado','pendente') THEN RAISE EXCEPTION 'Este convite ainda não foi enviado.'; END IF;
  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN RAISE EXCEPTION 'Este convite expirou. Peça um novo ao administrador.'; END IF;

  SELECT * INTO prof FROM public.profiles WHERE id = uid FOR UPDATE;
  IF prof.id IS NULL THEN RAISE EXCEPTION 'Perfil não encontrado. Saia e entre de novo.'; END IF;
  -- Conta de outra organização: não move nem apaga papéis de lá. Conflito claro.
  IF prof.organization_id IS NOT NULL AND prof.organization_id <> inv.organization_id
     AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = uid AND r.organization_id = prof.organization_id) THEN
    RAISE EXCEPTION 'Esta conta já pertence a outra agência. Use outro e-mail ou peça ao administrador de lá para liberar a conta.';
  END IF;

  UPDATE public.profiles
     SET organization_id = inv.organization_id, role = 'agency',
         display_name = coalesce(nullif(trim(inv.name), ''), display_name),
         job_title = coalesce(nullif(trim(inv.job_title), ''), job_title)
   WHERE id = uid;
  INSERT INTO public.user_roles (user_id, role, organization_id) VALUES (uid, inv.role, inv.organization_id) ON CONFLICT DO NOTHING;
  IF inv.role <> 'agency_admin' AND coalesce(array_length(inv.permissions, 1), 0) > 0 THEN
    INSERT INTO public.user_permissions (user_id, permission, organization_id)
    SELECT uid, p, inv.organization_id FROM unnest(inv.permissions) p ON CONFLICT DO NOTHING;
  END IF;

  -- O mesmo cadastro operacional passa a ser da conta (preserva o ID e as referências).
  IF inv.team_member_id IS NOT NULL THEN
    SELECT * INTO member FROM public.team_members WHERE id = inv.team_member_id AND organization_id = inv.organization_id FOR UPDATE;
  END IF;
  IF member.id IS NULL THEN
    SELECT * INTO member FROM public.team_members
     WHERE organization_id = inv.organization_id AND kind = 'agency' AND (user_id = uid OR (user_id IS NULL AND lower(email) = u_email))
     ORDER BY (user_id = uid) DESC NULLS LAST LIMIT 1 FOR UPDATE;
  END IF;
  IF member.id IS NOT NULL AND member.user_id IS NOT NULL AND member.user_id <> uid THEN
    RAISE EXCEPTION 'O cadastro desta pessoa já está ligado a outra conta. Fale com o administrador.';
  END IF;
  IF member.id IS NULL THEN
    INSERT INTO public.team_members (organization_id, name, email, job_title, kind, user_id)
    VALUES (inv.organization_id, coalesce(nullif(trim(inv.name), ''), split_part(u_email, '@', 1)), u_email, inv.job_title, 'agency', uid)
    RETURNING * INTO member;
  ELSE
    UPDATE public.team_members SET user_id = uid, email = u_email, active = true, updated_at = now() WHERE id = member.id;
  END IF;

  -- Tarefas atribuídas por nome antes do acesso: só quando o nome é inequívoco na organização.
  SELECT count(*) INTO same_name FROM public.team_members
   WHERE organization_id = inv.organization_id AND kind = 'agency' AND lower(trim(name)) = lower(trim(member.name));
  IF same_name = 1 AND NOT EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.organization_id = inv.organization_id AND p.id <> uid
        AND lower(trim(coalesce(p.display_name, ''))) = lower(trim(member.name))) THEN
    UPDATE public.workspace_tasks t SET owner_id = uid
     WHERE t.owner_id IS NULL AND lower(trim(t.owner_name)) = lower(trim(member.name))
       AND EXISTS (SELECT 1 FROM public.brands b WHERE b.id = t.brand_id AND b.organization_id = inv.organization_id);
    GET DIAGNOSTICS reconciled = ROW_COUNT;
    UPDATE public.workspace_client_task_owners o SET owner_id = uid
     WHERE o.owner_id IS NULL AND lower(trim(o.owner_name)) = lower(trim(member.name))
       AND EXISTS (SELECT 1 FROM public.brands b WHERE b.id = o.brand_id AND b.organization_id = inv.organization_id);
  END IF;

  UPDATE public.agency_invites SET status = 'aceito', accepted_at = now(), accepted_by = uid, team_member_id = member.id, updated_at = now() WHERE id = inv.id;
  RETURN jsonb_build_object('ok', true, 'organization_id', inv.organization_id, 'team_member_id', member.id, 'tasks_linked', reconciled);
END $$;
REVOKE ALL ON FUNCTION public.echo_accept_agency_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echo_accept_agency_invite(uuid) TO authenticated;
