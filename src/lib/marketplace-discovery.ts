import { detectMarketplaceFromUrl, getMarketplaceInfo, type MarketplaceId } from "./marketplace";
import { cleanCanonicalUrl } from "./product-import.server";

export type DiscoveryMode = "mais_vendidos" | "mais_relevantes" | "virais" | "mais_curtidos" | "ofertas";
export type MarketplaceFilter = "all" | MarketplaceId;

export const DISCOVERY_MODE_LABELS: Record<DiscoveryMode, { label: string; queryTerms: string; hint: string }> = {
  mais_vendidos: {
    label: "Mais vendidos",
    queryTerms: '("mais vendidos" OR "mais vendido" OR bestseller OR "top vendas")',
    hint: "Prioriza produtos ativos de catálogo e ranking de mais vendidos.",
  },
  mais_relevantes: {
    label: "Mais relevantes",
    queryTerms: '(original OR garantia OR "entrega full" OR "frete grátis")',
    hint: "Busca os anúncios ativos mais relevantes e bem posicionados na loja.",
  },
  virais: {
    label: "Mais virais / Achadinhos",
    queryTerms: '(viral OR achadinhos OR "em alta" OR bombando OR tendencia)',
    hint: "Busca produtos em destaque nas redes e achadinhos populares.",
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

const ML_EXCLUSIONS = '-"anúncio pausado" -"publicação pausada" -"compra internacional" -"envio internacional"';

const STORE_SITE_FILTERS: Record<MarketplaceId, string> = {
  mercado_livre: `(site:mercadolivre.com.br/p/ OR site:mercadolivre.com.br/*/up/MLBU) ${ML_EXCLUSIONS}`,
  aliexpress: "site:pt.aliexpress.com/item",
  shopee: "site:shopee.com.br",
  tiktok_shop: "(site:shop.tiktok.com OR site:tiktok.com)",
  temu: "site:temu.com",
};

const IGNORED_PATH_PATTERNS =
  /\/(?:help|ajuda|login|signin|register|cart|checkout|politica|privacy|terms|contato|blog|institucional|about|sobre|mais-vendidos|ofertas|cbt|captcha|gz)\b/i;

const PAUSED_OR_UNAVAILABLE_RX =
  /\b(?:an[úu]ncio\s+pausad[oa]|publica[cç][aã]o\s+pausad[oa]|esta\s+publica[cç][aã]o\s+foi\s+pausada|pausad[oa]|finalizad[oa]|indispon[íi]vel|esgotad[oa]|sem\s+estoque|n[ãa]o\s+est[áa]\s+mais\s+dispon[íi]vel)\b/i;

const INTERNATIONAL_RX =
  /\b(?:compra\s+internacional|produto\s+internacional|envio\s+internacional|enviado\s+d[aeo]\s+(?:china|exterior|estados\s+unidos|eua)|internacional\s*\|\s*mercado\s+livre|importado\s+da\s+china)\b/i;

export type DiscoveredMarketplaceProduct = {
  title: string;
  url: string;
  marketplace: MarketplaceId;
  marketplaceName: string;
  highlight: string;
  priceText: string | null;
};

export function toMercadoLivreSearchSlug(query: string): string {
  return query
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/\s+/g, "-");
}

export function buildMercadoLivreLiveUrl(mode: DiscoveryMode, query: string): string {
  const cleanQuery = query.trim();
  if (cleanQuery) {
    const slug = toMercadoLivreSearchSlug(cleanQuery);
    if (slug) {
      return `https://lista.mercadolivre.com.br/${slug}`;
    }
  }
  return mode === "ofertas"
    ? "https://www.mercadolivre.com.br/ofertas"
    : "https://www.mercadolivre.com.br/mais-vendidos";
}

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
  const queries = [[site, keyword, modeTerms].filter(Boolean).join(" ").slice(0, 500)];
  if (keyword) {
    queries.push([site, keyword].filter(Boolean).join(" ").slice(0, 500));
  }
  return [...new Set(queries)];
}

function extractBrlSnippet(text: string): string | null {
  const match = text.match(/R\$\s*\d{1,3}(?:\.\d{3})*(?:,\d{2})?/i);
  return match ? match[0].replace(/\s+/g, " ").trim() : null;
}

export function isPausedOrInternationalText(text: string, url = ""): boolean {
  if (/\/cbt\b|is_cbt=true/i.test(url)) return true;
  return PAUSED_OR_UNAVAILABLE_RX.test(text) || INTERNATIONAL_RX.test(text);
}

