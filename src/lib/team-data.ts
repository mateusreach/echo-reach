// ---------------------------------------------------------------------------
// AGÊNCIA — Equipe, colaborador e permissões (página 07)
//
// Uma pessoa da equipe = perfil (profiles + user_roles) somado ao cadastro
// operacional (team_members: paleta, liderança). A carga vem das tarefas do
// Workspace (owner_id / owner_name) e dos itens do Espaço 360. Sem banco, usa
// um conjunto de exemplo em memória.
// ---------------------------------------------------------------------------
import { supabase } from "@/integrations/supabase/client";
import {
  listAgencyInvites,
  listUserPermissions,
  listWorkItems,
  modulePermissionKey,
  PERMISSION_MODULES,
  setUserPermissions,
  setUserRole,
  updateProfileRow,
  type AgencyInvite,
  type AppRole,
  type PermissionAction,
} from "@/lib/agency-data";
import { addDays, toISO, today } from "@/lib/workspace-data";
import { isDemoMode } from "@/lib/home-data";
import type { PathKey } from "@/components/echo/appearance";

const db = supabase as any;

export type TeamItem = { id: string; kind: "tarefa" | "solicitacao" | "campanha" | "entrega"; title: string; brandId: string | null; brandName: string; status: string; dueDate: string | null; late: boolean; sector: string | null };
export type TeamPerson = {
  id: string;
  memberId: string | null;
  name: string;
  email: string | null;
  jobTitle: string | null;
  avatarUrl: string | null;
  palette: PathKey;
  leader: boolean;
  active: boolean;
  role: AppRole;
  sectors: string[];
  clients: { id: string; name: string; slug: string }[];
  items: TeamItem[];
  open: number;
  late: number;
  weekDue: number;
  lastSeen: string | null;
  history: { text: string; at: string }[];
};
export type TeamData = { people: TeamPerson[]; invites: AgencyInvite[]; access: AccessRow[]; sectors: string[]; unassigned: TeamItem[]; adminCount: number };

// ----- Acessos e convites -----------------------------------------------------------------
// Estado do CONVITE (o que aconteceu com o envio) separado do estado da CONTA (se a pessoa entrou).
export type InviteState = "sem_convite" | "enviado" | "falha" | "expirado" | "cancelado" | "aceito";
export const INVITE_STATE: Record<InviteState, { label: string; tone: "draft" | "review" | "late" | "blocked" | "done" | "adjust" }> = {
  sem_convite: { label: "Sem convite", tone: "draft" },
  enviado: { label: "Enviado · aguardando aceite", tone: "review" },
  falha: { label: "Falha no envio", tone: "late" },
  expirado: { label: "Expirado", tone: "adjust" },
  cancelado: { label: "Cancelado", tone: "blocked" },
  aceito: { label: "Acesso ativo", tone: "done" },
};
export type AccessRow = {
  key: string; memberId: string | null; inviteId: string | null; name: string; email: string | null; jobTitle: string | null; role: AppRole;
  permissions: string[]; state: InviteState; sentAt: string | null; expiresAt: string | null; error: string | null; sendCount: number;
};
export function inviteState(i: Pick<AgencyInvite, "status" | "expires_at">): InviteState {
  if (i.status === "aceito") return "aceito";
  if (i.status === "cancelado") return "cancelado";
  if (i.status === "falha") return "falha";
  if (i.status === "sem_envio") return "sem_convite";
  if (i.expires_at && new Date(i.expires_at).getTime() < Date.now()) return "expirado";
  return "enviado";
}
/** Quem ainda não tem conta ativa: cadastros operacionais e convites (os aceitos somem da lista). */
function buildAccess(invites: AgencyInvite[], members: { id: string; name: string; email: string | null; job_title: string | null; user_id: string | null }[]): AccessRow[] {
  const rows: AccessRow[] = [];
  const recent = (i: AgencyInvite) => i.status !== "cancelado" || Date.now() - new Date(i.updated_at).getTime() < 30 * 86_400_000;
  // O convite mais recente de cada e-mail vale.
  const latest = new Map<string, AgencyInvite>();
  for (const i of invites) { const k = i.email.toLowerCase(); const cur = latest.get(k); if (!cur || cur.updated_at < i.updated_at) latest.set(k, i); }
  for (const i of latest.values()) {
    if (i.status === "aceito" || !recent(i)) continue;
    rows.push({ key: `i:${i.id}`, memberId: i.team_member_id ?? null, inviteId: i.id, name: i.name || i.email, email: i.email, jobTitle: i.job_title, role: i.role, permissions: i.permissions ?? [],
      state: inviteState(i), sentAt: i.sent_at ?? null, expiresAt: i.expires_at ?? null, error: i.last_error ?? null, sendCount: i.send_count ?? 0 });
  }
  for (const m of members) {
    if (m.user_id || rows.some((r) => r.memberId === m.id || (m.email && r.email?.toLowerCase() === m.email.toLowerCase()))) continue;
    rows.push({ key: `m:${m.id}`, memberId: m.id, inviteId: null, name: m.name, email: m.email, jobTitle: m.job_title, role: "agency_member", permissions: [], state: "sem_convite", sentAt: null, expiresAt: null, error: null, sendCount: 0 });
  }
  const order: InviteState[] = ["falha", "expirado", "sem_convite", "enviado", "cancelado", "aceito"];
  return rows.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.name.localeCompare(b.name));
}
export type PersonInput = { avatarUrl?: string | null; id: string; memberId: string | null; name: string; jobTitle: string; palette: PathKey; leader: boolean; active: boolean; role: AppRole; permissions: string[] };
export type InviteInput = { email: string; name: string; jobTitle: string; role: AppRole; permissions: string[] };

