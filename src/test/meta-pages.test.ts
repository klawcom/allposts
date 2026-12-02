import { describe, expect, it, vi } from "vitest";
import {
  eligibleBatchPageTasks,
  formatMetaGraphError,
  isMetaOwnerAuthorized,
  matchConnectedMetaPage,
  planPageScheduleTimes,
  validateMetaScheduleTime,
} from "@/lib/meta-pages";
import { publishToMetaGraphPage, resolveMetaPages } from "@/lib/meta-pages.server";

describe("isMetaOwnerAuthorized", () => {
  it("authorizes matching email (case-insensitive) or user ID and denies empty config", () => {
    expect(isMetaOwnerAuthorized({ id: "u1", email: "Claudinei@Example.com" }, { ownerEmail: "claudinei@example.com, outro@test.com" })).toBe(true);
    expect(isMetaOwnerAuthorized({ id: "u2", email: "outro@test.com" }, { ownerUserId: "u2" })).toBe(true);
    expect(isMetaOwnerAuthorized({ id: "u3", email: "intruso@test.com" }, { ownerEmail: "claudinei@example.com" })).toBe(false);
    expect(isMetaOwnerAuthorized({ id: "u1", email: "claudinei@example.com" }, {})).toBe(false);
  });
});

describe("validateMetaScheduleTime", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");

  it("rejects past, too-near (< 10 min), and too-far (> 30 days) timestamps", () => {
    expect(validateMetaScheduleTime("2026-12-01T11:59:00Z", now).ok).toBe(false);
    expect(validateMetaScheduleTime("2026-12-01T12:05:00Z", now).ok).toBe(false);
    expect(validateMetaScheduleTime("2027-01-10T12:00:00Z", now).ok).toBe(false);
  });

  it("accepts timestamps between 10 minutes and 30 days and returns UNIX seconds", () => {
    expect(validateMetaScheduleTime("2026-12-01T12:15:00Z", now)).toEqual({
      ok: true,
      unixSeconds: Math.floor(Date.parse("2026-12-01T12:15:00Z") / 1000),
    });
  });
});

describe("matchConnectedMetaPage", () => {
  const pages = [
    { id: "111222", name: "Ofertas da Hora", link: "https://www.facebook.com/ofertasdahora" },
    { id: "333444", name: "Achados Tech", link: "https://www.facebook.com/achadostech" },
  ];

  it("never matches Facebook Group URLs", () => {
    expect(matchConnectedMetaPage({ name: "Ofertas da Hora", url: "https://www.facebook.com/groups/111222" }, pages)).toBeNull();
  });

  it("matches by Page ID/link or exact Page name", () => {
    expect(matchConnectedMetaPage({ name: "Minha página", url: "https://www.facebook.com/111222" }, pages)?.id).toBe("111222");
    expect(matchConnectedMetaPage({ name: "Achados Tech", url: null }, pages)?.id).toBe("333444");
  });
});

describe("formatMetaGraphError", () => {
  it("translates expired token and missing permissions cleanly", () => {
    expect(formatMetaGraphError({ error: { code: 190, message: "Session expired" } })).toContain("expirado");
    expect(formatMetaGraphError({ error: { code: 200, message: "Requires pages_manage_posts" } })).toContain("pages_manage_posts");
  });
});

describe("resolveMetaPages", () => {
  it("fails closed when META_OWNER_EMAIL is missing or user is unauthorized", async () => {
    await expect(
      resolveMetaPages({ id: "u1", email: "user@test.com" }, { META_PAGE_ACCESS_TOKEN: "tok" }, vi.fn()),
    ).rejects.toThrow("META_OWNER_EMAIL");

    await expect(
      resolveMetaPages({ id: "u2", email: "other@test.com" }, { META_PAGE_ACCESS_TOKEN: "tok", META_OWNER_EMAIL: "owner@test.com" }, vi.fn()),
    ).rejects.toThrow("não está autorizada");
  });

  it("resolves a direct Page Access Token via /me when /me/accounts fails", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: { code: 100 } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "999", name: "Minha Página Oficial", link: "https://www.facebook.com/999" }) });

    const pages = await resolveMetaPages(
      { id: "u1", email: "owner@test.com" },
      { META_PAGE_ACCESS_TOKEN: "page-tok", META_OWNER_EMAIL: "owner@test.com" },
      fetcher as unknown as typeof fetch,
    );

    expect(pages).toEqual([
      { id: "999", name: "Minha Página Oficial", link: "https://www.facebook.com/999", accessToken: "page-tok" },
    ]);
  });
});

