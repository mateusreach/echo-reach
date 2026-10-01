import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo: a equipe fica em Configurações → Equipe e acessos.
export const Route = createFileRoute("/agencia/equipe")({
  beforeLoad: () => { throw redirect({ to: "/agencia/configuracoes", search: { secao: "equipe" } as never }); },
});
