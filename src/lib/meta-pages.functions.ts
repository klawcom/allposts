import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { defaultPostText, resolveTaskMedia } from "./campaign";
import { formatDateTime } from "./format";
import type { MetaPageInfo } from "./meta-pages";
import { getMetaServerStatus, publishToMetaGraphPage, resolveMetaPages, type MetaMediaBlob } from "./meta-pages.server";
import { safeDownloadName } from "./storage";

async function currentAuthUser(supabase: {
  auth: { getUser: () => Promise<{ data: { user: { id: string; email?: string | undefined } | null } }> };
}) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export const getMetaPagesStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const user = await currentAuthUser(context.supabase);
    const status = getMetaServerStatus({ id: context.userId, email: user?.email ?? null });
    if (!status.authorized) {
      return { ...status, pages: [] as MetaPageInfo[], error: null as string | null, userEmail: user?.email ?? null };
    }
    try {
      const pages = await resolveMetaPages({ id: context.userId, email: user?.email ?? null });
      return {
        ...status,
        pages: pages.map(({ id, name, link }) => ({ id, name, link })),
        error: null as string | null,
        userEmail: user?.email ?? null,
      };
    } catch (e) {
      return {
        ...status,
        pages: [] as MetaPageInfo[],
        error: e instanceof Error ? e.message : "Erro ao consultar Páginas na Meta.",
        userEmail: user?.email ?? null,
      };
    }
  });

async function loadMediaBlob(
  storagePath: string,
  name: string,
  mimeType: string | null,
  supabase: {
    storage: {
      from: (bucket: string) => {
        download: (path: string) => Promise<{ data: Blob | null; error: { message: string } | null }>;
      };
    };
  },
): Promise<MetaMediaBlob | null> {
  if (/^https?:\/\//i.test(storagePath)) {
    const res = await fetch(storagePath, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? mimeType ?? "image/jpeg";
    const bytes = await res.arrayBuffer();
    if (!type.startsWith("image/") || bytes.byteLength === 0 || bytes.byteLength > 15 * 1024 * 1024) return null;
    return { blob: new Blob([bytes], { type }), filename: safeDownloadName(name, type), isVideo: false };
  }
  const { data, error } = await supabase.storage.from("media").download(storagePath);
  if (error || !data) return null;
  return {
    blob: data,
    filename: safeDownloadName(name, mimeType ?? data.type),
    isVideo: !!mimeType?.startsWith("video"),
  };
}

export const publishTaskToMetaPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        taskId: z.string().uuid(),
        pageId: z.string().min(1).max(80),
        message: z.string().min(1).max(6000).optional(),
        mode: z.enum(["now", "schedule"]),
        scheduledForIso: z.string().min(1).max(60).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const user = await currentAuthUser(context.supabase);
    const pages = await resolveMetaPages({ id: context.userId, email: user?.email ?? null });
    const page = pages.find((p) => p.id === data.pageId);
    if (!page) throw new Error("Página selecionada não encontrada nas credenciais conectadas.");

    const { data: task, error: taskErr } = await context.supabase
      .from("scheduled_tasks")
      .select("*, products(*), groups(*), posts(body), campaigns(id, status, selected_media_ids, facebook_profile_id)")
      .eq("id", data.taskId)
      .single();
    if (taskErr || !task) throw new Error("Tarefa não encontrada.");
    if (!task.campaign_id || !task.campaigns) throw new Error("Campanha da tarefa não encontrada.");

    const { data: mediaRows, error: mediaErr } = await context.supabase
      .from("media")
      .select("id, name, storage_path, mime_type, product_id, campaign_id");
    if (mediaErr) throw mediaErr;

    const selectedMedia = resolveTaskMedia(
      task,
      task.campaigns.selected_media_ids ?? [],
      mediaRows ?? [],
    );

    const mediaBlobs: MetaMediaBlob[] = [];
    for (const m of selectedMedia) {
      const loaded = await loadMediaBlob(m.storage_path, m.name, m.mime_type, context.supabase);
      if (loaded) mediaBlobs.push(loaded);
    }

    const message = data.message?.trim() || task.posts?.body || (task.products ? defaultPostText(task.products) : "");
    const productLink = task.products?.affiliate_url ?? task.products?.product_url ?? null;

    const effectiveScheduledFor =
      data.mode === "schedule" ? data.scheduledForIso?.trim() || task.scheduled_for : null;

    const result = await publishToMetaGraphPage({
      page,
      message,
      link: productLink,
      media: mediaBlobs,
      scheduledForIso: effectiveScheduledFor,
    });

    const noteText =
      result.scheduledUnix !== null && effectiveScheduledFor
        ? `Agendado na Página "${page.name}" para ${formatDateTime(effectiveScheduledFor)} via API oficial da Meta`
        : `Publicado na Página "${page.name}" via API oficial da Meta`;

    const taskUpdate =
      effectiveScheduledFor && effectiveScheduledFor !== task.scheduled_for
        ? { status: "publicado", scheduled_for: effectiveScheduledFor }
        : { status: "publicado" };

    const { error: e1 } = await context.supabase.from("scheduled_tasks").update(taskUpdate).eq("id", task.id);
    if (e1) throw e1;

    const { error: e2 } = await context.supabase.from("publication_logs").insert({
      task_id: task.id,
      campaign_id: task.campaign_id,
      product_id: task.product_id,
      group_id: task.group_id,
      facebook_profile_id: task.campaigns.facebook_profile_id ?? null,
      status: "publicado",
      published_url: result.postUrl,
      notes: noteText,
    });
    if (e2) throw e2;

    const { count: remainingPending } = await context.supabase
      .from("scheduled_tasks")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", task.campaign_id)
      .eq("status", "pendente");

    if ((remainingPending ?? 0) === 0) {
      await context.supabase.from("campaigns").update({ status: "concluida" }).eq("id", task.campaign_id);
    } else {
      await context.supabase
        .from("campaigns")
        .update({ status: "em_andamento" })
        .eq("id", task.campaign_id)
        .in("status", ["pronta", "rascunho", "em_preparacao", "aguardando_revisao"]);
    }

    return {
      postId: result.postId,
      postUrl: result.postUrl,
      pageName: page.name,
      scheduled: result.scheduledUnix !== null,
    };
  });
