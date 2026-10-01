import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BrandShell } from "@/components/reach/brand-shell";
import { MapEditor } from "@/components/echo/maps/map-editor";
import { Button, Badge, EmptyState, Skeleton } from "@/components/echo/primitives";
import { Field, Select } from "@/components/echo/controls";
import { Modal } from "@/components/echo/overlays";
import { useAccess } from "@/components/echo/session";
import { loadPlan } from "@/lib/plan-data";
import { isViewingAsClient } from "@/lib/view-as";
import { MAP_TEMPLATES } from "@/lib/brand-map-model";
import { createBrandMap, listBrandMaps, saveBrandMap, type BrandMap } from "@/lib/brand-map-data";

export const Route = createFileRoute("/b/$brandSlug/mapa")({
  head: () => ({ meta: [{ title: "MAPA · Brand · Echo" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    painel: typeof search.painel === "string" ? search.painel : undefined,
  }),
  component: BrandMaps,
});
function BrandMaps() {
  const { brandSlug } = Route.useParams();
  const { painel } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isTeam } = useAccess();
  const [ready, setReady] = useState(false);
  const [viewAs, setViewAs] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [template, setTemplate] = useState("estrategia");
  const [archived, setArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    setReady(true);
    setViewAs(isViewingAsClient());
  }, []);
  const plan = useQuery({
    queryKey: ["plan", brandSlug],
    queryFn: () => loadPlan(brandSlug),
    enabled: ready,
  });
  const b = plan.data?.brand;
  const key = ["brand-maps", b?.id];
  const maps = useQuery({
    queryKey: key,
    queryFn: () => listBrandMaps(b!.id),
    enabled: ready && !!b,
  });
  const canEdit = !!isTeam && !viewAs;
  const available = (maps.data ?? []).filter(
    (m) => canEdit || (m.visibility === "cliente" && !m.archived),
  );
  const current = available.find((m) => m.id === painel);
  const shown = available.filter(
    (m) =>
      m.archived === (canEdit && archived) &&
      m.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const open = (id?: string) =>
    navigate({ to: "/b/$brandSlug/mapa", params: { brandSlug }, search: { painel: id } });
  const cache = (m: BrandMap) =>
    qc.setQueryData<BrandMap[]>(key, (old) => [m, ...(old ?? []).filter((x) => x.id !== m.id)]);
  const create = async () => {
    if (!b) return;
    setBusy(true);
    setError("");
    try {
      const m = await createBrandMap(b.id, name, template);
      cache(m);
      setCreating(false);
      setName("");
      await open(m.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível criar o painel.");
    } finally {
      setBusy(false);
    }
  };
  const duplicate = async (m: BrandMap) => {
    setBusy(true);
    try {
      const copy = await createBrandMap(
        m.brand_id,
        `${m.title.slice(0, 150)} · cópia`,
        "livre",
        m.document,
      );
      cache(copy);
      await open(copy.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível duplicar.");
    } finally {
      setBusy(false);
    }
  };
  const archive = async (m: BrandMap) => {
    setBusy(true);
    try {
      const updated = await saveBrandMap({ ...m, archived: !m.archived });
      cache(updated);
      toast.success(
        m.archived ? "Painel restaurado" : "Painel arquivado. Você pode restaurá-lo em Arquivados.",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível atualizar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <BrandShell
      basePath={`/b/${brandSlug}`}
      brandName={b?.name}
      brandLogoUrl={b?.logoUrl}
      primaryColor={b?.primary}
      accentColor={b?.accent}
    >
      {!ready || plan.isLoading || (!!b && maps.isLoading) ? (
        <Skeleton h={500} r={24} />
      ) : plan.isError || maps.isError ? (
        <EmptyState
          kind="error"
          title="Não foi possível abrir os painéis"
          text={maps.error instanceof Error ? maps.error.message : "Tente carregar novamente."}
          actions={
            <Button
              onClick={() => {
                plan.refetch();
                maps.refetch();
              }}
            >
              Tentar novamente
            </Button>
          }
        />
      ) : !plan.data ? (
        <EmptyState title="Marca não encontrada" />
      ) : painel ? (
        current ? (
          <MapEditor
            key={current.id}
            initial={current}
            plan={plan.data}
            canEdit={canEdit}
            onSaved={cache}
            onBack={() => open()}
          />
        ) : (
          <EmptyState
            title="Painel não encontrado ou não compartilhado"
            actions={
              <Button variant="secondary" onClick={() => open()}>
                Ver painéis disponíveis
              </Button>
            }
          />
        )
      ) : (
        <div className="stack-lg">
          <header className="map-gallery-heading">
            <div>
              <span className="e-label">MAPA · {b?.name}</span>
              <h2 className="e-h2">Da intenção à próxima ação.</h2>
              <p className="e-small">
                Conecte objetivos, estratégias, campanhas e ideias em painéis visuais da marca.
              </p>
            </div>
            {canEdit && (
              <Button
                icon="plus"
                onClick={() => {
                  setCreating(true);
                  setError("");
                }}
              >
                Novo painel
              </Button>
            )}
          </header>
          <div className="e-row between wrap" style={{ gap: 12 }}>
            <Field
              icon="search"
              aria-label="Buscar painel"
              placeholder="Buscar painel"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {canEdit && (
              <Button variant="ghost" size="sm" onClick={() => setArchived(!archived)}>
                {archived ? "Ver painéis ativos" : "Arquivados"}
              </Button>
            )}
          </div>
          {shown.length ? (
            <div className="map-gallery">
              {shown.map((m) => (
                <article className="map-gallery-card e-glass" key={m.id}>
                  <button className="map-card-open" onClick={() => open(m.id)}>
                    <span className="map-card-preview" aria-hidden="true">
                      <i />
                      <span />
                      <i />
                      <span />
                      <i />
                    </span>
                    <h3>{m.title}</h3>
                    <p>
                      {m.description ||
                        `${m.document.nodes.length} blocos conectando as decisões da marca.`}
                    </p>
                  </button>
                  <div className="e-row between wrap" style={{ gap: 8 }}>
                    <Badge tone="glass">
                      {m.archived
                        ? "Arquivado"
                        : m.visibility === "cliente"
                          ? "Cliente pode ver"
                          : "Interno"}
                    </Badge>
                    <small className="e-caption">
                      {new Date(m.updated_at).toLocaleDateString("pt-BR")}
                    </small>
                  </div>
                  {canEdit && (
                    <div className="e-row" style={{ gap: 8, marginTop: 12 }}>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => duplicate(m)}
                      >
                        Duplicar
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => archive(m)}>
                        {m.archived ? "Restaurar" : "Arquivar"}
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="compass"
              title={
                search
                  ? "Nenhum painel encontrado"
                  : archived
                    ? "Nenhum painel arquivado"
                    : canEdit
                      ? "Crie o primeiro mapa desta marca"
                      : "Nenhum painel compartilhado ainda"
              }
              text={
                canEdit
                  ? "Comece com um modelo estratégico ou um painel em branco."
                  : "A equipe libera aqui os painéis para você acompanhar."
              }
            />
          )}
        </div>
      )}
      <Modal
        open={creating}
        onClose={() => {
          if (!busy) setCreating(false);
        }}
        title="Novo painel da marca"
        sub="Um espaço para estruturar o raciocínio e conectar o planejamento."
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button icon="plus" loading={busy} disabled={!name.trim()} onClick={create}>
              Criar painel
            </Button>
          </>
        }
      >
        <Field
          label="Nome do painel"
          value={name}
          maxLength={160}
          autoFocus
          placeholder="Ex.: Campanha de fim de ano"
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          label="Começar com"
          value={template}
          onChange={setTemplate}
          options={[...MAP_TEMPLATES]}
        />
        <p className="e-small">{MAP_TEMPLATES.find((t) => t.value === template)?.description}</p>
        <p className="e-caption">
          Criado como interno. Você decide quando compartilhar a leitura com o cliente.
        </p>
        {error && (
          <p role="alert" className="e-help error">
            {error}
          </p>
        )}
      </Modal>
    </BrandShell>
  );
}
