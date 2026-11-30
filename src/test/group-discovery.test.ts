import { describe, expect, it } from "vitest";
import { buildGroupSearchQuery, normalizeFacebookGroupUrl, parseGroupSearchResults } from "@/lib/group-discovery";

const input = { niche: "Suplementos", city: "São Paulo", state: "SP", keywords: "ofertas" };

describe("descoberta de grupos públicos", () => {
  it("normaliza o endereço do grupo e remove o rastreamento", () => {
    expect(normalizeFacebookGroupUrl("https://www.facebook.com/groups/ofertas-sp/?ref=share")).toBe("https://www.facebook.com/groups/ofertas-sp");
  });

  it("não aceita posts, páginas de descoberta ou sites externos como grupo", () => {
    expect(normalizeFacebookGroupUrl("https://www.facebook.com/groups/ofertas-sp/posts/123")).toBeNull();
    expect(normalizeFacebookGroupUrl("https://www.facebook.com/groups/discover")).toBeNull();
    expect(normalizeFacebookGroupUrl("https://example.com/groups/ofertas-sp")).toBeNull();
  });

  it("monta a busca com nicho, cidade, estado e palavras-chave", () => {
    const query = buildGroupSearchQuery(input);
    expect(query).toContain("Suplementos");
    expect(query).toContain('"São Paulo"');
    expect(query).toContain("SP");
    expect(query).toContain("ofertas");
  });

  it("retorna grupos relacionados e separa visibilidade confirmada da que exige revisão", () => {
    const rows = [
      { url: "https://www.facebook.com/groups/suplementos-sp/", title: "Suplementos e Ofertas SP", description: "Grupo público de suplementos em São Paulo." },
      { url: "https://www.facebook.com/groups/privado-sp/", title: "Suplementos SP", description: "Grupo privado em São Paulo." },
      { url: "https://www.facebook.com/groups/sem-confirmacao/", title: "Suplementos SP", description: "Comunidade de São Paulo." },
      { url: "https://www.facebook.com/groups/culinaria/", title: "Culinária", description: "Grupo público de receitas." },
    ];
    expect(parseGroupSearchResults(rows, input)).toEqual([{
      name: "Suplementos e Ofertas SP",
      url: "https://www.facebook.com/groups/suplementos-sp",
      description: "Grupo público de suplementos em São Paulo.",
      publicEvidence: true,
    }, {
      name: "Suplementos SP",
      url: "https://www.facebook.com/groups/sem-confirmacao",
      description: "Comunidade de São Paulo.",
      publicEvidence: false,
    }]);
  });
});
