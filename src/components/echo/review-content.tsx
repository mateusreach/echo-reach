// ---------------------------------------------------------------------------
// Echo · Conteúdo da avaliação
// O que vai ser avaliado viaja junto com a tarefa: arquivos (imagens aparecem
// abertas), links (Drive, Canva, Figma…) e o texto (legenda, roteiro, copy).
// ---------------------------------------------------------------------------
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "./primitives";
import { TextArea } from "./controls";
import { Icon } from "./icon";
import { isDemoMode } from "@/lib/home-data";

export type Attachment = { name: string; url: string };
export type ReviewContent = { attachments: Attachment[]; text: string };

const isImage = (url: string) => /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(url) || /image%2F|blob:/i.test(url);
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const linkName = (url: string) => {
  const h = hostOf(url);
  if (h.includes("canva")) return "Canva";
  if (h.includes("figma")) return "Figma";
  if (h.includes("drive.google") || h.includes("docs.google")) return "Google Drive";
  if (h.includes("dropbox")) return "Dropbox";
  return h;
};

/** Montar o conteúdo ao enviar para avaliação. */
export function ReviewContentEditor({ taskId, value, onChange }: { taskId: string; value: ReviewContent; onChange: (v: ReviewContent) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const add = (a: Attachment[]) => onChange({ ...value, attachments: [...value.attachments, ...a] });
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      if (isDemoMode()) add([...files].map((f) => ({ name: f.name, url: URL.createObjectURL(f) })));
      else {
        const { uploadFile } = await import("@/lib/storage");
        const { optimizeImage } = await import("@/lib/image-optimize");
        const out: Attachment[] = [];
        for (const f of [...files]) {
          const file = f.type.startsWith("image/") ? await optimizeImage(f, { maxSide: 2400, maxBytes: 4 * 1024 * 1024 }) : f;
          out.push({ name: f.name, url: (await uploadFile(file, `tasks/${taskId}/avaliacao`)).url });
        }
        add(out);
      }
    } catch (e) { toast.error(e instanceof Error && e.message ? e.message : "Não foi possível enviar o arquivo."); } finally { setBusy(false); }
  };
  const addLink = () => {
    const url = link.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { toast.error("Cole um link completo (começando com https://)."); return; }
    add([{ name: linkName(url), url }]); setLink("");
  };
  return (
    <div className="rc-editor">
      <span className="e-field-label">Conteúdo para avaliar</span>
      {value.attachments.length > 0 && <div className="rc-list">{value.attachments.map((a, i) => (
        <span key={a.url + i} className="rc-chip">
          {isImage(a.url) ? <img src={a.url} alt="" /> : <Icon name="paperclip" size="sm" />}
          <span className="e-ellipsis">{a.name}</span>
          <button type="button" aria-label={`Remover ${a.name}`} onClick={() => onChange({ ...value, attachments: value.attachments.filter((_, j) => j !== i) })}><Icon name="x" size="sm" /></button>
        </span>
      ))}</div>}
      <div className="rc-add">
        <Button size="sm" variant="secondary" icon="upload" loading={busy} onClick={() => input.current?.click()}>Enviar arquivos</Button>
        <div className="e-input rc-link"><Icon name="link" size="sm" /><input placeholder="Ou cole um link (Drive, Canva, Figma…)" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }} aria-label="Link do material" /></div>
        <Button size="sm" variant="ghost" disabled={!link.trim()} onClick={addLink}>Adicionar</Button>
        <input ref={input} type="file" multiple hidden accept="image/*,video/*,application/pdf" onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
      </div>
      <TextArea label="Texto (legenda, roteiro, copy)" optional rows={4} value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} />
    </div>
  );
}

/** Ver o conteúdo: imagens abertas, links e o texto. */
export function ReviewContentView({ attachments, text, empty = "A equipe não anexou o material. Peça o conteúdo antes de avaliar." }: { attachments?: Attachment[] | null; text?: string | null; empty?: string }) {
  const list = attachments ?? [];
  const images = list.filter((a) => isImage(a.url));
  const others = list.filter((a) => !isImage(a.url));
  if (!list.length && !text?.trim()) return <div className="rc-empty"><Icon name="image" /><span>{empty}</span></div>;
  return (
    <div className="rc-view">
      {images.length > 0 && <div className={`rc-gallery${images.length === 1 ? " one" : ""}`}>{images.map((a, i) => <a key={a.url + i} href={a.url} target="_blank" rel="noreferrer" title={`Abrir ${a.name}`}><img src={a.url} alt={a.name} loading="lazy" /></a>)}</div>}
      {others.length > 0 && <div className="rc-list">{others.map((a, i) => <a key={a.url + i} className="rc-chip link" href={a.url} target="_blank" rel="noreferrer"><Icon name={/\.(pdf)(\?|$)/i.test(a.url) ? "file" : "link"} size="sm" /><span className="e-ellipsis">{a.name}</span><Icon name="arrowRight" size="sm" /></a>)}</div>}
      {text?.trim() && <div className="rc-text"><span className="e-label">Texto</span><p>{text}</p></div>}
    </div>
  );
}
