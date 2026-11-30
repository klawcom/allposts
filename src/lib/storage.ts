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
