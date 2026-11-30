import { describe, expect, it } from "vitest";
import { CREATIVE_HEIGHT, CREATIVE_WIDTH, buildCreativeImagePrompt, creativeCrop, resolveCreativeTheme } from "@/lib/creative";

describe("formato do criativo do Facebook", () => {
  it("centraliza a imagem de 1200 × 640 e remove 5 px em cada extremo", () => {
    expect(creativeCrop(1200, 640)).toEqual({ sx: 0, sy: 5, sw: 1200, sh: 630 });
    expect(CREATIVE_WIDTH).toBe(1200);
    expect(CREATIVE_HEIGHT).toBe(630);
  });

  it("mantém a proporção ao adaptar uma imagem quadrada sem distorcer", () => {
    const crop = creativeCrop(1024, 1024);
    expect(crop.sy).toBeCloseTo(243.2);
    expect(crop.sw).toBe(1024);
    expect(crop.sh).toBeCloseTo(537.6);
  });
});

describe("temas de criativos por nicho", () => {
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

  it("inclui tema e título exato no prompt preservando o produto real", () => {
    const theme = resolveCreativeTheme("Automotivo");
    const prompt = buildCreativeImagePrompt({ headline: "Som potente no carro", audience: "Automotivo", theme });
    expect(prompt).toContain("Automotivo & Performance");
    expect(prompt).toContain("Som potente no carro");
    expect(prompt).toContain("Preserve fielmente o produto");
  });
});
