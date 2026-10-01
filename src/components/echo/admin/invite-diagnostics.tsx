// ---------------------------------------------------------------------------
// Echo · Diagnóstico do envio de convites (Configurações → Integrações e e-mails)
// Mostra o que o servidor vê (endereço do link, chaves presentes, últimos erros),
// nunca segredos. "Enviado" = o serviço de e-mail aceitou; não prova entrega.
// ---------------------------------------------------------------------------
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert } from "../controls";
import { Badge, Button, Skeleton } from "../primitives";
import { Icon } from "../icon";
import { useAccess } from "../session";
import { isDemoMode } from "@/lib/home-data";

type Diag = { origin: string | null; originProblem: string | null; siteUrlConfigured: boolean; serverKeysPresent: boolean; sent: number; failures: { email: string; error: string | null; at: string }[]; lastSentAt: string | null };

export function InviteDiagnostics() {
  const { session } = useAccess();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const q = useQuery({
    queryKey: ["invite-diagnostics"],
    enabled: ready && !!session?.isAdmin,
    retry: 0,
    queryFn: async (): Promise<Diag> => {
      if (isDemoMode()) return { origin: window.location.origin, originProblem: "Modo demonstração: nenhum e-mail sai daqui.", siteUrlConfigured: false, serverKeysPresent: false, sent: 0, failures: [], lastSentAt: null };
      const { inviteDiagnostics } = await import("@/lib/team-invites.functions");
      return (await inviteDiagnostics()) as Diag;
    },
  });
  if (!session?.isAdmin) return null;
  if (!q.data) return q.isError
    ? <Alert kind="danger" title="Não foi possível ler o diagnóstico de convites" actions={<Button size="sm" variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>}>{q.error instanceof Error ? q.error.message : "O servidor não respondeu."}</Alert>
    : <Skeleton h={160} r={20} />;
  const d = q.data;
  const ok = !d.originProblem && d.serverKeysPresent;
  return (
    <section className="settings-section e-glass">
      <header className="e-row between" style={{ gap: 12, alignItems: "flex-start" }}>
        <div><h2 className="e-h3" style={{ margin: 0 }}>Convites por e-mail</h2><p className="e-small" style={{ margin: "4px 0 0" }}>Os convites saem pelo serviço de e-mail do login (Auth). Notificações do Like são outro serviço.</p></div>
        <Badge tone={ok ? "done" : "late"} dot>{ok ? "Pronto para enviar" : "Precisa de ajuste"}</Badge>
      </header>
      <div className="diag-list">
        <div className="diag-row"><Icon name={d.origin && !d.originProblem ? "check" : "alert"} /><span className="e-grow"><b>Endereço do link no e-mail</b><span className="e-caption" style={{ display: "block" }}>{d.originProblem ?? d.origin}{d.siteUrlConfigured ? " · definido em SITE_URL" : ""}</span></span></div>
        <div className="diag-row"><Icon name={d.serverKeysPresent ? "check" : "alert"} /><span className="e-grow"><b>Chaves do servidor</b><span className="e-caption" style={{ display: "block" }}>{d.serverKeysPresent ? "Presentes (não são exibidas)." : "Faltam variáveis do servidor para enviar convites."}</span></span></div>
        <div className="diag-row"><Icon name="send" /><span className="e-grow"><b>Convites aguardando aceite</b><span className="e-caption" style={{ display: "block" }}>{d.sent}{d.lastSentAt ? ` · último envio ${new Date(d.lastSentAt).toLocaleString("pt-BR")}` : " · nenhum enviado ainda"}</span></span></div>
      </div>
      {d.failures.length > 0 && <Alert kind="warn" title="Últimas falhas de envio">{d.failures.map((f) => <span key={f.email + f.at} style={{ display: "block" }}><b>{f.email}</b>: {f.error ?? "erro sem detalhe"}</span>)}</Alert>}
      <details className="diag-help">
        <summary>Como ativar e conferir o envio</summary>
        <ol>
          <li>No Lovable Cloud, em autenticação, confira se o envio de e-mails está ligado e qual remetente é usado. Com domínio próprio, configure o SMTP do domínio (SPF/DKIM).</li>
          <li>Libere o endereço publicado do Echo nas URLs de redirecionamento do Auth, incluindo <code>/auth</code> e <code>/convite</code>.</li>
          <li>Para usar um domínio próprio no link, defina a variável de servidor <code>SITE_URL</code> com o endereço https oficial.</li>
          <li>Teste com um e-mail seu: cadastre a pessoa, envie pela linha, abra o e-mail, crie a senha e aceite em /convite.</li>
        </ol>
      </details>
    </section>
  );
}
