import { describe, expect, it } from "vitest";
import {
  detectMarketplaceFromUrl,
  detectProductMarketplace,
  isSupportedAffiliateUrl,
  marketplaceUrgencyLabel,
} from "@/lib/marketplace";

describe("detecção de plataformas de afiliados", () => {
  it("reconhece links curtos e completos das 5 lojas", () => {
    expect(detectMarketplaceFromUrl("https://meli.la/1gupBF5")).toBe("mercado_livre");
    expect(detectMarketplaceFromUrl("https://www.mercadolivre.com.br/produto/p/MLB123")).toBe("mercado_livre");
    expect(detectMarketplaceFromUrl("https://s.click.aliexpress.com/e/_c3cXFWMd")).toBe("aliexpress");
    expect(detectMarketplaceFromUrl("https://pt.aliexpress.com/item/1005005139559394.html")).toBe("aliexpress");
    expect(detectMarketplaceFromUrl("https://s.shopee.com.br/abc123")).toBe("shopee");
    expect(detectMarketplaceFromUrl("https://shopee.com.br/product/123/456")).toBe("shopee");
    expect(detectMarketplaceFromUrl("https://vt.tiktok.com/ZSY12345/")).toBe("tiktok_shop");
    expect(detectMarketplaceFromUrl("https://shop.tiktok.com/view/product/123")).toBe("tiktok_shop");
    expect(detectMarketplaceFromUrl("https://temu.to/m/abc123")).toBe("temu");
    expect(detectMarketplaceFromUrl("https://www.temu.com/br/produto-g-123.html")).toBe("temu");
  });

  it("rejeita domínios não suportados ou URLs inválidas", () => {
    expect(isSupportedAffiliateUrl("https://exemplo.com/produto")).toBe(false);
    expect(isSupportedAffiliateUrl("ftp://aliexpress.com/item/1")).toBe(false);
    expect(isSupportedAffiliateUrl("nao-e-url")).toBe(false);
    expect(isSupportedAffiliateUrl("https://s.click.aliexpress.com/e/_c4OQx6Lb")).toBe(true);
  });

  it("identifica a loja pelo produto ou observações e gera rótulo de urgência", () => {
    expect(
      detectProductMarketplace({
        affiliate_url: "https://s.click.aliexpress.com/e/_c399nrPX",
        product_url: null,
        notes: null,
      }),
    ).toBe("aliexpress");
    expect(
      marketplaceUrgencyLabel({
        affiliate_url: "https://s.shopee.com.br/abc",
        product_url: null,
      }),
    ).toBe("na Shopee");
    expect(
      marketplaceUrgencyLabel({
        affiliate_url: null,
        product_url: null,
        notes: "Importado (Temu) com IA.",
      }),
    ).toBe("na Temu");
    expect(marketplaceUrgencyLabel({ affiliate_url: null, product_url: null })).toBe("na loja");
  });
});

