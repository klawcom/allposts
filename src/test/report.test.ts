import { describe, expect, it } from "vitest";
import { topCounts, toCsv } from "@/lib/report";

describe("topCounts", () => {
  it("ranks by frequency and ignores empty keys", () => {
    expect(topCounts([{ k: "a" }, { k: "b" }, { k: "a" }, { k: null }], (r) => r.k)).toEqual([{ name: "a", total: 2 }, { name: "b", total: 1 }]);
  });
});
describe("toCsv", () => {
  it("quotes values and escapes quotes", () => {
    expect(toCsv([{ nome: 'Fone "X"', total: 2 }])).toBe('"nome";"total"\n"Fone ""X""";"2"');
  });
});
