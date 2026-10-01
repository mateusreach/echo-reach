import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo: o cadastro de clientes fica em Configurações → Clientes e marcas.
export const Route = createFileRoute("/clientes/")({
  beforeLoad: () => { throw redirect({ to: "/agencia/configuracoes", search: { secao: "clientes" } as never }); },
});
