/** Fetches public data for a Mercado Livre product page. Uses Firecrawl when connected (ML blocks most direct requests). */
export type ScrapedProduct = { url: string; title: string | null; description: string | null; price: number | null; originalPrice: number | null; images: string[]; text: string };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

export async function resolveUrl(url: string) {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "user-agent": UA } });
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

function parseHtml(html: string, url: string): ScrapedProduct {
  const meta = (p: string) => html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']*)["']`, "i"))?.[1] ?? null;
  const images = [...new Set([...html.matchAll(/https:\/\/http2\.mlstatic\.com\/D_[^"'\s)]+?-O\.(?:webp|jpg|png)/g)].map((m) => m[0]))].slice(0, 8);
  const og = meta("og:image");
  const priceStr = meta("product:price:amount") ?? html.match(/"price"\s*:\s*"?([\d.]+)/)?.[1] ?? null;
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 12000);
  return { url, title: meta("og:title"), description: meta("og:description"), price: priceStr ? Number(priceStr) : null, originalPrice: null, images: og ? [og, ...images.filter((i) => i !== og)] : images, text };
}

export async function scrapeMercadoLivre(inputUrl: string): Promise<ScrapedProduct> {
  const url = await resolveUrl(inputUrl);
  const fcKey = process.env["FIRECRAWL_API_KEY"];
  if (fcKey) {
    const gateway = fcKey.startsWith("lovc_");
    const lovableKey = process.env["LOVABLE_API_KEY"];
    const endpoint = gateway ? "https://connector-gateway.lovable.dev/firecrawl/v2/scrape" : "https://api.firecrawl.dev/v2/scrape";
    const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${gateway ? lovableKey : fcKey}` };
    if (gateway) headers["X-Connection-Api-Key"] = fcKey;
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ url, formats: ["markdown", "html"], onlyMainContent: false, location: { country: "BR", languages: ["pt-BR"] } }) });
    if (!res.ok) {
      const body = await res.text();
      console.error(`Firecrawl failed [${res.status}]: ${body}`);
      throw new Error(res.status === 402 ? "Sem créditos no serviço de leitura de páginas." : "Não foi possível ler a página do produto.");
    }
    const json = (await res.json()) as { data?: { html?: string; markdown?: string; metadata?: Record<string, unknown> } };
    const parsed = parseHtml(json.data?.html ?? "", url);
    const md = json.data?.markdown ?? "";
    const metaTitle = typeof json.data?.metadata?.["ogTitle"] === "string" ? (json.data.metadata["ogTitle"] as string) : null;
    return { ...parsed, title: parsed.title ?? metaTitle, text: md.slice(0, 12000) || parsed.text };
  }
  const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "pt-BR" } });
  const html = await r.text();
  if (!r.ok || /account-verification/.test(r.url)) throw new Error("O Mercado Livre bloqueou a leitura automática. Conecte o serviço de leitura de páginas (Firecrawl) ou preencha os dados manualmente.");
  return parseHtml(html, url);
}
