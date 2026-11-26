import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { ModuleGate } from "@/components/echo/module-gate";
import { useAccess } from "@/components/echo/session";

// Toda rota /like/* passa por aqui: com o Like suspenso, nenhuma tela do módulo é montada.
// Exceção: o calendário de posts (home) e o planejamento do cliente, para a equipe. Ele usa tabelas próprias (não as do Like);
// só o envio para aprovação depende do Like e continua bloqueado no servidor.
export const Route = createFileRoute("/like")({
  component: LikeLayout,
});

function LikeLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { isTeam } = useAccess();
  const planning = /^\/like\/?$/.test(path) || /^\/like\/[^/]+\/calendario\/?$/.test(path);
  return <ModuleGate module="like" allowWhileSuspended={planning && !!isTeam}><Outlet /></ModuleGate>;
}
