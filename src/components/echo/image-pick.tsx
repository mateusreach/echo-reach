// Echo · Escolha de imagem: prévia, enviar/trocar/remover. Imagens grandes são otimizadas antes do envio.
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "./primitives";
import { Icon } from "./icon";
import { isDemoMode } from "@/lib/home-data";

export function ImagePick({ label, value, onChange, disabled, round, hint, folder = "marca-plataforma", wide }: { label: string; value: string | null; onChange: (v: string | null) => void | Promise<void>; disabled?: boolean; round?: boolean; hint: string; folder?: string; wide?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (original: File | undefined) => {
    if (!original) return;
    if (!original.type.startsWith("image/")) { toast.error("Escolha um arquivo de imagem."); return; }
    setBusy(true);
    try {
      // Imagens grandes são reduzidas no navegador (sem perda visível), nunca recusadas.
      const { optimizeImage } = await import("@/lib/image-optimize");
      const f = await optimizeImage(original, { maxSide: round ? 1024 : wide ? 2400 : 1600 });
      if (isDemoMode()) await onChange(URL.createObjectURL(f));
      else { const { uploadFile } = await import("@/lib/storage"); await onChange((await uploadFile(f, folder)).url); }
    } catch (e) { toast.error(e instanceof Error && e.message ? e.message : "Não foi possível enviar a imagem."); } finally { setBusy(false); }
  };
  return (
    <div className="e-field">
      <span className="e-field-label">{label}</span>
      <div className="img-pick">
        <span className={`img-pick-prev${round ? " round" : ""}${wide ? " wide" : ""}`}>{value ? <img src={value} alt="" /> : <Icon name="image" />}</span>
        <div className="e-stack" style={{ gap: 6 }}>
          <div className="e-row" style={{ gap: 6 }}>
            <Button size="sm" variant="secondary" icon="upload" loading={busy} disabled={disabled} onClick={() => input.current?.click()}>{value ? "Trocar" : "Enviar"}</Button>
            {value && <Button size="sm" variant="ghost" disabled={disabled || busy} onClick={async () => { setBusy(true); try { await onChange(null); } catch { toast.error("Não foi possível remover a imagem."); } finally { setBusy(false); } }}>Remover</Button>}
          </div>
          <span className="e-caption">{hint}</span>
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}

