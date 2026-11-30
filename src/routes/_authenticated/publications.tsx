import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, CheckCircle2, Clock, Copy, ExternalLink, Package, Send, SkipForward, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Loading, ErrorBox, EmptyState } from "@/components/common/page";
import { selectClass } from "@/components/common/form-fields";
import { useCampaigns, errMsg } from "@/lib/data";
import { TASK_STATUS, label } from "@/lib/constants";
import { defaultPostText, publishedToday } from "@/lib/campaign";
import { formatDateTime } from "@/lib/format";
import { useSignedUrls } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/publications")({
  validateSearch: (s: Record<string, unknown>): { campaign?: string } => (typeof s["campaign"] === "string" ? { campaign: s["campaign"] } : {}),
  head: () => ({ meta: [{ title: "Publicações — ALL POSTS" }, { name: "description", content: "Fila de publicação assistida." }] }),
  component: PublicationsPage,
});

function PublicationsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: campaigns = [] } = useCampaigns();
  const campaignId = search.campaign ?? "";
  const qc = useQueryClient();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [url, setUrl] = useState(""); const [notes, setNotes] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["tasks", campaignId],
    enabled: !!campaignId,
    queryFn: async () => {
      const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
      const [t, c, m, today, st] = await Promise.all([
        supabase.from("scheduled_tasks").select("*, products(*), groups(*), posts(body)").eq("campaign_id", campaignId).order("position"),
        supabase.from("campaigns").select("facebook_profile_id, status").eq("id", campaignId).single(),
        supabase.from("media").select("id, name, storage_path, mime_type, product_id, campaign_id").or(`campaign_id.eq.${campaignId},product_id.not.is.null`),
        supabase.from("publication_logs").select("created_at, status").gte("created_at", startOfToday.toISOString()),
        supabase.from("settings").select("preferences").maybeSingle(),
      ]);
      for (const r of [t, c, m, today]) if (r.error) throw r.error;
      const prefs = (st.data?.preferences ?? {}) as Record<string, unknown>;
      return { tasks: t.data ?? [], profileId: c.data?.facebook_profile_id ?? null, status: c.data?.status ?? "", media: m.data ?? [], todayCount: publishedToday(today.data ?? []), dailyLimit: typeof prefs["daily_limit"] === "number" ? (prefs["daily_limit"] as number) : null };
    },
  });
  const tasks = data?.tasks ?? [];
  const pending = tasks.filter((t) => t.status === "pendente");
  const queue = useMemo(() => [...pending.filter((t) => !skipped.includes(t.id)), ...pending.filter((t) => skipped.includes(t.id))], [pending, skipped]);
  const current = tasks.find((t) => t.id === currentId && t.status === "pendente") ?? queue[0];
  useEffect(() => { setUrl(""); setNotes(""); }, [current?.id]);
  const done = tasks.length - pending.length;
  const text = current ? (current.posts?.body ?? (current.products ? defaultPostText(current.products) : "")) : "";
  const media = (data?.media ?? []).filter((m) => current && (m.campaign_id === campaignId || m.product_id === current.product_id));
  const mediaUrl = useSignedUrls([...media.map((m) => m.storage_path), current?.products?.image_url]);

  const record = useMutation({
    mutationFn: async (status: "publicado" | "pendente" | "nao_permitido" | "falha") => {
      if (!current) return status;
      if (url && !/^https?:\/\//.test(url)) throw new Error("O link da publicação precisa começar com https://");
      const { error: e1 } = await supabase.from("scheduled_tasks").update({ status }).eq("id", current.id);
      if (e1) throw e1;
      const { error: e2 } = await supabase.from("publication_logs").insert({
        task_id: current.id, campaign_id: campaignId, product_id: current.product_id, group_id: current.group_id,
        facebook_profile_id: data?.profileId ?? null, status, published_url: url || null, notes: notes || null,
      });
      if (e2) throw e2;
      const remaining = pending.filter((t) => t.id !== current.id).length;
      if (status !== "pendente" && remaining === 0) await supabase.from("campaigns").update({ status: "concluida" }).eq("id", campaignId);
      else await supabase.from("campaigns").update({ status: "em_andamento" }).eq("id", campaignId).in("status", ["pronta", "rascunho", "em_preparacao", "aguardando_revisao"]);
      return status;
    },
    onSuccess: (s) => {
      toast.success(s === "publicado" ? "Publicação registrada" : s === "pendente" ? "Mantida como pendente" : "Resultado registrado");
      if (s === "pendente" && current) setSkipped((x) => [...x.filter((i) => i !== current.id), current.id]);
      setCurrentId(null);
      for (const k of ["tasks", "dashboard", "history", "campaign-detail", "campaigns"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const paused = data?.status === "pausada" || data?.status === "cancelada";
  const limitReached = data?.dailyLimit != null && data.todayCount >= data.dailyLimit;
  const setCampaignStatus = useMutation({
    mutationFn: async (status: string) => { const { error } = await supabase.from("campaigns").update({ status }).eq("id", campaignId); if (error) throw error; return status; },
    onSuccess: (s) => { toast.success(s === "pausada" ? "Campanha pausada" : s === "concluida" ? "Campanha encerrada" : "Campanha retomada"); qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["campaigns"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const copy = async () => { await navigator.clipboard.writeText(text); toast.success("Texto copiado"); };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Publicação assistida" description="Você publica no Facebook; o ALL POSTS organiza a fila e registra os resultados. Nada é postado automaticamente." />
      <div className="mb-4 max-w-md">
        <select aria-label="Selecionar campanha" className={selectClass} value={campaignId} onChange={(e) => { setSkipped([]); navigate({ search: e.target.value ? { campaign: e.target.value } : {} }); }}>
          <option value="">Selecione uma campanha...</option>
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {!campaignId ? <EmptyState icon={Send} title="Escolha uma campanha" description="A fila aparece depois que você gera as tarefas na tela da campanha." action={<Button asChild variant="outline"><Link to="/campaigns">Ver campanhas</Link></Button>} /> :
        isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : tasks.length === 0 ? (
          <EmptyState icon={Send} title="Fila vazia" description="Abra a campanha e clique em Gerar fila." action={<Button asChild variant="outline"><Link to="/campaigns/$campaignId" params={{ campaignId }}>Abrir campanha</Link></Button>} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              <Card><CardContent className="space-y-2 p-4">
                <div className="flex justify-between text-sm"><span>Progresso da sessão</span><span className="text-muted-foreground">{done} de {tasks.length}</span></div>
                <Progress value={(done / tasks.length) * 100} />
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                  <span>Publicados hoje: {data?.todayCount ?? 0}{data?.dailyLimit != null ? ` de ${data.dailyLimit}` : ""}</span>
                  <span className="flex-1" />
                  {paused ? <Button size="sm" variant="outline" onClick={() => setCampaignStatus.mutate("em_andamento")}>Retomar</Button> : <Button size="sm" variant="outline" onClick={() => setCampaignStatus.mutate("pausada")}>Pausar</Button>}
                  <Button size="sm" variant="ghost" onClick={() => setCampaignStatus.mutate("concluida")}>Encerrar</Button>
                </div>
              </CardContent></Card>
              {paused && <div className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">Campanha pausada. Clique em Retomar para continuar a fila.</div>}
              {!paused && limitReached && <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">Você atingiu o limite diário de publicações definido em Configurações. Recomendamos continuar amanhã para proteger sua conta.</div>}
              {paused ? null : !current ? (
                <EmptyState icon={CheckCircle2} title="Todas as tarefas foram concluídas" description="Veja o histórico ao lado ou nos relatórios." />
              ) : (
                <Card className="border-primary/40">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Tarefa atual: {current.products?.name} → {current.groups?.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">{current.scheduled_for ? `Planejada para ${formatDateTime(current.scheduled_for)}` : "Sem horário planejado"}
                      {current.groups && !current.groups.commercial_allowed && <span className="ml-2 text-destructive">· Divulgação comercial não confirmada neste grupo</span>}</p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <pre className="whitespace-pre-wrap rounded-lg bg-muted p-4 font-sans text-sm">{text}</pre>
                    {(media.length > 0 || current.products?.image_url) && (
                      <div className="flex gap-2 overflow-x-auto">
                        {current.products?.image_url && mediaUrl(current.products.image_url) && <a href={mediaUrl(current.products.image_url)} target="_blank" rel="noreferrer" download><img src={mediaUrl(current.products.image_url)} alt="Imagem do produto" className="h-24 w-24 rounded-md object-cover" /></a>}
                        {media.map((m) => mediaUrl(m.storage_path) && (m.mime_type?.startsWith("video") ? <a key={m.id} href={mediaUrl(m.storage_path)} target="_blank" rel="noreferrer" className="flex h-24 w-24 items-center justify-center rounded-md bg-muted text-xs">Vídeo</a> :
                          <a key={m.id} href={mediaUrl(m.storage_path)} target="_blank" rel="noreferrer"><img src={mediaUrl(m.storage_path)} alt={m.name} className="h-24 w-24 rounded-md object-cover" /></a>))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={copy}><Copy />Copiar texto</Button>
                      <Button variant="outline" asChild disabled={!current.groups?.url}><a href={current.groups?.url ?? "#"} target="_blank" rel="noreferrer"><ExternalLink />Abrir grupo</a></Button>
                      <Button variant="outline" asChild><a href={current.products?.affiliate_url ?? current.products?.product_url ?? "#"} target="_blank" rel="noreferrer"><Package />Abrir produto</a></Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input aria-label="Link da publicação" placeholder="Link da publicação (opcional)" value={url} onChange={(e) => setUrl(e.target.value)} />
                      <Textarea aria-label="Observações" placeholder="Observações (opcional)" rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      <Button onClick={() => record.mutate("publicado")} disabled={record.isPending}><CheckCircle2 />Publicado</Button>
                      <Button variant="secondary" onClick={() => record.mutate("pendente")} disabled={record.isPending}><Clock />Pendente</Button>
                      <Button variant="secondary" onClick={() => record.mutate("nao_permitido")} disabled={record.isPending}><Ban />Não permitido</Button>
                      <Button variant="destructive" onClick={() => record.mutate("falha")} disabled={record.isPending}><XCircle />Falha</Button>
                      <Button variant="ghost" onClick={() => { setSkipped((x) => [...x, current.id]); setCurrentId(null); }}><SkipForward />Pular</Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
            <Card className="h-fit"><CardHeader className="pb-2"><CardTitle className="text-base">Fila ({tasks.length})</CardTitle></CardHeader>
              <CardContent className="max-h-[32rem] space-y-1 overflow-auto">
                {tasks.map((t) => (
                  <button key={t.id} type="button" disabled={t.status !== "pendente"} onClick={() => setCurrentId(t.id)}
                    className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${current?.id === t.id ? "bg-primary/15" : ""}`}>
                    <span className="truncate">{t.products?.name} → {t.groups?.name}</span>
                    <Badge variant={t.status === "publicado" ? "default" : t.status === "pendente" ? "outline" : "secondary"} className="text-[10px]">{label(TASK_STATUS, t.status)}</Badge>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
    </div>
  );
}
