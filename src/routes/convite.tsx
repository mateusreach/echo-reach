import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { EchoLogo } from "@/components/echo/logo";
import { Badge, Button, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { isDemoMode } from "@/lib/home-data";

export const Route = createFileRoute("/convite")({
  head: () => ({ meta: [{ title: "Convite · Echo" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AcceptInvite,
});

type MyInvite = { id: string; organization_name: string; name: string | null; job_title: string | null; role: string; expires_at: string | null; expired: boolean };
const ROLE: Record<string, string> = { agency_admin: "Administrador", agency_member: "Colaborador" };

/** Aceite explícito: a conta logada precisa ser do mesmo e-mail do convite (validado no servidor). */
function AcceptInvite() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    setReady(true);
    if (isDemoMode()) { setEmail("demo@reach.test"); return; }
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) { navigate({ to: "/auth", search: { redirect: "/convite" } as never }); return; }
      setEmail(data.session.user.email ?? null);
    });
  }, [navigate]);
  const q = useQuery({
    queryKey: ["my-invites", email],
    enabled: ready && !!email,
    queryFn: async (): Promise<MyInvite[]> => {
      if (isDemoMode()) return [];
      const { data, error } = await (supabase as any).rpc("echo_my_invites");
      if (error) throw error;
      return data ?? [];
    },
  });
  const accept = async (inv: MyInvite) => {
    setBusy(inv.id);
    try {
      const { data, error } = await (supabase as any).rpc("echo_accept_agency_invite", { p_invite: inv.id });
      if (error) throw error;
      toast.success(`Você entrou na equipe ${inv.organization_name}`, { description: data?.tasks_linked ? `${data.tasks_linked} tarefa(s) que já eram suas foram ligadas à sua conta.` : "Seu trabalho já está no Início." });
      await qc.invalidateQueries();
      navigate({ to: "/" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível aceitar o convite.");
    } finally { setBusy(null); }
  };
  const list = q.data ?? [];
  return (
    <div className="auth-page invite-page">
      <div className="invite-card e-glass">
        <EchoLogo size={28} />
        {!email || q.isLoading ? <Skeleton h={160} r={20} /> : q.isError ? (
          <EmptyState kind="error" title="Não foi possível ler seus convites" text={q.error instanceof Error ? q.error.message : undefined} actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>} />
        ) : list.length === 0 ? (
          <EmptyState icon="send" title="Nenhum convite aberto para este e-mail" text={`Você entrou como ${email}. Se o convite foi para outro endereço, saia e entre com ele. Convites cancelados ou já usados não aparecem aqui.`}
            actions={<><Link to="/" className="e-btn secondary">Ir para o início</Link><Button variant="ghost" onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }}>Sair</Button></>} />
        ) : (
          <div className="stack" style={{ gap: 14 }}>
            <h1 className="e-h2" style={{ margin: 0 }}>Aceitar convite</h1>
            <p className="e-small" style={{ margin: 0 }}>Conta: <b>{email}</b></p>
            {list.map((inv) => (
              <div key={inv.id} className="invite-offer">
                <span className="e-grow">
                  <b style={{ display: "block" }}>Equipe {inv.organization_name}</b>
                  <span className="e-caption">{[inv.job_title, ROLE[inv.role] ?? inv.role].filter(Boolean).join(" · ")}{inv.expires_at ? ` · vale até ${new Date(inv.expires_at).toLocaleDateString("pt-BR")}` : ""}</span>
                </span>
                {inv.expired ? <Badge tone="adjust" icon="clock">Expirado · peça um novo</Badge>
                  : <Button icon="check" loading={busy === inv.id} disabled={!!busy} onClick={() => accept(inv)}>Aceitar e entrar</Button>}
              </div>
            ))}
            <p className="e-caption" style={{ margin: 0 }}><Icon name="lock" size="sm" /> Ao aceitar, sua conta passa a fazer parte da equipe com o papel e as permissões definidos pelo administrador.</p>
          </div>
        )}
      </div>
    </div>
  );
}