export const PALETTE_FROM_DB: Record<string, PathKey> = { blue: "ceu", pink: "blush", purple: "iris", orange: "solar" };
export const PALETTE_TO_DB: Record<PathKey, string> = { ceu: "blue", blush: "pink", iris: "purple", solar: "orange" };
const DONE = new Set(["Concluído", "concluida", "concluido", "cancelada", "cancelado", "entregue"]);
const iso = (n: number) => toISO(addDays(today(), n));

// ----- Perfis de permissão -----------------------------------------------------

const all = (m: string, acts: PermissionAction[]) => acts.filter((a) => PERMISSION_MODULES.find((x) => x.key === m)?.actions.includes(a)).map((a) => modulePermissionKey(m, a));
const everyModule = (acts: PermissionAction[], skip: string[] = []) => PERMISSION_MODULES.filter((m) => !skip.includes(m.key)).flatMap((m) => all(m.key, acts));

export const PERMISSION_PRESETS: { key: string; label: string; desc: string; perms: () => string[] }[] = [
  { key: "leitura", label: "Somente leitura", desc: "Vê todos os módulos, não altera nada.", perms: () => everyModule(["visualizar"]) },
  { key: "atendimento", label: "Atendimento", desc: "Clientes, Espaço 360, Like e calendário.", perms: () => [...everyModule(["visualizar"]), ...all("clientes", ["criar", "editar"]), ...all("espaco360", ["criar", "editar"]), ...all("like", ["criar", "editar", "comentar"]), ...all("calendario", ["criar", "editar"]), ...all("comunicacao", ["criar"])] },
  { key: "criacao", label: "Criação", desc: "Biblioteca, referências, plano e envio ao Like.", perms: () => [...everyModule(["visualizar"], ["equipe", "configuracoes"]), ...all("biblioteca", ["criar", "editar", "excluir"]), ...all("referencias", ["criar", "editar", "excluir"]), ...all("plano", ["criar", "editar"]), ...all("like", ["criar", "editar", "comentar"])] },
  { key: "gestao", label: "Gestão", desc: "Tudo, exceto administrar a agência.", perms: () => everyModule(["visualizar", "criar", "editar", "excluir", "comentar"]) },
];

/** O que cada ação libera, para explicar a matriz. */
export const ACTION_HELP: Record<string, string> = {
  visualizar: "Abre o módulo e lê o conteúdo.",
  criar: "Cadastra itens novos.",
  editar: "Altera itens existentes.",
  excluir: "Remove itens (com confirmação).",
  administrar: "Configura o módulo e gerencia acessos.",
  comentar: "Comenta materiais no Like.",
  aprovar: "Aprova ou pede ajustes no Like.",
};

