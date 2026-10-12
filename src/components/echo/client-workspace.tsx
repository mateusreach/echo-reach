import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { myBrands } from "@/lib/reach-data";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/home-data";
import { listOpsTasks } from "@/lib/ops-data";
import { EchoLayout } from "./layout";
import { ClientHeader } from "./client-header";
import { ClientWelcome } from "./client-welcome";
import { Select } from "./controls";
import { Badge, Button, EmptyState, Skeleton } from "./primitives";
type SharedTask = { id: string; title: string; status: string; due_date: string | null };
export function ClientWorkspace() {
  const [selected, setSelected] = useState("");
  const brands = useQuery({ queryKey: ["client-workspace-brands"], queryFn: async () => {
    if (!isDemoMode()) return myBrands();
    // Exemplo: a cliente do demo acompanha a Fina Fragrância.
    const t = (await listOpsTasks()).find((x) => x.brand.slug === "fina-fragrancia");
    return t ? [{ id: t.brand.id, name: t.brand.name, slug: t.brand.slug }] as Awaited<ReturnType<typeof myBrands>> : [];
  } });
  const brand = brands.data?.find((b) => b.id === selected) ?? brands.data?.[0];
  const q = useQuery({ queryKey: ["client-workspace", brand?.id], enabled: !!brand, queryFn: async (): Promise<SharedTask[]> => {
    if (isDemoMode()) return (await listOpsTasks()).filter((t) => t.brand.id === brand!.id && t.clientVisible).map((t) => ({ id: t.id, title: t.title, status: t.status, due_date: t.due ?? null }));
    const { data, error } = await (supabase as any).rpc("echo_client_workspace", { p_brand: brand!.id });
    if (error) throw error;
    return data ?? [];
  } });
  return <EchoLayout env="workspace" wide demoData title="Workspace da sua marca">
    {brands.isLoading ? <Skeleton h={200} /> : brands.isError ? <EmptyState kind="error" title="Não foi possível carregar suas marcas" /> : !brand ? <EmptyState title="Nenhuma marca disponível" /> : <div className="stack-lg">
      {(brands.data?.length ?? 0) > 1 && <Select label="Marca" value={brand.id} onChange={setSelected} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} />}
      <ClientHeader slug={brand.slug} /><ClientWelcome brandId={brand.id} />
      {q.isLoading ? <Skeleton h={180} /> : q.isError ? <EmptyState icon="lock" title="Workspace não disponível" text="A equipe precisa liberar o acesso a este ambiente para sua conta." actions={<Button onClick={() => q.refetch()}>Tentar novamente</Button>} /> : !q.data?.length ? <EmptyState title="Nenhuma demanda compartilhada ainda" text="As demandas escolhidas pela equipe aparecerão aqui." /> : q.data.map((t) => <article key={t.id} className="ops-row"><span className="e-grow"><b>{t.title}</b>{t.due_date && <span className="e-caption" style={{ display: "block" }}>Prazo: {new Date(`${t.due_date}T12:00:00`).toLocaleDateString("pt-BR")}</span>}</span><Badge tone="glass">{t.status}</Badge></article>)}
    </div>}
  </EchoLayout>;
}
