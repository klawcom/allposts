export type MarketplaceId = "mercado_livre" | "aliexpress" | "shopee" | "tiktok_shop" | "temu";

export type MarketplaceInfo = {
  id: MarketplaceId;
  name: string;
  inLabel: string;
  shortTag: string;
  badgeClass: string;
  samplePlaceholder: string;
};

export const MARKETPLACES: Record<MarketplaceId, MarketplaceInfo> = {
  mercado_livre: {
    id: "mercado_livre",
    name: "Mercado Livre",
    inLabel: "no Mercado Livre",
    shortTag: "mercado-livre",
    badgeClass: "border-yellow-500/40 bg-yellow-500/15 text-yellow-200",
    samplePlaceholder: "https://mercadolivre.com/sec/...",
  },
  aliexpress: {
    id: "aliexpress",
    name: "AliExpress",
    inLabel: "no AliExpress",
    shortTag: "aliexpress",
    badgeClass: "border-orange-500/40 bg-orange-500/15 text-orange-200",
    samplePlaceholder: "https://s.click.aliexpress.com/e/...",
  },
  shopee: {
    id: "shopee",
    name: "Shopee",
    inLabel: "na Shopee",
    shortTag: "shopee",
    badgeClass: "border-rose-500/40 bg-rose-500/15 text-rose-200",
    samplePlaceholder: "https://s.shopee.com.br/...",
  },
  tiktok_shop: {
    id: "tiktok_shop",
    name: "TikTok Shop",
    inLabel: "no TikTok Shop",
    shortTag: "tiktok-shop",
    badgeClass: "border-cyan-500/40 bg-cyan-500/15 text-cyan-200",
    samplePlaceholder: "https://vt.tiktok.com/...",
  },
  temu: {
    id: "temu",
    name: "Temu",
    inLabel: "na Temu",
    shortTag: "temu",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-200",
    samplePlaceholder: "https://temu.to/...",
  },
};

export const MARKETPLACE_LIST: MarketplaceInfo[] = Object.values(MARKETPLACES);

function matchesHost(hostname: string, domains: string[]): boolean {
  const host = hostname.toLowerCase();
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** Identifies the affiliate marketplace from a product or affiliate URL. */
export function detectMarketplaceFromUrl(rawUrl: string | null | undefined): MarketplaceId | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!/^https?:$/i.test(parsed.protocol)) return null;
    const host = parsed.hostname.toLowerCase();
    if (matchesHost(host, ["mercadolivre.com.br", "mercadolivre.com", "mercadolibre.com", "mercadolibre.com.ar", "mercadolibre.com.mx", "meli.la", "mercado.li"])) {
      return "mercado_livre";
    }
    if (matchesHost(host, ["aliexpress.com", "aliexpress.us", "aliexpress.ru"])) {
      return "aliexpress";
    }
    if (matchesHost(host, ["shopee.com.br", "shopee.com", "shp.ee", "shope.ee"])) {
      return "shopee";
    }
    if (matchesHost(host, ["tiktok.com", "tiktokv.com"])) {
      return "tiktok_shop";
    }
    if (matchesHost(host, ["temu.com", "temu.to"])) {
      return "temu";
    }
    return null;
  } catch {
    return null;
  }
}

export type MarketplaceProductRef = {
  affiliate_url?: string | null | undefined;
  product_url?: string | null | undefined;
  notes?: string | null | undefined;
};

/** Resolves a product's marketplace from its affiliate URL, product URL, or import notes. */
export function detectProductMarketplace(product: MarketplaceProductRef): MarketplaceId | null {
  const fromAffiliate = detectMarketplaceFromUrl(product.affiliate_url);
  if (fromAffiliate) return fromAffiliate;
  const fromProduct = detectMarketplaceFromUrl(product.product_url);
  if (fromProduct) return fromProduct;
  const notes = product.notes?.toLowerCase() ?? "";
  if (notes.includes("mercado livre")) return "mercado_livre";
  if (notes.includes("aliexpress")) return "aliexpress";
  if (notes.includes("shopee")) return "shopee";
  if (notes.includes("tiktok shop")) return "tiktok_shop";
  if (notes.includes("temu")) return "temu";
  return null;
}

export function isSupportedAffiliateUrl(rawUrl: string): boolean {
  return detectMarketplaceFromUrl(rawUrl) !== null;
}

export function getMarketplaceInfo(id: MarketplaceId | null | undefined): MarketplaceInfo | null {
  return id ? MARKETPLACES[id] : null;
}

export function marketplaceUrgencyLabel(product: MarketplaceProductRef): string {
  const id = detectProductMarketplace(product);
  return id ? MARKETPLACES[id].inLabel : "na loja";
}

/** Builds concise social tags; always marks @mercadolivre whenever a product or link is from Mercado Livre. */
export function buildMarketplaceTags(
  product: MarketplaceProductRef,
  extraTags: string[] = [],
): string {
  const id = detectProductMarketplace(product);
  const base: string[] = [];
  if (id === "mercado_livre") {
    base.push("@mercadolivre", "#mercadolivre");
  } else if (id) {
    base.push(`#${MARKETPLACES[id].shortTag.replace(/-/g, "")}`);
  }
  base.push("#ofertas", "#achadinhos", "#promocao");

  const seen = new Set(base.map((t) => t.toLowerCase()));
  for (const raw of extraTags) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const tag = trimmed.startsWith("@") || trimmed.startsWith("#") ? trimmed : `#${trimmed.replace(/\s+/g, "")}`;
    if (tag.length < 2) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key) && !/afiliad|publi/i.test(key)) {
      seen.add(key);
      base.push(tag);
    }
  }
  return base.slice(0, 7).join(" ");
}

