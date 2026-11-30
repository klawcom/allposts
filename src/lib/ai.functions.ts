import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson, productFacts, AI_MODEL } from "./ai.server";
import { getMarketplaceInfo, isSupportedAffiliateUrl, type MarketplaceId } from "./marketplace";
import { cleanImportedDescription, scrapeProduct } from "./product-import.server";
import { AI_IMPROVE_LABELS, type ImproveMode } from "./constants";

const variationSchema = {
  type: "object", additionalProperties: false, required: ["variations"],
  properties: {
    variations: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["hook_line", "title", "body", "benefits", "cta"],
        properties: { hook_line: { type: "string" }, title: { type: "string" }, body: { type: "string" }, benefits: { type: "array", items: { type: "string" } }, cta: { type: "string" } },
      },
    },
  },
};
export type Variation = { hook_line?: string; title: string; body: string; benefits: string[]; cta: string };

export const generatePosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid(), niche: z.string().max(80).optional(), count: z.union([z.literal(3), z.literal(5), z.literal(10)]), tone: z.string().max(80).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: p, error } = await context.supabase.from("products").select("*, niches(name)").eq("id", data.productId).single();
    if (error || !p) throw new Error("Produto não encontrado");
    const link = p.affiliate_url ?? p.product_url ?? null;
    const facts = productFacts({ ...p, affiliate_url: link, niche: p.niches?.name });
    const prompt = `Gere ${data.count} versões DIFERENTES e persuasivas de publicação para divulgar este produto em grupos do Facebook${data.niche ? ` do nicho "${data.niche}" (adapte a linguagem ao público desse nicho)` : ""}${data.tone ? `, com tom ${data.tone}` : ""}.
Cada versão deve conter:
- hook_line: primeira linha curta e persuasiva com CTA, emoji e o link exato logo após a chamada (se houver link nos dados), para aparecer antes do "Ver mais".
- title: título chamativo com emoji (sem inventar dados).
- body: texto principal com emojis equilibrados, destacando preço/desconto somente se fornecidos e aplicando urgência honesta (ex.: preço e disponibilidade podem mudar a qualquer momento, sem inventar estoque nem prazo).
- benefits: lista de benefícios reais extraídos exclusivamente dos dados.
- cta: chamada para ação final reforçando o clique no link e a identificação #publi quando houver link.
Dados do produto (use apenas estes):
${facts}`;
    const out = await aiJson<{ variations: Variation[] }>("post_variations", variationSchema, prompt);
    await context.supabase.from("ai_generations").insert({ user_id: context.userId, product_id: p.id, kind: "variacoes", prompt: `${data.count} variações${data.niche ? ` · ${data.niche}` : ""}`, output: out, model: AI_MODEL });
    return { ...out, link };
  });

const IMPROVE_MODES: Record<ImproveMode, string> = {
  persuasivo: "Torne o texto mais persuasivo para divulgação no Facebook: comece já na primeira linha com CTA, emoji e o link (se houver no texto), use emojis equilibrados e urgência honesta sem inventar estoque, prazo ou promessa falsa",
  emojis: "Adicione emojis adequados para facilitar a leitura em grupos do Facebook sem exagerar e sem alterar dados, preços ou links",
  reescrever: "Reescreva o texto mantendo o sentido e deixando a leitura mais natural",
  corrigir: "Corrija gramática e ortografia sem mudar o estilo",
  objetivo: "Torne o texto mais objetivo e direto, mantendo CTA e link na primeira linha se existirem",
  reduzir: "Reduza o tamanho pela metade mantendo CTA, link e informações principais",
  titulos: "Crie 5 primeiras linhas chamativas com CTA e emojis para este texto (uma por linha)",
  cta: "Crie 5 chamadas para ação persuasivas e honestas para este texto (uma por linha)",
};

export const improveText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().min(5).max(5000), mode: z.enum(Object.keys(AI_IMPROVE_LABELS) as [ImproveMode, ...ImproveMode[]]) }).parse(d))
  .handler(async ({ data, context }) => {
    const out = await aiJson<{ result: string }>("improved_text", { type: "object", additionalProperties: false, required: ["result"], properties: { result: { type: "string" } } },
      `${IMPROVE_MODES[data.mode]}. Não acrescente informações que não estejam no texto original.\n\nTexto:\n${data.text}`);
    await context.supabase.from("ai_generations").insert({ user_id: context.userId, kind: `melhoria:${data.mode}`, prompt: data.text.slice(0, 500), output: out, model: AI_MODEL });
    return out;
  });

export type Analysis = { benefits: string[]; arguments: string[]; audience: string; niches: string[]; missing_info: string[] };
export const analyzeProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: p, error } = await context.supabase.from("products").select("*, niches(name)").eq("id", data.productId).single();
    if (error || !p) throw new Error("Produto não encontrado");
    const schema = { type: "object", additionalProperties: false, required: ["benefits", "arguments", "audience", "niches", "missing_info"],
      properties: { benefits: { type: "array", items: { type: "string" } }, arguments: { type: "array", items: { type: "string" } }, audience: { type: "string" }, niches: { type: "array", items: { type: "string" } }, missing_info: { type: "array", items: { type: "string" } } } };
    const out = await aiJson<Analysis>("product_analysis", schema, `Analise o produto: identifique benefícios reais (somente a partir dos dados), argumentos comerciais, público mais adequado, nichos de grupos recomendados e quais informações estão faltando para uma divulgação melhor.\n\n${productFacts({ ...p, niche: p.niches?.name })}`);
    await context.supabase.from("ai_generations").insert({ user_id: context.userId, product_id: p.id, kind: "analise", prompt: p.name, output: out, model: AI_MODEL });
    return out;
  });

