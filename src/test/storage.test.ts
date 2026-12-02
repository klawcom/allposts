import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadMediaFile, safeDownloadName } from "@/lib/storage";

describe("safeDownloadName", () => {
  it("appends matching extension when file name has no extension", () => {
    expect(safeDownloadName("Mini Aspirador — Ofertas", "image/png")).toBe("Mini Aspirador — Ofertas.png");
    expect(safeDownloadName("foto/produto", "image/jpeg")).toBe("foto-produto.jpg");
  });

  it("preserves existing valid extension", () => {
    expect(safeDownloadName("criativo.webp", "image/webp")).toBe("criativo.webp");
  });
});

describe("downloadMediaFile", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches cross-origin file as Blob and triggers download via object URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["png"], { type: "image/png" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const createObj = vi.fn().mockReturnValue("blob:http://localhost/fake-art");
    const revokeObj = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL: createObj, revokeObjectURL: revokeObj });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const res = await downloadMediaFile("https://cdn.example.com/signed.png", "Mini Aspirador", "image/png");

    expect(res).toBe("downloaded");
    expect(fetchMock).toHaveBeenCalledWith("https://cdn.example.com/signed.png");
    expect(createObj).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("falls back to opening URL in new tab if fetch fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("CORS blocked")));
    const openSpy = vi.fn();
    vi.stubGlobal("open", openSpy);

    const res = await downloadMediaFile("https://cdn.example.com/signed.png", "Mini Aspirador", "image/png");

    expect(res).toBe("opened");
    expect(openSpy).toHaveBeenCalledWith("https://cdn.example.com/signed.png", "_blank", "noopener,noreferrer");
  });
});
