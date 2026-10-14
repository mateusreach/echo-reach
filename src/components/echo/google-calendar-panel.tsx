// ---------------------------------------------------------------------------
// Echo · Google Agenda: ver a agenda do Google no Echo e a do Echo no Google.
// ---------------------------------------------------------------------------
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge, Button, Skeleton } from "./primitives";
import { Field } from "./controls";
import { Icon } from "./icon";
import { exportUrl, loadCalendarLink, resetExportToken, saveGoogleLink } from "@/lib/agenda-data";

export function GoogleCalendarPanel() {
  const qc = useQueryClient();
  const link = useQuery({ queryKey: ["calendar-link"], queryFn: loadCalendarLink });
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["calendar-link"] }); void qc.invalidateQueries({ queryKey: ["google-events"] }); };
  if (link.isLoading) return <Skeleton h={160} r={20} />;
  if (link.isError) return <div className="gcal-panel e-glass" role="alert">Google Agenda indisponível: verifique se a atualização do banco foi aplicada.</div>;
  const d = link.data!;
  const feed = d.exportToken ? exportUrl(d.exportToken) : null;
  const save = async (value: string | null) => {
    setBusy(true);
    try { await saveGoogleLink(value); setUrl(""); toast.success(value ? "Google Agenda conectada" : "Google Agenda desconectada"); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); }
  };
  return (
    <section className="gcal-panel e-glass" aria-labelledby="gcal-title">
      <div className="e-row between wrap" style={{ gap: 8 }}>
        <h2 id="gcal-title" className="e-h3" style={{ margin: 0 }}><Icon name="calendar" /> Google Agenda</h2>
        {d.hasGoogle ? <Badge tone="done" dot>Conectada</Badge> : <Badge tone="glass">Não conectada</Badge>}
      </div>
      <div className="gcal-cols">
        <div className="gcal-col">
          <b>Ver minha Google Agenda aqui</b>
          {d.hasGoogle ? <>
            <p className="e-small" style={{ margin: 0 }}>Seus compromissos do Google aparecem na agenda e no Início, só para você. Atualiza a cada poucos minutos.</p>
            <div className="e-row wrap" style={{ gap: 8 }}><Button variant="secondary" size="sm" icon="refresh" onClick={refresh}>Atualizar agora</Button><Button variant="ghost" size="sm" loading={busy} onClick={() => save(null)}>Desconectar</Button></div>
          </> : <>
            <ol>
              <li>Abra o Google Agenda no computador → engrenagem → <b>Configurações</b>.</li>
              <li>À esquerda, clique na sua agenda (em “Configurações das minhas agendas”).</li>
              <li>Em <b>Integrar agenda</b>, copie o <b>Endereço secreto no formato iCal</b>.</li>
            </ol>
            <Field label="Endereço secreto no formato iCal" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={url} onChange={(e) => setUrl(e.target.value)} />
            <span className="e-caption">O endereço fica guardado só para você; ninguém da equipe vê.</span>
            <Button icon="check" loading={busy} disabled={!url.trim()} onClick={() => save(url)}>Conectar</Button>
          </>}
        </div>
        <div className="gcal-col">
          <b>Ver minhas tarefas do Echo no Google</b>
          <ol>
            <li>Copie o link abaixo.</li>
            <li>No Google Agenda: <b>Outras agendas → +</b> → <b>De URL</b> → cole e adicione.</li>
            <li>Suas tarefas com prazo e as rotinas da equipe aparecem lá (o Google atualiza a cada algumas horas).</li>
          </ol>
          {feed && <div className="gcal-copy"><code title={feed}>{feed}</code><Button size="sm" icon="copy" onClick={async () => { try { await navigator.clipboard.writeText(feed); toast.success("Link copiado"); } catch { toast.error("Não foi possível copiar. Selecione e copie o link."); } }}>Copiar</Button></div>}
          <button type="button" className="e-link" style={{ justifySelf: "start" }} onClick={async () => { try { await resetExportToken(); toast.success("Link trocado. Atualize o link no Google."); refresh(); } catch { toast.error("Não foi possível trocar o link."); } }}>Trocar link (o antigo para de funcionar)</button>
        </div>
      </div>
    </section>
  );
}
