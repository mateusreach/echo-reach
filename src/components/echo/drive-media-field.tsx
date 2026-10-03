import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "./primitives";
import { Checkbox, Field } from "./controls";
import { Icon } from "./icon";
import { driveFolder, driveReference } from "@/lib/drive-media";
import { drivePickerConfigured, pickDriveMedia, prepareDrivePicker } from "@/lib/google-drive-picker";
import type { Asset } from "@/lib/like-data";

export function DriveMediaField({ assets, folderUrl, onAdd, onChange }: {
  assets: Asset[]; folderUrl?: string; onAdd: (assets: Asset[]) => void; onChange: (assets: Asset[]) => void;
}) {
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickerReady, setPickerReady] = useState(false);
  const [pickerError, setPickerError] = useState("");
  const configured = drivePickerConfigured();
  const folder = folderUrl ? driveFolder(folderUrl) : null;
  useEffect(() => {
    let active = true;
    if (configured) prepareDrivePicker().then(() => { if (active) setPickerReady(true); }, e => { if (active) setPickerError(e.message); });
    return () => { active = false; };
  }, [configured]);
  const select = async () => {
    setBusy(true);
    try { const files = await pickDriveMedia(folder?.id); if (files.length) onAdd(files); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  const allConfirmed = assets.filter(a => driveReference(a.url)).every(a => a.drive?.accessConfirmed);
  const hasDrive = assets.some(a => driveReference(a.url));
  return <section className="drive-media-field stack" aria-label="Mídias do Google Drive">
    <div className="e-row between wrap">
      <div><b>Mídias do Google Drive</b><p className="e-caption">Os arquivos continuam no Drive. O Like salva o vínculo e a avaliação.</p></div>
      {folder && <a className="e-btn secondary sm" href={folder.url} target="_blank" rel="noreferrer"><Icon name="external" size="sm" /> Pasta do cliente</a>}
    </div>
    <div className="e-row wrap">
      <Button type="button" variant="secondary" icon="folder" disabled={!pickerReady || busy} onClick={select}>{busy ? "Lendo arquivos…" : "Selecionar do Google Drive"}</Button>
      <span className="e-caption">{!configured ? "Seleção Google pendente de configuração. Você já pode vincular arquivos pelo link abaixo." : pickerError || (!pickerReady ? "Preparando conexão com o Google…" : "Selecione a conta da equipe e os arquivos do cliente.")}</span>
    </div>
    <div className="ls-grid">
      <Field label="Link da mídia no Drive" value={link} onChange={e => setLink(e.target.value)} placeholder="https://drive.google.com/file/d/…/view" />
      <Field label="Nome do arquivo" optional value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Post de lançamento · v1" />
    </div>
    <div><Button type="button" variant="secondary" size="sm" disabled={!link.trim()} onClick={() => {
      const ref = driveReference(link);
      if (!ref) { toast.error("Cole o link de um arquivo do Google Drive, não de uma pasta."); return; }
      onAdd([{ url: ref.url, type: "link", name: name.trim() || "Mídia do Drive", drive: { fileId: ref.fileId, resourceKey: ref.resourceKey, accessConfirmed: false } }]);
      setLink(""); setName("");
    }}>Vincular mídia</Button></div>
    {assets.length > 0 && <ol className="drive-media-list">{assets.map((a, i) => <li key={`${a.url}-${i}`}>
      <Icon name={a.drive?.mimeType?.startsWith("video/") ? "play" : "image"} />
      <span className="e-grow">{i + 1}. {a.name || "Arquivo"}</span>
      <a className="e-link" href={a.url} target="_blank" rel="noreferrer">Abrir</a>
      <Button variant="ghost" size="sm" icon="chevUp" iconOnly aria-label={`Subir ${a.name || "arquivo"}`} disabled={i === 0} onClick={() => { const list = [...assets]; [list[i - 1], list[i]] = [list[i], list[i - 1]]; onChange(list); }} />
      <Button variant="ghost" size="sm" icon="chevDown" iconOnly aria-label={`Descer ${a.name || "arquivo"}`} disabled={i === assets.length - 1} onClick={() => { const list = [...assets]; [list[i], list[i + 1]] = [list[i + 1], list[i]]; onChange(list); }} />
      <Button variant="ghost" size="sm" icon="x" iconOnly aria-label={`Remover ${a.name || "arquivo"}`} onClick={() => onChange(assets.filter((_, j) => j !== i))} />
    </li>)}</ol>}
    {hasDrive && <>
      <Checkbox label="Conferi o compartilhamento de todos os arquivos para os e-mails de quem vai avaliar." checked={allConfirmed} onChange={confirmed => onChange(assets.map(a => { const ref = driveReference(a.url); return ref ? { ...a, drive: { ...a.drive, fileId: ref.fileId, resourceKey: ref.resourceKey, accessConfirmed: confirmed } } : a; }))} />
      <p className="e-caption">O acesso ao Like não libera acesso ao Drive. O cliente pode precisar entrar na conta Google autorizada. Se usar acesso por link, qualquer pessoa com esse link poderá ver a mídia.</p>
    </>}
    <p className="e-caption">Para cada revisão, envie um novo arquivo ao Drive e selecione-o aqui. Preserve os arquivos das versões anteriores; editar ou excluir um deles também altera a mídia exibida no histórico.</p>
  </section>;
}