export type Plan = { summary: string; recommendations: { product: string; groups: string[]; reason: string }[]; tips: string[] };
export const campaignAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ goal: z.string().min(3).max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    const [pr, gr] = await Promise.all([
      context.supabase.from("products").select("name, category, niches(name)").eq("status", "ativo").limit(60),
      context.supabase.from("groups").select("name, category, commercial_allowed, rules_verified, niches(name)").eq("status", "ativo").limit(150),
    ]);
    const products = (pr.data ?? []).map((p) => `- ${p.name} (${p.niches?.name ?? p.category ?? "sem nicho"})`).join("\n") || "nenhum";
    const groups = (gr.data ?? []).map((g) => `- ${g.name} (${g.niches?.name ?? g.category ?? "sem nicho"}; divulgação ${g.commercial_allowed ? "permitida" : "não confirmada"})`).join("\n") || "nenhum";
    const schema = { type: "object", additionalProperties: false, required: ["summary", "recommendations", "tips"], properties: {
      summary: { type: "string" }, tips: { type: "array", items: { type: "string" } },
      recommendations: { type: "array", items: { type: "object", additionalProperties: false, required: ["product", "groups", "reason"], properties: { product: { type: "string" }, groups: { type: "array", items: { type: "string" } }, reason: { type: "string" } } } } } };
    const out = await aiJson<Plan>("campaign_plan", schema, `Objetivo do usuário: ${data.goal}\n\nMonte um plano de campanha usando SOMENTE os produtos e grupos abaixo (use os nomes exatamente como estão). Priorize grupos com divulgação permitida e alerte sobre os não confirmados.\n\nProdutos:\n${products}\n\nGrupos:\n${groups}`);
    await context.supabase.from("ai_generations").insert({ user_id: context.userId, kind: "assistente", prompt: data.goal, output: out, model: AI_MODEL });
    return out;
  });

export type ImportedProduct = {
  name: string;
  description: string;
  features: string[];
  category: string;
  original_price: number | null;
  promo_price: number | null;
  images: string[];
  product_url: string;
  suggested_niche: string;
  marketplace: MarketplaceId;
  marketplace_name: string;
  warning: string | null;
};

export const importProductFromUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        url: z
          .string()
          .trim()
          .url("Informe um link válido começando com http:// ou https://")
          .refine(
            isSupportedAffiliateUrl,
            "Informe um link do Mercado Livre, AliExpress, Shopee, TikTok Shop ou Temu",
          ),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const page = await scrapeProduct(data.url);
    const marketplace: MarketplaceId = page.marketplace ?? "mercado_livre";
    const marketplaceInfo = getMarketplaceInfo(marketplace)!;
    const { data: niches } = await context.supabase.from("niches").select("name");
    const schema = {
      type: "object",
      additionalProperties: false,
      required: ["name", "description", "features", "category", "original_price", "promo_price", "suggested_niche"],
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        features: { type: "array", items: { type: "string" } },
        category: { type: "string" },
        original_price: { type: ["number", "null"] },
        promo_price: { type: ["number", "null"] },
        suggested_niche: { type: "string" },
      },
    };
    const out = await aiJson<Omit<ImportedProduct, "images" | "product_url" | "marketplace" | "marketplace_name" | "warning">>(
      "imported_product",
      schema,
      `A partir do conteúdo desta página de produto da loja ${marketplaceInfo.name}, extraia e melhore os dados para divulgação:
- name: nome claro e curto do produto em português, sem códigos, sem nome da loja e sem preço.
- description: descrição atrativa em 2 a 4 frases, usando apenas fatos da página ou do título. Não inclua links nem a expressão "link de afiliado"; o link já será salvo em um campo próprio.
- features: lista de características e benefícios reais encontrados na página (se só houver o título, extraia apenas o que estiver explícito nele ou deixe lista vazia).
- category: categoria do produto em português.
- original_price e promo_price: valores em reais (R$) SOMENTE se aparecerem claramente na página em BRL/R$; caso contrário null. Nunca converta moeda nem invente preço. Se houver só um preço, use promo_price.
- suggested_niche: um destes nichos: ${(niches ?? []).map((n) => n.name).join(", ")}.
Não invente nada.

Loja: ${marketplaceInfo.name}
Título da página: ${page.title ?? "—"}
Descrição da página: ${page.description ?? "—"}
Preço detectado: ${page.price ?? "—"}
Preço original detectado: ${page.originalPrice ?? "—"}
Conteúdo:
${page.text}`,
    );
    const cleaned = { ...out, description: cleanImportedDescription(out.description) };
    await context.supabase.from("ai_generations").insert({
      user_id: context.userId,
      kind: "importacao_produto",
      prompt: `${marketplaceInfo.name}: ${data.url}`,
      output: cleaned,
      model: AI_MODEL,
    });
    return {
      ...cleaned,
      images: page.images,
      product_url: page.url,
      marketplace,
      marketplace_name: marketplaceInfo.name,
      warning: page.warning ?? null,
    } satisfies ImportedProduct;
  });

export const importFromMercadoLivre = importProductFromUrl;

export const aiHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ aiKey: !!process.env["LOVABLE_API_KEY"], firecrawl: !!process.env["FIRECRAWL_API_KEY"], model: AI_MODEL }));
