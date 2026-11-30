import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildGroupSearchQuery, parseGroupSearchResults } from "./group-discovery";

const searchSchema = z.object({
  niche: z.string().trim().min(2).max(80),
  city: z.string().trim().max(80),
  state: z.string().trim().max(2).regex(/^[a-zA-Z]{0,2}$/),
  keywords: z.string().trim().max(100),
});

export const discoverFacebookGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => searchSchema.parse(data))
  .handler(async ({ data }) => {
    const connectionKey = process.env["FIRECRAWL_API_KEY"];
    const lovableKey = process.env["LOVABLE_API_KEY"];
    if (!connectionKey || !lovableKey) throw new Error("A busca de grupos não está configurada no momento.");
    const endpoint = connectionKey.startsWith("lovc_")
      ? "https://connector-gateway.lovable.dev/firecrawl/v2/search"
      : "https://api.firecrawl.dev/v2/search";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${connectionKey.startsWith("lovc_") ? lovableKey : connectionKey}`,
    };
    if (connectionKey.startsWith("lovc_")) headers["X-Connection-Api-Key"] = connectionKey;
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({ query: buildGroupSearchQuery(data), limit: 10, lang: "pt-BR", country: "BR" }),
    });
    const body = await response.text();
    if (!response.ok) {
      console.error(`Group discovery failed [${response.status}]: ${body}`);
      if (response.status === 402) throw new Error("Os créditos para busca terminaram. Você ainda pode importar grupos colando os links.");
      throw new Error("A busca não conseguiu consultar os grupos agora. Tente novamente ou cole os links manualmente.");
    }
    const json = JSON.parse(body) as { data?: { web?: { url?: unknown; title?: unknown; description?: unknown }[] } };
    return { groups: parseGroupSearchResults(json.data?.web ?? [], data) };
  });
