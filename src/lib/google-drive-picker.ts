import { driveReference, type DriveMetadata } from "./drive-media";
import type { Asset } from "./like-data";

const config = () => ({ clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined, apiKey: import.meta.env.VITE_GOOGLE_API_KEY as string | undefined, appId: import.meta.env.VITE_GOOGLE_APP_ID as string | undefined });
export const drivePickerConfigured = () => Object.values(config()).every(Boolean);
type GoogleWindow = Window & { google?: any; gapi?: any };
let loaded: Promise<void> | undefined;
function script(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    const timer = setTimeout(() => { el.remove(); reject(new Error("O Google demorou para responder. Tente novamente.")); }, 20_000);
    el.src = src; el.async = true;
    el.onload = () => { clearTimeout(timer); resolve(); };
    el.onerror = () => { clearTimeout(timer); el.remove(); reject(new Error("Não foi possível conectar ao Google. Verifique sua conexão.")); };
    document.head.appendChild(el);
  });
}

export function prepareDrivePicker(): Promise<void> {
  if (!drivePickerConfigured()) return Promise.reject(new Error("A seleção pelo Google precisa ser configurada. Por enquanto, vincule o link do arquivo do Drive."));
  return loaded ??= Promise.all([script("https://accounts.google.com/gsi/client"), script("https://apis.google.com/js/api.js")])
    .then(() => new Promise<void>((resolve, reject) => {
      (window as GoogleWindow).gapi.load("picker", { callback: resolve, onerror: () => reject(new Error("Não foi possível abrir o seletor do Google.")), timeout: 20_000, ontimeout: () => reject(new Error("O seletor do Google demorou para responder.")) });
    })).catch(e => { loaded = undefined; throw e; });
}

async function metadata(token: string, id: string, resourceKey?: string): Promise<Asset> {
  if (!/^[\w-]{10,200}$/.test(id)) throw new Error("O Google retornou um arquivo inválido.");
  const params = new URLSearchParams({ supportsAllDrives: "true", fields: "id,name,mimeType,webViewLink,resourceKey,modifiedTime,trashed,imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis)" });
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?${params}`, {
    headers: { Authorization: `Bearer ${token}`, ...(resourceKey ? { "X-Goog-Drive-Resource-Keys": `${id}/${resourceKey}` } : {}) }, signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("Não foi possível ler o arquivo no Drive. Confira o acesso da sua conta e selecione novamente.");
  const f = await response.json();
  if (f.trashed || !(f.mimeType.startsWith("image/") || f.mimeType.startsWith("video/") || f.mimeType === "application/pdf")) throw new Error("Selecione imagens, vídeos ou PDFs disponíveis no Drive.");
  const ref = driveReference(f.webViewLink ?? `https://drive.google.com/file/d/${id}/view${f.resourceKey ? `?resourcekey=${encodeURIComponent(f.resourceKey)}` : ""}`);
  if (!ref) throw new Error("O arquivo não tem um link de visualização válido.");
  const media = f.imageMediaMetadata ?? f.videoMediaMetadata;
  const drive: DriveMetadata = { fileId: ref.fileId, resourceKey: ref.resourceKey, mimeType: f.mimeType, modifiedTime: f.modifiedTime, accessConfirmed: false };
  return { url: ref.url, type: "link", name: f.name, drive, ...(media ? { width: media.width, height: media.height, ...(media.durationMillis ? { duration: Number(media.durationMillis) / 1000 } : {}) } : {}) };
}

// Scripts are prepared before the click so the OAuth popup retains user activation.
// The token stays in this closure only; it is never persisted or sent to Echo.
export function pickDriveMedia(folderId?: string): Promise<Asset[]> {
  const { clientId, apiKey, appId } = config();
  const google = (window as GoogleWindow).google;
  if (!drivePickerConfigured() || !google?.accounts?.oauth2 || !google?.picker) return Promise.reject(new Error("A conexão com o Google ainda não está pronta. Tente novamente."));
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: "https://www.googleapis.com/auth/drive.file", include_granted_scopes: false,
      error_callback: () => reject(new Error("Conexão cancelada. Você também pode colar o link do Drive.")),
      callback: (result: { access_token?: string; error?: string }) => {
        if (!result.access_token || result.error) { reject(new Error("O Google não autorizou a seleção de arquivos.")); return; }
        const token = result.access_token;
        const p = google.picker;
        const view = new p.DocsView(p.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false);
        if (folderId) view.setParent(folderId);
        const shared = new p.DocsView(p.ViewId.DOCS).setEnableDrives(true).setIncludeFolders(true).setSelectFolderEnabled(false);
        let settled = false;
        const picker = new p.PickerBuilder().setDeveloperKey(apiKey).setAppId(appId).setOAuthToken(token)
          .setOrigin(window.location.origin).setLocale("pt-BR").setTitle("Selecionar mídias para o Like")
          .addView(view).addView(shared).enableFeature(p.Feature.MULTISELECT_ENABLED)
          .setCallback((data: { action: string; docs?: { id: string; resourceKey?: string }[] }) => {
            if (settled) return;
            if (data.action === p.Action.CANCEL) { settled = true; picker.dispose(); resolve([]); }
            if (data.action === p.Action.PICKED) {
              settled = true; picker.dispose();
              Promise.all((data.docs ?? []).map(f => metadata(token, f.id, f.resourceKey))).then(resolve, reject);
            }
          }).build();
        picker.setVisible(true);
      },
    });
    client.requestAccessToken({ prompt: "select_account" });
  });
}