// ----- exemplo em memória -----------------------------------------------------

type DemoPerson = Omit<TeamPerson, "items" | "open" | "late" | "weekDue" | "clients" | "sectors"> & { perms: string[] };
type DemoState = { people: DemoPerson[]; invites: AgencyInvite[]; items: (TeamItem & { owner: string | null })[] };
const DEMO_BRANDS = [
  { id: "b-fina", name: "Fina Fragrância", slug: "fina-fragrancia" },
  { id: "b-zelus", name: "Zelus", slug: "zelus" },
  { id: "b-eliza", name: "Eliza", slug: "eliza" },
  { id: "b-giuliana", name: "Dra. Giuliana", slug: "dra-giuliana" },
  { id: "b-isabela", name: "Isabela Gomes", slug: "isabela-gomes" },
  { id: "b-spirale", name: "Spirale", slug: "spirale" },
];
let demoState: DemoState | null = null;
function demo(): DemoState {
  if (demoState) return demoState;
  const p = (id: string, name: string, jobTitle: string, palette: PathKey, role: AppRole, extra: Partial<DemoPerson> = {}): DemoPerson => ({
    id, memberId: `m-${id}`, name, email: `${name.split(" ")[0].toLowerCase()}@reach.com.br`, jobTitle, avatarUrl: null, palette, leader: false, active: true, role, lastSeen: iso(0), history: [], perms: [], ...extra,
  });
  const gestao = PERMISSION_PRESETS[3].perms();
  const criacao = PERMISSION_PRESETS[2].perms();
  const atendimento = PERMISSION_PRESETS[1].perms();
  const people: DemoPerson[] = [
    p("u-helena", "Helena Duarte", "Diretora de Atendimento", "iris", "agency_admin", { leader: true, history: [{ text: "Aprovou o plano de outubro da Zelus", at: iso(0) }, { text: "Convidou Lara Pires para a equipe", at: iso(-2) }] }),
    p("u-rafael", "Rafael Monteiro", "Estrategista", "ceu", "agency_member", { perms: gestao, history: [{ text: "Enviou o carrossel “Notas de outono” ao cliente", at: iso(0) }, { text: "Atualizou a estratégia do trimestre da Fina", at: iso(-5) }] }),
    p("u-camila", "Camila Rocha", "Redatora", "blush", "agency_member", { perms: criacao, history: [{ text: "Criou 3 ideias no pilar “Bastidores”", at: iso(-1) }] }),
    p("u-bruno", "Bruno Tavares", "Diretor de Arte", "solar", "agency_member", { leader: true, perms: gestao, lastSeen: iso(-1), history: [{ text: "Enviou o carrossel para avaliação interna", at: iso(-3) }] }),
    p("u-marina", "Marina Lopes", "Designer", "blush", "agency_member", { perms: criacao, lastSeen: iso(-1), history: [{ text: "Concluiu as artes dos Stories da Eliza", at: iso(-1) }] }),
    p("u-theo", "Theo Almeida", "Editor de Vídeo", "ceu", "agency_member", { perms: criacao, lastSeen: iso(-2), history: [{ text: "Iniciou o Reels de lançamento da Zelus", at: iso(-3) }] }),
    p("u-julia", "Júlia Castro", "Atendimento", "iris", "agency_member", { perms: atendimento, history: [{ text: "Abriu a solicitação “Cardápio de outubro”", at: iso(0) }] }),
    p("u-andre", "André Nogueira", "Social media", "solar", "agency_member", { active: false, perms: criacao, lastSeen: iso(-48), history: [{ text: "Publicou o último post da Spirale", at: iso(-50) }] }),
  ];
  const t = (id: string, title: string, owner: string | null, b: number, sector: string, due: number, status = "Iniciada", kind: TeamItem["kind"] = "tarefa") => ({
    id, kind, title, owner, brandId: DEMO_BRANDS[b].id, brandName: DEMO_BRANDS[b].name, status, dueDate: iso(due), late: due < 0 && !DONE.has(status), sector,
  });
  const items = [
    t("t1", "Carrossel “Notas de outono”", "u-rafael", 0, "Estratégia", 1, "Avaliação externa"),
    t("t2", "Roteiro do Reels de lançamento", "u-rafael", 1, "Estratégia", -1),
    t("t3", "Plano de conteúdo de novembro", "u-rafael", 3, "Estratégia", 4),
    t("t4", "Legendas do Feed · semana 40", "u-camila", 3, "Redação", 0, "Ajuste"),
    t("t5", "Textos do TikTok · Fina", "u-camila", 0, "Redação", 2),
    t("t6", "Bio e destaques", "u-camila", 4, "Redação", -2),
    t("t7", "Artes do carrossel da Fina", "u-bruno", 0, "Arte", 0, "Avaliação interna"),
    t("t8", "Direção de fotos da coleção", "u-bruno", 5, "Arte", 5),
    t("t9", "Stories da semana", "u-marina", 2, "Arte", 0),
    t("t10", "Capa dos destaques", "u-marina", 4, "Arte", 3, "Parada"),
    t("t11", "Adaptação para Stories", "u-marina", 1, "Arte", -1),
    t("t12", "Reels de lançamento", "u-theo", 1, "Vídeo", 2),
    t("t13", "Cortes do podcast", "u-theo", 4, "Vídeo", 6, "Parada"),
    t("t14", "Retorno do cardápio de outubro", "u-julia", 1, "Atendimento", 1, "Aguardando retorno externo", "solicitacao"),
    t("t15", "Reunião de alinhamento mensal", "u-helena", 0, "Atendimento", 3, "Iniciada", "campanha"),
    t("t16", "Post de boas-vindas da Spirale", "u-andre", 5, "Redação", -40, "Concluído"),
    t("t17", "Fotos da coleção nova", null, 0, "Arte", 4, "Parada", "solicitacao"),
    t("t18", "Revisar pauta de novembro", null, 2, "Estratégia", 6, "Parada"),
  ];
  const now = new Date().toISOString();
  const invites: AgencyInvite[] = [
    { id: "i-lara", email: "lara@reach.com.br", name: "Lara Pires", role: "agency_member", job_title: "Designer júnior", permissions: criacao, status: "pendente", invited_by: "u-helena", accepted_at: null, created_at: iso(-2) + "T10:00:00Z", updated_at: now },
  ];
  demoState = { people, invites, items };
  return demoState;
}

