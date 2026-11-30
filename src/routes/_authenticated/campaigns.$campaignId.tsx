import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, Check, Copy, ListPlus, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, Loading, ErrorBox, EmptyState, ConfirmAction } from "@/components/common/page";
import { selectClass } from "@/components/common/form-fields";
import { CampaignDialog } from "@/components/campaign-dialog";
import { CAMPAIGN_STATUS, TASK_STATUS, label } from "@/lib/constants";
import { buildQueue, defaultPostText, recentlyPostedGroups, rotatePosts } from "@/lib/campaign";
import { formatBRL, formatDateTime } from "@/lib/format";
import { errMsg } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/campaigns/$campaignId")({
  head: () => ({ meta: [{ title: "Campanha — ALL POSTS" }] }),
  component: CampaignDetail,
});

function useCampaignDetail(id: string) {
  return useQuery({
    queryKey: ["campaign-detail", id],
    queryFn: async () => {
      const [c, posts, tasks, logs] = await Promise.all([
        supabase.from("campaigns").select("*, facebook_profiles(name), campaign_products(product_id, products(*)), campaign_groups(group_id, groups(*))").eq("id", id).single(),
        supabase.from("posts").select("*").eq("campaign_id", id).order("created_at"),
        supabase.from("scheduled_tasks").select("*, products(name), groups(name)").eq("campaign_id", id).order("position"),
        supabase.from("publication_logs").select("group_id, created_at, status").gte("created_at", new Date(Date.now() - 86400000).toISOString()),
      ]);
      for (const r of [c, posts, tasks, logs]) if (r.error) throw r.error;
      return { campaign: c.data!, posts: posts.data ?? [], tasks: tasks.data ?? [], logs: logs.data ?? [] };
    },
  });
}

