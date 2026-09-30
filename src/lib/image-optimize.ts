// ---------------------------------------------------------------------------
// Echo · Otimização de imagem antes do envio.
// Fotos grandes (celular, câmera) não são recusadas: o navegador reduz o
// tamanho em pixels até um limite generoso para o uso (avatar, logo, capa) e
// recomprime com qualidade alta. Mantém proporção e transparência (PNG/WebP).
// ---------------------------------------------------------------------------

export type OptimizeOptions = { maxBytes?: number; maxSide?: number };

const canEncode = async (type: string) => {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.9));
  return blob?.type === type;
};

function hasAlpha(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (data[(y * w + x) * 4 + 3] < 250) return true;
  return false;
}

/** Devolve o próprio arquivo se já estiver dentro dos limites; senão, uma versão otimizada. */
export async function optimizeImage(file: File, opts: OptimizeOptions = {}): Promise<File> {
  const maxBytes = opts.maxBytes ?? 2 * 1024 * 1024;
  const maxSide = opts.maxSide ?? 2048;
  // Animação e vetor: não mexe (perderia a animação; SVG já é leve).
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    if (file.size > maxBytes) throw new Error("Este GIF passa de 2 MB. Use um GIF menor ou uma imagem estática.");
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (file.size <= maxBytes) return file;
    throw new Error("Não foi possível ler esta imagem. Salve como JPG ou PNG e tente de novo.");
  }
  const within = file.size <= maxBytes && Math.max(bitmap.width, bitmap.height) <= maxSide;
  if (within) { bitmap.close(); return file; }

  let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const webp = await canEncode("image/webp");
  let out: Blob | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);
    const alpha = file.type !== "image/jpeg" && hasAlpha(ctx, w, h);
    const type = webp ? "image/webp" : alpha ? "image/png" : "image/jpeg";
    const quality = [0.92, 0.9, 0.86, 0.82, 0.8, 0.78][attempt];
    out = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
    if (out && out.size <= maxBytes) break;
    scale *= 0.85; // ainda grande: reduz um pouco as dimensões e tenta de novo
  }
  bitmap.close();
  if (!out || out.size > maxBytes) throw new Error("Não foi possível reduzir esta imagem para até 2 MB.");
  const ext = out.type === "image/webp" ? "webp" : out.type === "image/png" ? "png" : "jpg";
  const name = file.name.replace(/\.[^.]+$/, "") + "." + ext;
  return new File([out], name, { type: out.type, lastModified: Date.now() });
}