function assemble(people: Omit<TeamPerson, "items" | "open" | "late" | "weekDue" | "clients" | "sectors">[], items: (TeamItem & { owner: string | null })[], brandSlug: Map<string, string>): TeamData {
  const weekEnd = iso(7);
  const out: TeamPerson[] = people.map((p) => {
    const own = items.filter((i) => i.owner === p.id);
    const open = own.filter((i) => !DONE.has(i.status));
    const clients = new Map<string, { id: string; name: string; slug: string }>();
    for (const i of open) if (i.brandId) clients.set(i.brandId, { id: i.brandId, name: i.brandName, slug: brandSlug.get(i.brandId) ?? "" });
    const sectorCount = new Map<string, number>();
    for (const i of own) if (i.sector) sectorCount.set(i.sector, (sectorCount.get(i.sector) ?? 0) + 1);
    return {
      ...p,
      items: own.sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
      open: open.length,
      late: open.filter((i) => i.late).length,
      weekDue: open.filter((i) => i.dueDate && i.dueDate <= weekEnd).length,
      clients: [...clients.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
      sectors: [...sectorCount.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s),
    };
  });
  out.sort((a, b) => Number(b.active) - Number(a.active) || Number(b.leader) - Number(a.leader) || a.name.localeCompare(b.name, "pt-BR"));
  const sectors = [...new Set(items.map((i) => i.sector).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return {
    people: out,
    invites: [],
    access: [],
    sectors,
    unassigned: items.filter((i) => !i.owner && !DONE.has(i.status)),
    adminCount: out.filter((p) => p.role === "agency_admin" && p.active).length,
  };
}

// ----- leitura ----------------------------------------------------------------

export async function loadTeam(): Promise<TeamData> {
  if (isDemoMode()) {
    const s = demo();
    const data = assemble(s.people, s.items, new Map(DEMO_BRANDS.map((b) => [b.id, b.slug])));
    const members = s.people.filter((p) => p.id.startsWith("member:")).map((p) => ({ id: p.id.slice(7), name: p.name, email: p.email, job_title: p.jobTitle, user_id: null }));
    return { ...data, invites: s.invites.filter((i) => i.status === "pendente" || i.status === "enviado"), access: buildAccess(s.invites, members) };
  }
  const [profiles, roles, members, tasks, work, brands, invites, sectors] = await Promise.all([
    db.from("profiles").select("id, display_name, email, job_title, avatar_url, active"),
    db.from("user_roles").select("user_id, role"),
    db.from("team_members").select("id, name, user_id, email, avatar_url, palette, is_leader, active, job_title").eq("kind", "agency"),
    db.from("workspace_tasks").select("id, title, brand_id, owner_id, owner_name, status, due_date, sector"),
    listWorkItems().catch(() => []),
    db.from("brands").select("id, name, slug"),
    listAgencyInvites().catch(() => []),
    db.from("workspace_sectors").select("name").order("order_index"),
  ]);
  for (const result of [profiles, roles, members, tasks, brands, sectors]) if (result.error) throw result.error;
  const roleOf = new Map<string, AppRole>();
  for (const r of (roles.data ?? []) as { user_id: string; role: AppRole }[]) {
    if (r.role === "agency_admin" || !roleOf.has(r.user_id) || roleOf.get(r.user_id) === "client") roleOf.set(r.user_id, r.role);
  }
  const brandName = new Map<string, string>(((brands.data ?? []) as any[]).map((b) => [b.id, b.name]));
  const brandSlug = new Map<string, string>(((brands.data ?? []) as any[]).map((b) => [b.id, b.slug]));
  const team = ((profiles.data ?? []) as any[]).filter((p) => (roleOf.get(p.id) ?? "client") !== "client");
  const memberOf = (p: any) => ((members.data ?? []) as any[]).find((m) => m.user_id === p.id || (!m.user_id && ((p.email && m.email?.toLowerCase() === String(p.email).toLowerCase()) || (p.display_name && m.name.toLowerCase() === String(p.display_name).toLowerCase()))));
  const people = team.map((p) => {
    const m = memberOf(p);
    return {
      id: p.id as string,
      memberId: (m?.id as string) ?? null,
      name: (p.display_name || m?.name || p.email || "Sem nome") as string,
      email: p.email as string | null,
      jobTitle: (p.job_title || m?.job_title || null) as string | null,
      avatarUrl: p.avatar_url as string | null,
      palette: PALETTE_FROM_DB[m?.palette ?? "purple"] ?? "iris",
      leader: !!m?.is_leader,
      active: p.active !== false,
      role: roleOf.get(p.id) ?? "agency_member",
      lastSeen: null,
      history: [],
    };
  });
  for (const m of (members.data ?? []) as any[]) {
    if (m.user_id || people.some((p) => p.memberId === m.id)) continue;
    people.push({ id: `member:${m.id}`, memberId: m.id, name: m.name, email: m.email, jobTitle: m.job_title, avatarUrl: m.avatar_url, palette: PALETTE_FROM_DB[m.palette ?? "purple"] ?? "iris", leader: !!m.is_leader, active: m.active !== false, role: "agency_member", lastSeen: null, history: [] });
  }
  const byName = new Map(people.map((p) => [p.name.toLowerCase(), p.id]));
  const items: (TeamItem & { owner: string | null })[] = [];
  for (const t of (tasks.data ?? []) as any[]) {
    const owner = t.owner_id && people.some((p) => p.id === t.owner_id) ? t.owner_id : t.owner_name ? byName.get(String(t.owner_name).toLowerCase()) ?? null : null;
    items.push({ id: t.id, kind: "tarefa", title: t.title, owner, brandId: t.brand_id, brandName: brandName.get(t.brand_id) ?? "Cliente", status: t.status, dueDate: t.due_date, late: !!t.due_date && t.due_date < iso(0) && !DONE.has(t.status), sector: t.sector });
  }
  for (const w of work as any[]) {
    const owner = w.responsible ? byName.get(String(w.responsible).toLowerCase()) ?? null : null;
    items.push({ id: `${w.kind}-${w.id}`, kind: w.kind, title: w.title, owner, brandId: w.brandId, brandName: w.brandId ? brandName.get(w.brandId) ?? "Cliente" : "Reach", status: w.status, dueDate: w.dueDate, late: !!w.dueDate && w.dueDate < iso(0) && !DONE.has(w.status), sector: null });
  }
  const data = assemble(people, items, brandSlug);
  const known = ((sectors.data ?? []) as any[]).map((s) => s.name as string);
  const all = invites as AgencyInvite[];
  return { ...data, sectors: [...new Set([...known, ...data.sectors])], invites: all.filter((i) => i.status === "pendente" || i.status === "enviado"), access: buildAccess(all, (members.data ?? []) as any[]) };
}

export async function loadPermissions(userId: string): Promise<string[]> {
  if (userId.startsWith("member:")) return [];
  if (isDemoMode()) return [...(demo().people.find((p) => p.id === userId)?.perms ?? [])];
  return (await listUserPermissions(userId)).map((r) => r.permission);
}

/** Pessoas que podem ser escolhidas como responsáveis: só ativas. */
export type Pickable = { id: string; name: string; jobTitle: string | null; palette: PathKey; sectors: string[]; open: number; late: number };
export async function listPickable(): Promise<Pickable[]> {
  const { people } = await loadTeam();
  return people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, jobTitle: p.jobTitle, palette: p.palette, sectors: p.sectors, open: p.open, late: p.late }));
}

