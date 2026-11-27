import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Alert, Chip, Field, Segmented, TextArea } from "@/components/echo/controls";
import { Modal } from "@/components/echo/overlays";
import { Badge, Button, Skeleton } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { EchoLogo } from "@/components/echo/logo";
import { MaterialFrame, ScriptView } from "@/components/echo/like-preview";
import { KIND_ICON, LIKE_STATUS_TONE } from "@/components/echo/like-cards";
import { KIND_LABEL, PENDING, STATUS_LABEL, isPautaVersion, guestComment, guestDecide, openLink, requestLinkCode, type Guest, type GuestView } from "@/lib/like-data";
import { ModuleSuspended } from "@/components/echo/module-gate";
import { useModuleState } from "@/lib/modules";

// Link externo de avaliação: sem conta, sem dados pessoais na URL, sem indexação.
// Abre só o que precisa ser avaliado, em grade, calendário ou lista, e cada post
// abre em foco com aprovar / pedir ajustes e passa para o próximo.
export const Route = createFileRoute("/l/$token")({
  head: () => ({ meta: [{ title: "Avaliação · Reach" }, { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "no-referrer" }] }),
  component: GuestLink,
});

type GItem = NonNullable<GuestView["items"]>[number];
type View = "grade" | "calendario" | "quadro" | "lista";
const PHRASES = ["Ajustar texto", "Ajustar informação", "Ajustar CTA", "Trocar imagem", "Rever formato"];
const PAUTA_PHRASES = ["Mudar a ideia", "Ajustar o roteiro", "Trocar o formato", "Mudar a data", "Falta informação"];
const isPauta = (it: { version: { changesNote?: string | null } | null }) => isPautaVersion(it.version);
const kindLabel = (it: GItem) => (isPauta(it) ? "Pauta" : KIND_LABEL[it.kind]);
const OK = ["aprovado", "agendado", "publicado"];
const BOARD = [
  { key: "pendente", label: "Para avaliar", tone: "review", has: (it: GItem) => PENDING.includes(it.status) },
  { key: "ajustes", label: "Ajustes pedidos", tone: "adjust", has: (it: GItem) => ["ajustes", "reprovado"].includes(it.status) },
  { key: "ok", label: "Aprovados", tone: "approved", has: (it: GItem) => OK.includes(it.status) },
] as const;
const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const GONE: Record<string, { title: string; text: string }> = {
  expirado: { title: "Este link expirou", text: "Peça um novo à Reach." },
  revogado: { title: "Este link foi desativado", text: "Peça um novo à Reach." },
  bloqueado: { title: "Este link foi bloqueado", text: "Houve tentativas demais com um código errado. Peça um novo à Reach." },
  invalido: { title: "Link não encontrado", text: "Confira se copiou o endereço inteiro ou peça um novo à Reach." },
};
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ddmm = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const artOf = (it: GItem) => it.version?.assets.find((a) => a.type === "image")?.url ?? it.version?.assets.find((a) => a.poster)?.poster ?? null;

// Com o Like suspenso, o link não chega a consultar nenhum material.
function GuestLink() {
  const mod = useModuleState("like");
  if (!mod.data) return <div className="gl-page"><Skeleton h={80} r={20} /><Skeleton h={420} r={24} /></div>;
  if (mod.data.suspended) return <div className="gl-page"><div className="gl-head"><EchoLogo size={24} /></div><ModuleSuspended module="like" reason={mod.data.reason} guest /></div>;
  return <GuestLinkOpen />;
}

