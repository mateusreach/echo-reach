// ---------------------------------------------------------------------------
// Echo · Meu Painel
// Blocos de texto, imagem e link que cada pessoa monta e escolhe onde aparecem.
// Pessoal = só quem criou vê. Equipe = toda a equipe da agência vê.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";

export type PanelPage = "inicio" | "workspace" | "brand" | "espaco360" | "configuracoes";
export const PANEL_PAGES: { value: PanelPage; label: string }[] = [
  { value: "inicio", label: "Início" },
  { value: "workspace", label: "Workspace" },
  { value: "brand", label: "Brand" },
  { value: "espaco360", label: "Espaço 360" },
  { value: "configuracoes", label: "Configurações" },
];
export type PanelKind = "link" | "texto" | "imagem";
export type PanelScope = "pessoal" | "equipe";
export type PanelBlock = {
  id: string; ownerId: string; mine: boolean; scope: PanelScope; kind: PanelKind; title: string;
  body: string | null; url: string | null; imageUrl: string | null; pages: PanelPage[]; position: number;
};
export type PanelInput = Omit<PanelBlock, "id" | "ownerId" | "mine" | "position"> & { id?: string };

const db = supabase as any;
let demo: PanelBlock[] = [
  { id: "pb1", ownerId: "me", mine: true, scope: "equipe", kind: "link", title: "Comercial · propostas", body: "Modelos e tabela de preços", url: "https://drive.google.com", imageUrl: null, pages: ["inicio", "workspace"], position: 1 },
  { id: "pb2", ownerId: "me", mine: true, scope: "pessoal", kind: "link", title: "Minha agenda", body: null, url: "https://calendar.google.com", imageUrl: null, pages: ["inicio"], position: 2 },
  { id: "pb3", ownerId: "me", mine: true, scope: "pessoal", kind: "texto", title: "Lembrete do dia", body: "Revisar os carrosséis antes das 16h.", url: null, imageUrl: null, pages: ["inicio"], position: 3 },
];

/** Normaliza links: aceita "site.com" e acrescenta https://; recusa esquemas perigosos. */
export function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^(https?:\/\/|mailto:|\/)/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) throw new Error("Use um link que comece com https://, mailto: ou um endereço do próprio Echo (/…).");
  return `https://${v}`;
}

export async function listPanel(): Promise<PanelBlock[]> {
  if (isDemoMode()) return structuredClone(demo).sort((a, b) => a.position - b.position);
  const { data: s } = await supabase.auth.getSession();
  const uid = s.session?.user.id;
  const { data, error } = await db.from("user_panel_blocks").select("*").order("position").order("created_at");
  if (error) throw error;
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id, ownerId: r.owner_id, mine: r.owner_id === uid, scope: r.scope, kind: r.kind, title: r.title,
    body: r.body, url: r.url, imageUrl: r.image_url, pages: r.pages ?? ["inicio"], position: r.position,
  }));
}

export async function savePanelBlock(input: PanelInput, position: number): Promise<void> {
  const row = {
    scope: input.scope, kind: input.kind, title: input.title.trim(), body: input.body?.trim() || null,
    url: input.url ? normalizeUrl(input.url) : null, image_url: input.imageUrl || null, pages: input.pages.length ? input.pages : ["inicio"],
  };
  if (!row.title) throw new Error("Dê um título ao bloco.");
  if (input.kind === "link" && !row.url) throw new Error("Informe o link.");
  if (input.kind === "imagem" && !row.image_url) throw new Error("Envie uma imagem ou cole o endereço dela.");
  if (isDemoMode()) {
    const block: PanelBlock = { id: input.id ?? `pb${Date.now()}`, ownerId: "me", mine: true, scope: row.scope, kind: row.kind, title: row.title, body: row.body, url: row.url, imageUrl: row.image_url, pages: row.pages as PanelPage[], position };
    demo = input.id ? demo.map((b) => (b.id === input.id ? { ...block, position: b.position } : b)) : [...demo, block];
    return;
  }
  if (input.id) {
    const { error } = await db.from("user_panel_blocks").update(row).eq("id", input.id);
    if (error) throw error;
    return;
  }
  const { data: s } = await supabase.auth.getSession();
  const uid = s.session?.user.id;
  const { data: prof, error: pe } = await db.from("profiles").select("organization_id").eq("id", uid).maybeSingle();
  if (pe) throw pe;
  if (!prof?.organization_id) throw new Error("Sua conta ainda não está ligada a uma organização.");
  const { error } = await db.from("user_panel_blocks").insert({ ...row, organization_id: prof.organization_id, owner_id: uid, position });
  if (error) throw new Error(error.message.includes("row-level security") ? "Você não tem permissão para este bloco." : error.message);
}

export async function deletePanelBlock(id: string) {
  if (isDemoMode()) { demo = demo.filter((b) => b.id !== id); return; }
  const { error } = await db.from("user_panel_blocks").delete().eq("id", id);
  if (error) throw error;
}

/** Ordem dos blocos (só os que a pessoa pode editar mudam de posição). */
export async function reorderPanel(ids: string[]) {
  if (isDemoMode()) { demo = demo.map((b) => ({ ...b, position: ids.indexOf(b.id) + 1 || b.position })); return; }
  const results = await Promise.all(ids.map((id, i) => db.from("user_panel_blocks").update({ position: i + 1 }).eq("id", id)));
  const failed = results.find((r: any) => r.error);
  if (failed) throw failed.error;
}
