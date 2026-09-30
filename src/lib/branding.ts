// Identidade visual da plataforma (logo da agência, cores e tema) e do cliente.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AppSettings = {
  id: string;
  logo_url: string | null;
  logo_scale: number;
  logo_offset_x: number;
  logo_offset_y: number;
  primary_color: string | null;
  accent_color: string | null;
  default_theme: "light" | "dark" | "auto";
  agency_name: string | null;
  favicon_url?: string | null;
  invite_colaborador_subject?: string | null;
  invite_colaborador_body?: string | null;
  invite_cliente_subject?: string | null;
  invite_cliente_body?: string | null;
};

export const DEFAULT_INVITE_COLABORADOR_SUBJECT = "Você foi convidado para acessar o Echo";
export const DEFAULT_INVITE_COLABORADOR_BODY =
  "Olá, {{nome}}!\n\nVocê foi convidado por {{agencia}} para fazer parte da equipe no Echo, como {{cargo}}.\n\nAcesse seu ambiente para acompanhar projetos, clientes e planejamentos.\n\n[Acessar meu ambiente]({{link_convite}})\n\nAtenciosamente,\n{{agencia}}";
export const DEFAULT_INVITE_CLIENTE_SUBJECT = "Você foi convidado para acessar o Echo";
export const DEFAULT_INVITE_CLIENTE_BODY =
  "Olá, {{nome}}!\n\nVocê foi convidado por {{agencia}} para acessar o ambiente de {{cliente}} no Echo.\n\nAcesse seu ambiente para acompanhar projetos, conteúdos, planejamentos e informações compartilhadas pela sua equipe.\n\n[Acessar meu ambiente]({{link_convite}})\n\nAtenciosamente,\n{{agencia}}";

export const INVITE_TEMPLATE_VARIABLES: { key: string; label: string }[] = [
  { key: "nome", label: "Nome do convidado" },
  { key: "agencia", label: "Nome da agência" },
  { key: "email", label: "E-mail do convidado" },
  { key: "link_convite", label: "Link de acesso" },
  { key: "cliente", label: "Nome do cliente (só no convite de cliente)" },
  { key: "cargo", label: "Cargo / função" },
  { key: "ano", label: "Ano atual" },
];

/** Substitui {{variavel}} pelo valor correspondente — nunca executa nada do
 * conteúdo do template, é troca de texto simples e segura. */
export function renderInviteTemplate(template: string, vars: Record<string, string | null | undefined>): string {
  return template.replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

const CACHE_KEY = "reach.app-settings";
const THEME_KEY = "reach.theme";
const ACCENT_KEY = "reach.accent";

export type ThemeMode = "light" | "dark" | "auto";

/** Paletas oficiais Reach (mesmas do Reach Workspace). */
export type ReachAccent = "blue" | "pink" | "purple" | "orange";

export const REACH_THEMES: { key: ReachAccent; name: string; description: string; colors: string[] }[] = [
  { key: "blue", name: "Reach Blue", description: "Elegante e tecnológica", colors: ["#1b3a8b", "#2f6be0", "#6ba6ff", "#dcebff"] },
  { key: "pink", name: "Reach Pink", description: "Criativa e moderna", colors: ["#7a1e52", "#e5399b", "#ff8bc4", "#ffe1ef"] },
  { key: "purple", name: "Reach Purple", description: "Premium e sofisticada", colors: ["#3d1f7a", "#7a4ce0", "#b99cff", "#eae0ff"] },
  { key: "orange", name: "Reach Orange", description: "Quente, energia e criatividade", colors: ["#8b2a16", "#e85d3a", "#ffa07a", "#ffdac7"] },
];

export const DEFAULT_ACCENT: ReachAccent = "blue";

export function getStoredAccent(): ReachAccent {
  if (typeof window === "undefined") return DEFAULT_ACCENT;
  const v = window.localStorage.getItem(ACCENT_KEY);
  return v === "blue" || v === "pink" || v === "purple" || v === "orange" ? v : DEFAULT_ACCENT;
}

export function applyAccent(accent: ReachAccent) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-reach-theme", accent);
}

