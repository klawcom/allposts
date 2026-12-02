import { buildMarketplaceTags, detectProductMarketplace, type MarketplaceProductRef } from "./marketplace";

export type QueueItem = { product_id: string; group_id: string; scheduled_for: string | null; position: number };

/**
 * Builds one task per product×group pair, skipping pairs already queued.
 * Tasks are spaced `intervalMin` minutes apart starting at `start` (null start → unscheduled).
 */
export function buildQueue(productIds: string[], groupIds: string[], start: Date | null, interval: number | { min: number; max: number }, existing: { product_id: string | null; group_id: string | null }[] = [], rand: () => number = Math.random): QueueItem[] {
  const { min, max } = typeof interval === "number" ? { min: interval, max: interval } : interval;
  let offsetMin = 0;
  const taken = new Set(existing.map((e) => `${e.product_id}|${e.group_id}`));
  const out: QueueItem[] = [];
  let i = existing.length;
  for (const g of groupIds) for (const p of productIds) {
    if (taken.has(`${p}|${g}`)) continue;
    taken.add(`${p}|${g}`);
    if (out.length > 0 || existing.length > 0) offsetMin += Math.round(min + (Math.max(max, min) - min) * rand());
    out.push({ product_id: p, group_id: g, position: i, scheduled_for: start ? new Date(start.getTime() + offsetMin * 60000).toISOString() : null });
    i++;
  }
  return out;
}

/** Groups that received a publication less than `hours` ago (frequency alert). */
export function recentlyPostedGroups(logs: { group_id: string | null; created_at: string; status: string }[], hours: number, now = Date.now()) {
  const limit = now - hours * 3600000;
  return new Set(logs.filter((l) => l.status === "publicado" && l.group_id && new Date(l.created_at).getTime() >= limit).map((l) => l.group_id!));
}