function GuestLinkOpen() {
  const { token } = Route.useParams();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const view = useQuery({ queryKey: ["guest-link", token], queryFn: () => openLink(token), enabled: ready, staleTime: 0 });
  const [g, setG] = useState<Guest>({ name: "", email: "" });
  const [identified, setIdentified] = useState(false);
  const [codeSent, setCodeSent] = useState<{ demo?: string } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [adjust, setAdjust] = useState<{ id: string; phrases: string[]; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<View>("grade");
  const [scope, setScope] = useState<"pendentes" | "todos">("pendentes");
  const [focus, setFocus] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);

  // Lembra o nome e o e-mail neste aparelho (só por conveniência).
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem("echo-guest") ?? "null"); if (s?.name && s?.email) setG({ name: s.name, email: s.email }); } catch { /* sem armazenamento */ } }, []);

  const v = view.data;
  const all = useMemo(() => [...(v?.items ?? [])].sort((a, b) => (a.publishAt ?? "9999").localeCompare(b.publishAt ?? "9999")), [v]);
  const pending = all.filter((i) => PENDING.includes(i.status));
  const list = scope === "pendentes" ? pending : all;
  // Na primeira abertura sem nada pendente, mostra tudo (com a decisão de cada um).
  useEffect(() => { if (v?.status === "ok" && all.length && !pending.length) setScope("todos"); }, [v?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready || view.isLoading) return <div className="gl-page"><Skeleton h={80} r={20} /><Skeleton h={420} r={24} /></div>;
  if (v?.status === "like_suspenso") return <div className="gl-page"><div className="gl-head"><EchoLogo size={24} /></div><ModuleSuspended module="like" guest /></div>;
  if (!v || v.status !== "ok") {
    const m = GONE[v?.status ?? "invalido"] ?? GONE.invalido;
    return <div className="gl-page"><div className="gl-head"><EchoLogo size={24} /></div><div className="gl-state e-glass"><Icon name="lock" size="lg" /><h1 className="e-h2" style={{ margin: 0 }}>{m.title}</h1><p className="e-body" style={{ margin: 0 }}>{m.text}</p></div></div>;
  }
  const act = !!(v.canComment || v.canDecide);
  const validGuest = g.name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g.email.trim());
  const refresh = () => view.refetch();
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast.success(ok); await refresh(); return true; } catch (e) { toast.error((e as Error).message); return false; } finally { setBusy(false); } };
  const identify = () => { try { localStorage.setItem("echo-guest", JSON.stringify({ name: g.name.trim(), email: g.email.trim() })); } catch { /* ok */ } setIdentified(true); };
  const done = all.length - pending.length;
  // Link de pauta: o cliente aprova a ideia de cada post antes da produção.
  const pautaLink = all.length > 0 && all.every(isPauta);
  const noun = (n: number) => (pautaLink ? (n === 1 ? "pauta" : "pautas") : n === 1 ? "post" : "posts");

  // Depois de decidir, segue para o próximo pendente (na ordem de publicação).
  const nextPending = (id: string) => { const rest = pending.filter((x) => x.id !== id); const i = pending.findIndex((x) => x.id === id); return (rest[i] ?? rest[0])?.id ?? null; };
  const approve = async (id: string) => { if (await run(() => guestDecide(token, g, id, "approved"), "Aprovado. Obrigado!")) setFocus(scope === "pendentes" ? nextPending(id) : id); };
  const sendAdjust = async () => { const a = adjust!; if (await run(() => guestDecide(token, g, a.id, "changes_requested", a.note, a.phrases), "Pedido de ajuste enviado para a Reach")) { setAdjust(null); setFocus(scope === "pendentes" ? nextPending(a.id) : a.id); } };

  const identity = act && !identified && (
    <section className="gl-card e-glass">
      <h2 className="e-h3" style={{ margin: 0 }}>Antes de avaliar, quem é você?</h2>
      <p className="e-caption" style={{ margin: 0 }}>Seu nome e e-mail ficam registrados junto dos comentários e decisões.</p>
      <div className="ls-link-form" style={{ background: "none", padding: 0 }}>
        <Field label="Nome" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} autoComplete="name" />
        <Field label="E-mail" type="email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} autoComplete="email" />
        {v.needsCode && codeSent && <Field label="Código enviado por e-mail" inputMode="numeric" maxLength={6} value={g.code ?? ""} onChange={(e) => setG({ ...g, code: e.target.value.replace(/\D/g, "") })} help={codeSent.demo ? `Modo demonstração: o código é ${codeSent.demo}.` : "Confira sua caixa de entrada."} />}
      </div>
      <div className="gl-actions">
        {v.needsCode && !codeSent ? (
          <Button disabled={!validGuest || busy} onClick={async () => { setBusy(true); try { const r = await requestLinkCode(token, g.email); if (!r.sent) toast.error("Este link é de outro e-mail."); else setCodeSent({ demo: r.demoCode }); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }}>Receber código</Button>
        ) : (
          <Button disabled={!validGuest || (v.needsCode && (g.code ?? "").length !== 6)} onClick={identify}>Continuar</Button>
        )}
      </div>
    </section>
  );

  const body = (it: GItem, big?: boolean) => {
    const ver = it.version;
    const isPending = PENDING.includes(it.status);
    const pauta = isPauta(it);
    return (
      <>
        {pauta && <div className="gl-pauta-note"><Icon name="edit" size="sm" /><span><b>Pauta</b> Avalie a ideia deste post: formato, data, objetivo e roteiro. A arte final vem depois, para uma nova aprovação.</span></div>}
        {ver && !["roteiro", "texto"].includes(it.kind) && <div className={big ? "gl-focus-art" : undefined}><MaterialFrame assets={ver.assets} kind={it.kind} dimension={it.presetDimension} watermark={isPending} /></div>}
        {ver?.caption && <p className="lk-caption">{ver.caption}{ver.hashtags ? <span className="lk-tags"> {ver.hashtags}</span> : null}</p>}
        {ver?.script && ver.script.length > 0 && <ScriptView script={ver.script} />}
        {ver?.textBody && <div className="lk-textbody">{ver.textBody}</div>}
        {ver && ver.number > 1 && ver.changesNote && !pauta && <div className="rv-changed"><Icon name="sparkle" size="sm" /><span><b>O que mudou na v{ver.number}</b>{ver.changesNote}</span></div>}
        {it.comments.length > 0 && <ul className="gl-comments">{it.comments.map((c, i) => <li key={i}><b>{c.authorName}</b> {c.body}</li>)}</ul>}
        {identified && v.canComment && (
          <div className="e-row" style={{ gap: 8, alignItems: "flex-end" }}>
            <div className="e-grow"><TextArea label="Comentário" rows={2} value={drafts[it.id] ?? ""} onChange={(e) => setDrafts({ ...drafts, [it.id]: e.target.value })} /></div>
            <Button variant="secondary" icon="send" disabled={!(drafts[it.id] ?? "").trim() || busy} onClick={() => run(async () => { await guestComment(token, g, it.id, drafts[it.id]); setDrafts({ ...drafts, [it.id]: "" }); }, "Comentário enviado")}>Enviar</Button>
          </div>
        )}
        {v.canDecide && isPending && (identified ? (
          <div className="gl-actions">
            <Button variant="secondary" icon="refresh" disabled={busy} onClick={() => setAdjust({ id: it.id, phrases: [], note: "" })}>{pauta ? "Pedir ajustes na pauta" : "Pedir ajustes"}</Button>
            <Button icon="check" loading={busy} onClick={() => approve(it.id)}>{pauta ? "Aprovar pauta" : "Aprovar"}</Button>
          </div>
        ) : <p className="e-caption" style={{ margin: 0 }}>Para aprovar ou pedir ajustes, informe seu nome e e-mail no topo da página.</p>)}
      </>
    );
  };

  const tile = (it: GItem) => {
    const art = artOf(it);
    return (
      <button key={it.id} type="button" className={`fg-tile st-${it.status}`} onClick={() => setFocus(it.id)} aria-label={`${it.title}, ${STATUS_LABEL[it.status]}${it.publishAt ? `, ${ddmm(it.publishAt)}` : ""}`}>
        {art ? <img src={art} alt="" draggable={false} /> : isPauta(it) ? (
          <span className="fg-text gl-pauta-tile"><small className="gl-pauta-fmt">{it.version?.script?.[0]?.texto.split(" · ")[0] ?? "Pauta"}</small><b>{it.title}</b>{it.version?.script?.find((x) => x.nome === "Objetivo") && <small>{it.version.script.find((x) => x.nome === "Objetivo")!.texto}</small>}</span>
        ) : <span className="fg-text" style={{ background: "linear-gradient(160deg, var(--env-like), #2b2540)" }}><Icon name={KIND_ICON[it.kind]} /><small>{it.title}</small></span>}
        {it.version && it.version.assets.length > 1 && <span className="fg-multi" aria-hidden="true"><Icon name="carousel" size="sm" /></span>}
        {it.kind === "video" && <span className="fg-multi" aria-hidden="true"><Icon name="play" size="sm" /></span>}
        <span className="fg-badge"><Badge tone={LIKE_STATUS_TONE[it.status]} dot>{STATUS_LABEL[it.status]}</Badge></span>
        {it.publishAt && <span className="fg-date tnum">{ddmm(it.publishAt)} · {hhmm(it.publishAt)}</span>}
      </button>
    );
  };

  // Calendário: meses que têm posts; começa no primeiro mês com algo da lista.
  const months = [...new Set(list.filter((i) => i.publishAt).map((i) => dayKey(i.publishAt!).slice(0, 7)))].sort();
  const curMonth = month && months.includes(month) ? month : months[0] ?? null;
  const calendar = () => {
    if (!curMonth) return <div className="gl-state e-glass"><Icon name="calendar" size="lg" /><b>Nenhum post com data</b></div>;
    const [y, m] = curMonth.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const off = (first.getDay() + 6) % 7;
    const days = new Date(y, m, 0).getDate();
    const cells = Array.from({ length: Math.ceil((off + days) / 7) * 7 }, (_, i) => new Date(y, m - 1, i - off + 1));
    const byDay = new Map<string, GItem[]>();
    for (const it of list) if (it.publishAt) { const k = dayKey(it.publishAt); byDay.set(k, [...(byDay.get(k) ?? []), it]); }
    const idx = months.indexOf(curMonth);
    return (
      <div className="stack">
        <div className="e-row between" style={{ gap: 8 }}>
          <Button size="sm" variant="ghost" icon="chevLeft" disabled={idx <= 0} onClick={() => setMonth(months[idx - 1])}>Anterior</Button>
          <b>{((t) => t.charAt(0).toUpperCase() + t.slice(1))(first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }))}</b>
          <Button size="sm" variant="ghost" iconRight="chevRight" disabled={idx >= months.length - 1} onClick={() => setMonth(months[idx + 1])}>Próximo</Button>
        </div>
        <div className="gl-cal e-glass">
          {WEEK.map((w) => <span key={w} className="cal-wd">{w}</span>)}
          {cells.map((d) => {
            const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            const items = byDay.get(k) ?? [];
            return (
              <div key={k} className={`gl-cal-day${d.getMonth() !== m - 1 ? " out" : ""}`}>
                <b className="tnum">{d.getDate()}</b>
                {items.map((it) => { const art = artOf(it); return (
                  <button key={it.id} type="button" className={`gl-cal-post st-${it.status}`} onClick={() => setFocus(it.id)} title={`${it.title} · ${STATUS_LABEL[it.status]}`}>
                    {art ? <img src={art} alt="" /> : <span className="gl-cal-ic"><Icon name={KIND_ICON[it.kind]} size="sm" /></span>}
                    <span className="gl-cal-txt"><small className="tnum">{hhmm(it.publishAt!)}</small>{it.title}</span>
                    <i className={`gl-dot t-${LIKE_STATUS_TONE[it.status]}`} aria-hidden="true" />
                  </button>
                ); })}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const board = () => (
    <div className="gl-board">
      {BOARD.map((c) => { const items = all.filter(c.has); return (
        <section key={c.key} className={`gl-board-col e-glass t-${c.tone}`} aria-label={c.label}>
          <header><b>{c.label}</b><span className="e-caption tnum">{items.length}</span></header>
          {items.map((it) => { const art = artOf(it); return (
            <button key={it.id} type="button" className="gl-qcard" onClick={() => setFocus(it.id)}>
              {art ? <img src={art} alt="" /> : <span className="gl-cal-ic"><Icon name={isPauta(it) ? "edit" : KIND_ICON[it.kind]} size="sm" /></span>}
              <span style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{it.title}</b><span className="e-caption tnum">{kindLabel(it)}{it.publishAt ? ` · ${ddmm(it.publishAt)} às ${hhmm(it.publishAt)}` : ""}</span></span>
            </button>
          ); })}
          {!items.length && <span className="e-caption" style={{ textAlign: "center", padding: 8 }}>Nada aqui</span>}
        </section>
      ); })}
    </div>
  );

  const fi = focus ? list.findIndex((x) => x.id === focus) : -1;
  const fItem = focus ? all.find((x) => x.id === focus) ?? null : null;
  const fList = fi >= 0 ? list : all;
  const fIdx = fItem ? fList.findIndex((x) => x.id === fItem.id) : -1;

  return (
    <div className={`gl-page${mode !== "lista" ? " wide" : ""}`}>
      <header className="gl-head"><EchoLogo size={24} /><b>{v.brand}</b><span className="e-caption">Link válido até {new Date(v.expiresAt!).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</span></header>

      <section className="gl-summary e-glass">
        <div>{pautaLink && <span className="gl-eyebrow">Etapa 1 · aprovação da pauta</span>}
          <h1 className="e-h2" style={{ margin: 0 }}>{pending.length ? `${pending.length} ${noun(pending.length)} para avaliar` : "Tudo avaliado"}</h1>
          <p className="e-caption" style={{ margin: 0 }}>{done} de {all.length} já avaliados. {pautaLink ? "Aprove a ideia de cada post antes da produção: assim a equipe só produz o que você aprovou. A arte final vem depois." : "Toque num post para ver em tamanho grande, aprovar ou pedir ajustes."}</p></div>
        <div className="gl-progress" aria-hidden="true"><span style={{ width: `${all.length ? (done / all.length) * 100 : 0}%` }} /></div>
      </section>

      {identity}
      {!act && <Alert kind="info" title="Este link é só para visualizar" />}

      <div className="e-row between wrap" style={{ gap: 8 }}>
        <div className="e-row wrap" style={{ gap: 6 }}>
          <Chip pressed={scope === "pendentes"} count={pending.length} onClick={() => setScope("pendentes")}>Para avaliar</Chip>
          <Chip pressed={scope === "todos"} count={all.length} onClick={() => setScope("todos")}>Todos</Chip>
        </div>
        <Segmented value={mode} onChange={setMode} label="Visualização" items={[{ value: "grade", label: "Grade", icon: "grid" }, { value: "calendario", label: "Calendário", icon: "calendar" }, { value: "quadro", label: "Quadro", icon: "kanban" }, { value: "lista", label: "Lista", icon: "list" }]} />
      </div>

      {mode === "quadro" ? board() : list.length === 0 ? (
        <div className="gl-state e-glass"><Icon name="checkCircle" size="lg" /><b>Nada para avaliar agora</b>{all.length > 0 && <Button variant="secondary" onClick={() => setScope("todos")}>Ver todos ({all.length})</Button>}</div>
      ) : mode === "grade" ? (
        <div className="fg-grid gl-grid">{list.map(tile)}</div>
      ) : mode === "calendario" ? calendar() : (
        list.map((it) => (
          <article key={it.id} className="gl-item e-glass">
            <div className="e-row between wrap"><span><span className="e-caption">{kindLabel(it)}{it.publishAt ? ` · publicação ${ddmm(it.publishAt)} às ${hhmm(it.publishAt)}` : ""}</span><h2 className="e-h3" style={{ margin: 0 }}>{it.title}</h2></span><Badge tone={LIKE_STATUS_TONE[it.status]} dot>{STATUS_LABEL[it.status]}</Badge></div>
            {body(it)}
          </article>
        ))
      )}

      {fItem && (
        <div className="gl-focus" role="dialog" aria-modal="true" aria-label={fItem.title} onKeyDown={(e) => { if (e.key === "Escape") setFocus(null); if (e.key === "ArrowRight" && fIdx < fList.length - 1) setFocus(fList[fIdx + 1].id); if (e.key === "ArrowLeft" && fIdx > 0) setFocus(fList[fIdx - 1].id); }} tabIndex={-1} ref={(el) => el?.focus()}>
          <div className="gl-focus-panel e-glass">
            <header className="gl-focus-head">
              <Button size="sm" variant="ghost" icon="chevLeft" iconOnly aria-label="Anterior" disabled={fIdx <= 0} onClick={() => setFocus(fList[fIdx - 1].id)} />
              <span className="e-grow" style={{ minWidth: 0 }}>
                <span className="e-caption">{kindLabel(fItem)}{fItem.publishAt ? ` · ${ddmm(fItem.publishAt)} às ${hhmm(fItem.publishAt)}` : ""} · {fIdx + 1} de {fList.length}</span>
                <b className="e-ellipsis" style={{ display: "block" }}>{fItem.title}</b>
              </span>
              <Badge tone={LIKE_STATUS_TONE[fItem.status]} dot>{STATUS_LABEL[fItem.status]}</Badge>
              <Button size="sm" variant="ghost" icon="chevRight" iconOnly aria-label="Próximo" disabled={fIdx >= fList.length - 1} onClick={() => setFocus(fList[fIdx + 1].id)} />
              <Button size="sm" variant="ghost" icon="x" iconOnly aria-label="Fechar" onClick={() => setFocus(null)} />
            </header>
            <div className="gl-focus-body">{body(fItem, true)}</div>
          </div>
        </div>
      )}

      <Modal open={!!adjust} onClose={() => setAdjust(null)} title={adjust && all.some((x) => x.id === adjust.id && isPauta(x)) ? "Pedir ajustes na pauta" : "Pedir ajustes"} icon="refresh"
        footer={<><Button variant="ghost" onClick={() => setAdjust(null)}>Cancelar</Button><Button loading={busy} disabled={!adjust?.note.trim() && !adjust?.phrases.length} onClick={sendAdjust}>Enviar pedido</Button></>}>
        {adjust && <div className="stack">
          <div className="e-row wrap" style={{ gap: 6 }}>{(adjust && all.find((x) => x.id === adjust.id) && isPauta(all.find((x) => x.id === adjust.id)!) ? PAUTA_PHRASES : PHRASES).map((p) => <Chip key={p} pressed={adjust.phrases.includes(p)} onClick={() => setAdjust({ ...adjust, phrases: adjust.phrases.includes(p) ? adjust.phrases.filter((x) => x !== p) : [...adjust.phrases, p] })}>{p}</Chip>)}</div>
          <TextArea label="O que precisa mudar?" rows={3} value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} />
        </div>}
      </Modal>
    </div>
  );
}
