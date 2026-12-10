// ---------------------------------------------------------------------------
// Echo · Calendário de planejamento do cliente (dados)
// O mês do cliente em rascunho: conteúdos (com briefing, legenda, arquivos e
// checklist), ações, campanhas, cronogramas de WhatsApp, eventos e datas.
// A equipe constrói, revisa e só então salva e envia os conteúdos prontos para
// aprovação (viram materiais do Like numa rodada do mês).
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
import { getBrandBySlug } from "@/lib/reach-data";
import { PAUTA_MARK, cancelItem, createItem, createLink, createRound, demoArt, getItem, getSettings, saveSettings, sendItems, type Asset, type ItemKind, type ScriptSection } from "@/lib/like-data";
import { DEFAULT_SETTINGS, datesBetween, suggestSegments, type CalDate, type CalendarSettings, type CustomDate, type DateKind, type DateSpan } from "@/lib/commercial-dates";
import type { IconName } from "@/components/echo/icon";

const db = supabase as any;

export type EntryKind = "conteudo" | "acao" | "campanha" | "whatsapp" | "evento" | "data" | "outro";
export const ENTRY_KINDS: { value: EntryKind; label: string; icon: IconName; color: string; range: boolean }[] = [
  { value: "conteudo", label: "Conteúdo", icon: "image", color: "#E9619F", range: false },
  { value: "acao", label: "Ação", icon: "flag", color: "#E4671A", range: true },
  { value: "campanha", label: "Campanha", icon: "target", color: "#8E74F0", range: true },
  { value: "whatsapp", label: "WhatsApp", icon: "message", color: "#1F9D5C", range: true },
  { value: "evento", label: "Evento", icon: "calendar", color: "#3F8FEA", range: true },
  { value: "data", label: "Data importante", icon: "star", color: "#C9961A", range: true },
  { value: "outro", label: "Outro", icon: "sparkle", color: "#7A7F8E", range: true },
];
export const kindMeta = (k: EntryKind) => ENTRY_KINDS.find((x) => x.value === k) ?? ENTRY_KINDS[ENTRY_KINDS.length - 1];

export type EntryStatus = "rascunho" | "em_producao" | "pronto" | "enviado" | "aprovado" | "ajustes";
export const ENTRY_STATUS: Record<EntryStatus, { label: string; tone: "draft" | "doing" | "review" | "approved" | "adjust" | "done" }> = {
  rascunho: { label: "Rascunho", tone: "draft" },
  em_producao: { label: "Em produção", tone: "doing" },
  pronto: { label: "Pronto para aprovação", tone: "review" },
  enviado: { label: "Com o cliente", tone: "review" },
  aprovado: { label: "Aprovado", tone: "approved" },
  ajustes: { label: "Ajustes pedidos", tone: "adjust" },
};
export const FORMATS: { value: ItemKind; label: string; steps: string[] }[] = [
  { value: "post", label: "Post", steps: ["Ideia e briefing", "Arte", "Legenda", "Revisão interna"] },
  { value: "carrossel", label: "Carrossel", steps: ["Roteiro dos cards", "Arte dos cards", "Legenda", "Revisão interna"] },
  { value: "video", label: "Vídeo / Reels", steps: ["Roteiro", "Gravação", "Edição", "Legenda", "Revisão interna"] },
  { value: "stories", label: "Stories", steps: ["Roteiro", "Arte ou gravação", "Revisão interna"] },
  { value: "roteiro", label: "Roteiro", steps: ["Roteiro", "Revisão interna"] },
  { value: "texto", label: "Texto", steps: ["Texto", "Revisão interna"] },
  { value: "peca", label: "Peça gráfica", steps: ["Briefing", "Arte", "Revisão interna"] },
  { value: "outro", label: "Outro", steps: ["Produção", "Revisão interna"] },
];

export type ChecklistItem = { id: string; text: string; done: boolean };
/** Avaliação interna do briefing e do material, antes de ir ao cliente. */
export type ReviewStatus = "pendente" | "aprovado" | "ajustes";
export type ReviewNote = { id: string; kind: "ajuste" | "instrucao"; text: string; author: string; at: string; done: boolean; doneBy?: string | null };
export type EntryReview = { status: ReviewStatus; notes: ReviewNote[]; by?: string | null; at?: string | null };
export const REVIEW_STATUS: Record<ReviewStatus, { label: string; tone: "draft" | "approved" | "adjust" }> = {
  pendente: { label: "Aguardando avaliação", tone: "draft" },
  aprovado: { label: "Aprovado pela equipe", tone: "approved" },
  ajustes: { label: "Ajustes pedidos", tone: "adjust" },
};
export const blankReview = (): EntryReview => ({ status: "pendente", notes: [] });
/**
 * Avaliação da pauta pelo cliente: a ideia (formato, objetivo, roteiro, referências) é aprovada
 * antes da produção, para a equipe não produzir em cima de algo que o cliente não quer.
 * Depois vem a avaliação do post final (arte e legenda), com o material pronto.
 */
