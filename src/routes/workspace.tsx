import { ClientWorkspace } from "@/components/echo/client-workspace";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { goToLogin } from "@/lib/login-redirect";
import { useEffect } from "react";
import { EchoBlocked, EchoLayout, EchoLoading, EchoSubnav } from "@/components/echo/layout";
import { WORKSPACE_DENY_PERMISSION } from "@/lib/agency-data";
import { isLeader } from "@/lib/leadership-data";
import { useEchoSession } from "@/components/echo/session";
import { isDemoMode } from "@/lib/home-data";


export const Route = createFileRoute("/workspace")({ component: WorkspaceLayout });

/**
 * Navegação principal do Workspace: os processos do dia a dia, em ordem de uso.
 * Hoje (quadro do dia) → Demandas → Avaliações → Direção (pedir conversa) → Agenda → Agendamentos → Clientes → Controle.
 */
const PRIMARY = [
  { to: "/workspace", label: "Hoje", exact: true, icon: "home" },
  { to: "/workspace/demandas", label: "Demandas", icon: "kanban" },
  { to: "/workspace/avaliacoes", label: "Avaliações", icon: "eye" },
  { to: "/workspace/direcao", label: "Direção", icon: "compass" },
  { to: "/workspace/agenda", label: "Agenda", icon: "calendar" },
  { to: "/workspace/agendamentos", label: "Agendamentos", icon: "grid" },
  { to: "/workspace/clientes", label: "Clientes", icon: "briefcase" },
  { to: "/workspace/controle", label: "Controle", icon: "chart" },
] as const;
const LEADERSHIP = { to: "/workspace/lideranca", label: "Liderança", icon: "target" } as const;

/** Menos usados: continuam acessíveis, sem disputar a navegação principal. */
const SECONDARY = [
  { to: "/workspace/rotinas", label: "Rotinas", icon: "refresh" },
  { to: "/workspace/metas", label: "Metas", icon: "flag" },
  { to: "/agencia/comunicacao", label: "Comunicação", icon: "message" },
] as const;

/**
 * Shell nativo do Workspace (React/TanStack): mesma sessão, mesmo design system
 * e mesmos dados do Reach Echo. Equipe e configurações globais ficam no Echo.
 */
function WorkspaceLayout() {
  const navigate = useNavigate();
  // Reaproveita a sessão já carregada pelo Echo (em cache): entrar no Workspace não refaz a verificação de acesso.
  const q = useEchoSession();
  const s = q.data;
  const demo = s?.mode === "demo" || isDemoMode();
  useEffect(() => { if (s && s.mode === "live" && !s.signedIn) goToLogin(navigate as never); }, [s, navigate]);

  if (q.isError) return <EchoBlocked title="Não foi possível abrir o Workspace" text={`Não foi possível abrir o Workspace: ${(q.error as Error).message}`} onRetry={() => q.refetch()} />;
  if (!s || !s.signedIn) return <EchoLoading label="Carregando Workspace…" />;
  if (s.role === "team" && s.permissions.includes(WORKSPACE_DENY_PERMISSION)) return <EchoBlocked title="Não foi possível abrir o Workspace" text="O acesso ao Workspace foi desativado para este colaborador nas permissões da equipe." onRetry={() => q.refetch()} />;
  const client = s.role === "client";
  if (client) return <ClientWorkspace />;

  return (
    <EchoLayout
      env="workspace"
      wide
      demoData={demo}
      nav={<EchoSubnav label="Workspace" items={[...PRIMARY.map((i) => ({ ...i })), ...(isLeader(s) ? [{ ...LEADERSHIP }] : [])]} secondary={SECONDARY.map((i) => ({ ...i }))} />}
    >
      <Outlet />
    </EchoLayout>
  );
}
