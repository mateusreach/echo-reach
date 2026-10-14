// ---------------------------------------------------------------------------
// Echo · Rotinas fixas da equipe (agenda compartilhada)
// Compromissos que se repetem toda semana, a cada 15 dias ou todo mês. Aparecem
// na agenda de quem participa (ou de todos) e no Google de quem assinou o link.
// ---------------------------------------------------------------------------
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Avatar, Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Chip, Field, Segmented, Select, Switch, TextArea } from "./controls";
import { Drawer, Modal } from "./overlays";
import { Icon } from "./icon";
import { listPickable } from "@/lib/team-data";
import { deleteRoutine, describeRoutine, FREQUENCIES, listRoutines, saveRoutine, WEEKDAYS, type Frequency, type Routine, type RoutineInput } from "@/lib/agenda-data";
import { routineDates } from "@/lib/ical";
import { addDays, toISO, today } from "@/lib/workspace-data";

const blank = (): RoutineInput => ({ title: "", description: null, frequency: "semanal", weekday: 1, month_day: 1, start_date: toISO(today()), start_time: "09:00", duration_min: 60, people: [], active: true });

export function TeamRoutines() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["team-routines"], queryFn: listRoutines });
  const people = useQuery({ queryKey: ["people-pickable"], queryFn: listPickable, staleTime: 60_000 });
  const [edit, setEdit] = useState<{ id: string | null; d: RoutineInput } | null>(null);
  const [removing, setRemoving] = useState<Routine | null>(null);
  const [busy, setBusy] = useState(false);
  const team = (people.data ?? []).filter((p) => !p.id.startsWith("member:"));
  const nameOf = (id: string) => team.find((p) => p.id === id)?.name ?? "Pessoa";
  const refresh = () => qc.invalidateQueries({ queryKey: ["team-routines"] });
  const from = toISO(today()), to = toISO(addDays(today(), 62));

  if (q.isLoading) return <Skeleton h={220} r={22} />;
  if (q.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Rotinas indisponíveis" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button onClick={() => q.refetch()}>Tentar novamente</Button>} /></div>;
  const list = q.data ?? [];

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try { await saveRoutine(edit.id, edit.d); toast.success(edit.id ? "Rotina atualizada" : "Rotina criada", { description: describeRoutine(edit.d) }); setEdit(null); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar a rotina."); } finally { setBusy(false); }
  };

  return (
    <div className="stack-lg">
      <div className="e-row between wrap" style={{ gap: 12 }}>
        <div><h2 className="e-h3" style={{ margin: 0 }}>Rotinas fixas da equipe</h2><p className="e-caption" style={{ margin: "4px 0 0" }}>Reuniões e entregas que se repetem. Aparecem na agenda de quem participa e no Google de quem assinou a agenda do Echo.</p></div>
        <Button icon="plus" onClick={() => setEdit({ id: null, d: blank() })}>Nova rotina</Button>
      </div>
      {list.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon="refresh" title="Nenhuma rotina cadastrada" text="Ex.: reunião de pauta toda segunda às 9h, fechamento de métricas a cada 15 dias, relatório todo dia 5." actions={<Button icon="plus" onClick={() => setEdit({ id: null, d: blank() })}>Criar a primeira</Button>} /></div> : (
        <div className="routine-list">
          {list.map((r) => {
            const next = routineDates(r, from, to)[0];
            return (
              <article key={r.id} className={`routine-item e-glass${r.active ? "" : " paused"}`}>
                <span className="routine-ic"><Icon name="refresh" /></span>
                <div className="e-grow" style={{ minWidth: 0 }}>
                  <div className="e-row wrap" style={{ gap: 8 }}><b>{r.title}</b>{!r.active && <Badge tone="glass">Pausada</Badge>}</div>
                  <span className="e-caption" style={{ display: "block" }}>{describeRoutine(r)}{r.duration_min ? ` · ${r.duration_min} min` : ""}{r.active && next ? ` · próxima ${new Date(`${next}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}` : ""}</span>
                  {r.description && <p className="e-small" style={{ margin: "4px 0 0" }}>{r.description}</p>}
                </div>
                <span className="routine-people" aria-label="Participantes">{r.people.length ? r.people.slice(0, 4).map((id) => <Avatar key={id} name={nameOf(id)} size="xs" />) : <Badge tone="glass" icon="users">Equipe toda</Badge>}</span>
                <span className="e-row" style={{ gap: 4 }}>
                  <Button size="sm" variant="ghost" icon="edit" aria-label={`Editar ${r.title}`} onClick={() => { const { id, ...d } = r; setEdit({ id, d }); }} />
                  <Button size="sm" variant="ghost" icon="trash" aria-label={`Excluir ${r.title}`} onClick={() => setRemoving(r)} />
                </span>
              </article>
            );
          })}
        </div>
      )}

      <Drawer open={!!edit} onClose={() => !busy && setEdit(null)} eyebrow="Rotina da equipe" title={edit?.id ? "Editar rotina" : "Nova rotina"}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button><Button icon="check" loading={busy} disabled={!edit?.d.title.trim()} onClick={save}>Salvar</Button></>}>
        {edit && <RoutineForm d={edit.d} team={team} onChange={(d) => setEdit({ ...edit, d })} />}
      </Drawer>

      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Excluir rotina" sub={removing?.title}
        footer={<><Button variant="secondary" onClick={() => setRemoving(null)}>Manter</Button><Button variant="danger" onClick={async () => { if (!removing) return; try { await deleteRoutine(removing.id); toast.success("Rotina excluída"); setRemoving(null); refresh(); } catch { toast.error("Não foi possível excluir."); } }}>Excluir</Button></>}>
        <p className="e-body" style={{ margin: 0 }}>Ela sai da agenda de todos. Para parar só por um tempo, edite e desligue “Ativa”.</p>
      </Modal>
    </div>
  );
}

function RoutineForm({ d, team, onChange }: { d: RoutineInput; team: { id: string; name: string }[]; onChange: (d: RoutineInput) => void }) {
  const set = (p: Partial<RoutineInput>) => onChange({ ...d, ...p });
  const [preview, setPreview] = useState<string[]>([]);
  useEffect(() => { setPreview(routineDates(d, d.start_date > toISO(today()) ? d.start_date : toISO(today()), toISO(addDays(today(), 90))).slice(0, 4)); }, [d.frequency, d.weekday, d.month_day, d.start_date]);
  return (
    <div className="stack" style={{ gap: 14 }}>
      <Field label="Nome" placeholder="Ex.: Reunião de pauta" value={d.title} onChange={(e) => set({ title: e.target.value })} />
      <TextArea label="Detalhes" optional rows={2} value={d.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
      <Segmented<Frequency> label="Repetição" value={d.frequency} onChange={(v) => set({ frequency: v })} items={FREQUENCIES} />
      {d.frequency === "mensal"
        ? <Select label="Dia do mês" value={String(d.month_day ?? 1)} onChange={(v) => set({ month_day: Number(v) })} options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: i + 1 >= 29 ? `${i + 1} (ou o último dia do mês)` : String(i + 1) }))} />
        : <Select label="Dia da semana" value={String(d.weekday ?? 1)} onChange={(v) => set({ weekday: Number(v) })} options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} />}
      <div className="grid-2" style={{ gap: 12 }}>
        <Field label="Horário" optional type="time" value={d.start_time ?? ""} onChange={(e) => set({ start_time: e.target.value || null })} />
        <Field label="Duração (min)" optional type="number" min={5} max={720} step={5} value={d.duration_min ?? ""} onChange={(e) => set({ duration_min: e.target.value ? Number(e.target.value) : null })} />
      </div>
      <Field label={d.frequency === "quinzenal" ? "Começa em (define a quinzena)" : "Começa em"} type="date" value={d.start_date} onChange={(e) => set({ start_date: e.target.value || toISO(today()) })} />
      <div className="e-stack" style={{ gap: 6 }}>
        <span className="e-field-label">Participantes</span>
        <div className="e-row wrap" style={{ gap: 6 }}>
          <Chip pressed={d.people.length === 0} onClick={() => set({ people: [] })}>Equipe toda</Chip>
          {team.map((p) => <Chip key={p.id} pressed={d.people.includes(p.id)} onClick={() => set({ people: d.people.includes(p.id) ? d.people.filter((x) => x !== p.id) : [...d.people, p.id] })}>{p.name}</Chip>)}
        </div>
      </div>
      <Switch label="Ativa" checked={d.active} onChange={(v) => set({ active: v })} />
      {preview.length > 0 && <p className="e-caption" style={{ margin: 0 }}>{describeRoutine(d)}. Próximas: {preview.map((p) => new Date(`${p}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })).join(" · ")}</p>}
    </div>
  );
}
