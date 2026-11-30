import { describe, expect, it } from "vitest";
import { CREATIVE_HEIGHT, CREATIVE_WIDTH, creativeCrop } from "@/lib/creative";

describe("formato do criativo do Facebook", () => {
  it("centraliza a imagem de 1200 × 640 e remove 5 px em cada extremo", () => {
    expect(creativeCrop(1200, 640)).toEqual({ sx: 0, sy: 5, sw: 1200, sh: 630 });
    expect(CREATIVE_WIDTH).toBe(1200);
    expect(CREATIVE_HEIGHT).toBe(630);
  });

  it("mantém a proporção ao adaptar uma imagem quadrada sem distorcer", () => {
    const crop = creativeCrop(1024, 1024);
    expect(crop.sy).toBeCloseTo(243.2);
    expect(crop.sw).toBe(1024);
    expect(crop.sh).toBeCloseTo(537.6);
  });
});
