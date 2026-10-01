import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "./home-data";
import type { PlanFile } from "./visual-plan-model";

export async function uploadPlanFile(original: File, brandId: string): Promise<PlanFile> {
  if (original.size > 20 * 1024 * 1024) throw new Error("Escolha arquivos de até 20 MB.");
  let file = original;
  if (original.type.startsWith("image/") && !original.type.includes("svg")) {
    const { optimizeImage } = await import("./image-optimize");
    file = await optimizeImage(original, { maxSide: 2000 });
  }
  let url: string;
  if (isDemoMode()) {
    url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
      r.readAsDataURL(file);
    });
  } else {
    const path = `${brandId}/${crypto.randomUUID()}/${original.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    const { error } = await supabase.storage.from("plan-assets").upload(path, file);
    if (error) throw error;
    url = `storage://${path}`;
  }
  return {
    id: crypto.randomUUID(),
    name: original.name,
    url,
    caption: "",
    source: "",
    link: "",
    mime: file.type,
  };
}
export async function planAssetBlob(url: string): Promise<Blob> {
  if (url.startsWith("storage://")) {
    const { data, error } = await supabase.storage.from("plan-assets").download(url.slice(10));
    if (error) throw error;
    return data;
  }
  const safe = safeAssetUrl(url);
  if (!safe) throw new Error("Endereço de arquivo inválido.");
  const r = await fetch(safe);
  if (!r.ok) throw new Error("Não foi possível carregar o arquivo.");
  return r.blob();
}
export function safeAssetUrl(url: string): string | undefined {
  if (
    /^data:(image\/(png|jpeg|webp|gif)|application\/pdf);base64,/i.test(url) ||
    /^\/(?!\/)/.test(url)
  )
    return url;
  try {
    const u = new URL(url);
    return ["https:", "http:"].includes(u.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}
export function safeLink(url: string): string | undefined {
  try {
    const u = new URL(url);
    return ["https:", "http:"].includes(u.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}
