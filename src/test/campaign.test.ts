import { describe, expect, it } from "vitest";
import { buildQueue, recentlyPostedGroups, defaultPostText, formatVariationPost, parseDestinationLine, rankMediaForSelection, resolveTaskMedia, rotatePosts, publishedToday, safeExternalUrl } from "@/lib/campaign";

describe("buildQueue", () => {
  it("creates one task per product×group, spaced by the interval", () => {
    const q = buildQueue(["p1", "p2"], ["g1"], new Date("2026-12-01T12:00:00Z"), 30);
    expect(q).toHaveLength(2);
    expect(q[1]!.scheduled_for).toBe("2026-12-01T12:30:00.000Z");
  });
  it("prevents duplicates against already queued pairs", () => {
    const q = buildQueue(["p1"], ["g1", "g2"], null, 10, [{ product_id: "p1", group_id: "g1" }]);
    expect(q.map((t) => t.group_id)).toEqual(["g2"]);
    expect(q[0]!.scheduled_for).toBeNull();
  });
});

describe("recentlyPostedGroups", () => {
  it("flags groups with a publication inside the window only", () => {
    const now = Date.parse("2026-12-01T12:00:00Z");
    const s = recentlyPostedGroups([
      { group_id: "g1", created_at: "2026-12-01T02:00:00Z", status: "publicado" },
      { group_id: "g2", created_at: "2026-11-29T02:00:00Z", status: "publicado" },
      { group_id: "g3", created_at: "2026-12-01T11:00:00Z", status: "falha" },
    ], 24, now);
    expect([...s]).toEqual(["g1"]);
  });
});

describe("defaultPostText", () => {
  it("builds concise CTA + link + tags without disclosing affiliate link or commission", () => {
    const t = defaultPostText({ name: "Fone X", promo_price: 80, original_price: 100, discount_percent: 20, affiliate_url: "https://meli.la/12345", product_url: null });
    const firstLine = t.split("\n")[0];
    expect(firstLine).toContain("https://meli.la/12345");
    expect(t).toContain("@mercadolivre");
    expect(t).toContain("#ofertas");
    expect(t.toLowerCase()).not.toContain("comissão");
    expect(t.toLowerCase()).not.toContain("afiliado");
    expect(t.toLowerCase()).not.toContain("#publi");
  });

  it("includes marketplace tag for AliExpress without @mercadolivre", () => {
    const ali = defaultPostText({ name: "SSD 2TB", promo_price: 299, original_price: null, discount_percent: null, affiliate_url: "https://s.click.aliexpress.com/e/_c3cXFWMd", product_url: null });
    expect(ali).toContain("#aliexpress");
    expect(ali).not.toContain("@mercadolivre");
  });

  it("handles products without links safely", () => {
    const t = defaultPostText({ name: "Mouse Y", promo_price: null, original_price: 90, discount_percent: null, affiliate_url: null, product_url: null });
    expect(t.split("\n")[0]).toContain("Oferta imperdível");
    expect(t).toContain("#ofertas");
  });
});

describe("formatVariationPost", () => {
  it("keeps hook_line + link, strips affiliate disclaimer, and automatically tags @mercadolivre", () => {
    const text = formatVariationPost(
      { hook_line: "⚡ Oferta imperdível!", title: "", body: "", benefits: [], cta: "Compre agora! Link de afiliado: posso receber comissão #publi" },
      "https://meli.la/abc",
    );
    expect(text.split("\n")[0]).toBe("⚡ Oferta imperdível! 👉 https://meli.la/abc");
    expect(text).toContain("@mercadolivre");
    expect(text.toLowerCase()).not.toContain("comissão");
    expect(text.toLowerCase()).not.toContain("link de afiliado");
    expect(text.toLowerCase()).not.toContain("#publi");
  });

  it("supports legacy variations without hook_line", () => {
    const text = formatVariationPost({ title: "Título", body: "Corpo", benefits: ["Benefício"], cta: "CTA" });
    expect(text.split("\n")[0]).toBe("Título");
    expect(text).toContain("#ofertas");
  });
});

