// ---------------------------------------------------------------------------
// Arrastar por ponteiro (mouse, trackpad, toque e caneta), sem o drag-and-drop nativo do
// navegador, que falha com campos dentro do item e não mostra onde a peça vai cair.
// Uso: alça com {...handle(id)}; itens com data-drag-row={id}; colunas com data-drop-col={col};
// área rolável com data-drag-scroll. Esc cancela.
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useRef, useState } from "react";

export type DropTarget = { col: string; before: string | null };

/** `attrs` troca os nomes dos atributos (para ter dois arrastos independentes na mesma tela). */
export function usePointerDrag(onDrop: (id: string, target: DropTarget) => void, attrs: { row?: string; col?: string } = {}) {
  const rowA = `data-${attrs.row ?? "drag-row"}`, colA = `data-${attrs.col ?? "drop-col"}`;
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  const st = useRef<{ id: string; x: number; y: number; active: boolean; ghost: HTMLElement | null; src: HTMLElement | null; dx: number; dy: number; target: DropTarget | null; raf: number; px: number; py: number } | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;

  const cleanup = useCallback(() => {
    const s = st.current;
    if (s) { s.ghost?.remove(); cancelAnimationFrame(s.raf); }
    st.current = null;
    document.body.classList.remove("is-pointer-dragging");
    setDragId(null);
    setOver(null);
  }, []);

  const locate = (x: number, y: number): DropTarget | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const colEl = el?.closest<HTMLElement>(`[${colA}]`);
    if (!colEl) return null;
    const rows = [...colEl.querySelectorAll<HTMLElement>(`[${rowA}]`)].filter((r) => r.getAttribute(rowA) !== st.current?.id);
    const next = rows.find((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
    return { col: colEl.getAttribute(colA)!, before: next?.getAttribute(rowA) ?? null };
  };

  // Rolagem automática perto das bordas (da área rolável e da janela).
  const autoScroll = () => {
    const s = st.current;
    if (!s?.active) return;
    const edge = 60, speed = 14;
    const area = s.src?.closest<HTMLElement>("[data-drag-scroll]");
    if (area) {
      const b = area.getBoundingClientRect();
      if (s.px < b.left + edge) area.scrollLeft -= speed; else if (s.px > b.right - edge) area.scrollLeft += speed;
      if (area.scrollHeight > area.clientHeight) { if (s.py < b.top + edge) area.scrollTop -= speed; else if (s.py > b.bottom - edge) area.scrollTop += speed; }
    }
    if (s.py < edge) window.scrollBy(0, -speed); else if (s.py > window.innerHeight - edge) window.scrollBy(0, speed);
    s.raf = requestAnimationFrame(autoScroll);
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = st.current;
      if (!s) return;
      s.px = e.clientX; s.py = e.clientY;
      if (!s.active) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
        s.active = true;
        const src = document.querySelector<HTMLElement>(`[${rowA}="${CSS.escape(s.id)}"]`);
        s.src = src;
        if (src) {
          const b = src.getBoundingClientRect();
          s.dx = s.x - b.left; s.dy = s.y - b.top;
          const g = src.cloneNode(true) as HTMLElement;
          g.classList.add("drag-ghost");
          Object.assign(g.style, { position: "fixed", left: "0", top: "0", width: `${b.width}px`, pointerEvents: "none", zIndex: "9999", margin: "0" });
          document.body.appendChild(g);
          s.ghost = g;
        }
        document.body.classList.add("is-pointer-dragging");
        setDragId(s.id);
        s.raf = requestAnimationFrame(autoScroll);
      }
      e.preventDefault();
      if (s.ghost) s.ghost.style.transform = `translate(${e.clientX - s.dx}px, ${e.clientY - s.dy}px) rotate(1.5deg)`;
      const t = locate(e.clientX, e.clientY);
      if (t?.col !== s.target?.col || t?.before !== s.target?.before) { s.target = t; setOver(t); }
    };
    const up = () => {
      const s = st.current;
      if (s?.active && s.target) dropRef.current(s.id, s.target);
      // Evita que o soltar vire um clique no item embaixo.
      if (s?.active) { const stop = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 50); }
      cleanup();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && st.current) cleanup(); };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cleanup);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cleanup); window.removeEventListener("keydown", key); };
  }, [cleanup]); // eslint-disable-line react-hooks/exhaustive-deps

  const handle = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      // Campos e controles do item continuam funcionando: não começam arrasto.
      if ((e.target as HTMLElement).closest("input, textarea, select, label, [role=checkbox], .e-check, .status-trigger, [data-no-drag]")) return;
      st.current = { id, x: e.clientX, y: e.clientY, active: false, ghost: null, src: null, dx: 0, dy: 0, target: null, raf: 0, px: e.clientX, py: e.clientY };
    },
    style: { cursor: "grab" },
  });

  return { dragId, over, handle };
}
