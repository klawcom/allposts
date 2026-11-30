import { createServerFn } from "@tanstack/react-start";
import { editImage, GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson, productFacts, AI_MODEL } from "./ai.server";

const IMAGE_MODEL = "openai/gpt-image-2.5-sunburst" as const;
const creativeSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "caption"],
  properties: { headline: { type: "string" }, caption: { type: "string" } },
};

type CreativeText = { headline: string; caption: string };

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
  }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: product, error } = await context.supabase.from("products").select("*, niches(name)").eq("id", data.productId).single();
    if (error || !product) throw new Error("Produto não encontrado.");
    if (!product.image_url) throw new Error("Cadastre uma imagem principal no produto antes de gerar o criativo.");
    const facts = productFacts({ ...product, niche: product.niches?.name });
    const audience = data.niche || product.niches?.name || product.category || "público geral";
    const text = await aiJson<CreativeText>("facebook_creative", creativeSchema, `Crie o texto de um anúncio para postagem orgânica no feed do Facebook.
Público/nicho: ${audience}. Tom: ${data.tone ?? "informativo"}.
headline: frase curta de no máximo 8 palavras para aparecer na imagem, sem preço, desconto ou logotipo.
caption: texto completo pronto para copiar e postar, com chamada para ação, preço e link de afiliado somente se estiverem nos dados, e a indicação #publi quando houver link de afiliado.
Use somente os fatos abaixo, sem inventar benefícios, avaliações ou condições.

${facts}`);
    const source = await productImage(product.image_url, context.supabase);
    const prompt = `Crie uma arte publicitária profissional para uma postagem orgânica no feed do Facebook, em português do Brasil, usando a foto fornecida como referência obrigatória.
Preserve fielmente o produto, sua embalagem, cores, rótulos e proporções. Não adicione outros produtos, pessoas, avaliações, selos, logotipos ou promessas.
Composição horizontal limpa e premium para feed do Facebook, fundo azul-marinho quase preto com detalhes em azul elétrico e ciano, boa área de respiro, produto em destaque e legibilidade no celular.
Distribua título e produto lado a lado quando isso melhorar a leitura. Mantenha todos os elementos importantes afastados das bordas superior e inferior.
Inclua somente este título na arte, com ortografia exata: "${text.headline}".
Não inclua links, preços ou textos adicionais na imagem. Público: ${audience}.`;
    let result;
    try {
      result = await editImage({ model: IMAGE_MODEL, image: source, prompt, size: "1200x640", quality: "medium", output_format: "png" });
    } catch (error) {
      imageError(error);
    }
    const encoded = result.data?.[0]?.b64_json;
    if (!encoded) throw new Error("A IA não retornou a imagem. Tente gerar novamente.");
    await context.supabase.from("ai_generations").insert({
      user_id: context.userId, product_id: product.id, kind: "criativo", prompt: `${audience} · ${data.tone ?? "informativo"}`,
      output: text, model: `${AI_MODEL} + ${IMAGE_MODEL}`,
    });
    return { ...text, imageBase64: encoded };
  });
