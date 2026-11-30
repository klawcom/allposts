import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";

export const AI_MODEL = "openai/gpt-6.1-sol" as const;

export const SYSTEM_PROMPT = `Você é um especialista brasileiro em marketing de afiliados, copywriting persuasivo e divulgação de produtos em grupos do Facebook.
Regras obrigatórias:
- Escreva em português do Brasil natural, claro e envolvente.
- Use SOMENTE as informações fornecidas. Nunca invente características, avaliações, preços, descontos, prazos, estoque ou garantias.
- Se uma informação não foi fornecida, não a mencione.
- Em textos para divulgação, abra a primeira linha com uma chamada para ação (CTA) persuasiva com emoji e o link de afiliado logo no início (quando fornecido).
- Use emojis com equilíbrio para facilitar a leitura no celular e aplique urgência honesta (ex.: lembrar que preço e disponibilidade podem mudar a qualquer momento), sem falsas promessas nem escassez inventada.
- Evite textos exagerados, enganosos, repetitivos ou com cara de spam.
- Quando houver link de afiliado, inclua-o e deixe claro que é um link de afiliado (ex.: "#publi" ou "link de afiliado").`;

type JsonSchema = Record<string, unknown>;

function extractText(res: unknown): string {
  const r = res as { output_text?: string; output?: { type: string; content?: { type: string; text?: string }[] }[] };
  if (typeof r.output_text === "string" && r.output_text) return r.output_text;
  return (r.output ?? []).flatMap((o) => (o.type === "message" ? o.content ?? [] : [])).filter((c) => c.type === "output_text").map((c) => c.text ?? "").join("");
}

/** Calls the AI Gateway with a strict JSON schema and returns the parsed object. Throws a user-safe Error. */
export async function aiJson<T>(name: string, schema: JsonSchema, userPrompt: string): Promise<T> {
  try {
    const res = await generateResponse({
      model: AI_MODEL,
      instructions: SYSTEM_PROMPT,
      input: [{ role: "user", content: userPrompt }],
      text: { format: { type: "json_schema", name, schema, strict: true } },
    });
    const text = extractText(res);
    if (!text) throw new Error("A IA não retornou conteúdo. Tente novamente.");
    return JSON.parse(text) as T;
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("AI gateway error", e.code, e.httpStatus, e.ids);
      if (e.httpStatus === 402) throw new Error("Créditos de IA esgotados. Adicione créditos no workspace para continuar.");
      if (e.httpStatus === 429) throw new Error("Muitas solicitações à IA. Aguarde alguns segundos e tente de novo.");
      throw new Error("A IA está indisponível no momento. Tente novamente em instantes.");
    }
    if (e instanceof SyntaxError) throw new Error("Resposta da IA em formato inesperado. Tente novamente.");
    throw e;
  }
}

export function productFacts(p: Record<string, unknown>) {
  const keys: [string, string][] = [["name", "Nome"], ["description", "Descrição"], ["category", "Categoria"], ["features", "Características e benefícios"],
    ["original_price", "Preço original (R$)"], ["promo_price", "Preço promocional (R$)"], ["discount_percent", "Desconto (%)"], ["affiliate_url", "Link de afiliado"], ["niche", "Nicho"]];
  return keys.filter(([k]) => p[k] != null && p[k] !== "").map(([k, l]) => `${l}: ${String(p[k])}`).join("\n");
}
