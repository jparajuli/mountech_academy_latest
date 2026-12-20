// What may be uploaded as course material, and how links are recognised.

export const FILE_LIMIT = 100 * 1024 * 1024; // 100 MB
export const VIDEO_LIMIT = 2 * 1024 * 1024 * 1024; // 2 GB

// The type is decided here from the file ending, never taken from the browser
export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  md: "text/markdown",
  ipynb: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};
export const VIDEO_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
};

// Only these are shown in the browser; every other file is downloaded
const VIEWABLE = new Set(["pdf", "png", "jpg", "jpeg"]);

export const extensionOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");
export const viewable = (name: string) => VIEWABLE.has(extensionOf(name));

// Letters, digits, space, dot, dash and underscore only
export function safeName(name: string): string {
  const cleaned = name.normalize("NFKC").replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/\.{2,}/g, ".").replace(/^[. ]+/, "").slice(-100);
  return cleaned;
}

export type UploadCheck = { ok: true; name: string; contentType: string } | { ok: false; error: string };

export function checkUpload(kind: "video" | "file", fileName: string, size: number): UploadCheck {
  const name = safeName(fileName);
  const ext = extensionOf(name);
  const types = kind === "video" ? VIDEO_TYPES : FILE_TYPES;
  if (!name || !types[ext]) {
    return { ok: false, error: kind === "video" ? `Videos can be ${Object.keys(VIDEO_TYPES).join(", ")}.` : `Files can be ${Object.keys(FILE_TYPES).join(", ")}.` };
  }
  const limit = kind === "video" ? VIDEO_LIMIT : FILE_LIMIT;
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "That file is empty." };
  if (size > limit) return { ok: false, error: `That file is too large. The limit is ${kind === "video" ? "2 GB" : "100 MB"}.` };
  return { ok: true, name, contentType: types[ext] };
}

// "Google Drive" is named so staff and learners know who can open the file
export function linkProvider(url: string): string | null {
  let host = "";
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    host = u.hostname.toLowerCase();
  } catch {
    return null;
  }
  if (host === "drive.google.com" || host === "docs.google.com") return "google_drive";
  if (host === "colab.research.google.com") return "google_colab";
  if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be") return "youtube";
  if (host === "vimeo.com" || host.endsWith(".vimeo.com")) return "vimeo";
  return null;
}

export const providerLabel = (provider: string | null) =>
  ({ google_drive: "Google Drive", google_colab: "Google Colab", youtube: "YouTube", vimeo: "Vimeo", academy: "MounTech Academy" } as Record<string, string>)[provider || ""] || "";
