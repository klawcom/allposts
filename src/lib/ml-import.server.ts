/** Fetches public data for a Mercado Livre product page. Firecrawl is the primary reader because ML blocks some direct requests. */
export type ScrapedProduct = { url: string; title: string | null; description: string | null; price: number | null; originalPrice: number | null; images: string[]; text: string };

type PageScrape = { data: ScrapedProduct; html: string };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const DIRECT_TIMEOUT_MS = 20_000;
const FIRECRAWL_TIMEOUT_MS = 45_000;

function decodeEntities(value: string) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#(?:39|x27);/g, "'");
}

export async function resolveUrl(url: string) {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "user-agent": UA, "accept-language": "pt-BR" }, signal: AbortSignal.timeout(DIRECT_TIMEOUT_MS) });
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
  const tag = html.match(new RegExp(`<meta\\b[^>]*(?:property|name)=["']${property}["'][^>]*>`, "i"))?.[0];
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

export function parseHtml(html: string, url: string): ScrapedProduct {
  const og = meta(html, "og:image") ?? meta(html, "twitter:image");
  const found = [...html.matchAll(/https:\/\/http2\.mlstatic\.com\/D_[^"'\s)]+?\.(?:webp|jpg|png)/gi)]
    .map((m) => m[0])
    .filter((image) => !/-(?:T|V|OO)\./i.test(image));
  const images = [...new Set([...(og ? [og] : []), ...found])].slice(0, 8);
  const priceStr = meta(html, "product:price:amount") ?? html.match(/"price"\s*:\s*"?([\d.]+)/)?.[1] ?? null;
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 12000);
  return { url, title: meta(html, "og:title"), description: meta(html, "og:description"), price: priceStr ? Number(priceStr) : null, originalPrice: null, images, text };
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
  return /verifica[cç][aã]o de seguran[cç]a|precisamos verificar|confirme que voc[eê]|captcha|account verification/i.test(content);
}

async function scrapeDirect(url: string): Promise<PageScrape> {
  const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "pt-BR" }, signal: AbortSignal.timeout(DIRECT_TIMEOUT_MS) });
  const html = await r.text();
  if (!r.ok || /account-verification|\/gz\//.test(r.url) || !html) {
    throw new Error("O Mercado Livre bloqueou a leitura direta desta página.");
  }
  const finalUrl = r.url || url;
  const data = parseHtml(html, finalUrl);
  if (isSecurityCheck(data)) throw new Error("O Mercado Livre exibiu uma verificação de segurança.");
  return { data, html };
}

async function scrapeFirecrawl(url: string, fcKey: string): Promise<PageScrape> {
  const gateway = fcKey.startsWith("lovc_");
  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (gateway && !lovableKey) throw new Error("O serviço de leitura de páginas não está configurado corretamente.");
  const endpoint = gateway ? "https://connector-gateway.lovable.dev/firecrawl/v2/scrape" : "https://api.firecrawl.dev/v2/scrape";
  const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${gateway ? lovableKey : fcKey}` };
  if (gateway) headers["X-Connection-Api-Key"] = fcKey;
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(FIRECRAWL_TIMEOUT_MS),
    body: JSON.stringify({ url, formats: ["markdown", "html"], onlyMainContent: false, location: { country: "BR", languages: ["pt-BR"] } }),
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
  const parsed = parseHtml(html, pageUrl);
  const md = json.data?.markdown ?? "";
  const metaTitle = typeof metadata["ogTitle"] === "string" ? metadata["ogTitle"] : null;
  const metaImages = ["ogImage", "og:image", "twitter:image", "image"]
    .map((key) => metadata[key])
    .filter((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value));
  const data = {
    ...parsed,
    title: parsed.title ?? metaTitle,
    images: [...new Set([...metaImages, ...parsed.images])].slice(0, 8),
    text: md.slice(0, 12000) || parsed.text,
  };
  if (isSecurityCheck(data)) throw new Error("O serviço de leitura recebeu uma verificação de segurança do Mercado Livre.");
  return { data, html: `${html}\n${md}` };
}

async function scrapePage(url: string): Promise<PageScrape> {
  const fcKey = process.env["FIRECRAWL_API_KEY"];
  let primaryError: Error | null = null;
  if (fcKey) {
    try {
      return await scrapeFirecrawl(url, fcKey);
    } catch (error) {
      primaryError = error instanceof Error ? error : new Error("Falha no serviço de leitura de páginas.");
      console.error(`${primaryError.message} Tentando leitura direta.`);
    }
  }
  try {
    return await scrapeDirect(url);
  } catch (error) {
    if (primaryError?.message.startsWith("Sem créditos")) throw primaryError;
    console.error("Leitura direta do Mercado Livre falhou", error);
    throw new Error("Não foi possível ler este link. Confira se ele abre o produto no Mercado Livre e tente novamente.");
  }
}

export async function scrapeMercadoLivre(inputUrl: string): Promise<ScrapedProduct> {
  const url = await resolveUrl(inputUrl);
  const first = await scrapePage(url);
  const target = first.data.url.includes("/social/") ? extractProductUrl(first.html, first.data.url) : null;
  if (!target) return first.data;
  try {
    const product = await scrapePage(target);
    return { ...product.data, url: target };
  } catch (error) {
    console.error("Não foi possível abrir a página completa; usando os dados do link social", error);
    return { ...first.data, url: target };
  }
}
