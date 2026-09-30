import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
import { listPickable } from "@/lib/team-data";
import { Panel } from "./blocks";
import { Button, EmptyState } from "./primitives";
import { Field, Select } from "./controls";
import { Drawer } from "./overlays";

type Request = { id: string; title: string; description: string | null; due_date: string | null; brands: { name: string; slug: string } };
export function RequestInbox() {
  const qc = useQueryClient();
  const [request, setRequest] = useState<Request | null>(null);
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["request-inbox"], queryFn: async (): Promise<Request[]> => { if (isDemoMode()) return []; const { data, error } = await supabase.from("solicitacoes").select("id,title,description,due_date,brands!inner(name,slug)").in("status", ["nova", "em_analise", "aprovada"]).order("created_at"); if (error) throw error; return data as unknown as Request[]; } });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, enabled: !!request });
  return <>
    <Panel title="Solicitações para delegar" icon="inbox" count={q.data?.length}>
      {q.isError ? <EmptyState compact kind="error" title="Não foi possível carregar as solicitações" actions={<Button onClick={() => q.refetch()}>Tentar novamente</Button>} /> : q.isLoading ? <p className="e-caption">Carregando solicitações…</p> : q.data?.length ? q.data.slice(0, 8).map((r) => <div key={r.id} className="ops-row"><span className="e-grow"><b>{r.title}</b><small className="e-caption" style={{ display: "block" }}>{r.brands.name}{r.due_date ? ` · ${r.due_date.split("-").reverse().join("/")}` : ""}</small></span><Button size="sm" onClick={() => { setRequest(r); setOwner(""); setDue(r.due_date ?? ""); }}>Delegar</Button><Link to={`/workspace/cliente/${r.brands.slug}` as never} className="e-link">Abrir</Link></div>) : <EmptyState compact icon="checkCircle" title="Nenhum pedido aguardando delegação" />}
    </Panel>
    <Drawer open={!!request} onClose={() => !busy && setRequest(null)} title="Delegar solicitação" eyebrow={request?.brands.name} footer={<><Button variant="ghost" onClick={() => setRequest(null)} disabled={busy}>Cancelar</Button><Button disabled={!owner} loading={busy} onClick={async () => { if (!request) return; setBusy(true); try { const { error } = await supabase.rpc("echo_assign_request", { p_request_id: request.id, p_owner_id: (owner.startsWith("member:") ? null : owner) as unknown as string, p_member_id: owner.startsWith("member:") ? owner.slice(7) : undefined, p_due_date: due || undefined }); if (error) throw error; toast.success("Solicitação delegada", { description: "A tarefa aparece na agenda do responsável." }); for (const key of ["request-inbox", "ops-tasks", "work-orders", "client-ops", "echo-home", "space", "team"]) void qc.invalidateQueries({ queryKey: [key] }); setRequest(null); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível delegar. Verifique a atualização do banco."); } finally { setBusy(false); } }}>Delegar</Button></>}>
      <b>{request?.title}</b><p className="e-small">{request?.description}</p>
      <Select label="Responsável" value={owner} onChange={setOwner} options={(people.data ?? []).map((p) => ({ value: p.id, label: `${p.name}${p.id.startsWith("member:") ? " · cadastro operacional" : ""}` }))} />
      <Field label="Prazo interno" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      {people.isError && <p role="alert">Não foi possível carregar a equipe.</p>}
    </Drawer>
  </>;
}
