import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { BarChart3, Download, PenLine } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { PageHeader, Loading, ErrorBox, EmptyState } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { TASK_STATUS, label } from "@/lib/constants";
import { countPerDay, formatBRL, formatDateTime } from "@/lib/format";
import { topCounts, toCsv, downloadText } from "@/lib/report";
import { toNumber, errMsg } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/reports")({
  staticData: { sitemap: false },
  head: () => pageHead("Relatórios — ALL POSTS", "Resultados reais das publicações."),
  component: ReportsPage,
});

const chartConfig = { total: { label: "Total", color: "var(--primary)" } } satisfies ChartConfig;
type Log = { id: string; status: string; created_at: string; published_url: string | null; notes: string | null; products: { name: string } | null; groups: { name: string } | null; campaigns: { name: string } | null; performance_metrics: { likes: number | null; comments: number | null; shares: number | null; clicks: number | null; sales: number | null; commission: number | null; source: string }[] };

function ReportsPage() {
  const [days, setDays] = useState(30);
  const [metricsFor, setMetricsFor] = useState<Log | null>(null);
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const { data: logs = [], isLoading, error } = useQuery({
    queryKey: ["history", days],
    queryFn: async () => {
      const { data, error } = await supabase.from("publication_logs").select("id, status, created_at, published_url, notes, products(name), groups(name), campaigns(name), performance_metrics(likes, comments, shares, clicks, sales, commission, source)").gte("created_at", since).order("created_at", { ascending: false });
      if (error) throw error;
      return data as Log[];
    },
  });
  const by = (s: string) => logs.filter((l) => l.status === s).length;
  const published = logs.filter((l) => l.status === "publicado");
  const manual = logs.flatMap((l) => l.performance_metrics.filter((m) => m.source === "manual"));
  const sum = (k: "likes" | "comments" | "shares" | "clicks" | "sales" | "commission") => manual.reduce((a, m) => a + (Number(m[k]) || 0), 0);
  const perDay = countPerDay(published.map((l) => l.created_at), Math.min(days, 31));

  const exportCsv = () => {
    downloadText(`relatorio-allposts-${days}dias.csv`, toCsv(logs.map((l) => ({
      data: formatDateTime(l.created_at), status: label(TASK_STATUS, l.status), produto: l.products?.name ?? "", grupo: l.groups?.name ?? "", campanha: l.campaigns?.name ?? "",
      link: l.published_url, curtidas: l.performance_metrics[0]?.likes ?? null, comentarios: l.performance_metrics[0]?.comments ?? null, compartilhamentos: l.performance_metrics[0]?.shares ?? null,
      cliques: l.performance_metrics[0]?.clicks ?? null, vendas: l.performance_metrics[0]?.sales ?? null, comissao: l.performance_metrics[0]?.commission ?? null, origem_metricas: l.performance_metrics[0] ? "manual" : "",
    }))));
  };

  const Rank = ({ title, rows }: { title: string; rows: { name: string; total: number }[] }) => (
    <Card><CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>{rows.length === 0 ? <p className="text-sm text-muted-foreground">Sem dados no período.</p> : <ol className="space-y-1 text-sm">{rows.map((r, i) => <li key={r.name} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-2"><span className="text-muted-foreground">{i + 1}.</span><span className="truncate">{r.name}</span><span className="font-semibold">{r.total}</span></li>)}</ol>}</CardContent></Card>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader title="Relatórios" description="Somente dados registrados. Métricas manuais ficam separadas de dados oficiais (nenhuma integração oficial conectada ainda)."
        actions={<>
          <select aria-label="Período" className={selectClass + " w-40"} value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option><option value={365}>Último ano</option></select>
          <Button variant="outline" onClick={exportCsv} disabled={!logs.length}><Download />Exportar CSV</Button>
        </>} />
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : logs.length === 0 ? (
        <EmptyState icon={BarChart3} title="Nenhuma publicação registrada no período" description="Os relatórios são preenchidos pela fila de publicação assistida." />
      ) : (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[["Tarefas realizadas", logs.length], ["Concluídas", by("publicado")], ["Pendentes", by("pendente")], ["Não permitidas", by("nao_permitido")], ["Falhas", by("falha")]].map(([l, v]) => (
            <Card key={l as string}><CardContent className="p-4"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-muted-foreground">{l}</p></CardContent></Card>
          ))}
        </div>
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Publicações concluídas por dia</CardTitle></CardHeader>
          <CardContent><ChartContainer config={chartConfig} className="h-56 w-full"><BarChart data={perDay}><CartesianGrid vertical={false} strokeOpacity={0.15} /><XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} /><YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} fontSize={11} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="total" fill="var(--primary)" radius={[6, 6, 0, 0]} /></BarChart></ChartContainer></CardContent></Card>
        <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
          <Rank title="Produtos mais divulgados" rows={topCounts(published, (l) => l.products?.name)} />
          <Rank title="Grupos mais utilizados" rows={topCounts(published, (l) => l.groups?.name)} />
          <Rank title="Campanhas com maior atividade" rows={topCounts(logs, (l) => l.campaigns?.name)} />
        </div>
        <Card><CardHeader className="pb-2"><CardTitle className="flex flex-wrap items-center gap-2 text-base">Métricas <Badge variant="outline">Registrado manualmente</Badge></CardTitle></CardHeader>
          <CardContent className="grid grid-cols-3 gap-3 text-sm md:grid-cols-6">
            {[["Curtidas", sum("likes")], ["Comentários", sum("comments")], ["Compart.", sum("shares")], ["Cliques", sum("clicks")], ["Vendas", sum("sales")], ["Comissões", formatBRL(sum("commission"))]].map(([l, v]) => <div key={l as string}><p className="text-lg font-semibold">{v}</p><p className="text-xs text-muted-foreground">{l}</p></div>)}
          </CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Histórico</CardTitle></CardHeader>
          <CardContent className="divide-y p-0">
            {logs.map((l) => (
              <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2 text-sm">
                <div className="min-w-0"><p className="truncate">{l.products?.name} → {l.groups?.name}</p><p className="truncate text-xs text-muted-foreground">{formatDateTime(l.created_at)} · {label(TASK_STATUS, l.status)}{l.published_url && <> · <a href={l.published_url} target="_blank" rel="noreferrer" className="text-accent underline">ver post</a></>}</p></div>
                {l.status === "publicado" && <Button size="sm" variant="ghost" onClick={() => setMetricsFor(l)}><PenLine />{l.performance_metrics.length ? "Editar" : "Métricas"}</Button>}
              </div>
            ))}
          </CardContent></Card>
      </>)}
      {metricsFor && <MetricsDialog log={metricsFor} onClose={() => setMetricsFor(null)} />}
    </div>
  );
}

