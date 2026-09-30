import { createFileRoute, redirect } from "@tanstack/react-router";

// O calendário foi unido à agenda (dia, 3 dias, semana e mês na mesma página).
export const Route = createFileRoute("/workspace/cronograma")({
  beforeLoad: () => { throw redirect({ to: "/workspace/agenda" }); },
});
