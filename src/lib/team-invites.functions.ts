// ---------------------------------------------------------------------------
// Echo · Cadastro e convites da equipe (funções de servidor)
//
// Toda decisão é tomada aqui, nunca no navegador: quem pode convidar (administrador
// da agência, na própria organização), para onde o link leva (origem validada) e o
// estado real do envio (o que o serviço de e-mail respondeu). A entrada na equipe
// só acontece no aceite (echo_accept_agency_invite), com o e-mail convidado.
// ---------------------------------------------------------------------------
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const EXPIRY_DAYS = 7;
const MIN_RESEND_MS = 60_000;
const OPEN = ["sem_envio", "enviado", "falha", "pendente"];
const normEmail = (e: string) => e.trim().toLowerCase();
/** Comparação exata sem diferenciar maiúsculas (escapa % e _ do ILIKE). */
const likeExact = (e: string) => e.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Administrador da agência e a organização dele — lidos no servidor, nunca enviados pelo navegador. */
async function adminContext(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as any;
  const { data: roles, error } = await admin.from("user_roles").select("organization_id").eq("user_id", userId).eq("role", "agency_admin");
  if (error) throw new Error("Não foi possível verificar sua permissão. Tente novamente.");
  const org = (roles ?? []).find((r: { organization_id: string | null }) => r.organization_id)?.organization_id as string | undefined;
  if (!org) throw new Error("Só administradores da agência cadastram pessoas e enviam convites.");
  return { admin, org };
}

/**
 * Para onde o link do e-mail leva. Usa SITE_URL (configuração do servidor) quando existir;
 * senão, a origem da própria requisição, desde que seja o endereço publicado (https, *.lovable.app,
 * sem prévia temporária). Nunca localhost, nunca uma origem arbitrária.
 */
export async function inviteOrigin(): Promise<{ origin: string | null; problem: string | null }> {
  const configured = process.env.SITE_URL || process.env.PUBLIC_SITE_URL;
  if (configured) {
    try { const u = new URL(configured); if (u.protocol === "https:") return { origin: u.origin, problem: null }; } catch { /* inválido */ }
    return { origin: null, problem: "SITE_URL está configurada, mas não é um endereço https válido." };
  }
  let raw = "";
  try { const { getRequest } = await import("@tanstack/react-start/server"); const req = getRequest(); raw = req.headers.get("origin") || new URL(req.url).origin; } catch { /* sem requisição */ }
  try {
    const u = new URL(raw);
    const host = u.hostname;
    if (u.protocol !== "https:" || host === "localhost" || host.endsWith(".localhost") || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      return { origin: null, problem: "Convites só podem ser enviados pelo endereço publicado do Echo (o link do e-mail não pode apontar para um ambiente local)." };
    }
    if (host.startsWith("id-preview--") || host.includes("preview")) {
      return { origin: null, problem: "Você está numa prévia temporária. Envie o convite pelo endereço publicado do Echo, ou configure SITE_URL no servidor." };
    }
    if (!host.endsWith(".lovable.app")) {
      return { origin: null, problem: "Este domínio não está liberado para links de convite. Configure SITE_URL no servidor com o endereço oficial." };
    }
    return { origin: u.origin, problem: null };
  } catch {
    return { origin: null, problem: "Não foi possível identificar o endereço do Echo para o link do convite." };
  }
}

function friendlyMailError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("rate") || m.includes("too many") || m.includes("seconds")) return "O serviço de e-mail limitou envios agora. Espere alguns minutos e reenvie.";
  if (m.includes("redirect")) return "O endereço de retorno do convite não está liberado no Auth. Libere o endereço publicado nas URLs de redirecionamento.";
  if (m.includes("smtp") || m.includes("sending") || m.includes("email")) return `O serviço de e-mail recusou o envio: ${message}`;
  return message;
}

