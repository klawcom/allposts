import { marketplaceUrgencyLabel } from "./marketplace";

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

/** Default text for a product when no saved post exists. Never invents data: only uses stored fields. */
export function defaultPostText(p: { name: string; promo_price: number | null; original_price: number | null; discount_percent: number | null; affiliate_url: string | null; product_url: string | null; notes?: string | null }) {
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const link = p.affiliate_url ?? p.product_url;
  const store = marketplaceUrgencyLabel(p);
  const lines = [
    link ? `⚡ Garanta sua oferta agora 👉 ${link}` : "🔥 Oferta especial para você conferir 👇",
    `🛍️ ${p.name}`,
  ];
  if (p.promo_price != null && p.original_price != null) lines.push(`💸 De ${brl(p.original_price)} por ${brl(p.promo_price)}${p.discount_percent != null ? ` (-${p.discount_percent}%)` : ""}`);
  else if (p.promo_price ?? p.original_price) lines.push(`💸 Por ${brl((p.promo_price ?? p.original_price)!)}`);
  lines.push(`⏳ Oferta sujeita a alteração de preço e disponibilidade ${store} — aproveite enquanto está ativa!`);
  lines.push("#publi Link de afiliado: posso receber comissão por compras.");
  return lines.join("\n");
}

export type PostVariationInput = {
  hook_line?: string;
  title: string;
  body: string;
  benefits: string[];
  cta: string;
};

/** Formats an AI variation placing CTA + affiliate link on the first line when available. */
export function formatVariationPost(v: PostVariationInput, fallbackLink?: string | null): string {
  const link = fallbackLink?.trim() || null;
  let firstLine = v.hook_line?.trim() ?? "";
  if (link && firstLine && !firstLine.includes(link)) {
    firstLine = `${firstLine} 👉 ${link}`;
  } else if (link && !firstLine && !v.title.includes(link)) {
    firstLine = `⚡ Garanta sua oferta agora 👉 ${link}`;
  }
  const parts = [
    firstLine || null,
    v.title.trim(),
    "",
    v.body.trim(),
    v.benefits.length ? "\n" + v.benefits.map((b) => `✅ ${b}`).join("\n") : "",
    "",
    v.cta.trim(),
  ].filter((x): x is string => x !== null);
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim();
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
