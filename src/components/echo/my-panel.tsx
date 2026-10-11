// ---------------------------------------------------------------------------
// Echo · Meu Painel
// Atalhos e lembretes que a pessoa monta: links (comercial, agenda, documentos,
// materiais do dia a dia), textos e imagens, cada um nas páginas escolhidas.
// ---------------------------------------------------------------------------
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel } from "./blocks";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
import { Chip, Field, Segmented, TextArea } from "./controls";
import { Drawer, Modal } from "./overlays";
import { Icon, type IconName } from "./icon";
import { ImagePick } from "./image-pick";
import { useAccess } from "./session";
import { deletePanelBlock, listPanel, PANEL_PAGES, reorderPanel, savePanelBlock, type PanelBlock, type PanelInput, type PanelKind, type PanelPage } from "@/lib/my-panel-data";

const KIND_ICON: Record<PanelKind, IconName> = { link: "link", texto: "fileText", imagem: "image" };
const SUGGESTIONS: { title: string; body: string }[] = [
  { title: "Comercial", body: "Propostas, tabela de preços e contratos" },
  { title: "Agenda", body: "Agenda da equipe" },
  { title: "Documentos", body: "Pasta de documentos" },
  { title: "Materiais úteis", body: "Referências e modelos do dia a dia" },
];
const EMPTY: PanelInput = { scope: "pessoal", kind: "link", title: "", body: null, url: null, imageUrl: null, pages: ["inicio"] };
const external = (url: string) => /^(https?:|mailto:)/i.test(url);

function BlockView({ b }: { b: PanelBlock }) {
  const head = <span className="mp-head"><Icon name={KIND_ICON[b.kind]} size="sm" /><b>{b.title}</b>{b.scope === "equipe" && <Badge tone="glass">Equipe</Badge>}</span>;
  const inner = <>
    {b.kind === "imagem" && b.imageUrl && <img className="mp-img" src={b.imageUrl} alt={b.title} loading="lazy" />}
    {head}
    {b.body && <span className="mp-body">{b.body}</span>}
    {b.kind === "link" && b.url && <span className="mp-url"><Icon name="arrowUpRight" size="sm" />{b.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>}
  </>;
  if (b.url) return <a className={`mp-block e-glass k-${b.kind}`} href={b.url} {...(external(b.url) ? { target: "_blank", rel: "noreferrer" } : {})}>{inner}</a>;
  return <div className={`mp-block e-glass k-${b.kind}`}>{inner}</div>;
}

/** Mostra os blocos desta página. No Início aparece sempre (com convite a criar); nas outras, só se houver bloco. */
/** `compact`: coluna lateral, mostra os primeiros blocos e recolhe o resto. */
export function MyPanel({ page, compact }: { page: PanelPage; compact?: boolean }) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => setReady(true), []);
  const q = useQuery({ queryKey: ["my-panel"], queryFn: listPanel, enabled: ready, staleTime: 60_000 });
  const blocks = (q.data ?? []).filter((b) => b.pages.includes(page));
  if (page !== "inicio" && !blocks.length) return null;
  return (
    <>
      <Panel title="Meu Painel" icon="grid" count={blocks.length || undefined}
        action={compact ? <Button size="sm" variant="ghost" icon="sliders" aria-label="Personalizar Meu Painel" title="Personalizar" onClick={() => setOpen(true)} /> : <Button size="sm" variant="ghost" icon="sliders" onClick={() => setOpen(true)}>Personalizar</Button>}>
        {!ready || q.isLoading ? <Skeleton h={90} r={16} /> : q.isError ? (
          <EmptyState compact kind="error" title="Não foi possível carregar o seu painel" actions={<Button size="sm" variant="secondary" icon="refresh" onClick={() => q.refetch()}>Tentar de novo</Button>} />
        ) : blocks.length === 0 ? (
          <EmptyState compact icon="grid" title="Monte o seu painel" text="Guarde aqui os links do dia a dia (comercial, agenda, documentos, materiais), textos e imagens."
            actions={<Button size="sm" icon="plus" onClick={() => setOpen(true)}>Adicionar bloco</Button>} />
        ) : (
          <>
            <div className={`mp-grid${compact ? " compact" : ""}`}>{(compact && !all ? blocks.slice(0, 4) : blocks).map((b) => <BlockView key={b.id} b={b} />)}</div>
            {compact && blocks.length > 4 && <button type="button" className="plan-toggle" aria-expanded={all} onClick={() => setAll(!all)}><Icon name={all ? "chevUp" : "chevDown"} size="sm" /> {all ? "Recolher" : `Ver todos (${blocks.length})`}</button>}
          </>
        )}
      </Panel>
      <PanelManager open={open} onClose={() => setOpen(false)} blocks={q.data ?? []} />
    </>
  );
}