async function sendInvite(admin: any, org: string, inviteId: string) {
  const { data: inv } = await admin.from("agency_invites").select("*").eq("id", inviteId).eq("organization_id", org).maybeSingle();
  if (!inv) throw new Error("Convite não encontrado nesta agência.");
  if (inv.status === "aceito") throw new Error("Esta pessoa já aceitou o convite.");
  if (inv.status === "cancelado") throw new Error("Este convite foi cancelado. Crie um novo.");
  if (inv.sent_at && Date.now() - new Date(inv.sent_at).getTime() < MIN_RESEND_MS) throw new Error("O convite acabou de ser enviado. Aguarde um minuto para reenviar.");

  const { origin, problem } = await inviteOrigin();
  const fail = async (msg: string) => {
    await admin.from("agency_invites").update({ status: "falha", last_error: msg, updated_at: new Date().toISOString() }).eq("id", inv.id);
    return { sent: false as const, error: msg };
  };
  if (!origin) return fail(problem!);

  const email = normEmail(inv.email);
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  const { data: org_ } = await admin.from("organizations").select("name").eq("id", org).maybeSingle();
  const agency = org_?.name ?? "Reach";
  let via: "convite" | "link_de_acesso" = "convite";
  let mailError: string | null = null;

  if (!existing?.id) {
    // Conta nova: e-mail de convite do Auth → definir senha em /auth → aceite em /convite.
    const { error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/auth?invite=1`,
      data: { display_name: inv.name || email, invited_to: agency, invite_subject: `Convite para a equipe ${agency} no Echo` },
    });
    if (error && !/already|registered|exists/i.test(error.message)) mailError = error.message;
    else if (error) via = "link_de_acesso";
  } else {
    via = "link_de_acesso";
  }
  if (via === "link_de_acesso" && !mailError) {
    // Conta existente: link de acesso por e-mail (sem criar conta). O aceite é explícito em /convite.
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/convite` } });
    if (error) mailError = error.message;
  }
  if (mailError) return fail(friendlyMailError(mailError));

  const now = new Date();
  await admin.from("agency_invites").update({
    status: "enviado", sent_at: now.toISOString(), expires_at: new Date(now.getTime() + EXPIRY_DAYS * 86_400_000).toISOString(),
    send_count: (inv.send_count ?? 0) + 1, last_error: null, updated_at: now.toISOString(),
  }).eq("id", inv.id);
  return { sent: true as const, via };
}

const memberSchema = z.object({
  memberId: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Informe o nome.").max(120),
  email: z.string().trim().email("Informe um e-mail válido."),
  jobTitle: z.string().trim().max(120).optional(),
  role: z.enum(["agency_admin", "agency_member"]).default("agency_member"),
  permissions: z.array(z.string().max(80)).max(80).default([]),
  send: z.boolean().default(false),
});

/**
 * Cadastrar pessoa (com ou sem envio) e Convidar por e-mail usam o mesmo caminho:
 * cria ou reaproveita o cadastro operacional e o convite aberto daquele e-mail.
 * Pessoa já ativa na equipe não recebe convite novo.
 */
