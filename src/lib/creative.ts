export const CREATIVE_WIDTH = 3840;
export const CREATIVE_HEIGHT = 2160;
export const CREATIVE_SIZE_PARAM = "3840x2160";
export const CREATIVE_FALLBACK_SIZE_PARAM = "1920x1088";

export type CreativeTheme = {
  id: string;
  label: string;
  description: string;
  swatch: [string, string];
  keywords: string[];
  promptDirection: string;
};

export const CREATIVE_THEMES: CreativeTheme[] = [
  {
    id: "padrao",
    label: "ALL POSTS (Azul Elétrico)",
    description: "Fundo azul-marinho escuro com detalhes em azul elétrico e ciano.",
    swatch: ["#07142B", "#2563EB"],
    keywords: [],
    promptDirection: "fundo azul-marinho quase preto com detalhes em azul elétrico e ciano, iluminação limpa de estúdio e contraste elevado",
  },
  {
    id: "ofertas",
    label: "Ofertas & Promoções",
    description: "Grafite quente com acentos em laranja vibrante para destacar oportunidades.",
    swatch: ["#1B1108", "#F97316"],
    keywords: ["oferta", "promoc", "compra", "venda", "classificado", "liquidacao", "desconto"],
    promptDirection: "fundo grafite escuro quente com acentos modernos em laranja vibrante e âmbar dourado, foco limpo na oferta",
  },
  {
    id: "achadinhos",
    label: "Achadinhos Virais",
    description: "Roxo profundo moderno com toques em magenta e coral suave.",
    swatch: ["#171128", "#EC4899"],
    keywords: ["achadinho", "descoberta", "novidade", "viral"],
    promptDirection: "fundo roxo profundo elegante com iluminação sutil em magenta e coral, visual leve e atraente para feed social",
  },
  {
    id: "eletronicos",
    label: "Eletrônicos & Tech",
    description: "Cenário tecnológico escuro com iluminação ciano e linhas geométricas.",
    swatch: ["#050E1D", "#06B6D4"],
    keywords: ["eletronic", "tecnolog", "celular", "smartphone", "audio", "fone", "tv", "gamer"],
    promptDirection: "cenário tecnológico escuro com iluminação ciano e azul neon sutil, linhas geométricas discretas e visual high-tech",
  },
  {
    id: "informatica",
    label: "Informática & Setup",
    description: "Ardósia escura com luz azul-celeste indireta e estilo minimalista.",
    swatch: ["#0B1220", "#38BDF8"],
    keywords: ["informatica", "computador", "notebook", "pc", "escritorio", "periferico"],
    promptDirection: "estética de setup moderno em ardósia escura com luz azul-celeste indireta e composição minimalista",
  },
  {
    id: "casa",
    label: "Casa & Decoração",
    description: "Tons quentes aconchegantes com detalhes dourados e madeira escura.",
    swatch: ["#211B16", "#D9A86C"],
    keywords: ["casa", "decora", "cozinha", "lar", "moveis", "cama", "mesa", "banho"],
    promptDirection: "ambiente acolhedor em tons de madeira escura, bege quente e detalhes dourados sutis, transmitindo conforto para o lar",
  },
  {
    id: "beleza",
    label: "Beleza & Cuidados",
    description: "Ameixa sofisticado com brilho champanhe e rosé elegante.",
    swatch: ["#23141C", "#F472B6"],
    keywords: ["beleza", "cuidado", "cosmetic", "perfum", "maquiagem", "skincare", "cabelo", "saude", "suplement"],
    promptDirection: "fundo editorial sofisticado em ameixa escuro com brilho champanhe e rosé elegante, iluminação suave de beleza",
  },
  {
    id: "moda",
    label: "Moda & Estilo",
    description: "Editorial urbano em grafite fosco com luz de estúdio em alto contraste.",
    swatch: ["#141417", "#E5E7EB"],
    keywords: ["moda", "roupa", "calcado", "tenis", "bolsa", "vestuario", "estilo", "relogio"],
    promptDirection: "editorial urbano clean em grafite fosco com iluminação de estúdio e contraste branco e prata elegante",
  },
  {
    id: "ferramentas",
    label: "Ferramentas & Oficina",
    description: "Aço escovado escuro com detalhes técnicos em amarelo segurança.",
    swatch: ["#171717", "#EAB308"],
    keywords: ["ferramenta", "oficina", "constru", "bricolagem", "furadeira", "parafus"],
    promptDirection: "fundo industrial em aço escovado escuro com detalhes técnicos em amarelo segurança e textura robusta",
  },
  {
    id: "automotivo",
    label: "Automotivo & Performance",
    description: "Carbono escuro com iluminação metálica e acento vermelho discreto.",
    swatch: ["#0D1017", "#EF4444"],
    keywords: ["automot", "carro", "moto", "veiculo", "pneu", "auto"],
    promptDirection: "fundo automotivo em textura carbono escura com iluminação metálica e acento vermelho esportivo discreto",
  },
  {
    id: "bebes",
    label: "Bebês & Crianças",
    description: "Azul-acinzentado acolhedor com tons pastel celeste e creme.",
    swatch: ["#12202B", "#60A5FA"],
    keywords: ["bebe", "crianc", "infantil", "brinquedo", "maternidade"],
    promptDirection: "fundo suave em azul-acinzentado acolhedor com tons pastel celeste e creme, visual delicado e confiável",
  },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Resolves the creative visual theme from an explicit theme ID or niche/category name. */
export function resolveCreativeTheme(niche?: string | null, themeId?: string | null): CreativeTheme {
  const fallback = CREATIVE_THEMES[0]!;
  if (themeId && themeId !== "auto") {
    return CREATIVE_THEMES.find((t) => t.id === themeId) ?? fallback;
  }
  const normalized = normalizeText(niche ?? "");
  if (!normalized) return fallback;
  return CREATIVE_THEMES.find((t) => t.keywords.some((kw) => normalized.includes(kw))) ?? fallback;
}

/** Formats real stored prices and discount into a short, high-contrast badge string for the creative. */
export function formatCreativePriceBadge(product: {
  original_price?: number | null;
  promo_price?: number | null;
  discount_percent?: number | null;
}): string | null {
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const promo = product.promo_price;
  const orig = product.original_price;
  const disc =
    product.discount_percent != null && product.discount_percent > 0
      ? ` (-${Math.round(product.discount_percent)}% OFF)`
      : "";

  if (promo != null && orig != null && orig > promo) {
    return `DE ${brl(orig)} POR ${brl(promo)}${disc}`;
  }
  const active = promo ?? orig;
  if (active != null && active > 0) {
    return `POR ${brl(active)}${disc}`;
  }
  return null;
}

export type CreativeImagePromptInput = {
  headline: string;
  cta: string;
  priceText?: string | null;
  highlights?: string[];
  sceneDirection?: string | null;
  audience: string;
  theme: CreativeTheme;
  isMercadoLivre?: boolean;
};

/** Builds a 16:9 4K hyper-realistic ad creative prompt with large bold typography, CTA, real prices/discount and concise highlights. */
export function buildCreativeImagePrompt({
  headline,
  cta,
  priceText,
  highlights = [],
  sceneDirection,
  audience,
  theme,
  isMercadoLivre = false,
}: CreativeImagePromptInput) {
  const cleanHighlights = highlights.map((h) => h.trim()).filter(Boolean).slice(0, 4);
  const priceLine = priceText
    ? `3. SELO GRANDE DE PREÇO E DESCONTO (em destaque imediato com letras garrafais, sem alterar valores): "${priceText}".`
    : "3. NÃO invente nem exiba preços ou descontos numéricos na arte.";
  const highlightsBlock = cleanHighlights.length
    ? `4. POUCAS INFORMAÇÕES PERSUASIVAS EM TÓPICOS CURTOS COM ÍCONES MODERNOS E LETRAS GRANDES:\n${cleanHighlights.map((h) => `- ${h}`).join("\n")}`
    : "4. NÃO adicione listas extensas nem blocos de texto extra.";
  const storeNote = isMercadoLivre
    ? `5. Se favorecer o equilíbrio visual, adicione apenas um selo discreto e legível "Oferta Mercado Livre" sem distorcer o produto.`
    : "";

  return `Crie uma arte publicitária horizontal no formato 16:9 widescreen, fotografia hiper-realista em qualidade 4K, com iluminação cinematográfica de estúdio comercial e visual brasileiro de alta conversão para redes sociais, usando a foto enviada como referência obrigatória do produto.
FIDELIDADE DO PRODUTO: Preserve fielmente o produto real, embalagem, formato, cores, rótulo e logotipo originais em grande destaque no primeiro plano.
CENÁRIO HIPER-REALISTA (16:9 · ${theme.label}): ${sceneDirection?.trim() || theme.promptDirection}. Ambiente fotográfico realista voltado ao público "${audience}", com ${theme.promptDirection}, alto contraste, profundidade de campo natural e respiro nas bordas superior e inferior.
TIPOGRAFIA GRANDE, ESPESSA E ALTAMENTE LEGÍVEL NO CELULAR (POUCO TEXTO):
1. TÍTULO PRINCIPAL GIGANTE (contraste forte): "${headline}".
2. CHAMADA PARA AÇÃO EM BOTÃO OU FAIXA VIBRANTE DE DESTAQUE: "${cta}".
${priceLine}
${highlightsBlock}
${storeNote}
REGRAS RÍGIDAS: Use apenas os textos acima em português do Brasil correto, com letras grandes e bem espaçadas. Não escreva parágrafos longos, texto pequeno, URLs/links, marcas d'água, "link de afiliado" nem dados inventados.`;
}

export function creativeCrop(width: number, height: number) {
  const targetRatio = CREATIVE_WIDTH / CREATIVE_HEIGHT;
  let sourceWidth = width;
  let sourceHeight = width / targetRatio;
  if (sourceHeight > height) {
    sourceHeight = height;
    sourceWidth = height * targetRatio;
  }
  return {
    sx: (width - sourceWidth) / 2,
    sy: (height - sourceHeight) / 2,
    sw: sourceWidth,
    sh: sourceHeight,
  };
}

/** Centers the generated image and exports the exact 16:9 4K dimensions (3840 × 2160) for maximum visual impact. */
export async function prepareFacebookCreative(base64: string, mimeType = "image/jpeg"): Promise<Blob> {
  const image = new Image();
  image.src = `data:${mimeType};base64,${base64}`;
  await image.decode();
  const crop = creativeCrop(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = CREATIVE_WIDTH;
  canvas.height = CREATIVE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não conseguiu preparar a imagem. Tente novamente.");
  context.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, CREATIVE_WIDTH, CREATIVE_HEIGHT);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error("Não foi possível finalizar a imagem 16:9 em 4K (3840 × 2160)."));
  }, "image/jpeg", 0.92));
}
