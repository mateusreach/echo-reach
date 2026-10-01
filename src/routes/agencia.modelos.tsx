import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo: modelos de plano ficam em Configurações → Modelos de plano.
export const Route = createFileRoute("/agencia/modelos")({
  beforeLoad: () => { throw redirect({ to: "/agencia/configuracoes", search: { secao: "modelos" } as never }); },
});
