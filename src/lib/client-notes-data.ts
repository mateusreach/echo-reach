// ---------------------------------------------------------------------------
// Echo · Anotações do cliente: informações importantes, acordos, comunicados e instruções.
// Texto ou checklist, com comentários (autor, data e hora). Só a equipe da agência vê.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";

const db = supabase as any;

export type NoteKind = "informacao" | "acordo" | "comunicado" | "instrucao";
export type NoteFormat = "texto" | "checklist";
export const NOTE_KINDS: { value: NoteKind; label: string; hint: string; icon: "info" | "checkCircle" | "megaphone" | "list" }[] = [
  { value: "informacao", label: "Informação importante", hint: "o que todos precisam saber sobre o cliente", icon: "info" },
  { value: "acordo", label: "Acordo", hint: "o que foi combinado com o cliente", icon: "checkCircle" },
  { value: "comunicado", label: "Comunicado", hint: "aviso para a equipe sobre este cliente", icon: "megaphone" },
  { value: "instrucao", label: "Instrução", hint: "como fazer: tom de voz, regras, passo a passo", icon: "list" },
];
export const noteKindLabel = (k: NoteKind) => NOTE_KINDS.find((x) => x.value === k)?.label ?? k;

export type ChecklistItem = { id: string; text: string; done: boolean; doneBy?: string | null; doneByName?: string | null; doneAt?: string | null };
export type NoteComment = { id: string; noteId: string; body: string; authorId: string | null; author: string; at: string };
export type ClientNote = {
  id: string; brandId: string; kind: NoteKind; format: NoteFormat; title: string; body: string | null; items: ChecklistItem[]; pinned: boolean;
  authorId: string | null; author: string; createdAt: string; updatedAt: string; editor: string | null; comments: NoteComment[];
};
export type NoteInput = { kind: NoteKind; format: NoteFormat; title: string; body: string | null; items: ChecklistItem[]; pinned: boolean };

const nameOf = (p: any) => p?.display_name || p?.email || "Alguém da equipe";
const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

async function me(): Promise<{ id: string | null; name: string }> {
  if (isDemoMode()) return { id: "u-helena", name: "Helena Duarte" };
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id ?? null;
  if (!id) return { id: null, name: "Você" };
  const { data: p } = await supabase.from("profiles").select("display_name, email").eq("id", id).maybeSingle();
  return { id, name: nameOf(p) };
}

// ----- exemplo em memória -----
let demo: ClientNote[] | null = null;
const demoNotes = (brandId: string): ClientNote[] => {
  demo ??= [];
  if (!demo.some((n) => n.brandId === brandId)) {
    const t = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
    demo.push(
      { id: newId(), brandId, kind: "acordo", format: "texto", title: "Aprovação em até 48h", body: "O cliente se comprometeu a aprovar os materiais em até 2 dias úteis. Passou disso, seguimos com a programação.", items: [], pinned: true, authorId: "u-helena", author: "Helena Duarte", createdAt: t(72), updatedAt: t(72), editor: null, comments: [{ id: newId(), noteId: "", body: "Combinado na reunião de outubro.", authorId: "u-rafael", author: "Rafael Monteiro", at: t(70) }] },
      { id: newId(), brandId, kind: "instrucao", format: "checklist", title: "Antes de enviar ao cliente", body: null, items: [{ id: newId(), text: "Conferir logo na versão nova", done: true, doneByName: "Camila Rocha", doneAt: t(20) }, { id: newId(), text: "Legenda sem emoji no início", done: false }, { id: newId(), text: "Marcar @ do perfil parceiro", done: false }], pinned: false, authorId: "u-rafael", author: "Rafael Monteiro", createdAt: t(30), updatedAt: t(20), editor: "Camila Rocha", comments: [] },
    );
  }
  return demo.filter((n) => n.brandId === brandId);
};

