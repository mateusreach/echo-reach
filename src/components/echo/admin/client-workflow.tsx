import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BRAND_AREAS, CLIENT_SECTIONS, loadClientWorkflow, saveClientWorkflow, type ClientWorkflow } from "@/lib/client-workflow-data";
import { listPickable } from "@/lib/team-data";
import { Checkbox, Field, Select, TextArea } from "../controls";
import { Button, EmptyState, Skeleton } from "../primitives";
export function ClientWorkflowSettings({ brandId, canEdit }: { brandId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["client-workflow", brandId], queryFn: () => loadClientWorkflow(brandId) });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable });
  const [draft, setDraft] = useState<ClientWorkflow | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setDraft(q.data); }, [q.data]);
  if (q.isError) return <EmptyState kind="error" title="Configuração indisponível" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => q.refetch()}>Tentar novamente</Button>} />;
  if (!draft) return <Skeleton h={180} />;
  return <section className="settings-section e-glass"><h2 className="e-h3">Início do cliente e avaliação interna</h2>
    <TextArea label="Mensagem de boas-vindas" value={draft.welcome} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, welcome: e.target.value })} />
    <Field label="Cobertura do plano 360 até" type="date" value={draft.coverage_until ?? ""} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, coverage_until: e.target.value || null })} />
    <Select label="Responsável pela avaliação interna" value={draft.reviewer_id ?? ""} disabled={!canEdit} options={[{ value: "", label: "Escolher avaliador" }, ...(people.data ?? []).filter((p) => !p.id.startsWith("member:")).map((p) => ({ value: p.id, label: p.name }))]} onChange={(v) => setDraft({ ...draft, reviewer_id: v || null })} />
    <div className="e-stack"><b>O que o cliente vê no Brand</b><span className="e-caption">Desmarque para esconder do cliente. A equipe continua vendo tudo.</span>{BRAND_AREAS.map(([key, label]) => <Checkbox key={key} label={label} disabled={!canEdit} checked={!draft.client_hidden.includes(key)} onChange={(checked) => setDraft({ ...draft, client_hidden: checked ? draft.client_hidden.filter((x) => x !== key) : [...draft.client_hidden, key] })} />)}</div>
    <p className="e-caption" style={{ margin: 0 }}>Like e Workspace: liberados por pessoa em Pessoas e acessos (ver, comentar, aprovar; demandas compartilhadas). No Workspace o cliente só vê tarefas marcadas “Mostrar no Workspace do cliente”.</p>
    <div className="e-stack"><b>Áreas visíveis no Espaço 360</b>{CLIENT_SECTIONS.map(([key, label]) => <Checkbox key={key} label={label} disabled={!canEdit} checked={draft.visible_sections.includes(key)} onChange={(checked) => setDraft({ ...draft, visible_sections: checked ? [...draft.visible_sections, key] : draft.visible_sections.filter((x) => x !== key) })} />)}</div>
    <Button disabled={!canEdit || busy} loading={busy} onClick={async () => { setBusy(true); try { await saveClientWorkflow(draft); await qc.invalidateQueries({ queryKey: ["client-workflow", brandId] }); toast.success("Configuração salva"); } catch { toast.error("Não foi possível salvar a configuração"); } finally { setBusy(false); } }}>Salvar configuração</Button>
  </section>;
}