export type PautaStatus = "nao_enviada" | "com_cliente" | "ajustes" | "aprovada";
export type PautaState = { status: PautaStatus; itemId: string | null; sentAt: string | null };
export const blankPauta = (): PautaState => ({ status: "nao_enviada", itemId: null, sentAt: null });
export const PAUTA_STATUS: Record<PautaStatus, { label: string; tone: "draft" | "review" | "approved" | "adjust" }> = {
  nao_enviada: { label: "Pauta não enviada", tone: "draft" },
  com_cliente: { label: "Pauta com o cliente", tone: "review" },
  ajustes: { label: "Ajustes na pauta", tone: "adjust" },
  aprovada: { label: "Pauta aprovada", tone: "approved" },
};
const asPauta = (v: any): PautaState => (v && typeof v === "object" && ["nao_enviada", "com_cliente", "ajustes", "aprovada"].includes(v.status) ? { status: v.status, itemId: v.itemId ?? null, sentAt: v.sentAt ?? null } : blankPauta());
const asReview = (v: any): EntryReview => (v && typeof v === "object" && !Array.isArray(v) ? { status: ["pendente", "aprovado", "ajustes"].includes(v.status) ? v.status : "pendente", notes: Array.isArray(v.notes) ? v.notes : [], by: v.by ?? null, at: v.at ?? null } : blankReview());
export type CalEntry = {
  id: string; brandId: string; kind: EntryKind; title: string; start: string; end: string | null; time: string | null; color: string | null; notes: string | null;
  format: ItemKind | null; channel: string | null; campaignId: string | null; status: EntryStatus; briefing: string | null; caption: string | null; cta: string | null; hashtags: string | null;
  owner: string | null; files: Asset[]; checklist: ChecklistItem[]; likeItemId: string | null; position: number;
  /** Objetivo do post (o que ele precisa provocar). */
  objective: string | null;
  /** Link da pasta do Drive com o material bruto para a equipe editar. */
  driveUrl: string | null;
  /** Referências visuais e de texto (links e observações). */
  references: string | null;
  review: EntryReview;
  /** Avaliação da pauta pelo cliente (antes da produção). */
  pauta?: PautaState;
};
export type EntryInput = Omit<CalEntry, "id" | "brandId" | "likeItemId" | "position"> & { id?: string };
export type MonthStatus = "rascunho" | "em_revisao" | "enviado";
/** Organização interna do mês: checklist, gravações e links de documentos, roteiros e mídias. */
/** `agendaId`: tarefa criada na agenda do Workspace a partir deste item (quando foi incluído na agenda). */
/** `labels`: ids das etiquetas do cliente (ver PlanLabel) aplicadas ao item. */
export type PlanTask = { id: string; text: string; done: boolean; important: boolean; due: string | null; owner: string | null; agendaId?: string | null; labels?: string[] };
export type PlanShoot = { id: string; date: string; time: string | null; title: string; place: string | null; notes: string | null; done: boolean; agendaId?: string | null; labels?: string[] };
export type PlanLinkKind = "documento" | "roteiro" | "midia" | "drive" | "referencia" | "outro";
export type PlanLink = { id: string; label: string; url: string; kind: PlanLinkKind; agendaId?: string | null };
/** Lembrete criado a partir das anotações do mês (vai para a agenda). */
export type PlanReminder = { id: string; text: string; due: string; owner: string | null; agendaId: string | null };
/** `care`: coluna de atendimento (o que precisa ser feito com o cliente: pedir fotos, cobrar material…). */
export type MonthPlan = { tasks: PlanTask[]; care: PlanTask[]; shoots: PlanShoot[]; links: PlanLink[]; reminders: PlanReminder[] };
export const PLAN_LINK_KINDS: { value: PlanLinkKind; label: string; icon: string }[] = [
  { value: "documento", label: "Documento", icon: "fileText" }, { value: "roteiro", label: "Roteiro", icon: "edit" },
  { value: "midia", label: "Mídias", icon: "image" }, { value: "drive", label: "Pasta do Drive", icon: "folder" },
  { value: "referencia", label: "Referência", icon: "star" }, { value: "outro", label: "Outro", icon: "link" },
];
// ----- Etiquetas do cliente (estilo Trello) ------------------------------------------------
export type PlanLabel = { id: string; name: string; color: string };
export const LABEL_COLORS: { value: string; label: string }[] = [
  { value: "#3fae5a", label: "Verde" }, { value: "#e2b203", label: "Amarelo" }, { value: "#f18d13", label: "Laranja" },
  { value: "#e5484d", label: "Vermelho" }, { value: "#9f5fe0", label: "Roxo" }, { value: "#2f7de1", label: "Azul" },
  { value: "#15a6c2", label: "Ciano" }, { value: "#82b536", label: "Lima" }, { value: "#e0569b", label: "Rosa" }, { value: "#7a8699", label: "Cinza" },
];
export const SUGGESTED_LABELS: Omit<PlanLabel, "id">[] = [
  { name: "Reels", color: "#9f5fe0" }, { name: "Anúncio", color: "#f18d13" }, { name: "Carrossel", color: "#2f7de1" },
  { name: "Story", color: "#e0569b" }, { name: "Estático", color: "#3fae5a" },
];
export const newLabelId = () => uid("lb");
const readLabels = (v: unknown): PlanLabel[] => arr(v).filter((l: any) => l && typeof l.name === "string" && typeof l.id === "string").map((l: any) => ({ id: l.id, name: l.name, color: typeof l.color === "string" ? l.color : "#7a8699" }));
const demoLabels = new Map<string, PlanLabel[]>();
/** Etiquetas do cliente: valem para todos os meses. Ficam numa entrada oculta do calendário (sem migração). */
export async function loadClientLabels(brandId: string): Promise<PlanLabel[]> {
  if (isDemoMode()) return structuredClone(demoLabels.get(brandId) ?? []);
  const { data, error } = await db.from("calendar_entries").select("checklist").eq("brand_id", brandId).eq("kind", "outro").eq("title", LABELS_TITLE).eq("start_date", LABELS_DATE).limit(1);
  if (error) throw error;
  const row = (data as any[] | null)?.[0];
  return readLabels(arr(row?.checklist).find((c: any) => c?.id === "__labels")?.labels);
}
export async function saveClientLabels(brandId: string, labels: PlanLabel[]) {
  if (isDemoMode()) { demoLabels.set(brandId, structuredClone(labels)); return; }
  const checklist = [{ id: "__labels", text: "", done: true, labels }];
  const { data: found, error: e1 } = await db.from("calendar_entries").select("id").eq("brand_id", brandId).eq("kind", "outro").eq("title", LABELS_TITLE).eq("start_date", LABELS_DATE).limit(1);
  if (e1) throw e1;
  const id = (found as any[] | null)?.[0]?.id;
  const { error } = id
    ? await db.from("calendar_entries").update({ checklist }).eq("id", id)
    : await db.from("calendar_entries").insert({ brand_id: brandId, kind: "outro", title: LABELS_TITLE, start_date: LABELS_DATE, status: "rascunho", checklist, position: 9999 });
  if (error) throw error;
}

export const blankPlan = (): MonthPlan => ({ tasks: [], care: [], shoots: [], links: [], reminders: [] });
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const readIds = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === "string");
const readTasks = (v: unknown, p: string): PlanTask[] => arr(v).filter((t: any) => t && typeof t.text === "string").map((t: any) => ({ id: String(t.id ?? uid(p)), text: t.text, done: !!t.done, important: !!t.important, due: t.due ?? null, owner: t.owner ?? null, agendaId: t.agendaId ?? null, labels: readIds(t.labels) }));
export const readPlan = (v: any): MonthPlan => ({
  tasks: readTasks(v?.tasks, "pt"),
  care: readTasks(v?.care, "pa"),
  shoots: arr(v?.shoots).filter((x: any) => x && typeof x.date === "string").map((x: any) => ({ id: String(x.id ?? uid("ps")), date: x.date, time: x.time ?? null, title: x.title ?? "", place: x.place ?? null, notes: x.notes ?? null, done: !!x.done, agendaId: x.agendaId ?? null, labels: readIds(x.labels) })),
  links: arr(v?.links).filter((l: any) => l && typeof l.url === "string").map((l: any) => ({ id: String(l.id ?? uid("pl")), label: l.label ?? "", url: l.url, kind: PLAN_LINK_KINDS.some((k) => k.value === l.kind) ? l.kind : "outro", agendaId: l.agendaId ?? null })),
  reminders: arr(v?.reminders).filter((r: any) => r && typeof r.text === "string" && typeof r.due === "string").map((r: any) => ({ id: String(r.id ?? uid("pr")), text: r.text, due: r.due, owner: r.owner ?? null, agendaId: r.agendaId ?? null })),
});
export const newPlanId = (p: "pt" | "pa" | "ps" | "pl" | "pr") => uid(p);
export type CalMonth = { id: string | null; month: string; status: MonthStatus; goal: string | null; notes: string | null; plan: MonthPlan; reviewedAt: string | null; sentAt: string | null };
export type CalendarData = {
  brand: { id: string; name: string; slug: string; segment: string | null };
  month: CalMonth; entries: CalEntry[]; agency: CalendarSettings; client: CalendarSettings; custom: CustomDate[];
};

export const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
export const monthEnd = (iso: string) => { const [y, m] = iso.split("-").map(Number); return `${y}-${String(m).padStart(2, "0")}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`; };
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const newChecklist = (format: ItemKind | null): ChecklistItem[] => (FORMATS.find((f) => f.value === format)?.steps ?? ["Produção", "Revisão interna"]).map((text) => ({ id: uid("c"), text, done: false }));