describe("publishToMetaGraphPage", () => {
  const page = { id: "999", name: "Minha Página", link: "https://www.facebook.com/999", accessToken: "page-tok" };

  it("publishes a single photo to /{pageId}/photos and returns clickable Facebook post URL", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "p1", post_id: "999_888" }),
    });

    const res = await publishToMetaGraphPage(
      {
        page,
        message: "⚡ Confira 👉 https://meli.la/2CMYp7r",
        media: [{ blob: new Blob(["img"], { type: "image/png" }), filename: "arte.png" }],
      },
      fetcher as unknown as typeof fetch,
    );

    expect(fetcher).toHaveBeenCalledWith("https://graph.facebook.com/v22.0/999/photos", expect.objectContaining({ method: "POST" }));
    expect(res).toEqual({ postId: "999_888", postUrl: "https://www.facebook.com/999_888", scheduledUnix: null });
  });

  it("uploads multiple photos as unpublished and publishes /feed with attached_media and scheduled_publish_time", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "photo-1" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "photo-2" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "999_777" }) });

    const futureIso = new Date(Date.now() + 2 * 3600_000).toISOString();
    const res = await publishToMetaGraphPage(
      {
        page,
        message: "Oferta em dose dupla",
        media: [
          { blob: new Blob(["1"], { type: "image/png" }), filename: "1.png" },
          { blob: new Blob(["2"], { type: "image/png" }), filename: "2.png" },
        ],
        scheduledForIso: futureIso,
      },
      fetcher as unknown as typeof fetch,
    );

    expect(fetcher).toHaveBeenCalledTimes(3);
    const feedCall = fetcher.mock.calls[2]!;
    expect(feedCall[0]).toBe("https://graph.facebook.com/v22.0/999/feed");
    const body = feedCall[1]?.body as URLSearchParams;
    expect(body.get("published")).toBe("false");
    expect(body.get("attached_media[0]")).toBe(JSON.stringify({ media_fbid: "photo-1" }));
    expect(body.get("attached_media[1]")).toBe(JSON.stringify({ media_fbid: "photo-2" }));
    expect(res.scheduledUnix).toBeTypeOf("number");
  });
});

describe("planPageScheduleTimes", () => {
  const now = Date.parse("2026-12-02T06:45:00.000Z");

  it("shifts expired or null timestamps starting at +15 min and spaces monotonically", () => {
    const planned = planPageScheduleTimes(
      [
        { id: "t1", scheduled_for: "2026-12-02T06:33:00.000Z" },
        { id: "t2", scheduled_for: null },
        { id: "t3", scheduled_for: "2026-12-02T06:50:00.000Z" },
      ],
      { minIntervalMinutes: 10, maxIntervalMinutes: 20, nowMs: now, rand: () => 0.5 },
    );

    expect(planned).toEqual([
      { taskId: "t1", scheduledForIso: "2026-12-02T07:00:00.000Z", adjusted: true },
      { taskId: "t2", scheduledForIso: "2026-12-02T07:15:00.000Z", adjusted: true },
      { taskId: "t3", scheduledForIso: "2026-12-02T07:30:00.000Z", adjusted: true },
    ]);
  });

  it("keeps already-valid future timestamps unless forceStartFromNow is enabled", () => {
    const tasks = [
      { id: "t1", scheduled_for: "2026-12-02T08:00:00.000Z" },
      { id: "t2", scheduled_for: "2026-12-02T08:30:00.000Z" },
    ];

    const kept = planPageScheduleTimes(tasks, {
      minIntervalMinutes: 10,
      maxIntervalMinutes: 10,
      nowMs: now,
    });
    expect(kept.map((x) => x.adjusted)).toEqual([false, false]);
    expect(kept.map((x) => x.scheduledForIso)).toEqual(["2026-12-02T08:00:00.000Z", "2026-12-02T08:30:00.000Z"]);

    const forced = planPageScheduleTimes(tasks, {
      minIntervalMinutes: 10,
      maxIntervalMinutes: 10,
      nowMs: now,
      forceStartFromNow: true,
    });
    expect(forced.map((x) => x.adjusted)).toEqual([true, true]);
    expect(forced.map((x) => x.scheduledForIso)).toEqual(["2026-12-02T07:00:00.000Z", "2026-12-02T07:10:00.000Z"]);
  });

  it("throws when batch spacing exceeds Meta 30-day limit", () => {
    expect(() =>
      planPageScheduleTimes(
        [
          { id: "t1", scheduled_for: null },
          { id: "t2", scheduled_for: null },
        ],
        { minIntervalMinutes: 45_000, maxIntervalMinutes: 45_000, nowMs: now },
      ),
    ).toThrow(/30 dias/);
  });
});

describe("eligibleBatchPageTasks", () => {
  const pages = [{ id: "158131", name: "Achadinhos Virais Top", link: "https://www.facebook.com/158131" }];

  it("selects only pending Page destinations and excludes Groups and completed tasks", () => {
    const selected = eligibleBatchPageTasks(
      [
        { id: "done-page", status: "publicado", groups: { name: "Achadinhos Virais Top", url: null, category: null } },
        { id: "group-url", status: "pendente", groups: { name: "Achadinhos Virais Top", url: "https://www.facebook.com/groups/999", category: null } },
        { id: "pending-page", status: "pendente", groups: { name: "Achadinhos Virais Top", url: null, category: null } },
        { id: "pending-cat", status: "pendente", groups: { name: "Minha Fanpage", url: null, category: "Página do Facebook" } },
        { id: "ambiguous-group", status: "pendente", groups: { name: "Grupo Sem Link", url: null, category: "Vendas" } },
      ],
      pages,
      "158131",
      "other-task",
    );

    expect(selected.map((x) => x.task.id)).toEqual(["pending-page", "pending-cat"]);
    expect(selected.every((x) => x.pageId === "158131")).toBe(true);
  });
});
