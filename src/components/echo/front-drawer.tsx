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
import { Field, Select, DateInput } from "./controls";
import { Icon } from "./icon";
import { StatusMenu, TaskDrawer } from "./task-drawer";
import { DONE, ensureCycle, isLateTask, listOpsFronts, listOpsTasks, patchFront, patchTask, teamProgress, CLIENT_STATUS_LABEL, type ClientStatus } from "@/lib/ops-data";
import { addDays, frontPeriod, frontRisk, RECURRENCES, RISK_LABELS, toISO } from "@/lib/workspace-data";

const TONES = { red: "late", orange: "adjust", yellow: "review", green: "done" } as const;
// A frente tem ciclo definido à mão e ainda não coberto pelo último aprovado?
const savedManual = (f: { pending_start: string | null; pending_end: string | null; approved_until: string | null }) =>
  !!(f.pending_start || f.pending_end) && !(f.pending_end && f.approved_until && f.pending_end <= f.approved_until);
const short = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

export function FrontDrawer({ frontId, onClose }: { frontId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const fronts = useQuery({ queryKey: ["ops-fronts"], queryFn: listOpsFronts, enabled: !!frontId });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: !!frontId });
  const raw = (fronts.data ?? []).find((x) => x.front.id === frontId) ?? null;
  const x = raw ? { ...raw, ...frontRisk(raw.front), period: frontPeriod(raw.front) } : null;
  const [approved, setApproved] = useState("");
  const [teamDone, setTeamDone] = useState("");
  const [clientStatus, setClientStatus] = useState<string>("");
  const [lead, setLead] = useState("");
  const [recurrence, setRecurrence] = useState("weekly");
  // Ciclo manual: quando a pessoa mexe nas datas, elas deixam de seguir o cálculo automático.
  const [manual, setManual] = useState(false);
  const [cycStart, setCycStart] = useState("");
  const [cycEnd, setCycEnd] = useState("");
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const loadedFor = useRef<string | null>(null);
  // Preenche o formulário uma vez por frente aberta (não sobrescreve o que a pessoa digita).
  useEffect(() => {
    if (!x || loadedFor.current === x.front.id) return;
    loadedFor.current = x.front.id;
    setApproved(x.front.approved_until ?? "");
    const tp = teamProgress(x.front);
    setTeamDone(tp.teamDone ?? "");
    setClientStatus(tp.clientStatus ?? "");
    setLead(String(x.front.lead_days ?? 0));
    setRecurrence(x.front.recurrence ?? "weekly");
    const isManual = savedManual(x.front);
    setManual(isManual);
    setCycStart(isManual ? x.period.start : "");
    setCycEnd(isManual ? x.period.end : "");
  }, [x?.front.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!frontId) loadedFor.current = null; }, [frontId]);

  const refresh = () => { for (const k of ["ops-fronts", "ops-tasks", "echo-home", "client-ops", "work-orders"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const open = (tasks.data ?? []).filter((t) => t.frontId === frontId && t.status !== DONE).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  // Próximo ciclo calculado a partir do que está no formulário (aprovado até + ritmo).
  const auto = x ? frontPeriod({ ...x.front, approved_until: approved || null, recurrence, pending_start: null, pending_end: null }) : null;
  const period = manual ? { start: cycStart, end: cycEnd } : auto;
  const cycleError = manual && (!cycStart || !cycEnd) ? "Informe o início e o fim do ciclo." : manual && cycEnd < cycStart ? "O fim do ciclo não pode ser antes do início." : undefined;
  const patch = () => ({
    approved_until: approved || null,
    lead_days: Math.max(0, Number(lead) || 0),
    recurrence,
    pending_start: manual ? cycStart || null : null,
    pending_end: manual ? cycEnd || null : null,
    team_done_until: teamDone || null,
    client_status: (clientStatus || null) as ClientStatus | null,
    ...(clientStatus !== (teamProgress(x?.front).clientStatus ?? "") ? { client_status_at: clientStatus ? new Date().toISOString() : null } : {}),
  });
  const saved = x && savedManual(x.front) ? x.period : null;
  const tpSaved = teamProgress(x?.front);
  const dirty = !!x && ((approved || null) !== (x.front.approved_until ?? null) || (teamDone || null) !== tpSaved.teamDone || (clientStatus || null) !== tpSaved.clientStatus || Number(lead) !== (x.front.lead_days ?? 0) || recurrence !== x.front.recurrence
    || manual !== !!saved || (manual && (cycStart !== saved?.start || cycEnd !== saved?.end)));
  const produce = approved ? toISO(addDays(new Date(`${approved}T12:00:00`), -(Number(lead) || 0))) : null;
  const editCycle = (which: "start" | "end", v: string) => {
    if (!manual && auto) { setCycStart(auto.start); setCycEnd(auto.end); }
    setManual(true);
    if (which === "start") setCycStart(v); else setCycEnd(v);
  };

  const save = async () => {
    if (!x || cycleError) return;
    setSaving(true);
    try {
      await patchFront(x.front.id, patch());
      toast.success("Frente atualizada", { description: `${x.brand.name} · ${x.front.name}` });
      loadedFor.current = null;
      refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setSaving(false); }
  };
  const cycle = async () => {
    if (!x || !period || cycleError) return;
    setCreating(true);
    try {
      // Salva primeiro o que está na tela, para a entrega usar exatamente o ciclo mostrado.
      if (dirty) { await patchFront(x.front.id, patch()); loadedFor.current = null; }
      const current = { ...x, front: { ...x.front, ...patch() }, period };
      const r = await ensureCycle(current);
      toast.success(r.created ? "Entrega do ciclo criada" : "A entrega deste ciclo já existe", { description: `${x.brand.name} · ${x.front.name} · ${short(period.start)}–${short(period.end)}` });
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
          <p>{approved ? `Conteúdo aprovado até ${short(approved)}. Começar a produzir em ${short(produce)}.` : "Ainda não há conteúdo aprovado para esta frente."}{teamDone && (!approved || teamDone > approved) ? ` A equipe já concluiu até ${short(teamDone)}${clientStatus ? ` · ${CLIENT_STATUS_LABEL[clientStatus as ClientStatus].toLowerCase()}` : ""}.` : ""}</p>
        </div>
        <div className="e-row" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="e-grow"><Field label="Aprovado até (último aprovado)" type="date" value={approved} onChange={(e) => setApproved(e.target.value)} help="A data do último post aprovado pelo cliente." /></div>
          <div style={{ width: 150 }}><Field label="Antecedência" type="number" min={0} max={60} suffix="dias" value={lead} onChange={(e) => setLead(e.target.value)} /></div>
        </div>
        <section className="coverage-team stack" style={{ gap: 10 }}>
          <span className="e-label">Equipe · já concluído, aguardando o cliente</span>
          <div className="coverage-team-fields">
            <Field label="Equipe concluiu até" type="date" value={teamDone} onChange={(e) => setTeamDone(e.target.value)} help="Último dia de conteúdo pronto e enviado, mesmo sem aprovação." />
            <Select label="Situação com o cliente" value={clientStatus} onChange={setClientStatus} options={[{ value: "", label: "Sem informação" }, ...Object.entries(CLIENT_STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
          </div>
          {teamDone && approved && teamDone <= approved && <span className="e-caption">Já está tudo aprovado até {short(approved)}: a equipe não tem nada aguardando o cliente.</span>}
        </section>

        <section className="coverage-cycle stack" style={{ gap: 12 }}>
          <div className="e-row between" style={{ gap: 10, alignItems: "center" }}>
            <span className="e-label">Próximo ciclo</span>
            <Badge tone={manual ? "review" : "glass"}>{manual ? "Datas definidas à mão" : "Calculado pelo ritmo"}</Badge>
          </div>
          <Select label="Ritmo da frente" value={recurrence} onChange={setRecurrence} options={Object.entries(RECURRENCES).map(([value, label]) => ({ value, label }))} />
          <div className="e-row" style={{ gap: 10, alignItems: "flex-start" }}>
            <div className="e-grow"><Field label="Início do ciclo" type="date" value={period?.start ?? ""} onChange={(e) => editCycle("start", e.target.value)} /></div>
            <div className="e-grow"><Field label="Fim do ciclo" type="date" value={period?.end ?? ""} min={period?.start} onChange={(e) => editCycle("end", e.target.value)} error={cycleError} /></div>
          </div>
          <div className="e-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Button variant="secondary" icon="plus" loading={creating} disabled={!!cycleError} onClick={cycle}>Criar entrega do ciclo</Button>
            {manual && <Button variant="ghost" onClick={() => setManual(false)}>Voltar ao cálculo automático</Button>}
          </div>
        </section>

        <div className="stack" style={{ gap: 6 }}>
          <span className="e-label">Tarefas abertas desta frente · {open.length}</span>
          {open.length === 0 && <span className="e-caption">Nenhuma tarefa aberta. Crie a entrega do ciclo para gerar as etapas.</span>}
          {open.slice(0, 12).map((t) => (
            <div key={t.id} className="ops-row front-task" role="button" tabIndex={0} onClick={() => setOpenTask(t.id)} onKeyDown={(e) => e.key === "Enter" && setOpenTask(t.id)}>
              <ClientLogo name={t.brand.name} size="sm" />
              <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b><span className={`e-caption${isLateTask(t) ? " t-late" : ""}`}>{t.owner ?? "Sem responsável"}{isLateTask(t) ? " · atrasada" : ""}</span></span>
              <span className="front-task-date" onClick={(e) => e.stopPropagation()}><DateInput compact aria-label={`Prazo de ${t.title}`} value={t.due ?? ""} clearable onChange={(v) => moveTask(t.id, v)} /></span>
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
