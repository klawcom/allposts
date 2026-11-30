import { describe, expect, it } from "vitest";
import {
  buildGroupSearchQueries,
  buildGroupSearchQuery,
  extractGroupCandidateUrl,
  normalizeFacebookGroupUrl,
  parseGroupSearchResults,
  suggestNicheByKeywords,
} from "@/lib/group-discovery";

const input = { niche: "Suplementos", city: "São Paulo", state: "SP", keywords: "ofertas" };

describe("descoberta de grupos públicos", () => {
  it("normaliza o endereço do grupo e remove o rastreamento", () => {
    expect(normalizeFacebookGroupUrl("https://www.facebook.com/groups/ofertas-sp/?ref=share")).toBe("https://www.facebook.com/groups/ofertas-sp");
  });

  it("não aceita posts, páginas de descoberta ou sites externos como grupo estrito, mas extrai grupo pai na busca", () => {
    expect(normalizeFacebookGroupUrl("https://www.facebook.com/groups/ofertas-sp/posts/123")).toBeNull();
    expect(extractGroupCandidateUrl("https://www.facebook.com/groups/ofertas-sp/posts/123")).toBe("https://www.facebook.com/groups/ofertas-sp");
    expect(normalizeFacebookGroupUrl("https://www.facebook.com/groups/discover")).toBeNull();
    expect(extractGroupCandidateUrl("https://www.facebook.com/groups/discover")).toBeNull();
    expect(normalizeFacebookGroupUrl("https://example.com/groups/ofertas-sp")).toBeNull();
  });

  it("monta múltiplas consultas complementares sem restringir tudo a frase exata", () => {
    const query = buildGroupSearchQuery(input);
    expect(query).toContain("Suplementos");
    expect(query).toContain('"São Paulo"');
    const queries = buildGroupSearchQueries(input);
    expect(queries.length).toBeGreaterThanOrEqual(2);
    expect(queries[0]).not.toContain('"grupo público"');
  });

  it("sugere nicho por palavras-chave do nome do grupo", () => {
    const niches = [
      { id: "n1", name: "Eletrônicos" },
      { id: "n2", name: "Ofertas e promoções" },
      { id: "n3", name: "Casa e decoração" },
    ];
    expect(suggestNicheByKeywords("Celulares e Fones Gamer SP", niches)?.id).toBe("n1");
    expect(suggestNicheByKeywords("Utilidades de Cozinha e Lar", niches)?.id).toBe("n3");
  });

  it("retorna grupos relacionados (inclusive de posts indexados) ordenando confirmados primeiro", () => {
    const rows = [
      { url: "https://www.facebook.com/groups/sem-confirmacao/posts/999", title: "Suplementos SP", description: "Comunidade de São Paulo." },
      { url: "https://www.facebook.com/groups/privado-sp/", title: "Suplementos SP", description: "Grupo privado em São Paulo." },
      { url: "https://www.facebook.com/groups/suplementos-sp/", title: "Suplementos e Ofertas SP", description: "Grupo público de suplementos em São Paulo." },
      { url: "https://www.facebook.com/groups/culinaria/", title: "Culinária", description: "Grupo público de receitas." },
    ];
    expect(parseGroupSearchResults(rows, input)).toEqual([
      {
        name: "Suplementos e Ofertas SP",
        url: "https://www.facebook.com/groups/suplementos-sp",
        description: "Grupo público de suplementos em São Paulo.",
        publicEvidence: true,
      },
      {
        name: "Suplementos SP",
        url: "https://www.facebook.com/groups/sem-confirmacao",
        description: "Comunidade de São Paulo.",
        publicEvidence: false,
      },
    ]);
  });
});
