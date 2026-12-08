import { RequestInbox } from "@/components/echo/request-inbox";
import { MyPanel } from "@/components/echo/my-panel";
import { DayBoard } from "@/components/echo/day-board";
import { RoutineToday } from "@/components/echo/routine-today";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, ClientLogo, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Icon } from "@/components/echo/icon";
import { Panel, StatTile } from "@/components/echo/blocks";
import { stagger } from "@/components/echo/motion";
import { TaskDrawer } from "@/components/echo/task-drawer";
import { RISK_LABELS, toISO, today, type RiskLevel } from "@/lib/workspace-data";
import { DONE, daysSince, isLateTask, listOpsFronts, listOpsTasks, myName, remindClient, type OpsTask, taskContext } from "@/lib/ops-data";
import { loadAgencySettings } from "@/lib/settings-data";
import { listPostsWithAcks } from "@/lib/agency-page-data";

export const Route = createFileRoute("/workspace/")({
  head: () => ({ meta: [{ title: "Hoje · Workspace · Echo" }, { name: "description", content: "O quadro do dia da equipe: entregas, ajustes, demandas offline e o que cada pessoa faz hoje." }] }),
  component: Overview,
});

const RISK_TONE: Record<RiskLevel, "late" | "adjust" | "review" | "done"> = { red: "late", orange: "adjust", yellow: "review", green: "done" };
const ddmm = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");

