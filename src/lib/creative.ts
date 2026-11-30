export const CREATIVE_WIDTH = 1200;
export const CREATIVE_HEIGHT = 630;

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

/** Builds the image generation prompt incorporating the chosen niche theme and strict product preservation rules. */
export function buildCreativeImagePrompt({ headline, audience, theme }: { headline: string; audience: string; theme: CreativeTheme }) {
  return `Crie uma arte publicitária profissional para uma postagem orgânica no feed do Facebook, em português do Brasil, usando a foto fornecida como referência obrigatória.
Preserve fielmente o produto, sua embalagem, cores, rótulos e proporções. Não adicione outros produtos, pessoas, avaliações, selos, logotipos ou promessas.
Composição horizontal limpa e premium para feed do Facebook (tema "${theme.label}"), com ${theme.promptDirection}, boa área de respiro, produto em destaque e legibilidade no celular.
Distribua título e produto lado a lado quando isso melhorar a leitura. Mantenha todos os elementos importantes afastados das bordas superior e inferior.
Inclua somente este título na arte, com ortografia exata: "${headline}".
Não inclua links, preços ou textos adicionais na imagem. Público: ${audience}.`;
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

/** Centers the generated image and exports the exact Facebook feed dimensions chosen by the user. */
export async function prepareFacebookCreative(base64: string): Promise<Blob> {
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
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
    else reject(new Error("Não foi possível finalizar a imagem no formato 1200 × 630."));
  }, "image/png"));
}
