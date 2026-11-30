import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson } from "./ai.server";
import {
  buildMarketplaceSearchQueries,
  DISCOVERY_MODE_LABELS,
  extractMercadoLivreRankingLinks,
  filterMarketplaceSearchResults,
  type DiscoveredMarketplaceProduct,
  type RawSearchRow,
} from "./marketplace-discovery";

const discoverySchema = z.object({
  marketplace: z.enum(["all", "mercado_livre", "aliexpress", "shopee", "tiktok_shop", "temu"]),
  mode: z.enum(["virais", "mais_vendidos", "mais_curtidos", "ofertas"]),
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

export const discoverMarketplaceProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => discoverySchema.parse(d))
  .handler(async ({ data }) => {
    const queries = buildMarketplaceSearchQueries(data);
    const searchLimit = data.marketplace === "all" ? 8 : 15;

    const tasks: Promise<RawSearchRow[]>[] = queries.map((q) =>
      firecrawlPost<{ data?: { web?: RawSearchRow[] } }>("search", {
        query: q,
        limit: searchLimit,
        lang: "pt-BR",
        country: "BR",
      }).then((res) => res.data?.web ?? []),
    );

    // When looking for Mercado Livre bestsellers or offers without a narrow keyword, also read the official public ranking page.
    if (
      (data.marketplace === "mercado_livre" || data.marketplace === "all") &&
      (data.mode === "mais_vendidos" || data.mode === "ofertas") &&
      !data.query
    ) {
      const targetUrl =
        data.mode === "mais_vendidos"
          ? "https://www.mercadolivre.com.br/mais-vendidos"
          : "https://www.mercadolivre.com.br/ofertas";
      tasks.push(
        firecrawlPost<{ data?: { html?: string; rawHtml?: string } }>("scrape", {
          url: targetUrl,
          formats: ["html"],
          onlyMainContent: false,
          location: { country: "BR", languages: ["pt-BR"] },
        }).then((res) => extractMercadoLivreRankingLinks(`${res.data?.html ?? ""}\n${res.data?.rawHtml ?? ""}`)),
      );
    }

    const settled = await Promise.allSettled(tasks);
    const creditErr = settled.find(
      (r) => r.status === "rejected" && r.reason instanceof Error && r.reason.message.includes("créditos"),
    );
    if (creditErr && creditErr.status === "rejected") throw creditErr.reason;

    const rawRows = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    if (rawRows.length === 0 && settled.every((r) => r.status === "rejected")) {
      const firstErr = settled[0];
      if (firstErr?.status === "rejected") throw firstErr.reason;
    }

    const candidates = filterMarketplaceSearchResults(rawRows, data.marketplace).slice(0, 25);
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
Regras:
- Marque keep=true apenas para produtos reais de loja (descarte páginas institucionais, listas genéricas de blog ou ajuda).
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

