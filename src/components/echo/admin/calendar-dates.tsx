// ---------------------------------------------------------------------------
// Echo · Datas do calendário (Configurações)
// Agência: feriados e datas comerciais para todos os clientes, datas desligadas
// e datas próprias. Cliente: ramos (saúde, beleza…), aniversário da marca e
// datas específicas daquele cliente.
// ---------------------------------------------------------------------------
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Skeleton } from "../primitives";
import { Chip, Field, Segmented, Select, Switch } from "../controls";
import { Icon } from "../icon";
import { BUILTIN_DATES, SEGMENTS, builtinCatalog, suggestSegments, type CalendarSettings, type CustomDate, type DateKind, type DateSpan } from "@/lib/commercial-dates";
import { deleteCustomDate, loadAgencyCalendar, loadClientCalendar, saveAgencySettings, saveClientSettings, saveCustomDate, type DateInput } from "@/lib/content-calendar-data";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SPAN_LABEL: Record<DateSpan, string> = { dia: "Dia", semana: "Semana", mes: "Mês" };
const KIND_LABEL: Record<DateKind, string> = { feriado: "Feriado", comercial: "Comercial", segmento: "Do ramo", aniversario: "Aniversário", marca: "Da marca", outro: "Outra" };
const fmtDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Section({ title, desc, aside, children }: { title: string; desc?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="settings-section e-glass">
      <header className="e-row between" style={{ gap: 12, alignItems: "flex-start" }}>
        <div><h2 className="e-h3" style={{ margin: 0 }}>{title}</h2>{desc && <p className="e-small" style={{ margin: "4px 0 0" }}>{desc}</p>}</div>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Lista e formulário de datas próprias (da agência ou de um cliente). */
function CustomDates({ dates, brandId, onChanged, suggestions }: { dates: CustomDate[]; brandId: string | null; onChanged: () => void; suggestions?: string[] }) {
  const empty: DateInput = { title: "", kind: brandId ? "marca" : "comercial", month: new Date().getMonth() + 1, day: 1, year: null, span: "dia" };
  const [f, setF] = useState<DateInput>(empty);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await saveCustomDate({ brandId }, f); toast.success(f.id ? "Data atualizada" : "Data incluída", { description: f.title }); setF(empty); onChanged(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  return (
    <div className="stack" style={{ gap: 10 }}>
      {dates.length === 0 ? <span className="e-caption">Nenhuma data própria ainda.</span> : (
        <div className="cd-list">
          {dates.map((d) => (
            <div key={d.id} className="cd-row">
              <span className="tnum cd-when">{String(d.day).padStart(2, "0")}/{String(d.month).padStart(2, "0")}{d.year ? `/${d.year}` : ""}</span>
              <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{d.title}</b><span className="e-caption">{KIND_LABEL[d.kind]} · {d.span === "dia" ? "no dia" : d.span === "semana" ? "a semana inteira" : "o mês inteiro"} · {d.year ? "só neste ano" : "todo ano"}</span></span>
              <Button size="sm" variant="ghost" icon="edit" aria-label={`Editar ${d.title}`} onClick={() => setF({ id: d.id, title: d.title, kind: d.kind, month: d.month, day: d.day, year: d.year, span: d.span })} />
              <Button size="sm" variant="ghost" icon="trash" aria-label={`Apagar ${d.title}`} onClick={async () => { try { await deleteCustomDate(d.id); toast.success("Data removida"); onChanged(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível remover."); } }} />
            </div>
          ))}
        </div>
      )}
      {suggestions && suggestions.length > 0 && !f.title && <div className="e-row wrap" style={{ gap: 6 }}>{suggestions.map((s) => <Chip key={s} icon="plus" onClick={() => setF({ ...f, title: s })}>{s}</Chip>)}</div>}
      <div className="cd-form">
        <div className="e-grow" style={{ minWidth: 200 }}><Field label={f.id ? "Editar data" : "Nova data"} value={f.title} placeholder="Ex.: Aniversário da loja, Semana do cliente" onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div style={{ width: 84 }}><Field label="Dia" type="number" min={1} max={31} value={String(f.day)} onChange={(e) => setF({ ...f, day: Math.max(1, Math.min(31, Number(e.target.value) || 1)) })} /></div>
        <div style={{ width: 150 }}><Select label="Mês" value={String(f.month)} onChange={(v) => setF({ ...f, month: Number(v) })} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} /></div>
        <div style={{ width: 150 }}><Select label="Duração" value={f.span} onChange={(v) => setF({ ...f, span: v as DateSpan })} options={(["dia", "semana", "mes"] as DateSpan[]).map((s) => ({ value: s, label: SPAN_LABEL[s] }))} /></div>
        <div style={{ width: 150 }}><Select label="Repete" value={f.year ? "ano" : "todo"} onChange={(v) => setF({ ...f, year: v === "ano" ? new Date().getFullYear() : null })} options={[{ value: "todo", label: "Todo ano" }, { value: "ano", label: `Só em ${new Date().getFullYear()}` }]} /></div>
        <div className="e-row" style={{ gap: 6, alignSelf: "flex-end" }}>
          {f.id && <Button variant="ghost" onClick={() => setF(empty)}>Cancelar</Button>}
          <Button icon={f.id ? "check" : "plus"} loading={busy} disabled={!f.title.trim()} onClick={save}>{f.id ? "Salvar" : "Incluir"}</Button>
        </div>
      </div>
    </div>
  );
}

/** Configurações → Datas e calendário (vale para todos os clientes). */
export function AgencyCalendarDates({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const q = useQuery({ queryKey: ["calendar-agency"], queryFn: loadAgencyCalendar, enabled: ready });
  const [s, setS] = useState<CalendarSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState<"feriado" | "comercial" | "segmento">("feriado");
  useEffect(() => { if (q.data) setS({ ...q.data.settings }); }, [q.data]);
  const year = new Date().getFullYear();
  const catalog = useMemo(() => builtinCatalog(year), [year]);
  if (!ready || q.isLoading || !s) return <Skeleton h={320} r={24} />;
  if (q.isError) return <EmptyState kind="error" title="Não foi possível carregar as datas" actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>} />;
  const dirty = JSON.stringify(s) !== JSON.stringify(q.data!.settings);
  const toggleKey = (key: string) => setS({ ...s, disabledKeys: s.disabledKeys.includes(key) ? s.disabledKeys.filter((k) => k !== key) : [...s.disabledKeys, key] });
  const save = async () => {
    setBusy(true);
    try { await saveAgencySettings(s); await qc.invalidateQueries({ queryKey: ["calendar-agency"] }); qc.invalidateQueries({ queryKey: ["calendar-plan"] }); toast.success("Datas do calendário salvas"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  const shown = catalog.filter((d) => d.kind === group);
  return (
    <div className="stack-lg">
      <Section title="O que aparece no calendário" desc="Vale para todos os clientes. Cada cliente acrescenta as datas do ramo dele e o próprio aniversário."
        aside={canEdit ? <Button icon="check" loading={busy} disabled={!dirty} onClick={save}>Salvar</Button> : undefined}>
        <div className="stack" style={{ gap: 10 }}>
          <Switch label="Feriados nacionais (inclui Carnaval, Sexta-feira Santa e Corpus Christi)" checked={s.showHolidays} disabled={!canEdit} onChange={(v) => setS({ ...s, showHolidays: v })} />
          <Switch label="Datas comerciais gerais (Dia das Mães, Black Friday, Natal…)" checked={s.showCommercial} disabled={!canEdit} onChange={(v) => setS({ ...s, showCommercial: v })} />
        </div>
      </Section>
      <Section title="Datas que o Echo já conhece" desc={`Desligue as que não fazem sentido para a agência. Datas mostradas em ${year}; as móveis são recalculadas todo ano.`}>
        <Segmented label="Grupo" value={group} onChange={setGroup} items={[{ value: "feriado", label: "Feriados" }, { value: "comercial", label: "Comerciais" }, { value: "segmento", label: "Por ramo" }]} />
        <div className="cd-list">
          {shown.map((d) => (
            <div key={d.key} className="cd-row">
              <span className="tnum cd-when">{d.span === "mes" ? MONTHS[Number(d.start.slice(5, 7)) - 1].slice(0, 3) : fmtDay(d.start)}</span>
              <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{d.title}</b>{d.segment && <span className="e-caption">{SEGMENTS.find((x) => x.key === d.segment)?.label}</span>}</span>
              <Switch checked={!s.disabledKeys.includes(d.key)} disabled={!canEdit} onChange={() => toggleKey(d.key)} label={<span className="e-sr">{d.title}</span>} />
            </div>
          ))}
        </div>
        {group === "segmento" && <p className="e-caption" style={{ margin: 0 }}>Datas por ramo só aparecem para clientes daquele ramo (escolhido na aba Calendário de cada cliente).</p>}
      </Section>
      <Section title="Datas da agência para todos os clientes" desc="Ex.: aniversário da Reach, semana de campanha interna, datas regionais.">
        <CustomDates dates={q.data!.dates} brandId={null} onChanged={() => { qc.invalidateQueries({ queryKey: ["calendar-agency"] }); qc.invalidateQueries({ queryKey: ["calendar-plan"] }); }} />
      </Section>
    </div>
  );
}

/** Configurações → Clientes e marcas → cliente → Calendário. */
export function ClientCalendarSettings({ brandSlug, canEdit }: { brandSlug: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["calendar-client", brandSlug], queryFn: () => loadClientCalendar(brandSlug) });
  const [s, setS] = useState<CalendarSettings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setS({ ...q.data.settings }); }, [q.data]);
  if (q.isLoading || !s) return <Skeleton h={320} r={24} />;
  if (q.isError || !q.data) return <EmptyState kind="error" title="Não foi possível carregar o calendário do cliente" actions={<Button variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>} />;
  const d = q.data;
  const suggested = suggestSegments(d.segment);
  const dirty = !d.saved || JSON.stringify(s) !== JSON.stringify(d.settings);
  const toggleSeg = (k: string) => setS({ ...s, segments: s.segments.includes(k) ? s.segments.filter((x) => x !== k) : [...s.segments, k] });
  const save = async () => {
    setBusy(true);
    try { await saveClientSettings(d.brandId, brandSlug, s); await qc.invalidateQueries({ queryKey: ["calendar-client", brandSlug] }); qc.invalidateQueries({ queryKey: ["calendar-plan", brandSlug] }); toast.success("Calendário do cliente salvo"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  const segDates = BUILTIN_DATES.filter((b) => b.segment && s.segments.includes(b.segment)).length;
  return (
    <div className="stack-lg">
      <Section title="Ramo do cliente" desc="As datas importantes do ramo entram sozinhas no calendário deste cliente."
        aside={canEdit ? <Button icon="check" loading={busy} disabled={!dirty} onClick={save}>{d.saved ? "Salvar" : "Salvar configuração"}</Button> : undefined}>
        {suggested.length > 0 && !d.saved && <p className="e-caption" style={{ margin: 0 }}><Icon name="sparkle" size="sm" /> Sugerido pelo segmento “{d.segment}”: {suggested.map((k) => SEGMENTS.find((x) => x.key === k)?.label).join(", ")}.</p>}
        <div className="e-row wrap" style={{ gap: 6 }}>{SEGMENTS.map((x) => <Chip key={x.key} pressed={s.segments.includes(x.key)} disabled={!canEdit} onClick={() => toggleSeg(x.key)}>{x.label}</Chip>)}</div>
        <span className="e-caption">{segDates} data(s) do ramo no calendário.</span>
        <div className="stack" style={{ gap: 8 }}>
          <Switch label="Mostrar feriados para este cliente" checked={s.showHolidays} disabled={!canEdit} onChange={(v) => setS({ ...s, showHolidays: v })} />
          <Switch label="Mostrar datas comerciais gerais para este cliente" checked={s.showCommercial} disabled={!canEdit} onChange={(v) => setS({ ...s, showCommercial: v })} />
        </div>
      </Section>
      <Section title="Aniversário da marca" desc="Aparece no calendário todo ano, no dia, na semana ou no mês inteiro.">
        <div className="e-row wrap" style={{ gap: 10, alignItems: "flex-end" }}>
          <div style={{ width: 190 }}><Field label="Data de fundação" type="date" optional value={s.birthday ?? ""} disabled={!canEdit} onChange={(e) => setS({ ...s, birthday: e.target.value || null })} /></div>
          <Segmented label="Como aparece" value={s.birthdaySpan} onChange={(v) => setS({ ...s, birthdaySpan: v })} items={[{ value: "dia", label: "No dia" }, { value: "semana", label: "Semana de aniversário" }, { value: "mes", label: "Mês de aniversário" }]} />
          {s.birthday && <Badge tone="glass">{new Date().getFullYear() - Number(s.birthday.slice(0, 4))} anos em {new Date().getFullYear()}</Badge>}
        </div>
      </Section>
      <Section title="Datas específicas do cliente" desc="Inaugurações, datas da loja, eventos fixos do cliente.">
        <CustomDates dates={d.dates} brandId={d.brandId} suggestions={["Aniversário da loja", "Semana do cliente", "Inauguração"]} onChanged={() => { qc.invalidateQueries({ queryKey: ["calendar-client", brandSlug] }); qc.invalidateQueries({ queryKey: ["calendar-plan", brandSlug] }); }} />
      </Section>
    </div>
  );
}
