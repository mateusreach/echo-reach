import { createFileRoute } from "@tanstack/react-router";
import { ClientsAdmin } from "@/components/echo/admin/clients-admin";

export const Route = createFileRoute("/clientes/")({
  component: ClientsAdmin,
});