// ----- escrita ----------------------------------------------------------------

export async function savePerson(input: PersonInput, before: TeamPerson, adminCount: number) {
  const losingAdmin = before.role === "agency_admin" && before.active && (input.role !== "agency_admin" || !input.active);
  if (losingAdmin && adminCount <= 1) throw new Error("A agência precisa de pelo menos um administrador ativo.");
  const perms = input.role === "agency_admin" ? [] : input.permissions;
  if (isDemoMode()) {
    const s = demo();
    s.people = s.people.map((p) => (p.id === input.id ? { ...p, avatarUrl: input.avatarUrl ?? p.avatarUrl, name: input.name, jobTitle: input.jobTitle || null, palette: input.palette, leader: input.leader, active: input.active, role: input.role, perms } : p));
    return;
  }
  if (input.id.startsWith("member:")) {
    const { error } = await db.from("team_members").update({ name: input.name.trim(), job_title: input.jobTitle || null, avatar_url: input.avatarUrl, palette: PALETTE_TO_DB[input.palette], is_leader: input.leader, active: input.active }).eq("id", input.memberId);
    if (error) throw error;
    return;
  }
  await updateProfileRow(input.id, { ...(input.avatarUrl !== undefined ? { avatar_url: input.avatarUrl } : {}), display_name: input.name.trim() || null, job_title: input.jobTitle.trim() || null, active: input.active });
  const member = { name: input.name.trim(), job_title: input.jobTitle.trim() || null, palette: PALETTE_TO_DB[input.palette], is_leader: input.leader, active: input.active };
  if (input.memberId) await db.from("team_members").update(member).eq("id", input.memberId);
  else await db.from("team_members").insert({ ...member, kind: "agency", user_id: input.id, email: before.email });
  if (input.role !== before.role) await setUserRole(input.id, input.role);
  await setUserPermissions(input.id, perms);
}