function PanelManager({ open, onClose, blocks }: { open: boolean; onClose: () => void; blocks: PanelBlock[] }) {
  const qc = useQueryClient();
  const { session, isTeam } = useAccess();
  const isAdmin = !!session?.isAdmin;
  const canEdit = (b: PanelBlock) => b.mine || (b.scope === "equipe" && isAdmin);
  const [edit, setEdit] = useState<PanelInput | null>(null);
  const [removing, setRemoving] = useState<PanelBlock | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["my-panel"] });
  useEffect(() => { if (!open) setEdit(null); }, [open]);

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      await savePanelBlock(edit, blocks.length + 1);
      toast.success(edit.id ? "Bloco atualizado" : "Bloco adicionado", { description: edit.title });
      setEdit(null); refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  const move = async (i: number, to: number) => {
    const mine = blocks.filter(canEdit);
    if (to < 0 || to >= mine.length) return;
    const ids = mine.map((b) => b.id); const [x] = ids.splice(i, 1); ids.splice(to, 0, x);
    try { await reorderPanel(ids); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível reordenar."); }
  };
  const togglePage = (p: PanelPage) => setEdit((x) => x && ({ ...x, pages: x.pages.includes(p) ? x.pages.filter((y) => y !== p) : [...x.pages, p] }));
  const editable = blocks.filter(canEdit);
  const others = blocks.filter((b) => !canEdit(b));

  return (
    <>
      <Drawer open={open} onClose={() => !busy && onClose()} eyebrow="Página inicial" title={edit ? (edit.id ? "Editar bloco" : "Novo bloco") : "Meu Painel"}
        footer={edit ? <><Button variant="ghost" disabled={busy} onClick={() => setEdit(null)}>Voltar</Button><Button icon="check" loading={busy} onClick={save}>Salvar bloco</Button></>
          : <><Button variant="ghost" onClick={onClose}>Fechar</Button><Button icon="plus" onClick={() => setEdit({ ...EMPTY })}>Novo bloco</Button></>}>
        {edit ? (
          <>
            <div className="e-field">
              <span className="e-field-label">Tipo</span>
              <Segmented<PanelKind> label="Tipo de bloco" value={edit.kind} onChange={(kind) => setEdit((x) => x && ({ ...x, kind }))}
                items={[{ value: "link", label: "Link", icon: "link" }, { value: "texto", label: "Texto", icon: "fileText" }, { value: "imagem", label: "Imagem", icon: "image" }]} />
            </div>
            <Field label="Título" value={edit.title} autoFocus maxLength={120} placeholder={edit.kind === "link" ? "Ex.: Comercial" : edit.kind === "texto" ? "Ex.: Lembrete do dia" : "Ex.: Moodboard da semana"} onChange={(e) => setEdit((x) => x && ({ ...x, title: e.target.value }))} />
            {edit.kind === "link" && <Field label="Link" type="url" value={edit.url ?? ""} placeholder="https://…" help="Abre numa nova aba. Endereços do próprio Echo podem começar com /." onChange={(e) => setEdit((x) => x && ({ ...x, url: e.target.value }))} />}
            {edit.kind === "imagem" && <ImagePick label="Imagem" value={edit.imageUrl} wide folder="meu-painel" hint="JPG, PNG ou WebP. Fotos grandes são ajustadas automaticamente." onChange={(v) => setEdit((x) => x && ({ ...x, imageUrl: v }))} />}
            {edit.kind === "imagem" && <Field label="Link ao clicar" optional type="url" value={edit.url ?? ""} placeholder="https://…" onChange={(e) => setEdit((x) => x && ({ ...x, url: e.target.value }))} />}
            <TextArea label={edit.kind === "texto" ? "Texto" : "Descrição"} optional={edit.kind !== "texto"} max={4000} value={edit.body ?? ""} onChange={(e) => setEdit((x) => x && ({ ...x, body: e.target.value }))} />
            <div className="e-field">
              <span className="e-field-label">Onde aparece</span>
              <div className="e-row wrap" style={{ gap: 6 }}>{PANEL_PAGES.filter((p) => isTeam || ["inicio", "brand", "espaco360"].includes(p.value)).map((p) => <Chip key={p.value} pressed={edit.pages.includes(p.value)} onClick={() => togglePage(p.value)}>{p.label}</Chip>)}</div>
              {!edit.pages.length && <span className="e-help error">Escolha ao menos uma página.</span>}
            </div>
            {isTeam && <div className="e-field">
              <span className="e-field-label">Quem vê</span>
              <Segmented label="Quem vê" value={edit.scope} onChange={(scope) => setEdit((x) => x && ({ ...x, scope }))} items={[{ value: "pessoal", label: "Só eu" }, { value: "equipe", label: "Toda a equipe" }]} />
              <span className="e-help">{edit.scope === "equipe" ? "Aparece para toda a equipe da agência. Só você e administradores editam." : "Só você vê este bloco."}</span>
            </div>}
          </>
        ) : (
          <>
            {editable.length === 0 && (
              <div className="stack" style={{ gap: 8 }}>
                <span className="e-small">Comece com um destes atalhos e cole o link:</span>
                <div className="e-row wrap" style={{ gap: 6 }}>{SUGGESTIONS.map((s) => <Chip key={s.title} icon="plus" onClick={() => setEdit({ ...EMPTY, title: s.title, body: s.body })}>{s.title}</Chip>)}</div>
              </div>
            )}
            <ol className="mp-list">
              {editable.map((b, i) => (
                <li key={b.id}>
                  <Icon name={KIND_ICON[b.kind]} />
                  <span className="e-grow" style={{ minWidth: 0 }}>
                    <b className="e-ellipsis" style={{ display: "block" }}>{b.title}</b>
                    <span className="e-caption">{b.scope === "equipe" ? "Equipe" : "Só eu"} · {b.pages.map((p) => PANEL_PAGES.find((x) => x.value === p)?.label).join(", ")}</span>
                  </span>
                  <Button size="sm" variant="ghost" icon="chevUp" aria-label="Subir" disabled={i === 0} onClick={() => move(i, i - 1)} />
                  <Button size="sm" variant="ghost" icon="chevDown" aria-label="Descer" disabled={i === editable.length - 1} onClick={() => move(i, i + 1)} />
                  <Button size="sm" variant="ghost" icon="edit" aria-label={`Editar ${b.title}`} onClick={() => setEdit({ id: b.id, scope: b.scope, kind: b.kind, title: b.title, body: b.body, url: b.url, imageUrl: b.imageUrl, pages: b.pages })} />
                  <Button size="sm" variant="ghost" icon="trash" aria-label={`Apagar ${b.title}`} onClick={() => setRemoving(b)} />
                </li>
              ))}
            </ol>
            {others.length > 0 && <p className="e-caption" style={{ margin: 0 }}>Também aparecem para você {others.length} bloco(s) da equipe criados por outras pessoas.</p>}
          </>
        )}
      </Drawer>
      <Modal open={!!removing} onClose={() => setRemoving(null)} icon="trash" tone="danger" title="Apagar este bloco?" sub={removing?.title}
        footer={<><Button variant="secondary" onClick={() => setRemoving(null)}>Manter</Button><Button variant="danger" onClick={async () => {
          if (!removing) return;
          try { await deletePanelBlock(removing.id); toast.success("Bloco apagado"); setRemoving(null); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível apagar."); }
        }}>Apagar</Button></>}>
        <p className="e-small" style={{ margin: 0 }}>{removing?.scope === "equipe" ? "Ele some do painel de toda a equipe." : "Ele some do seu painel."}</p>
      </Modal>
    </>
  );
}
