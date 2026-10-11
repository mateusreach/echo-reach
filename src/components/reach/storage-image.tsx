import { useState, type ImgHTMLAttributes } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Tenta renovar uma URL assinada expirada; permissões do Storage continuam valendo. */
export function StorageImage({ src, onError, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [renewed, setRenewed] = useState<{ original: string; url: string } | null>(null);
  const [attempted, setAttempted] = useState<string | null>(null);
  const shown = renewed && renewed.original === src ? renewed.url : src;
  return <img {...props} src={shown} onError={async (event) => {
    const element = event.currentTarget;
    if (!src || attempted === src) { onError?.(event); return; }
    setAttempted(src);
    try {
      const url = new URL(src);
      const base = import.meta.env.VITE_SUPABASE_URL;
      const prefix = "/storage/v1/object/sign/reach-files/";
      if (!base || url.origin !== new URL(base).origin || !url.pathname.startsWith(prefix)) { onError?.(event); return; }
      const path = decodeURIComponent(url.pathname.slice(prefix.length));
      const { data, error } = await supabase.storage.from("reach-files").createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) { onError?.(event); return; }
      if (element.isConnected) setRenewed({ original: src, url: data.signedUrl });
    } catch { onError?.(event); }
  }} />;
}
