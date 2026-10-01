import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo do "hub do cliente": abre o mesmo cliente em Configurações → Clientes e marcas.
export const Route = createFileRoute("/clientes/$brandSlug")({
  beforeLoad: ({ params }) => { throw redirect({ to: "/agencia/configuracoes", search: { secao: "clientes", cliente: params.brandSlug } as never }); },
});
