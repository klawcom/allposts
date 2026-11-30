import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import { computeDiscount } from "@/lib/data";
import { validateUpload } from "@/lib/storage";

describe("parseCsv", () => {
  it("parses quoted fields with commas and semicolon separators", () => {
    expect(parseCsv('nome,url\n"Ofertas, BR",https://fb.com/g/1\n')).toEqual([{ nome: "Ofertas, BR", url: "https://fb.com/g/1" }]);
    expect(parseCsv("nome;membros\r\nAchadinhos;1200")).toEqual([{ nome: "Achadinhos", membros: "1200" }]);
  });
});

describe("computeDiscount", () => {
  it("computes the percentage off and rejects invalid combinations", () => {
    expect(computeDiscount(200, 150)).toBe(25);
    expect(computeDiscount(99.9, 79.9)).toBe(20);
    expect(computeDiscount(100, 120)).toBeNull();
    expect(computeDiscount(null, 10)).toBeNull();
  });
});

describe("validateUpload", () => {
  it("accepts images/videos up to 50 MB only", () => {
    expect(validateUpload({ type: "image/png", size: 1000 })).toBeNull();
    expect(validateUpload({ type: "application/pdf", size: 1000 })).not.toBeNull();
    expect(validateUpload({ type: "video/mp4", size: 51 * 1024 * 1024 })).not.toBeNull();
  });
});
