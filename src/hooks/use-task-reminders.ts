import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Creates one in-app notification per pending task due within the next hour (deduplicated by link). Runs while the app is open. */
export function useTaskReminders() {
  const qc = useQueryClient();
  useEffect(() => {
    let stop = false;
    async function check() {
      const { data: settings } = await supabase.from("settings").select("notifications_enabled").maybeSingle();
      if (settings && !settings.notifications_enabled) return;
      const now = new Date();
      const soon = new Date(now.getTime() + 60 * 60000);
      const { data: tasks } = await supabase.from("scheduled_tasks").select("id, scheduled_for, products(name), groups(name)").eq("status", "pendente").gte("scheduled_for", now.toISOString()).lte("scheduled_for", soon.toISOString());
      if (stop || !tasks?.length) return;
      const links = tasks.map((t) => `task:${t.id}`);
      const { data: existing } = await supabase.from("notifications").select("link").in("link", links);
      const have = new Set((existing ?? []).map((e) => e.link));
      const fresh = tasks.filter((t) => !have.has(`task:${t.id}`));
      if (!fresh.length) return;
      await supabase.from("notifications").insert(fresh.map((t) => ({
        title: `Publicação em breve: ${t.products?.name ?? "produto"}`,
        body: `Grupo ${t.groups?.name ?? ""} às ${new Date(t.scheduled_for!).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
        link: `task:${t.id}`,
      })));
      qc.invalidateQueries({ queryKey: ["notifications"] });
    }
    check();
    const id = setInterval(check, 5 * 60000);
    return () => { stop = true; clearInterval(id); };
  }, [qc]);
}
