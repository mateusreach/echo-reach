// ---------------------------------------------------------------------------
// Echo · Rotinas fixas da equipe (série). Cada rotina é uma regra: todo dia, dias úteis,
// dias da semana, a cada 15 dias ou todo mês, com início, fim opcional e o que fazer em
// feriado. As ocorrências (o que acontece em cada dia) são calculadas e só ganham registro
// quando alguém age nelas em Hoje/Agenda, então concluir hoje nunca conclui amanhã.
// ---------------------------------------------------------------------------
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Avatar, Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Chip, DateInput, Field, Segmented, Select, Switch, TextArea } from "./controls";
import { Drawer, Modal } from "./overlays";
import { Icon } from "./icon";
import { listPickable } from "@/lib/team-data";
import {
  deleteRoutine, describeRoutine, FREQUENCIES, listRoutines, normalizeRoutine, OFF_DAY_POLICIES, saveRoutine, splitRoutine, WEEKDAYS,
  type Completion, type Frequency, type Routine, type RoutineInput, type RoutineKind,
} from "@/lib/agenda-data";
import { routineDates } from "@/lib/ical";
import { addDays, toISO, today } from "@/lib/workspace-data";

const blank = (): RoutineInput => ({ title: "", description: null, frequency: "dias_uteis", weekday: 1, month_day: 1, start_date: toISO(today()), start_time: "09:00", duration_min: 30, people: [], active: true, weekdays: [1], end_date: null, kind: "tarefa", completion: "equipe", owner_id: null, brand_ids: [], off_days: "manter", parent_id: null });
/** No formulário, "semanal" antigo aparece como "dias da semana" com um dia marcado. */
const toForm = (r: Routine): RoutineInput => { const { id: _i, created_at: _c, ...d } = r; return d.frequency === "semanal" ? { ...d, frequency: "dias_semana", weekdays: [d.weekday ?? 1] } : d; };
const RULE_KEYS = ["frequency", "weekday", "weekdays", "month_day", "start_time", "duration_min", "off_days", "kind", "completion"] as const;
const ruleChanged = (a: RoutineInput, b: RoutineInput) => { try { const x = normalizeRoutine(a), y = normalizeRoutine(b); return RULE_KEYS.some((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])); } catch { return true; } };
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function TeamRoutines() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["team-routines"], queryFn: listRoutines });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const clients = useQuery({ queryKey: ["client-identities"], queryFn: async () => { const { listClientIdentities } = await import("@/lib/client-identity"); return listClientIdentities(); }, staleTime: 120_000 });
  const [edit, setEdit] = useState<{ id: string | null; d: RoutineInput; orig: Routine | null } | null>(null);
  const [scope, setScope] = useState<{ from: string } | null>(null);
  const [removing, setRemoving] = useState<Routine | null>(null);
  const [ending, setEnding] = useState<{ r: Routine; date: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const nameOf = (id: string) => team.find((p) => p.id === id)?.name ?? "Pessoa";
  // Rotinas mudam Hoje, Agenda e o link do Google: atualiza tudo que depende delas.
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["team-routines"] }); void qc.invalidateQueries({ queryKey: ["routine-occ"] }); };
  const todayISO = toISO(today());
  const from = todayISO, to = toISO(addDays(today(), 62));

  if (q.isLoading) return <Skeleton h={220} r={22} />;
  if (q.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Rotinas indisponíveis" text="Verifique a conexão e tente de novo." actions={<Button onClick={() => q.refetch()}>Tentar novamente</Button>} /></div>;
  const list = q.data ?? [];
  const ended = (r: Routine) => !!r.end_date && r.end_date < todayISO;
  const current = list.filter((r) => r.active && !ended(r));
  const stopped = list.filter((r) => !r.active || ended(r));

  const run = async (fn: () => Promise<unknown>, ok: string, desc?: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok, desc ? { description: desc } : undefined); refresh(); return true; }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar a rotina."); return false; }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!edit) return;
    // Mudou a regra de uma série que já está rodando: pergunta se vale para o passado também.
    if (edit.orig && edit.orig.start_date < todayISO && ruleChanged(toForm(edit.orig), edit.d) && !scope) { setScope({ from: todayISO }); return; }
    if (await run(() => saveRoutine(edit.id, edit.d), edit.id ? "Rotina atualizada" : "Rotina criada", describeRoutine(normalizeRoutine(edit.d)))) setEdit(null);
  };
  const saveFrom = async (when: string | null) => {
    if (!edit?.orig) return;
    const ok = when
      ? await run(() => splitRoutine(edit.orig!, when, edit.d), "Rotina atualizada daqui em diante", `As ocorrências antes de ${dmy(when)} ficam como eram.`)
      : await run(() => saveRoutine(edit.id, edit.d), "Rotina corrigida", "A regra nova vale para a série inteira.");
    if (ok) { setScope(null); setEdit(null); }
  };

  const item = (r: Routine) => {
    const next = r.active && !ended(r) ? routineDates(r, from, to)[0] : null;
    return (
      <article key={r.id} className={`routine-item e-glass${r.active && !ended(r) ? "" : " paused"}`}>
        <span className="routine-ic"><Icon name={r.kind === "tarefa" ? "checks" : "refresh"} /></span>
        <div className="e-grow" style={{ minWidth: 0 }}>
          <div className="e-row wrap" style={{ gap: 8 }}>
            <b>{r.title}</b>
            <Badge tone="glass">{r.kind === "tarefa" ? (r.completion === "individual" ? "Tarefa · cada pessoa conclui" : "Tarefa · equipe conclui") : "Compromisso"}</Badge>
            {!r.active && <Badge tone="glass">Pausada</Badge>}
            {ended(r) && <Badge tone="glass">Encerrada em {dmy(r.end_date!)}</Badge>}
          </div>
          <span className="e-caption" style={{ display: "block" }}>
            {describeRoutine(r)}{r.duration_min ? ` · ${r.duration_min} min` : ""}
            {r.frequency !== "dias_uteis" && r.off_days !== "manter" ? ` · feriado: ${r.off_days === "pular" ? "pula" : "próximo dia útil"}` : ""}
            {next ? ` · próxima ${new Date(`${next}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}` : ""}
            {r.owner_id ? ` · responsável: ${nameOf(r.owner_id)}` : ""}
            {r.brand_ids.length ? ` · ${r.brand_ids.length === 1 ? clients.data?.find((c) => c.id === r.brand_ids[0])?.name ?? "1 cliente" : `${r.brand_ids.length} clientes`}` : ""}
          </span>
          {r.description && <p className="e-small" style={{ margin: "4px 0 0" }}>{r.description}</p>}
        </div>
        <span className="routine-people" aria-label="Participantes">{r.people.length ? r.people.slice(0, 4).map((id) => <Avatar key={id} name={nameOf(id)} size="xs" />) : <Badge tone="glass" icon="users">Equipe toda</Badge>}</span>
        <span className="e-row" style={{ gap: 4 }}>
          {!ended(r) && <Button size="sm" variant="ghost" icon={r.active ? "pause" : "play"} disabled={busy} onClick={() => run(() => saveRoutine(r.id, { ...toForm(r), active: !r.active }), r.active ? "Rotina pausada" : "Rotina retomada", r.active ? "Some de Hoje e da Agenda até ser retomada. O histórico fica." : undefined)}>{r.active ? "Pausar" : "Retomar"}</Button>}
          <Button size="sm" variant="ghost" icon="edit" aria-label={`Editar ${r.title}`} onClick={() => { setScope(null); setEdit({ id: r.id, d: toForm(r), orig: r }); }} />
          {!ended(r) && <Button size="sm" variant="ghost" icon="flag" aria-label={`Encerrar ${r.title}`} title="Encerrar a série numa data" onClick={() => setEnding({ r, date: todayISO < r.start_date ? r.start_date : todayISO })} />}
          <Button size="sm" variant="ghost" icon="trash" aria-label={`Excluir ${r.title}`} onClick={() => setRemoving(r)} />
        </span>
      </article>
    );
  };

  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 12 }}>
        <div><h2 className="e-h3" style={{ margin: 0 }}>Rotinas fixas da equipe</h2><p className="e-caption" style={{ margin: "4px 0 0" }}>Compromissos e tarefas que se repetem. Aparecem em Hoje e na Agenda de quem participa, e no Google de quem assinou a agenda do Echo. Tarefas são concluídas dia a dia: concluir hoje não conclui amanhã.</p></div>
        <Button icon="plus" onClick={() => { setScope(null); setEdit({ id: null, d: blank(), orig: null }); }}>Nova rotina</Button>
      </div>
      {list.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="refresh" title="Nenhuma rotina cadastrada" text="Ex.: checar posts e agendamentos todo dia útil às 10h, reunião de pauta toda segunda às 9h, relatório todo dia 5." actions={<Button icon="plus" onClick={() => setEdit({ id: null, d: blank(), orig: null })}>Criar a primeira</Button>} /></div> : (
        <>
          <div className="routine-list">{current.length ? current.map(item) : <p className="e-caption">Nenhuma rotina ativa agora.</p>}</div>
          {stopped.length > 0 && <details className="routine-stopped"><summary className="e-caption">Pausadas e encerradas ({stopped.length})</summary><div className="routine-list" style={{ marginTop: 8 }}>{stopped.map(item)}</div></details>}
        </>
      )}

      <Drawer open={!!edit} onClose={() => !busy && setEdit(null)} eyebrow="Rotina da equipe" title={edit?.id ? "Editar rotina" : "Nova rotina"}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button><Button icon="check" loading={busy} disabled={!edit?.d.title.trim()} onClick={save}>Salvar</Button></>}>
        {edit && <RoutineForm d={edit.d} team={team} clients={(clients.data ?? []).map((c) => ({ id: c.id, name: c.name }))} onChange={(d) => setEdit({ ...edit, d })} />}
      </Drawer>

      <Modal open={!!scope} onClose={() => setScope(null)} title="A partir de quando vale a mudança?" sub={edit?.orig?.title}
        footer={<><Button variant="ghost" onClick={() => setScope(null)}>Voltar</Button><Button variant="secondary" loading={busy} onClick={() => saveFrom(null)}>Corrigir a série inteira</Button><Button icon="check" loading={busy} disabled={!scope?.from} onClick={() => scope && saveFrom(scope.from)}>Desta data em diante</Button></>}>
        <div className="stack" style={{ gap: 12 }}>
          <p className="e-body" style={{ margin: 0 }}>Você mudou a repetição, o horário ou o tipo de uma rotina que já está rodando.</p>
          <ul className="e-small" style={{ margin: 0, paddingLeft: 18 }}>
            <li><b>Desta data em diante</b>: a série atual termina na véspera (com o histórico de quem concluiu) e uma nova começa na data escolhida.</li>
            <li><b>Corrigir a série inteira</b>: use quando a regra estava errada desde o início.</li>
          </ul>
          {scope && <div style={{ maxWidth: 220 }}><DateInput label="Vale a partir de" value={scope.from} min={edit?.orig?.start_date} onChange={(v) => setScope({ from: v || todayISO })} /></div>}
        </div>
      </Modal>

      <Modal open={!!ending} onClose={() => setEnding(null)} title="Encerrar rotina" sub={ending?.r.title}
        footer={<><Button variant="ghost" onClick={() => setEnding(null)}>Cancelar</Button><Button icon="flag" loading={busy} disabled={!ending?.date} onClick={async () => { if (ending && await run(() => saveRoutine(ending.r.id, { ...toForm(ending.r), end_date: ending.date }), "Rotina encerrada", `Última ocorrência em ${dmy(ending.date)}.`)) setEnding(null); }}>Encerrar</Button></>}>
        <div className="stack" style={{ gap: 12 }}>
          <p className="e-body" style={{ margin: 0 }}>A rotina para de aparecer depois desta data. O que já foi concluído, adiado ou anotado continua no histórico.</p>
          {ending && <div style={{ maxWidth: 220 }}><DateInput label="Último dia" value={ending.date} min={ending.r.start_date} onChange={(v) => v && setEnding({ ...ending, date: v })} /></div>}
        </div>
      </Modal>

      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Excluir rotina" sub={removing?.title}
        footer={<><Button variant="secondary" onClick={() => setRemoving(null)}>Manter</Button><Button variant="danger" onClick={async () => { if (!removing) return; if (await run(() => deleteRoutine(removing.id), "Rotina excluída")) setRemoving(null); }}>Excluir com o histórico</Button></>}>
        <p className="e-body" style={{ margin: 0 }}>Ela sai da agenda de todos <b>e o histórico de conclusões é apagado</b>. Para parar mantendo o histórico, use <b>Encerrar</b>; para parar por um tempo, <b>Pausar</b>.</p>
      </Modal>
    </div>
  );
}

const SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
function RoutineForm({ d, team, clients, onChange }: { d: RoutineInput; team: { id: string; name: string }[]; clients: { id: string; name: string }[]; onChange: (d: RoutineInput) => void }) {
  const set = (p: Partial<RoutineInput>) => onChange({ ...d, ...p });
  const todayISO = toISO(today());
  const preview = useMemo(() => {
    try { const n = normalizeRoutine({ ...d, title: d.title || "x" }); return routineDates(n, n.start_date > todayISO ? n.start_date : todayISO, toISO(addDays(today(), 120))).slice(0, 5); } catch { return []; }
  }, [d.frequency, d.weekday, d.weekdays, d.month_day, d.start_date, d.end_date, d.off_days, d.title, todayISO]);
  const freq: Frequency = d.frequency === "semanal" ? "dias_semana" : d.frequency;
  const brandName = (id: string) => clients.find((c) => c.id === id)?.name ?? "Cliente";
  return (
    <div className="stack" style={{ gap: 14 }}>
      <Field label="Nome" placeholder="Ex.: Checar posts e agendamentos" value={d.title} onChange={(e) => set({ title: e.target.value })} />
      <TextArea label="Detalhes" optional rows={2} value={d.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
      <div className="e-field">
        <span className="e-field-label">Tipo</span>
        <Segmented<RoutineKind> label="Tipo" value={d.kind} onChange={(kind) => set({ kind })} items={[{ value: "tarefa", label: "Tarefa a cumprir" }, { value: "compromisso", label: "Compromisso" }]} />
        <small className="e-caption">{d.kind === "tarefa" ? "Aparece em Hoje para iniciar e concluir; se passar do dia sem conclusão, fica atrasada." : "Só marca a agenda (reunião, call). Não precisa ser concluído."}</small>
      </div>
      <div className="e-field">
        <span className="e-field-label">Repetição</span>
        <Segmented<Frequency> label="Repetição" value={freq} onChange={(v) => set({ frequency: v, weekdays: v === "dias_semana" && !d.weekdays.length ? [d.weekday ?? 1] : d.weekdays })} items={FREQUENCIES} />
        <small className="e-caption">{freq === "diaria" ? "Inclui sábado e domingo." : freq === "dias_uteis" ? "Segunda a sexta, sem feriados nacionais e folgas marcadas pela liderança." : freq === "quinzenal" ? "Conta a quinzena a partir do dia de início." : ""}</small>
      </div>
      {freq === "dias_semana" && <div className="e-field"><span className="e-field-label">Quais dias</span>
        <div className="e-row wrap" style={{ gap: 6 }} role="group" aria-label="Dias da semana">{[1, 2, 3, 4, 5, 6, 0].map((i) => <Chip key={i} pressed={d.weekdays.includes(i)} onClick={() => set({ weekdays: d.weekdays.includes(i) ? d.weekdays.filter((x) => x !== i) : [...d.weekdays, i] })}>{SHORT[i]}</Chip>)}</div>
        {!d.weekdays.length && <small className="e-field-error" role="alert">Escolha pelo menos um dia.</small>}
      </div>}
      {freq === "quinzenal" && <Select label="Dia da semana" value={String(d.weekday ?? 1)} onChange={(v) => set({ weekday: Number(v) })} options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} />}
      {freq === "mensal" && <Select label="Dia do mês" value={String(d.month_day ?? 1)} onChange={(v) => set({ month_day: Number(v) })} options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: i + 1 >= 29 ? `${i + 1} (ou o último dia do mês)` : String(i + 1) }))} />}
      <div className="grid-2" style={{ gap: 12 }}>
        <Field label="Horário" optional type="time" value={d.start_time ?? ""} onChange={(e) => set({ start_time: e.target.value || null })} />
        <Field label="Duração (min)" optional type="number" min={5} max={720} step={5} value={d.duration_min ?? ""} onChange={(e) => set({ duration_min: e.target.value ? Number(e.target.value) : null })} />
      </div>
      <div className="grid-2" style={{ gap: 12 }}>
        <DateInput label={freq === "quinzenal" ? "Começa em (define a quinzena)" : "Começa em"} value={d.start_date} onChange={(v) => set({ start_date: v || todayISO })} />
        <DateInput label="Termina em" optional clearable value={d.end_date ?? ""} min={d.start_date} help="Vazio = sem data para acabar." onChange={(v) => set({ end_date: v || null })} />
      </div>
      {freq !== "dias_uteis" && <Select label="Quando cair em feriado ou folga da equipe" value={d.off_days} onChange={(v) => set({ off_days: v as RoutineInput["off_days"] })} options={OFF_DAY_POLICIES.map((p) => ({ value: p.value, label: p.label }))} />}
      <Select label="Responsável" value={d.owner_id ?? ""} onChange={(v) => set({ owner_id: v || null })} searchable options={[{ value: "", label: "Sem responsável fixo" }, ...team.map((p) => ({ value: p.id, label: p.name }))]} />
      <div className="e-stack" style={{ gap: 6 }}>
        <span className="e-field-label">Participantes</span>
        <div className="e-row wrap" style={{ gap: 6 }}>
          <Chip pressed={d.people.length === 0} onClick={() => set({ people: [] })}>Equipe toda</Chip>
          {team.map((p) => <Chip key={p.id} pressed={d.people.includes(p.id)} onClick={() => set({ people: d.people.includes(p.id) ? d.people.filter((x) => x !== p.id) : [...d.people, p.id] })}>{p.name}</Chip>)}
        </div>
      </div>
      {d.kind === "tarefa" && <div className="e-field">
        <span className="e-field-label">Quem conclui</span>
        <Segmented<Completion> label="Quem conclui" value={d.completion} onChange={(completion) => set({ completion })} items={[{ value: "equipe", label: "Uma pessoa pela equipe" }, { value: "individual", label: "Cada participante" }]} />
        <small className="e-caption">{d.completion === "equipe" ? "Um card só por dia; quando alguém conclui, fica concluído para todos." : "Um card só por dia; cada participante marca a sua parte e o card mostra quantos já concluíram."}</small>
      </div>}
      <div className="e-field">
        <span className="e-field-label">Clientes ligados <small className="e-caption">(opcional)</small></span>
        {d.brand_ids.length > 0 && <div className="e-row wrap" style={{ gap: 6 }}>{d.brand_ids.map((id) => <button key={id} type="button" className="wc-pick" onClick={() => set({ brand_ids: d.brand_ids.filter((x) => x !== id) })} aria-label={`Tirar ${brandName(id)}`}>{brandName(id)}<Icon name="x" size="sm" /></button>)}</div>}
        <Select aria-label="Adicionar cliente" value="" searchable onChange={(v) => v && !d.brand_ids.includes(v) && set({ brand_ids: [...d.brand_ids, v] })} options={[{ value: "", label: d.brand_ids.length ? "Adicionar outro cliente" : "Toda a operação (nenhum cliente específico)" }, ...clients.filter((c) => !d.brand_ids.includes(c.id)).map((c) => ({ value: c.id, label: c.name }))]} />
      </div>
      <Switch label="Ativa (desligue para pausar sem perder o histórico)" checked={d.active} onChange={(v) => set({ active: v })} />
      {preview.length > 0 ? <p className="e-caption" style={{ margin: 0 }}>Próximas: {preview.map((p) => new Date(`${p}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })).join(" · ")}</p>
        : <p className="e-caption" style={{ margin: 0 }}>Nenhuma ocorrência nos próximos meses com essa regra.</p>}
    </div>
  );
}
