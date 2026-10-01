import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const inviteSchema = z.object({
  brandId: z.string().uuid(),
  email: z.string().email(),
  name: z.string().trim().max(120).optional(),
  role: z.enum(["agency", "client", "viewer"]).default("client"),
  isAdmin: z.boolean().optional(),
  permissions: z.array(z.string()).optional(),
  redirectTo: z.string().url(),
});

/** Assunto/mensagem personalizados (Configurações → Convites) da organização
 * do convite, já com as variáveis substituídas — usados como metadata do
 * convite e preparados para uso futuro por um provedor de e-mail próprio. */
async function buildInviteEmailData(
  supabaseAdmin: any,
  organizationId: string | null,
  kind: "colaborador" | "cliente",
  vars: Record<string, string>,
) {
  const { renderInviteTemplate, DEFAULT_INVITE_COLABORADOR_SUBJECT, DEFAULT_INVITE_COLABORADOR_BODY, DEFAULT_INVITE_CLIENTE_SUBJECT, DEFAULT_INVITE_CLIENTE_BODY } = await import(
    "@/lib/branding"
  );
  let subjectTemplate = kind === "colaborador" ? DEFAULT_INVITE_COLABORADOR_SUBJECT : DEFAULT_INVITE_CLIENTE_SUBJECT;
  let bodyTemplate = kind === "colaborador" ? DEFAULT_INVITE_COLABORADOR_BODY : DEFAULT_INVITE_CLIENTE_BODY;
  if (organizationId) {
    const { data: settings } = await supabaseAdmin.from("app_settings").select("*").eq("organization_id", organizationId).maybeSingle();
    if (settings) {
      const subjectKey = kind === "colaborador" ? "invite_colaborador_subject" : "invite_cliente_subject";
      const bodyKey = kind === "colaborador" ? "invite_colaborador_body" : "invite_cliente_body";
      subjectTemplate = (settings as any)[subjectKey] || subjectTemplate;
      bodyTemplate = (settings as any)[bodyKey] || bodyTemplate;
    }
  }
  return {
    invite_subject: renderInviteTemplate(subjectTemplate, vars),
    invite_body: renderInviteTemplate(bodyTemplate, vars),
    display_name: vars.nome || vars.email,
  };
}

/**
 * Convida uma pessoa para o ambiente do cliente. Reutiliza a autenticação
 * existente do sistema: o e-mail leva a pessoa para o fluxo de login/definição
 * de senha e, ao criar a conta, ela é vinculada automaticamente à marca.
 */
export const inviteBrandUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inviteSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: profile } = await (context.supabase as any)
      .from("profiles")
      .select("role, organization_id")
      .eq("id", context.userId)
      .maybeSingle();
    if (profile?.role !== "agency") {
      throw new Error("Apenas a agência pode convidar usuários.");
    }

    // Isolamento entre agências: nunca confiar apenas no papel "agency" —
    // é preciso confirmar que o cliente (brandId) pertence à MESMA
    // organização de quem está convidando, senão uma agência poderia
    // convidar gente para o cliente de outra agência.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: targetBrand } = await (supabaseAdmin as any)
      .from("brands")
      .select("id, name, organization_id")
      .eq("id", data.brandId)
      .maybeSingle();
    if (!targetBrand || !profile.organization_id || targetBrand.organization_id !== profile.organization_id) {
      throw new Error("Cliente não encontrado na sua organização.");
    }

    const { error: inviteError } = await (context.supabase as any).from("brand_invites").upsert(
      {
        brand_id: data.brandId,
        email: data.email.toLowerCase(),
        name: data.name ?? null,
        member_role: data.role,
        status: "pendente",
        invited_by: context.userId,
        organization_id: profile.organization_id,
        is_admin: data.isAdmin ?? false,
        permissions: data.permissions ?? [],
      },
      { onConflict: "brand_id,email" },
    );
    if (inviteError) throw new Error(inviteError.message);

    // Se a pessoa já tem conta, basta vincular ao cliente.
    const { data: existing } = await (supabaseAdmin as any)
      .from("profiles")
      .select("id")
      .eq("email", data.email.toLowerCase())
      .maybeSingle();

    if (existing?.id) {
      await (supabaseAdmin as any)
        .from("brand_members")
        .upsert(
          {
            brand_id: data.brandId,
            user_id: existing.id,
            member_role: data.role,
            is_admin: data.isAdmin ?? false,
            permissions: data.permissions ?? [],
          },
          { onConflict: "brand_id,user_id" },
        );
      await (supabaseAdmin as any)
        .from("brand_invites")
        .update({ status: "aceito", accepted_at: new Date().toISOString() })
        .eq("brand_id", data.brandId)
        .eq("email", data.email.toLowerCase());
      return { sent: false, linked: true as const };
    }

    const { data: orgRowForBrandInvite } = await (supabaseAdmin as any).from("organizations").select("name").eq("id", profile.organization_id).maybeSingle();
    const emailData = await buildInviteEmailData(supabaseAdmin, profile.organization_id, "cliente", {
      nome: data.name ?? data.email,
      agencia: orgRowForBrandInvite?.name ?? "",
      email: data.email,
      link_convite: data.redirectTo,
      cliente: targetBrand ? String((targetBrand as any).name ?? "") : "",
      cargo: "",
      ano: String(new Date().getFullYear()),
    });
    const { error: mailError } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      redirectTo: data.redirectTo,
      data: emailData,
    });
    if (mailError) {
      return { sent: false, linked: false as const, warning: mailError.message };
    }
    return { sent: true, linked: false as const };
  });

// O convite de equipe agora é feito por team-invites.functions.ts (cadastro, envio, aceite validado).

const resendSchema = z.object({
  kind: z.enum(["brand"]),
  inviteId: z.string().uuid(),
  redirectTo: z.string().url(),
});

/** Reenvia o e-mail de um convite pendente já existente (equipe da agência
 * ou cliente), reaproveitando os dados já salvos no convite — sem pedir de
 * novo nome/cargo/papel, e sem deixar "reenviar" ser só um botão decorativo
 * que muda status sem nenhum e-mail sair de verdade. */
export const resendInviteEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => resendSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: profile } = await (context.supabase as any)
      .from("profiles")
      .select("role, organization_id")
      .eq("id", context.userId)
      .maybeSingle();
    if (profile?.role !== "agency" || !profile.organization_id) {
      throw new Error("Apenas a agência pode reenviar convites.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: invite } = await (supabaseAdmin as any)
      .from("brand_invites")
      .select("*, brands(name)")
      .eq("id", data.inviteId)
      .eq("organization_id", profile.organization_id)
      .maybeSingle();
    if (!invite) throw new Error("Convite não encontrado.");
    await (context.supabase as any).from("brand_invites").update({ status: "pendente" }).eq("id", data.inviteId);
    const emailData = await buildInviteEmailData(supabaseAdmin, profile.organization_id, "cliente", {
      nome: invite.name ?? invite.email,
      agencia: "",
      email: invite.email,
      link_convite: data.redirectTo,
      cliente: invite.brands?.name ?? "",
      cargo: "",
      ano: String(new Date().getFullYear()),
    });
    const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(invite.email, { redirectTo: data.redirectTo, data: emailData });
    if (error) return { sent: false as const, warning: error.message };
    return { sent: true as const };
  });
