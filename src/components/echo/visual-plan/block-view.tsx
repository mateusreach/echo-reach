import { useEffect, useState } from "react";
import { Image as ImageIcon, FileText, ExternalLink, Download } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { Badge } from "../primitives";
import { blockFilled, type PlanBlock, type PlanFile } from "@/lib/visual-plan-model";
import { planAssetBlob, safeAssetUrl, safeLink } from "@/lib/plan-assets";

const COLORS = ["#3f8fea", "#e9619f", "#27997a", "#e4671a", "#8e74f0"];
export const EVIDENCE = {
  observado: "Observado",
  meta: "Meta",
  hipotese: "Hipótese",
  projecao: "Projeção",
};
export function AssetView({ file }: { file: PlanFile }) {
  const [url, setUrl] = useState<string | undefined>(safeAssetUrl(file.url));
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | undefined;
    setError(false);
    setUrl(safeAssetUrl(file.url));
    if (file.url.startsWith("storage://"))
      planAssetBlob(file.url)
        .then((blob) => {
          objectUrl = URL.createObjectURL(blob);
          if (alive) setUrl(objectUrl);
        })
        .catch(() => {
          if (alive) setError(true);
        });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file.url]);
  const image = file.mime.startsWith("image/");
  return (
    <figure className="vp-asset">
      {error ? (
        <div className="vp-media-placeholder">Falha ao carregar {file.name}</div>
      ) : image && url ? (
        <img src={url} alt={file.caption || file.name} onError={() => setError(true)} />
      ) : (
        <div className="vp-media-placeholder">
          {image ? <ImageIcon /> : <FileText />}
          <span>{file.name}</span>
        </div>
      )}
      <figcaption>
        <b>{file.caption || file.name}</b>
        {file.source && <small>{file.source}</small>}
        <span className="vp-asset-links">
          {safeLink(file.link) && (
            <a
              href={safeLink(file.link)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Abrir origem de ${file.name}`}
              title="Abrir origem"
            >
              <ExternalLink size={15} />
            </a>
          )}
          {url && (
            <a
              href={url}
              download={file.name}
              target="_blank"
              rel="noreferrer"
              title="Baixar arquivo"
              aria-label={`Baixar ${file.name}`}
            >
              <Download size={15} />
            </a>
          )}
        </span>
      </figcaption>
    </figure>
  );
}
function TextValue({ text, format }: { text: string; format?: string }) {
  if (!text.trim()) return <span className="vp-pending">A preencher</span>;
  if (format === "lista")
    return (
      <ul>
        {text
          .split("\n")
          .filter(Boolean)
          .map((line, i) => (
            <li key={i}>{line}</li>
          ))}
      </ul>
    );
  if (format === "citacao") return <blockquote>{text}</blockquote>;
  return <p className={format === "destaque" ? "vp-text-highlight" : undefined}>{text}</p>;
}
export function BlockView({ block: b, preview = false }: { block: PlanBlock; preview?: boolean }) {
  const fields = Object.entries(b.fields).filter(([label]) => !label.startsWith("__"));
  const data = b.items
    .filter((i) => i.value.trim() && Number.isFinite(Number(i.value.replace(",", "."))))
    .map((i) => ({ name: i.label, value: Number(i.value.replace(",", ".")) }));
  const series = ["funil", "pilares", "maturidade", "cronograma"].includes(b.type);
  return (
    <div
      className={`vp-block-view vp-kind-${b.type} vp-layout-${b.layout}${preview ? " vp-preview" : ""}`}
    >
      <div className="vp-block-title">
        <h3>{b.title || "Sem título"}</h3>
        {!preview && (
          <Badge tone={b.evidence === "observado" ? "done" : "draft"}>{EVIDENCE[b.evidence]}</Badge>
        )}
      </div>
      {b.files.length > 0 && (
        <div className={`vp-assets ${b.type === "galeria" ? "gallery" : ""}`}>
          {b.files.map((file) => (
            <AssetView key={file.id} file={file} />
          ))}
        </div>
      )}
      {b.type === "indicadores" && data.length > 0 && (
        <>
          <div className="vp-numbers">
            {data.map((item, i) => (
              <div key={i} style={{ borderTopColor: COLORS[i % COLORS.length] }}>
                <strong>
                  {item.value.toLocaleString("pt-BR")}
                  <small>{b.fields.Unidade}</small>
                </strong>
                <span>{item.name}</span>
              </div>
            ))}
          </div>
          {b.chart !== "numeros" && (
            <div
              className="vp-chart"
              role="img"
              aria-label={`Gráfico: ${data.map((i) => `${i.name}: ${i.value}`).join(", ")}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                {b.chart === "linhas" ? (
                  <LineChart data={data}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="value" stroke={COLORS[0]} strokeWidth={3} />
                  </LineChart>
                ) : b.chart === "distribuicao" ? (
                  <PieChart>
                    <Pie
                      data={data.filter((i) => i.value >= 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="50%"
                      outerRadius="80%"
                    >
                      {data.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                ) : (
                  <BarChart data={data}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {data.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}
      {series && (
        <ol className={`vp-series ${b.type}`}>
          {b.items.map((item, i) => (
            <li key={item.id}>
              <span className="vp-item-number" style={{ background: COLORS[i % COLORS.length] }}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <h4>{item.label}</h4>
              <TextValue text={item.text} />
            </li>
          ))}
        </ol>
      )}
      {b.type === "tabela" && (
        <div className="vp-table-wrap">
          <table>
            <thead>
              <tr>
                {b.columns.map((c, i) => (
                  <th key={i}>{c || `Coluna ${i + 1}`}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row, i) => (
                <tr key={i}>
                  {b.columns.map((_, j) => (
                    <td key={j}>{row[j] || <span className="vp-pending">A preencher</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dl
        className={`vp-field-values ${["comparacao", "matriz", "publico", "concorrente", "canal", "campanha"].includes(b.type) ? "structured" : ""}`}
      >
        {fields.map(([label, value], i) => (
          <div key={label} className={b.type === "matriz" ? `vp-matrix-cell cell-${i}` : undefined}>
            {b.type !== "texto" && <dt>{label}</dt>}
            <dd>
              <TextValue text={value} format={b.fields.__formato} />
            </dd>
          </div>
        ))}
      </dl>
      {!blockFilled(b) && preview && <span className="vp-pending">Conteúdo editável</span>}
      {b.link && <span className="e-caption">Vinculado a {b.link.kind}</span>}
      {b.source && !preview && <div className="vp-source">Fonte: {b.source}</div>}
    </div>
  );
}
