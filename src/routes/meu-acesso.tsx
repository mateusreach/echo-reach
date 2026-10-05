import { useEffect, useState } from "react";
import { Field } from "@/components/echo/controls";
import { ImagePick } from "@/components/echo/image-pick";
import { toast } from "sonner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { EchoLayout } from "@/components/echo/layout";
import { useAccess } from "@/components/echo/session";
import { Avatar, Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { PERMISSION_ACTIONS, PERMISSION_MODULES, CLIENT_PERMISSION_MODULES, ROLE_LABELS, modulePermissionKey } from "@/lib/agency-data";

export const Route = createFileRoute("/meu-acesso")({
  head: () => ({ meta: [{ title: "Meu acesso · Echo" }] }),
  component: MyAccess,
});

const ACTION_HELP: Record<string, string> = {
  visualizar: "Ver a área e o que existe nela.",
  criar: "Cadastrar itens novos.",
  editar: "Alterar itens existentes.",
  excluir: "Remover itens.",
  administrar: "Configurar a área e as regras dela.",
  comentar: "Comentar materiais no Like.",
  aprovar: "Aprovar materiais ou pedir ajustes no Like.",
};

type Profile = { avatar_url?: string | null; display_name: string | null; email: string | null; job_title: string | null };
type Link_ = { name: string; slug: string; logo_url: string | null; is_admin: boolean; permissions: string[] };

async function loadMine(userId: string | undefined, demo: boolean, role: "team" | "client") {
  if (demo || !userId) {
    return role === "team"
      ? { profile: { display_name: "Helena Duarte", email: "helena@reach.ag", job_title: "Diretora de Atendimento" }, roles: ["agency_admin"], links: [] as Link_[] }
      : { profile: { display_name: "Carla Mendes", email: "carla@finafragrancia.com.br", job_title: "Marketing" }, roles: ["client"], links: [{ name: "Fina Fragrância", slug: "fina-fragrancia", logo_url: null, is_admin: true, permissions: ["espaco360.visualizar", "espaco360.criar", "like.visualizar", "like.comentar", "like.aprovar", "plano.visualizar"] }] };
  }
  const [p, r, m] = await Promise.all([
    supabase.from("profiles").select("display_name, email, job_title, avatar_url").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.from("brand_members").select("is_admin, permissions, brands(name, slug, logo_url)").eq("user_id", userId),
  ]);
  return {
    profile: (p.data ?? { display_name: null, email: null, job_title: null }) as Profile,
    roles: ((r.data ?? []) as { role: string }[]).map((x) => x.role),
    links: ((m.data ?? []) as any[]).filter((x) => x.brands).map((x) => ({ ...x.brands, is_admin: x.is_admin, permissions: x.permissions ?? [] })) as Link_[],
  };
}

function MyAccess() {
  const { session, can, isLoading } = useAccess();
  const qc = useQueryClient();
  const [profileDraft, setProfileDraft] = useState({ name: "", job: "" });
  const [saving, setSaving] = useState(false);
  const q = useQuery({
    queryKey: ["echo-my-access", session?.userId, session?.mode, session?.role],
    enabled: !!session,
    queryFn: () => loadMine(session!.userId, session!.mode === "demo", session!.role),
  });
  const d = q.data;
  const isTeam = session?.role === "team";
  const modules = isTeam ? PERMISSION_MODULES : CLIENT_PERMISSION_MODULES;
  useEffect(() => { if (d) setProfileDraft({ name: d.profile.display_name ?? "", job: d.profile.job_title ?? "" }); }, [d?.profile.display_name, d?.profile.job_title]);
  const clientPerms = new Set(d?.links.flatMap((l) => (l.is_admin ? modules.flatMap((m) => m.actions.map((a) => modulePermissionKey(m.key, a))) : l.permissions)) ?? []);
  const has = (k: string) => (isTeam ? can(k) : clientPerms.has(k));

  return (
    <EchoLayout eyebrow="Sua conta" title="Meu acesso">
      {isLoading || q.isLoading || !d ? (
        <div className="e-glass" style={{ borderRadius: "var(--r-2xl)", padding: 24, display: "grid", gap: 14 }}>
          <Skeleton w={220} h={18} /><Skeleton w="60%" h={12} /><Skeleton h={180} r={16} />
        </div>
      ) : (
        <div className="access-grid">
          <section className="e-glass access-card">
            <div className="e-row" style={{ gap: 14 }}>
              <Avatar src={d.profile.avatar_url} name={d.profile.display_name || d.profile.email || "?"} size="xl" />
              <div style={{ minWidth: 0 }}>
                <h2 className="e-h3" style={{ margin: 0 }}>{d.profile.display_name || "Sem nome"}</h2>
                <div className="e-small e-ellipsis">{d.profile.email}</div>
                {d.profile.job_title && <div className="e-caption">{d.profile.job_title}</div>}
              </div>
            </div>
            <ImagePick label="Sua foto" value={d.profile.avatar_url ?? null} folder={`profiles/${session?.userId ?? "demo"}`} round hint="JPG, PNG ou WebP. Fotos grandes são ajustadas automaticamente." onChange={async (avatar_url) => {
              if (!session?.userId) { toast("Foto disponível no perfil conectado."); return; }
              const { error } = await supabase.from("profiles").update({ avatar_url }).eq("id", session.userId);
              if (error) toast.error("Não foi possível salvar sua foto."); else { await q.refetch(); void qc.invalidateQueries({ queryKey: ["avatar-photos"] }); void qc.invalidateQueries({ queryKey: ["team"] }); toast.success("Foto atualizada"); }
            }} />
            <Field label="Seu nome" value={profileDraft.name} onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })} />
            <Field label="Cargo" optional value={profileDraft.job} onChange={(e) => setProfileDraft({ ...profileDraft, job: e.target.value })} />
            <Button loading={saving} disabled={!profileDraft.name.trim() || !session?.userId} onClick={async () => {
              if (!session?.userId) return;
              setSaving(true);
              try {
                const { error } = await supabase.from("profiles").update({ display_name: profileDraft.name.trim(), job_title: profileDraft.job.trim() || null }).eq("id", session.userId);
                if (error) throw error;
                await q.refetch();
                for (const key of ["echo-session", "echo-home", "people-pickable", "ops-me", "ops-tasks", "team"]) void qc.invalidateQueries({ queryKey: [key] });
                toast.success("Perfil atualizado");
              } catch { toast.error("Não foi possível salvar seu perfil."); } finally { setSaving(false); }
            }}>Salvar perfil</Button>
            {session?.mode === "live" && <PasswordBox />}
            <div className="e-row wrap" style={{ gap: 6 }}>
              {d.roles.map((r) => <Badge key={r} tone="glass" icon={r === "client" ? "user" : "users"}>{ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? r}</Badge>)}
              {session?.isAdmin && <Badge tone="grad" icon="sparkle">Administração completa</Badge>}
            </div>
            <div className="e-stack" style={{ gap: 8 }}>
              <span className="e-label">{isTeam ? "Clientes" : "Suas marcas"}</span>
              {isTeam ? (
                <p className="e-small" style={{ margin: 0 }}>A equipe da agência vê os clientes da organização conforme as permissões abaixo.</p>
              ) : d.links.length === 0 ? (
                <EmptyState compact kind="lock" title="Nenhuma marca vinculada" text="Peça ao administrador da sua empresa ou à Reach para vincular seu acesso." />
              ) : (
                d.links.map((l) => (
                  <Link key={l.slug} to={`/e360/${l.slug}` as never} className="now-row" style={{ background: "var(--hover)" }}>
                    <ClientLogo name={l.name} logoUrl={l.logo_url} size="sm" />
                    <span className="now-main"><b>{l.name}</b><span>{l.is_admin ? "Administrador da marca" : `${l.permissions.length} permissões`}</span></span>
                    <Icon name="chevRight" size="sm" />
                  </Link>
                ))
              )}
            </div>
          </section>

          <section className="e-glass access-card">
            <div>
              <h2 className="e-h4" style={{ margin: 0 }}>O que você pode fazer</h2>
              <p className="e-caption" style={{ margin: "4px 0 0" }}>Somente leitura. Para mudar, fale com um administrador{isTeam ? " da Reach" : " da sua empresa ou com a Reach"}.</p>
            </div>
            <div className="access-table-wrap">
              <table className="access-table">
                <thead>
                  <tr><th scope="col">Área</th>{PERMISSION_ACTIONS.map((a) => <th key={a.key} scope="col" title={ACTION_HELP[a.key]}>{a.label}</th>)}</tr>
                </thead>
                <tbody>
                  {modules.map((m) => (
                    <tr key={m.key}>
                      <th scope="row">{m.label}</th>
                      {PERMISSION_ACTIONS.map((a) => {
                        if (!m.actions.includes(a.key)) return <td key={a.key} className="na" aria-label="Não se aplica">·</td>;
                        const ok = has(modulePermissionKey(m.key, a.key));
                        return <td key={a.key} className={ok ? "yes" : "no"} aria-label={ok ? "Permitido" : "Sem permissão"}>{ok ? <Icon name="check" size="sm" /> : <Icon name="minus" size="sm" />}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="access-help">
              {PERMISSION_ACTIONS.map((a) => (<div key={a.key}><dt>{a.label}</dt><dd>{ACTION_HELP[a.key]}</dd></div>))}
            </dl>
          </section>
        </div>
      )}
    </EchoLayout>
  );
}

/** Criar ou trocar a senha estando conectado (quem entrou pelo link do convite ainda não tem senha). */
function PasswordBox() {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const short = pw.length > 0 && pw.length < 8;
  const diff = pw2.length > 0 && pw !== pw2;
  return (
    <div className="e-stack" style={{ gap: 10, paddingTop: 8, borderTop: "1px solid var(--line)" }}>
      <div>
        <span className="e-label">Senha de acesso</span>
        <p className="e-caption" style={{ margin: "2px 0 0" }}>Crie ou altere sua senha para entrar com e-mail e senha e proteger sua conta.</p>
      </div>
      <Field label="Nova senha" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={short ? "Use pelo menos 8 caracteres." : undefined} />
      <Field label="Confirmar senha" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={diff ? "As senhas não coincidem." : undefined} />
      <Button variant="secondary" icon="lock" loading={busy} disabled={pw.length < 8 || pw !== pw2} onClick={async () => {
        setBusy(true);
        try {
          const { error } = await supabase.auth.updateUser({ password: pw });
          if (error && !/same|different from the old/i.test(error.message)) throw error;
          setPw(""); setPw2("");
          toast.success("Senha salva. Use-a no próximo acesso.");
        } catch (e) {
          const m = e instanceof Error ? e.message : "";
          toast.error(/weak|pwned|leak/i.test(m) ? "Senha muito fraca ou já exposta em vazamentos. Escolha outra." : "Não foi possível salvar a senha. Saia e entre novamente, depois tente de novo.");
        } finally { setBusy(false); }
      }}>Salvar senha</Button>
    </div>
  );
}
