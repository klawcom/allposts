import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson } from "./ai.server";
import {
  buildGroupSearchQueries,
  parseGroupSearchResults,
  suggestNicheByKeywords,
} from "./group-discovery";

const searchSchema = z.object({
  niche: z.string().trim().min(2).max(80),
  city: z.string().trim().max(80),
  state: z.string().trim().max(2).regex(/^[a-zA-Z]{0,2}$/),
  keywords: z.string().trim().max(100),
});

const categorizeSchema = z.object({
  groups: z
    .array(
      z.object({
        key: z.string().min(1).max(500),
        name: z.string().min(1).max(300),
        description: z.string().max(500).optional(),
      }),
    )
    .min(1)
    .max(100),
});

type SearchRow = { url?: unknown; title?: unknown; description?: unknown };

async function runFirecrawlSearch(query: string, limit: number): Promise<SearchRow[]> {
  const connectionKey = process.env["FIRECRAWL_API_KEY"];
  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (!connectionKey || !lovableKey) throw new Error("A busca de grupos não está configurada no momento.");
  const gateway = connectionKey.startsWith("lovc_");
  const endpoint = gateway
    ? "https://connector-gateway.lovable.dev/firecrawl/v2/search"
    : "https://api.firecrawl.dev/v2/search";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${gateway ? lovableKey : connectionKey}`,
  };
  if (gateway) headers["X-Connection-Api-Key"] = connectionKey;

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({ query, limit, lang: "pt-BR", country: "BR" }),
  });
  const body = await response.text();
  if (!response.ok) {
    console.error(`Group discovery failed [${response.status}]: ${body}`);
    if (response.status === 402) throw new Error("Os créditos para busca terminaram. Você ainda pode importar grupos colando os links.");
    throw new Error("A busca não conseguiu consultar os grupos agora. Tente novamente ou cole os links manualmente.");
  }
  const json = JSON.parse(body) as { data?: { web?: SearchRow[] } };
  return json.data?.web ?? [];
}

async function classifyNichesWithAi(
  groups: { key: string; name: string; description?: string | undefined }[],
  niches: { id: string; name: string }[],
): Promise<Record<string, { niche_id: string | null; niche_name: string | null }>> {
  const result: Record<string, { niche_id: string | null; niche_name: string | null }> = {};
  if (!groups.length || !niches.length) return result;

  const byLowerName = new Map(niches.map((n) => [n.name.toLowerCase(), n]));
  const nicheNames = niches.map((n) => n.name);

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
              required: ["key", "niche"],
              properties: {
                key: { type: "string" },
                niche: { type: ["string", "null"] },
              },
            },
          },
        },
      };
      const lines = groups
        .slice(0, 80)
        .map((g) => `- key="${g.key}" | nome="${g.name}"${g.description ? ` | desc="${g.description.slice(0, 140)}"` : ""}`)
        .join("\n");
      const out = await aiJson<{ items: { key: string; niche: string | null }[] }>(
        "group_niche_classification",
        schema,
        `Classifique cada grupo do Facebook abaixo no nicho MAIS ADEQUADO dentre esta lista exata (use exatamente um dos nomes ou null se nenhum combinar):
Nichos disponíveis: ${nicheNames.join(", ")}.

Grupos:
${lines}`,
      );
      for (const item of out.items) {
        const matched = item.niche ? byLowerName.get(item.niche.trim().toLowerCase()) ?? null : null;
        result[item.key] = matched
          ? { niche_id: matched.id, niche_name: matched.name }
          : { niche_id: null, niche_name: null };
      }
    } catch (err) {
      console.error("AI group niche classification failed, using keyword fallback", err);
    }
  }

  for (const g of groups) {
    if (!result[g.key] || !result[g.key]?.niche_id) {
      const fallback = suggestNicheByKeywords(`${g.name} ${g.description ?? ""}`, niches);
      result[g.key] = fallback
        ? { niche_id: fallback.id, niche_name: fallback.name }
        : { niche_id: null, niche_name: null };
    }
  }
  return result;
}

export const discoverFacebookGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => searchSchema.parse(data))
  .handler(async ({ data, context }) => {
    const queries = buildGroupSearchQueries(data);
    const settled = await Promise.allSettled(queries.map((q) => runFirecrawlSearch(q, 20)));

    const creditError = settled.find(
      (r) => r.status === "rejected" && r.reason instanceof Error && r.reason.message.includes("créditos"),
    );
    if (creditError && creditError.status === "rejected") throw creditError.reason;

    const allRows = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    if (allRows.length === 0 && settled.every((r) => r.status === "rejected")) {
      const firstErr = settled[0];
      if (firstErr?.status === "rejected") throw firstErr.reason;
    }

    const parsed = parseGroupSearchResults(allRows, data).slice(0, 40);
    const { data: niches } = await context.supabase.from("niches").select("id, name");
    const classified = await classifyNichesWithAi(
      parsed.map((g) => ({ key: g.url, name: g.name, description: g.description })),
      niches ?? [],
    );

    const groups = parsed.map((g) => ({
      ...g,
      suggestedNicheId: classified[g.url]?.niche_id ?? null,
      suggestedNicheName: classified[g.url]?.niche_name ?? null,
    }));
    return { groups };
  });

export const categorizeGroupNiches = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => categorizeSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: niches } = await context.supabase.from("niches").select("id, name");
    const suggestions = await classifyNichesWithAi(data.groups, niches ?? []);
    return { suggestions };
  });