/** Removes affiliate-link or commission disclosure clauses from post captions. */
export function stripAffiliateDisclosure(text: string): string {
  return text
    .replace(/\n?\s*(?:#publi\b\s*)?(?:link de afiliado\s*:?\s*)?posso receber comiss[ãa]o[^.\n]*\.?/gi, "")
    .replace(/\b(?:esse|este)\s+[ée]\s+um\s+link de afiliado\b\.?/gi, "")
    .replace(/\blink de afiliado\b/gi, "link da oferta")
    .replace(/(^|\s)#publi\b/gi, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Ensures concise caption rules: CTA + link + tags (always tagging @mercadolivre for Mercado Livre) without affiliate phrasing. */
export function finalizeOfferCaption(
  rawText: string,
  options: {
    link?: string | null | undefined;
    product?: MarketplaceProductRef | undefined;
    extraTags?: string[] | undefined;
  } = {},
): string {
  const link = options.link?.trim() || null;
  let cleaned = stripAffiliateDisclosure(rawText);

  if (link && !cleaned.includes(link)) {
    cleaned = cleaned ? `⚡ Compre agora 👉 ${link}\n\n${cleaned}` : `⚡ Oferta imperdível! Compre agora 👉 ${link}`;
  }

  const probe: MarketplaceProductRef = {
    affiliate_url: link ?? options.product?.affiliate_url,
    product_url: options.product?.product_url,
    notes: options.product?.notes,
  };
  const isMl = detectProductMarketplace(probe) === "mercado_livre";
  const hasHash = /#\w+/.test(cleaned);
  const hasMlMention = /@mercadolivre\b/i.test(cleaned);

  if (!hasHash) {
    const tags = buildMarketplaceTags(probe, options.extraTags);
    return cleaned ? `${cleaned}\n\n${tags}` : tags;
  }

  if (isMl && !hasMlMention) {
    return `${cleaned}\n@mercadolivre`;
  }
  return cleaned;
}

/** Short default caption (CTA + link + tags) to pair with 16:9 creatives. Never invents data or affiliate disclaimers. */
export function defaultPostText(p: {
  name: string;
  promo_price: number | null;
  original_price: number | null;
  discount_percent: number | null;
  affiliate_url: string | null;
  product_url: string | null;
  notes?: string | null | undefined;
}) {
  const link = p.affiliate_url?.trim() || p.product_url?.trim() || null;
  const ctaLine = link
    ? `⚡ Oferta imperdível! Compre agora 👉 ${link}`
    : "🔥 Oferta imperdível! Não perca hoje 👇";
  const tags = buildMarketplaceTags({ affiliate_url: p.affiliate_url, product_url: p.product_url, notes: p.notes });
  return `${ctaLine}\n\n${tags}`;
}

export type PostVariationInput = {
  hook_line?: string | undefined;
  title?: string | undefined;
  body?: string | undefined;
  benefits?: string[] | undefined;
  cta: string;
  tags?: string[] | undefined;
};

/** Formats an AI variation focusing on CTA + link + short tags (with @mercadolivre when Mercado Livre). */
export function formatVariationPost(
  v: PostVariationInput,
  fallbackLink?: string | null,
  product?: MarketplaceProductRef,
): string {
  const link = fallbackLink?.trim() || null;
  let firstLine = stripAffiliateDisclosure(v.hook_line?.trim() ?? "");
  if (link && firstLine && !firstLine.includes(link)) {
    firstLine = `${firstLine} 👉 ${link}`;
  } else if (link && !firstLine && !v.title?.includes(link)) {
    firstLine = `⚡ Oferta imperdível! Compre agora 👉 ${link}`;
  }
  const parts = [
    firstLine || null,
    v.title?.trim() || null,
    v.body?.trim() || null,
    v.benefits?.length ? "\n" + v.benefits.map((b) => `✅ ${b}`).join("\n") : null,
    v.cta?.trim() || null,
  ].filter((x): x is string => Boolean(x));

  const joined = stripAffiliateDisclosure(parts.join("\n").replace(/\n{3,}/g, "\n\n"));
  return finalizeOfferCaption(joined, {
    link,
    product: product ?? { affiliate_url: link },
    extraTags: v.tags,
  });
}

/** Picks posts in rotation per product: the n-th task of a product gets its (n mod count)-th text. */
export function rotatePosts(items: { product_id: string }[], posts: { id: string; product_id: string | null }[], already: Record<string, number> = {}) {
  const counter: Record<string, number> = { ...already };
  return items.map((it) => {
    const list = posts.filter((p) => p.product_id === it.product_id);
    const n = counter[it.product_id] ?? 0;
    counter[it.product_id] = n + 1;
    return list.length ? list[n % list.length]!.id : null;
  });
}

/** Counts publications marked today (local day) for the daily limit. */
export function publishedToday(logs: { created_at: string; status: string }[], now = new Date()) {
  return logs.filter((l) => l.status === "publicado" && new Date(l.created_at).toDateString() === now.toDateString()).length;
}

export type MediaRef = { id: string; product_id: string | null; campaign_id?: string | null };

/**
 * Resolves effective media for a scheduled task:
 * - Explicit `selected_media_ids` array on the task (including `[]`) overrides campaign media.
 * - `null` inherits `campaignSelectedIds` filtered to the task's product or generic campaign media (`product_id === null`).
 */
export function resolveTaskMedia<T extends MediaRef>(
  task: { product_id: string | null; selected_media_ids: string[] | null },
  campaignSelectedIds: string[],
  media: T[],
): T[] {
  const byId = new Map(media.map((m) => [m.id, m]));
  if (task.selected_media_ids !== null) {
    return task.selected_media_ids.map((id) => byId.get(id)).filter((m): m is T => !!m);
  }
  return campaignSelectedIds
    .map((id) => byId.get(id))
    .filter((m): m is T => !!m && (m.product_id === null || m.product_id === task.product_id));
}

/** Sorts media so items linked to the target products/campaign appear first. */
export function rankMediaForSelection<T extends MediaRef>(
  media: T[],
  productIds: string[],
  campaignId?: string | null,
): T[] {
  const prodSet = new Set(productIds);
  const score = (m: T) => {
    if (m.product_id && prodSet.has(m.product_id)) return 0;
    if (campaignId && m.campaign_id === campaignId) return 1;
    if (m.product_id === null) return 2;
    return 3;
  };
  return [...media].sort((a, b) => score(a) - score(b));
}

/** Validates and normalizes an external http(s) URL (adds https:// for bare domain inputs like facebook.com/...). */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : null;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Parses one pasted Facebook group/page URL or group slug into a readable name and normalized URL. */
export function parseDestinationLine(line: string): { nome: string; url: string } {
  const trimmed = line.trim();
  const normalized = safeExternalUrl(trimmed) ?? `https://www.facebook.com/groups/${trimmed}`;
  try {
    const parsed = new URL(normalized);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const rawSlug =
      parts[0]?.toLowerCase() === "groups" && parts[1]
        ? parts[1]
        : parts[0] && parts[0].toLowerCase() !== "profile.php"
          ? parts[0]
          : parsed.searchParams.get("id") || trimmed;
    const nome = decodeURIComponent(rawSlug).replace(/[-_.]+/g, " ").trim() || trimmed;
    return { nome, url: parsed.toString() };
  } catch {
    return { nome: trimmed, url: normalized };
  }
}
