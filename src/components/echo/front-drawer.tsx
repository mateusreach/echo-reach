// ---------------------------------------------------------------------------
// Echo · Frente em edição rápida (Controle e Home)
// Tudo o que a equipe precisa para não deixar a cobertura vencer, sem trocar de
// página: ajustar o último aprovado e a antecedência, mexer no prazo e no
// status das tarefas abertas da frente e criar a entrega do próximo ciclo.
// ---------------------------------------------------------------------------
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "./overlays";
import { Badge, Button, ClientLogo, EmptyState } from "./primitives";
import { Field } from "./controls";
import { Icon } from "./icon";
import { StatusMenu, TaskDrawer } from "./task-drawer";
import { DONE, ensureCycle, isLateTask, listOpsFronts, listOpsTasks, patchFront, patchTask } from "@/lib/ops-data";
import { addDays, frontPeriod, frontRisk, RISK_LABELS, toISO } from "@/lib/workspace-data";

const TONES = { red: "late", orange: "adjust", yellow: "review", green: "done" } as const;
const short = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

export function FrontDrawer({ frontId, onClose }: { frontId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const fronts = useQuery({ queryKey: ["ops-fronts"], queryFn: listOpsFronts, enabled: !!frontId });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: !!frontId });
  const raw = (fronts.data ?? []).find((x) => x.front.id === frontId) ?? null;
  const x = raw ? { ...raw, ...frontRisk(raw.front), period: frontPeriod(raw.front) } : null;
  const [approved, setApproved] = useState("");
  const [lead, setLead] = useState("");
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const loadedFor = useRef<string | null>(null);
  // Preenche o formulário uma vez por frente aberta (não sobrescreve o que a pessoa digita).
  useEffect(() => {
    if (!x || loadedFor.current === x.front.id) return;
    loadedFor.current = x.front.id;
    setApproved(x.front.approved_until ?? "");
    setLead(String(x.front.lead_days ?? 0));
  }, [x?.front.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!frontId) loadedFor.current = null; }, [frontId]);

  const refresh = () => { for (const k of ["ops-fronts", "ops-tasks", "echo-home", "client-ops", "work-orders"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const open = (tasks.data ?? []).filter((t) => t.frontId === frontId && t.status !== DONE).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const dirty = !!x && ((approved || null) !== (x.front.approved_until ?? null) || Number(lead) !== (x.front.lead_days ?? 0));
  const produce = x?.front.approved_until ? toISO(addDays(new Date(`${x.front.approved_until}T12:00:00`), -(x.front.lead_days ?? 0))) : null;

  const save = async () => {
    if (!x) return;
    setSaving(true);
    try {
      await patchFront(x.front.id, { approved_until: approved || null, lead_days: Math.max(0, Number(lead) || 0) });
      toast.success("Frente atualizada", { description: `${x.brand.name} · ${x.front.name}` });
      loadedFor.current = null;
      refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setSaving(false); }
  };
  const cycle = async () => {
    if (!x) return;
    setCreating(true);
    try {
      const r = await ensureCycle(x);
      toast.success(r.created ? "Entrega do ciclo criada" : "A entrega deste ciclo já existe", { description: `${x.brand.name} · ${x.front.name} · ${short(x.period.start)}–${short(x.period.end)}` });
      refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível criar a entrega."); } finally { setCreating(false); }
  };
  const moveTask = async (id: string, due: string) => {
    try { await patchTask(id, { due: due || null }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível mudar o prazo."); }
  };

  return <>
    <Drawer open={!!frontId} onClose={onClose} eyebrow="Controle de cobertura" title={x ? `${x.brand.name} · ${x.front.name}` : "Frente"}
      footer={x ? <><Link to={`/workspace/cliente/${x.brand.slug}` as never} className="e-btn ghost"><Icon name="arrowUpRight" size="sm" /> Operação do cliente</Link><Button icon="check" loading={saving} disabled={!dirty} onClick={save}>Salvar</Button></> : undefined}>
      {!x ? (fronts.isLoading ? <p className="e-caption">Carregando…</p> : <EmptyState compact kind="search" title="Frente não encontrada" actions={<Link to="/workspace/controle" className="e-btn secondary sm">Abrir o Controle</Link>} />) : <>
        <div className="coverage-detail-summary">
          <Badge tone={TONES[x.level]} dot>{RISK_LABELS[x.level]}</Badge>
          <p>{x.front.approved_until ? `Conteúdo aprovado até ${short(x.front.approved_until)}. Começar a produzir em ${short(produce)}.` : "Ainda não há conteúdo aprovado para esta frente."}</p>
        </div>
        <div className="e-row" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="e-grow"><Field label="Aprovado até (último aprovado)" type="date" value={approved} onChange={(e) => setApproved(e.target.value)} help="A data do último post aprovado pelo cliente." /></div>
          <div style={{ width: 150 }}><Field label="Antecedência" type="number" min={0} max={60} suffix="dias" value={lead} onChange={(e) => setLead(e.target.value)} /></div>
        </div>

        <section className="coverage-cycle">
          <span className="e-label">Próximo ciclo</span>
          <h4>{short(x.period.start)} — {short(x.period.end)}</h4>
          <Button variant="secondary" icon="plus" loading={creating} onClick={cycle}>Criar entrega do ciclo</Button>
        </section>

        <div className="stack" style={{ gap: 6 }}>
          <span className="e-label">Tarefas abertas desta frente · {open.length}</span>
          {open.length === 0 && <span className="e-caption">Nenhuma tarefa aberta. Crie a entrega do ciclo para gerar as etapas.</span>}
          {open.slice(0, 12).map((t) => (
            <div key={t.id} className="ops-row front-task" role="button" tabIndex={0} onClick={() => setOpenTask(t.id)} onKeyDown={(e) => e.key === "Enter" && setOpenTask(t.id)}>
              <ClientLogo name={t.brand.name} size="sm" />
              <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><span className={`e-caption${isLateTask(t) ? " t-late" : ""}`}>{t.owner ?? "Sem responsável"}{isLateTask(t) ? " · atrasada" : ""}</span></span>
              <input className="front-task-date" type="date" aria-label={`Prazo de ${t.title}`} value={t.due ?? ""} onClick={(e) => e.stopPropagation()} onChange={(e) => moveTask(t.id, e.target.value)} />
              <span onClick={(e) => e.stopPropagation()}><StatusMenu task={t} onChanged={refresh} /></span>
            </div>
          ))}
          {open.length > 12 && <Link to={`/workspace/cliente/${x.brand.slug}` as never} className="e-link">Ver as {open.length} tarefas no cliente</Link>}
        </div>
      </>}
    </Drawer>
    <TaskDrawer task={(tasks.data ?? []).find((t) => t.id === openTask) ?? null} onClose={() => setOpenTask(null)} onChanged={refresh} />
  </>;
}