// ----- Modo demonstração -------------------------------------------------------------
type DemoStore = { months: Map<string, CalMonth>; entries: CalEntry[]; agency: CalendarSettings; clients: Map<string, CalendarSettings>; dates: (CustomDate & { brandId: string | null })[] };
let demoStore: DemoStore | null = null;
function demo(): DemoStore {
  if (demoStore) return demoStore;
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const d = (day: number) => `${ym}-${String(day).padStart(2, "0")}`;
  const brandId = "b-fina-fragrancia";
  const camp: CalEntry = { id: "ce-camp", brandId, kind: "campanha", title: "Campanha de lançamento", start: d(10), end: d(20), time: null, color: null, notes: "Coleção nova nas lojas e no site.", format: null, channel: null, campaignId: null, status: "rascunho", briefing: null, caption: null, cta: null, hashtags: null, owner: null, files: [], checklist: [], likeItemId: null, position: 0, objective: null, driveUrl: null, references: null, review: blankReview() };
  demoStore = {
    months: new Map(), agency: { ...DEFAULT_SETTINGS }, clients: new Map([["fina-fragrancia", { ...DEFAULT_SETTINGS, segments: ["beleza"], birthday: "2018-" + ym.slice(5) + "-22", birthdaySpan: "semana" }]]),
    dates: [{ id: "cd1", brandId: null, title: "Aniversário da Reach", kind: "marca", month: 5, day: 20, year: null, span: "dia", scope: "agencia" }],
    entries: [
      camp,
      { ...camp, id: "ce-1", kind: "conteudo", title: "Carrossel · bastidores da coleção", start: d(10), end: null, time: "11:00", format: "carrossel", channel: "Instagram", campaignId: "ce-camp", status: "em_producao", briefing: "Arte com 5 cards mostrando o processo de criação dos perfumes.", owner: "Camila Rocha", checklist: newChecklist("carrossel").map((c, i) => ({ ...c, done: i < 2 })), files: [{ url: demoArt("Bastidores", 1080, 1350, 32), type: "image", width: 1080, height: 1350 }, { url: demoArt("Processo", 1080, 1350, 280), type: "image", width: 1080, height: 1350 }], caption: "Por trás de cada frasco, semanas de testes. Arraste para ver o processo." },
      { ...camp, id: "ce-2", kind: "conteudo", title: "Reels · lançamento", start: d(12), end: null, time: "18:00", format: "video", channel: "Instagram", campaignId: "ce-camp", status: "rascunho", briefing: "Vídeo curto com a abertura do frasco.", owner: "Rafael Monteiro", checklist: newChecklist("video") },
      { ...camp, id: "ce-3", kind: "whatsapp", title: "Disparo lista VIP", start: d(12), end: null, time: "10:00", campaignId: null, notes: "Cupom de 10% para a lista." },
      { ...camp, id: "ce-4", kind: "acao", title: "Ação na loja física", start: d(15), end: d(16), campaignId: null },
    ],
  };
  return demoStore;
}

// ----- Leitura ------------------------------------------------------------------------
const mapEntry = (r: any): CalEntry => ({
  id: r.id, brandId: r.brand_id, kind: r.kind, title: r.title, start: r.start_date, end: r.end_date, time: r.time ? String(r.time).slice(0, 5) : null, color: r.color, notes: r.notes,
  format: r.format, channel: r.channel, campaignId: r.campaign_id, status: r.status, briefing: r.briefing, caption: r.caption, cta: r.cta, hashtags: r.hashtags,
  owner: r.owner_name, files: Array.isArray(r.files) ? r.files : [], checklist: stepsOf(r.checklist), likeItemId: r.like_item_id, position: r.position ?? 0,
  ...briefOf(r),
});

// O objetivo, o Drive, as referências e a avaliação vão também dentro do checklist (jsonb que existe desde
// a primeira versão), num item oculto "__brief". Assim o salvamento nunca depende das colunas novas da
// migração 20261126090000: com ou sem elas, nada do que a equipe escreve se perde.
const BRIEF_ID = "__brief";
type BriefMeta = { objective: string | null; driveUrl: string | null; references: string | null; review: EntryReview; pauta: PautaState };
const stepsOf = (v: any): ChecklistItem[] => (Array.isArray(v) ? v.filter((c) => c && c.id !== BRIEF_ID) : []);
function briefOf(r: any): BriefMeta {
  const meta = Array.isArray(r.checklist) ? r.checklist.find((c: any) => c && c.id === BRIEF_ID)?.brief : null;
  if (meta && typeof meta === "object") return { objective: meta.objective ?? null, driveUrl: meta.driveUrl ?? null, references: meta.references ?? null, review: asReview(meta.review), pauta: asPauta(meta.pauta) };
  return { objective: r.objective ?? null, driveUrl: r.drive_url ?? null, references: r.reference_links ?? null, review: asReview(r.review), pauta: blankPauta() };
}

