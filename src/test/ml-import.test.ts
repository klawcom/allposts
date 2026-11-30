import { describe, expect, it } from "vitest";
import { cleanImportedDescription, extractProductUrl, isSecurityCheck, parseHtml, responsePageUrl } from "@/lib/ml-import.server";

describe("importação do Mercado Livre", () => {
  it("lê metadados em qualquer ordem e ignora miniaturas de outros produtos", () => {
    const html = `
      <meta content="Creatina 1 kg" property="og:title">
      <meta property="og:description" content="Creatina sem sabor">
      <meta property="og:image" content="https://http2.mlstatic.com/D_NQ_NP_123-MLB123-P.webp">
      <meta property="product:price:amount" content="78.92">
      <img src="https://http2.mlstatic.com/D_NQ_NP_2X_456-MLB456-F.webp">
      <img src="https://http2.mlstatic.com/D_Q_NP_2X_999-MLB999-T.webp">
    `;
    const result = parseHtml(html, "https://www.mercadolivre.com.br/produto/up/MLBU123");
    expect(result.title).toBe("Creatina 1 kg");
    expect(result.description).toBe("Creatina sem sabor");
    expect(result.price).toBe(78.92);
    expect(result.images).toEqual([
      "https://http2.mlstatic.com/D_NQ_NP_123-MLB123-P.webp",
      "https://http2.mlstatic.com/D_NQ_NP_2X_456-MLB456-F.webp",
    ]);
  });

  it("encontra o produto principal em um link social e remove o rastreamento", () => {
    const html = `<a href="https://www.mercadolivre.com.br/creatina/up/MLBU3816760106?pdp_filters=item_id%3AMLB4487281077#oferta">Ir para produto</a>`;
    expect(extractProductUrl(html, "https://www.mercadolivre.com.br/social/lidershop")).toBe("https://www.mercadolivre.com.br/creatina/up/MLBU3816760106");
  });

  it("usa a página social final em vez do link curto para localizar o anúncio e sua foto", () => {
    const metadata = {
      sourceURL: "https://meli.la/1gupBF5",
      url: "https://www.mercadolivre.com.br/social/lidershop?ref=abc",
    };
    expect(responsePageUrl(metadata, "https://meli.la/1gupBF5")).toBe("https://www.mercadolivre.com.br/social/lidershop?ref=abc");
  });

  it("não deixa links longos na descrição melhorada", () => {
    const result = cleanImportedDescription("Kit com creatina e coqueteleira. Link de afiliado: https://www.mercadolivre.com.br/produto?tracking=abc");
    expect(result).toBe("Kit com creatina e coqueteleira.");
  });

  it("recusa uma verificação de segurança no lugar dos dados do produto", () => {
    expect(isSecurityCheck({ title: "Mercado Livre", text: "Verificação de segurança. Confirme que você é humano." })).toBe(true);
    expect(isSecurityCheck({ title: "Creatina 1 kg", text: "Creatina pura sem sabor com coqueteleira." })).toBe(false);
  });
});
