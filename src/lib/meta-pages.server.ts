import {
  formatMetaGraphError,
  isMetaOwnerAuthorized,
  metaPostUrl,
  validateMetaScheduleTime,
  type MetaPageInfo,
} from "./meta-pages";

const META_GRAPH_VERSION = "v22.0";
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export type MetaPageCredential = MetaPageInfo & { accessToken: string };

export type MetaMediaBlob = {
  blob: Blob;
  filename: string;
  isVideo?: boolean;
};

export type MetaServerStatus = {
  hasToken: boolean;
  hasOwnerGuard: boolean;
  authorized: boolean;
  configured: boolean;
};

export function readMetaEnvConfig(env: Record<string, string | undefined> = process.env) {
  const pagesJson = env["META_PAGES_JSON"]?.trim();
  const pageToken = env["META_PAGE_ACCESS_TOKEN"]?.trim();
  const pageId = env["META_PAGE_ID"]?.trim();
  const ownerEmail = env["META_OWNER_EMAIL"]?.trim();
  const ownerUserId = env["META_OWNER_USER_ID"]?.trim();
  return { pagesJson, pageToken, pageId, ownerEmail, ownerUserId };
}

export function getMetaServerStatus(
  user: { id?: string | null; email?: string | null },
  env: Record<string, string | undefined> = process.env,
): MetaServerStatus {
  const cfg = readMetaEnvConfig(env);
  const hasToken = Boolean(cfg.pagesJson || cfg.pageToken);
  const hasOwnerGuard = Boolean(cfg.ownerEmail || cfg.ownerUserId);
  const authorized = hasToken && hasOwnerGuard && isMetaOwnerAuthorized(user, { ownerEmail: cfg.ownerEmail, ownerUserId: cfg.ownerUserId });
  return {
    hasToken,
    hasOwnerGuard,
    authorized,
    configured: authorized,
  };
}

function parseMetaPagesJson(raw: string): MetaPageCredential[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) throw new Error("META_PAGES_JSON deve ser um array JSON.");
  return parsed
    .map((item) => {
      const obj = item as Record<string, unknown>;
      const id = typeof obj["id"] === "string" ? obj["id"].trim() : "";
      const accessToken = typeof obj["token"] === "string" ? obj["token"].trim() : typeof obj["accessToken"] === "string" ? obj["accessToken"].trim() : "";
      const name = typeof obj["name"] === "string" && obj["name"].trim() ? obj["name"].trim() : `Página ${id}`;
      const link = typeof obj["link"] === "string" && obj["link"].trim() ? obj["link"].trim() : `https://www.facebook.com/${id}`;
      if (!id || !accessToken) return null;
      return { id, name, link, accessToken };
    })
    .filter((p): p is MetaPageCredential => p !== null);
}

/** Resolves all Facebook Pages accessible via the configured server Meta secrets. Tokens never leave the server. */
export async function resolveMetaPages(
  user: { id?: string | null; email?: string | null },
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch,
): Promise<MetaPageCredential[]> {
  const cfg = readMetaEnvConfig(env);
  if (!cfg.pagesJson && !cfg.pageToken) return [];
  if (!cfg.ownerEmail && !cfg.ownerUserId) {
    throw new Error("Por segurança, defina META_OWNER_EMAIL nas Secrets do Lovable com o e-mail da sua conta.");
  }
  if (!isMetaOwnerAuthorized(user, { ownerEmail: cfg.ownerEmail, ownerUserId: cfg.ownerUserId })) {
    throw new Error("Sua conta não está autorizada a usar as credenciais de Página configuradas neste servidor.");
  }

  if (cfg.pagesJson) {
    return parseMetaPagesJson(cfg.pagesJson);
  }

  const token = cfg.pageToken!;
  // Try /me/accounts first in case the secret holds a User Access Token managing one or more Pages.
  const accountsUrl = `${META_GRAPH_BASE}/me/accounts?fields=id,name,access_token,link&access_token=${encodeURIComponent(token)}`;
  const accountsRes = await fetcher(accountsUrl, { signal: AbortSignal.timeout(15_000) });
  if (accountsRes.ok) {
    const accountsJson = (await accountsRes.json()) as {
      data?: { id?: string; name?: string; access_token?: string; link?: string }[];
    };
    const listed = (accountsJson.data ?? [])
      .filter((p) => p.id && p.access_token)
      .map((p) => ({
        id: p.id!,
        name: p.name?.trim() || `Página ${p.id}`,
        link: p.link?.trim() || `https://www.facebook.com/${p.id}`,
        accessToken: p.access_token!,
      }));
    if (listed.length > 0) {
      return cfg.pageId ? listed.filter((p) => p.id === cfg.pageId) : listed;
    }
  }

  // Otherwise treat META_PAGE_ACCESS_TOKEN as a direct Page Access Token and resolve Page info via /me or /{META_PAGE_ID}.
  const node = cfg.pageId || "me";
  const pageUrl = `${META_GRAPH_BASE}/${encodeURIComponent(node)}?fields=id,name,link&access_token=${encodeURIComponent(token)}`;
  const pageRes = await fetcher(pageUrl, { signal: AbortSignal.timeout(15_000) });
  const pageJson = (await pageRes.json()) as { id?: string; name?: string; link?: string; error?: unknown };
  if (!pageRes.ok || !pageJson.id) {
    throw new Error(formatMetaGraphError(pageJson));
  }
  return [
    {
      id: pageJson.id,
      name: pageJson.name?.trim() || `Página ${pageJson.id}`,
      link: pageJson.link?.trim() || `https://www.facebook.com/${pageJson.id}`,
      accessToken: token,
    },
  ];
}

