import { detectMarketplaceFromUrl, getMarketplaceInfo, type MarketplaceId } from "./marketplace";

/** Fetches public data for a product page across supported affiliate marketplaces. Firecrawl is the primary reader because stores often use CSR or anti-bot checks. */
export type ScrapedProduct = {
  url: string;
  marketplace: MarketplaceId | null;
  title: string | null;
  description: string | null;
  price: number | null;
  originalPrice: number | null;
  images: string[];
  text: string;
  warning?: string | null;
};

type PageScrape = { data: ScrapedProduct; html: string };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const DIRECT_TIMEOUT_MS = 20_000;
const FIRECRAWL_TIMEOUT_MS = 45_000;

const TRACKING_PARAM_PATTERNS = [
  /^utm_/i,
  /^aff_/i,
  /^pdp_/i,
  /^algo_/i,
  /^x_ads_/i,
  /^share_/i,
  /^fbclid$/i,
  /^gclid$/i,
  /^spm$/i,
  /^sk$/i,
  /^tt$/i,
  /^src$/i,
  /^dp$/i,
  /^cv$/i,
  /^cn$/i,
  /^af$/i,
  /^ref$/i,
  /^referrer$/i,
  /^curPageLogUid$/i,
  /^utparam-url$/i,
  /^gatewayAdapt$/i,
  /^_t$/i,
  /^is_from_webapp$/i,
  /^sender_device$/i,
  /^terminal_id$/i,
  /^afSmartRedirect$/i,
  /^businessType$/i,
  /^spreadType$/i,
  /^bizType$/i,
];

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#(?:39|x27);/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function parseLocalePrice(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return null;
  // Handle Brazilian "1.234,56" vs US "1234.56" or "1,234.56"
  let normalized = cleaned;
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+,\d{1,2}$/.test(cleaned)) {
    normalized = cleaned.replace(",", ".");
  } else if (/^\d{1,3}(,\d{3})*\.\d{1,2}$/.test(cleaned)) {
    normalized = cleaned.replace(/,/g, "");
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function cleanCanonicalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of [...parsed.searchParams.keys()]) {
      if (TRACKING_PARAM_PATTERNS.some((rx) => rx.test(key))) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export async function resolveUrl(url: string) {
  try {
    const r = await fetch(url, {
      redirect: "follow",
      headers: { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9" },
      signal: AbortSignal.timeout(DIRECT_TIMEOUT_MS),
    });
    await r.body?.cancel();
    const final = r.url || url;
    if (/account-verification|\/gz\//.test(final)) {
      const go = new URL(final).searchParams.get("go");
      return go ?? url;
    }
    return final;
  } catch {
    return url;
  }
}

function meta(html: string, property: string) {
  const rx = new RegExp(`<meta\\b[^>]*(?:property|name)=["']${property}["'][^>]*>`, "i");
  const tag = html.match(rx)?.[0];
  const content = tag?.match(/\bcontent=["']([^"']*)["']/i)?.[1];
  return content ? decodeEntities(content) : null;
}

export function extractProductUrl(html: string, baseUrl: string) {
  for (const match of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const href = match[1];
    if (!href) continue;
    try {
      const candidate = new URL(decodeEntities(href), baseUrl);
      if (!/(^|\.)mercadoli(vre|bre)\.com(\.br)?$/i.test(candidate.hostname)) continue;
      if (!/\/up\/MLBU|\/p\/MLB|MLB-\d+/i.test(candidate.pathname)) continue;
      candidate.search = "";
      candidate.hash = "";
      return candidate.toString();
    } catch {
      // Ignore malformed links in the page and continue looking for the product.
    }
  }
  return null;
}

function extractJsonLdProduct(html: string): {
  title: string | null;
  description: string | null;
  price: number | null;
  originalPrice: number | null;
  images: string[];
} {
  const out = { title: null as string | null, description: null as string | null, price: null as number | null, originalPrice: null as number | null, images: [] as string[] };
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1] ?? "");
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        const type = String(rec["@type"] ?? "").toLowerCase();
        if (!type.includes("product")) continue;
        if (typeof rec["name"] === "string" && !out.title) out.title = decodeEntities(rec["name"]);
        if (typeof rec["description"] === "string" && !out.description) out.description = decodeEntities(rec["description"]);
        const img = rec["image"];
        if (typeof img === "string" && /^https?:\/\//i.test(img)) out.images.push(img);
        else if (Array.isArray(img)) {
          for (const u of img) if (typeof u === "string" && /^https?:\/\//i.test(u)) out.images.push(u);
        }
        const offersRaw = Array.isArray(rec["offers"]) ? rec["offers"][0] : rec["offers"];
        if (offersRaw && typeof offersRaw === "object") {
          const offers = offersRaw as Record<string, unknown>;
          const currency = String(offers["priceCurrency"] ?? "").toUpperCase();
          if (!currency || currency === "BRL") {
            out.price = out.price ?? parseLocalePrice(offers["price"] ?? offers["lowPrice"]);
            out.originalPrice = out.originalPrice ?? parseLocalePrice(offers["highPrice"]);
          }
        }
      }
    } catch {
      // Ignore invalid JSON-LD blocks
    }
  }
  return out;
}

