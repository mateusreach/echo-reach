// ---------------------------------------------------------------------------
// Echo · Equipe e acessos (Configurações)
// Lista única de colaboradores: cadastro, cargo, papel, permissões e convites.
// ---------------------------------------------------------------------------
import { ImagePick } from "@/components/echo/image-pick";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar, Badge, Button, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Alert, Chip, Field, LineTabs, Segmented, Switch } from "@/components/echo/controls";
import { Drawer, Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { Panel, WORK_TONE } from "@/components/echo/blocks";
import { stagger } from "@/components/echo/motion";
import { useAccess } from "@/components/echo/session";
import { PATHS, type PathKey } from "@/components/echo/appearance";
import { MemberCard, PermissionMatrix, personGradient } from "@/components/echo/people";
import { ROLE_LABELS, type AppRole } from "@/lib/agency-data";
import { relDay } from "@/lib/home-data";
import { cancelInvite, INVITE_STATE, loadPermissions, loadTeam, registerPerson, savePerson, sendInvite, setPersonActive, type AccessRow, type TeamItem, type TeamPerson } from "@/lib/team-data";

const KIND_LABEL: Record<TeamItem["kind"], string> = { tarefa: "Tarefa", solicitacao: "Solicitação", campanha: "Campanha", entrega: "Entrega" };
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function TeamAdmin() {
  const qc = useQueryClient();
  const { session, can } = useAccess();
  const [ready, setReady] = useState(false);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState<string | null>(null);
  const [leaders, setLeaders] = useState(false);
  const [inactive, setInactive] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<{ mode: "invite" | "register"; row?: AccessRow } | null>(null);
  const [cancelling, setCancelling] = useState<{ id: string; email: string } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => setReady(true), []);
  const team = useQuery({ queryKey: ["team"], queryFn: loadTeam, enabled: ready });

  const isAdmin = !!session?.isAdmin;
  const canEdit = isAdmin || can("equipe.editar") || can("equipe.gerenciar") || can("equipe.administrar");
  // Cadastro, convite, reenvio e cancelamento são validados no servidor: só administrador da agência.
  const canInvite = isAdmin;

  const data = team.data;
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const shown = useMemo(() => (data?.people ?? []).filter((p) =>
    (inactive || p.active) && (!leaders || p.leader) && (!sector || p.sectors.includes(sector)) && (!q || norm(`${p.name} ${p.jobTitle ?? ""} ${p.email ?? ""}`).includes(norm(q)))), [data, inactive, leaders, sector, q]);
  const max = Math.max(6, ...(data?.people ?? []).map((p) => p.open));
  const person = data?.people.find((p) => p.id === open) ?? null;
  const active = (data?.people ?? []).filter((p) => p.active);
  useEffect(() => { if (grid.current && data) stagger(grid.current.querySelectorAll(".member-card"), { y: 10, dur: 420 }, 35); }, [!!data, sector, leaders, inactive]);

  const refresh = () => { qc.removeQueries({ queryKey: ["team-perms"] }); qc.invalidateQueries({ queryKey: ["team"] }); qc.invalidateQueries({ queryKey: ["people-pickable"] }); };

  if (!ready || team.isLoading)
    return <div className="stack-lg" aria-busy="true"><Skeleton h={54} r={18} /><div className="member-grid">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={190} r={22} />)}</div></div>;
  if (team.isError || !data)
    return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar a equipe" text="Tente de novo em instantes." actions={<Button variant="secondary" icon="refresh" onClick={() => team.refetch()}>Tentar novamente</Button>} /></div>;

  return (
    <div className="stack-lg">
      <div className="team-strip">
        <div className="team-stat"><b className="tnum">{active.length}</b><span>pessoas ativas</span></div>
        <div className="team-stat"><b className="tnum">{active.filter((p) => p.leader).length}</b><span>na liderança</span></div>
        <div className="team-stat"><b className="tnum">{active.reduce((a, p) => a + p.open, 0)}</b><span>itens em aberto</span></div>
        <div className="team-stat"><b className="tnum" style={{ color: active.some((p) => p.late) ? "var(--danger)" : undefined }}>{active.reduce((a, p) => a + p.late, 0)}</b><span>atrasados</span></div>
        <span style={{ flex: 1 }} />
        {canInvite && <span className="e-row" style={{ gap: 8 }}><Button variant="secondary" icon="user" onClick={() => setForm({ mode: "register" })}>Cadastrar pessoa</Button><Button icon="send" onClick={() => setForm({ mode: "invite" })}>Convidar por e-mail</Button></span>}
      </div>

      <div className="e-glass team-filters">
        <Field icon="search" placeholder="Buscar por nome, função ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pessoa" />
        <div className="e-row wrap" style={{ gap: 6 }}>
          <Chip pressed={!sector} onClick={() => setSector(null)}>Todos os setores</Chip>
          {data.sectors.map((s) => <Chip key={s} pressed={sector === s} onClick={() => setSector(sector === s ? null : s)}>{s}</Chip>)}
          <span className="team-sep" aria-hidden="true" />
          <Chip icon="star" pressed={leaders} onClick={() => setLeaders(!leaders)}>Liderança</Chip>
          <Switch checked={inactive} onChange={setInactive} label="Mostrar inativos" />
        </div>
      </div>

      <AccessPanel rows={data.access} canInvite={canInvite} onEdit={(row) => setForm({ mode: "register", row })} onCancel={(row) => row.inviteId && setCancelling({ id: row.inviteId, email: row.email ?? row.name })} onChanged={refresh} />

      {shown.length === 0 ? (
        <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}>
          <EmptyState kind="search" title="Ninguém com esses filtros" text="Ajuste a busca ou os filtros para ver mais pessoas." actions={<Button variant="secondary" onClick={() => { setQ(""); setSector(null); setLeaders(false); }}>Limpar filtros</Button>} />
        </div>
      ) : (
        <div className="member-grid" ref={grid}>
          {shown.map((p) => <MemberCard key={p.id} person={p} max={max} onOpen={() => setOpen(p.id)} />)}
        </div>
      )}

      <Panel title="Sem responsável" icon="user" count={data.unassigned.length} tone="var(--env-workspace)" action={<Link to="/workspace/demandas" className="e-link" style={{ fontSize: 13 }}>Demandas <Icon name="arrowRight" size="sm" /></Link>}>
        {data.unassigned.length === 0 ? <EmptyState compact icon="checkCircle" title="Tudo tem responsável" text="Nenhuma demanda aberta sem dono." /> : (
          <div className="now-list">{data.unassigned.slice(0, 10).map((i) => <ItemRow key={i.id} item={i} />)}</div>
        )}
      </Panel>

      <PersonDrawer person={person} adminCount={data.adminCount} isAdmin={isAdmin} canEdit={canEdit} onClose={() => setOpen(null)} onSaved={refresh} />
      <PersonForm open={!!form} mode={form?.mode ?? "invite"} row={form?.row} isAdmin={isAdmin} onClose={() => setForm(null)} onDone={refresh} />
      <Modal open={!!cancelling} onClose={() => setCancelling(null)} icon="x" tone="soft" title="Cancelar este convite?" sub={cancelling?.email}
        footer={<><Button variant="secondary" onClick={() => setCancelling(null)}>Manter</Button><Button variant="danger" onClick={async () => {
          if (!cancelling) return;
          try { await cancelInvite(cancelling.id); toast.success("Convite cancelado"); setCancelling(null); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível cancelar."); }
        }}>Cancelar convite</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>O link enviado deixa de valer: mesmo que a pessoa entre com uma conta, o convite cancelado não dá acesso. O cadastro e as tarefas atribuídas continuam. Você pode convidar de novo quando quiser.</p>
      </Modal>
    </div>
  );
}