function MetricsDialog({ log, onClose }: { log: Log; onClose: () => void }) {
  const qc = useQueryClient();
  const m = log.performance_metrics[0];
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const row = { likes: toNumber(f.get("likes")), comments: toNumber(f.get("comments")), shares: toNumber(f.get("shares")), clicks: toNumber(f.get("clicks")), sales: toNumber(f.get("sales")), commission: toNumber(f.get("commission")) };
      if (Object.values(row).some((v) => v != null && v < 0)) throw new Error("Valores não podem ser negativos");
      await supabase.from("performance_metrics").delete().eq("publication_log_id", log.id);
      const { error } = await supabase.from("performance_metrics").insert({ ...row, publication_log_id: log.id, source: "manual" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Métricas registradas"); qc.invalidateQueries({ queryKey: ["history"] }); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const fields: [string, string, number | null | undefined][] = [["likes", "Curtidas", m?.likes], ["comments", "Comentários", m?.comments], ["shares", "Compartilhamentos", m?.shares], ["clicks", "Cliques", m?.clicks], ["sales", "Vendas atribuídas", m?.sales], ["commission", "Comissão recebida (R$)", m?.commission]];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Registrar métricas</DialogTitle><DialogDescription>{log.products?.name} → {log.groups?.name}. Preencha só o que você conhece.</DialogDescription></DialogHeader>
        <form id="metrics-form" className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }}>
          {fields.map(([k, l, v]) => <Field key={k} label={l} htmlFor={`mt-${k}`}><Input id={`mt-${k}`} name={k} inputMode="decimal" defaultValue={v ?? ""} /></Field>)}
        </form>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="metrics-form" disabled={save.isPending}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
