import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type Table = "products" | "groups" | "facebook_profiles" | "campaigns" | "publication_logs" | "scheduled_tasks";

async function count(table: Table, filter?: { col: string; val: string }) {
  let q = supabase.from(table).select("id", { count: "exact", head: true });
  if (filter) q = q.eq(filter.col, filter.val);
  const { count: c, error } = await q;
  if (error) throw error;
  return c ?? 0;
}

export const dashboardQuery = queryOptions({
  queryKey: ["dashboard"],
  queryFn: async () => {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const [
      products, groups, profiles, campaigns, published, pendingReview, failed, running,
      logs, campaignRows, recent, upcoming,
    ] = await Promise.all([
      count("products"),
      count("groups"),
      count("facebook_profiles"),
      count("campaigns"),
      count("publication_logs", { col: "status", val: "publicado" }),
      count("scheduled_tasks", { col: "status", val: "pendente" }),
      count("publication_logs", { col: "status", val: "falha" }),
      count("campaigns", { col: "status", val: "em_andamento" }),
      supabase.from("publication_logs").select("created_at, status").gte("created_at", since),
      supabase.from("campaigns").select("created_at").gte("created_at", since),
      supabase.from("publication_logs").select("id, status, created_at, groups(name), products(name)").order("created_at", { ascending: false }).limit(6),
      supabase.from("scheduled_tasks").select("id, status, scheduled_for, groups(name), products(name)").gte("scheduled_for", new Date().toISOString()).order("scheduled_for").limit(6),
    ]);
    for (const r of [logs, campaignRows, recent, upcoming]) if (r.error) throw r.error;
    return {
      kpis: { products, groups, profiles, campaigns, published, pendingReview, failed, running },
      logs: logs.data ?? [],
      campaignDates: (campaignRows.data ?? []).map((c) => c.created_at),
      recent: recent.data ?? [],
      upcoming: upcoming.data ?? [],
    };
  },
});
