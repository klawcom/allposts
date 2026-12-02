import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Loading, ConfirmAction } from "@/components/common/page";
import { Field } from "@/components/common/form-fields";
import { downloadText } from "@/lib/report";
import { errMsg, useMetaPages } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  head: () => pageHead("Configurações — ALL POSTS", "Conta, preferências e dados."),
  component: SettingsPage,
});

const DATA_TABLES = ["performance_metrics", "publication_logs", "scheduled_tasks", "posts", "campaign_products", "campaign_groups", "media", "campaigns", "group_rules", "groups", "products", "facebook_profiles", "ai_generations", "notifications"] as const;

function SettingsPage() {
  const qc = useQueryClient();
  const meta = useMetaPages();
  const { data, isLoading } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const [p, s] = await Promise.all([supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(), supabase.from("settings").select("*").eq("user_id", user!.id).maybeSingle()]);
      return { user: user!, profile: p.data, settings: s.data };
    },
  });
  const saveName = useMutation({
    mutationFn: async (name: string) => { if (!name.trim()) throw new Error("Informe um nome"); const { error } = await supabase.from("profiles").upsert({ id: data!.user.id, display_name: name.trim() }); if (error) throw error; },
    onSuccess: () => { toast.success("Nome atualizado"); qc.invalidateQueries({ queryKey: ["settings"] }); qc.invalidateQueries({ queryKey: ["me"] }); }, onError: (e) => toast.error(errMsg(e)),
  });
  const setPref = useMutation({
    mutationFn: async (patch: { notifications_enabled?: boolean; preferences?: Json }) => { const { error } = await supabase.from("settings").upsert({ user_id: data!.user.id, ...patch }); if (error) throw error; },
    onSuccess: () => { toast.success("Preferência salva"); qc.invalidateQueries({ queryKey: ["settings"] }); }, onError: (e) => toast.error(errMsg(e)),
  });
  const exportAll = useMutation({
    mutationFn: async () => {
      const out: Record<string, unknown> = { exportado_em: new Date().toISOString() };
      for (const t of [...DATA_TABLES, "niches"] as const) { const { data: rows, error } = await supabase.from(t).select("*"); if (error) throw error; out[t] = rows; }
      downloadText(`allposts-dados-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(out, null, 2), "application/json");
    },
    onSuccess: () => toast.success("Exportação concluída"), onError: (e) => toast.error(errMsg(e)),
  });
  const wipe = useMutation({
    mutationFn: async () => {
      const uid = data!.user.id;
      const { data: files } = await supabase.from("media").select("storage_path");
      const paths = (files ?? []).map((f) => f.storage_path).filter((p) => !/^https?:/.test(p));
      if (paths.length) await supabase.storage.from("media").remove(paths);
      for (const t of DATA_TABLES) { const { error } = await supabase.from(t).delete().eq("user_id", uid); if (error) throw error; }
      await supabase.from("niches").delete().eq("user_id", uid);
    },
    onSuccess: () => { toast.success("Todos os seus dados foram excluídos"); qc.invalidateQueries(); }, onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading || !data) return <Loading />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Configurações" />
      <Card><CardHeader><CardTitle className="text-base">Dados da conta</CardTitle><CardDescription>{data.user.email}</CardDescription></CardHeader>
        <CardContent>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); saveName.mutate(String(new FormData(e.currentTarget).get("name") ?? "")); }}>
            <Field label="Nome de exibição" htmlFor="s-name" className="flex-1"><Input id="s-name" name="name" defaultValue={data.profile?.display_name ?? ""} /></Field>
            <Button type="submit" className="self-end" disabled={saveName.isPending}>Salvar</Button>
          </form>
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Preferências</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3"><Label htmlFor="s-notif">Lembretes de tarefas próximas (1 hora antes)</Label><Switch id="s-notif" checked={data.settings?.notifications_enabled ?? true} onCheckedChange={(v) => setPref.mutate({ notifications_enabled: v })} /></div>
          <form className="flex items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            const raw = String(new FormData(e.currentTarget).get("limit") ?? "").trim();
            const n = raw ? Math.max(1, Math.floor(Number(raw))) : null;
            if (raw && !Number.isFinite(n)) { toast.error("Informe um número"); return; }
            const prefs = { ...((data.settings?.preferences ?? {}) as Record<string, Json>), daily_limit: n };
            setPref.mutate({ preferences: prefs });
          }}>
            <Field label="Limite diário de publicações (deixe vazio para sem limite)" htmlFor="s-limit" className="flex-1"><Input id="s-limit" name="limit" inputMode="numeric" defaultValue={String(((data.settings?.preferences ?? {}) as Record<string, unknown>)["daily_limit"] ?? "")} /></Field>
            <Button type="submit" variant="outline">Salvar</Button>
          </form>
          <p className="text-sm text-muted-foreground">Interface: tema escuro, português do Brasil, datas dd/mm/aaaa e valores em R$.</p>
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Inteligência Artificial</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p>Provedor: <strong>Lovable AI</strong> (sem chave própria necessária).</p>
          <p>Modelo: <strong>OpenAI GPT-6.1 Sol</strong> — sem retenção de dados pelo provedor.</p>
          <p className="text-muted-foreground">O uso de IA consome créditos do workspace.</p>
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Integrações</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <div className="space-y-2 rounded-lg border p-3 text-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-medium">Facebook Páginas (Meta Graph API oficial)</span>
                {meta.data?.configured && !meta.data.error && meta.data.pages.length > 0 ? (
                  <Badge>Conectado ({meta.data.pages.length})</Badge>
                ) : (
                  <Badge variant="outline">Não conectado</Badge>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => meta.refetch()} disabled={meta.isFetching}>
                <RefreshCw className={meta.isFetching ? "animate-spin" : ""} />Testar conexão
              </Button>
            </div>
            {meta.data?.error && <p className="text-xs text-destructive">{meta.data.error}</p>}
            {meta.data?.hasToken && !meta.data.hasOwnerGuard && (
              <p className="text-xs text-destructive">
                Token encontrado, mas por segurança falta adicionar a Secret <code className="rounded bg-muted px-1">META_OWNER_EMAIL</code> com <code className="rounded bg-muted px-1">{data.user.email}</code>.
              </p>
            )}
            {meta.data?.pages && meta.data.pages.length > 0 ? (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {meta.data.pages.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{p.name}</span>
                    <span>(ID: {p.id})</span>
                    <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                      <ExternalLink className="h-3 w-3" />Abrir Página
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer font-medium text-foreground">Como conectar sua Página do Facebook para publicação oficial</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-4">
                  <li>No Meta for Developers, crie um app e gere um <strong>Page Access Token</strong> com as permissões <code className="rounded bg-muted px-1">pages_manage_posts</code>, <code className="rounded bg-muted px-1">pages_read_engagement</code> e <code className="rounded bg-muted px-1">pages_show_list</code> para a Página que você administra.</li>
                  <li>Nas <strong>Secrets</strong> do Lovable Cloud, adicione <code className="rounded bg-muted px-1">META_PAGE_ACCESS_TOKEN</code> com o token gerado.</li>
                  <li>Adicione também a Secret <code className="rounded bg-muted px-1">META_OWNER_EMAIL</code> com <code className="rounded bg-muted px-1">{data.user.email}</code> (para apenas a sua conta poder usar esse token). Opcionalmente adicione <code className="rounded bg-muted px-1">META_PAGE_ID</code> ou <code className="rounded bg-muted px-1">META_PAGES_JSON</code> para várias Páginas.</li>
                  <li>Clique em <strong>Testar conexão</strong> acima e depois sincronize em <strong>Meus grupos</strong>.</li>
                </ol>
              </details>
            )}
          </div>
          <p>• Facebook Grupos: publicação assistida (você copia e publica manualmente). A Meta não oferece publicação oficial em grupos por apps de terceiros.</p>
          <p>• Afiliados (Mercado Livre, AliExpress, Shopee, TikTok Shop e Temu): importação de produtos por link com leitura de página e IA (com revisão manual quando a loja bloqueia preço ou foto). Relatórios oficiais de afiliados ainda não têm integração autorizada.</p>
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Seus dados</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => exportAll.mutate()} disabled={exportAll.isPending}><Download />Exportar tudo (JSON)</Button>
          <ConfirmAction title="Excluir todos os seus dados?" description="Produtos, grupos, campanhas, mídias, históricos e métricas serão apagados permanentemente. Sua conta continua ativa." confirmLabel="Excluir tudo"
            onConfirm={() => wipe.mutate()} trigger={<Button variant="destructive" disabled={wipe.isPending}><Trash2 />Excluir todos os dados</Button>} />
        </CardContent></Card>
    </div>
  );
}