export async function setPersonActive(person: TeamPerson, active: boolean, adminCount: number) {
  if (!active && person.role === "agency_admin" && adminCount <= 1) throw new Error("A agência precisa de pelo menos um administrador ativo.");
  if (isDemoMode()) {
    const s = demo();
    s.people = s.people.map((p) => (p.id === person.id ? { ...p, active } : p));
    return;
  }
  if (!person.id.startsWith("member:")) await updateProfileRow(person.id, { active });
  if (person.memberId) await db.from("team_members").update({ active }).eq("id", person.memberId);
}

export type RegisterInput = { memberId?: string | null; name: string; email: string; jobTitle: string; role: AppRole; permissions: string[] };
export type InviteResult = { sent: boolean; saved?: boolean; error?: string; via?: "convite" | "link_de_acesso" };

/** Cadastrar pessoa (send=false) ou cadastrar e enviar convite (send=true): mesmo registro, no servidor. */
export async function registerPerson(input: RegisterInput, send: boolean): Promise<InviteResult> {
  const email = input.email.trim().toLowerCase();
  const permissions = input.role === "agency_admin" ? [] : input.permissions;
  if (isDemoMode()) {
    const s = demo();
    if (s.people.some((p) => !p.id.startsWith("member:") && p.email === email)) throw new Error("Esta pessoa já tem acesso à equipe. Ajuste papel e permissões no detalhe dela.");
    const now = new Date().toISOString();
    let member = s.people.find((p) => p.id === `member:${input.memberId}` || (p.id.startsWith("member:") && p.email === email));
    if (!member) { member = { ...s.people[0], id: `member:m${Date.now()}`, name: input.name.trim(), email, jobTitle: input.jobTitle.trim() || null, role: input.role, active: true, leader: false } as DemoPerson; s.people.push(member); }
    else Object.assign(member, { name: input.name.trim(), email, jobTitle: input.jobTitle.trim() || null });
    const open = s.invites.find((i) => i.email === email && ["sem_envio", "enviado", "falha", "pendente"].includes(i.status));
    const row: AgencyInvite = { id: open?.id ?? `i${Date.now()}`, email, name: input.name.trim(), role: input.role, job_title: input.jobTitle.trim() || null, permissions: permissions as never, status: send ? "enviado" : "sem_envio", invited_by: "u-helena", accepted_at: null, created_at: open?.created_at ?? now, updated_at: now, team_member_id: member.id.slice(7), sent_at: send ? now : null, expires_at: send ? new Date(Date.now() + 7 * 86_400_000).toISOString() : null, send_count: send ? 1 : 0, last_error: null };
    s.invites = [row, ...s.invites.filter((i) => i.id !== row.id)];
    return { sent: send, saved: true };
  }
  const { saveTeamMember } = await import("@/lib/team-invites.functions");
  const r = await saveTeamMember({ data: { memberId: input.memberId ?? undefined, name: input.name.trim(), email, jobTitle: input.jobTitle.trim() || undefined, role: input.role as "agency_admin" | "agency_member", permissions, send } });
  return { sent: !!(r as { sent?: boolean }).sent, saved: true, error: (r as { error?: string }).error, via: (r as { via?: "convite" | "link_de_acesso" }).via };
}

/** Enviar (ou reenviar) um convite já registrado. */
export async function sendInvite(inviteId: string): Promise<InviteResult> {
  if (isDemoMode()) {
    const s = demo();
    s.invites = s.invites.map((i) => (i.id === inviteId ? { ...i, status: "enviado", sent_at: new Date().toISOString(), expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), send_count: (i.send_count ?? 0) + 1, last_error: null, updated_at: new Date().toISOString() } : i));
    return { sent: true };
  }
  const { sendTeamInvite } = await import("@/lib/team-invites.functions");
  const r = await sendTeamInvite({ data: { inviteId } });
  return { sent: !!r.sent, error: "error" in r ? r.error : undefined, via: "via" in r ? r.via : undefined };
}

export async function cancelInvite(id: string) {
  if (isDemoMode()) {
    const s = demo();
    s.invites = s.invites.map((i) => (i.id === id ? { ...i, status: "cancelado", cancelled_at: new Date().toISOString(), updated_at: new Date().toISOString() } : i));
    return;
  }
  const { cancelTeamInvite } = await import("@/lib/team-invites.functions");
  await cancelTeamInvite({ data: { inviteId: id } });
}
