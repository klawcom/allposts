import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Ban, CalendarClock, CheckCircle2, Clock, Copy, Download, ExternalLink, ImageIcon, Info, Loader2, Package, Pencil, Send, SkipForward, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Loading, ErrorBox, EmptyState } from "@/components/common/page";
import { selectClass } from "@/components/common/form-fields";
import { AssistTextarea } from "@/components/common/text-assist";
import { TaskMediaDialog } from "@/components/media-picker";
import { useCampaigns, useMedia, useMetaPages, errMsg } from "@/lib/data";
import { TASK_STATUS, label } from "@/lib/constants";
import { defaultPostText, publishedToday, resolveTaskMedia, safeExternalUrl } from "@/lib/campaign";
import {
  eligibleBatchPageTasks,
  isFacebookGroupUrl,
  matchConnectedMetaPage,
  META_DEFAULT_RESCHEDULE_START_MINUTES,
  planPageScheduleTimes,
  validateMetaScheduleTime,
} from "@/lib/meta-pages";
import { publishTaskToMetaPage } from "@/lib/meta-pages.functions";
import { formatDateTime } from "@/lib/format";
import { copyImageToClipboard, downloadMediaFile, useSignedUrls } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/publications")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { campaign?: string } => (typeof s["campaign"] === "string" ? { campaign: s["campaign"] } : {}),
  head: () => pageHead("Publicações — ALL POSTS", "Fila de publicação assistida."),
  component: PublicationsPage,
});

function PublicationsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: campaigns = [] } = useCampaigns();
  const { data: allMedia = [] } = useMedia();
  const meta = useMetaPages();
  const publishPageFn = useServerFn(publishTaskToMetaPage);
  const campaignId = search.campaign ?? "";
  const qc = useQueryClient();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [url, setUrl] = useState(""); const [notes, setNotes] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false);
  const [editingCopy, setEditingCopy] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [selectedPageId, setSelectedPageId] = useState("");
  const [batchMinI, setBatchMinI] = useState("10");
  const [batchMaxI, setBatchMaxI] = useState("20");
  const [forceReschedule, setForceReschedule] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["tasks", campaignId],
    enabled: !!campaignId,
    queryFn: async () => {
      const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
      const [t, c, today, st] = await Promise.all([
        supabase.from("scheduled_tasks").select("*, products(*), groups(*), posts(body)").eq("campaign_id", campaignId).order("position"),
        supabase.from("campaigns").select("facebook_profile_id, status, selected_media_ids").eq("id", campaignId).single(),
        supabase.from("publication_logs").select("created_at, status").gte("created_at", startOfToday.toISOString()),
        supabase.from("settings").select("preferences").maybeSingle(),
      ]);
      for (const r of [t, c, today]) if (r.error) throw r.error;
      const prefs = (st.data?.preferences ?? {}) as Record<string, unknown>;
      return {
        tasks: t.data ?? [],
        profileId: c.data?.facebook_profile_id ?? null,
        status: c.data?.status ?? "",
        selectedMediaIds: c.data?.selected_media_ids ?? [],
        todayCount: publishedToday(today.data ?? []),
        dailyLimit: typeof prefs["daily_limit"] === "number" ? (prefs["daily_limit"] as number) : null,
      };
    },
  });
  const tasks = data?.tasks ?? [];
  const pending = tasks.filter((t) => t.status === "pendente");
  const queue = useMemo(() => [...pending.filter((t) => !skipped.includes(t.id)), ...pending.filter((t) => skipped.includes(t.id))], [pending, skipped]);
  const current = tasks.find((t) => t.id === currentId && t.status === "pendente") ?? queue[0];
  const baseText = current ? (current.posts?.body ?? (current.products ? defaultPostText(current.products) : "")) : "";
  const metaPages = useMemo(() => meta.data?.pages ?? [], [meta.data?.pages]);
  const matchedPage = useMemo(() => matchConnectedMetaPage(current?.groups, metaPages), [current?.groups, metaPages]);
  const isGroupDest = isFacebookGroupUrl(current?.groups?.url);
  const looksLikePageDest = Boolean(
    !isGroupDest &&
      current?.groups &&
      (matchedPage || current.groups.category === "Página do Facebook" || /p[áa]gina/i.test(current.groups.name)),
  );
  useEffect(() => {
    setUrl("");
    setNotes("");
    setEditingCopy(false);
    setDraftText(baseText);
    setSelectedPageId(matchedPage?.id ?? (looksLikePageDest && metaPages.length === 1 ? metaPages[0]!.id : ""));
  }, [current?.id, baseText, matchedPage?.id, looksLikePageDest, metaPages]);
  const done = tasks.length - pending.length;
  const text = editingCopy ? draftText : baseText;
  const media = useMemo(
    () => (current ? resolveTaskMedia(current, data?.selectedMediaIds ?? [], allMedia) : []),
    [current, data?.selectedMediaIds, allMedia],
  );
  const mediaUrl = useSignedUrls([...media.map((m) => m.storage_path), current?.products?.image_url]);

  const saveTaskMedia = useMutation({
    mutationFn: async (ids: string[] | null) => {
      if (!current) return;
      const { error } = await supabase.from("scheduled_tasks").update({ selected_media_ids: ids }).eq("id", current.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Artes desta publicação atualizadas");
      setMediaDialogOpen(false);
      for (const k of ["tasks", "campaign-detail"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const saveTaskText = useMutation({
    mutationFn: async (body: string) => {
      if (!current) return;
      const trimmed = body.trim();
      if (!trimmed) throw new Error("Escreva o texto antes de salvar");
      if (current.post_id) {
        const { error } = await supabase.from("posts").update({ body: trimmed }).eq("id", current.post_id);
        if (error) throw error;
      } else {
        const { data: created, error: e1 } = await supabase.from("posts").insert({ campaign_id: campaignId, product_id: current.product_id, body: trimmed, source: "manual" }).select("id").single();
        if (e1) throw e1;
        const { error: e2 } = await supabase.from("scheduled_tasks").update({ post_id: created.id }).eq("id", current.id);
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      toast.success("Texto atualizado na tarefa");
      setEditingCopy(false);
      for (const k of ["tasks", "campaign-detail"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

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

  const publishToPage = useMutation({
    mutationFn: async (mode: "now" | "schedule" | "reschedule15") => {
      if (!current) throw new Error("Nenhuma tarefa selecionada.");
      if (!selectedPageId) throw new Error("Escolha a Página conectada para publicar.");
      return await publishPageFn({
        data: {
          taskId: current.id,
          pageId: selectedPageId,
          message: text,
          mode: mode === "now" ? "now" : "schedule",
          ...(mode === "reschedule15"
            ? { scheduledForIso: new Date(Date.now() + META_DEFAULT_RESCHEDULE_START_MINUTES * 60_000).toISOString() }
            : {}),
        },
      });
    },
    onSuccess: (res) => {
      toast.success(
        res.scheduled
          ? `Postagem agendada no Facebook para a Página "${res.pageName}"!`
          : `Publicado na Página "${res.pageName}" via API oficial da Meta!`,
      );
      setCurrentId(null);
      for (const k of ["tasks", "dashboard", "history", "campaign-detail", "campaigns"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const batchTargets = useMemo(
    () => eligibleBatchPageTasks(pending, metaPages, selectedPageId, current?.id),
    [pending, metaPages, selectedPageId, current?.id],
  );
  const overdueBatchCount = useMemo(
    () => batchTargets.filter(({ task }) => !validateMetaScheduleTime(task.scheduled_for).ok).length,
    [batchTargets],
  );

  const scheduleBatch = useMutation({
    mutationFn: async () => {
      if (batchTargets.length === 0) throw new Error("Nenhuma postagem pendente de Página disponível para agendar.");
      const min = Math.max(1, Number(batchMinI) || 1);
      const max = Math.max(min, Number(batchMaxI) || min);
      const planned = planPageScheduleTimes(
        batchTargets.map(({ task }) => ({ id: task.id, scheduled_for: task.scheduled_for })),
        { minIntervalMinutes: min, maxIntervalMinutes: max, forceStartFromNow: forceReschedule },
      );

      let succeeded = 0;
      let firstError: string | null = null;
      setBatchProgress({ done: 0, total: planned.length });

      try {
        for (let idx = 0; idx < planned.length; idx++) {
          const item = planned[idx]!;
          const target = batchTargets[idx]!;
          try {
            await publishPageFn({
              data: {
                taskId: item.taskId,
                pageId: target.pageId,
                mode: "schedule",
                scheduledForIso: item.scheduledForIso,
                ...(target.task.id === current?.id ? { message: text } : {}),
              },
            });
            succeeded++;
          } catch (err) {
            const msg = errMsg(err);
            if (!firstError) firstError = msg;
            if (/token|permiss|autorizada|META_OWNER/i.test(msg)) break;
          } finally {
            setBatchProgress({ done: idx + 1, total: planned.length });
          }
        }
      } finally {
        setBatchProgress(null);
      }
      return { succeeded, total: planned.length, firstError };
    },
    onSuccess: ({ succeeded, total, firstError }) => {
      if (succeeded === total) {
        toast.success(
          `${succeeded} postagem(ns) agendada(s) no Facebook! Você já pode fechar o site — a Meta publicará nos horários marcados.`,
        );
      } else if (succeeded > 0) {
        toast.warning(
          `${succeeded} de ${total} postagem(ns) agendada(s). Falha nas restantes: ${firstError ?? "verifique a fila."}`,
        );
      } else {
        toast.error(firstError ?? "Não foi possível agendar a fila na Página.");
      }
      setCurrentId(null);
      for (const k of ["tasks", "dashboard", "history", "campaign-detail", "campaigns"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => {
      setBatchProgress(null);
      toast.error(errMsg(e));
    },
  });

  const scheduleCheck = validateMetaScheduleTime(current?.scheduled_for);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    toast.success("Texto copiado");
  };

  const groupHref = safeExternalUrl(current?.groups?.url);
  const productHref = safeExternalUrl(current?.products?.affiliate_url ?? current?.products?.product_url);

  const copyAndOpenGroup = async () => {
    await navigator.clipboard.writeText(text);
    if (!groupHref) {
      toast.warning("Texto copiado! Este destino não tem URL cadastrada — edite em Meus grupos para abrir direto.");
      return;
    }
    window.open(groupHref, "_blank", "noopener,noreferrer");
    toast.success("Texto copiado e destino aberto no Facebook. Cole lá e depois confirme aqui.");
  };

  const handleDownloadArt = async (href: string, name: string, mimeType?: string | null) => {
    const mode = await downloadMediaFile(href, name, mimeType);
    toast.success(mode === "downloaded" ? "Imagem baixada" : "Imagem aberta em nova aba para salvar");
  };

  const handleCopyImage = async (href: string) => {
    try {
      await copyImageToClipboard(href);
      toast.success("Imagem copiada! Agora você pode colar (Ctrl+V) direto no Facebook.");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Publicação assistida e Páginas" description="Grupos do Facebook usam publicação assistida (restrição da Meta). Páginas conectadas via Meta Graph API podem publicar ou agendar direto daqui." />
      <div className="mb-4 max-w-md">
        <select aria-label="Selecionar campanha" className={selectClass} value={campaignId} onChange={(e) => { setSkipped([]); setCurrentId(null); navigate({ search: e.target.value ? { campaign: e.target.value } : {} }); }}>
          <option value="">Selecione uma campanha...</option>
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {!campaignId ? <EmptyState icon={Send} title="Escolha uma campanha" description="A fila aparece depois que você gera as tarefas na tela da campanha." action={<Button asChild variant="outline"><Link to="/campaigns">Ver campanhas</Link></Button>} /> :
        isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : tasks.length === 0 ? (
          <EmptyState icon={Send} title="Fila vazia" description="Abra a campanha e clique em Gerar fila." action={<Button asChild variant="outline"><Link to="/campaigns/$campaignId" params={{ campaignId }}>Abrir campanha</Link></Button>} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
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
              {!paused && batchTargets.length > 0 && (
                <Card className="min-w-0 border-primary/40 bg-primary/5">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-medium">
                          <CalendarClock className="h-4 w-4 text-accent" />
                          Agendamento automático na Página (1 clique)
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Envia {batchTargets.length} postagem(ns) pendente(s) para o agendador oficial do Facebook. Depois você pode fechar o site e desligar o celular.
                        </p>
                      </div>
                      <Badge variant="secondary">{batchTargets.length} na fila</Badge>
                    </div>
                    {overdueBatchCount > 0 && !forceReschedule && (
                      <p className="text-xs text-muted-foreground">
                        {overdueBatchCount} item(ns) estão com horário vencido ou menor que 10 min e serão reprogramados automaticamente a partir de +{META_DEFAULT_RESCHEDULE_START_MINUTES} min.
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
                      <label className="min-w-0 text-xs">
                        Intervalo mín. (min)
                        <Input aria-label="Intervalo mínimo do lote em minutos" className="mt-1 h-9 sm:w-24" inputMode="numeric" value={batchMinI} onChange={(e) => setBatchMinI(e.target.value)} disabled={scheduleBatch.isPending} />
                      </label>
                      <label className="min-w-0 text-xs">
                        Intervalo máx. (min)
                        <Input aria-label="Intervalo máximo do lote em minutos" className="mt-1 h-9 sm:w-24" inputMode="numeric" value={batchMaxI} onChange={(e) => setBatchMaxI(e.target.value)} disabled={scheduleBatch.isPending} />
                      </label>
                      <Button
                        type="button"
                        className="col-span-2 w-full sm:w-auto"
                        disabled={scheduleBatch.isPending || publishToPage.isPending}
                        onClick={() => scheduleBatch.mutate()}
                      >
                        {scheduleBatch.isPending ? <Loader2 className="animate-spin" /> : <CalendarClock />}
                        {batchProgress
                          ? `Agendando ${batchProgress.done} de ${batchProgress.total}...`
                          : `Agendar toda a fila na Página (${batchTargets.length})`}
                      </Button>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={forceReschedule}
                        onChange={(e) => setForceReschedule(e.target.checked)}
                        disabled={scheduleBatch.isPending}
                        className="h-4 w-4 accent-primary"
                      />
                      Reprogramar todos os horários a partir de +{META_DEFAULT_RESCHEDULE_START_MINUTES} min (usando o intervalo acima)
                    </label>
                    {batchProgress && <Progress value={(batchProgress.done / batchProgress.total) * 100} />}
                  </CardContent>
                </Card>
              )}
              {paused ? null : !current ? (
                <EmptyState icon={CheckCircle2} title="Todas as tarefas foram concluídas" description="Veja o histórico ao lado ou nos relatórios." />
              ) : (
                <Card className="min-w-0 border-primary/40">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Tarefa atual: {current.products?.name} → {current.groups?.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">{current.scheduled_for ? `Planejada para ${formatDateTime(current.scheduled_for)}` : "Sem horário planejado"}
                      {current.groups && !current.groups.commercial_allowed && <span className="ml-2 text-destructive">· Divulgação comercial não confirmada neste grupo</span>}</p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {editingCopy ? (
                      <div className="space-y-2">
                        <AssistTextarea aria-label="Texto da publicação" rows={6} value={draftText} onChange={(e) => setDraftText(e.target.value)} onValueChange={setDraftText} />
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => saveTaskText.mutate(draftText)} disabled={saveTaskText.isPending}>Salvar texto na tarefa</Button>
                          <Button size="sm" variant="ghost" onClick={() => { setEditingCopy(false); setDraftText(baseText); }}>Cancelar edição</Button>
                        </div>
                      </div>
                    ) : (
                      <pre className="whitespace-pre-wrap break-words rounded-lg bg-muted p-4 font-sans text-sm">{text}</pre>
                    )}

                    <div className="space-y-2 rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted-foreground">
                          {media.length > 0
                            ? `${media.length} arte(s) selecionada(s) ${current.selected_media_ids === null ? "(da campanha)" : "(personalizada)"}`
                            : current.selected_media_ids !== null && current.selected_media_ids.length === 0
                              ? "Sem arte selecionada para esta publicação"
                              : "Nenhuma arte selecionada na campanha"}
                        </p>
                        <Button size="sm" variant="outline" onClick={() => setMediaDialogOpen(true)}><ImageIcon />Escolher artes</Button>
                      </div>
                      {media.length > 0 ? (
                        <div className="flex gap-3 overflow-x-auto pb-1">
                          {media.map((m) => {
                            const href = mediaUrl(m.storage_path);
                            if (!href) return null;
                            const isVideo = !!m.mime_type?.startsWith("video");
                            return (
                              <div key={m.id} className="w-36 shrink-0 space-y-1.5">
                                <a href={href} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border bg-muted">
                                  {isVideo ? (
                                    <div className="flex h-20 items-center justify-center text-xs">Vídeo</div>
                                  ) : (
                                    <img src={href} alt={m.name} className="h-20 w-full object-cover" />
                                  )}
                                </a>
                                <p className="truncate text-[11px] font-medium">{m.name}</p>
                                <div className="flex gap-1">
                                  <Button type="button" size="sm" variant="outline" className="h-7 flex-1 px-2 text-[11px]" onClick={() => handleDownloadArt(href, m.name, m.mime_type)}>
                                    <Download className="h-3 w-3" />Baixar
                                  </Button>
                                  {!isVideo && (
                                    <Button type="button" size="sm" variant="secondary" className="h-7 flex-1 px-2 text-[11px]" onClick={() => handleCopyImage(href)}>
                                      <Copy className="h-3 w-3" />Copiar
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : current.selected_media_ids === null && current.products?.image_url && mediaUrl(current.products.image_url) ? (
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <a href={mediaUrl(current.products.image_url)} target="_blank" rel="noreferrer" className="shrink-0">
                            <img src={mediaUrl(current.products.image_url)} alt="Foto do cadastro do produto" className="h-14 w-14 rounded-md object-cover" />
                          </a>
                          <span className="min-w-0 flex-1">Foto principal do cadastro do produto disponível caso queira usar sem criar arte.</span>
                          <Button type="button" size="sm" variant="outline" onClick={() => handleDownloadArt(mediaUrl(current.products!.image_url)!, current.products!.name, "image/jpeg")}>
                            <Download className="h-3.5 w-3.5" />Baixar foto
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {!groupHref && !matchedPage && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs">
                        <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />Este destino (“{current.groups?.name ?? "Grupo"}”) está sem link do Facebook cadastrado. Adicione a URL em Meus grupos para abrir direto.</span>
                        <Button size="sm" variant="outline" asChild><Link to="/groups">Editar em Meus grupos</Link></Button>
                      </div>
                    )}

                    {!isGroupDest && metaPages.length > 0 && (
                      <div className="space-y-2.5 rounded-lg border border-primary/40 bg-primary/10 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium">Publicação oficial em Página do Facebook (Meta Graph API)</p>
                          <Badge variant="secondary" className="text-[10px]">API oficial</Badge>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                          <select
                            aria-label="Página do Facebook conectada"
                            className={selectClass}
                            value={selectedPageId}
                            onChange={(e) => setSelectedPageId(e.target.value)}
                          >
                            <option value="">Selecione a Página conectada...</option>
                            {metaPages.map((p) => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            disabled={!selectedPageId || publishToPage.isPending || scheduleBatch.isPending}
                            onClick={() => publishToPage.mutate("now")}
                          >
                            {publishToPage.isPending ? <Loader2 className="animate-spin" /> : <Send />}Publicar agora na Página
                          </Button>
                          {scheduleCheck.ok ? (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!selectedPageId || publishToPage.isPending || scheduleBatch.isPending}
                              onClick={() => publishToPage.mutate("schedule")}
                            >
                              <Clock />Agendar no Facebook
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!selectedPageId || publishToPage.isPending || scheduleBatch.isPending}
                              onClick={() => publishToPage.mutate("reschedule15")}
                            >
                              <Clock />Agendar (+{META_DEFAULT_RESCHEDULE_START_MINUTES} min)
                            </Button>
                          )}
                        </div>
                        {!scheduleCheck.ok && (
                          <p className="text-[11px] text-muted-foreground">{scheduleCheck.reason} Ou clique em “Agendar (+{META_DEFAULT_RESCHEDULE_START_MINUTES} min)”.</p>
                        )}
                      </div>
                    )}

                    {!isGroupDest && metaPages.length === 0 && looksLikePageDest && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs">
                        <span>Quer publicar automaticamente nesta Página via API oficial da Meta? Conecte o Page Access Token em Configurações.</span>
                        <Button size="sm" variant="outline" asChild><Link to="/settings">Conectar Página</Link></Button>
                      </div>
                    )}

                    <div className="space-y-2 rounded-lg border bg-card/40 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Info className="h-3.5 w-3.5 text-accent" />Passo 1 e 2: copie a legenda/arte e cole no destino no Facebook</p>
                      <div className="flex flex-wrap gap-2">
                        <Button onClick={copyAndOpenGroup} disabled={!groupHref}><ExternalLink />Copiar texto e abrir destino</Button>
                        <Button variant="outline" onClick={copy}><Copy />Copiar texto</Button>
                        <Button variant="outline" onClick={() => setEditingCopy((v) => !v)}><Pencil />{editingCopy ? "Ver texto" : "Editar texto"}</Button>
                        {groupHref ? (
                          <Button variant="outline" asChild><a href={groupHref} target="_blank" rel="noreferrer"><ExternalLink />Abrir destino</a></Button>
                        ) : (
                          <Button variant="outline" disabled><ExternalLink />Abrir destino</Button>
                        )}
                        {productHref ? (
                          <Button variant="outline" asChild><a href={productHref} target="_blank" rel="noreferrer"><Package />Abrir produto</a></Button>
                        ) : (
                          <Button variant="outline" disabled><Package />Abrir produto</Button>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input aria-label="Link da publicação" placeholder="Link da publicação no Facebook (opcional)" value={url} onChange={(e) => setUrl(e.target.value)} />
                      <AssistTextarea aria-label="Observações" placeholder="Observações (opcional)" rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} onValueChange={setNotes} showAi={false} />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">Passo 3: depois de postar manualmente no Facebook, registre o resultado aqui (os botões abaixo não postam sozinhos):</p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <Button className="col-span-2 sm:col-span-1" onClick={() => record.mutate("publicado")} disabled={record.isPending}><CheckCircle2 />Confirmar publicado</Button>
                        <Button variant="secondary" onClick={() => record.mutate("pendente")} disabled={record.isPending}><Clock />Pendente</Button>
                        <Button variant="secondary" onClick={() => record.mutate("nao_permitido")} disabled={record.isPending}><Ban />Não permitido</Button>
                        <Button variant="destructive" onClick={() => record.mutate("falha")} disabled={record.isPending}><XCircle />Falha</Button>
                        <Button variant="ghost" onClick={() => { setSkipped((x) => [...x, current.id]); setCurrentId(null); }}><SkipForward />Pular</Button>
                      </div>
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
      {mediaDialogOpen && current && (
        <TaskMediaDialog
          title={`${current.products?.name ?? "Produto"} → ${current.groups?.name ?? "Grupo"}`}
          productId={current.product_id}
          campaignId={campaignId}
          campaignSelectedIds={data?.selectedMediaIds ?? []}
          initialTaskSelectedIds={current.selected_media_ids}
          saving={saveTaskMedia.isPending}
          onSave={(ids) => saveTaskMedia.mutate(ids)}
          onClose={() => setMediaDialogOpen(false)}
        />
      )}
    </div>
  );
}
