export type MetaPageInfo = {
  id: string;
  name: string;
  link: string;
};

export const META_MIN_SCHEDULE_MINUTES = 10;
export const META_DEFAULT_RESCHEDULE_START_MINUTES = 15;
export const META_MAX_SCHEDULE_DAYS = 30;

/** Validates whether an authenticated user is allowed to use server-configured Meta Secrets. */
export function isMetaOwnerAuthorized(
  user: { id?: string | null; email?: string | null },
  config: { ownerEmail?: string | undefined; ownerUserId?: string | undefined },
): boolean {
  const allowedIds = (config.ownerUserId ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (user.id && allowedIds.includes(user.id)) return true;

  const allowedEmails = (config.ownerEmail ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (user.email && allowedEmails.includes(user.email.trim().toLowerCase())) return true;

  return false;
}

/** Validates Meta's native scheduling window (10 minutes to 30 days in the future). */
export function validateMetaScheduleTime(
  iso: string | null | undefined,
  nowMs = Date.now(),
): { ok: true; unixSeconds: number } | { ok: false; reason: string } {
  if (!iso) return { ok: false, reason: "Defina uma data e horário futuros para agendar no Facebook." };
  const targetMs = Date.parse(iso);
  if (!Number.isFinite(targetMs)) return { ok: false, reason: "Data de agendamento inválida." };
  const diffMin = (targetMs - nowMs) / 60_000;
  if (diffMin < META_MIN_SCHEDULE_MINUTES) {
    return {
      ok: false,
      reason: "A Meta exige pelo menos 10 minutos no futuro para agendar uma postagem. Use Publicar agora ou reprograme o horário.",
    };
  }
  if (diffMin > META_MAX_SCHEDULE_DAYS * 24 * 60) {
    return {
      ok: false,
      reason: "A Meta permite agendar no máximo até 30 dias no futuro.",
    };
  }
  return { ok: true, unixSeconds: Math.floor(targetMs / 1000) };
}

/** Detects whether a destination record represents a Facebook Group (manual assisted only). */
export function isFacebookGroupUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /facebook\.com\/groups\//i.test(url);
}

/** Matches a destination row against connected Meta Pages by URL/ID or normalized name. */
export function matchConnectedMetaPage(
  destination: { name?: string | null; url?: string | null; category?: string | null } | null | undefined,
  pages: MetaPageInfo[],
): MetaPageInfo | null {
  if (!destination || pages.length === 0) return null;
  const url = (destination.url ?? "").trim();
  if (isFacebookGroupUrl(url)) return null;

  if (url) {
    const byIdInUrl = pages.find((p) => url.includes(p.id) || (p.link && url.toLowerCase().includes(p.link.toLowerCase())));
    if (byIdInUrl) return byIdInUrl;
  }

  const normalizedName = (destination.name ?? "").trim().toLowerCase();
  if (normalizedName) {
    const byName = pages.find((p) => p.name.trim().toLowerCase() === normalizedName);
    if (byName) return byName;
  }

  if (destination.category === "Página do Facebook" && pages.length === 1) {
    return pages[0] ?? null;
  }
  return null;
}

export type PageScheduleCandidate = {
  id: string;
  scheduled_for: string | null;
};

export type PlannedPageScheduleItem = {
  taskId: string;
  scheduledForIso: string;
  adjusted: boolean;
};

/**
 * Plans valid Meta Graph API native schedule timestamps (>= 15 min in the future, <= 30 days)
 * for a sequence of Page tasks. Preserves valid future slots in order unless `forceStartFromNow`
 * is true, and shifts missing/past/too-near slots forward by randomized intervals.
 */
export function planPageScheduleTimes(
  tasks: PageScheduleCandidate[],
  options: {
    minIntervalMinutes?: number;
    maxIntervalMinutes?: number;
    nowMs?: number;
    forceStartFromNow?: boolean;
    startLeadMinutes?: number;
    rand?: () => number;
  } = {},
): PlannedPageScheduleItem[] {
  const nowMs = options.nowMs ?? Date.now();
  const leadMin = Math.max(
    META_MIN_SCHEDULE_MINUTES + 2,
    Math.floor(options.startLeadMinutes ?? META_DEFAULT_RESCHEDULE_START_MINUTES),
  );
  const minStep = Math.max(1, Math.floor(options.minIntervalMinutes ?? 10));
  const maxStep = Math.max(minStep, Math.floor(options.maxIntervalMinutes ?? Math.max(minStep, 20)));
  const rand = options.rand ?? Math.random;
  const maxAllowedMs = nowMs + META_MAX_SCHEDULE_DAYS * 24 * 60 * 60_000 - 60_000;

  let nextMinMs = nowMs + leadMin * 60_000;
  return tasks.map((task) => {
    const existingMs = task.scheduled_for ? Date.parse(task.scheduled_for) : Number.NaN;
    const canKeepExisting =
      !options.forceStartFromNow &&
      Number.isFinite(existingMs) &&
      existingMs >= nextMinMs &&
      existingMs <= maxAllowedMs;

    const targetMs = canKeepExisting ? existingMs : nextMinMs;
    if (targetMs > maxAllowedMs) {
      throw new Error(
        "A fila ultrapassa o limite máximo da Meta de 30 dias para agendamento. Reduza o intervalo ou divida a fila.",
      );
    }
    const scheduledForIso = new Date(targetMs).toISOString();
    const stepMin = Math.round(minStep + (maxStep - minStep) * rand());
    nextMinMs = targetMs + Math.max(1, stepMin) * 60_000;
    return { taskId: task.id, scheduledForIso, adjusted: !canKeepExisting };
  });
}

/**
 * Selects pending tasks whose destination targets a connected Meta Page.
 * Facebook Group URLs are strictly excluded so Groups always remain human-assisted.
 */
export function eligibleBatchPageTasks<
  T extends {
    id: string;
    status: string;
    groups?: { name?: string | null; url?: string | null; category?: string | null } | null;
  },
>(
  tasks: T[],
  pages: MetaPageInfo[],
  selectedPageId?: string,
  currentTaskId?: string | null,
): { task: T; pageId: string }[] {
  if (pages.length === 0) return [];
  const validPageIds = new Set(pages.map((p) => p.id));
  const fallbackId = selectedPageId && validPageIds.has(selectedPageId) ? selectedPageId : undefined;
  const out: { task: T; pageId: string }[] = [];

  for (const task of tasks) {
    if (task.status !== "pendente") continue;
    if (isFacebookGroupUrl(task.groups?.url)) continue;

    const matched = matchConnectedMetaPage(task.groups, pages);
    if (matched) {
      const chosenId = task.id === currentTaskId && fallbackId ? fallbackId : matched.id;
      out.push({ task, pageId: chosenId });
      continue;
    }

    if (fallbackId && (task.groups?.category === "Página do Facebook" || task.id === currentTaskId)) {
      out.push({ task, pageId: fallbackId });
    }
  }
  return out;
}

/** Formats a Meta Graph API post ID into a clickable Facebook URL. */
export function metaPostUrl(pageId: string, rawPostId: string): string {
  const clean = rawPostId.trim();
  if (!clean) return `https://www.facebook.com/${pageId}`;
  return `https://www.facebook.com/${clean}`;
}

/** Translates common Meta Graph API error payloads into safe, actionable Portuguese errors. */
export function formatMetaGraphError(payload: unknown): string {
  const err = (payload as { error?: { message?: string; code?: number; error_subcode?: number } })?.error;
  const code = err?.code;
  const msg = err?.message ?? "";
  if (code === 190) {
    return "Token da Página do Facebook expirado ou inválido. Gere um novo Page Access Token no Meta for Developers e atualize META_PAGE_ACCESS_TOKEN nas Secrets.";
  }
  if (code === 200 || code === 10) {
    return "Permissão insuficiente na Meta. Confirme que o token tem pages_manage_posts e pages_read_engagement para esta Página.";
  }
  if (code === 100 && /schedule/i.test(msg)) {
    return "A Meta exige que o agendamento da Página esteja entre 10 minutos e 30 dias no futuro.";
  }
  if (msg) return `Meta Graph API: ${msg}`;
  return "Não foi possível concluir a publicação na Página do Facebook.";
}
