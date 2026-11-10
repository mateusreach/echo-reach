// ---------------------------------------------------------------------------
// Mural do cliente: informações importantes, acordos, comunicados e instruções.
// Fica no topo da página do cliente no Workspace; os fixados também aparecem
// dentro de cada demanda daquele cliente (ficha da tarefa).
// ---------------------------------------------------------------------------
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Avatar, Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Checkbox, Chip, Field, Menu, Segmented, Switch, TextArea } from "./controls";
import { Drawer } from "./overlays";
import { Icon } from "./icon";
import { useAccess } from "./session";
import {
  addComment, deleteComment, deleteNote, listClientNotes, newChecklistItem, NOTE_KINDS, noteKindLabel, saveNote, setPinned, toggleItem, when,
  type ChecklistItem, type ClientNote, type NoteFormat, type NoteInput, type NoteKind,
} from "@/lib/client-notes-data";

const KIND_TONE: Record<NoteKind, string> = { informacao: "var(--env-workspace, #6366f1)", acordo: "var(--ok, #16a34a)", comunicado: "var(--warn, #d97706)", instrucao: "var(--review-ink, #7c3aed)" };
const EMPTY: NoteInput = { kind: "informacao", format: "texto", title: "", body: "", items: [], pinned: false };

export function ClientNotes({ brandId, brandName }: { brandId: string; brandName: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["client-notes", brandId], queryFn: () => listClientNotes(brandId), retry: 0 });
  const [kind, setKind] = useState<NoteKind | "">("");
  const [editing, setEditing] = useState<{ id: string | null; input: NoteInput } | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["client-notes", brandId] });
  const notes = q.data ?? [];
  const shown = notes.filter((n) => !kind || n.kind === kind);
  return (
    <section className="cn-board e-glass" aria-label={`Anotações de ${brandName}`}>
      <header className="cn-head">
        <button type="button" className="cn-title" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <Icon name="pin" size="sm" /><b>Anotações do cliente</b><span className="e-badge glass tnum">{notes.length}</span><Icon name={collapsed ? "chevDown" : "chevUp"} size="sm" />
        </button>
        {!collapsed && <div className="cn-filters">
          <Chip pressed={!kind} onClick={() => setKind("")}>Todas</Chip>
          {NOTE_KINDS.map((k) => { const n = notes.filter((x) => x.kind === k.value).length; return <Chip key={k.value} pressed={kind === k.value} onClick={() => setKind(kind === k.value ? "" : k.value)} color={KIND_TONE[k.value]}>{k.label}{n ? ` · ${n}` : ""}</Chip>; })}
        </div>}
        <Button size="sm" icon="plus" onClick={() => setEditing({ id: null, input: { ...EMPTY, kind: kind || "informacao" } })}>Nova anotação</Button>
      </header>
      {!collapsed && (q.isLoading ? <Skeleton h={120} r={16} /> : q.isError ? <EmptyState compact kind="error" title="Anotações indisponíveis" text="Verifique se a atualização do banco de dados foi aplicada." actions={<Button size="sm" variant="secondary" onClick={() => q.refetch()}>Tentar de novo</Button>} />
        : shown.length === 0 ? <EmptyState compact icon="pin" title={kind ? `Nenhuma anotação do tipo ${noteKindLabel(kind).toLowerCase()}` : "Nenhuma anotação ainda"} text="Registre aqui acordos, informações importantes, comunicados e instruções deste cliente. Os fixados aparecem também dentro de cada demanda." />
        : <div className="cn-grid">{shown.map((n) => <NoteCard key={n.id} note={n} onEdit={() => setEditing({ id: n.id, input: { kind: n.kind, format: n.format, title: n.title, body: n.body ?? "", items: n.items, pinned: n.pinned } })} onChanged={refresh} />)}</div>)}
      <NoteEditor brandId={brandId} state={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void refresh(); }} />
    </section>
  );
}