// ----- leitura -----
export async function listClientNotes(brandId: string): Promise<ClientNote[]> {
  if (isDemoMode()) return structuredClone(demoNotes(brandId)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const { data, error } = await db.from("client_notes")
    .select("*, author:profiles!client_notes_created_by_fkey(display_name, email), editor:profiles!client_notes_updated_by_fkey(display_name, email)")
    .eq("brand_id", brandId).order("pinned", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  const ids = (data ?? []).map((n: any) => n.id);
  const comments = ids.length ? await db.from("client_note_comments").select("*, author:profiles!client_note_comments_created_by_fkey(display_name, email)").in("note_id", ids).order("created_at") : { data: [] };
  if (comments.error) throw comments.error;
  return (data ?? []).map((n: any): ClientNote => ({
    id: n.id, brandId: n.brand_id, kind: n.kind, format: n.format, title: n.title, body: n.body, items: Array.isArray(n.items) ? n.items : [], pinned: !!n.pinned,
    authorId: n.created_by, author: nameOf(n.author), createdAt: n.created_at, updatedAt: n.updated_at, editor: n.updated_by ? nameOf(n.editor) : null,
    comments: ((comments.data ?? []) as any[]).filter((c) => c.note_id === n.id).map((c) => ({ id: c.id, noteId: c.note_id, body: c.body, authorId: c.created_by, author: nameOf(c.author), at: c.created_at })),
  }));
}

// ----- escrita -----
export async function saveNote(brandId: string, id: string | null, input: NoteInput) {
  const title = input.title.trim();
  if (!title) throw new Error("Dê um título à anotação.");
  const items = input.format === "checklist" ? input.items.filter((i) => i.text.trim()).map((i) => ({ ...i, text: i.text.trim() })) : [];
  const body = input.body?.trim() || null;
  const who = await me();
  if (isDemoMode()) {
    const list = demoNotes(brandId);
    const now = new Date().toISOString();
    if (id) { const n = demo!.find((x) => x.id === id); if (n) Object.assign(n, { ...input, title, body, items, updatedAt: now, editor: who.name }); }
    else demo!.push({ id: newId(), brandId, ...input, title, body, items, authorId: who.id, author: who.name, createdAt: now, updatedAt: now, editor: null, comments: [] });
    void list;
    return;
  }
  const row = { kind: input.kind, format: input.format, title, body, items, pinned: input.pinned };
  const { error } = id ? await db.from("client_notes").update({ ...row, updated_by: who.id }).eq("id", id) : await db.from("client_notes").insert({ ...row, brand_id: brandId });
  if (error) throw error;
}

export async function deleteNote(id: string) {
  if (isDemoMode()) { demo = (demo ?? []).filter((n) => n.id !== id); return; }
  const { error } = await db.from("client_notes").delete().eq("id", id);
  if (error) throw error;
}

export async function setPinned(note: ClientNote, pinned: boolean) {
  if (isDemoMode()) { const n = demo?.find((x) => x.id === note.id); if (n) n.pinned = pinned; return; }
  const { error } = await db.from("client_notes").update({ pinned }).eq("id", note.id);
  if (error) throw error;
}

/** Marca/desmarca um item do checklist registrando quem marcou e quando. */
export async function toggleItem(note: ClientNote, itemId: string, done: boolean) {
  const who = await me();
  const now = new Date().toISOString();
  const items = note.items.map((i) => (i.id === itemId ? { ...i, done, doneBy: done ? who.id : null, doneByName: done ? who.name : null, doneAt: done ? now : null } : i));
  if (isDemoMode()) { const n = demo?.find((x) => x.id === note.id); if (n) { n.items = items; n.updatedAt = now; n.editor = who.name; } return; }
  const { error } = await db.from("client_notes").update({ items, updated_by: who.id }).eq("id", note.id);
  if (error) throw error;
}

export async function addComment(note: ClientNote, body: string) {
  const text = body.trim();
  if (!text) return;
  const who = await me();
  if (isDemoMode()) { const n = demo?.find((x) => x.id === note.id); n?.comments.push({ id: newId(), noteId: note.id, body: text, authorId: who.id, author: who.name, at: new Date().toISOString() }); return; }
  const { error } = await db.from("client_note_comments").insert({ note_id: note.id, brand_id: note.brandId, body: text, created_by: who.id });
  if (error) throw error;
}

export async function deleteComment(c: NoteComment) {
  if (isDemoMode()) { const n = demo?.find((x) => x.id === c.noteId || x.comments.some((y) => y.id === c.id)); if (n) n.comments = n.comments.filter((y) => y.id !== c.id); return; }
  const { error } = await db.from("client_note_comments").delete().eq("id", c.id);
  if (error) throw error;
}

export const newChecklistItem = (text = ""): ChecklistItem => ({ id: newId(), text, done: false });

/** "10/11 às 14:32" (ou "hoje às 14:32"). */
export function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${same ? "hoje" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: d.getFullYear() === today.getFullYear() ? undefined : "2-digit" })} às ${time}`;
}
