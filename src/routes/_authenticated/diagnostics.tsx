import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Loading } from "@/components/common/page";
import { aiHealth } from "@/lib/ai.functions";
import { getMetaPagesStatus } from "@/lib/meta-pages.functions";
import { TEST_REPORT } from "@/lib/test-report";

export const Route = createFileRoute("/_authenticated/diagnostics")({
  staticData: { sitemap: false },
  head: () => pageHead("Diagnóstico — ALL POSTS", "Testes e status das integrações."),
  component: DiagnosticsPage,
});

function Status({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return ok ? <CheckCircle2 className="h-4 w-4 text-accent" /> : warn ? <AlertCircle className="h-4 w-4 text-muted-foreground" /> : <XCircle className="h-4 w-4 text-destructive" />;
}

function DiagnosticsPage() {
  const health = useServerFn(aiHealth);
  const metaHealth = useServerFn(getMetaPagesStatus);
  const { data, isLoading } = useQuery({
    queryKey: ["diagnostics"],
    queryFn: async () => {
      const [db, storage, ai, meta] = await Promise.all([
        supabase.from("niches").select("id", { count: "exact", head: true }),
        supabase.storage.from("media").list("", { limit: 1 }),
        health().catch(() => null),
        metaHealth().catch(() => null),
      ]);
      return { db: !db.error, storage: !storage.error, ai, meta };
    },
  });
  const passed = TEST_REPORT.tests.filter((t) => t.status === "aprovado").length;
  const failed = TEST_REPORT.tests.filter((t) => t.status === "reprovado").length;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Diagnóstico" description={`Última execução de testes: ${TEST_REPORT.date}`} />
      <Card><CardHeader className="pb-2"><CardTitle className="text-base">Status das integrações (ao vivo)</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {isLoading || !data ? <Loading /> : <>
            <p className="flex items-center gap-2"><Status ok={data.db} />Banco de dados e login</p>
            <p className="flex items-center gap-2"><Status ok={data.storage} />Armazenamento de arquivos</p>
            <p className="flex items-center gap-2"><Status ok={!!data.ai?.aiKey} />Inteligência Artificial ({data.ai?.model ?? "indisponível"})</p>
            <p className="flex items-center gap-2"><Status ok={!!data.ai?.firecrawl} warn />Leitura de páginas de afiliados (Firecrawl: ML, AliExpress, Shopee, TikTok Shop, Temu) {!data.ai?.firecrawl && "— não conectado; a importação por link pode sofrer bloqueios ou falta de preço nas lojas"}</p>
            <p className="flex items-center gap-2"><Status ok={false} warn />Facebook Grupos: publicação assistida (sem API oficial de grupos — por política da Meta)</p>
            <p className="flex items-center gap-2">
              <Status ok={!!(data.meta?.configured && !data.meta.error && data.meta.pages.length > 0)} warn />
              Facebook Páginas (Meta Graph API):{" "}
              {data.meta?.configured
                ? data.meta.error
                  ? `erro — ${data.meta.error}`
                  : data.meta.pages.length > 0
                    ? `conectado (${data.meta.pages.map((p) => p.name).join(", ")})`
                    : "token conectado, nenhuma Página encontrada"
                : data.meta?.hasToken && !data.meta.hasOwnerGuard
                  ? "token encontrado, mas falta definir META_OWNER_EMAIL nas Secrets"
                  : "não conectado (configure META_PAGE_ACCESS_TOKEN e META_OWNER_EMAIL em Configurações)"}
            </p>
          </>}
        </CardContent></Card>
      <div className="grid grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{TEST_REPORT.tests.length}</p><p className="text-xs text-muted-foreground">Testes executados</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold text-accent">{passed}</p><p className="text-xs text-muted-foreground">Aprovados</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold text-destructive">{failed}</p><p className="text-xs text-muted-foreground">Reprovados</p></CardContent></Card>
      </div>
      <Card><CardHeader className="pb-2"><CardTitle className="text-base">Testes</CardTitle></CardHeader>
        <CardContent className="divide-y p-0">{TEST_REPORT.tests.map((t) => (
          <div key={t.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-2 text-sm"><span>{t.name}</span><Badge variant={t.status === "aprovado" ? "default" : t.status === "reprovado" ? "destructive" : "secondary"}>{t.status}</Badge></div>
        ))}</CardContent></Card>
      <Card><CardHeader className="pb-2"><CardTitle className="text-base">Pendências e problemas conhecidos</CardTitle></CardHeader>
        <CardContent><ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{TEST_REPORT.pending.map((p) => <li key={p}>{p}</li>)}</ul></CardContent></Card>
    </div>
  );
}
