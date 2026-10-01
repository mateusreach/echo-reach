import { createFileRoute, redirect } from "@tanstack/react-router";

// A área da agência agora é a central de Configurações.
export const Route = createFileRoute("/agencia/")({
  beforeLoad: () => { throw redirect({ to: "/agencia/configuracoes", search: { secao: "agencia" } as never }); },
});
