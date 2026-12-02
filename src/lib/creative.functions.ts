import { createServerFn } from "@tanstack/react-start";
import { editImage, GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson, productFacts, AI_MODEL } from "./ai.server";
import { finalizeOfferCaption } from "./campaign";
import {
  buildCreativeImagePrompt,
  CREATIVE_FALLBACK_SIZE_PARAM,
  CREATIVE_SIZE_PARAM,
  formatCreativePriceBadge,
  resolveCreativeTheme,
} from "./creative";
import { detectProductMarketplace } from "./marketplace";

const IMAGE_MODEL = "openai/gpt-image-2.5-sunburst" as const;
const creativeSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "cta", "highlights", "scene_direction", "caption"],
  properties: {
    headline: { type: "string" },
    cta: { type: "string" },
    highlights: { type: "array", items: { type: "string" } },
    scene_direction: { type: "string" },
    caption: { type: "string" },
  },
};

type CreativeText = {
  headline: string;
  cta: string;
  highlights: string[];
  scene_direction: string;
  caption: string;
};

async function productImage(imagePath: string, supabase: {
  storage: { from: (bucket: string) => {
    download: (path: string) => Promise<{ data: Blob | null; error: { message: string } | null }>;
  } };
}) {
  if (/^https?:\/\//i.test(imagePath)) {
    const response = await fetch(imagePath, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error("Não foi possível carregar a foto do produto para montar o criativo.");
    const type = response.headers.get("content-type") ?? "";
    const bytes = await response.arrayBuffer();
    if (!type.startsWith("image/") || bytes.byteLength === 0 || bytes.byteLength > 15 * 1024 * 1024) {
      throw new Error("A imagem principal do produto é inválida ou maior que 15 MB.");
    }
    return new Blob([bytes], { type });
  }
  const { data, error } = await supabase.storage.from("media").download(imagePath);
  if (error || !data) throw new Error("Não foi possível carregar a foto do produto para montar o criativo.");
  return data;
}

function imageError(error: unknown): never {
  if (error instanceof GatewayError) {
    console.error("Creative image gateway error", error.code, error.httpStatus, error.ids);
    if (error.httpStatus === 402) throw new Error("Créditos de IA esgotados. Adicione créditos no workspace para gerar o criativo.");
    if (error.httpStatus === 429) throw new Error("Muitas solicitações de imagem. Aguarde um pouco e tente novamente.");
    throw new Error("A geração de imagem está indisponível agora. Tente novamente em instantes.");
  }
  throw error;
}

export const generateCreative = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({
    productId: z.string().uuid(),
    niche: z.string().trim().max(80).optional(),
    tone: z.enum(["informativo", "descontraído", "premium", "urgente, mas honesto"]).optional(),
    themeId: z.string().trim().max(40).optional(),
  }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: product, error } = await context.supabase.from("products").select("*, niches(name)").eq("id", data.productId).single();
    if (error || !product) throw new Error("Produto não encontrado.");
    if (!product.image_url) throw new Error("Cadastre uma imagem principal no produto antes de gerar o criativo.");
    const link = product.affiliate_url ?? product.product_url ?? null;
    const isMercadoLivre = detectProductMarketplace(product) === "mercado_livre";
    const priceText = formatCreativePriceBadge(product);
    const facts = productFacts({ ...product, affiliate_url: link, niche: product.niches?.name });
    const audience = data.niche || product.niches?.name || product.category || "público geral";
    const theme = resolveCreativeTheme(audience, data.themeId);
    const text = await aiJson<CreativeText>("facebook_creative", creativeSchema, `Crie os textos de alto impacto para um criativo 16:9 hiper-realista em 4K e uma legenda bem curta para postagem no Facebook.
Público/nicho: ${audience}. Tom: ${data.tone ?? "urgente, mas honesto"}.
Como todas as informações essenciais (título, preço/desconto, CTA e destaques) vão aparecer em letras grandes no CRIATIVO, a legenda deve ter APENAS CTA + link + tags!
Preencha o JSON usando SOMENTE fatos reais cadastrados (nunca invente nada):
- headline: nome comercial curto do produto em 2 a 6 palavras fortes para letras gigantes no criativo.
- cta: chamada para ação bem curta para o botão/selo no criativo (ex.: "COMPRE AGORA", "NÃO PERCA", "OFERTA IMPERDÍVEL").
- highlights: exatamente 3 ou 4 destaques persuasivos curtíssimos (2 a 4 palavras cada) extraídos dos dados reais (sem frases longas), ex.: ["Mais força", "Uso sem fio"].
- scene_direction: descrição curta de um cenário fotográfico hiper-realista em 4K coerente com o uso real do produto (pessoa usando ou ambiente de destaque, preservando o produto).
- caption: legenda MUITO CURTA (máximo 2 linhas): apenas chamada para ação com emoji + link exato (${link ?? "sem link"}) + hashtags relevantes${isMercadoLivre ? " marcando obrigatoriamente @mercadolivre" : ""}. NÃO repita descrição nem preços na legenda e NUNCA diga "link de afiliado", "comissão" ou "#publi".

${facts}`);
    const source = await productImage(product.image_url, context.supabase);
    const prompt = buildCreativeImagePrompt({
      headline: text.headline,
      cta: text.cta,
      priceText,
      highlights: text.highlights,
      sceneDirection: text.scene_direction,
      audience,
      theme,
      isMercadoLivre,
    });
    let result;
    try {
      result = await editImage({
        model: IMAGE_MODEL,
        image: source,
        prompt,
        size: CREATIVE_SIZE_PARAM,
        quality: "high",
        output_format: "jpeg",
        output_compression: 90,
      });
    } catch (error) {
      if (error instanceof GatewayError && error.httpStatus === 400) {
        try {
          result = await editImage({
            model: IMAGE_MODEL,
            image: source,
            prompt,
            size: CREATIVE_FALLBACK_SIZE_PARAM,
            quality: "high",
            output_format: "jpeg",
            output_compression: 90,
          });
        } catch (fallbackError) {
          imageError(fallbackError);
        }
      } else {
        imageError(error);
      }
    }
    const encoded = result.data?.[0]?.b64_json;
    if (!encoded) throw new Error("A IA não retornou a imagem. Tente gerar novamente.");
    const caption = finalizeOfferCaption(text.caption, { link, product });
    await context.supabase.from("ai_generations").insert({
      user_id: context.userId,
      product_id: product.id,
      kind: "criativo",
      prompt: `${audience} · ${theme.label} · 16:9 4K`,
      output: { ...text, caption, priceText },
      model: `${AI_MODEL} + ${IMAGE_MODEL}`,
    });
    return {
      ...text,
      caption,
      priceText,
      mimeType: "image/jpeg",
      imageBase64: encoded,
      themeId: theme.id,
      themeLabel: theme.label,
    };
  });
