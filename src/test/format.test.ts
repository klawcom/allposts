import { describe, expect, it } from "vitest";
import { countPerDay, insertAtSelection } from "@/lib/format";

describe("countPerDay", () => {
  it("counts timestamps into their local day and ignores days outside the window", () => {
    const now = new Date(2026, 10, 30, 12);
    const res = countPerDay(
      [new Date(2026, 10, 30, 9).toISOString(), new Date(2026, 10, 30, 20).toISOString(), new Date(2026, 10, 29, 1).toISOString(), new Date(2026, 9, 1).toISOString()],
      3, now,
    );
    expect(res.map((r) => r.total)).toEqual([0, 1, 2]);
    expect(res.at(-1)?.label).toBe("30/11");
  });
});

describe("insertAtSelection", () => {
  it("inserts an emoji at cursor position and advances cursor", () => {
    expect(insertAtSelection("Oferta imperdível", "🔥 ", 0, 0)).toEqual({
      value: "🔥 Oferta imperdível",
      cursor: 3,
    });
  });

  it("appends at the end when selection is omitted", () => {
    expect(insertAtSelection("Confira", " 👉", null, null)).toEqual({
      value: "Confira 👉",
      cursor: 10,
    });
  });
});
