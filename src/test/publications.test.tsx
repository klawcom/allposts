import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  groupUrl: null as string | null,
  groupName: "Minha página",
  groupCategory: null as string | null,
  customTasks: null as unknown[] | null,
  metaPages: [] as { id: string; name: string; link: string }[],
  publishCalls: [] as unknown[],
  taskUpdates: [] as unknown[],
  logInserts: [] as unknown[],
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: (fn: unknown) => {
      if (fn && (fn as { __name?: string }).__name === "getMetaPagesStatus") {
        return async () => ({
          hasToken: state.metaPages.length > 0,
          hasOwnerGuard: true,
          authorized: state.metaPages.length > 0,
          configured: state.metaPages.length > 0,
          pages: state.metaPages,
          error: null,
          userEmail: "owner@test.com",
        });
      }
      if (fn && (fn as { __name?: string }).__name === "publishTaskToMetaPage") {
        return async (args: unknown) => {
          state.publishCalls.push(args);
          return { postId: "999_1", postUrl: "https://www.facebook.com/999_1", pageName: "Minha página", scheduled: false };
        };
      }
      return vi.fn();
    },
  };
});

vi.mock("@/lib/meta-pages.functions", () => ({
  getMetaPagesStatus: { __name: "getMetaPagesStatus" },
  publishTaskToMetaPage: { __name: "publishTaskToMetaPage" },
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
    createFileRoute: () => (opts: { component: React.ComponentType }) => ({
      options: opts,
      useSearch: () => ({ campaign: "camp-1" }),
      useNavigate: () => vi.fn(),
    }),
  };
});

vi.mock("@/integrations/supabase/client", () => {
  const makeQuery = (table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      gte: () => chain,
      in: () => chain,
      order: () => chain,
      single: async () => {
        if (table === "campaigns") {
          return { data: { facebook_profile_id: null, status: "em_andamento", selected_media_ids: [] }, error: null };
        }
        return { data: null, error: null };
      },
      maybeSingle: async () => ({ data: { preferences: {} }, error: null }),
      update: (payload: unknown) => ({
        eq: async () => {
          if (table === "scheduled_tasks") state.taskUpdates.push(payload);
          return { error: null };
        },
        in: async () => ({ error: null }),
      }),
      insert: async (payload: unknown) => {
        if (table === "publication_logs") state.logInserts.push(payload);
        return { error: null };
      },
      then: (resolve: (value: { data: unknown; error: null }) => void) => {
        if (table === "campaigns") {
          return resolve({ data: [{ id: "camp-1", name: "Teste", facebook_profiles: null, campaign_products: [{ count: 1 }], campaign_groups: [{ count: 1 }] }], error: null });
        }
        if (table === "media") return resolve({ data: [], error: null });
        if (table === "publication_logs") return resolve({ data: [], error: null });
        if (table === "scheduled_tasks") {
          return resolve({
            data: state.customTasks ?? [
              {
                id: "task-1",
                campaign_id: "camp-1",
                product_id: "prod-1",
                group_id: "grp-1",
                post_id: null,
                position: 0,
                status: "pendente",
                scheduled_for: "2026-12-01T16:47:00.000Z",
                selected_media_ids: null,
                posts: null,
                products: {
                  id: "prod-1",
                  name: "Mini Aspirador",
                  promo_price: 25.47,
                  original_price: 59.99,
                  discount_percent: 57.5,
                  affiliate_url: "https://meli.la/2CMYp7r",
                  product_url: null,
                  image_url: null,
                },
                groups: {
                  id: "grp-1",
                  name: state.groupName,
                  url: state.groupUrl,
                  category: state.groupCategory,
                  commercial_allowed: false,
                },
              },
            ],
            error: null,
          });
        }
        return resolve({ data: [], error: null });
      },
    };
    return chain;
  };

  return {
    supabase: {
      from: (table: string) => makeQuery(table),
      storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
    },
  };
});

import { Route } from "@/routes/_authenticated/publications";

function renderPublications() {
  const Component = Route.options.component!;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Component />
    </QueryClientProvider>,
  );
}

