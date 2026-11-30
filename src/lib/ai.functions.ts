import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson, productFacts, AI_MODEL } from "./ai.server";
import { cleanImportedDescription, scrapeMercadoLivre } from "./ml-import.server";

const variationSchema = {
  type: "object", additionalProperties: false, required: ["variations"],
  properties: {
    variations: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["title", "body", "benefits", "cta"],
        properties: { title: { type: "string" }, body: { type: "string" }, benefits: { type: "array", items: { type: "string" } }, cta: { type: "string" } },
      },
    },
  },
};
export type Variation = { title: string; body: string; benefits: string[]; cta: string };

export const generatePosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid(), niche: z.string().max(80).optional(), count: z.union([z.literal(3), z.literal(5), z.literal(10)]), tone: z.string().max(80).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: p, error } = await context.supabase.from("products").select("*, niches(name)").eq("id", data.productId).single();
    if (error || !p) throw new Error("Produto não encontrado");
    const facts = productFacts({ ...p, niche: p.niches?.name });
    const prompt = `Gere ${data.count} versões DIFERENTES de publicação para divulgar este produto em grupos do Facebook${data.niche ? ` do nicho "${data.niche}" (adapte a linguagem ao público desse nicho)` : ""}${data.tone ? `, com tom ${data.tone}` : ""}.
Cada versão: título chamativo, texto principal (com emojis quando apropriado, incluindo preço e link de afiliado apenas se fornecidos), lista de benefícios reais extraídos dos dados, e uma chamada para ação.
Dados do produto (use apenas estes):
${facts}`;
    const out = await aiJson<{ variations: Variation[] }>("post_variations", variationSchema, prompt);
    await context.supabase.from("ai_generations").insert({ user_id: context.userId, product_id: p.id, kind: "variacoes", prompt: `${data.count} variações${data.niche ? ` · ${data.niche}` : ""}`, output: out, model: AI_MODEL });
    return out;
  });

const IMPROVE_MODES = { reescrever: "Reescreva o texto mantendo o sentido", corrigir: "Corrija gramática e ortografia sem mudar o estilo", persuasivo: "Torne o texto mais persuasivo, sem exageros nem promessas falsas", objetivo: "Torne o texto mais objetivo e direto", reduzir: "Reduza o tamanho pela metade mantendo o essencial", titulos: "Crie 5 títulos chamativos para este texto (um por linha)", cta: "Crie 5 chamadas para ação para este texto (uma por linha)" } as const;

export const improveText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().min(5).max(5000), mode: z.enum(Object.keys(IMPROVE_MODES) as [keyof typeof IMPROVE_MODES, ...(keyof typeof IMPROVE_MODES)[]]) }).parse(d))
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

export type ImportedProduct = { name: string; description: string; features: string[]; category: string; original_price: number | null; promo_price: number | null; images: string[]; product_url: string; suggested_niche: string };
export const importFromMercadoLivre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ url: z.string().url().refine((u) => /mercadoli(vre|bre)|meli\.la|mlb|mercado\.li/i.test(u), "Informe um link do Mercado Livre") }).parse(d))
  .handler(async ({ data, context }) => {
    const page = await scrapeMercadoLivre(data.url);
    const { data: niches } = await context.supabase.from("niches").select("name");
    const schema = { type: "object", additionalProperties: false, required: ["name", "description", "features", "category", "original_price", "promo_price", "suggested_niche"], properties: {
      name: { type: "string" }, description: { type: "string" }, features: { type: "array", items: { type: "string" } }, category: { type: "string" },
      original_price: { type: ["number", "null"] }, promo_price: { type: ["number", "null"] }, suggested_niche: { type: "string" } } };
    const out = await aiJson<Omit<ImportedProduct, "images" | "product_url">>("ml_product", schema,
      `A partir do conteúdo desta página de produto do Mercado Livre, extraia e melhore os dados para divulgação:
- name: nome claro e curto do produto, sem códigos e sem preço.
- description: descrição atrativa em 2 a 4 frases, usando apenas fatos da página. Não inclua links nem a expressão "link de afiliado"; o link já será salvo em um campo próprio.
- features: lista de características e benefícios reais encontrados na página.
- category: categoria do produto.
- original_price e promo_price: valores em reais SOMENTE se aparecerem claramente na página; caso contrário null. Se houver só um preço, use promo_price.
- suggested_niche: um destes nichos: ${(niches ?? []).map((n) => n.name).join(", ")}.
Não invente nada.

Título da página: ${page.title ?? "—"}
Descrição da página: ${page.description ?? "—"}
Preço detectado: ${page.price ?? "—"}
Conteúdo:
${page.text}`);
    const cleaned = { ...out, description: cleanImportedDescription(out.description) };
    await context.supabase.from("ai_generations").insert({ user_id: context.userId, kind: "importacao_ml", prompt: data.url, output: cleaned, model: AI_MODEL });
    return { ...cleaned, images: page.images, product_url: page.url } satisfies ImportedProduct;
  });

export const aiHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ aiKey: !!process.env["LOVABLE_API_KEY"], firecrawl: !!process.env["FIRECRAWL_API_KEY"], model: AI_MODEL }));