function dedupeAliExpressImages(urls: string[]): string[] {
  const byHash = new Map<string, string>();
  for (const raw of urls) {
    if (/\/\d+x\d+\./i.test(raw) || /_(?:50|80|120)x(?:50|80|120)/i.test(raw)) continue;
    const hash = raw.match(/\/kf\/([A-Za-z0-9]+)/i)?.[1];
    if (!hash) {
      if (!byHash.has(raw)) byHash.set(raw, raw);
      continue;
    }
    const existing = byHash.get(hash);
    // Prefer the direct /kf/<hash>.<ext> URL over longer SEO slug variants
    if (!existing || raw.length < existing.length) {
      byHash.set(hash, raw);
    }
  }
  return [...byHash.values()];
}

function extractStoreImages(html: string, marketplace: MarketplaceId | null): string[] {
  if (marketplace === "mercado_livre" || !marketplace) {
    const ml = [...html.matchAll(/https:\/\/http2\.mlstatic\.com\/D_[^"'\s)]+?\.(?:webp|jpg|png)/gi)]
      .map((m) => m[0])
      .filter((image) => !/-(?:T|V|OO)\./i.test(image));
    if (ml.length > 0 || marketplace === "mercado_livre") return ml;
  }
  if (marketplace === "aliexpress") {
    const ali = [
      ...html.matchAll(/https:\/\/ae-pic-[^"'\s)\\]+?\/kf\/[^"'\s)\\]+?\.(?:jpg|jpeg|png|webp)/gi),
      ...html.matchAll(/https:\/\/ae\d+\.alicdn\.com\/kf\/[^"'\s)\\]+?\.(?:jpg|jpeg|png|webp)/gi),
    ].map((m) => m[0]);
    return dedupeAliExpressImages(ali);
  }
  if (marketplace === "shopee") {
    const shopee = [
      ...html.matchAll(/https:\/\/down-[a-z]+\.img\.susercontent\.com\/file\/[^"'\s)\\]+/gi),
      ...html.matchAll(/https:\/\/cf\.shopee\.com\.br\/file\/[^"'\s)\\]+/gi),
    ]
      .map((m) => m[0].replace(/_tn$/i, ""))
      .filter((u) => !/favicon|icon|logo|badge/i.test(u));
    return [...new Set(shopee)];
  }
  if (marketplace === "tiktok_shop") {
    const tiktok = [
      ...html.matchAll(/https:\/\/p\d+-oec-[^"'\s)\\]+?\.(?:jpg|jpeg|png|webp)/gi),
      ...html.matchAll(/https:\/\/[^"'\s)\\]*tiktokcdn[^"'\s)\\]+?\.(?:jpg|jpeg|png|webp)/gi),
    ]
      .map((m) => m[0])
      .filter((u) => !/avatar|thumb|icon|emoji/i.test(u));
    return [...new Set(tiktok)];
  }
  if (marketplace === "temu") {
    const temu = [...html.matchAll(/https:\/\/img\.kwcdn\.com\/product\/[^"'\s)\\]+?\.(?:jpg|jpeg|png|webp)/gi)]
      .map((m) => m[0])
      .filter((u) => !/icon|badge|logo/i.test(u));
    return [...new Set(temu)];
  }
  return [];
}

function extractStorePrices(html: string, marketplace: MarketplaceId | null): { price: number | null; originalPrice: number | null } {
  if (marketplace === "aliexpress") {
    const promo = parseLocalePrice(
      html.match(/"(?:formatedActivityPrice|formattedActivityPrice|actSkuCalPrice)"\s*:\s*"([^"]+)"/)?.[1] ??
        html.match(/"minActivityAmount"\s*:\s*\{[^}]*"value"\s*:\s*([\d.]+)/)?.[1],
    );
    const orig = parseLocalePrice(
      html.match(/"(?:formatedPrice|formattedPrice)"\s*:\s*"([^"]+)"/)?.[1] ??
        html.match(/"maxAmount"\s*:\s*\{[^}]*"value"\s*:\s*([\d.]+)/)?.[1],
    );
    if (promo || orig) return { price: promo ?? orig, originalPrice: promo && orig && orig > promo ? orig : null };
  }
  const metaPrice = parseLocalePrice(meta(html, "product:price:amount") ?? meta(html, "og:price:amount"));
  const inlinePrice = metaPrice ?? parseLocalePrice(html.match(/"price"\s*:\s*"?([\d.]+)/)?.[1] ?? null);
  return { price: inlinePrice, originalPrice: null };
}

function cleanStoreTitle(raw: string | null, marketplace: MarketplaceId | null): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (marketplace === "aliexpress") {
    cleaned = cleaned.replace(/\s*-\s*AliExpress(?:\s+\d+)?\s*$/i, "").trim();
  } else if (marketplace === "shopee") {
    cleaned = cleaned.replace(/\s*\|\s*Shopee Brasil\s*$/i, "").trim();
  } else if (marketplace === "temu") {
    cleaned = cleaned.replace(/\s*\|\s*Temu(?:\s+Brasil)?\s*$/i, "").trim();
  }
  return cleaned || raw.trim();
}

export function parseHtml(html: string, url: string, explicitMarketplace?: MarketplaceId | null): ScrapedProduct {
  const marketplace = explicitMarketplace ?? detectMarketplaceFromUrl(url);
  const ld = extractJsonLdProduct(html);
  const ogImg = meta(html, "og:image") ?? meta(html, "twitter:image");
  const storeImgs = extractStoreImages(html, marketplace);
  const images = [...new Set([...(ogImg ? [ogImg] : []), ...ld.images, ...storeImgs])]
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 8);
  const prices = extractStorePrices(html, marketplace);
  const price = ld.price ?? prices.price;
  const originalPrice = ld.originalPrice ?? prices.originalPrice;
  const title = cleanStoreTitle(meta(html, "og:title") ?? ld.title, marketplace);
  const rawDesc = meta(html, "og:description") ?? meta(html, "description") ?? ld.description;
  const description = rawDesc && !/smarter shopping, better living/i.test(rawDesc) ? rawDesc : null;
  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 12000);
  return { url, marketplace, title, description, price, originalPrice, images, text };
}

export function responsePageUrl(metadata: Record<string, unknown>, fallback: string) {
  const finalUrl = metadata["url"];
  if (typeof finalUrl === "string" && /^https?:\/\//i.test(finalUrl)) return finalUrl;
  const sourceUrl = metadata["sourceURL"];
  return typeof sourceUrl === "string" && /^https?:\/\//i.test(sourceUrl) ? sourceUrl : fallback;
}

export function cleanImportedDescription(value: string) {
  return value
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/link de afiliado\s*:\s*/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

export function isSecurityCheck(page: Pick<ScrapedProduct, "title" | "text">) {
  const content = `${page.title ?? ""} ${page.text.slice(0, 3000)}`;
  return /verifica[cç][aã]o de seguran[cç]a|precisamos verificar|confirme que voc[eê]|captcha|account verification|slider verification|verify you are human|just a moment\.\.\.|attention required!\s*\|\s*cloudflare|baxia-dialog/i.test(
    content,
  );
}

function isLoginOrJsWall(page: Pick<ScrapedProduct, "title" | "text" | "images">) {
  const sample = page.text.slice(0, 1500);
  if (/your browser does not support javascript/i.test(sample)) return true;
  if (/fa[çc]a login para continuar|entre para ver|open in tiktok|abra no app/i.test(sample) && !page.title) return true;
  return false;
}

async function scrapeDirect(url: string, marketplace: MarketplaceId | null): Promise<PageScrape> {
  const r = await fetch(url, {
    headers: { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9" },
    signal: AbortSignal.timeout(DIRECT_TIMEOUT_MS),
  });
  const html = await r.text();
  const storeName = getMarketplaceInfo(marketplace)?.name ?? "a loja";
  if (!r.ok || /account-verification|\/gz\//.test(r.url) || !html) {
    throw new Error(`${storeName} bloqueou a leitura direta desta página.`);
  }
  const finalUrl = r.url || url;
  const data = parseHtml(html, finalUrl, marketplace);
  if (isSecurityCheck(data)) {
    throw new Error(`${storeName} exibiu uma verificação de segurança.`);
  }
  if (isLoginOrJsWall(data)) {
    if (data.title || data.images.length > 0) {
      data.warning = `${storeName} exigiu JavaScript para exibir preço e detalhes completos. Revise e complete os campos antes de salvar.`;
      return { data, html };
    }
    throw new Error(`${storeName} exigiu aplicativo, login ou JavaScript nesta página.`);
  }
  return { data, html };
}

async function scrapeFirecrawl(url: string, fcKey: string, marketplace: MarketplaceId | null): Promise<PageScrape> {
  const gateway = fcKey.startsWith("lovc_");
  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (gateway && !lovableKey) throw new Error("O serviço de leitura de páginas não está configurado corretamente.");
  const endpoint = gateway ? "https://connector-gateway.lovable.dev/firecrawl/v2/scrape" : "https://api.firecrawl.dev/v2/scrape";
  const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${gateway ? lovableKey : fcKey}` };
  if (gateway) headers["X-Connection-Api-Key"] = fcKey;
  const payload: Record<string, unknown> = {
    url,
    formats: ["markdown", "html"],
    onlyMainContent: false,
    location: { country: "BR", languages: ["pt-BR"] },
  };
  if (marketplace && marketplace !== "mercado_livre") {
    payload["waitFor"] = 2000;
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(FIRECRAWL_TIMEOUT_MS),
    body: JSON.stringify(payload),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`Firecrawl failed [${res.status}]: ${body}`);
    throw new Error(res.status === 402 ? "Sem créditos no serviço de leitura de páginas." : "O serviço de leitura não conseguiu abrir esta página.");
  }
  const json = JSON.parse(body) as { data?: { html?: string; rawHtml?: string; markdown?: string; metadata?: Record<string, unknown> } };
  const metadata = json.data?.metadata ?? {};
  const html = [json.data?.html, json.data?.rawHtml].filter(Boolean).join("\n");
  const pageUrl = responsePageUrl(metadata, url);
  const resolvedMarketplace = detectMarketplaceFromUrl(pageUrl) ?? marketplace;
  const parsed = parseHtml(html, pageUrl, resolvedMarketplace);
  const md = json.data?.markdown ?? "";
  const metaTitle = typeof metadata["ogTitle"] === "string" ? cleanStoreTitle(metadata["ogTitle"], resolvedMarketplace) : null;
  const metaImages = ["ogImage", "og:image", "twitter:image", "image"]
    .map((key) => metadata[key])
    .filter((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value));
  const data: ScrapedProduct = {
    ...parsed,
    marketplace: resolvedMarketplace,
    title: parsed.title ?? metaTitle,
    images: [...new Set([...metaImages, ...parsed.images])].slice(0, 8),
    text: md.slice(0, 12000) || parsed.text,
  };
  const storeName = getMarketplaceInfo(resolvedMarketplace)?.name ?? "a loja";
  if (isSecurityCheck(data) && !data.title && data.images.length === 0) {
    throw new Error(`O serviço de leitura recebeu uma verificação de segurança (${storeName}).`);
  }
  if (isSecurityCheck(data) && (data.title || data.images.length > 0)) {
    data.warning = `${storeName} exibiu verificação parcial; confira nome, preço e fotos antes de salvar.`;
  }
  return { data, html: `${html}\n${md}` };
}

async function scrapePage(url: string, marketplace: MarketplaceId | null): Promise<PageScrape> {
  const fcKey = process.env["FIRECRAWL_API_KEY"];
  let primaryError: Error | null = null;
  if (fcKey) {
    try {
      return await scrapeFirecrawl(url, fcKey, marketplace);
    } catch (error) {
      primaryError = error instanceof Error ? error : new Error("Falha no serviço de leitura de páginas.");
      console.error(`${primaryError.message} Tentando leitura direta.`);
    }
  }
  try {
    return await scrapeDirect(url, marketplace);
  } catch (error) {
    if (primaryError?.message.startsWith("Sem créditos")) throw primaryError;
    console.error("Leitura direta do produto falhou", error);
    const storeName = getMarketplaceInfo(marketplace)?.name ?? "loja";
    throw new Error(
      `Não foi possível ler este link (${storeName}). Verifique se o link abre o produto normalmente ou cadastre manualmente pelo botão "Novo produto".`,
    );
  }
}

export async function scrapeProduct(inputUrl: string): Promise<ScrapedProduct> {
  const initialMarketplace = detectMarketplaceFromUrl(inputUrl);
  const url = await resolveUrl(inputUrl);
  const resolvedMarketplace = detectMarketplaceFromUrl(url) ?? initialMarketplace;
  const first = await scrapePage(url, resolvedMarketplace);

  if (first.data.marketplace === "mercado_livre" && first.data.url.includes("/social/")) {
    const target = extractProductUrl(first.html, first.data.url);
    if (target) {
      try {
        const product = await scrapePage(target, "mercado_livre");
        return { ...product.data, url: cleanCanonicalUrl(target) };
      } catch (error) {
        console.error("Não foi possível abrir a página completa; usando os dados do link social", error);
        return { ...first.data, url: cleanCanonicalUrl(target) };
      }
    }
  }

  return { ...first.data, url: cleanCanonicalUrl(first.data.url) };
}

export const scrapeMercadoLivre = scrapeProduct;
