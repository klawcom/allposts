import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PageHeader, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { useCampaigns, useGroups, useProducts, errMsg } from "@/lib/data";
import { TASK_STATUS, label } from "@/lib/constants";

export const Route = createFileRoute("/_authenticated/calendar")({
  staticData: { sitemap: false },
  head: () => pageHead("Calendário — ALL POSTS", "Agendamentos de publicações."),
  component: CalendarPage,
});

type View = "month" | "week" | "day";
type Task = { id: string; scheduled_for: string | null; status: string; campaign_id: string | null; product_id: string | null; group_id: string | null; products: { name: string } | null; groups: { name: string } | null; campaigns: { name: string } | null };

const toLocalInput = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function CalendarPage() {
  const [view, setView] = useState<View>(() => (typeof window !== "undefined" && window.innerWidth < 640 ? "day" : "month"));
  const [cursor, setCursor] = useState(new Date());
  const [fCampaign, setFCampaign] = useState(""); const [fProduct, setFProduct] = useState(""); const [fGroup, setFGroup] = useState("");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const { data: campaigns = [] } = useCampaigns(); const { data: products = [] } = useProducts(); const { data: groups = [] } = useGroups();

  const range = useMemo(() => {
    if (view === "month") return { start: startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 }), end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 }) };
    if (view === "week") return { start: startOfWeek(cursor), end: endOfWeek(cursor) };
    return { start: startOfDay(cursor), end: endOfDay(cursor) };
  }, [view, cursor]);

  const { data: tasks = [], isLoading, error } = useQuery({
    queryKey: ["tasks", "calendar", range.start.toISOString(), range.end.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase.from("scheduled_tasks").select("id, scheduled_for, status, campaign_id, product_id, group_id, products(name), groups(name), campaigns(name)")
        .gte("scheduled_for", range.start.toISOString()).lte("scheduled_for", range.end.toISOString()).order("scheduled_for");
      if (error) throw error;
      return data as Task[];
    },
  });
  const visible = tasks.filter((t) => (!fCampaign || t.campaign_id === fCampaign) && (!fProduct || t.product_id === fProduct) && (!fGroup || t.group_id === fGroup));
  const pendingCount = visible.filter((t) => t.status === "pendente").length;
  const days = eachDayOfInterval(range);
  const move = (dir: number) => setCursor((c) => (view === "month" ? addMonths(c, dir) : view === "week" ? addWeeks(c, dir) : addDays(c, dir)));
  const title = view === "month" ? format(cursor, "MMMM 'de' yyyy", { locale: ptBR }) : view === "week" ? `${format(range.start, "dd/MM")} – ${format(range.end, "dd/MM/yyyy")}` : format(cursor, "EEEE, dd 'de' MMMM", { locale: ptBR });

  const chip = (t: Task) => (
    <button key={t.id} type="button" onClick={() => setEditing(t)} className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] ${t.status === "pendente" ? "bg-primary/20 text-foreground" : t.status === "publicado" ? "bg-accent/20" : "bg-muted text-muted-foreground line-through"}`}>
      {t.scheduled_for ? format(new Date(t.scheduled_for), "HH:mm") : ""} {t.products?.name}
    </button>
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Calendário" description={`${pendingCount} tarefa(s) pendente(s) no período. Lembretes aparecem nas notificações; nada é publicado automaticamente.`}
        actions={<Button onClick={() => setEditing("new")}><Plus />Agendar</Button>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <select aria-label="Filtrar por campanha" className={selectClass} value={fCampaign} onChange={(e) => setFCampaign(e.target.value)}><option value="">Todas as campanhas</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="Filtrar por produto" className={selectClass} value={fProduct} onChange={(e) => setFProduct(e.target.value)}><option value="">Todos os produtos</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Filtrar por grupo" className={selectClass} value={fGroup} onChange={(e) => setFGroup(e.target.value)}><option value="">Todos os grupos</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      </div>
      <div className="mb-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <div className="flex gap-1"><Button size="icon" variant="outline" aria-label="Anterior" onClick={() => move(-1)}><ChevronLeft /></Button><Button size="icon" variant="outline" aria-label="Próximo" onClick={() => move(1)}><ChevronRight /></Button><Button variant="ghost" size="sm" onClick={() => setCursor(new Date())}>Hoje</Button></div>
        <p className="truncate text-center font-semibold capitalize">{title}</p>
        <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as View)} variant="outline" size="sm">
          <ToggleGroupItem value="month">Mês</ToggleGroupItem><ToggleGroupItem value="week">Semana</ToggleGroupItem><ToggleGroupItem value="day">Dia</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : view === "day" ? (
        <div className="divide-y rounded-xl border">
          {visible.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Nenhuma tarefa neste dia.</p> : visible.map((t) => (
            <button key={t.id} type="button" onClick={() => setEditing(t)} className="grid w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-2 p-3 text-left text-sm hover:bg-muted">
              <span className="font-mono text-accent">{t.scheduled_for ? format(new Date(t.scheduled_for), "HH:mm") : "--"}</span>
              <span className="min-w-0"><span className="block truncate">{t.products?.name} → {t.groups?.name}</span><span className="block truncate text-xs text-muted-foreground">{t.campaigns?.name}</span></span>
              <Badge variant="secondary">{label(TASK_STATUS, t.status)}</Badge>
            </button>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto"><div className={`grid min-w-[640px] grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border`}>
          {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} className="bg-card p-2 text-center text-xs text-muted-foreground">{d}</div>)}
          {days.map((d) => {
            const dayTasks = visible.filter((t) => t.scheduled_for && isSameDay(new Date(t.scheduled_for), d));
            return (
              <div key={d.toISOString()} className={`bg-background p-1.5 ${view === "week" ? "min-h-64" : "min-h-24"} ${view === "month" && !isSameMonth(d, cursor) ? "opacity-40" : ""}`}>
                <button type="button" onClick={() => { setCursor(d); setView("day"); }} className={`mb-1 text-xs ${isSameDay(d, new Date()) ? "rounded-full bg-primary px-1.5 text-primary-foreground" : "text-muted-foreground"}`}>{format(d, "d")}</button>
                <div className="space-y-0.5">{dayTasks.slice(0, view === "week" ? 20 : 3).map(chip)}{view === "month" && dayTasks.length > 3 && <p className="text-[10px] text-muted-foreground">+{dayTasks.length - 3}</p>}</div>
              </div>
            );
          })}
        </div></div>
      )}
      {editing && <TaskDialog task={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TaskDialog({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: campaigns = [] } = useCampaigns(); const { data: products = [] } = useProducts(); const { data: groups = [] } = useGroups();
  const done = () => { qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); onClose(); };
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const when = String(f.get("when") ?? ""); if (!when) throw new Error("Informe data e horário");
      const scheduled_for = new Date(when).toISOString();
      if (task) { const { error } = await supabase.from("scheduled_tasks").update({ scheduled_for }).eq("id", task.id); if (error) throw error; return; }
      const campaign_id = String(f.get("campaign_id") || ""), product_id = String(f.get("product_id") || ""), group_id = String(f.get("group_id") || "");
      if (!campaign_id || !product_id || !group_id) throw new Error("Escolha campanha, produto e grupo");
      const { error } = await supabase.from("scheduled_tasks").insert({ campaign_id, product_id, group_id, scheduled_for });
      if (error) throw new Error(error.code === "23505" ? "Esta tarefa já existe na campanha (duplicidade evitada)" : error.message);
    },
    onSuccess: () => { toast.success(task ? "Tarefa reprogramada" : "Agendamento criado"); done(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: async () => { const { error } = await supabase.from("scheduled_tasks").update({ status: "cancelado" }).eq("id", task!.id); if (error) throw error; },
    onSuccess: () => { toast.success("Agendamento cancelado"); done(); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{task ? `${task.products?.name} → ${task.groups?.name}` : "Novo agendamento"}</DialogTitle></DialogHeader>
        <form id="task-form" className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }}>
          {!task && <>
            <Field label="Campanha" htmlFor="t-c"><select id="t-c" name="campaign_id" className={selectClass}><option value="">Selecione...</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Produto" htmlFor="t-p"><select id="t-p" name="product_id" className={selectClass}><option value="">Selecione...</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Grupo" htmlFor="t-g"><select id="t-g" name="group_id" className={selectClass}><option value="">Selecione...</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
          </>}
          {task && <p className="text-sm text-muted-foreground">Campanha: {task.campaigns?.name ?? "—"} · Status: {label(TASK_STATUS, task.status)}</p>}
          <Field label="Data e horário" htmlFor="t-when"><Input id="t-when" name="when" type="datetime-local" defaultValue={toLocalInput(task?.scheduled_for ?? null)} required /></Field>
        </form>
        <DialogFooter className="gap-2">
          {task && task.status === "pendente" && <ConfirmAction title="Cancelar agendamento?" confirmLabel="Cancelar agendamento" onConfirm={() => cancel.mutate()} trigger={<Button variant="destructive" className="sm:mr-auto">Cancelar agendamento</Button>} />}
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button type="submit" form="task-form" disabled={save.isPending}>{task ? "Reprogramar" : "Agendar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
