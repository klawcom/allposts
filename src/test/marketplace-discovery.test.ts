import { describe, expect, it } from "vitest";
import {
  buildMarketplaceSearchQueries,
  extractMercadoLivreRankingLinks,
  filterMarketplaceSearchResults,
} from "@/lib/marketplace-discovery";

describe("busca direta de produtos em alta nos marketplaces", () => {
  it("monta consultas para todas as lojas ou loja específica conforme o critério", () => {
    const allQueries = buildMarketplaceSearchQueries({ marketplace: "all", mode: "virais", query: "fone bluetooth" });
    expect(allQueries).toHaveLength(5);
    expect(allQueries.some((q) => q.includes("aliexpress") && q.includes("fone bluetooth"))).toBe(true);

    const mlQueries = buildMarketplaceSearchQueries({ marketplace: "mercado_livre", mode: "mais_vendidos", query: "creatina" });
    expect(mlQueries[0]).toContain("mais vendidos");
    expect(mlQueries[0]).toContain("creatina");
  });

  it("filtra páginas não-produto, limpa rastreamento e extrai preço explícito do snippet", () => {
    const rows = [
      {
        url: "https://pt.aliexpress.com/item/1005005139559394.html?utm_source=google&aff_fcid=xyz",
        title: "SSD KOOTION 2TB - AliExpress 44",
        description: "Mais vendido por R$ 289,90 com frete grátis",
      },
      {
        url: "https://www.mercadolivre.com.br/ajuda/contato",
        title: "Ajuda Mercado Livre",
        description: "Central de atendimento",
      },
      {
        url: "https://shopee.com.br/Fone-Bluetooth-i.123.456",
        title: "Fone Bluetooth TWS | Shopee Brasil",
        description: "Achadinho viral",
      },
    ];

    const filtered = filterMarketplaceSearchResults(rows, "all");
    expect(filtered).toHaveLength(2);
    expect(filtered[0]).toMatchObject({
      marketplace: "aliexpress",
      title: "SSD KOOTION 2TB",
      url: "https://pt.aliexpress.com/item/1005005139559394.html",
      priceText: "R$ 289,90",
    });
    expect(filtered[1]).toMatchObject({
      marketplace: "shopee",
      title: "Fone Bluetooth TWS",
      priceText: null,
    });
  });

  it("extrai links de produtos de página de ranking do Mercado Livre", () => {
    const html = `
      <a href="https://www.mercadolivre.com.br/creatina-monohidratada/p/MLB123456?pdp_filters=abc">Creatina Monohidratada 300g</a>
      <a href="https://www.mercadolivre.com.br/ajuda">Ajuda</a>
    `;
    const rows = extractMercadoLivreRankingLinks(html);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.url).toBe("https://www.mercadolivre.com.br/creatina-monohidratada/p/MLB123456");
  });
});