function Overview() {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => setReady(true), []);
  const tasks = useQuery({ queryKey: ["ops-tasks"], queryFn: listOpsTasks, enabled: ready });
  const fronts = useQuery({ queryKey: ["ops-fronts"], queryFn: listOpsFronts, enabled: ready });
  const me = useQuery({ queryKey: ["ops-me"], queryFn: myName, enabled: ready, staleTime: Infinity });
  const settings = useQuery({ queryKey: ["agency-settings"], queryFn: loadAgencySettings, enabled: ready, staleTime: 60_000 });
  const posts = useQuery({ queryKey: ["agency-posts-acks"], queryFn: listPostsWithAcks, enabled: ready, staleTime: 60_000, retry: 0 });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["ops-tasks"] }); qc.invalidateQueries({ queryKey: ["ops-fronts"] }); };
  useEffect(() => { if (root.current && tasks.data) stagger(root.current.querySelectorAll(".now-panel, .stat-tile"), { y: 10, dur: 420 }, 35); }, [!!tasks.data]);

  if (!ready || tasks.isLoading || fronts.isLoading) return <div className="stack-lg" aria-busy="true"><div className="stat-row">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={96} r={20} />)}</div><div className="grid-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={260} r={24} />)}</div></div>;
  if (tasks.isError || fronts.isError) return <div className="e-glass" style={{ borderRadius: "var(--r-2xl)" }}><EmptyState kind="error" title="Não foi possível carregar a operação" actions={<Button variant="secondary" icon="refresh" onClick={refresh}>Tentar novamente</Button>} /></div>;

  const all = (tasks.data ?? []).filter((t) => t.status !== DONE);
  const todayISO = toISO(today());
  const mine = all.filter((t) => t.owner === me.data && t.due && t.due <= todayISO).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  const late = all.filter(isLateTask).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  const review = all.filter((t) => t.status === "Avaliação interna" || t.status === "Avaliação externa");
  const unassigned = all.filter((t) => !t.owner);
  const dueToday = all.filter((t) => t.due === todayISO);
  const soonLimit = toISO(new Date(today().getTime() + 3 * 86400000));
  const dueSoon = all.filter((t) => !!t.due && t.due > todayISO && t.due <= soonLimit);
  const threshold = settings.data?.like_defaults.decisionDays ?? 2;
  const waiting = all.filter((t) => t.status === "Avaliação externa" && daysSince(t.since) >= threshold).sort((a, b) => daysSince(b.since) - daysSince(a.since));
  const attention = (fronts.data ?? []).filter((f) => f.level === "red" || f.level === "orange");
  const task = (tasks.data ?? []).find((t) => t.id === open) ?? null;

  const row = (t: OpsTask, extra?: React.ReactNode) => (
    <div key={t.id} className="ops-row" role="button" tabIndex={0} onClick={() => setOpen(t.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(t.id); }}>
      <ClientLogo name={t.brand.name} size="sm" />
      <span className="e-grow" style={{ minWidth: 0 }}>
        <b className="e-ellipsis" style={{ display: "block" }}>{t.title}</b>
        <span className="e-caption e-ellipsis" style={{ display: "block" }}>{t.brand.name}{taskContext(t) ? ` · ${taskContext(t)}` : ""}{t.owner ? ` · ${t.owner}` : " · sem responsável"}</span>
      </span>
      {extra}
    </div>
  );
  const internal = review.filter((t) => t.status === "Avaliação interna").sort((a, b) => (b.reviewPriority ?? 0) - (a.reviewPriority ?? 0) || a.since.localeCompare(b.since));

  return (
    <div className="stack-lg" ref={root}>
      <RequestInbox />

      <TeamAlerts items={[
        { tone: "danger", icon: "alert", n: late.length, label: late.length === 1 ? "tarefa atrasada na equipe" : "tarefas atrasadas na equipe", hint: late.length ? [...new Set(late.map((t) => t.owner ?? "sem responsável"))].slice(0, 3).join(", ") : "nenhuma", to: "/workspace/demandas" },
        { tone: "warn", icon: "clock", n: dueToday.length, label: dueToday.length === 1 ? "vence hoje" : "vencem hoje", hint: dueToday.length ? `${new Set(dueToday.map((t) => t.brand.name)).size} clientes` : "nada vencendo hoje", to: "/workspace/demandas" },
        { tone: "warn", icon: "calendar", n: dueSoon.length, label: "vencem nos próximos 3 dias", hint: "para a equipe se organizar", to: "/workspace/agenda" },
        { tone: "like", icon: "heart", n: waiting.length, label: `com o cliente há ${threshold}+ dias`, hint: "lembre o cliente", to: "/workspace/avaliacoes" },
        { tone: "warn", icon: "alert" as const, n: unassigned.length, label: "sem responsável", hint: "atribua para não se perderem", to: "/workspace/demandas" },
        { tone: "danger", icon: "flag", n: attention.length, label: attention.length === 1 ? "frente sem cobertura" : "frentes sem cobertura", hint: attention.slice(0, 2).map((f) => f.brand.name).join(", ") || "todas cobertas", to: "/workspace/controle" },
      ]} posts={(posts.data ?? []).filter((p) => !p.mine).slice(0, 3)} />

      <RoutineToday />

      <DayBoard />

      <div className="grid-2">
        <Panel title="Para avaliar · qualquer pessoa da equipe" icon="eye" count={internal.length} tone="var(--review)" action={<Link to="/workspace/avaliacoes" className="e-link" style={{ fontSize: 13 }}>Avaliações <Icon name="arrowRight" size="sm" /></Link>}>
          {internal.length ? <div className="now-list">{internal.slice(0, 8).map((t) => row(t, (
            <span className="e-row" style={{ gap: 6 }} onClick={(e) => e.stopPropagation()}>
              {t.reviewAt && <Badge tone="glass">{new Date(t.reviewAt).toLocaleString("pt-BR", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</Badge>}
              <Link to="/workspace/avaliacoes" search={{ avaliar: t.id } as never} className="e-btn secondary sm"><Icon name="eye" size="sm" /> Avaliar</Link>
            </span>
          )))}{internal.length > 8 && <span className="e-caption" style={{ padding: "4px 8px" }}>+{internal.length - 8} na fila</span>}</div> : <EmptyState compact icon="eye" title="Nada esperando avaliação interna" />}
        </Panel>
        <Panel title="Aguardando o cliente" icon="heart" count={waiting.length} tone="var(--env-like)">
          {waiting.length ? <div className="now-list">{waiting.slice(0, 8).map((t) => row(t, (
            <span className="e-row" style={{ gap: 6 }} onClick={(e) => e.stopPropagation()}>
              <Badge tone="glass">há {daysSince(t.since)}d</Badge>
              <Button size="sm" variant={t.remindedAt ? "ghost" : "secondary"} icon={t.remindedAt ? "check" : "bell"} disabled={!!t.remindedAt} onClick={async () => { try { await remindClient(t); toast.success("Notificação registrada no Like", { description: `${t.brand.name} · ${t.title}` }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível lembrar o cliente."); } }}>{t.remindedAt ? "Lembrado" : "Lembrar"}</Button>
            </span>
          )))}</div> : <EmptyState compact icon="heart" title={`Nada com o cliente há ${threshold} dias ou mais`} />}
        </Panel>
        {attention.length > 0 && <Panel title="Clientes que precisam de atenção" icon="flag" count={attention.length} tone="var(--danger)" action={<Link to="/workspace/controle" className="e-link" style={{ fontSize: 13 }}>Controle <Icon name="arrowRight" size="sm" /></Link>}>
          <div className="now-list">{attention.slice(0, 8).map((f) => (
            <Link key={f.front.id} to="/workspace/controle" className="ops-row">
              <ClientLogo name={f.brand.name} logoUrl={f.brand.logo_url} size="sm" />
              <span className="e-grow" style={{ minWidth: 0 }}><b className="e-ellipsis" style={{ display: "block" }}>{f.brand.name} · {f.front.name}</b><span className="e-caption">{f.front.approved_until ? `aprovado até ${ddmm(f.front.approved_until)}` : "sem aprovação"} · antecedência {f.front.lead_days}d</span></span>
              <Badge tone={RISK_TONE[f.level]} dot>{RISK_LABELS[f.level]}</Badge>
            </Link>
          ))}</div>
        </Panel>}
        <MyPanel page="workspace" />
      </div>
      <TaskDrawer task={task} onClose={() => setOpen(null)} onChanged={refresh} />
    </div>
  );
}

/** Avisos da equipe no topo do Workspace: o que está atrasado, vence agora, está parado e os comunicados não lidos. */
function TeamAlerts({ items, posts }: { items: { tone: "danger" | "warn" | "like"; icon: "alert" | "clock" | "calendar" | "heart" | "flag"; n: number; label: string; hint: string; to: string }[]; posts: { id: string; title: string; kind: string; pinned: boolean }[] }) {
  return (
    <section className="team-alerts" aria-label="Avisos da equipe">
      {items.map((a) => (
        <Link key={a.label} to={a.to as never} className={`ta-card t-${a.tone}${a.n ? "" : " zero"}`}>
          <Icon name={a.icon} size="sm" />
          <span><b className="tnum">{a.n}</b> {a.label}<small>{a.hint}</small></span>
        </Link>
      ))}
      {posts.length > 0 && (
        <Link to={"/agencia/comunicacao" as never} className="ta-card t-info">
          <Icon name="megaphone" size="sm" />
          <span><b className="tnum">{posts.length}</b> {posts.length === 1 ? "comunicado para ler" : "comunicados para ler"}<small>{posts.map((p) => p.title).join(" · ")}</small></span>
        </Link>
      )}
    </section>
  );
}
