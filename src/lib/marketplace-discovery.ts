import { detectMarketplaceFromUrl, getMarketplaceInfo, type MarketplaceId } from "./marketplace";
import { cleanCanonicalUrl } from "./product-import.server";

export type DiscoveryMode = "virais" | "mais_vendidos" | "mais_curtidos" | "ofertas";
export type MarketplaceFilter = "all" | MarketplaceId;

export const DISCOVERY_MODE_LABELS: Record<DiscoveryMode, { label: string; queryTerms: string; hint: string }> = {
  virais: {
    label: "Mais virais / Achadinhos",
    queryTerms: '(viral OR achadinhos OR "em alta" OR bombando OR tendencia)',
    hint: "Busca produtos em destaque nas redes e achadinhos populares.",
  },
  mais_vendidos: {
    label: "Mais vendidos",
    queryTerms: '("mais vendidos" OR "mais vendido" OR bestseller OR "top vendas")',
    hint: "Prioriza páginas de ranking e produtos com alto volume de vendas.",
  },
  mais_curtidos: {
    label: "Mais curtidos / Melhor avaliados",
    queryTerms: '("mais curtidos" OR "melhor avaliado" OR "mais desejados" OR "5 estrelas" OR favoritos)',
    hint: "Foca em produtos bem avaliados, curtidos e desejados.",
  },
  ofertas: {
    label: "Ofertas e promoções",
    queryTerms: '(oferta OR promocao OR desconto OR "oferta do dia" OR cupom)',
    hint: "Procura ofertas ativas e produtos com desconto anunciado.",
  },
};

const STORE_SITE_FILTERS: Record<MarketplaceId, string> = {
  mercado_livre: "(site:produto.mercadolivre.com.br OR site:mercadolivre.com.br/p/ OR site:mercadolivre.com.br/mais-vendidos)",
  aliexpress: "site:pt.aliexpress.com/item",
  shopee: "site:shopee.com.br",
  tiktok_shop: "(site:shop.tiktok.com OR site:tiktok.com)",
  temu: "site:temu.com",
};

const IGNORED_PATH_PATTERNS = /\/(?:help|ajuda|login|signin|register|cart|checkout|politica|privacy|terms|contato|blog|institucional|about|sobre)\b/i;

export type DiscoveredMarketplaceProduct = {
  title: string;
  url: string;
  marketplace: MarketplaceId;
  marketplaceName: string;
  highlight: string;
  priceText: string | null;
};

export function buildMarketplaceSearchQueries(input: {
  marketplace: MarketplaceFilter;
  mode: DiscoveryMode;
  query: string;
}): string[] {
  const keyword = input.query.trim();
  const modeTerms = DISCOVERY_MODE_LABELS[input.mode].queryTerms;

  if (input.marketplace === "all") {
    const stores: MarketplaceId[] = ["mercado_livre", "aliexpress", "shopee", "tiktok_shop", "temu"];
    return stores.map((id) =>
      [STORE_SITE_FILTERS[id], keyword, modeTerms].filter(Boolean).join(" ").slice(0, 500),
    );
  }

  const site = STORE_SITE_FILTERS[input.marketplace];
  const queries = [
    [site, keyword, modeTerms].filter(Boolean).join(" ").slice(0, 500),
  ];
  if (keyword) {
    queries.push([site, keyword].filter(Boolean).join(" ").slice(0, 500));
  }
  return [...new Set(queries)];
}

function extractBrlSnippet(text: string): string | null {
  const match = text.match(/R\$\s*\d{1,3}(?:\.\d{3})*(?:,\d{2})?/i);
  return match ? match[0].replace(/\s+/g, " ").trim() : null;
}

function isLikelyProductUrl(url: string, marketplace: MarketplaceId): boolean {
  if (IGNORED_PATH_PATTERNS.test(url)) return false;
  if (marketplace === "mercado_livre") {
    return /\/p\/MLB|MLB-?\d+|\/up\/MLBU|mercadolivre\.com\.br\/[^/]+/i.test(url);
  }
  if (marketplace === "aliexpress") {
    return /\/item\/\d+\.html|s\.click\.aliexpress\.com/i.test(url);
  }
  if (marketplace === "shopee") {
    return /-i\.\d+\.\d+|\/product\/\d+\/\d+|s\.shopee\.com\.br|shp\.ee/i.test(url);
  }
  if (marketplace === "tiktok_shop") {
    return /shop\.tiktok\.com|\/product\/|\/shop|vt\.tiktok\.com|vm\.tiktok\.com/i.test(url);
  }
  if (marketplace === "temu") {
    return /-g-\d+\.html|goods_id=|temu\.to/i.test(url);
  }
  return true;
}

export type RawSearchRow = { url?: unknown; title?: unknown; description?: unknown };

export function filterMarketplaceSearchResults(
  rows: RawSearchRow[],
  targetMarketplace: MarketplaceFilter,
): DiscoveredMarketplaceProduct[] {
  const seen = new Set<string>();
  const items: DiscoveredMarketplaceProduct[] = [];

  for (const row of rows) {
    if (typeof row.url !== "string" || typeof row.title !== "string") continue;
    const cleanedUrl = cleanCanonicalUrl(row.url.trim());
    const marketplace = detectMarketplaceFromUrl(cleanedUrl);
    if (!marketplace) continue;
    if (targetMarketplace !== "all" && marketplace !== targetMarketplace) continue;
    if (!isLikelyProductUrl(cleanedUrl, marketplace)) continue;
    if (seen.has(cleanedUrl)) continue;

    const info = getMarketplaceInfo(marketplace);
    if (!info) continue;
    const rawTitle = row.title
      .replace(/\s*[-|–]\s*(?:Mercado Livre|AliExpress(?:\s+\d+)?|Shopee Brasil|Temu(?:\s+Brasil)?|TikTok(?:\s+Shop)?)\s*$/i, "")
      .trim();
    if (!rawTitle || rawTitle.length < 4) continue;

    const desc = typeof row.description === "string" ? row.description.trim() : "";
    seen.add(cleanedUrl);
    items.push({
      title: rawTitle.slice(0, 180),
      url: cleanedUrl,
      marketplace,
      marketplaceName: info.name,
      highlight: desc.slice(0, 240),
      priceText: extractBrlSnippet(`${rawTitle} ${desc}`),
    });
  }

  return items;
}

/** Extracts direct product links from scraped Mercado Livre ranking pages (e.g. /mais-vendidos, /ofertas). */
export function extractMercadoLivreRankingLinks(html: string): RawSearchRow[] {
  const out: RawSearchRow[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = match[1]?.trim();
    const inner = match[2]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
    if (!href || !/^https?:\/\//i.test(href)) continue;
    if (!/mercadolivre\.com\.br\/.*?(?:MLB-?\d+|\/p\/MLB|\/up\/MLBU)/i.test(href)) continue;
    const clean = cleanCanonicalUrl(href);
    if (seen.has(clean)) continue;
    if (inner.length < 8) continue;
    seen.add(clean);
    out.push({
      url: clean,
      title: inner.slice(0, 160),
      description: "Listado na página pública de destaques do Mercado Livre.",
    });
    if (out.length >= 20) break;
  }
  return out;
}