describe("resolveTaskMedia and rankMediaForSelection", () => {
  const media = [
    { id: "m1", product_id: "p1", campaign_id: null },
    { id: "m2", product_id: "p2", campaign_id: null },
    { id: "m3", product_id: null, campaign_id: "c1" },
  ];

  it("inherits campaign media filtered to task product and generic media when task selection is null", () => {
    expect(resolveTaskMedia({ product_id: "p1", selected_media_ids: null }, ["m1", "m2", "m3"], media).map((m) => m.id)).toEqual(["m1", "m3"]);
  });

  it("respects explicit empty selection on a task", () => {
    expect(resolveTaskMedia({ product_id: "p1", selected_media_ids: [] }, ["m1", "m3"], media)).toEqual([]);
  });

  it("uses explicit task selection when provided", () => {
    expect(resolveTaskMedia({ product_id: "p1", selected_media_ids: ["m2"] }, ["m1"], media).map((m) => m.id)).toEqual(["m2"]);
  });

  it("ranks product-linked media before campaign and unrelated media", () => {
    expect(rankMediaForSelection([media[1]!, media[2]!, media[0]!], ["p1"], "c1").map((m) => m.id)).toEqual(["m1", "m3", "m2"]);
  });
});

describe("random interval and rotation", () => {
  it("spaces tasks within the min–max interval", () => {
    const q = buildQueue(["p1"], ["g1", "g2", "g3"], new Date("2026-12-01T12:00:00Z"), { min: 10, max: 20 }, [], () => 0.5);
    expect(q.map((t) => t.scheduled_for)).toEqual(["2026-12-01T12:00:00.000Z", "2026-12-01T12:15:00.000Z", "2026-12-01T12:30:00.000Z"]);
  });
  it("rotates texts of the same product across groups", () => {
    const ids = rotatePosts([{ product_id: "p" }, { product_id: "p" }, { product_id: "p" }], [{ id: "a", product_id: "p" }, { id: "b", product_id: "p" }]);
    expect(ids).toEqual(["a", "b", "a"]);
  });
  it("counts only today's published logs", () => {
    const now = new Date(2026, 11, 1, 15);
    expect(publishedToday([{ created_at: new Date(2026, 11, 1, 9).toISOString(), status: "publicado" }, { created_at: new Date(2026, 10, 30).toISOString(), status: "publicado" }, { created_at: new Date(2026, 11, 1, 10).toISOString(), status: "falha" }], now)).toBe(1);
  });
});

describe("safeExternalUrl and parseDestinationLine", () => {
  it("normalizes http(s) and bare domain URLs while rejecting invalid/unsafe links", () => {
    expect(safeExternalUrl("https://www.facebook.com/groups/123")).toBe("https://www.facebook.com/groups/123");
    expect(safeExternalUrl("facebook.com/minhapagina")).toBe("https://facebook.com/minhapagina");
    expect(safeExternalUrl("")).toBeNull();
    expect(safeExternalUrl("#")).toBeNull();
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
  });

  it("extracts readable names and valid URLs for groups, pages, and bare IDs", () => {
    expect(parseDestinationLine("https://www.facebook.com/groups/achadinhos-br/?ref=share")).toEqual({
      nome: "achadinhos br",
      url: "https://www.facebook.com/groups/achadinhos-br/?ref=share",
    });
    expect(parseDestinationLine("https://www.facebook.com/MinhaLojaOfertas")).toEqual({
      nome: "MinhaLojaOfertas",
      url: "https://www.facebook.com/MinhaLojaOfertas",
    });
    expect(parseDestinationLine("2303376700489053")).toEqual({
      nome: "2303376700489053",
      url: "https://www.facebook.com/groups/2303376700489053",
    });
  });
});