function NoteCard({ note, onEdit, onChanged }: { note: ClientNote; onEdit: () => void; onChanged: () => void }) {
  const { session } = useAccess();
  const myId = session?.userId ?? null;
  const [open, setOpen] = useState(note.comments.length > 0 && note.comments.length <= 2);
  const [more, setMore] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast.success(ok); onChanged(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } };
  const done = note.items.filter((i) => i.done).length;
  const long = (note.body ?? "").length > 320;
  return (
    <article className={`cn-card${note.pinned ? " pinned" : ""}`} style={{ ["--c" as string]: KIND_TONE[note.kind] }}>
      <div className="cn-card-head">
        <Badge tone="glass">{noteKindLabel(note.kind)}</Badge>
        {note.pinned && <span className="cn-pin" title="Fixada: aparece também nas demandas deste cliente"><Icon name="pin" size="sm" />fixada</span>}
        <span style={{ flex: 1 }} />
        <Menu align="right" items={[
          { label: "Editar", icon: "edit", onSelect: onEdit },
          { label: note.pinned ? "Desafixar" : "Fixar no topo e nas demandas", icon: "pin", onSelect: () => void run(() => setPinned(note, !note.pinned), note.pinned ? "Desafixada" : "Fixada") },
          "-",
          { label: "Excluir", icon: "trash", danger: true, onSelect: () => { if (window.confirm(`Excluir “${note.title}” e os comentários?`)) void run(() => deleteNote(note.id), "Anotação excluída"); } },
        ]} trigger={({ toggle }) => <button type="button" className="cn-more" aria-label={`Ações de ${note.title}`} onClick={toggle}><Icon name="more" size="sm" /></button>} />
      </div>
      <h4 className="cn-card-title">{note.title}</h4>
      {note.body && <p className={`cn-body${long && !more ? " clamp" : ""}`}>{note.body}</p>}
      {long && <button type="button" className="e-link cn-link" onClick={() => setMore(!more)}>{more ? "Mostrar menos" : "Ler tudo"}</button>}
      {note.format === "checklist" && note.items.length > 0 && <>
        <div className="cn-progress"><span className="ld-progress"><i style={{ width: `${(done / note.items.length) * 100}%` }} /></span><small className="tnum">{done}/{note.items.length}</small></div>
        <ul className="cn-items">
          {note.items.map((i) => (
            <li key={i.id} className={i.done ? "done" : ""}>
              <Checkbox checked={i.done} onChange={(v) => void run(() => toggleItem(note, i.id, v))} label={<span className="cn-item"><span>{i.text}</span>{i.done && (i.doneByName || i.doneAt) && <small>{i.doneByName ?? "feito"}{i.doneAt ? ` · ${when(i.doneAt)}` : ""}</small>}</span>} />
            </li>
          ))}
        </ul>
      </>}
      <footer className="cn-meta">
        <Avatar name={note.author} size="xs" />
        <span>Publicado por <b>{note.author}</b> · {when(note.createdAt)}{note.editor && note.updatedAt !== note.createdAt ? ` · atualizado por ${note.editor} ${when(note.updatedAt)}` : ""}</span>
      </footer>
      <button type="button" className="cn-comments-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="message" size="sm" />{note.comments.length ? `${note.comments.length} ${note.comments.length === 1 ? "comentário" : "comentários"}` : "Comentar"}<Icon name={open ? "chevUp" : "chevDown"} size="sm" />
      </button>
      {open && <div className="cn-comments">
        {note.comments.map((c) => (
          <div key={c.id} className="cn-comment">
            <Avatar name={c.author} size="xs" />
            <div className="e-grow" style={{ minWidth: 0 }}>
              <span className="cn-comment-head"><b>{c.author}</b><small>{when(c.at)}</small>{c.authorId && c.authorId === myId && <button type="button" className="cn-del" aria-label="Apagar comentário" onClick={() => void run(() => deleteComment(c))}><Icon name="trash" size="sm" /></button>}</span>
              <p>{c.body}</p>
            </div>
          </div>
        ))}
        <form className="cn-new-comment" onSubmit={async (e) => { e.preventDefault(); if (!text.trim() || busy) return; setBusy(true); await run(() => addComment(note, text)); setText(""); setBusy(false); }}>
          <input className="e-input" placeholder="Escreva um comentário" value={text} onChange={(e) => setText(e.target.value)} aria-label="Novo comentário" />
          <Button size="sm" type="submit" icon="send" loading={busy} disabled={!text.trim()} aria-label="Enviar comentário" />
        </form>
      </div>}
    </article>
  );
}