export const saveTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => memberSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { admin, org } = await adminContext(context.userId);
    const email = normEmail(data.email);
    const permissions = data.role === "agency_admin" ? [] : data.permissions;

    // Conta já ativa nesta agência: não é convite, é ajuste de acesso (feito no detalhe da pessoa).
    const { data: prof } = await admin.from("profiles").select("id, organization_id").eq("email", email).maybeSingle();
    if (prof?.id && prof.organization_id === org) {
      const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", prof.id).eq("organization_id", org);
      if ((roles ?? []).some((r: { role: string }) => r.role === "agency_admin" || r.role === "agency_member")) {
        throw new Error("Esta pessoa já tem acesso à equipe. Ajuste papel e permissões no detalhe dela.");
      }
    }

    let member: any = null;
    if (data.memberId) {
      const r = await admin.from("team_members").select("*").eq("id", data.memberId).eq("organization_id", org).maybeSingle();
      member = r.data;
      if (!member) throw new Error("Cadastro não encontrado nesta agência.");
    } else {
      const r = await admin.from("team_members").select("*").eq("organization_id", org).eq("kind", "agency").ilike("email", likeExact(email)).maybeSingle();
      member = r.data;
    }
    const memberRow = { organization_id: org, kind: "agency", name: data.name.trim(), email, job_title: data.jobTitle?.trim() || null, updated_at: new Date().toISOString() };
    if (member) {
      const { error } = await admin.from("team_members").update(memberRow).eq("id", member.id);
      if (error) throw new Error(error.message.includes("team_members_org_email_uq") ? "Já existe outro cadastro com este e-mail." : error.message);
    } else {
      const { data: created, error } = await admin.from("team_members").insert(memberRow).select("*").single();
      if (error) throw new Error(error.message.includes("team_members_org_email_uq") ? "Já existe um cadastro com este e-mail." : error.message);
      member = created;
    }

    // Convite aberto do e-mail (um por e-mail): atualiza; senão cria "sem envio".
    const inviteRow = { organization_id: org, email, name: data.name.trim(), job_title: data.jobTitle?.trim() || null, role: data.role, permissions, team_member_id: member.id, invited_by: context.userId, updated_at: new Date().toISOString() };
    const { data: open } = await admin.from("agency_invites").select("id, status").eq("organization_id", org).ilike("email", likeExact(email)).in("status", OPEN).maybeSingle();
    let inviteId: string;
    if (open) {
      const { error } = await admin.from("agency_invites").update(inviteRow).eq("id", open.id);
      if (error) throw new Error(error.message);
      inviteId = open.id;
    } else {
      const { data: ins, error } = await admin.from("agency_invites").insert({ ...inviteRow, status: "sem_envio" }).select("id").single();
      if (error) throw new Error(error.message);
      inviteId = ins.id;
    }
    if (!data.send) return { memberId: member.id as string, inviteId, sent: false as const, saved: true as const };
    const r = await sendInvite(admin, org, inviteId);
    return { memberId: member.id as string, inviteId, saved: true as const, ...r };
  });

export const sendTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ inviteId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { admin, org } = await adminContext(context.userId);
    return sendInvite(admin, org, data.inviteId);
  });

export const cancelTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ inviteId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { admin, org } = await adminContext(context.userId);
    const { data: inv } = await admin.from("agency_invites").select("id, status").eq("id", data.inviteId).eq("organization_id", org).maybeSingle();
    if (!inv) throw new Error("Convite não encontrado nesta agência.");
    if (inv.status === "aceito") throw new Error("Este convite já foi aceito. Para tirar o acesso, desative a pessoa.");
    const now = new Date().toISOString();
    const { error } = await admin.from("agency_invites").update({ status: "cancelado", cancelled_at: now, updated_at: now }).eq("id", inv.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Diagnóstico para o administrador: o que está configurado e os últimos erros. Sem segredos. */
export const inviteDiagnostics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin, org } = await adminContext(context.userId);
    const { origin, problem } = await inviteOrigin();
    const { data: recent } = await admin.from("agency_invites").select("email, status, sent_at, last_error, updated_at").eq("organization_id", org).order("updated_at", { ascending: false }).limit(20);
    const rows = (recent ?? []) as { email: string; status: string; sent_at: string | null; last_error: string | null; updated_at: string }[];
    return {
      origin, originProblem: problem,
      siteUrlConfigured: !!(process.env.SITE_URL || process.env.PUBLIC_SITE_URL),
      serverKeysPresent: !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_PUBLISHABLE_KEY),
      sent: rows.filter((r) => r.status === "enviado" || r.status === "pendente").length,
      failures: rows.filter((r) => r.status === "falha").map((r) => ({ email: r.email, error: r.last_error, at: r.updated_at })).slice(0, 5),
      lastSentAt: rows.map((r) => r.sent_at).filter(Boolean).sort().pop() ?? null,
    };
  });
