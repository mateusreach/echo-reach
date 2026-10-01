import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo: processos da equipe ficam em Configurações → Processos da equipe.
export const Route = createFileRoute("/workspace/configuracoes")({
  beforeLoad: () => { throw redirect({ to: "/agencia/configuracoes", search: { secao: "processos" } as never }); },
});
