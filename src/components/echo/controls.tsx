// ---------------------------------------------------------------------------
// Echo · Controles de formulário e navegação
// Mesma marcação e classes da Biblioteca Echo (components.css).
// ---------------------------------------------------------------------------
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icon";

// ----- Campo -------------------------------------------------------------------

type FieldBase = { label?: string; help?: string; error?: string; optional?: boolean; icon?: IconName; suffix?: ReactNode; pill?: boolean; loading?: boolean };

export function Field({ label, help, error, optional, icon, suffix, pill, loading, type = "text", className = "", ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  // Datas usam o campo próprio do Echo: guarda o que está sendo digitado e só entrega a data
  // completa e válida (ao sair do campo, Enter ou escolha no calendário). Quem usa Field
  // continua recebendo e.target.value no formato AAAA-MM-DD ("" quando apagada).
  if (type === "time") {
    const { value, onChange, disabled, autoFocus } = rest;
    return <TimeInput label={label} help={help} error={error} optional={optional} className={className} value={typeof value === "string" ? value.slice(0, 5) : ""} disabled={disabled} autoFocus={autoFocus} aria-label={rest["aria-label"]}
      onChange={(v) => onChange?.({ target: { value: v }, currentTarget: { value: v } } as unknown as React.ChangeEvent<HTMLInputElement>)} />;
  }
  if (type === "date") {
    const { value, onChange, min, max, disabled, autoFocus, required } = rest;
    return <DateInput label={label} help={help} error={error} optional={optional} className={className} value={typeof value === "string" ? value : ""} min={typeof min === "string" ? min : undefined} max={typeof max === "string" ? max : undefined} disabled={disabled} autoFocus={autoFocus} clearable={optional || !required} aria-label={rest["aria-label"]}
      onChange={(iso) => onChange?.({ target: { value: iso }, currentTarget: { value: iso } } as unknown as React.ChangeEvent<HTMLInputElement>)} />;
  }
  return <TextField label={label} help={help} error={error} optional={optional} icon={icon} suffix={suffix} pill={pill} loading={loading} type={type} className={className} {...rest} />;
}

function TextField({ label, help, error, optional, icon, suffix, pill, loading, type = "text", className = "", ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPass = type === "password";
  const lead = type === "search" ? "search" : isPass ? "lock" : icon;
  return (
    <div className={`e-field ${className}`}>
      {label && <label htmlFor={id}>{label}{optional && <span style={{ fontWeight: 500, color: "var(--ink-4)" }}>Opcional</span>}</label>}
      <div className={`e-input${pill ? " pill" : ""}${error ? " is-error" : ""}${rest.disabled ? " is-disabled" : ""}${type !== "text" && type !== "search" ? ` type-${type}` : ""}`}>
        {lead && <Icon name={lead} size="md" />}
        <input id={id} type={isPass && show ? "text" : type} aria-invalid={error ? true : undefined} aria-describedby={error || help ? `${id}-h` : undefined} {...rest} />
        {loading && <span className="e-spin-sm" aria-label="Carregando" />}
        {error && !loading && <span style={{ color: "var(--danger)" }}><Icon name="alert" size="md" /></span>}
        {isPass && (
          <button type="button" className="e-inline-btn" aria-label={show ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShow((v) => !v)}>
            <Icon name={show ? "eyeOff" : "eye"} size="md" />
          </button>
        )}
        {suffix}
      </div>
      {(error || help) && <div id={`${id}-h`} className={`e-help${error ? " error" : ""}`}>{error && <Icon name="info" size="sm" />}{error ?? help}</div>}
    </div>
  );
}

export function TextArea({ label, help, error, optional, max, className = "", value, ...rest }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement> & { max?: number }) {
  const id = useId();
  const len = typeof value === "string" ? value.length : 0;
  return (
    <div className={`e-field ${className}`}>
      {label && (
        <label htmlFor={id}>
          {label}
          <span style={{ display: "inline-flex", gap: 8 }}>{optional && <span style={{ fontWeight: 500, color: "var(--ink-4)" }}>Opcional</span>}{max && <span className="e-count">{len}/{max}</span>}</span>
        </label>
      )}
      <div className={`e-input${error ? " is-error" : ""}`} style={{ alignItems: "flex-start", paddingTop: 2 }}>
        <textarea id={id} value={value} maxLength={max} aria-invalid={error ? true : undefined} {...rest} />
      </div>
      {(error || help) && <div className={`e-help${error ? " error" : ""}`}>{error && <Icon name="info" size="sm" />}{error ?? help}</div>}
    </div>
  );
}

// ----- Data (dd/mm/aaaa) ---------------------------------------------------------

const pad2 = (n: number) => String(n).padStart(2, "0");
export const isoToBR = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const isoOfParts = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const shiftISO = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const localToday = () => { const d = new Date(); return isoOfParts(d.getFullYear(), d.getMonth() + 1, d.getDate()); };

/**
 * Máscara enquanto a pessoa digita: põe as barras, completa "3/" como "03/" e limita o ano a 4 dígitos.
 * Não decide nada sozinha: "1" continua "1" até a pessoa digitar o próximo número, na velocidade que for.
 */
export function maskDate(raw: string, deleting = false): string {
  const iso = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${pad2(+iso[3])}/${pad2(+iso[2])}/${iso[1]}`;
  const segs = ["", "", ""];
  let i = 0;
  for (const ch of raw) {
    if (/\d/.test(ch)) {
      if (i < 2 && segs[i].length === 2) i++;
      if (i === 2 && segs[2].length === 4) continue;
      segs[i] += ch;
    } else if (/[/.\-\s]/.test(ch) && i < 2 && segs[i].length > 0) {
      if (segs[i].length === 1) segs[i] = `0${segs[i]}`;
      i++;
    }
  }
  let out = segs[0];
  if (i >= 1) out += `/${segs[1]}`;
  if (i >= 2) out += `/${segs[2]}`;
  if (!deleting && i < 2 && segs[i].length === 2) out += "/";
  return out;
}

/** Partes da data dd/mm/aaaa: dia [0,2), mês [3,5), ano [6,10). */
export const DATE_SEGS: [number, number][] = [[0, 2], [3, 5], [6, 10]];
export const segAt = (pos: number): 0 | 1 | 2 => (pos <= 2 ? 0 : pos <= 5 ? 1 : 2);
/**
 * Digitar numa parte de uma data completa (como os campos de data nativos): troca só aquela parte.
 * Dia: "1" fica 01 esperando o próximo número; "10" completa e passa para o mês ("4"…"9" completam na hora).
 * Mês: igual, com "2"…"9" completando na hora. Ano: o primeiro número começa um ano novo, digitado até o fim.
 */
export function typeInSegment(text: string, seg: 0 | 1 | 2, buf: string, digit: string): { text: string; buf: string; next: 0 | 1 | 2 | null } {
  const [a, b] = DATE_SEGS[seg];
  if (seg === 2) return { text: `${text.slice(0, 6)}${digit}`, buf: "", next: null };
  const typed = (buf + digit).slice(-2);
  const limit = seg === 0 ? 3 : 1;
  if (typed.length === 1) {
    const val = `0${typed}`;
    const done = +typed > limit;
    return { text: text.slice(0, a) + val + text.slice(b), buf: done ? "" : typed, next: done ? ((seg + 1) as 1 | 2) : seg };
  }
  const max = seg === 0 ? 31 : 12;
  const val = +typed >= 1 && +typed <= max ? typed : `0${typed[1]}`;
  return { text: text.slice(0, a) + val + text.slice(b), buf: "", next: (seg + 1) as 1 | 2 };
}

export type DateParse = { kind: "empty" } | { kind: "ok"; iso: string } | { kind: "incomplete"; message: string } | { kind: "invalid"; message: string };
/**
 * Lê 13/11/2026, 13/11/26, 3/11/2026, 13.11.2026 ou 2026-11-13. Nunca troca uma data inválida por outra.
 * Com `base` (a data atual do campo ou hoje), aceita também sem o ano ("10/12") ou só o dia ("10").
 */
export function parseDate(text: string, base?: string): DateParse {
  let t = text.trim();
  if (!t) return { kind: "empty" };
  if (base && /^\d{4}-\d{2}-\d{2}$/.test(base)) {
    const dm = t.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s]?$/);
    const d = t.match(/^(\d{1,2})[/.\-\s]?$/);
    if (dm) t = `${dm[1]}/${dm[2]}/${base.slice(0, 4)}`;
    else if (d) t = `${d[1]}/${base.slice(5, 7)}/${base.slice(0, 4)}`;
  }
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const br = t.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2}|\d{4})$/);
  const digits = t.match(/^(\d{2})(\d{2})(\d{4})$/);
  const parts = iso ? [+iso[3], +iso[2], +iso[1]] : br ? [+br[1], +br[2], br[3].length === 2 ? 2000 + +br[3] : +br[3]] : digits ? [+digits[1], +digits[2], +digits[3]] : null;
  if (!parts) return { kind: "incomplete", message: "Complete a data no formato dd/mm/aaaa." };
  const [d, m, y] = parts;
  if (m < 1 || m > 12) return { kind: "invalid", message: `O mês ${pad2(m)} não existe.` };
  if (d < 1 || d > daysIn(y, m)) return { kind: "invalid", message: `${pad2(d)}/${pad2(m)}/${y} não existe: ${pad2(m)}/${y} tem ${daysIn(y, m)} dias.` };
  if (y < 1900 || y > 2200) return { kind: "invalid", message: "Confira o ano." };
  return { kind: "ok", iso: isoOfParts(y, m, d) };
}

/**
 * Campo de data do Echo. Mantém o que está sendo digitado (mesmo incompleto) e só entrega uma data
 * completa e válida ao sair do campo, com Enter ou ao escolher no calendário. Esc desfaz a edição.
 * Funciona com digitação lenta, colagem, teclado (↑/↓ mudam o dia) e calendário; data opcional pode ser apagada.
 * As datas são dias de calendário (AAAA-MM-DD), sem fuso: 13/11 continua 13/11 em qualquer lugar.
 */
export function DateInput({ value, onChange, label, help, error, optional, clearable, min, max, disabled, autoFocus, className = "", compact, inputClassName = "", "aria-label": ariaLabel, placeholder = "dd/mm/aaaa" }: {
  value: string; onChange: (iso: string) => void; label?: string; help?: string; error?: string; optional?: boolean; clearable?: boolean; min?: string; max?: string; disabled?: boolean; autoFocus?: boolean; className?: string; compact?: boolean; inputClassName?: string; "aria-label"?: string; placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState(isoToBR(value));
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const segBuf = useRef<{ seg: number; s: string } | null>(null);
  const cal = usePopover();
  const full = (t: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(t);
  /** Seleciona a parte (dia, mês ou ano) para a próxima digitação trocar só ela. */
  const selectSeg = (seg: number) => requestAnimationFrame(() => { const el = input.current; if (el && document.activeElement === el) el.setSelectionRange(DATE_SEGS[seg][0], DATE_SEGS[seg][1]); });
  // Enquanto a pessoa edita, atualizações vindas de fora (recarga, outra tela) não apagam o que ela digitou.
  useEffect(() => { if (!editing) { setText(isoToBR(value)); setProblem(""); } }, [value, editing]);
  const check = (iso: string) => (min && iso < min ? `A data não pode ser antes de ${isoToBR(min)}.` : max && iso > max ? `A data não pode ser depois de ${isoToBR(max)}.` : "");
  /** Confirma o rascunho. Devolve false quando ele não pode ser salvo (o texto fica para a pessoa corrigir). */
  const commit = (raw = text): boolean => {
    const r = parseDate(raw, value || localToday());
    if (r.kind === "empty") {
      if (!clearable) { setProblem("Informe uma data."); return false; }
      setProblem(""); if (value) onChange(""); return true;
    }
    if (r.kind !== "ok") { setProblem(r.message); return false; }
    const bad = check(r.iso);
    if (bad) { setProblem(bad); return false; }
    setProblem(""); setText(isoToBR(r.iso));
    if (r.iso !== value) onChange(r.iso);
    return true;
  };
  // Calendário fechado sem escolher (clique fora): confirma o que estava digitado, como ao sair do campo.
  useEffect(() => { if (!cal.open && editing && document.activeElement !== input.current) { if (commit()) setEditing(false); } }, [cal.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (iso: string) => { setEditing(false); setText(isoToBR(iso)); setProblem(""); if (iso !== value) onChange(iso); cal.close(); input.current?.focus(); };
  const msg = problem || error;
  const box = (
    <div className={`e-input e-date${msg ? " is-error" : ""}${disabled ? " is-disabled" : ""} ${inputClassName}`}>
      <input ref={input} id={id} type="text" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder={placeholder} value={text} disabled={disabled} autoFocus={autoFocus} maxLength={10}
        aria-label={!label ? ariaLabel : undefined} aria-invalid={msg ? true : undefined} aria-describedby={msg || help ? `${id}-h` : undefined}
        onFocus={() => { setEditing(true); segBuf.current = null; }}
        onMouseUp={(e) => { const el = e.currentTarget; if (full(text) && el.selectionStart === el.selectionEnd) { const seg = segAt(el.selectionStart ?? 0); segBuf.current = null; el.setSelectionRange(DATE_SEGS[seg][0], DATE_SEGS[seg][1]); } }}
        onChange={(e) => {
          const raw = e.target.value;
          const deleting = raw.length < text.length;
          // Apagar ou digitar no meio: mantém o que a pessoa fez (sem a máscara reescrever o resto); no fim, a máscara ajuda.
          const atEnd = (e.target.selectionStart ?? raw.length) >= raw.length;
          setText(deleting || !atEnd ? raw.replace(/[^\d/.\-\s]/g, "").slice(0, 10) : maskDate(raw, false));
          segBuf.current = null;
          if (problem) setProblem("");
        }}
        onPaste={(e) => { const pasted = e.clipboardData.getData("text"); const r = parseDate(pasted); if (r.kind === "ok") { e.preventDefault(); setText(isoToBR(r.iso)); } }}
        onBlur={(e) => { if (cal.pop.current?.contains(e.relatedTarget as Node)) return; if (commit()) setEditing(false); }}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (/^\d$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && full(text)) {
            // Data completa: o número troca só a parte onde está o cursor (dia, mês ou ano).
            e.preventDefault();
            const seg = segAt(el.selectionStart ?? 0);
            const buf = segBuf.current?.seg === seg ? segBuf.current.s : "";
            const r = typeInSegment(text, seg, buf, e.key);
            setText(r.text); if (problem) setProblem("");
            if (r.next === null) { segBuf.current = null; requestAnimationFrame(() => input.current?.setSelectionRange(r.text.length, r.text.length)); }
            else { segBuf.current = r.buf ? { seg, s: r.buf } : null; selectSeg(r.next); }
            return;
          }
          if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey && full(text) && el.selectionStart !== el.selectionEnd) {
            // Com uma parte selecionada, as setas andam entre dia, mês e ano.
            e.preventDefault(); segBuf.current = null;
            selectSeg(Math.max(0, Math.min(2, segAt(el.selectionStart ?? 0) + (e.key === "ArrowLeft" ? -1 : 1))));
            return;
          }
          if (e.key === "Enter") { e.preventDefault(); commit(); }
          else if (e.key === "Escape" && (text !== isoToBR(value) || problem)) { e.preventDefault(); e.stopPropagation(); setText(isoToBR(value)); setProblem(""); }
          else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.altKey) {
            const r = parseDate(text);
            const base = r.kind === "ok" ? r.iso : value || localToday();
            e.preventDefault(); setText(isoToBR(r.kind === "ok" ? shiftISO(base, e.key === "ArrowUp" ? 1 : -1) : base));
          } else if (e.key === "ArrowDown" && e.altKey) { e.preventDefault(); cal.setOpen(true); }
        }} />
      {clearable && !disabled && (text || value) && <button type="button" className="e-inline-btn e-date-clear" aria-label="Apagar data" title="Apagar data" onMouseDown={(e) => e.preventDefault()} onClick={() => { setText(""); setProblem(""); if (value) onChange(""); setEditing(false); }}><Icon name="x" size="sm" /></button>}
      <span className="e-select" ref={cal.wrap} style={{ display: "inline-flex" }}>
        <button type="button" className="e-inline-btn" disabled={disabled} aria-label="Abrir calendário" title="Abrir calendário" aria-haspopup="dialog" aria-expanded={cal.open} onMouseDown={(e) => e.preventDefault()} onClick={() => (cal.open ? cal.close() : cal.setOpen(true))}><Icon name="calendar" size="sm" /></button>
        {cal.open && <Floating p={cal} align="right" className="e-cal-pop" aria-label="Calendário"><MonthPicker value={parseDate(text).kind === "ok" ? (parseDate(text) as { iso: string }).iso : value} min={min} max={max} onPick={choose} onClear={clearable ? () => { setText(""); setProblem(""); if (value) onChange(""); cal.close(); } : undefined} /></Floating>}
      </span>
    </div>
  );
  if (compact) return <div className={`e-date-compact ${className}`}>{box}{msg && <div id={`${id}-h`} className="e-help error" role="alert"><Icon name="info" size="sm" />{msg}</div>}</div>;
  return (
    <div className={`e-field ${className}`}>
      {label && <label htmlFor={id}>{label}{optional && <span style={{ fontWeight: 500, color: "var(--ink-4)" }}>Opcional</span>}</label>}
      {box}
      {(msg || help) && <div id={`${id}-h`} className={`e-help${msg ? " error" : ""}`} role={msg ? "alert" : undefined}>{msg && <Icon name="info" size="sm" />}{msg ?? help}</div>}
    </div>
  );
}

const WD_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];
/** Calendário do mês para escolher um dia. Setas andam pelos dias, PageUp/PageDown trocam o mês, Enter escolhe. */
function MonthPicker({ value, min, max, onPick, onClear }: { value: string; min?: string; max?: string; onPick: (iso: string) => void; onClear?: () => void }) {
  const today = localToday();
  const [cursor, setCursor] = useState(value || today);
  const grid = useRef<HTMLDivElement>(null);
  const y = +cursor.slice(0, 4), m = +cursor.slice(5, 7);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const cells = [...Array(first).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => isoOfParts(y, m, i + 1))];
  const off = (iso: string) => (!!min && iso < min) || (!!max && iso > max);
  const month = (n: number) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setCursor(isoOfParts(d.getUTCFullYear(), d.getUTCMonth() + 1, Math.min(+cursor.slice(8, 10), daysIn(d.getUTCFullYear(), d.getUTCMonth() + 1)))); };
  useEffect(() => { grid.current?.querySelector<HTMLButtonElement>(`[data-day="${cursor}"]`)?.focus({ preventScroll: true }); }, [cursor]);
  const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="e-cal" onKeyDown={(e) => {
      const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
      if (step) { e.preventDefault(); e.stopPropagation(); setCursor(shiftISO(cursor, step)); }
      else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); month(e.key === "PageUp" ? -1 : 1); }
    }}>
      <div className="e-cal-head">
        <button type="button" className="e-btn ghost sm icon" aria-label="Mês anterior" onClick={() => month(-1)}><Icon name="chevLeft" size="sm" /></button>
        <b aria-live="polite">{label[0].toUpperCase() + label.slice(1)}</b>
        <button type="button" className="e-btn ghost sm icon" aria-label="Próximo mês" onClick={() => month(1)}><Icon name="chevRight" size="sm" /></button>
      </div>
      <div className="e-cal-grid" ref={grid} role="grid">
        {WD_SHORT.map((w, i) => <span key={i} className="e-cal-wd" aria-hidden="true">{w}</span>)}
        {cells.map((iso, i) => iso === null ? <span key={`x${i}`} /> : (
          <button key={iso} type="button" data-day={iso} tabIndex={iso === cursor ? 0 : -1} disabled={off(iso)}
            className={`e-cal-day${iso === value ? " on" : ""}${iso === today ? " today" : ""}`} aria-pressed={iso === value} aria-label={new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
            onClick={() => onPick(iso)}>{+iso.slice(8, 10)}</button>
        ))}
      </div>
      <div className="e-cal-foot">
        <button type="button" className="e-link" disabled={off(today)} onClick={() => onPick(today)}>Hoje</button>
        {onClear && <button type="button" className="e-link" onClick={onClear}>Apagar data</button>}
      </div>
    </div>
  );
}

/** Máscara de horário ao digitar no fim: "9" vira "09:", "13" vira "13:", "0930" vira "09:30". */
export function maskTime(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (/^[3-9]/.test(d)) d = `0${d}`; // 9 → 09: não existe hora 90
  d = d.slice(0, 4);
  if (raw.includes(":")) {
    const [h, m = ""] = raw.split(":");
    return `${h.replace(/\D/g, "").slice(0, 2)}:${m.replace(/\D/g, "").slice(0, 2)}`;
  }
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d.length === 2 ? `${d}:` : d;
}
/** Lê 9, 09, 9:30, 930, 0930 ou 09:30. "" = sem horário; null = horário que não existe. */
export function parseTime(text: string): string | "" | null {
  const t = text.trim();
  if (!t) return "";
  const m = t.match(/^(\d{1,2}):?(\d{0,2})$/) ?? t.match(/^(\d{1,2})(\d{2})$/);
  const digits = t.match(/^(\d)(\d{2})$/);
  const [h, mm] = digits ? [+digits[1], +digits[2]] : m ? [+m[1], m[2] ? +m[2].padEnd(2, "0") : 0] : [NaN, NaN];
  if (!Number.isFinite(h) || h > 23 || mm > 59) return null;
  return `${pad2(h)}:${pad2(mm)}`;
}

/**
 * Campo de horário do Echo (no lugar do seletor nativo, que muda de cara em cada sistema).
 * Aceita digitar 9, 930 ou 09:30; entrega "HH:MM" (ou "" quando apagado) ao sair do campo ou com Enter.
 */
export function TimeInput({ value, onChange, label, help, error, optional, disabled, autoFocus, className = "", "aria-label": ariaLabel }: {
  value: string; onChange: (v: string) => void; label?: string; help?: string; error?: string; optional?: boolean; disabled?: boolean; autoFocus?: boolean; className?: string; "aria-label"?: string;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => { if (!editing) { setText(value); setProblem(""); } }, [value, editing]);
  const commit = () => {
    const v = parseTime(text);
    if (v === null) { setProblem("Esse horário não existe. Use de 00:00 a 23:59."); return false; }
    setProblem(""); setText(v); if (v !== value) onChange(v);
    return true;
  };
  const msg = problem || error;
  return (
    <div className={`e-field ${className}`}>
      {label && <label htmlFor={id}>{label}{optional && <span style={{ fontWeight: 500, color: "var(--ink-4)" }}>Opcional</span>}</label>}
      <div className={`e-input e-time${msg ? " is-error" : ""}${disabled ? " is-disabled" : ""}`}>
        <Icon name="clock" size="md" />
        <input id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="--:--" maxLength={5} value={text} disabled={disabled} autoFocus={autoFocus}
          aria-label={!label ? ariaLabel : undefined} aria-invalid={msg ? true : undefined} aria-describedby={msg || help ? `${id}-h` : undefined}
          onFocus={(e) => { setEditing(true); e.currentTarget.select(); }}
          onChange={(e) => { const raw = e.target.value; setText(raw.length < text.length ? raw.replace(/[^\d:]/g, "") : maskTime(raw)); if (problem) setProblem(""); }}
          onBlur={() => { if (commit()) setEditing(false); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } else if (e.key === "Escape" && text !== value) { e.preventDefault(); e.stopPropagation(); setText(value); setProblem(""); } }} />
        {optional && !disabled && text && <button type="button" className="e-inline-btn" aria-label="Apagar horário" title="Apagar horário" onMouseDown={(e) => e.preventDefault()} onClick={() => { setText(""); setProblem(""); if (value) onChange(""); }}><Icon name="x" size="sm" /></button>}
      </div>
      {(msg || help) && <div id={`${id}-h`} className={`e-help${msg ? " error" : ""}`} role={msg ? "alert" : undefined}>{msg && <Icon name="info" size="sm" />}{msg ?? help}</div>}
    </div>
  );
}

/**
 * Horário que salva direto (quadro do dia, organização do mês): guarda o que está sendo digitado e só
 * salva ao sair do campo ou com Enter, quando o horário está completo. Esc desfaz.
 */
export function InlineTime({ value, onCommit, className, "aria-label": ariaLabel }: { value: string; onCommit: (v: string | null) => void; className?: string; "aria-label"?: string }) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(value); }, [value, editing]);
  const commit = () => { setEditing(false); const v = parseTime(draft); if (v === null) { setDraft(value); return; } setDraft(v); if (v === value) return; onCommit(v || null); };
  return <input type="text" inputMode="numeric" placeholder="--:--" maxLength={5} autoComplete="off" className={className} aria-label={ariaLabel} value={draft}
    onFocus={(e) => { setEditing(true); e.currentTarget.select(); }}
    onChange={(e) => { const raw = e.target.value; setDraft(raw.length < draft.length ? raw.replace(/[^\d:]/g, "") : maskTime(raw)); }} onBlur={commit}
    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } if (e.key === "Escape" && draft !== value) { e.preventDefault(); e.stopPropagation(); setDraft(value); } }} />;
}

// ----- Popover com saída animada -------------------------------------------------

export function usePopover() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // O painel flutuante é renderizado fora do contêiner (camada própria), por isso tem ref separada.
  const pop = useRef<HTMLDivElement>(null);
  const close = () => { if (!open) return; setLeaving(true); window.setTimeout(() => { setOpen(false); setLeaving(false); }, 150); };
  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => !!t && ((wrap.current?.contains(t as Node) ?? false) || (pop.current?.contains(t as Node) ?? false));
    const down = (e: MouseEvent) => { if (!inside(e.target)) close(); };
    // Captura: o Escape fecha só o menu, sem fechar o painel ou a janela por trás.
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); (wrap.current?.querySelector("button") as HTMLButtonElement | null)?.focus(); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key, true); };
  });
  const arrows = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(pop.current?.querySelectorAll<HTMLButtonElement>(".e-menu-item:not(:disabled)") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };
  return { open, setOpen, leaving, close, wrap, pop, arrows };
}

type Popover = ReturnType<typeof usePopover>;

// Variáveis de tema e de marca herdadas do lugar onde o menu foi aberto.
const INHERIT = ["--e-accent", "--accent", "--accent-ink", "--accent-soft", "--p1", "--p2", "--p3", "--mix", "--grad", "--c"];

/**
 * Painel flutuante: fica numa camada acima de painéis e janelas, posicionado pela
 * tela (abre para cima quando falta espaço embaixo, não passa das bordas, rola por
 * dentro quando a lista é longa). Não é cortado por contêineres com rolagem.
 */
export function Floating({ p, align = "left", match = false, className = "", children, ...rest }: { p: Popover; align?: "left" | "right"; match?: boolean; className?: string; children: ReactNode; role?: string; "aria-multiselectable"?: boolean; "aria-label"?: string }) {
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden", top: 0, left: 0 });
  useLayoutEffect(() => {
    // A posição é aplicada direto no elemento: medir exige tirar o limite de altura por um instante,
    // e devolvê-lo só pelo estado do React falhava quando os valores não mudavam (o React não
    // reescreve o estilo igual). Aí a lista ficava sem limite, passava da tela e voltava ao topo
    // a cada rolagem da página ou da janela — os últimos clientes ficavam inalcançáveis.
    const place = () => {
      const anchor = p.wrap.current, el = p.pop.current;
      if (!anchor || !el) return;
      const a = anchor.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight, gap = 8, m = 12;
      const width = match ? Math.max(a.width, 200) : undefined;
      const keep = el.scrollTop;
      const scroller = el.querySelector<HTMLElement>("[data-float-scroll]");
      const keepInner = scroller?.scrollTop ?? 0;
      el.style.maxHeight = "none";
      if (scroller) scroller.style.maxHeight = "none";
      if (width) el.style.width = `${width}px`;
      const w = Math.min(el.offsetWidth, vw - m * 2);
      const natural = el.scrollHeight;
      const below = vh - a.bottom - gap - m, above = a.top - gap - m;
      const up = natural > below && above > below;
      const maxH = Math.max(120, up ? above : below);
      let left = align === "right" ? a.right - w : a.left;
      left = Math.min(Math.max(m, left), vw - w - m);
      const vars: Record<string, string> = {};
      const cs = getComputedStyle(anchor);
      for (const v of INHERIT) { const val = cs.getPropertyValue(v); if (val) vars[v] = val; }
      // Aberto para cima, o menu se prende pela base: se a busca encurta a lista, ele continua colado no campo.
      const next = { ...vars, position: "fixed", top: up ? "auto" : `${a.bottom + gap}px`, bottom: up ? `${vh - a.top + gap}px` : "auto", left: `${left}px`, width: width ? `${width}px` : "", maxWidth: `${vw - m * 2}px`, maxHeight: `${maxH}px`, overflowY: scroller ? "hidden" : natural > maxH ? "auto" : "visible", display: scroller ? "flex" : "", flexDirection: scroller ? "column" : "", visibility: "visible", transformOrigin: `${align === "right" ? "right" : "left"} ${up ? "bottom" : "top"}` } as Record<string, string>;
      for (const [k, v] of Object.entries(next)) { if (k.startsWith("--")) el.style.setProperty(k, v); else (el.style as unknown as Record<string, string>)[k] = v; }
      if (scroller) { scroller.style.maxHeight = ""; scroller.scrollTop = keepInner; }
      el.scrollTop = keep;
      setStyle(next as CSSProperties);
    };
    place();
    // Rolar a própria lista não reposiciona o menu; rolar a página ou a janela por trás, sim (ele acompanha o campo).
    const onScroll = (e: Event) => { const el = p.pop.current; if (el && e.target instanceof Node && el.contains(e.target)) return; place(); };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", onScroll, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={p.pop} className={`e-pop e-pop-float${p.leaving ? " leaving" : ""} ${className}`} style={style} onKeyDown={p.arrows} {...rest}>{children}</div>,
    document.body,
  );
}

// ----- Select ------------------------------------------------------------------------

export type Option = { value: string; label: string; icon?: IconName };

/** Compara nomes sem acento e sem diferença de maiúsculas ("fina" acha "Fina Fragrância"). */
export const normalizeText = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Lista de escolha. Com muitas opções (ou `searchable`), ganha busca por nome no topo; a lista rola
 * por dentro e cabe no espaço da tela. Teclado: setas, Enter, Esc; letras vão para a busca.
 * `loading`, `loadError` e `emptyText` diferenciam carregando, falha, nada cadastrado e busca sem resultado.
 */
export function Select({ label, value, options, placeholder = "Selecione", onChange, error, disabled, icon, "aria-label": ariaLabel, searchable, loading, loadError, onRetry, emptyText = "Nenhuma opção cadastrada.", searchPlaceholder = "Buscar pelo nome" }: { label?: string; value?: string; options: Option[]; placeholder?: string; onChange: (v: string) => void; error?: string; disabled?: boolean; icon?: IconName; "aria-label"?: string; searchable?: boolean; loading?: boolean; loadError?: boolean; onRetry?: () => void; emptyText?: string; searchPlaceholder?: string }) {
  const id = useId();
  const p = usePopover();
  const [q, setQ] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const cur = options.find((o) => o.value === value);
  const withSearch = searchable ?? options.length > 8;
  const shown = q ? options.filter((o) => normalizeText(o.label).includes(normalizeText(q))) : options;
  useEffect(() => {
    if (!p.open) { setQ(""); return; }
    window.requestAnimationFrame(() => {
      const sel = p.pop.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      // A opção escolhida aparece na lista mesmo quando está no fim (antes abria sempre no topo).
      sel?.scrollIntoView({ block: "nearest" });
      if (withSearch) search.current?.focus({ preventScroll: true });
      else (sel ?? p.pop.current?.querySelector<HTMLButtonElement>(".e-menu-item"))?.focus({ preventScroll: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open]);
  const pick = (v: string) => { onChange(v); p.close(); (p.wrap.current?.querySelector("button") as HTMLButtonElement | null)?.focus(); };
  const items = shown.map((o) => (
    <button key={o.value} type="button" role="option" aria-selected={o.value === value} className="e-menu-item" onClick={() => pick(o.value)}>
      {o.icon && <Icon name={o.icon} />}
      <span className="e-grow e-ellipsis" title={o.label}>{o.label}</span>
      {o.value === value && <Icon name="check" size="sm" />}
    </button>
  ));
  const status = loading ? <div className="e-menu-empty" role="status"><span className="e-spin-sm" aria-hidden="true" /> Carregando…</div>
    : loadError ? <div className="e-menu-empty" role="alert">Não foi possível carregar a lista.{onRetry && <> <button type="button" className="e-link" onClick={onRetry}>Tentar novamente</button></>}</div>
    : options.length === 0 ? <div className="e-menu-empty" role="status">{emptyText}</div>
    : shown.length === 0 ? <div className="e-menu-empty" role="status">Nenhum resultado para “{q}”. <button type="button" className="e-link" onClick={() => { setQ(""); search.current?.focus(); }}>Limpar busca</button></div>
    : null;
  return (
    <div className="e-field">
      {label && <span className="e-field-label" id={`${id}-l`}>{label}</span>}
      <div className={`e-select${p.open ? " open" : ""}`} ref={p.wrap} onKeyDown={p.arrows}>
        <button type="button" className={`e-input e-select-btn${error ? " is-error" : ""}`} aria-haspopup="listbox" aria-expanded={p.open} aria-labelledby={label ? `${id}-l` : undefined} aria-label={!label && ariaLabel ? `${ariaLabel}: ${cur?.label ?? placeholder}` : undefined} disabled={disabled}
          onClick={() => (p.open ? p.close() : p.setOpen(true))}
          onKeyDown={(e) => { if (!p.open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); e.stopPropagation(); p.setOpen(true); } }}>
          {icon && <Icon name={icon} size="md" />}
          <span className={`val${cur ? "" : " ph"}`} title={cur?.label}>{cur?.label ?? (loading ? "Carregando…" : placeholder)}</span>
          <Icon name="chevDown" size="md" className="chev" />
        </button>
        {p.open && (withSearch ? (
          <Floating p={p} match className="e-pop-searchable">
            <div className="e-pop-search">
              <Icon name="search" size="sm" />
              <input ref={search} type="search" value={q} placeholder={searchPlaceholder} aria-label={`${searchPlaceholder}${label ? ` · ${label}` : ""}`} aria-controls={`${id}-list`}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); if (shown[0]) pick(shown[0].value); }
                  if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); const all = p.pop.current?.querySelectorAll<HTMLButtonElement>(".e-menu-item"); all?.[all.length - 1]?.focus(); }
                }} />
              {q && <span className="e-caption tnum">{shown.length}</span>}
            </div>
            <div className="e-pop-list" role="listbox" id={`${id}-list`} aria-label={label ?? ariaLabel} data-float-scroll
              onKeyDown={(e) => { if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { search.current?.focus(); } }}>
              {status}{items}
            </div>
          </Floating>
        ) : (
          <Floating p={p} match role="listbox">
            {status}{items}
          </Floating>
        ))}
      </div>
      {error && <div className="e-help error"><Icon name="info" size="sm" />{error}</div>}
    </div>
  );
}

// ----- Menu -----------------------------------------------------------------------------

export type MenuItem = { label: string; icon?: IconName; danger?: boolean; disabled?: boolean; kbd?: string; onSelect: () => void } | "-" | { title: string };

export function Menu({ trigger, items, align = "left" }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; items: MenuItem[]; align?: "left" | "right" }) {
  const p = usePopover();
  useEffect(() => { if (p.open) window.requestAnimationFrame(() => (p.pop.current?.querySelector(".e-menu-item:not(:disabled)") as HTMLButtonElement | null)?.focus({ preventScroll: true })); }, [p.open]);
  return (
    <div className="e-select" ref={p.wrap} onKeyDown={p.arrows} style={{ display: "inline-block" }}>
      {trigger({ open: p.open, toggle: () => (p.open ? p.close() : p.setOpen(true)) })}
      {p.open && (
        <Floating p={p} align={align} role="menu">
          {items.map((it, i) =>
            it === "-" ? <div key={i} className="e-menu-sep" /> : "title" in it ? <div key={i} className="e-menu-title e-label">{it.title}</div> : (
              <button key={i} type="button" role="menuitem" className={`e-menu-item${it.danger ? " danger" : ""}`} disabled={it.disabled} onClick={() => { p.close(); it.onSelect(); }}>
                {it.icon && <Icon name={it.icon} />}<span className="e-grow">{it.label}</span>{it.kbd && <span className="meta e-mono">{it.kbd}</span>}
              </button>
            ),
          )}
        </Floating>
      )}
    </div>
  );
}

// ----- Seleção ---------------------------------------------------------------------------

const CHECK = <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>;

export function Checkbox({ label, desc, checked, indeterminate, onChange, disabled, error, radio, name, value }: { label?: ReactNode; desc?: string; checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; disabled?: boolean; error?: boolean; radio?: boolean; name?: string; value?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate; }, [indeterminate]);
  return (
    <label className={`e-check${radio ? " radio" : ""}${error ? " is-error" : ""}`}>
      <input ref={ref} type={radio ? "radio" : "checkbox"} name={name} value={value} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="box">{!radio && CHECK}</span>
      {label && <span>{label}{desc && <small>{desc}</small>}</span>}
    </label>
  );
}

export function Switch({ label, checked, onChange, disabled, size }: { label?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; size?: "lg" }) {
  return (
    <label className={`e-switch${size === "lg" ? " lg" : ""}`}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
      {label && <span>{label}</span>}
    </label>
  );
}

export function Chip({ children, pressed, onClick, icon, count, removable, color, disabled }: { children: ReactNode; pressed?: boolean; onClick?: () => void; icon?: IconName; count?: number; removable?: boolean; color?: string; disabled?: boolean }) {
  return (
    <button type="button" className="e-chip" aria-pressed={pressed} onClick={onClick} disabled={disabled}>
      {color && <i className="sw" style={{ ["--c" as string]: color }} />}
      {icon && <Icon name={icon} size="sm" />}
      {children}
      {count !== undefined && <span className="n">{count}</span>}
      {removable && <Icon name="x" className="x" />}
    </button>
  );
}

// ----- Segmentado e abas ------------------------------------------------------------------

export function Segmented<T extends string>({ items, value, onChange, label }: { items: { value: T; label: string; icon?: IconName }[]; value: T; onChange: (v: T) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const on = ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (on && pill.current) { pill.current.style.left = `${on.offsetLeft}px`; pill.current.style.width = `${on.offsetWidth}px`; }
  }, [value, items.length]);
  return (
    <div ref={ref} className="e-seg e-lite" role="tablist" aria-label={label}
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const i = items.findIndex((it) => it.value === value);
        const n = items[(i + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
        onChange(n.value);
        window.setTimeout(() => ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
      }}>
      <span className="e-seg-pill" ref={pill} aria-hidden="true" />
      {items.map((it) => (
        <button key={it.value} type="button" role="tab" aria-selected={it.value === value} tabIndex={it.value === value ? 0 : -1} onClick={() => onChange(it.value)}>
          {it.icon && <Icon name={it.icon} size="sm" />}{it.label}
        </button>
      ))}
    </div>
  );
}

export function LineTabs<T extends string>({ items, value, onChange }: { items: { value: T; label: string; icon?: IconName; count?: number; disabled?: boolean }[]; value: T; onChange: (v: T) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const on = ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    const el = ind.current;
    if (!on || !el) return;
    if (first.current) el.style.transition = "none";
    el.style.transform = `translateX(${on.offsetLeft + 12}px) scaleX(${(on.offsetWidth - 24) / 100})`;
    if (first.current) { void el.getBoundingClientRect(); el.style.transition = ""; first.current = false; }
  }, [value, items.length]);
  return (
    <div className="e-tabs-line" role="tablist" ref={ref}>
      <span className="e-tab-ind" ref={ind} aria-hidden="true" />
      {items.map((it) => (
        <button key={it.value} type="button" role="tab" aria-selected={it.value === value} disabled={it.disabled} onClick={() => onChange(it.value)}>
          {it.icon && <Icon name={it.icon} size="sm" />}{it.label}{it.count !== undefined && <span className="n">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ----- Tooltip e alerta --------------------------------------------------------------------

export function Tooltip({ text, kbd, children, bottom }: { text: string; kbd?: string; children: ReactNode; bottom?: boolean }) {
  return (
    <span className={`e-tip${bottom ? " bottom" : ""}`}>
      {children}
      <span className="bubble" role="tooltip">{text}{kbd && <kbd>{kbd}</kbd>}</span>
    </span>
  );
}

export function Alert({ kind = "info", title, children, actions, onDismiss }: { kind?: "info" | "ok" | "warn" | "danger" | "accent"; title: string; children?: ReactNode; actions?: ReactNode; onDismiss?: () => void }) {
  const ic = ({ info: "info", ok: "checkCircle", warn: "alert", danger: "xCircle", accent: "sparkle" } as const)[kind];
  return (
    <div className={`e-alert ${kind}`} role={kind === "danger" ? "alert" : "status"}>
      <span className="ico"><Icon name={ic} /></span>
      <div><b>{title}</b>{children && <p>{children}</p>}{actions && <div className="actions">{actions}</div>}</div>
      {onDismiss ? <button type="button" className="e-btn ghost sm icon" aria-label="Fechar alerta" onClick={onDismiss}><Icon name="x" /></button> : <span />}
    </div>
  );
}
