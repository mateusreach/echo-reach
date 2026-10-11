// ---------------------------------------------------------------------------
// Echo · Configurações · Responsáveis fixos
// Um lugar só: quem faz cada tipo de etapa em todos os clientes e as exceções
// por cliente. Novas demandas já nascem atribuídas (e a pessoa é avisada).
// ---------------------------------------------------------------------------
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listExecTemplates } from "@/lib/settings-data";
import { listPickable } from "@/lib/team-data";
import { listPortfolio } from "@/lib/clients-data";
import { saveClientTaskOwner } from "@/lib/workspace-data";
import { resolveOwnerId } from "@/lib/ops-data";
import { isDemoMode } from "@/lib/home-data";
import { addDemoException, listClientExceptions, listOwnerDefaults, saveOwnerDefault } from "@/lib/task-owners-data";
import { Button, EmptyState, Skeleton } from "../primitives";
import { Field, Select } from "../controls";
import { Icon } from "../icon";

const norm = (t: string) => t.trim().toLowerCase();
const isInternalStep = (t: string) => /^avaliação interna(?:\s|$)/i.test(t.trim());

export function TaskOwnersAdmin({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const defaults = useQuery({ queryKey: ["owner-defaults"], queryFn: listOwnerDefaults });
  const exceptions = useQuery({ queryKey: ["owner-exceptions"], queryFn: listClientExceptions });
  const templates = useQuery({ queryKey: ["exec-templates"], queryFn: listExecTemplates, staleTime: 60_000 });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const clients = useQuery({ queryKey: ["portfolio"], queryFn: listPortfolio, staleTime: 60_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [ex, setEx] = useState({ client: "", title: "", owner: "" });

  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const titles = useMemo(() => {
    const all = [...(templates.data ?? []).flatMap((t) => t.tasks.map((x) => x.title)), ...(defaults.data ?? []).map((d) => d.task_title)].filter((t) => t.trim() && !isInternalStep(t));
    return [...new Map(all.map((t) => [norm(t), t.trim()] as const)).values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [templates.data, defaults.data]);

  if (defaults.isError) return <EmptyState kind="error" title="Responsáveis indisponíveis" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => defaults.refetch()}>Tentar novamente</Button>} />;
  if (defaults.isLoading || templates.isLoading) return <Skeleton h={260} r={22} />;

  const refresh = () => { for (const k of ["owner-defaults", "owner-exceptions", "client-ops"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const current = (title: string) => (defaults.data ?? []).find((d) => norm(d.task_title) === norm(title));

  const saveDefault = async (title: string, ownerId: string | null, days: number | null) => {
    setBusy(title);
    try {
      const person = team.find((p) => p.id === ownerId);
      await saveOwnerDefault(title, { id: ownerId, name: person?.name ?? null }, days);
      toast.success(person ? `${title} → ${person.name}` : `${title}: sem responsável fixo`);
      refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(null); }
  };

  const addException = async () => {
    const client = (clients.data ?? []).find((c) => c.id === ex.client);
    const person = team.find((p) => p.id === ex.owner);
    if (!client || !ex.title || !person) return;
    setBusy("exception");
    try {
      if (isDemoMode()) addDemoException({ brand_id: client.id, brand_name: client.name, brand_slug: client.slug, task_title: ex.title, owner_id: person.id, owner_name: person.name, days_before: null });
      else await saveClientTaskOwner({ brandId: client.id, taskTitle: ex.title, ownerName: person.name, ownerId: (await resolveOwnerId(person.name)) ?? person.id, daysBefore: null });
      toast.success(`${ex.title} de ${client.name} → ${person.name}`);
      setEx({ client: "", title: "", owner: "" });
      refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar a exceção."); } finally { setBusy(null); }
  };

  return (
    <div className="stack-lg">
      <section className="settings-section e-glass">
        <header>
          <h2 className="e-h3" style={{ margin: 0 }}>Padrão da agência</h2>
          <p className="e-small" style={{ margin: "4px 0 0" }}>Quem faz cada tipo de etapa em todos os clientes. Ao criar uma demanda, a etapa já nasce com essa pessoa e ela recebe uma notificação. Salva ao escolher.</p>
        </header>
        <div className="owner-table" role="table" aria-label="Responsável por tipo de etapa">
          <div className="owner-row head" role="row"><span role="columnheader">Etapa</span><span role="columnheader">Responsável</span><span role="columnheader">Dias antes</span></div>
          {titles.map((title) => {
            const d = current(title);
            return (
              <div key={norm(title)} className="owner-row" role="row">
                <b role="cell">{title}</b>
                <div role="cell"><Select value={d?.owner_id ?? ""} disabled={!canEdit || busy === title} onChange={(v) => saveDefault(title, v || null, d?.days_before ?? null)}
                  options={[{ value: "", label: "Sem responsável fixo" }, ...team.map((p) => ({ value: p.id, label: p.name }))]} /></div>
                <div role="cell"><input className="e-input sm tnum" type="number" min={0} max={60} disabled={!canEdit || busy === title} defaultValue={d?.days_before ?? ""} key={`${title}-${d?.days_before ?? ""}`} aria-label={`Dias antes do prazo para ${title}`}
                  onBlur={(e) => { const raw = e.target.value; const days = raw === "" ? null : Number(raw); if ((d?.days_before ?? null) !== days) saveDefault(title, d?.owner_id ?? null, days); }} /></div>
              </div>
            );
          })}
        </div>
        {canEdit && <div className="cd-form">
          <Field label="Outra etapa" placeholder="Ex.: Fotos, Tráfego" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          <Button variant="secondary" icon="plus" disabled={!newTitle.trim() || titles.some((t) => norm(t) === norm(newTitle))} onClick={async () => { await saveDefault(newTitle.trim(), null, 0); setNewTitle(""); }}>Adicionar etapa</Button>
        </div>}
      </section>

      <section className="settings-section e-glass">
        <header>
          <h2 className="e-h3" style={{ margin: 0 }}>Exceções por cliente</h2>
          <p className="e-small" style={{ margin: "4px 0 0" }}>Quando um cliente tem outra pessoa numa etapa (ex.: os vídeos da Gabi ficam com o João). A exceção vence o padrão.</p>
        </header>
        {exceptions.isLoading ? <Skeleton h={80} r={14} /> : (exceptions.data ?? []).length === 0 ? <p className="e-caption" style={{ margin: 0 }}>Nenhuma exceção: todos os clientes seguem o padrão.</p> : (
          <div className="owner-table" role="table" aria-label="Exceções por cliente">
            <div className="owner-row head" role="row"><span role="columnheader">Cliente · etapa</span><span role="columnheader">Responsável</span><span role="columnheader" /></div>
            {(exceptions.data ?? []).map((r) => (
              <div key={`${r.brand_id}-${r.task_title}`} className="owner-row" role="row">
                <b role="cell">{r.brand_name} · {r.task_title}</b>
                <span role="cell">{r.owner_name ?? "Padrão"}{r.days_before !== null ? ` · ${r.days_before} dias antes` : ""}</span>
                <span role="cell"><Link to={`/workspace/cliente/${r.brand_slug}` as never} search={{ tab: "responsaveis" } as never} className="e-link">Editar <Icon name="arrowRight" size="sm" /></Link></span>
              </div>
            ))}
          </div>
        )}
        {canEdit && <div className="cd-form">
          <Select label="Cliente" value={ex.client} onChange={(v) => setEx({ ...ex, client: v })} options={[{ value: "", label: "Escolher" }, ...(clients.data ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
          <Select label="Etapa" value={ex.title} onChange={(v) => setEx({ ...ex, title: v })} options={[{ value: "", label: "Escolher" }, ...titles.map((t) => ({ value: t, label: t }))]} />
          <Select label="Responsável" value={ex.owner} onChange={(v) => setEx({ ...ex, owner: v })} options={[{ value: "", label: "Escolher" }, ...team.map((p) => ({ value: p.id, label: p.name }))]} />
          <Button icon="plus" loading={busy === "exception"} disabled={!ex.client || !ex.title || !ex.owner} onClick={addException}>Adicionar exceção</Button>
        </div>}
      </section>
    </div>
  );
}
