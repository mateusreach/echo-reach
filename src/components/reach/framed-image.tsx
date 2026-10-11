import { StorageImage } from "./storage-image";
// Renderização única do enquadramento de logo/capa do cliente. Qualquer
// lugar do sistema que precise mostrar a logo aplicada (avatar circular) ou
// a capa deve usar este componente — nunca um <StorageImage> com object-position
// próprio. Um único arquivo original (brand.logo_url / brand.cover_url) +
// uma configuração de enquadramento (brand.logo_frame / brand.cover_frame),
// nunca uma segunda imagem processada.
import { cn } from "@/lib/utils";

export type ImageFrame = {
  /** Posição do foco da imagem, em % (0-100) — equivalente a object-position. */
  focalX: number;
  focalY: number;
  /** Zoom aplicado sobre o "cover" — 1 = ajuste mínimo que cobre o container. */
  zoom: number;
  /** Rotação leve, em graus. */
  rotation: number;
};

export const DEFAULT_FRAME: ImageFrame = { focalX: 50, focalY: 50, zoom: 1, rotation: 0 };

export function parseFrame(raw: unknown): ImageFrame {
  if (!raw || typeof raw !== "object") return DEFAULT_FRAME;
  const f = raw as Partial<ImageFrame>;
  return {
    focalX: typeof f.focalX === "number" ? f.focalX : DEFAULT_FRAME.focalX,
    focalY: typeof f.focalY === "number" ? f.focalY : DEFAULT_FRAME.focalY,
    zoom: typeof f.zoom === "number" && f.zoom > 0 ? f.zoom : DEFAULT_FRAME.zoom,
    rotation: typeof f.rotation === "number" ? f.rotation : DEFAULT_FRAME.rotation,
  };
}

/**
 * Mostra a imagem INTEIRA, sem recorte, em qualquer tamanho de container.
 * - Logo (circle): a logo cabe toda dentro do círculo, com respiro, sobre fundo neutro.
 * - Capa (rect): a imagem aparece inteira; as sobras são preenchidas por uma versão
 *   desfocada da própria imagem, para não ficar faixa vazia.
 * Zoom e foco antigos de enquadramento são ignorados de propósito (eles recortavam).
 * A rotação leve continua valendo.
 */
export function FramedImage({
  src,
  frame,
  shape = "rect",
  className,
  alt = "",
}: {
  src: string | null | undefined;
  frame?: unknown;
  shape?: "circle" | "rect";
  className?: string;
  alt?: string;
}) {
  if (!src) return null;
  const f = parseFrame(frame);
  const hide = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.visibility = "hidden"; };
  return (
    <div className={cn("framed relative overflow-hidden", shape === "circle" ? "rounded-full framed-circle" : "framed-rect", className)}>
      {shape === "rect" && <StorageImage src={src} alt="" aria-hidden="true" loading="lazy" className="framed-backdrop" />}
      <StorageImage
        key={src}
        src={src}
        alt={alt}
        loading="lazy"
        className="framed-img"
        style={f.rotation ? { transform: `rotate(${f.rotation}deg)` } : undefined}
        onError={hide}
      />
    </div>
  );
}
