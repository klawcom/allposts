import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  Package, Users, UserCircle, Megaphone, CheckCircle2, Clock, XCircle, PlayCircle, type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { dashboardQuery } from "@/lib/dashboard";
import { countPerDay, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/dashboard")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Dashboard — ALL POSTS" },
      { name: "description", content: "Visão geral das suas campanhas, grupos e publicações." },
      { property: "og:title", content: "Dashboard — ALL POSTS" },
      { property: "og:description", content: "Visão geral das suas campanhas, grupos e publicações." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  component: Dashboard,
  errorComponent: ({ error }) => (
    <p className="text-destructive">Não foi possível carregar o painel: {error instanceof Error ? error.message : "erro desconhecido"}</p>
  ),
});

const STATUS_LABEL: Record<string, string> = {
  publicado: "Publicado", falha: "Falha", pendente: "Pendente", nao_permitido: "Não permitido", pulado: "Pulado",
};

const chartConfig = { total: { label: "Total", color: "var(--primary)" } } satisfies ChartConfig;

function Kpi({ label, value, icon: Icon }: { label: string; value: number; icon: LucideIcon }) {
  return (
    <Card className="min-w-0 border-border/60 bg-card/80 transition-colors hover:border-primary/50">
      <CardContent className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-accent">
          <Icon className="h-5 w-5" />
        </div>
        <div className="w-full min-w-0">
          <p className="text-2xl font-bold leading-none">{value.toLocaleString("pt-BR")}</p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const { data } = useSuspenseQuery(dashboardQuery);
  const k = data.kpis;
  const pubsPerDay = countPerDay(data.logs.filter((l) => l.status === "publicado").map((l) => l.created_at), 14);
  const campaignsPerDay = countPerDay(data.campaignDates, 14);
  const isEmpty = k.products + k.groups + k.profiles + k.campaigns === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Todos os números vêm dos seus registros reais.</p>
      </div>

      {isEmpty && (
        <Card className="border-primary/40 bg-[image:var(--gradient-primary)]/10">
          <CardContent className="p-5 text-sm">
            Sua conta ainda não tem registros. Os indicadores e gráficos serão preenchidos conforme você cadastrar produtos, grupos, perfis e campanhas.
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Produtos cadastrados" value={k.products} icon={Package} />
        <Kpi label="Grupos cadastrados" value={k.groups} icon={Users} />
        <Kpi label="Perfis configurados" value={k.profiles} icon={UserCircle} />
        <Kpi label="Campanhas criadas" value={k.campaigns} icon={Megaphone} />
        <Kpi label="Publicações concluídas" value={k.published} icon={CheckCircle2} />
        <Kpi label="Pendentes de revisão" value={k.pendingReview} icon={Clock} />
        <Kpi label="Publicações com falha" value={k.failed} icon={XCircle} />
        <Kpi label="Campanhas em andamento" value={k.running} icon={PlayCircle} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader><CardTitle className="text-base">Publicações por dia (14 dias)</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-56 w-full">
              <AreaChart data={pubsPerDay}>
                <defs>
                  <linearGradient id="fillPubs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary-glow)" stopOpacity={0.6} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area dataKey="total" type="monotone" stroke="var(--primary-glow)" fill="url(#fillPubs)" strokeWidth={2} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Campanhas criadas (14 dias)</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-56 w-full">
              <BarChart data={campaignsPerDay}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="total" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader><CardTitle className="text-base">Atividades recentes</CardTitle></CardHeader>
          <CardContent>
            {data.recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma publicação registrada ainda.</p>
            ) : (
              <ul className="divide-y">
                {data.recent.map((r) => (
                  <li key={r.id} className="grid grid-cols-1 gap-0.5 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3">
                    <span className="min-w-0 truncate">{r.products?.name ?? "Produto"} → {r.groups?.name ?? "Grupo"}</span>
                    <span className="text-xs text-muted-foreground">{STATUS_LABEL[r.status] ?? r.status} · {formatDateTime(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Próximas tarefas</CardTitle></CardHeader>
          <CardContent>
            {data.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma tarefa agendada.</p>
            ) : (
              <ul className="divide-y">
                {data.upcoming.map((t) => (
                  <li key={t.id} className="grid grid-cols-1 gap-0.5 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3">
                    <span className="min-w-0 truncate">{t.products?.name ?? "Produto"} → {t.groups?.name ?? "Grupo"}</span>
                    <span className="text-xs text-muted-foreground">{t.scheduled_for ? formatDateTime(t.scheduled_for) : "—"}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