export function setAccent(accent: ReachAccent) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACCENT_KEY, accent);
  applyAccent(accent);
}

export function useAccent() {
  const [accent, setLocal] = useState<ReachAccent>(DEFAULT_ACCENT);
  useEffect(() => {
    const initial = getStoredAccent();
    setLocal(initial);
    applyAccent(initial);
  }, []);
  return { accent, change: (a: ReachAccent) => { setAccent(a); setLocal(a); } };
}

let cached: AppSettings | null = null;
const listeners = new Set<(s: AppSettings | null) => void>();

export function cachedSettings(): AppSettings | null {
  if (cached) return cached;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (raw) cached = JSON.parse(raw) as AppSettings;
  } catch {
    /* ignore */
  }
  return cached;
}

function publish(s: AppSettings | null) {
  cached = s;
  if (typeof window !== "undefined" && s) {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((l) => l(s));
}

/** Cada organização (agência) tem sua própria identidade visual em
 * app_settings, uma linha por organização (organization_id é único). A linha é
 * buscada e gravada pela organização — não pelo id —, para funcionar tanto com
 * linhas antigas (id = organization_id) quanto com as criadas pela migração-base
 * (id aleatório). Sem sessão (tela de login), usa a identidade guardada no navegador. */
async function currentOrganizationId(): Promise<string | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return null;
  const { myOrganizationId } = await import("@/lib/agency-data");
  return (await myOrganizationId()) ?? null;
}

export async function fetchAppSettings(): Promise<AppSettings | null> {
  const env = import.meta.env as Record<string, string | undefined>;
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) return cachedSettings();
  const orgId = await currentOrganizationId();
  if (!orgId) return cachedSettings();
  const { data, error } = await supabase.from("app_settings" as any).select("*").eq("organization_id", orgId).maybeSingle();
  if (error) return cachedSettings();
  const s = (data as unknown as AppSettings) ?? null;
  publish(s);
  return s;
}

export async function saveAppSettings(patch: Partial<AppSettings>) {
  const orgId = await currentOrganizationId();
  if (!orgId) throw new Error("Entre com uma conta da agência para salvar a identidade visual.");
  const { id: _ignore, ...rest } = patch as Partial<AppSettings> & { id?: string };
  const { data: existing } = await supabase.from("app_settings" as any).select("id").eq("organization_id", orgId).maybeSingle();
  const query = existing
    ? supabase.from("app_settings" as any).update(rest).eq("organization_id", orgId)
    : supabase.from("app_settings" as any).insert({ organization_id: orgId, ...rest });
  const { data, error } = await query.select().single();
  if (error) throw error;
  publish(data as unknown as AppSettings);
  return data as unknown as AppSettings;
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(() => cachedSettings());

  useEffect(() => {
    listeners.add(setSettings);
    fetchAppSettings();
    return () => {
      listeners.delete(setSettings);
    };
  }, []);

  return settings;
}

// --------------------------------------------------------------------------
// Tema claro / escuro / automático
// --------------------------------------------------------------------------

export function getStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const v = window.localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" || v === "auto" ? v : (cachedSettings()?.default_theme ?? "light");
}

export function applyTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  applyAccent(getStoredAccent());
  const dark = mode === "dark" || (mode === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function setTheme(mode: ThemeMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(THEME_KEY, mode);
  applyTheme(mode);
}

/** Aplica as cores personalizadas (plataforma e/ou cliente) como tokens CSS. */
export function applyBrandColors(primary?: string | null, accent?: string | null) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  // A identidade do cliente é conteúdo dentro do sistema: expomos como tokens
  // próprios (--client-*), sem sobrescrever os tokens de interface do Reach.
  if (primary) root.style.setProperty("--client-primary", primary);
  else root.style.removeProperty("--client-primary");
  if (accent) root.style.setProperty("--client-accent", accent);
  else root.style.removeProperty("--client-accent");
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>("light");

  useEffect(() => {
    const initial = getStoredTheme();
    setMode(initial);
    applyTheme(initial);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => getStoredTheme() === "auto" && applyTheme("auto");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return {
    mode,
    change: (m: ThemeMode) => {
      setTheme(m);
      setMode(m);
    },
  };
}
