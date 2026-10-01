import type { VisualDocument, PlanKind, PlanBlock } from "./visual-plan-model";
import { planAssetBlob, safeLink } from "./plan-assets";

// pdf-lib is vendored with its MIT license so exports also work offline.
let library: Promise<any> | undefined;
function pdfLibrary(): Promise<any> {
  if (!library)
    library = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/vendor/pdf-lib/pdf-lib.min.js";
      script.onload = () => resolve((window as unknown as { PDFLib: unknown }).PDFLib);
      script.onerror = () => {
        library = undefined;
        script.remove();
        reject(new Error("Não foi possível carregar o exportador PDF."));
      };
      document.head.append(script);
    });
  return library;
}
export async function makePlanPdf(d: VisualDocument, brand: string, kind: PlanKind): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await pdfLibrary();
  const pdf = await PDFDocument.create();
  pdf.setTitle(d.title);
  pdf.setAuthor("REACH Agência de Publicidade");
  const font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28,
    H = 841.89,
    M = 42,
    bottom = 55;
  const ink = rgb(0.09, 0.1, 0.13),
    muted = rgb(0.38, 0.4, 0.46),
    line = rgb(0.87, 0.88, 0.91);
  const colors = [
    rgb(0.25, 0.56, 0.92),
    rgb(0.91, 0.38, 0.62),
    rgb(0.15, 0.6, 0.48),
    rgb(0.89, 0.4, 0.1),
  ];
  let page: any,
    y = H - M;
  const clean = (s: string) =>
    [...s.replace(/\t/g, "  ").replace(/[\r\u0000]/g, "")]
      .map((c) => {
        try {
          font.encodeText(c);
          return c;
        } catch {
          return "";
        }
      })
      .join("");
  const wrap = (value: string, width: number, size = 11, face = font): string[] => {
    const lines: string[] = [];
    for (const paragraph of clean(value).split("\n")) {
      if (!paragraph) {
        lines.push("");
        continue;
      }
      let current = "";
      for (const word of paragraph.split(/\s+/)) {
        if (face.widthOfTextAtSize([current, word].filter(Boolean).join(" "), size) <= width) {
          current = [current, word].filter(Boolean).join(" ");
          continue;
        }
        if (current) {
          lines.push(current);
          current = "";
        }
        for (const c of word) {
          if (face.widthOfTextAtSize(current + c, size) > width && current) {
            lines.push(current);
            current = "";
          }
          current += c;
        }
      }
      lines.push(current);
    }
    return lines;
  };
  const newPage = () => {
    page = pdf.addPage([W, H]);
    y = H - M;
  };
  const ensure = (height: number) => {
    if (y - height < bottom) newPage();
  };
  const text = (
    s: string,
    options: { size?: number; strong?: boolean; color?: any; x?: number; width?: number } = {},
  ) => {
    const size = options.size ?? 11,
      face = options.strong ? bold : font;
    for (const l of wrap(s || "A preencher", options.width ?? W - M * 2, size, face)) {
      ensure(size * 1.5);
      page.drawText(l, {
        x: options.x ?? M,
        y: y - size,
        size,
        font: face,
        color: options.color ?? ink,
      });
      y -= size * 1.5;
    }
    y -= 6;
  };
  const source = (s: string) => {
    if (s) text(`Fonte: ${s}`, { size: 8, color: muted });
  };
  const image = async (url: string) => {
    const blob = await planAssetBlob(url);
    if (blob.type.includes("png")) return pdf.embedPng(await blob.arrayBuffer());
    if (blob.type.includes("jpeg") || blob.type.includes("jpg"))
      return pdf.embedJpg(await blob.arrayBuffer());
    // Normalize browser-supported image formats for the PDF renderer.
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Falha ao preparar imagem.");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return pdf.embedPng(canvas.toDataURL("image/png"));
  };
  const fields = (b: PlanBlock) => {
    const values = Object.entries(b.fields).filter(([label]) => !label.startsWith("__"));
    for (let i = 0; i < values.length; i++) {
      const [label, value] = values[i];
      const width = (W - M * 2 - 22) / 2;
      const right = values[i + 1];
      const columns =
        b.layout === "colunas" ||
        ["comparacao", "matriz", "publico", "concorrente"].includes(b.type);
      const height =
        Math.max(
          wrap(value || "A preencher", width).length,
          right ? wrap(right[1] || "A preencher", width).length : 0,
        ) *
          16.5 +
        40;
      if (columns && right && height < H - M - bottom - 50) {
        ensure(height);
        const top = y;
        for (const [j, pair] of [[label, value], right].entries()) {
          y = top;
          text(pair[0], { strong: true, size: 9, color: muted, x: M + j * (width + 22), width });
          text(pair[1], { x: M + j * (width + 22), width });
        }
        y = top - height;
        i++;
      } else {
        ensure(40);
        if (b.type !== "texto") text(label, { strong: true, size: 9, color: muted });
        text(value, { size: b.fields.__formato === "destaque" ? 15 : 11 });
      }
    }
  };
  const table = (b: PlanBlock) => {
    if (!b.columns.length) return;
    const width = (W - M * 2) / b.columns.length,
      size = Math.max(6, Math.min(10, 80 / b.columns.length));
    const head = () => {
      ensure(50);
      const rows = b.columns.map((c) => wrap(c, width - 12, size, bold));
      const height = Math.max(...rows.map((r) => r.length)) * (size + 4) + 14;
      page.drawRectangle({
        x: M,
        y: y - height,
        width: W - M * 2,
        height,
        color: rgb(0.93, 0.95, 0.98),
      });
      rows.forEach((r, j) =>
        r.forEach((l, i) =>
          page.drawText(l, {
            x: M + j * width + 6,
            y: y - 12 - i * (size + 4),
            font: bold,
            size,
            color: ink,
          }),
        ),
      );
      y -= height;
    };
    head();
    for (const row of b.rows) {
      const lines = b.columns.map((_, j) => wrap(row[j] || "A preencher", width - 12, size));
      let offset = 0;
      const count = Math.max(...lines.map((r) => r.length));
      while (offset < count) {
        let capacity = Math.floor((y - bottom - 14) / (size + 4));
        if (capacity < 1) {
          newPage();
          head();
          capacity = Math.floor((y - bottom - 14) / (size + 4));
        }
        const take = Math.min(capacity, count - offset),
          height = take * (size + 4) + 14;
        lines.forEach((r, j) =>
          r
            .slice(offset, offset + take)
            .forEach((l, i) =>
              page.drawText(l, {
                x: M + j * width + 6,
                y: y - 12 - i * (size + 4),
                font,
                size,
                color: ink,
              }),
            ),
        );
        y -= height;
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, color: line, thickness: 0.5 });
        offset += take;
      }
    }
    y -= 14;
  };
  newPage();
  page.drawRectangle({ x: M, y: H - 130, width: 60, height: 5, color: colors[0] });
  y = H - 155;
  text(kind === "consulta" ? "CONSULTA ESTRATÉGICA" : "PLANO PUBLICITÁRIO 360", {
    size: 11,
    strong: true,
    color: muted,
  });
  text(brand, { size: 32, strong: true });
  text(d.title, { size: 19 });
  text(d.period, { size: 14, color: muted });
  y = 130;
  text("REACH Agência de Publicidade", { strong: true, size: 13 });
  text("Estratégia, comunicação e desenvolvimento de marca", { size: 10, color: muted });
  newPage();
  const contents: { page: any; y: number; title: string; index: number }[] = [];
  text("Sumário", { size: 26, strong: true });
  d.sections.forEach((s, i) => {
    ensure(55);
    const top = y;
    text(`${String(i + 1).padStart(2, "0")}  ${s.title}`, { size: 12, width: W - M * 2 - 35 });
    contents.push({ page, y: top - 12, title: s.title, index: 0 });
  });
  for (const [i, section] of d.sections.entries()) {
    newPage();
    contents[i].index = pdf.getPageCount();
    text(`CAPÍTULO ${String(i + 1).padStart(2, "0")}`, {
      strong: true,
      size: 9,
      color: colors[i % colors.length],
    });
    text(section.title, { size: 24, strong: true });
    if (section.description) text(section.description, { color: muted });
    for (const b of section.blocks) {
      ensure(85);
      y -= 10;
      text(b.title, { size: 16, strong: true });
      text(
        { observado: "Observado", meta: "Meta", hipotese: "Hipótese", projecao: "Projeção" }[
          b.evidence
        ],
        { size: 8, color: muted },
      );
      for (const f of b.files) {
        if (f.mime.startsWith("image/")) {
          let asset;
          try {
            asset = await image(f.url);
          } catch {
            throw new Error(
              `Não foi possível incluir a imagem “${f.name}”. Confira o arquivo antes de exportar.`,
            );
          }
          const size = asset.scaleToFit(W - M * 2, 230);
          ensure(size.height + 60);
          page.drawImage(asset, {
            x: M,
            y: y - size.height,
            width: size.width,
            height: size.height,
          });
          y -= size.height + 8;
        }
        text(f.caption || f.name, { size: 9, strong: true });
        source(f.source);
        if (safeLink(f.link)) text(f.link, { size: 8, color: muted });
      }
      if (b.type === "indicadores") {
        const data = b.items.filter(
          (item) => item.value.trim() && Number.isFinite(Number(item.value.replace(",", "."))),
        );
        const max = Math.max(1, ...data.map((i) => Math.abs(Number(i.value.replace(",", ".")))));
        if (data.length && b.chart === "linhas") {
          ensure(190);
          const values = data.map((item) => Number(item.value.replace(",", ".")));
          const low = Math.min(0, ...values), high = Math.max(1, ...values);
          const points = values.map((value, j) => ({ x: M + 10 + j * (W - M * 2 - 20) / Math.max(1, data.length - 1), y: y - 150 + (value - low) / (high - low) * 130 }));
          page.drawLine({ start: { x: M, y: y - 150 }, end: { x: W - M, y: y - 150 }, color: line, thickness: 1 });
          points.forEach((point, j) => { if (j) page.drawLine({ start: points[j - 1], end: point, color: colors[0], thickness: 2 }); page.drawCircle({ ...point, size: 3, color: colors[0] }); });
          y -= 175;
        }
        if (data.length && b.chart === "distribuicao") {
          const positive = data.map((item) => Math.max(0, Number(item.value.replace(",", "."))));
          const sum = positive.reduce((total, value) => total + value, 0);
          if (sum > 0) {
            ensure(190); let angle = 0;
            positive.forEach((value, j) => {
              if (!value) return;
              const end = angle + value / sum * Math.PI * 2, points = [];
              for (let a = angle; a < end; a += Math.PI / 90) points.push([Math.cos(a) * 70, Math.sin(a) * 70]);
              points.push([Math.cos(end) * 70, Math.sin(end) * 70]);
              const path = `M 0 0 ${points.map(([x, yy]) => `L ${x.toFixed(3)} ${yy.toFixed(3)}`).join(" ")} Z`;
              page.drawSvgPath(path, { x: W / 2, y: y - 80, color: colors[j % colors.length] }); angle = end;
            }); y -= 180;
          }
        }
        for (const [j, item] of data.entries()) {
          ensure(50);
          text(`${item.label}: ${item.value} ${b.fields.Unidade || ""}`, { strong: true });
          if (b.chart === "barras") {
            const value = Number(item.value.replace(",", "."));
            page.drawRectangle({
              x: M,
              y: y - 10,
              width: (Math.abs(value) / max) * (W - M * 2),
              height: 8,
              color: colors[j % colors.length],
            });
            y -= 20;
          }
        }
      } else {
        for (const item of b.items) {
          ensure(45);
          text(item.label, { strong: true, size: 11 });
          text(item.text);
        }
      }
      if (b.type === "tabela") table(b);
      fields(b);
      source(b.source);
      y -= 10;
      if (y > bottom)
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, color: line, thickness: 0.5 });
    }
  }
  contents.forEach((entry) =>
    entry.page.drawText(String(entry.index), {
      x: W - M - 25,
      y: entry.y,
      size: 12,
      font,
      color: muted,
    }),
  );
  const pages = pdf.getPages();
  pages.forEach((p: any, i: number) => {
    p.drawText(clean(brand).slice(0, 50), { x: M, y: 26, size: 8, font, color: muted });
    p.drawText(`${i + 1} / ${pages.length}`, { x: W - M - 45, y: 26, size: 8, font, color: muted });
  });
  return new Blob([await pdf.save()], { type: "application/pdf" });
}
export function downloadPlanPdf(blob: Blob, title: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[^a-zA-Z0-9À-ÿ _-]/g, "").slice(0, 100)}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
