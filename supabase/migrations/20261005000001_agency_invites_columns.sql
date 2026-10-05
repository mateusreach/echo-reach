-- Mantém o banco publicado compatível com o fluxo de convites da equipe.
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS team_member_id uuid;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS sent_at timestamptz;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS send_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE public.agency_invites ADD COLUMN IF NOT EXISTS accepted_by uuid;
