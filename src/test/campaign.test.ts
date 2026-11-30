import { describe, expect, it } from "vitest";
import { buildQueue, recentlyPostedGroups, defaultPostText, rotatePosts, publishedToday } from "@/lib/campaign";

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
  it("uses only stored data and discloses the affiliate link", () => {
    const t = defaultPostText({ name: "Fone X", promo_price: 80, original_price: 100, discount_percent: 20, affiliate_url: "https://a.co", product_url: null });
    expect(t).toContain("Fone X");
    expect(t).toContain("(-20%)");
    expect(t).toContain("https://a.co");
    expect(t).toContain("comissão");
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
