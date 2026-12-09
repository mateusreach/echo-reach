import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Field, LineTabs, Select, TextArea } from "@/components/echo/controls";
import { Modal } from "@/components/echo/overlays";
import { Icon } from "@/components/echo/icon";
import { useAccess } from "@/components/echo/session";
import { useReviewRights } from "@/components/echo/review-agenda";
import { listOpsTasks, myName } from "@/lib/ops-data";
import { listDirectionRequests, requestDirection, STATUS_LABEL, updateDirectionRequest, URGENCIES, type DirectionRequest, type Urgency } from "@/lib/direction-data";

export const Route = createFileRoute("/workspace/direcao")({
  head: () => ({ meta: [{ title: "Direção estratégica · Workspace · Echo" }, { name: "description", content: "Peça uma conversa com a direção para definir um caminho criativo ou estratégico." }] }),
  component: Direction,
});

/**
 * Direção estratégica: quando a equipe precisa de uma direção para criar algo, pede uma conversa.
 * Só a solicitação (assunto, contexto, cliente e urgência): a direção combina o momento e responde aqui.
 */
type Tab = "abertas" | "encerradas";
const since = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? "hoje" : d === 1 ? "ontem" : `há ${d} dias`;
};

function Direction() {
  const qc = useQueryClient();
  const { session } = useAccess();
  const rights = useReviewRights();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const list = useQuery({ queryKey: ["direction-requests"], queryFn: listDirectionRequests, enabled: ready, refetchInterval: 60_000 });
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const me = useQuery({ queryKey: ["ops-me"], queryFn: myName, enabled: ready, staleTime: Infinity });
  const [tab, setTab] = useState<Tab>("abertas");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [brand, setBrand] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("semana");
  const [busy, setBusy] = useState(false);
  const [answering, setAnswering] = useState<DirectionRequest | null>(null);
  const [reply, setReply] = useState("");
  const brands = useMemo(() => [...new Map((tasks.data ?? []).map((t) => [t.brand.id, t.brand])).values()].sort((a, b) => a.name.localeCompare(b.name)), [tasks.data]);
  const brandName = (id: string | null) => brands.find((b) => b.id === id)?.name ?? null;
  const refresh = () => qc.invalidateQueries({ queryKey: ["direction-requests"] });

  if (!ready || list.isLoading) return <div className="stack-lg"><Skeleton h={180} r={22} /><Skeleton h={240} r={22} /></div>;
  if (list.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar as solicitações" actions={<Button variant="secondary" icon="refresh" onClick={() => list.refetch()}>Tentar novamente</Button>} /></div>;

  const director = rights.isDirector;
  const mine = (r: DirectionRequest) => (!!session?.userId && r.requesterId === session.userId) || (!!me.data && r.requester === me.data);
  const visible = (list.data ?? []).filter((r) => director || mine(r));
  const open = visible.filter((r) => r.status === "solicitada" || r.status === "combinada")
    .sort((a, b) => URGENCIES.findIndex((u) => u.value === b.urgency) - URGENCIES.findIndex((u) => u.value === a.urgency) || a.createdAt.localeCompare(b.createdAt));
  const closed = visible.filter((r) => r.status === "resolvida" || r.status === "cancelada");
  const shown = tab === "abertas" ? open : closed;

  const submit = async () => {
    setBusy(true);
    try {
      await requestDirection({ title, description: desc, brandId: brand || null, urgency, requester: me.data ?? session?.name ?? null });
      toast.success("Solicitação enviada para a direção", { description: "A direção combina o momento com você e responde aqui." });
      setTitle(""); setDesc(""); setBrand(""); setUrgency("semana"); setTab("abertas"); void refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível enviar."); } finally { setBusy(false); }
  };
  const set = async (r: DirectionRequest, patch: Parameters<typeof updateDirectionRequest>[1], msg: string) => {
    try { await updateDirectionRequest(r.id, patch); toast.success(msg, { description: r.title }); void refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível atualizar."); }
  };

  return (
    <div className="stack-lg">
      <section className="dr-ask e-glass" aria-label="Pedir uma conversa com a direção">
        <header className="e-row" style={{ gap: 10 }}>
          <span className="now-ic"><Icon name="compass" size="sm" /></span>
          <span className="e-grow"><h2 className="e-h3" style={{ margin: 0 }}>Direção estratégica</h2>
            <span className="e-caption">Precisa de uma direção para criar alguma coisa? Peça uma conversa. Não precisa escolher horário: a direção combina com você.</span></span>
        </header>
        <div className="dr-form">
          <Field label="Assunto" placeholder="Ex.: conceito da campanha de dezembro" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
          <Select label="Cliente" value={brand} onChange={setBrand} placeholder="Nenhum cliente específico" searchable options={[{ value: "", label: "Nenhum cliente específico" }, ...brands.map((b) => ({ value: b.id, label: b.name }))]} />
          <div className="dr-wide"><TextArea label="O que você precisa discutir" optional rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} help="Contexto, dúvida ou caminhos que você está considerando." /></div>
          <div className="e-field dr-wide">
            <span className="e-field-label">Urgência</span>
            <div className="ra-chips" role="radiogroup" aria-label="Urgência">
              {URGENCIES.map((u) => <button key={u.value} type="button" role="radio" aria-checked={urgency === u.value} className={`ra-day ra-alt${urgency === u.value ? " on" : ""}`} onClick={() => setUrgency(u.value)}>{u.label}</button>)}
            </div>
          </div>
        </div>
        <div className="e-row" style={{ justifyContent: "flex-end" }}><Button icon="send" loading={busy} disabled={title.trim().length < 3} onClick={submit}>Solicitar conversa</Button></div>
      </section>

      <div className="stack">
        <LineTabs<Tab> value={tab} onChange={setTab} items={[
          { value: "abertas", label: director ? "Pedidos da equipe" : "Minhas solicitações", icon: "inbox", count: open.length },
          { value: "encerradas", label: "Resolvidas", icon: "checkCircle" },
        ]} />
        {shown.length === 0 ? <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState icon={tab === "abertas" ? "compass" : "checkCircle"} title={tab === "abertas" ? "Nenhum pedido aberto" : "Nada resolvido ainda"} text={tab === "abertas" && !director ? "Quando você pedir uma conversa, ela aparece aqui com a resposta da direção." : undefined} /></div> : shown.map((r) => {
          const u = URGENCIES.find((x) => x.value === r.urgency) ?? URGENCIES[1];
          const b = brandName(r.brandId);
          return (
            <article key={r.id} className={`dr-item e-glass${r.urgency === "urgente" && r.status === "solicitada" ? " hot" : ""}`}>
              <div className="e-row" style={{ gap: 10, alignItems: "flex-start" }}>
                {b ? <ClientLogo name={b} size="sm" /> : <span className="now-ic"><Icon name="compass" size="sm" /></span>}
                <span className="e-grow" style={{ minWidth: 0 }}>
                  <b style={{ display: "block" }}>{r.title}</b>
                  <span className="e-caption">{director ? `${r.requester ?? "Equipe"} · ` : ""}{b ? `${b} · ` : ""}pedido {since(r.createdAt)}</span>
                </span>
                <Badge tone={u.tone}>{u.label}</Badge>
                <Badge tone={r.status === "combinada" ? "review" : r.status === "resolvida" ? "done" : "glass"}>{STATUS_LABEL[r.status]}</Badge>
              </div>
              {r.description && <p className="e-small dr-desc">{r.description}</p>}
              {r.reply && <p className="e-small dr-reply"><Icon name="reply" size="sm" /> <span><b>Direção:</b> {r.reply}</span></p>}
              {(r.status === "solicitada" || r.status === "combinada") && (
                <div className="e-row wrap" style={{ gap: 6, justifyContent: "flex-end" }}>
                  {director && <Button size="sm" variant="secondary" icon="message" onClick={() => { setAnswering(r); setReply(r.reply ?? ""); }}>{r.status === "combinada" ? "Editar resposta" : "Combinar"}</Button>}
                  {director && <Button size="sm" icon="check" onClick={() => set(r, { status: "resolvida" }, "Marcado como resolvido")}>Resolvido</Button>}
                  {!director && mine(r) && r.status === "solicitada" && <Button size="sm" variant="ghost" icon="x" onClick={() => set(r, { status: "cancelada" }, "Solicitação cancelada")}>Cancelar pedido</Button>}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <Modal open={!!answering} onClose={() => setAnswering(null)} icon="message" title="Combinar com a equipe" sub={answering?.title}
        footer={<><Button variant="secondary" onClick={() => setAnswering(null)}>Voltar</Button><Button icon="check" onClick={async () => { const r = answering!; setAnswering(null); await set(r, { status: "combinada", reply }, "Resposta enviada"); }}>Enviar</Button></>}>
        <TextArea label="Resposta" rows={3} value={reply} onChange={(e) => setReply(e.target.value)} help="Ex.: vamos conversar quinta à tarde, traga as referências." />
      </Modal>
    </div>
  );
}
