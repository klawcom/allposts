import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson } from "./ai.server";
import { isSecurityCheck } from "./product-import.server";
import {
  buildMarketplaceSearchQueries,
  buildMercadoLivreLiveUrl,
  DISCOVERY_MODE_LABELS,
  extractMercadoLivreListingItems,
  filterMarketplaceSearchResults,
  type DiscoveredMarketplaceProduct,
  type RawSearchRow,
} from "./marketplace-discovery";

const discoverySchema = z.object({
  marketplace: z.enum(["all", "mercado_livre", "aliexpress", "shopee", "tiktok_shop", "temu"]),
  mode: z.enum(["mais_vendidos", "mais_relevantes", "virais", "mais_curtidos", "ofertas"]),
  query: z.string().trim().max(100),
});

async function firecrawlPost<T>(path: "search" | "scrape", payload: Record<string, unknown>): Promise<T> {
  const connectionKey = process.env["FIRECRAWL_API_KEY"];
  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (!connectionKey || !lovableKey) {
    throw new Error("A busca nos marketplaces não está configurada no momento.");
  }
  const gateway = connectionKey.startsWith("lovc_");
  const endpoint = gateway
    ? `https://connector-gateway.lovable.dev/firecrawl/v2/${path}`
    : `https://api.firecrawl.dev/v2/${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${gateway ? lovableKey : connectionKey}`,
  };
  if (gateway) headers["X-Connection-Api-Key"] = connectionKey;

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify(payload),
  });
  const body = await response.text();
  if (!response.ok) {
    console.error(`Marketplace discovery [${path}] failed [${response.status}]: ${body}`);
    if (response.status === 402) throw new Error("Os créditos de busca terminaram.");
    throw new Error("Não foi possível consultar os marketplaces agora.");
  }
  return JSON.parse(body) as T;
}

async function scrapeMercadoLivreLive(mode: z.infer<typeof discoverySchema>["mode"], query: string): Promise<RawSearchRow[]> {
  const targetUrl = buildMercadoLivreLiveUrl(mode, query);
  const res = await firecrawlPost<{ data?: { html?: string; rawHtml?: string; markdown?: string; metadata?: Record<string, unknown> } }>(
    "scrape",
    {
      url: targetUrl,
      formats: ["markdown", "html"],
      onlyMainContent: false,
      waitFor: 1500,
      location: { country: "BR", languages: ["pt-BR"] },
    },
  );
  const html = [res.data?.html, res.data?.rawHtml].filter(Boolean).join("\n");
  const md = res.data?.markdown ?? "";
  const title = typeof res.data?.metadata?.["ogTitle"] === "string" ? res.data.metadata["ogTitle"] : null;
  if (isSecurityCheck({ title, text: md || html.slice(0, 3000) })) {
    return [];
  }
  const sourceNote = query.trim()
    ? `Produto ativo encontrado na busca ao vivo do Mercado Livre.`
    : mode === "ofertas"
      ? "Produto ativo listado em Ofertas do Mercado Livre."
      : "Produto ativo listado em Mais Vendidos do Mercado Livre.";
  return extractMercadoLivreListingItems(html, md, sourceNote);
}

export const discoverMarketplaceProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => discoverySchema.parse(d))
  .handler(async ({ data }) => {
    const includesMl = data.marketplace === "mercado_livre" || data.marketplace === "all";

    // When searching Mercado Livre, prioritize live active pages (lista.mercadolivre.com.br / /mais-vendidos / /ofertas)
    // so paused & international Google-cached listings don't dominate results.
    const liveMlPromise: Promise<RawSearchRow[]> = includesMl
      ? scrapeMercadoLivreLive(data.mode, data.query).catch((err) => {
          console.error("Live Mercado Livre scrape failed, falling back to search", err);
          return [];
        })
      : Promise.resolve([]);

    const queries = buildMarketplaceSearchQueries(data);
    const searchLimit = data.marketplace === "all" ? 8 : 15;
    const searchPromises: Promise<RawSearchRow[]>[] = queries.map((q) =>
      firecrawlPost<{ data?: { web?: RawSearchRow[] } }>("search", {
        query: q,
        limit: searchLimit,
        lang: "pt-BR",
        country: "BR",
      }).then((res) => res.data?.web ?? []),
    );

    const [liveMlRows, ...searchSettled] = await Promise.all([
      liveMlPromise,
      ...searchPromises.map((p) =>
        p.then(
          (value) => ({ status: "fulfilled" as const, value }),
          (reason) => ({ status: "rejected" as const, reason }),
        ),
      ),
    ]);

    const creditErr = searchSettled.find(
      (r) => r.status === "rejected" && r.reason instanceof Error && r.reason.message.includes("créditos"),
    );
    if (creditErr && creditErr.status === "rejected" && liveMlRows.length === 0) {
      throw creditErr.reason;
    }

    const searchRows = searchSettled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    // Live ML items go FIRST so active, national, ranked items appear at the top.
    const combinedRows = [...liveMlRows, ...searchRows];
    if (combinedRows.length === 0 && searchSettled.every((r) => r.status === "rejected")) {
      const firstErr = searchSettled[0];
      if (firstErr?.status === "rejected") throw firstErr.reason;
    }

    const candidates = filterMarketplaceSearchResults(combinedRows, data.marketplace).slice(0, 25);
    if (candidates.length === 0) return { items: [] as DiscoveredMarketplaceProduct[] };

    if (process.env["LOVABLE_API_KEY"]) {
      try {
        const schema = {
          type: "object",
          additionalProperties: false,
          required: ["items"],
          properties: {
            items: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["url", "clean_title", "highlight", "keep"],
                properties: {
                  url: { type: "string" },
                  clean_title: { type: "string" },
                  highlight: { type: "string" },
                  keep: { type: "boolean" },
                },
              },
            },
          },
        };
        const modeLabel = DISCOVERY_MODE_LABELS[data.mode].label;
        const rowsText = candidates
          .map((c, idx) => `${idx + 1}. [${c.marketplaceName}] url="${c.url}" | title="${c.title}" | info="${c.highlight}"`)
          .join("\n");
        const aiOut = await aiJson<{ items: { url: string; clean_title: string; highlight: string; keep: boolean }[] }>(
          "marketplace_trending_filter",
          schema,
          `Filtre os resultados reais abaixo para o critério "${modeLabel}"${data.query ? ` e tema "${data.query}"` : ""}.
Regras obrigatórias:
- Marque keep=true APENAS para produtos específicos reais e ativos nacionais (descarte páginas de busca/categoria, anúncios pausados/indisponíveis/esgotados e compra internacional).
- Em clean_title, deixe o nome claro e curto do produto usando somente dados do título fornecido.
- Em highlight, resuma em 1 frase curta apenas o que o snippet/listagem indica (sem inventar vendas, curtidas ou preços).
- Mantenha exatamente a mesma url.

Resultados:
${rowsText}`,
        );
        const byUrl = new Map(aiOut.items.map((i) => [i.url, i]));
        const refined = candidates
          .filter((c) => byUrl.get(c.url)?.keep !== false)
          .map((c) => {
            const match = byUrl.get(c.url);
            return match
              ? {
                  ...c,
                  title: match.clean_title.trim() || c.title,
                  highlight: match.highlight.trim() || c.highlight,
                }
              : c;
          });
        return { items: refined };
      } catch (err) {
        console.error("AI filtering of marketplace results failed, returning filtered results", err);
      }
    }

    return { items: candidates };
  });