describe("PublicationsPage", () => {
  beforeEach(() => {
    state.groupUrl = null;
    state.groupName = "Minha página";
    state.groupCategory = null;
    state.customTasks = null;
    state.metaPages = [];
    state.publishCalls = [];
    state.taskUpdates = [];
    state.logInserts = [];
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("disables destination actions and warns when group/page has no Facebook URL", async () => {
    renderPublications();
    expect(await screen.findByText(/está sem link do Facebook cadastrado/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copiar texto e abrir destino/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Abrir destino$/i })).toBeDisabled();
  });

  it("copies text and opens destination URL in one click when URL is present", async () => {
    state.groupUrl = "https://www.facebook.com/groups/2303376700489053";
    state.groupName = "2303376700489053";
    const openSpy = vi.fn();
    vi.stubGlobal("open", openSpy);

    renderPublications();
    const btn = await screen.findByRole("button", { name: /Copiar texto e abrir destino/i });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("https://meli.la/2CMYp7r"));
      expect(openSpy).toHaveBeenCalledWith("https://www.facebook.com/groups/2303376700489053", "_blank", "noopener,noreferrer");
    });
  });

  it("records manual publication confirmation in Supabase when Confirmar publicado is clicked", async () => {
    state.groupUrl = "https://www.facebook.com/groups/2303376700489053";
    renderPublications();
    const confirmBtn = await screen.findByRole("button", { name: /Confirmar publicado/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(state.taskUpdates).toContainEqual({ status: "publicado" });
      expect(state.logInserts).toHaveLength(1);
    });
  });

  it("allows direct publishing to a connected Meta Page via official Graph API", async () => {
    state.groupUrl = null;
    state.groupName = "Minha página";
    state.groupCategory = "Página do Facebook";
    state.metaPages = [{ id: "page-123", name: "Minha página", link: "https://www.facebook.com/page-123" }];

    renderPublications();
    const publishBtn = await screen.findByRole("button", { name: /Publicar agora na Página/i });
    await waitFor(() => expect(publishBtn).toBeEnabled());
    fireEvent.click(publishBtn);

    await waitFor(() => {
      expect(state.publishCalls).toHaveLength(1);
      expect(state.publishCalls[0]).toEqual({
        data: expect.objectContaining({ taskId: "task-1", pageId: "page-123", mode: "now" }),
      });
    });
  });

  it("offers quick +15 min scheduling when an overdue task cannot be scheduled directly", async () => {
    state.groupUrl = null;
    state.groupName = "Minha página";
    state.groupCategory = "Página do Facebook";
    state.metaPages = [{ id: "page-123", name: "Minha página", link: "https://www.facebook.com/page-123" }];

    renderPublications();
    const quickBtn = await screen.findByRole("button", { name: /Agendar \(\+15 min\)/i });
    await waitFor(() => expect(quickBtn).toBeEnabled());
    fireEvent.click(quickBtn);

    await waitFor(() => {
      expect(state.publishCalls).toHaveLength(1);
      const call = state.publishCalls[0] as { data: { taskId: string; pageId: string; mode: string; scheduledForIso: string } };
      expect(call.data.taskId).toBe("task-1");
      expect(call.data.pageId).toBe("page-123");
      expect(call.data.mode).toBe("schedule");
      expect(Date.parse(call.data.scheduledForIso)).toBeGreaterThan(Date.now() + 10 * 60_000);
    });
  });

  it("schedules all pending Page tasks in one click while keeping Facebook Groups assisted-only", async () => {
    state.metaPages = [{ id: "page-123", name: "Minha página", link: "https://www.facebook.com/page-123" }];
    const baseProd = {
      id: "prod-1",
      name: "Mini Aspirador",
      promo_price: 25.47,
      original_price: 59.99,
      discount_percent: 57.5,
      affiliate_url: "https://meli.la/2CMYp7r",
      product_url: null,
      image_url: null,
    };
    state.customTasks = [
      {
        id: "task-done",
        campaign_id: "camp-1",
        product_id: "prod-1",
        group_id: "grp-page",
        post_id: null,
        position: 0,
        status: "publicado",
        scheduled_for: "2026-12-01T10:00:00.000Z",
        selected_media_ids: null,
        posts: null,
        products: baseProd,
        groups: { id: "grp-page", name: "Minha página", url: null, category: null, commercial_allowed: false },
      },
      {
        id: "task-page-1",
        campaign_id: "camp-1",
        product_id: "prod-1",
        group_id: "grp-page",
        post_id: null,
        position: 1,
        status: "pendente",
        scheduled_for: "2026-12-01T10:30:00.000Z",
        selected_media_ids: null,
        posts: null,
        products: baseProd,
        groups: { id: "grp-page", name: "Minha página", url: null, category: null, commercial_allowed: false },
      },
      {
        id: "task-page-2",
        campaign_id: "camp-1",
        product_id: "prod-1",
        group_id: "grp-page",
        post_id: null,
        position: 2,
        status: "pendente",
        scheduled_for: null,
        selected_media_ids: null,
        posts: null,
        products: baseProd,
        groups: { id: "grp-page", name: "Minha página", url: null, category: null, commercial_allowed: false },
      },
      {
        id: "task-group",
        campaign_id: "camp-1",
        product_id: "prod-1",
        group_id: "grp-fb",
        post_id: null,
        position: 3,
        status: "pendente",
        scheduled_for: null,
        selected_media_ids: null,
        posts: null,
        products: baseProd,
        groups: { id: "grp-fb", name: "Grupo de Ofertas", url: "https://www.facebook.com/groups/777", category: null, commercial_allowed: true },
      },
    ];

    renderPublications();
    const batchBtn = await screen.findByRole("button", { name: /Agendar toda a fila na Página \(2\)/i });
    fireEvent.click(batchBtn);

    await waitFor(() => {
      expect(state.publishCalls).toHaveLength(2);
    });
    const first = (state.publishCalls[0] as { data: { taskId: string; mode: string; scheduledForIso: string } }).data;
    const second = (state.publishCalls[1] as { data: { taskId: string; mode: string; scheduledForIso: string } }).data;
    expect(first.taskId).toBe("task-page-1");
    expect(second.taskId).toBe("task-page-2");
    expect(first.mode).toBe("schedule");
    expect(second.mode).toBe("schedule");
    expect(Date.parse(first.scheduledForIso)).toBeGreaterThan(Date.now() + 10 * 60_000);
    expect(Date.parse(second.scheduledForIso)).toBeGreaterThan(Date.parse(first.scheduledForIso));
  });
});
