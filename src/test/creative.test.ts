import { describe, expect, it } from "vitest";
import {
  CREATIVE_HEIGHT,
  CREATIVE_WIDTH,
  buildCreativeImagePrompt,
  creativeCrop,
  formatCreativePriceBadge,
  resolveCreativeTheme,
} from "@/lib/creative";

describe("formato do criativo 16:9 4K", () => {
  it("mantém a proporção exata de 3840 × 2160 (16:9 4K) sem recorte quando já é 16:9", () => {
    expect(CREATIVE_WIDTH).toBe(3840);
    expect(CREATIVE_HEIGHT).toBe(2160);
    expect(creativeCrop(3840, 2160)).toEqual({ sx: 0, sy: 0, sw: 3840, sh: 2160 });
  });

  it("adapta uma imagem quadrada para 16:9 centralizando verticalmente sem distorcer", () => {
    const crop = creativeCrop(1024, 1024);
    expect(crop.sw).toBe(1024);
    expect(crop.sh).toBeCloseTo(576);
    expect(crop.sy).toBeCloseTo(224);
  });
});

describe("formatCreativePriceBadge", () => {
  it("formata preço original, promocional e desconto reais para o selo do criativo", () => {
    const badge = formatCreativePriceBadge({ original_price: 249.9, promo_price: 137.65, discount_percent: 44.9 });
    expect(badge).toContain("DE");
    expect(badge).toContain("249,90");
    expect(badge).toContain("137,65");
    expect(badge).toContain("45% OFF");
  });

  it("retorna null quando não há preço cadastrado", () => {
    expect(formatCreativePriceBadge({ original_price: null, promo_price: null, discount_percent: null })).toBeNull();
  });
});

describe("temas e prompt hiper-realista de criativos", () => {
  it("seleciona o tema correspondente ignorando acentos e maiúsculas", () => {
    expect(resolveCreativeTheme("Eletrônicos").id).toBe("eletronicos");
    expect(resolveCreativeTheme("Casa e decoração").id).toBe("casa");
    expect(resolveCreativeTheme("Beleza e cuidados pessoais").id).toBe("beleza");
    expect(resolveCreativeTheme("Bebês e crianças").id).toBe("bebes");
    expect(resolveCreativeTheme("Ferramentas").id).toBe("ferramentas");
  });

  it("permite sobrescrever o tema manualmente e usa padrão para nicho desconhecido", () => {
    expect(resolveCreativeTheme("Eletrônicos", "ofertas").id).toBe("ofertas");
    expect(resolveCreativeTheme("Nicho personalizado qualquer", "auto").id).toBe("padrao");
  });

  it("inclui formato 16:9 4K hiper-realista, CTA, valor/desconto e poucos tópicos em letras grandes", () => {
    const theme = resolveCreativeTheme("Beleza e suplementos");
    const prompt = buildCreativeImagePrompt({
      headline: "CREATINA DARK LAB",
      cta: "COMPRE AGORA",
      priceText: "DE R$ 99,90 POR R$ 69,90 (-30% OFF)",
      highlights: ["Mais força", "Ganho de massa", "Energia nos treinos"],
      sceneDirection: "Academia escura profissional com foco no produto",
      audience: "Esporte e musculação",
      theme,
      isMercadoLivre: true,
    });
    expect(prompt).toContain("16:9");
    expect(prompt).toContain("4K");
    expect(prompt).toContain("hiper-realista");
    expect(prompt).toContain("CREATINA DARK LAB");
    expect(prompt).toContain("COMPRE AGORA");
    expect(prompt).toContain("DE R$ 99,90 POR R$ 69,90 (-30% OFF)");
    expect(prompt).toContain("Mais força");
    expect(prompt).toContain("Preserve fielmente o produto");
  });
});
