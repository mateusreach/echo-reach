// Drive URLs are references, never uploads or short-lived download URLs.
export type DriveReference = { fileId: string; resourceKey?: string; url: string; previewUrl: string };
const validId = (s: string) => /^[\w-]{10,200}$/.test(s);

export function driveReference(raw: string): DriveReference | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.hostname !== "drive.google.com" || u.username || u.password || u.port) return null;
    const fileId = u.pathname.match(/^\/file\/d\/([\w-]+)(?:\/(?:view|preview|edit))?\/?$/)?.[1]
      ?? (["/open", "/uc"].includes(u.pathname) ? u.searchParams.get("id") : null);
    if (!fileId || !validId(fileId)) return null;
    const key = u.searchParams.get("resourcekey");
    if (key && !/^[\w-]{1,200}$/.test(key)) return null;
    const suffix = key ? `?resourcekey=${encodeURIComponent(key)}` : "";
    return { fileId, ...(key ? { resourceKey: key } : {}), url: `https://drive.google.com/file/d/${fileId}/view${suffix}`, previewUrl: `https://drive.google.com/file/d/${fileId}/preview${suffix}` };
  } catch { return null; }
}

export function driveFolder(raw: string): { id: string; url: string } | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.hostname !== "drive.google.com" || u.username || u.password || u.port) return null;
    const id = u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)\/?$/)?.[1];
    if (!id || !validId(id)) return null;
    return { id, url: u.href };
  } catch { return null; }
}

export type DriveMetadata = {
  fileId: string; resourceKey?: string; mimeType?: string; modifiedTime?: string;
  // Acknowledgement by the team, not a claim that the client's Google session was tested.
  accessConfirmed?: boolean;
};

export function reusedDriveFile(assets: { url: string }[], prior: { url: string }[]): boolean {
  const ids = new Set(prior.map(a => driveReference(a.url)?.fileId).filter(Boolean));
  return assets.some(a => { const ref = driveReference(a.url); return ref && ids.has(ref.fileId); });
}
