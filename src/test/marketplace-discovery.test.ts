import { describe, expect, it } from "vitest";
import {
  buildMarketplaceSearchQueries,
  buildMercadoLivreLiveUrl,
  extractMercadoLivreListingItems,
  extractMercadoLivreRankingLinks,
  filterMarketplaceSearchResults,
} from "@/lib/marketplace-discovery";

describe("busca direta de produtos em alta nos marketplaces", () => {
  it("monta consultas para todas as lojas ou loja específica excluindo pausados e internacionais no ML", () => {
    const allQueries = buildMarketplaceSearchQueries({ marketplace: "all", mode: "virais", query: "fone bluetooth" });
    expect(allQueries).toHaveLength(5);
    expect(allQueries.some((q) => q.includes("aliexpress") && q.includes("fone bluetooth"))).toBe(true);

    const mlQueries = buildMarketplaceSearchQueries({ marketplace: "mercado_livre", mode: "mais_vendidos", query: "creatina" });
    expect(mlQueries[0]).toContain("site:mercadolivre.com.br/p/");
    expect(mlQueries[0]).toContain('-"anúncio pausado"');
    expect(mlQueries[0]).toContain('-"compra internacional"');
    expect(mlQueries[0]).toContain("creatina");
  });

  it("gera URL ao vivo do Mercado Livre para busca ou rankings oficiais", () => {
    expect(buildMercadoLivreLiveUrl("mais_vendidos", "Fone Bluetooth")).toBe("https://lista.mercadolivre.com.br/fone-bluetooth");
    expect(buildMercadoLivreLiveUrl("mais_vendidos", "")).toBe("https://www.mercadolivre.com.br/mais-vendidos");
    expect(buildMercadoLivreLiveUrl("ofertas", "")).toBe("https://www.mercadolivre.com.br/ofertas");
  });

  it("filtra páginas de pesquisa, anúncios pausados e compras internacionais", () => {
    const rows = [
      {
        url: "https://pt.aliexpress.com/item/1005005139559394.html?utm_source=google&aff_fcid=xyz",
        title: "SSD KOOTION 2TB - AliExpress 44",
        description: "Mais vendido por R$ 289,90 com frete grátis",
      },
      {
        url: "https://lista.mercadolivre.com.br/fone-bluetooth",
        title: "Fone Bluetooth no Mercado Livre",
        description: "Resultados de pesquisa",
      },
      {
        url: "https://www.mercadolivre.com.br/fone-x/p/MLB123456",
        title: "Fone X",
        description: "Anúncio pausado no momento",
      },
      {
        url: "https://www.mercadolivre.com.br/fone-y/p/MLB789012",
        title: "Fone Y",
        description: "Compra Internacional enviado da China",
      },
      {
        url: "https://www.mercadolivre.com.br/fone-z/p/MLB345678",
        title: "Fone Z Original",
        description: "Mais vendido no Brasil por R$ 149,90",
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
      marketplace: "mercado_livre",
      title: "Fone Z Original",
      url: "https://www.mercadolivre.com.br/fone-z/p/MLB345678",
      priceText: "R$ 149,90",
    });
  });

  it("extrai cards ativos da listagem ao vivo do Mercado Livre ignorando internacionais", () => {
    const html = `
      <li class="ui-search-layout__item"><a class="poly-component__title" href="https://www.mercadolivre.com.br/creatina-dark-lab/p/MLB222333?pdp_filters=abc">Creatina Dark Lab 300g</a><span>R$ 69,90</span></li>
      <li class="ui-search-layout__item"><a class="poly-component__title" href="https://www.mercadolivre.com.br/gadget-importado/p/MLB999888">Gadget Importado</a><span>COMPRA INTERNACIONAL R$ 99,00</span></li>
    `;
    const rows = extractMercadoLivreListingItems(html);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.url).toBe("https://www.mercadolivre.com.br/creatina-dark-lab/p/MLB222333");
    expect(rows[0]!.description).toContain("R$ 69,90");

    const legacy = extractMercadoLivreRankingLinks(
      `<a href="https://www.mercadolivre.com.br/creatina-monohidratada/p/MLB123456?pdp_filters=abc">Creatina Monohidratada 300g</a>`,
    );
    expect(legacy).toHaveLength(1);
  });
});

