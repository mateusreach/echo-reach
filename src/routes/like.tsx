import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleGate } from "@/components/echo/module-gate";

// Toda rota /like/* passa por aqui: com o Like suspenso, nenhuma tela do módulo é montada.
export const Route = createFileRoute("/like")({
  component: () => <ModuleGate module="like"><Outlet /></ModuleGate>,
});
