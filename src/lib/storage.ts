import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_TYPES = ["image/", "video/mp4", "video/webm", "video/quicktime"];

/** Returns an error message when the file is not an accepted image/video or exceeds 50 MB. */
export function validateUpload(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_TYPES.some((t) => file.type.startsWith(t))) return "Formato não suportado. Envie imagens ou vídeos MP4, WebM ou MOV.";
  if (file.size > MAX_UPLOAD_BYTES) return "Arquivo maior que 50 MB.";
  return null;
}

export async function uploadToMedia(file: File, folder = "files") {
  const err = validateUpload(file);
  if (err) throw new Error(err);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão expirada");
  const ext = file.name.split(".").pop() ?? "bin";
  const path = `${user.id}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

/** Signed URLs (1h) for private storage paths; plain http(s) URLs pass through. */
export function useSignedUrls(paths: (string | null | undefined)[]) {
  const storagePaths = [...new Set(paths.filter((p): p is string => !!p && !/^https?:\/\//.test(p)))].sort();
  const q = useQuery({
    queryKey: ["signed", storagePaths],
    enabled: storagePaths.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("media").createSignedUrls(storagePaths, 3600);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((d) => [d.path ?? "", d.signedUrl ?? ""]));
    },
  });
  return (p: string | null | undefined) => (!p ? undefined : /^https?:\/\//.test(p) ? p : (q.data?.[p] ?? undefined));
}

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

/** Ensures a file download name carries a clean extension matching its MIME type. */
export function safeDownloadName(name: string, mimeType?: string | null): string {
  const base = name.trim().replace(/[\\/:*?"<>|]+/g, "-") || "arte-allposts";
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  const ext = (mimeType && MIME_EXT[mimeType.toLowerCase()]) || "png";
  return `${base}.${ext}`;
}

/** Downloads a remote signed URL via Blob so cross-origin `download` attributes actually save the file. */
export async function downloadMediaFile(url: string, filename: string, mimeType?: string | null): Promise<"downloaded" | "opened"> {
  const downloadName = safeDownloadName(filename, mimeType);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return "downloaded";
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
    return "opened";
  }
}

async function blobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob;
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = bitmapUrl;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível");
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Falha ao converter imagem"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/** Copies an image from a signed/http URL to the system clipboard as PNG so it can be pasted directly on Facebook. */
export async function copyImageToClipboard(url: string): Promise<void> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    throw new Error("Seu navegador não permite copiar imagens diretamente. Use o botão Baixar.");
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error("Não foi possível carregar a imagem para copiar.");
  const rawBlob = await res.blob();
  const pngBlob = await blobToPng(rawBlob);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
}