async function metaGraphPost(url: string, body: FormData | URLSearchParams, fetcher: typeof fetch) {
  const res = await fetcher(url, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; post_id?: string; error?: unknown };
  if (!res.ok || (!json.id && !json.post_id)) {
    throw new Error(formatMetaGraphError(json));
  }
  return json;
}

/** Publishes or natively schedules a post (text, link, single photo, or multi-photo) on an official Facebook Page. */
export async function publishToMetaGraphPage(
  input: {
    page: MetaPageCredential;
    message: string;
    link?: string | null;
    media?: MetaMediaBlob[];
    scheduledForIso?: string | null;
  },
  fetcher: typeof fetch = fetch,
): Promise<{ postId: string; postUrl: string; scheduledUnix: number | null }> {
  const message = input.message.trim();
  if (!message) throw new Error("Escreva o texto da publicação antes de enviar para a Página.");

  let scheduledUnix: number | null = null;
  if (input.scheduledForIso) {
    const check = validateMetaScheduleTime(input.scheduledForIso);
    if (!check.ok) throw new Error(check.reason);
    scheduledUnix = check.unixSeconds;
  }

  const images = (input.media ?? []).filter((m) => !m.isVideo);
  const videos = (input.media ?? []).filter((m) => m.isVideo);
  const { id: pageId, accessToken } = input.page;

  // Single video post via /{pageId}/videos when no images are attached
  if (images.length === 0 && videos.length > 0) {
    const vid = videos[0]!;
    const form = new FormData();
    form.append("source", vid.blob, vid.filename);
    form.append("description", message);
    form.append("access_token", accessToken);
    if (scheduledUnix !== null) {
      form.append("published", "false");
      form.append("scheduled_publish_time", String(scheduledUnix));
    }
    const json = await metaGraphPost(`${META_GRAPH_BASE}/${encodeURIComponent(pageId)}/videos`, form, fetcher);
    const postId = json.id!;
    return { postId, postUrl: metaPostUrl(pageId, postId), scheduledUnix };
  }

  // Single photo post via /{pageId}/photos
  if (images.length === 1) {
    const img = images[0]!;
    const form = new FormData();
    form.append("source", img.blob, img.filename);
    form.append("message", message);
    form.append("access_token", accessToken);
    if (scheduledUnix !== null) {
      form.append("published", "false");
      form.append("scheduled_publish_time", String(scheduledUnix));
    }
    const json = await metaGraphPost(`${META_GRAPH_BASE}/${encodeURIComponent(pageId)}/photos`, form, fetcher);
    const postId = json.post_id ?? json.id!;
    return { postId, postUrl: metaPostUrl(pageId, postId), scheduledUnix };
  }

  // Multi-photo post: upload unpublished photos first, then publish /feed with attached_media
  if (images.length > 1) {
    const uploadedIds: string[] = [];
    for (const img of images.slice(0, 10)) {
      const form = new FormData();
      form.append("source", img.blob, img.filename);
      form.append("published", "false");
      form.append("access_token", accessToken);
      const photoRes = await metaGraphPost(`${META_GRAPH_BASE}/${encodeURIComponent(pageId)}/photos`, form, fetcher);
      uploadedIds.push(photoRes.id!);
    }
    const params = new URLSearchParams();
    params.set("message", message);
    uploadedIds.forEach((mediaId, idx) => {
      params.set(`attached_media[${idx}]`, JSON.stringify({ media_fbid: mediaId }));
    });
    params.set("access_token", accessToken);
    if (scheduledUnix !== null) {
      params.set("published", "false");
      params.set("scheduled_publish_time", String(scheduledUnix));
    }
    const json = await metaGraphPost(`${META_GRAPH_BASE}/${encodeURIComponent(pageId)}/feed`, params, fetcher);
    const postId = json.id!;
    return { postId, postUrl: metaPostUrl(pageId, postId), scheduledUnix };
  }

  // Text / link post via /{pageId}/feed
  const params = new URLSearchParams();
  params.set("message", message);
  if (input.link && !message.includes(input.link)) {
    params.set("link", input.link);
  }
  params.set("access_token", accessToken);
  if (scheduledUnix !== null) {
    params.set("published", "false");
    params.set("scheduled_publish_time", String(scheduledUnix));
  }
  const json = await metaGraphPost(`${META_GRAPH_BASE}/${encodeURIComponent(pageId)}/feed`, params, fetcher);
  const postId = json.id!;
  return { postId, postUrl: metaPostUrl(pageId, postId), scheduledUnix };
}