export function isLikelyProductUrl(url: string, marketplace: MarketplaceId): boolean {
  if (IGNORED_PATH_PATTERNS.test(url)) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (marketplace === "mercado_livre") {
      // Never accept search/list/category pages like lista.mercadolivre.com.br or /c/...
      if (host.startsWith("lista.")) return false;
      if (/^\/(?:c|s|jm)\b/i.test(path)) return false;
      return /\/p\/MLB\d+|\/up\/MLBU\d+|\/MLB-?\d+/i.test(path);
    }
    if (marketplace === "aliexpress") {
      return /\/item\/\d+\.html|s\.click\.aliexpress\.com/i.test(url);
    }
    if (marketplace === "shopee") {
      if (/\/search\b/i.test(path)) return false;
      return /-i\.\d+\.\d+|\/product\/\d+\/\d+|s\.shopee\.com\.br|shp\.ee/i.test(url);
    }
    if (marketplace === "tiktok_shop") {
      return /shop\.tiktok\.com|\/product\/|\/shop|vt\.tiktok\.com|vm\.tiktok\.com/i.test(url);
    }
    if (marketplace === "temu") {
      return /-g-\d+\.html|goods_id=|temu\.to/i.test(url);
    }
    return true;
  } catch {
    return false;
  }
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
    if (isPausedOrInternationalText(`${rawTitle} ${desc}`, cleanedUrl)) continue;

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

/** Extracts active, non-international product links and prices from live Mercado Livre listing/ranking HTML and Markdown. */
export function extractMercadoLivreListingItems(
  html: string,
  markdown = "",
  sourceNote = "Produto ativo listado no Mercado Livre.",
): RawSearchRow[] {
  const out: RawSearchRow[] = [];
  const seen = new Set<string>();

  const pushCandidate = (rawUrl: string, rawTitle: string, contextText: string) => {
    const clean = cleanCanonicalUrl(rawUrl.trim());
    if (seen.has(clean)) return;
    if (!isLikelyProductUrl(clean, "mercado_livre")) return;
    const title = rawTitle.replace(/\s+/g, " ").trim();
    if (title.length < 6 || /^ir para|^ver mais|^abrir|^saiba mais|^frete gr[áa]tis$/i.test(title)) return;
    if (isPausedOrInternationalText(`${title} ${contextText}`, clean)) return;

    const price = extractBrlSnippet(contextText);
    const description = price ? `${sourceNote} Preço visto na listagem: ${price}.` : sourceNote;
    seen.add(clean);
    out.push({
      url: clean,
      title: title.slice(0, 180),
      description,
    });
  };

  // 1. Parse card blocks in HTML when available (best isolation per product for price & international flags)
  const cardBlocks = html.split(/<(?:li|div)\b[^>]*class=["'][^"']*(?:ui-search-layout__item|poly-card|promotion-item)[^"']*["'][^>]*>/i);
  if (cardBlocks.length > 1) {
    for (const block of cardBlocks.slice(1, 60)) {
      const cardSlice = block.slice(0, 6000);
      const plainCard = cardSlice.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const linkMatch = cardSlice.match(
        /<a\b[^>]*href=["'](https?:\/\/[^"']*(?:\/p\/MLB\d+|\/up\/MLBU\d+|\/MLB-?\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i,
      );
      if (linkMatch?.[1]) {
        const innerTitle = linkMatch[2]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
        const titleAttr = linkMatch[0].match(/\btitle=["']([^"']+)["']/i)?.[1] ?? "";
        pushCandidate(linkMatch[1], innerTitle.length >= 6 ? innerTitle : titleAttr, plainCard);
      }
      if (out.length >= 25) break;
    }
  }

  // 2. Parse Markdown links [Title](https://...MLB...) with surrounding context window
  if (out.length < 20 && markdown) {
    for (const match of markdown.matchAll(/\[([^\]\n]{6,180})\]\((https?:\/\/[^\s)]+(?:\/p\/MLB\d+|\/up\/MLBU\d+|\/MLB-?\d+)[^\s)]*)\)/gi)) {
      const idx = match.index ?? 0;
      const contextWindow = markdown.slice(Math.max(0, idx - 150), Math.min(markdown.length, idx + 350));
      pushCandidate(match[2] ?? "", match[1] ?? "", contextWindow);
      if (out.length >= 25) break;
    }
  }

  // 3. Fallback anchor scan in HTML
  if (out.length < 15 && html) {
    for (const match of html.matchAll(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const href = match[1]?.trim() ?? "";
      const inner = match[2]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
      if (!inner || inner.length < 6) continue;
      const idx = match.index ?? 0;
      const around = html.slice(idx, Math.min(html.length, idx + 1200)).replace(/<[^>]+>/g, " ");
      pushCandidate(href, inner, around);
      if (out.length >= 25) break;
    }
  }

  return out;
}

export function extractMercadoLivreRankingLinks(html: string): RawSearchRow[] {
  return extractMercadoLivreListingItems(html, "", "Listado na página pública de destaques do Mercado Livre.");
}