function ItemRow({ item: i }: { item: TeamItem }) {
  return (
    <div className="team-item">
      <span className="e-grow" style={{ minWidth: 0 }}>
        <b className="e-ellipsis" style={{ display: "block", fontWeight: 500 }}>{i.title}</b>
        <span className="e-caption">{KIND_LABEL[i.kind]} · {i.brandName}{i.sector ? ` · ${i.sector}` : ""}</span>
      </span>
      <Badge tone={WORK_TONE[i.status] ?? "todo"}>{i.status}</Badge>
      {i.dueDate && <span className={`team-due tnum${i.late ? " late" : ""}`}>{ddmm(i.dueDate)}</span>}
    </div>
  );
}

// ----- Colaborador ----------------------------------------------------------------

type Tab = "perfil" | "trabalho" | "permissoes" | "historico";

function PersonDrawer({ person, adminCount, isAdmin, canEdit, onClose, onSaved }: { person: TeamPerson | null; adminCount: number; isAdmin: boolean; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
  const [tab, setTab] = useState<Tab>("perfil");
  const [d, setD] = useState<{ avatarUrl: string | null; name: string; jobTitle: string; palette: PathKey; leader: boolean; active: boolean; role: AppRole } | null>(null);
  const [perms, setPerms] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [last, setLast] = useState<TeamPerson | null>(null);
  if (person && person !== last) setLast(person);
  const p = person ?? last;
  const permsQ = useQuery({ queryKey: ["team-perms", p?.id], queryFn: () => loadPermissions(p!.id), enabled: !!p });

  useEffect(() => {
    if (!person) return;
    setTab("perfil");
    setD({ avatarUrl: person.avatarUrl, name: person.name, jobTitle: person.jobTitle ?? "", palette: person.palette, leader: person.leader, active: person.active, role: person.role });
    setPerms(null);
  }, [person?.id]);
  useEffect(() => { if (permsQ.data && perms === null) setPerms(permsQ.data); }, [permsQ.data, perms]);

  if (!p || !d) return <Drawer open={false} onClose={onClose} title="" />;
  const lastAdmin = p.role === "agency_admin" && p.active && adminCount <= 1;
  const byClient = new Map<string, TeamItem[]>();
  for (const i of p.items) byClient.set(i.brandName, [...(byClient.get(i.brandName) ?? []), i]);

  const save = async () => {
    if (!d.name.trim()) { setTab("perfil"); toast.error("Informe o nome."); return; }
    if (p.active && !d.active && !confirmOff) { setConfirmOff(true); return; }
    setSaving(true);
    try {
      await savePerson({ avatarUrl: d.avatarUrl, id: p.id, memberId: p.memberId, name: d.name.trim(), jobTitle: d.jobTitle, palette: d.palette, leader: d.leader, active: d.active, role: d.role, permissions: perms ?? permsQ.data ?? [] }, p, adminCount);
      toast.success("Alterações salvas", { description: d.name });
      setConfirmOff(false);
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Drawer open={!!person} onClose={onClose} eyebrow={p.jobTitle ?? "Equipe"} title={p.name}
        footer={canEdit ? <><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button icon="check" loading={saving} onClick={save}>Salvar</Button></> : undefined}>
        <div className="person-hero">
          <Avatar src={d.avatarUrl} name={d.name || p.name} size="xl" gradient={personGradient(d.palette)} status={!d.active ? "off" : p.late ? "busy" : "on"} />
          <div style={{ minWidth: 0 }}>
            <div className="e-row wrap" style={{ gap: 6 }}>
              <Badge tone="glass">{ROLE_LABELS[d.role]}</Badge>
              {d.leader && <Badge tone="glass" icon="star">Liderança</Badge>}
              {!d.active && <Badge tone="blocked">Inativa</Badge>}
            </div>
            <span className="e-caption e-ellipsis" style={{ display: "block", marginTop: 6 }}>{p.email ?? "Sem e-mail"}{p.lastSeen ? ` · ativo ${relDay(p.lastSeen).toLowerCase()}` : ""}</span>
          </div>
        </div>
        <LineTabs<Tab> value={tab} onChange={setTab} items={[
          { value: "perfil", label: "Perfil" },
          { value: "trabalho", label: `Trabalho · ${p.open}` },
          { value: "permissoes", label: "Permissões", disabled: p.id.startsWith("member:") },
          { value: "historico", label: "Histórico" },
        ]} />

        {tab === "perfil" && (
          <div className="e-stack" style={{ gap: 14 }}>
            <ImagePick label="Foto de perfil" value={d.avatarUrl} onChange={(avatarUrl) => setD({ ...d, avatarUrl })} disabled={!canEdit} round folder={`profiles/${p.id}`} hint="JPG, PNG ou WebP. Fotos grandes são ajustadas automaticamente." />
            <Field label="Nome" value={d.name} disabled={!canEdit} onChange={(e) => setD({ ...d, name: e.target.value })} />
            <Field label="Função" value={d.jobTitle} disabled={!canEdit} optional placeholder="Ex.: Diretora de Arte" onChange={(e) => setD({ ...d, jobTitle: e.target.value })} />
            <div className="e-field">
              <span className="e-field-label">Papel</span>
              {p.id.startsWith("member:") && <span className="e-help">Cadastro operacional. Envie um convite para ativar o acesso por e-mail.</span>}
              <Segmented<AppRole> label="Papel" value={d.role} onChange={(v) => isAdmin && !p.id.startsWith("member:") && !lastAdmin && setD({ ...d, role: v })} items={[{ value: "agency_member", label: "Colaborador" }, { value: "agency_admin", label: "Administrador" }]} />
              {!isAdmin && <span className="e-help">Só administradores mudam o papel.</span>}
              {isAdmin && lastAdmin && <span className="e-help">Esta é a única pessoa administradora ativa. Promova outra pessoa antes de mudar este papel.</span>}
            </div>
            <div className="e-field">
              <span className="e-field-label">Paleta pessoal</span>
              <div className="palette-pick" role="radiogroup" aria-label="Paleta pessoal">
                {(Object.keys(PATHS) as PathKey[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={d.palette === k} disabled={!canEdit} className="palette-opt" onClick={() => setD({ ...d, palette: k })}>
                    <i style={{ background: personGradient(k) }} />{PATHS[k].name}
                  </button>
                ))}
              </div>
              <span className="e-help">Cor do avatar e da pessoa nas agendas e quadros.</span>
            </div>
            <div className="module-row"><span className="e-grow"><b>Liderança</b><small>Aparece como referência do setor e recebe as avaliações internas.</small></span><Switch checked={d.leader} disabled={!canEdit} onChange={(v) => setD({ ...d, leader: v })} label={<span className="e-sr">Liderança</span>} /></div>
            <div className="module-row"><span className="e-grow"><b>Ativa</b><small>Pessoas inativas saem da escolha de responsáveis. O histórico continua visível.</small></span><Switch checked={d.active} disabled={!canEdit || (lastAdmin && d.active)} onChange={(v) => setD({ ...d, active: v })} label={<span className="e-sr">Ativa</span>} /></div>
          </div>
        )}

        {tab === "trabalho" && (
          <div className="e-stack" style={{ gap: 14 }}>
            <div className="e-stack" style={{ gap: 6 }}>
              <span className="e-label">Clientes em que atua</span>
              {p.clients.length ? <div className="e-row wrap" style={{ gap: 6 }}>{p.clients.map((c) => c.slug ? <Link key={c.id} to={`/b/${c.slug}` as never} className="e-chip">{c.name}</Link> : <span key={c.id} className="e-chip">{c.name}</span>)}</div> : <span className="e-caption">Nenhum cliente com itens em aberto.</span>}
            </div>
            {p.sectors.length > 0 && <div className="e-stack" style={{ gap: 6 }}><span className="e-label">Setores</span><div className="e-row wrap" style={{ gap: 6 }}>{p.sectors.map((s) => <span key={s} className="member-tag">{s}</span>)}</div></div>}
            {p.items.length === 0 ? <EmptyState compact icon="checkCircle" title="Sem itens atribuídos" text="Quando alguém atribuir uma demanda a esta pessoa, ela aparece aqui." /> : [...byClient.entries()].map(([client, list]) => (
              <div key={client} className="e-stack" style={{ gap: 6 }}>
                <span className="e-label">{client} · {list.length}</span>
                {list.map((i) => <ItemRow key={i.id} item={i} />)}
              </div>
            ))}
          </div>
        )}

        {tab === "permissoes" && (
          <div className="e-stack" style={{ gap: 12 }}>
            {!canEdit && <Alert kind="info" title="Somente leitura">Você pode ver, mas não alterar, as permissões.</Alert>}
            {permsQ.isLoading || perms === null ? <Skeleton h={320} r={16} /> : (
              <PermissionMatrix value={perms} onChange={setPerms} disabled={!canEdit} allowAll={d.role === "agency_admin"} />
            )}
            <p className="e-caption" style={{ margin: 0 }}>Ao salvar, o conjunto anterior é substituído. Uma permissão removida some da interface e o banco passa a negar a ação.</p>
          </div>
        )}

        {tab === "historico" && (
          p.history.length ? (
            <ol className="hub-activity">
              {p.history.map((h, i) => <li key={i}><span className="node" style={{ ["--c" as string]: PATHS[p.palette].p1 }}><Icon name="history" size="sm" /></span><div><span>{h.text}</span><div className="e-caption">{relDay(h.at)}</div></div></li>)}
            </ol>
          ) : <EmptyState compact icon="history" title="Sem histórico recente" text="As ações desta pessoa aparecem aqui conforme o trabalho acontece." />
        )}
      </Drawer>
      <Modal open={confirmOff} onClose={() => setConfirmOff(false)} icon="lock" tone="soft" title={`Desativar ${p.name}?`}
        footer={<><Button variant="secondary" onClick={() => setConfirmOff(false)}>Voltar</Button><Button loading={saving} onClick={save}>Desativar e salvar</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>A pessoa perde o acesso e deixa de aparecer na escolha de responsáveis. {p.open ? `Ela tem ${p.open} ${p.open === 1 ? "item" : "itens"} em aberto: redistribua depois.` : ""} O histórico continua guardado.</p>
      </Modal>
    </>
  );
}

// ----- Convite ------------------------------------------------------------------

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : null);

/** Quem ainda não tem conta ativa: estado do convite, último envio, validade, erro e ações na própria linha. */
function AccessPanel({ rows, canInvite, onEdit, onCancel, onChanged }: { rows: AccessRow[]; canInvite: boolean; onEdit: (r: AccessRow) => void; onCancel: (r: AccessRow) => void; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!rows.length) return null;
  const send = async (r: AccessRow) => {
    if (!r.email) { toast.error("Cadastre o e-mail desta pessoa antes de enviar o convite."); onEdit(r); return; }
    setBusy(r.key);
    try {
      const res = r.inviteId ? await sendInvite(r.inviteId) : await registerPerson({ memberId: r.memberId, name: r.name, email: r.email, jobTitle: r.jobTitle ?? "", role: r.role, permissions: r.permissions }, true);
      if (res.sent) toast.success(res.via === "link_de_acesso" ? "Link de acesso enviado" : "Convite enviado", { description: `${r.email} · aguarde a pessoa aceitar. “Enviado” significa que o serviço de e-mail aceitou o envio.` });
      else toast.error("O e-mail não saiu", { description: res.error ?? "Veja o diagnóstico em Integrações e e-mails." });
      onChanged();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível enviar."); } finally { setBusy(null); }
  };
  return (
    <Panel title="Acessos e convites" icon="send" count={rows.length} tone="var(--warn)">
      <div className="now-list">
        {rows.map((r) => {
          const st = INVITE_STATE[r.state];
          const canSend = canInvite && ["sem_convite", "falha", "expirado", "cancelado", "enviado"].includes(r.state);
          const label = r.state === "enviado" ? "Reenviar" : r.state === "sem_convite" ? "Enviar convite" : "Enviar de novo";
          return (
            <div key={r.key} className="invite-row">
              <Avatar name={r.name} size="sm" />
              <span className="e-grow" style={{ minWidth: 0 }}>
                <b className="e-ellipsis" style={{ display: "block" }}>{r.name}</b>
                <span className="e-caption" style={{ display: "block" }}>
                  {r.email ?? "Sem e-mail"}{r.jobTitle ? ` · ${r.jobTitle}` : ""} · {ROLE_LABELS[r.role]}
                  {r.sentAt ? ` · enviado ${fmtDate(r.sentAt)}${r.sendCount > 1 ? ` (${r.sendCount}×)` : ""}` : ""}
                  {r.state === "enviado" && r.expiresAt ? ` · vale até ${fmtDate(r.expiresAt)}` : ""}
                </span>
                {r.state === "falha" && r.error && <span className="e-help error" style={{ display: "flex" }}><Icon name="alert" size="sm" />{r.error}</span>}
              </span>
              <Badge tone={st.tone} dot>{st.label}</Badge>
              {canInvite && (
                <span className="e-row" style={{ gap: 6 }}>
                  {canSend && <Button size="sm" variant={r.state === "enviado" ? "ghost" : "secondary"} icon="send" loading={busy === r.key} onClick={() => send(r)}>{label}</Button>}
                  <Button size="sm" variant="ghost" icon="edit" aria-label={`Editar cadastro de ${r.name}`} onClick={() => onEdit(r)} />
                  {r.inviteId && ["enviado", "falha", "sem_convite"].includes(r.state) && <Button size="sm" variant="ghost" icon="x" aria-label={`Cancelar convite de ${r.name}`} onClick={() => onCancel(r)} />}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="e-caption" style={{ margin: 0 }}>Pessoas cadastradas sem convite já podem receber tarefas. Quando aceitarem o convite com este e-mail, entram vendo o que já foi atribuído a elas.</p>
    </Panel>
  );
}

/**
 * Convidar por e-mail e Cadastrar pessoa: os mesmos dados (nome, e-mail, função, papel e permissões).
 * Cadastrar permite salvar sem enviar; o convite pode sair depois pela própria linha.
 */
function PersonForm({ open, mode, row, isAdmin, onClose, onDone }: { open: boolean; mode: "invite" | "register"; row?: AccessRow; isAdmin: boolean; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: "", email: "", jobTitle: "", role: "agency_member" as AppRole });
  const [perms, setPerms] = useState<string[]>([]);
  const [err, setErr] = useState<{ name?: string; email?: string }>({});
  const [saving, setSaving] = useState<null | "save" | "send">(null);
  useEffect(() => {
    if (!open) return;
    setF({ name: row?.name ?? "", email: row?.email ?? "", jobTitle: row?.jobTitle ?? "", role: row?.role ?? "agency_member" });
    setPerms(row?.permissions ?? []); setErr({});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (send: boolean) => {
    const e: { name?: string; email?: string } = {};
    if (f.name.trim().length < 2) e.name = "Informe o nome.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Informe um e-mail válido.";
    if (e.name || e.email) { setErr(e); return; }
    setSaving(send ? "send" : "save");
    try {
      const r = await registerPerson({ memberId: row?.memberId, name: f.name, email: f.email, jobTitle: f.jobTitle, role: f.role, permissions: perms }, send);
      if (!send) toast.success("Pessoa cadastrada", { description: "Sem convite por enquanto. Ela já pode receber tarefas; envie o convite pela lista quando quiser." });
      else if (r.sent) toast.success(r.via === "link_de_acesso" ? "Link de acesso enviado" : "Convite enviado", { description: `${f.email.trim().toLowerCase()} · aguardando aceite.` });
      else toast.error("Cadastro salvo, mas o e-mail não saiu", { description: r.error ?? "Veja o diagnóstico em Integrações e e-mails." });
      onDone(); onClose();
    } catch (ex) {
      toast.error(ex instanceof Error ? ex.message : "Não foi possível salvar.");
    } finally { setSaving(null); }
  };

  const title = row ? "Editar cadastro" : mode === "invite" ? "Convidar por e-mail" : "Cadastrar pessoa";
  return (
    <Drawer open={open} onClose={onClose} eyebrow="Equipe e acessos" title={title}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        {(mode === "register" || row) && <Button variant="secondary" icon="check" loading={saving === "save"} disabled={!!saving} onClick={() => submit(false)}>Salvar sem enviar</Button>}
        <Button icon="send" loading={saving === "send"} disabled={!!saving} onClick={() => submit(true)}>{mode === "invite" && !row ? "Enviar convite" : "Salvar e enviar convite"}</Button>
      </>}>
      <p className="e-small" style={{ margin: 0 }}>
        {mode === "invite" && !row
          ? "A pessoa recebe um e-mail com um link seguro, cria a própria senha e aceita o convite. Você não precisa saber nem enviar senha."
          : "Cadastre agora, defina função e permissões e atribua tarefas. O acesso só é ativado quando a pessoa aceitar o convite com este e-mail."}
      </p>
      <div className="grid-2" style={{ gap: 12 }}>
        <Field label="Nome" value={f.name} error={err.name} autoFocus onChange={(e) => { setF((x) => ({ ...x, name: e.target.value })); setErr((x) => ({ ...x, name: undefined })); }} />
        <Field label="E-mail" type="email" value={f.email} error={err.email} onChange={(e) => { setF((x) => ({ ...x, email: e.target.value })); setErr((x) => ({ ...x, email: undefined })); }} />
      </div>
      <Field label="Cargo ou função" value={f.jobTitle} optional placeholder="Ex.: Designer" help="O cargo descreve o trabalho. Não muda o que a pessoa pode fazer no sistema." onChange={(e) => setF((x) => ({ ...x, jobTitle: e.target.value }))} />
      <div className="e-field">
        <span className="e-field-label">Papel de acesso</span>
        <Segmented<AppRole> label="Papel de acesso" value={f.role} onChange={(v) => (isAdmin || v === "agency_member") && setF((x) => ({ ...x, role: v }))} items={[{ value: "agency_member", label: "Colaborador" }, { value: "agency_admin", label: "Administrador" }]} />
        <span className="e-help">{f.role === "agency_admin" ? "Administrador gerencia equipe, clientes e configurações." : "Colaborador usa as funções marcadas abaixo."}</span>
      </div>
      {f.role !== "agency_admin" && <div className="e-stack" style={{ gap: 8 }}>
        <span className="e-label">Permissões</span>
        <PermissionMatrix value={perms} onChange={setPerms} allowAll={false} />
      </div>}
    </Drawer>
  );
}