function CampaignDetail() {
  const { campaignId } = Route.useParams();
  const { data, isLoading, error } = useCampaignDetail(campaignId);
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [minI, setMinI] = useState("10"); const [maxI, setMaxI] = useState("20");
  const refresh = () => { for (const k of ["campaign-detail", "campaigns", "dashboard", "tasks"]) qc.invalidateQueries({ queryKey: [k] }); };

  const setStatus = useMutation({
    mutationFn: async (status: string) => { const { error } = await supabase.from("campaigns").update({ status }).eq("id", campaignId); if (error) throw error; },
    onSuccess: () => { toast.success("Status atualizado"); refresh(); }, onError: (e) => toast.error(errMsg(e)),
  });

  const genQueue = useMutation({
    mutationFn: async () => {
      if (!data) return 0;
      const products = data.campaign.campaign_products.map((x) => x.product_id);
      const groups = data.campaign.campaign_groups.map((x) => x.group_id);
      if (!products.length || !groups.length) throw new Error("Selecione ao menos um produto e um grupo");
      const min = Math.max(0, Number(minI) || 0), max = Math.max(min, Number(maxI) || min);
      const items = buildQueue(products, groups, data.campaign.planned_at ? new Date(data.campaign.planned_at) : new Date(), { min, max }, data.tasks);
      if (!items.length) throw new Error("Todas as combinações já estão na fila (duplicidade evitada)");
      const already: Record<string, number> = {};
      for (const t of data.tasks) if (t.product_id) already[t.product_id] = (already[t.product_id] ?? 0) + 1;
      const postIds = rotatePosts(items, data.posts, already);
      const { error } = await supabase.from("scheduled_tasks").upsert(
        items.map((i, n) => ({ ...i, campaign_id: campaignId, post_id: postIds[n] ?? null })),
        { onConflict: "campaign_id,product_id,group_id", ignoreDuplicates: true });
      if (error) throw error;
      if (["rascunho", "em_preparacao", "aguardando_revisao"].includes(data.campaign.status)) await supabase.from("campaigns").update({ status: "pronta" }).eq("id", campaignId);
      return items.length;
    },
    onSuccess: (n) => { toast.success(`${n} tarefa(s) adicionada(s) à fila`); refresh(); }, onError: (e) => toast.error(errMsg(e)),
  });

  const navigate = useNavigate();
  const reuse = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error("Campanha não carregada");
      const c = data.campaign;
      const { data: copy, error } = await supabase.from("campaigns").insert({ name: `${c.name} (cópia)`, facebook_profile_id: c.facebook_profile_id, notes: c.notes, status: "rascunho" }).select("id").single();
      if (error) throw error;
      const ops = [
        c.campaign_products.length ? supabase.from("campaign_products").insert(c.campaign_products.map((x) => ({ campaign_id: copy.id, product_id: x.product_id }))) : null,
        c.campaign_groups.length ? supabase.from("campaign_groups").insert(c.campaign_groups.map((x) => ({ campaign_id: copy.id, group_id: x.group_id }))) : null,
        data.posts.length ? supabase.from("posts").insert(data.posts.map((p) => ({ campaign_id: copy.id, product_id: p.product_id, body: p.body, title: p.title, source: p.source }))) : null,
      ].filter(Boolean);
      for (const r of await Promise.all(ops)) if (r?.error) throw r.error;
      return copy.id;
    },
    onSuccess: (id) => { toast.success("Campanha duplicada com os mesmos textos e destinos"); refresh(); navigate({ to: "/campaigns/$campaignId", params: { campaignId: id } }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const removeTask = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("scheduled_tasks").delete().eq("id", id); if (error) throw error; },
    onSuccess: refresh, onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  const { campaign, posts, tasks } = data;
  const products = campaign.campaign_products.map((x) => x.products).filter((p): p is NonNullable<typeof p> => !!p);
  const groups = campaign.campaign_groups.map((x) => x.groups).filter((g): g is NonNullable<typeof g> => !!g);
  const recent = recentlyPostedGroups(data.logs, 24);
  const warnings = groups.flatMap((g) => [
    !g.rules_verified ? `"${g.name}": regras ainda não verificadas.` : null,
    g.rules_verified && !g.commercial_allowed ? `"${g.name}": divulgação comercial NÃO permitida.` : null,
    recent.has(g.id) ? `"${g.name}": já recebeu publicação nas últimas 24h (alerta de frequência).` : null,
  ]).filter(Boolean) as string[];
  if (products.length * groups.length > 30) warnings.push(`Esta campanha gera ${products.length * groups.length} publicações. Considere dividir para evitar excesso.`);

  return (
    <div className="mx-auto max-w-6xl">
      <Button variant="ghost" size="sm" asChild className="mb-2"><Link to="/campaigns"><ArrowLeft />Campanhas</Link></Button>
      <PageHeader title={campaign.name}
        description={`${campaign.facebook_profiles?.name ?? "Sem perfil"} · ${campaign.planned_at ? formatDateTime(campaign.planned_at) : "sem data planejada"}`}
        actions={<>
          <select aria-label="Status da campanha" className={selectClass + " w-52"} value={campaign.status} onChange={(e) => setStatus.mutate(e.target.value)}>
            {Object.entries(CAMPAIGN_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil />Editar</Button>
          <Button variant="outline" onClick={() => reuse.mutate()} disabled={reuse.isPending}><Copy />Usar novamente</Button>
          {tasks.length > 0 && <Button asChild><Link to="/publications" search={{ campaign: campaignId }}><Send />Publicar</Link></Button>}
        </>} />
      <Tabs defaultValue="matrix">
        <TabsList className="flex-wrap"><TabsTrigger value="matrix">Destinos</TabsTrigger><TabsTrigger value="texts">Textos ({posts.length})</TabsTrigger><TabsTrigger value="review">Revisão e fila ({tasks.length})</TabsTrigger></TabsList>

        <TabsContent value="matrix" className="mt-4">
          {!products.length || !groups.length ? <EmptyState icon={ListPlus} title="Selecione produtos e grupos" description="Edite a campanha para escolher o que divulgar e onde." action={<Button onClick={() => setEditOpen(true)}>Editar campanha</Button>} /> : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead><tr className="border-b"><th className="p-3 text-left font-medium">Produto \ Grupo</th>{groups.map((g) => <th key={g.id} className="p-3 text-left font-medium">{g.name}</th>)}</tr></thead>
                <tbody>{products.map((p) => (
                  <tr key={p.id} className="border-b last:border-0"><td className="p-3 font-medium">{p.name}</td>
                    {groups.map((g) => { const t = tasks.find((x) => x.product_id === p.id && x.group_id === g.id); return <td key={g.id} className="p-3">{t ? <Badge variant={t.status === "publicado" ? "default" : "secondary"}>{label(TASK_STATUS, t.status)}</Badge> : <span className="text-xs text-muted-foreground">Fora da fila</span>}</td>; })}
                  </tr>))}</tbody>
              </table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="texts" className="mt-4 space-y-4">
          <p className="text-sm text-muted-foreground">Com vários textos salvos para um produto, eles são usados em rodízio entre os grupos. Sem texto, a fila usa um texto padrão com nome, preço e link. Gere textos com IA em <Link to="/ai" className="text-accent underline">Inteligência Artificial</Link>.</p>
          {products.map((p) => <ProductPosts key={p.id} campaignId={campaignId} product={p} posts={posts.filter((x) => x.product_id === p.id)} onChange={refresh} />)}
        </TabsContent>

        <TabsContent value="review" className="mt-4 space-y-4">
          {warnings.length > 0 && (
            <Card className="border-destructive/40"><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-4 w-4 text-destructive" />Alertas antes de publicar</CardTitle></CardHeader>
              <CardContent><ul className="list-disc space-y-1 pl-5 text-sm">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></CardContent></Card>
          )}
          <Card><CardContent className="grid gap-3 p-4 sm:flex sm:items-end">
            <div className="flex-1 text-sm">
              <p className="font-medium">Gerar fila de publicação assistida</p>
              <p className="text-muted-foreground">Cria uma tarefa para cada produto em cada grupo, com horários espaçados por intervalos variados e textos em rodízio. Combinações já existentes são ignoradas.</p>
            </div>
            <label className="text-sm">Intervalo mín. (min)<Input aria-label="Intervalo mínimo em minutos" className="mt-1 w-24" inputMode="numeric" value={minI} onChange={(e) => setMinI(e.target.value)} /></label>
            <label className="text-sm">Intervalo máx. (min)<Input aria-label="Intervalo máximo em minutos" className="mt-1 w-24" inputMode="numeric" value={maxI} onChange={(e) => setMaxI(e.target.value)} /></label>
            <Button onClick={() => genQueue.mutate()} disabled={genQueue.isPending}><ListPlus />Gerar fila</Button>
          </CardContent></Card>
          {tasks.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma tarefa na fila ainda.</p> : (
            <div className="divide-y rounded-xl border">
              {tasks.map((t) => {
                const prod = products.find((p) => p.id === t.product_id);
                const text = posts.find((x) => x.id === t.post_id)?.body ?? posts.find((x) => x.product_id === t.product_id)?.body ?? (prod ? defaultPostText(prod) : "");
                return (
                  <details key={t.id} className="group p-3">
                    <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                      <span className="min-w-0 truncate">#{t.position + 1} · {t.products?.name} → {t.groups?.name}</span>
                      <span className="flex items-center gap-2"><span className="hidden text-xs text-muted-foreground sm:inline">{t.scheduled_for ? formatDateTime(t.scheduled_for) : "sem horário"}</span><Badge variant="secondary">{label(TASK_STATUS, t.status)}</Badge></span>
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap rounded-md bg-muted p-3 font-sans text-sm">{text}</pre>
                    {prod && <p className="mt-1 text-xs text-muted-foreground">Preço: {formatBRL(prod.promo_price ?? prod.original_price)}</p>}
                    {t.status === "pendente" && <ConfirmAction title="Remover da fila?" onConfirm={() => removeTask.mutate(t.id)} confirmLabel="Remover" trigger={<Button size="sm" variant="ghost" className="mt-2 text-destructive"><Trash2 />Remover</Button>} />}
                  </details>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
      {editOpen && <CampaignDialog campaignId={campaignId} onClose={() => { setEditOpen(false); refresh(); }} />}
    </div>
  );
}

function ProductPosts({ campaignId, product, posts, onChange }: {
  campaignId: string; product: { id: string; name: string; promo_price: number | null; original_price: number | null; discount_percent: number | null; affiliate_url: string | null; product_url: string | null };
  posts: { id: string; body: string; title: string | null }[]; onChange: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const add = useMutation({
    mutationFn: async (body: string) => { if (!body.trim()) throw new Error("Escreva o texto"); const { error } = await supabase.from("posts").insert({ campaign_id: campaignId, product_id: product.id, body: body.trim(), source: "manual" }); if (error) throw error; },
    onSuccess: () => { setDraft(""); toast.success("Texto salvo"); onChange(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const upd = useMutation({
    mutationFn: async () => { const { error } = await supabase.from("posts").update({ body: editText }).eq("id", editId!); if (error) throw error; },
    onSuccess: () => { setEditId(null); onChange(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("posts").delete().eq("id", id); if (error) throw error; },
    onSuccess: onChange, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="text-base">{product.name}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {posts.map((p, i) => (
          <div key={p.id} className="rounded-md border p-3">
            {editId === p.id ? <Textarea aria-label="Editar texto" rows={5} value={editText} onChange={(e) => setEditText(e.target.value)} /> : <pre className="whitespace-pre-wrap font-sans text-sm">{p.body}</pre>}
            <div className="mt-2 flex gap-1">
              <Badge variant="outline">Texto {i + 1}</Badge>
              <span className="flex-1" />
              {editId === p.id ? <><Button size="icon" variant="ghost" aria-label="Salvar" onClick={() => upd.mutate()}><Check /></Button><Button size="icon" variant="ghost" aria-label="Cancelar" onClick={() => setEditId(null)}><X /></Button></> :
                <><Button size="icon" variant="ghost" aria-label="Editar texto" onClick={() => { setEditId(p.id); setEditText(p.body); }}><Pencil /></Button>
                  <Button size="icon" variant="ghost" aria-label="Excluir texto" className="text-destructive" onClick={() => del.mutate(p.id)}><Trash2 /></Button></>}
            </div>
          </div>
        ))}
        <Textarea aria-label={`Novo texto para ${product.name}`} rows={4} placeholder="Escreva um texto para este produto..." value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => add.mutate(draft)} disabled={add.isPending}><Plus />Salvar texto</Button>
          <Button size="sm" variant="outline" onClick={() => setDraft(defaultPostText(product))}>Usar modelo padrão</Button>
        </div>
      </CardContent>
    </Card>
  );
}