function NoteEditor({ brandId, state, onClose, onSaved }: { brandId: string; state: { id: string | null; input: NoteInput } | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<NoteInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (state) setF({ ...state.input, items: state.input.items.length ? state.input.items : state.input.format === "checklist" ? [newChecklistItem()] : [] }); }, [state]);
  const setItem = (i: number, patch: Partial<ChecklistItem>) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  return (
    <Drawer open={!!state} onClose={() => !busy && onClose()} eyebrow="Anotações do cliente" title={state?.id ? "Editar anotação" : "Nova anotação"}
      footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>Cancelar</Button><Button icon="check" loading={busy} disabled={!f.title.trim()} onClick={async () => { setBusy(true); try { await saveNote(brandId, state?.id ?? null, f); toast.success(state?.id ? "Anotação atualizada" : "Anotação publicada"); onSaved(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); } }}>{state?.id ? "Salvar" : "Publicar"}</Button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="e-field">
          <span className="e-field-label">Tipo</span>
          <div className="cn-kinds">{NOTE_KINDS.map((k) => (
            <button key={k.value} type="button" className={`cn-kind${f.kind === k.value ? " on" : ""}`} style={{ ["--c" as string]: KIND_TONE[k.value] }} onClick={() => setF({ ...f, kind: k.value })}>
              <Icon name={k.icon} size="sm" /><b>{k.label}</b><small>{k.hint}</small>
            </button>
          ))}</div>
        </div>
        <div className="e-field"><span className="e-field-label">Formato</span>
          <Segmented<NoteFormat> label="Formato" value={f.format} onChange={(format) => setF({ ...f, format, items: format === "checklist" && !f.items.length ? [newChecklistItem()] : f.items })} items={[{ value: "texto", label: "Texto", icon: "fileText" }, { value: "checklist", label: "Checklist", icon: "checks" }]} />
        </div>
        <Field label="Título" value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={f.kind === "acordo" ? "Ex.: Aprovação em até 48h" : f.kind === "instrucao" ? "Ex.: Tom de voz e regras de legenda" : f.kind === "comunicado" ? "Ex.: Cliente em férias de 20 a 30/11" : "Ex.: Contato principal e horários"} autoFocus />
        <TextArea label={f.format === "checklist" ? "Descrição (opcional)" : "Texto"} value={f.body ?? ""} maxLength={8000} rows={f.format === "checklist" ? 3 : 7} onChange={(e) => setF({ ...f, body: e.target.value })} />
        {f.format === "checklist" && <div className="e-field">
          <span className="e-field-label">Itens</span>
          <div className="cn-edit-items">
            {f.items.map((it, i) => (
              <div key={it.id} className="cn-edit-item">
                <Icon name={it.done ? "checkCircle" : "circle"} size="sm" />
                <input className="e-input" value={it.text} placeholder={`Item ${i + 1}`} aria-label={`Item ${i + 1}`} onChange={(e) => setItem(i, { text: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setF((x) => ({ ...x, items: [...x.items.slice(0, i + 1), newChecklistItem(), ...x.items.slice(i + 1)] })); } }} />
                <button type="button" aria-label={`Remover item ${i + 1}`} onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))}><Icon name="x" size="sm" /></button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="secondary" icon="plus" onClick={() => setF((x) => ({ ...x, items: [...x.items, newChecklistItem()] }))}>Adicionar item</Button>
        </div>}
        <Switch label="Fixar no topo (aparece também dentro de cada demanda deste cliente)" checked={f.pinned} onChange={(pinned) => setF({ ...f, pinned })} />
      </div>
    </Drawer>
  );
}

/** Versão compacta para a ficha da demanda: só as fixadas do cliente. */
export function PinnedClientNotes({ brandId, brandSlug }: { brandId: string; brandSlug: string }) {
  const q = useQuery({ queryKey: ["client-notes", brandId], queryFn: () => listClientNotes(brandId), retry: 0, staleTime: 60_000 });
  const pinned = (q.data ?? []).filter((n) => n.pinned);
  if (!pinned.length) return null;
  return (
    <div className="cn-pinned" aria-label="Anotações fixadas do cliente">
      <span className="e-label"><Icon name="pin" size="sm" /> Do cliente · fixadas</span>
      {pinned.slice(0, 4).map((n) => (
        <div key={n.id} className="cn-pinned-row" style={{ ["--c" as string]: KIND_TONE[n.kind] }}>
          <b>{noteKindLabel(n.kind)} · {n.title}</b>
          {n.format === "checklist" ? <small>{n.items.filter((i) => i.done).length}/{n.items.length} itens · {n.items.filter((i) => !i.done).slice(0, 2).map((i) => i.text).join(" · ")}</small> : n.body && <small className="cn-clamp2">{n.body}</small>}
        </div>
      ))}
      <Link to={"/workspace/cliente/$brandSlug" as never} params={{ brandSlug } as never} className="e-link" style={{ fontSize: 12.5 }}>Ver todas as anotações <Icon name="arrowRight" size="sm" /></Link>
    </div>
  );
}