/** Caminho do arquivo no bucket like-assets, a partir do caminho salvo ou de uma URL assinada antiga. */
export function storagePathOf(a: { url: string; path?: string }): string | null {
  if (a.path) return a.path;
  if (!a.url || /^(data:|blob:)/.test(a.url)) return null;
  if (!/^https?:/.test(a.url)) return a.url;
  const m = a.url.match(/\/storage\/v1\/object\/(?:sign|public|authenticated)\/like-assets\/([^?#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** URLs assinadas vencem (7 dias): renova as dos arquivos do mês a cada leitura, para as artes não quebrarem. */
async function refreshFileUrls(list: CalEntry[]) {
  const paths = new Set<string>();
  for (const e of list) for (const f of e.files) { const p = storagePathOf(f); if (p) paths.add(p); const pp = f.poster ? storagePathOf({ url: f.poster }) : null; if (pp) paths.add(pp); }
  if (!paths.size) return;
  const { data, error } = await supabase.storage.from("like-assets").createSignedUrls([...paths], 60 * 60 * 24);
  if (error || !data) return;
  const fresh = new Map<string, string>();
  for (const x of data) if (x.path && x.signedUrl) fresh.set(x.path, x.signedUrl);
  for (const e of list) e.files = e.files.map((f) => {
    const p = storagePathOf(f); const pp = f.poster ? storagePathOf({ url: f.poster }) : null;
    return { ...f, ...(p ? { path: p } : {}), url: (p && fresh.get(p)) || f.url, ...(pp && fresh.get(pp) ? { poster: fresh.get(pp) } : {}) };
  });
}
const mapSettings = (r: any): CalendarSettings => r ? ({ showHolidays: r.show_holidays, showCommercial: r.show_commercial, segments: r.segments ?? [], disabledKeys: r.disabled_keys ?? [], birthday: r.birthday, birthdaySpan: r.birthday_span ?? "dia" }) : { ...DEFAULT_SETTINGS };
const mapDate = (r: any): CustomDate => ({ id: r.id, title: r.title, kind: r.kind, month: r.month, day: r.day, year: r.year, span: r.span, scope: r.brand_id ? "cliente" : "agencia" });

/** Situação dos materiais no Like (no demo, lida da memória do Like). */
async function likeStatuses(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  if (isDemoMode()) return new Map((await Promise.all(ids.map((id) => getItem(id).catch(() => null)))).filter(Boolean).map((i) => [i!.id, i!.status]));
  const { data: items } = await db.from("like_items").select("id, status").in("id", ids);
  return new Map<string, string>(((items ?? []) as any[]).map((i) => [i.id, i.status]));
}
const OK_STATUS = new Set(["aprovado", "agendado", "publicado"]);
const ADJUST_STATUS = new Set(["ajustes", "reprovado"]);
/** Pautas e posts enviados acompanham a decisão do cliente no Like. */
async function syncLikeStatus(list: CalEntry[]) {
  const ids = [...new Set(list.flatMap((e) => [e.likeItemId, e.pauta?.itemId]).filter(Boolean) as string[])];
  const st = await likeStatuses(ids);
  for (const e of list) {
    if (e.pauta?.itemId) {
      const s = st.get(e.pauta.itemId);
      if (s && OK_STATUS.has(s)) e.pauta = { ...e.pauta, status: "aprovada" };
      else if (s && ADJUST_STATUS.has(s)) e.pauta = { ...e.pauta, status: "ajustes" };
      else if (s === "cancelado") e.pauta = blankPauta();
      else if (s) e.pauta = { ...e.pauta, status: "com_cliente" };
    }
    if (!e.likeItemId) continue;
    const s = st.get(e.likeItemId);
    if (s && OK_STATUS.has(s)) e.status = "aprovado";
    else if (s && ADJUST_STATUS.has(s)) e.status = "ajustes";
    else if (s) e.status = "enviado";
  }
}

// ----- Visão da agência: posts de todos os clientes ativos ------------------------------------
/** Clientes fora da operação (arquivados, encerrados ou pausados) não aparecem no calendário de posts. */
export const INACTIVE_CLIENT = new Set(["arquivado", "encerrado", "pausado"]);
export const isActiveClient = (status: string | null | undefined) => !INACTIVE_CLIENT.has(status ?? "ativo");

/** Etapa do post na esteira: do briefing até a aprovação do cliente. */
export type PostStage = "pauta" | "pauta_cliente" | "producao" | "avaliacao" | "cliente" | "ajustes" | "aprovado";
export const POST_STAGES: { value: PostStage; label: string; hint: string; tone: "draft" | "doing" | "review" | "approved" | "adjust" | "done"; icon: IconName; /** Situação gravada ao arrastar o post para esta coluna (só etapas internas). */ status?: EntryStatus }[] = [
  { value: "pauta", label: "Pauta", hint: "Ideia, objetivo e roteiro sendo definidos", tone: "draft", icon: "edit", status: "rascunho" },
  { value: "pauta_cliente", label: "Pauta com o cliente", hint: "Cliente avaliando a ideia antes da produção", tone: "review", icon: "send" },
  { value: "producao", label: "Em produção", hint: "Pauta aprovada: arte, vídeo e legenda", tone: "doing", icon: "sparkle", status: "em_producao" },
  { value: "avaliacao", label: "Revisão interna", hint: "Post pronto, a equipe revisa antes de enviar", tone: "review", icon: "checks", status: "pronto" },
  { value: "cliente", label: "Post com o cliente", hint: "Post final enviado para aprovação", tone: "review", icon: "send" },
  { value: "ajustes", label: "Ajustes", hint: "Ajustes pedidos na pauta ou no post", tone: "adjust", icon: "refresh" },
  { value: "aprovado", label: "Aprovado", hint: "Post aprovado, pronto para publicar", tone: "approved", icon: "check" },
];
export const stageMeta = (s: PostStage) => POST_STAGES.find((x) => x.value === s)!;
export function stageOf(e: CalEntry): PostStage {
  if (e.status === "aprovado") return "aprovado";
  if (e.status === "ajustes") return "ajustes";
  if (e.status === "enviado") return "cliente";
  if (e.review?.status === "ajustes" && e.review.notes.some((n) => n.kind === "ajuste" && !n.done)) return "ajustes";
  if (e.pauta?.status === "ajustes" && e.status === "rascunho") return "ajustes";
  if (e.status === "pronto") return "avaliacao";
  if (e.status === "em_producao" || e.pauta?.status === "aprovada") return "producao";
  if (e.pauta?.status === "com_cliente") return "pauta_cliente";
  return "pauta";
}

export type AgencyBrand = { id: string; name: string; slug: string; logoUrl: string | null; primary: string | null };
export type AgencyEntry = CalEntry & { brand: AgencyBrand };
export type AgencyCalendar = { brands: AgencyBrand[]; entries: AgencyEntry[]; dates: CalDate[] };

/** Conteúdos (posts) de todos os clientes ativos entre duas datas, com as datas comemorativas do período. */
export async function loadAgencyPosts(from: string, to: string): Promise<AgencyCalendar> {
  if (isDemoMode()) {
    const s = demo();
    const brand: AgencyBrand = { id: "b-fina-fragrancia", name: "Fina Fragrância", slug: "fina-fragrancia", logoUrl: null, primary: "#8C6A4B" };
    const entries = s.entries.filter((e) => e.kind === "conteudo" && e.start >= from && e.start <= to).map((e) => ({ ...structuredClone(e), brand }));
    await syncLikeStatus(entries).catch(() => undefined);
    const custom = s.dates.filter((d) => !d.brandId).map(({ brandId: _b, ...d }) => d);
    return { brands: [brand], entries, dates: datesBetween(from, to, { agency: s.agency, custom }) };
  }
  const { data: brandRows, error: be } = await db.from("brands").select("id, name, slug, logo_url, primary_color, status").order("name");
  if (be) throw be;
  const brands: AgencyBrand[] = ((brandRows ?? []) as any[]).filter((b) => isActiveClient(b.status)).map((b) => ({ id: b.id, name: b.name, slug: b.slug, logoUrl: b.logo_url ?? null, primary: b.primary_color ?? null }));
  const byId = new Map(brands.map((b) => [b.id, b]));
  const [entries, agency] = await Promise.all([
    brands.length ? db.from("calendar_entries").select("*").eq("kind", "conteudo").in("brand_id", [...byId.keys()]).gte("start_date", from).lte("start_date", to).order("start_date").order("time", { nullsFirst: true }) : Promise.resolve({ data: [], error: null }),
    loadAgencyCalendar().catch(() => ({ settings: { ...DEFAULT_SETTINGS }, dates: [] as CustomDate[] })),
  ]);
  if (entries.error) throw entries.error;
  const rawEntries = (entries.data ?? []) as any[];
  const planRow = rawEntries.find((r) => isPlanRow(r) && r.start_date === from);
  const list = rawEntries.filter((r) => !isPlanRow(r)).map(mapEntry);
  await refreshFileUrls(list).catch(() => undefined);
  await syncLikeStatus(list).catch(() => undefined);
  return {
    brands,
    entries: list.filter((e) => byId.has(e.brandId)).map((e) => ({ ...e, brand: byId.get(e.brandId)! })),
    dates: datesBetween(from, to, { agency: agency.settings, custom: agency.dates }),
  };
}

/** O mês do cliente: entradas que cruzam o mês, configurações e datas personalizadas. */
export async function loadCalendar(brandSlug: string, month: string): Promise<CalendarData | null> {
  const from = monthStart(month), to = monthEnd(month);
  if (isDemoMode()) {
    const s = demo();
    const brand = { id: `b-${brandSlug}`, name: brandSlug === "fina-fragrancia" ? "Fina Fragrância" : brandSlug, slug: brandSlug, segment: brandSlug === "fina-fragrancia" ? "Perfumaria artesanal" : null };
    const key = `${brandSlug}:${from}`;
    const demoEntries = structuredClone(s.entries.filter((e) => e.brandId === brand.id && e.start <= to && (e.end ?? e.start) >= from));
    await syncLikeStatus(demoEntries).catch(() => undefined);
    return {
      brand, month: s.months.get(key) ?? { id: null, month: from, status: "rascunho", goal: null, notes: null, plan: blankPlan(), reviewedAt: null, sentAt: null },
      entries: demoEntries,
      agency: { ...s.agency }, client: { ...(s.clients.get(brandSlug) ?? { ...DEFAULT_SETTINGS, segments: suggestSegments(brand.segment) }) },
      custom: s.dates.filter((d) => !d.brandId || d.brandId === brand.id).map(({ brandId: _b, ...d }) => d),
    };
  }
  const b = (await getBrandBySlug(brandSlug)) as any;
  if (!b) return null;
  const [m, entries, agency, client, dates] = await Promise.all([
    db.from("calendar_months").select("*").eq("brand_id", b.id).eq("month", from).maybeSingle(),
    db.from("calendar_entries").select("*").eq("brand_id", b.id).lte("start_date", to).or(`end_date.gte.${from},and(end_date.is.null,start_date.gte.${from})`).order("start_date").order("time", { nullsFirst: true }).order("position"),
    db.from("calendar_settings").select("*").is("brand_id", null).eq("organization_id", b.organization_id).maybeSingle(),
    db.from("calendar_settings").select("*").eq("brand_id", b.id).maybeSingle(),
    db.from("calendar_dates").select("*").or(`brand_id.eq.${b.id},and(brand_id.is.null,organization_id.eq.${b.organization_id})`),
  ]);
  for (const r of [m, entries, agency, client, dates]) if (r.error) throw r.error;
  const rawEntries = (entries.data ?? []) as any[];
  const planRow = rawEntries.find((r) => isPlanRow(r) && r.start_date === from);
  const list = rawEntries.filter((r) => !isPlanRow(r)).map(mapEntry);
  await refreshFileUrls(list).catch(() => undefined);
  await syncLikeStatus(list);
  const row = m.data;
  return {
    brand: { id: b.id, name: b.name, slug: b.slug, segment: b.segment ?? null },
    month: row ? { id: row.id, month: from, status: row.status, goal: row.goal, notes: row.notes, plan: pickPlan(row.plan, planRow), reviewedAt: row.reviewed_at, sentAt: row.sent_at } : { id: null, month: from, status: "rascunho", goal: null, notes: null, plan: pickPlan(null, planRow), reviewedAt: null, sentAt: null },
    entries: list, agency: mapSettings(agency.data),
    client: client.data ? mapSettings(client.data) : { ...DEFAULT_SETTINGS, segments: suggestSegments(b.segment) },
    custom: ((dates.data ?? []) as any[]).map(mapDate),
  };
}

// ----- Escrita: entradas e mês ------------------------------------------------------------
const toRow = (brandId: string, e: EntryInput) => ({
  brand_id: brandId, kind: e.kind, title: e.title.trim(), start_date: e.start, end_date: e.end && e.end > e.start ? e.end : null, time: e.time || null, color: e.color || null, notes: e.notes?.trim() || null,
  format: e.kind === "conteudo" ? e.format ?? "post" : null, channel: e.channel?.trim() || null, campaign_id: e.campaignId || null, status: e.status,
  briefing: e.briefing?.trim() || null, caption: e.caption?.trim() || null, cta: e.cta?.trim() || null, hashtags: e.hashtags?.trim() || null,
  owner_name: e.owner || null, files: e.files,
  objective: e.objective?.trim() || null, drive_url: e.driveUrl?.trim() || null, reference_links: e.references?.trim() || null, review: e.review ?? blankReview(),
  checklist: [...stepsOf(e.checklist), { id: BRIEF_ID, text: "", done: true, brief: { objective: e.objective?.trim() || null, driveUrl: e.driveUrl?.trim() || null, references: e.references?.trim() || null, review: e.review ?? blankReview(), pauta: e.pauta ?? blankPauta() } }],
});
const NEW_COLUMNS = ["objective", "drive_url", "reference_links", "review"] as const;
/** Banco ainda sem as colunas novas do briefing: grava sem elas (os dados seguem no item "__brief" do checklist). */
let briefingColumnsMissing = false;
const missingColumn = (err: any) => err && (err.code === "PGRST204" || err.code === "42703" || /column .*(objective|drive_url|reference_links|review)/i.test(String(err.message ?? "")));
const legacyRow = (row: Record<string, unknown>) => { const r = { ...row }; for (const c of NEW_COLUMNS) delete r[c]; return r; };

/** Nome de quem está usando, para assinar a avaliação. */
export async function whoAmI(): Promise<string> {
  if (isDemoMode()) return "Helena Duarte";
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id;
  if (!id) return "Equipe";
  const { data: p } = await db.from("profiles").select("display_name, email").eq("id", id).maybeSingle();
  return p?.display_name || p?.email || "Equipe";
}

export async function saveEntry(brandId: string, e: EntryInput): Promise<string> {
  if (!e.title.trim()) throw new Error("Dê um título.");
  if (!e.start) throw new Error("Escolha a data.");
  if (isDemoMode()) {
    const s = demo();
    if (e.id) { const cur = s.entries.find((x) => x.id === e.id); if (cur) Object.assign(cur, { ...e, end: e.end && e.end > e.start ? e.end : null }); return e.id; }
    const id = uid("ce"); s.entries.push({ ...e, id, brandId, likeItemId: null, position: s.entries.length, end: e.end && e.end > e.start ? e.end : null }); return id;
  }
  if (e.driveUrl?.trim() && !/^https:\/\/\S+$/.test(e.driveUrl.trim())) throw new Error("O link do Drive precisa começar com https://");
  const full = toRow(brandId, e);
  const write = async (row: Record<string, unknown>) => {
    if (e.id) { const { error } = await db.from("calendar_entries").update(row).eq("id", e.id); if (error) throw error; return e.id; }
    const { data, error } = await db.from("calendar_entries").insert(row).select("id").single();
    if (error) throw error;
    return data.id as string;
  };
  if (briefingColumnsMissing) return write(legacyRow(full));
  try { return await write(full); }
  catch (err) {
    if (!missingColumn(err)) throw err;
    briefingColumnsMissing = true;
    return write(legacyRow(full));
  }
}

export async function moveEntry(e: CalEntry, start: string) {
  const days = e.end ? (new Date(`${e.end}T12:00`).getTime() - new Date(`${e.start}T12:00`).getTime()) / 86_400_000 : 0;
  const end = days ? (() => { const x = new Date(`${start}T12:00`); x.setDate(x.getDate() + days); return x.toISOString().slice(0, 10); })() : null;
  if (isDemoMode()) { const cur = demo().entries.find((x) => x.id === e.id); if (cur) { cur.start = start; cur.end = end; } return; }
  const { error } = await db.from("calendar_entries").update({ start_date: start, end_date: end }).eq("id", e.id);
  if (error) throw error;
}

export async function deleteEntry(id: string) {
  if (isDemoMode()) { const s = demo(); s.entries = s.entries.filter((x) => x.id !== id); return; }
  const { error } = await db.from("calendar_entries").delete().eq("id", id);
  if (error) throw error;
}

// A organização do mês fica numa entrada oculta do calendário (colunas que já existem no banco),
// para não depender da coluna calendar_months.plan, que pode não ter sido criada.
const PLAN_TITLE = "__echo_organizacao_mes__";
const PLAN_ITEM = "__month_plan";
const LABELS_TITLE = "__echo_etiquetas_cliente__";
const LABELS_DATE = "2000-01-01";
/** Linhas ocultas do calendário (organização do mês e etiquetas do cliente): nunca aparecem como conteúdo. */
const isPlanRow = (r: any) => r?.kind === "outro" && (r?.title === PLAN_TITLE || r?.title === LABELS_TITLE);
const planCount = (p: MonthPlan) => p.tasks.length + p.care.length + p.shoots.length + p.links.length + p.reminders.length;
function pickPlan(column: unknown, row: any): MonthPlan {
  const hidden = row ? readPlan(arr(row.checklist).find((c: any) => c?.id === PLAN_ITEM)?.plan) : null;
  const col = column ? readPlan(column) : null;
  if (hidden && (planCount(hidden) || !col || !planCount(col))) return hidden;
  return col ?? blankPlan();
}
async function savePlanRow(brandId: string, from: string, plan: MonthPlan) {
  const checklist = [{ id: PLAN_ITEM, text: "", done: true, plan }];
  const { data: found, error: e1 } = await db.from("calendar_entries").select("id").eq("brand_id", brandId).eq("kind", "outro").eq("title", PLAN_TITLE).eq("start_date", from).limit(1);
  if (e1) throw e1;
  const id = (found as any[] | null)?.[0]?.id;
  const { error } = id
    ? await db.from("calendar_entries").update({ checklist }).eq("id", id)
    : await db.from("calendar_entries").insert({ brand_id: brandId, kind: "outro", title: PLAN_TITLE, start_date: from, status: "rascunho", checklist, position: 9999 });
  if (error) throw error;
}

export async function saveMonth(brandId: string, brandSlug: string, month: string, patch: Partial<Pick<CalMonth, "status" | "goal" | "notes" | "plan">>) {
  const from = monthStart(month);
  if (isDemoMode()) {
    const s = demo(); const key = `${brandSlug}:${from}`;
    const cur = s.months.get(key) ?? { id: uid("cm"), month: from, status: "rascunho" as MonthStatus, goal: null, notes: null, plan: blankPlan(), reviewedAt: null, sentAt: null };
    s.months.set(key, { ...cur, ...patch, reviewedAt: patch.status === "em_revisao" ? new Date().toISOString() : cur.reviewedAt, sentAt: patch.status === "enviado" ? new Date().toISOString() : cur.sentAt });
    return;
  }
  const row: Record<string, unknown> = { brand_id: brandId, month: from };
  if ("goal" in patch) row.goal = patch.goal?.trim() || null;
  if ("notes" in patch) row.notes = patch.notes?.trim() || null;
  if ("plan" in patch) await savePlanRow(brandId, from, patch.plan ?? blankPlan());
  if (patch.status) { row.status = patch.status; if (patch.status === "em_revisao") row.reviewed_at = new Date().toISOString(); if (patch.status === "enviado") row.sent_at = new Date().toISOString(); }
  if (Object.keys(row).length <= 2) return;
  const { error } = await db.from("calendar_months").upsert(row, { onConflict: "brand_id,month" });
  if (error) throw error;
}

/** Preenche o mês com conteúdos em rascunho nos dias da semana escolhidos (pula dias que já têm conteúdo). */
export async function fillMonth(brandId: string, month: string, opts: { weekdays: number[]; format: ItemKind; channel: string; time: string; skip: Set<string> }, existing: CalEntry[]): Promise<number> {
  const from = monthStart(month), to = monthEnd(month);
  const busy = new Set(existing.filter((e) => e.kind === "conteudo").map((e) => e.start));
  const fmt = FORMATS.find((f) => f.value === opts.format)?.label ?? "Conteúdo";
  let n = 0;
  for (let d = new Date(`${from}T12:00`); d.toISOString().slice(0, 10) <= to; d.setDate(d.getDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (!opts.weekdays.includes(d.getDay()) || busy.has(iso) || opts.skip.has(iso)) continue;
    await saveEntry(brandId, { kind: "conteudo", title: `${fmt} · ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`, start: iso, end: null, time: opts.time || null, color: null, notes: null, format: opts.format, channel: opts.channel || null, campaignId: null, status: "rascunho", briefing: null, caption: null, cta: null, hashtags: null, owner: null, files: [], checklist: newChecklist(opts.format), objective: null, driveUrl: null, references: null, review: blankReview() });
    n++;
  }
  return n;
}

// ----- Revisão e envio ---------------------------------------------------------------------
export type Readiness = { ok: boolean; missing: string[] };
/** O que falta para um conteúdo ir ao cliente. */
export function readiness(e: CalEntry): Readiness {
  const missing: string[] = [];
  if (!e.files.length && e.format !== "texto" && e.format !== "roteiro") missing.push("arquivo");
  if ((e.format === "texto" || e.format === "roteiro") && !e.caption && !e.briefing) missing.push("texto");
  if (!e.caption && e.format !== "roteiro" && e.format !== "texto") missing.push("legenda");
  if (e.checklist.some((c) => !c.done)) missing.push("etapas da produção");
  if (e.review?.status === "ajustes" && e.review.notes.some((n) => n.kind === "ajuste" && !n.done)) missing.push("ajustes da avaliação");
  return { ok: missing.length === 0, missing };
}

/**
 * Salva o calendário e envia para aprovação: cada conteúdo marcado como pronto vira um
 * material do Like (com arquivos, legenda e data de publicação) numa rodada do mês.
 * Conteúdos que não estão prontos continuam no rascunho. Repetir não duplica: só vão
 * conteúdos ainda não enviados.
 */
export async function sendMonth(data: CalendarData): Promise<{ sent: number; roundId: string }> {
  const ready = data.entries.filter((e) => e.kind === "conteudo" && e.status === "pronto" && !e.likeItemId);
  if (!ready.length) throw new Error("Nenhum conteúdo pronto para aprovação. Marque os conteúdos revisados como “Pronto para aprovação”.");
  const label = new Date(`${data.month.month}T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const round = await createRound({ brandId: data.brand.id, brandSlug: data.brand.slug, brandName: data.brand.name, title: `Calendário de ${label}`, periodStart: monthStart(data.month.month), periodEnd: monthEnd(data.month.month), message: data.month.goal ?? null });
  const ids: string[] = [];
  for (const e of ready) {
    const publishAt = new Date(`${e.start}T${e.time ?? "11:00"}`).toISOString();
    const item = await createItem({ brandId: data.brand.id, brandSlug: data.brand.slug, brandName: data.brand.name, title: e.title, kind: e.format ?? "post", roundId: round.id, channelName: e.channel, publishAt } as never, { assets: e.files, caption: e.caption, hashtags: e.hashtags, cta: e.cta, textBody: e.format === "texto" || e.format === "roteiro" ? e.caption ?? e.briefing : null });
    ids.push(item.id);
    if (isDemoMode()) { const cur = demo().entries.find((x) => x.id === e.id); if (cur) { cur.status = "enviado"; cur.likeItemId = item.id; } }
    else { const { error } = await db.from("calendar_entries").update({ status: "enviado", like_item_id: item.id }).eq("id", e.id); if (error) throw error; }
  }
  await sendItems(ids, round.id);
  await saveMonth(data.brand.id, data.brand.slug, data.month.month, { status: "enviado" });
  return { sent: ids.length, roundId: round.id };
}

export type ReviewStage = "pauta" | "post";
/** O que impede o post final de ir para avaliação (sem arte e sem texto não há o que avaliar). */
export function blockers(e: CalEntry): string[] {
  if (e.kind !== "conteudo") return ["não é conteúdo"];
  if (e.likeItemId) return ["post já enviado"];
  const text = e.format === "texto" || e.format === "roteiro";
  if (text ? !e.caption && !e.briefing : !e.files.length) return [text ? "falta o texto" : "falta a arte (para avaliar só a ideia, envie a pauta)"];
  return [];
}
/** O que impede a pauta de ir ao cliente: precisa ter a ideia escrita; arte não é necessária. */
export function pautaBlockers(e: CalEntry): string[] {
  if (e.kind !== "conteudo") return ["não é conteúdo"];
  if (e.likeItemId) return ["o post final já foi enviado"];
  if (e.pauta?.status === "com_cliente") return ["a pauta já está com o cliente"];
  if (e.pauta?.status === "aprovada") return ["a pauta já foi aprovada"];
  if (!e.briefing?.trim() && !e.objective?.trim()) return ["falta escrever o objetivo ou o roteiro"];
  return [];
}
export const blockersFor = (stage: ReviewStage) => (stage === "pauta" ? pautaBlockers : blockers);

const formatLabel = (f: ItemKind | null) => FORMATS.find((x) => x.value === f)?.label ?? "Post";
/** A pauta como o cliente lê: formato e data, objetivo, roteiro, referências e a legenda prevista. */
function pautaScript(e: CalEntry): ScriptSection[] {
  const when = new Date(`${e.start}T12:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });
  const out: ScriptSection[] = [{ nome: "Formato e data", texto: [formatLabel(e.format), e.channel, `${when}${e.time ? ` às ${e.time}` : ""}`].filter(Boolean).join(" · ") }];
  if (e.objective?.trim()) out.push({ nome: "Objetivo", texto: e.objective.trim() });
  if (e.briefing?.trim()) out.push({ nome: e.format === "video" || e.format === "stories" ? "Roteiro" : e.format === "carrossel" ? "Roteiro dos cards" : "Ideia e texto da arte", texto: e.briefing.trim() });
  if (e.references?.trim()) out.push({ nome: "Referências", texto: e.references.trim() });
  if (e.caption?.trim()) out.push({ nome: "Legenda prevista", texto: e.caption.trim(), ...(e.cta?.trim() ? { cta: e.cta.trim() } : {}) });
  else if (e.cta?.trim()) out.push({ nome: "Chamada (CTA)", texto: e.cta.trim() });
  return out;
}

/** URLs assinadas do calendário duram 24 h; para o cliente, valem enquanto o link estiver ativo. */
async function signForDays(files: Asset[], days: number): Promise<Asset[]> {
  if (isDemoMode()) return files;
  const paths = [...new Set(files.flatMap((f) => [storagePathOf(f), f.poster ? storagePathOf({ url: f.poster }) : null]).filter(Boolean) as string[])];
  if (!paths.length) return files;
  const { data } = await supabase.storage.from("like-assets").createSignedUrls(paths, (days + 3) * 86400);
  const fresh = new Map<string, string>(); for (const x of data ?? []) if (x.path && x.signedUrl) fresh.set(x.path, x.signedUrl);
  return files.map((f) => { const p = storagePathOf(f); const pp = f.poster ? storagePathOf({ url: f.poster }) : null; return { ...f, ...(p ? { path: p } : {}), url: (p && fresh.get(p)) || f.url, ...(pp && fresh.get(pp) ? { poster: fresh.get(pp) } : {}) }; });
}

export type ReviewSend = { sent: number; roundId: string; url: string | null; linkError: string | null };
/**
 * Envia os conteúdos escolhidos no calendário para avaliação: cada um vira material do Like numa
 * rodada própria, e sai um link compartilhável que abre só esses materiais. Links externos são
 * ligados para o cliente se ainda estiverem desligados (é a equipe pedindo o link).
 */
export async function sendForReview(data: CalendarData, entries: CalEntry[], opts: { stage: ReviewStage; title: string; days: number; canDecide: boolean }): Promise<ReviewSend> {
  const pauta = opts.stage === "pauta";
  const list = entries.filter((e) => !blockersFor(opts.stage)(e).length).sort((a, b) => (a.start + (a.time ?? "")).localeCompare(b.start + (b.time ?? "")));
  if (!list.length) throw new Error(pauta ? "Nenhuma pauta selecionada pode ir ao cliente. Cada uma precisa do objetivo ou do roteiro." : "Nenhum post selecionado pode ir para avaliação. Cada um precisa da arte (ou do texto).");
  const days = Math.max(1, Math.min(60, opts.days));
  const round = await createRound({ brandId: data.brand.id, brandSlug: data.brand.slug, brandName: data.brand.name, title: opts.title.trim() || (pauta ? "Avaliação da pauta" : "Avaliação dos posts"), periodStart: list[0].start, periodEnd: list[list.length - 1].start, message: data.month.goal ?? null });
  const ids: string[] = [];
  if (pauta) {
    for (const e of list) {
      // Pauta reenviada depois de ajustes: a anterior sai do Like para não ficar duplicada.
      if (e.pauta?.itemId) await cancelItem(e.pauta.itemId).catch(() => undefined);
      const publishAt = new Date(`${e.start}T${e.time ?? "11:00"}`).toISOString();
      const item = await createItem({ brandId: data.brand.id, brandSlug: data.brand.slug, brandName: data.brand.name, title: e.title, kind: "roteiro", roundId: round.id, channelName: e.channel, publishAt } as never,
        { assets: [], script: pautaScript(e), changesNote: `${PAUTA_MARK}: aprove a ideia antes da produção. A arte final vem depois.` });
      ids.push(item.id);
      await saveEntry(data.brand.id, { ...e, pauta: { status: "com_cliente", itemId: item.id, sentAt: new Date().toISOString() } });
    }
  } else for (const e of list) {
    const publishAt = new Date(`${e.start}T${e.time ?? "11:00"}`).toISOString();
    const assets = await signForDays(e.files, days);
    const item = await createItem({ brandId: data.brand.id, brandSlug: data.brand.slug, brandName: data.brand.name, title: e.title, kind: e.format ?? "post", roundId: round.id, channelName: e.channel, publishAt } as never, { assets, caption: e.caption, hashtags: e.hashtags, cta: e.cta, textBody: e.format === "texto" || e.format === "roteiro" ? e.caption ?? e.briefing : null });
    ids.push(item.id);
    if (isDemoMode()) { const cur = demo().entries.find((x) => x.id === e.id); if (cur) { cur.status = "enviado"; cur.likeItemId = item.id; } }
    else { const { error } = await db.from("calendar_entries").update({ status: "enviado", like_item_id: item.id }).eq("id", e.id); if (error) throw error; }
  }
  await sendItems(ids, round.id);
  let url: string | null = null, linkError: string | null = null;
  try {
    const st = await getSettings(data.brand.id);
    if (!st.allowShareLinks) await saveSettings(data.brand.id, { ...st, allowShareLinks: true });
    url = (await createLink({ brandId: data.brand.id, roundId: round.id, canComment: true, canDecide: opts.canDecide, days, label: opts.title.trim() || null })).url;
  } catch (err) { linkError = err instanceof Error ? err.message : "Não foi possível gerar o link."; }
  return { sent: ids.length, roundId: round.id, url, linkError };
}

/** Posts do calendário que ainda não viraram material do Like (para a grade mostrar o feed planejado). */
export async function listPlannedPosts(brandSlug: string): Promise<CalEntry[]> {
  if (isDemoMode()) { const l = structuredClone(demo().entries.filter((e) => e.brandId === `b-${brandSlug}` && e.kind === "conteudo" && !e.likeItemId)); await syncLikeStatus(l).catch(() => undefined); return l; }
  const b = (await getBrandBySlug(brandSlug)) as any;
  if (!b) return [];
  const { data, error } = await db.from("calendar_entries").select("*").eq("brand_id", b.id).eq("kind", "conteudo").is("like_item_id", null).order("start_date");
  if (error) throw error;
  const list = ((data ?? []) as any[]).map(mapEntry);
  await refreshFileUrls(list).catch(() => undefined);
  await syncLikeStatus(list).catch(() => undefined);
  return list;
}

// ----- Configurações de datas --------------------------------------------------------------
async function orgId(): Promise<string> {
  const { data: s } = await supabase.auth.getSession();
  const { data } = await db.from("profiles").select("organization_id").eq("id", s.session?.user.id).maybeSingle();
  if (!data?.organization_id) throw new Error("Sua conta não está ligada a uma organização.");
  return data.organization_id;
}

export async function loadAgencyCalendar(): Promise<{ settings: CalendarSettings; dates: CustomDate[] }> {
  if (isDemoMode()) { const s = demo(); return { settings: { ...s.agency }, dates: s.dates.filter((d) => !d.brandId).map(({ brandId: _b, ...d }) => d) }; }
  const org = await orgId();
  const [st, dates] = await Promise.all([
    db.from("calendar_settings").select("*").is("brand_id", null).eq("organization_id", org).maybeSingle(),
    db.from("calendar_dates").select("*").is("brand_id", null).eq("organization_id", org).order("month").order("day"),
  ]);
  if (st.error) throw st.error; if (dates.error) throw dates.error;
  return { settings: mapSettings(st.data), dates: ((dates.data ?? []) as any[]).map(mapDate) };
}

export async function loadClientCalendar(brandSlug: string): Promise<{ brandId: string; segment: string | null; settings: CalendarSettings; saved: boolean; dates: CustomDate[] }> {
  if (isDemoMode()) { const s = demo(); const st = s.clients.get(brandSlug); return { brandId: "b-" + brandSlug, segment: null, settings: { ...(st ?? DEFAULT_SETTINGS) }, saved: !!st, dates: s.dates.filter((d) => d.brandId === "b-" + brandSlug).map(({ brandId: _b, ...d }) => d) }; }
  const b = (await getBrandBySlug(brandSlug)) as any;
  if (!b) throw new Error("Cliente não encontrado.");
  const [st, dates] = await Promise.all([
    db.from("calendar_settings").select("*").eq("brand_id", b.id).maybeSingle(),
    db.from("calendar_dates").select("*").eq("brand_id", b.id).order("month").order("day"),
  ]);
  if (st.error) throw st.error; if (dates.error) throw dates.error;
  return { brandId: b.id, segment: b.segment ?? null, settings: st.data ? mapSettings(st.data) : { ...DEFAULT_SETTINGS, segments: suggestSegments(b.segment) }, saved: !!st.data, dates: ((dates.data ?? []) as any[]).map(mapDate) };
}

const settingsRow = (s: CalendarSettings) => ({ show_holidays: s.showHolidays, show_commercial: s.showCommercial, segments: s.segments, disabled_keys: s.disabledKeys, birthday: s.birthday || null, birthday_span: s.birthdaySpan });

export async function saveAgencySettings(s: CalendarSettings) {
  if (isDemoMode()) { demo().agency = { ...s }; return; }
  const org = await orgId();
  const { data: cur } = await db.from("calendar_settings").select("id").is("brand_id", null).eq("organization_id", org).maybeSingle();
  const r = cur ? await db.from("calendar_settings").update(settingsRow(s)).eq("id", cur.id) : await db.from("calendar_settings").insert({ ...settingsRow(s), organization_id: org });
  if (r.error) throw r.error;
}

export async function saveClientSettings(brandId: string, brandSlug: string, s: CalendarSettings) {
  if (isDemoMode()) { demo().clients.set(brandSlug, { ...s }); return; }
  const { data: cur } = await db.from("calendar_settings").select("id").eq("brand_id", brandId).maybeSingle();
  const r = cur ? await db.from("calendar_settings").update(settingsRow(s)).eq("id", cur.id) : await db.from("calendar_settings").insert({ ...settingsRow(s), brand_id: brandId });
  if (r.error) throw r.error;
}

export type DateInput = { id?: string; title: string; kind: DateKind; month: number; day: number; year: number | null; span: DateSpan };
export async function saveCustomDate(scope: { brandId: string | null }, d: DateInput) {
  if (!d.title.trim()) throw new Error("Dê um nome à data.");
  if (d.day > new Date(2024, d.month, 0).getDate()) throw new Error("Esse dia não existe nesse mês.");
  if (isDemoMode()) {
    const s = demo(); const row = { ...d, id: d.id ?? uid("cd"), title: d.title.trim(), brandId: scope.brandId, scope: (scope.brandId ? "cliente" : "agencia") as "cliente" | "agencia" };
    s.dates = d.id ? s.dates.map((x) => (x.id === d.id ? row : x)) : [...s.dates, row]; return;
  }
  const row = { title: d.title.trim(), kind: d.kind, month: d.month, day: d.day, year: d.year, span: d.span, brand_id: scope.brandId, organization_id: scope.brandId ? null : await orgId() };
  const r = d.id ? await db.from("calendar_dates").update(row).eq("id", d.id) : await db.from("calendar_dates").insert(row);
  if (r.error) throw r.error;
}

export async function deleteCustomDate(id: string) {
  if (isDemoMode()) { const s = demo(); s.dates = s.dates.filter((x) => x.id !== id); return; }
  const { error } = await db.from("calendar_dates").delete().eq("id", id);
  if (error) throw error;
}
