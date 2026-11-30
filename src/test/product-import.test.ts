import { describe, expect, it } from "vitest";
import { cleanCanonicalUrl, isSecurityCheck, parseHtml } from "@/lib/product-import.server";

describe("importação multi-afiliados", () => {
  it("limpa parâmetros de rastreamento mantendo a URL canônica do produto", () => {
    expect(
      cleanCanonicalUrl(
        "https://pt.aliexpress.com/item/1005005139559394.html?aff_fcid=abc&terminal_id=123&afSmartRedirect=y&utm_source=fb",
      ),
    ).toBe("https://pt.aliexpress.com/item/1005005139559394.html");
  });

  it("extrai título limpo, fotos deduplicadas e preços do AliExpress", () => {
    const html = `
      <meta property="og:title" content="Controle GameSir G7 Pro - AliExpress 44" />
      <meta property="og:image" content="https://ae-pic-a1.aliexpress-media.com/kf/S3fe8233f79c24068a2fac1d51704a9dcc.png" />
      <img src="https://ae-pic-a1.aliexpress-media.com/kf/S3fe8233f79c24068a2fac1d51704a9dcc/Controle-GameSir.png" />
      <img src="https://ae-pic-a1.aliexpress-media.com/kf/S0511dd668b0844fe8f28008409ec8a38f.png" />
      <img src="https://ae-pic-a1.aliexpress-media.com/kf/S6d426a8dcf3b480bb7d1e83ab6666db10/208x824.png" />
      <script>window.__DATA__ = {"formatedActivityPrice":"R$ 349,90","formatedPrice":"R$ 499,90"};</script>
    `;
    const parsed = parseHtml(html, "https://pt.aliexpress.com/item/1005012922417632.html", "aliexpress");
    expect(parsed.marketplace).toBe("aliexpress");
    expect(parsed.title).toBe("Controle GameSir G7 Pro");
    expect(parsed.price).toBe(349.9);
    expect(parsed.originalPrice).toBe(499.9);
    expect(parsed.images).toEqual([
      "https://ae-pic-a1.aliexpress-media.com/kf/S3fe8233f79c24068a2fac1d51704a9dcc.png",
      "https://ae-pic-a1.aliexpress-media.com/kf/S0511dd668b0844fe8f28008409ec8a38f.png",
    ]);
  });

  it("extrai dados estruturados JSON-LD e imagens de Shopee, TikTok Shop e Temu", () => {
    const shopeeHtml = `
      <script type="application/ld+json">{"@type":"Product","name":"Fone TWS","offers":{"priceCurrency":"BRL","price":"79.90"}}</script>
      <img src="https://down-br.img.susercontent.com/file/br-11134207-abc_tn" />
    `;
    const shopee = parseHtml(shopeeHtml, "https://shopee.com.br/fone-i.1.2", "shopee");
    expect(shopee.title).toBe("Fone TWS");
    expect(shopee.price).toBe(79.9);
    expect(shopee.images).toEqual(["https://down-br.img.susercontent.com/file/br-11134207-abc"]);

    const temuHtml = `<img src="https://img.kwcdn.com/product/fancy/12345.jpg" />`;
    expect(parseHtml(temuHtml, "https://www.temu.com/br/item-g-1.html", "temu").images).toEqual([
      "https://img.kwcdn.com/product/fancy/12345.jpg",
    ]);

    const tiktokHtml = `<img src="https://p16-oec-va.ibyteimg.com/tos-maliva-i-o3syd03w52-us/produto.webp" />`;
    expect(parseHtml(tiktokHtml, "https://shop.tiktok.com/view/product/1", "tiktok_shop").images).toEqual([
      "https://p16-oec-va.ibyteimg.com/tos-maliva-i-o3syd03w52-us/produto.webp",
    ]);
  });

  it("identifica bloqueios anti-bot e desafios Cloudflare", () => {
    expect(isSecurityCheck({ title: "Just a moment...", text: "Verify you are human" })).toBe(true);
    expect(isSecurityCheck({ title: "SSD KOOTION 2TB", text: "Unidade interna SATA III 2.5" })).toBe(false);
  });
});

