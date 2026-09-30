import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "./primitives";
import { dispatchSpaceWork } from "@/lib/space-data";

export function DispatchSpaceWork({ brand, id, type, title, description, due }: { brand: { id: string; slug: string }; id: string; type: "tarefa" | "tarefa_reuniao"; title: string; description?: string | null; due?: string | null }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  return <Button size="sm" variant="secondary" icon={sent ? "check" : "send"} loading={busy} disabled={sent} onClick={async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await dispatchSpaceWork({ brand, id, type, title, description, due });
      setSent(true);
      for (const key of ["work-orders", "client-ops", "ops-tasks", "portfolio", "echo-home", "space"]) void qc.invalidateQueries({ queryKey: [key] });
      toast.success(result.created ? "Demanda criada no Workspace" : "Esta demanda já está no Workspace", { description: "Abra a operação do cliente para definir etapas e responsáveis." });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível encaminhar ao Workspace."); }
    finally { setBusy(false); }
  }}>{sent ? "No Workspace" : "Enviar ao Workspace"}</Button>;
}
