import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, Lightbulb, Loader2, Save, Sparkles, Trash2, Wand2, Megaphone, History, ImagePlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, EmptyState, Loading, ConfirmAction } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { AssistTextarea } from "@/components/common/text-assist";
import { useNiches, useProducts, useCampaigns, errMsg } from "@/lib/data";
import { generatePosts, improveText, analyzeProduct, campaignAssistant, type Variation, type Analysis, type Plan } from "@/lib/ai.functions";
import { formatVariationPost } from "@/lib/campaign";
import { AI_IMPROVE_LABELS, type ImproveMode } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { CreativeStudio } from "@/components/creative-studio";

export const Route = createFileRoute("/_authenticated/ai")({
  staticData: { sitemap: false },
  head: () => pageHead("Inteligência Artificial — ALL POSTS", "Gerador de publicações, variações e análises com IA."),
  component: AiPage,
});

const variationText = (
  v: Variation,
  link?: string | null,
  product?: { affiliate_url?: string | null; product_url?: string | null; notes?: string | null },
) => formatVariationPost(v, link, product);

function SaveAsPost({ text, productId }: { text: string; productId?: string | undefined }) {
  const { data: campaigns = [] } = useCampaigns();
  const qc = useQueryClient();
  const [campaign, setCampaign] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("posts").insert({ body: text, product_id: productId ?? null, campaign_id: campaign || null, source: "ia" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success(campaign ? "Texto salvo na campanha" : "Texto salvo"); qc.invalidateQueries({ queryKey: ["campaign-detail"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(text); toast.success("Copiado"); }}><Copy />Copiar</Button>
      <select aria-label="Campanha de destino" className={selectClass + " h-8 w-48"} value={campaign} onChange={(e) => setCampaign(e.target.value)}>
        <option value="">Sem campanha</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <Button size="sm" variant="secondary" onClick={() => save.mutate()} disabled={save.isPending}><Save />Salvar texto</Button>
    </div>
  );
}

function AiPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Inteligência Artificial" description="Foco em criativos 16:9 hiper-realistas em 4K com CTA, valores e destaques na arte + legendas curtas com link e tags (@mercadolivre quando aplicável)." />
      <Tabs defaultValue="creative">
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="creative"><ImagePlus className="mr-1 h-4 w-4" />Criativo 16:9 4K</TabsTrigger>
          <TabsTrigger value="gen"><Sparkles className="mr-1 h-4 w-4" />Legendas curtas</TabsTrigger>
          <TabsTrigger value="improve"><Wand2 className="mr-1 h-4 w-4" />Melhorar texto</TabsTrigger>
          <TabsTrigger value="analyze"><Lightbulb className="mr-1 h-4 w-4" />Análise</TabsTrigger>
          <TabsTrigger value="assistant"><Megaphone className="mr-1 h-4 w-4" />Assistente</TabsTrigger>
          <TabsTrigger value="history"><History className="mr-1 h-4 w-4" />Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="creative" className="mt-4"><CreativeStudio /></TabsContent>
        <TabsContent value="gen" className="mt-4"><Generator /></TabsContent>
        <TabsContent value="improve" className="mt-4"><Improver /></TabsContent>
        <TabsContent value="analyze" className="mt-4"><Analyzer /></TabsContent>
        <TabsContent value="assistant" className="mt-4"><Assistant /></TabsContent>
        <TabsContent value="history" className="mt-4"><HistoryList /></TabsContent>
      </Tabs>
    </div>
  );
}

function Generator() {
  const { data: products = [] } = useProducts();
  const { data: niches = [] } = useNiches();
  const fn = useServerFn(generatePosts);
  const [productId, setProductId] = useState(""); const [niche, setNiche] = useState(""); const [count, setCount] = useState<1 | 3 | 5>(1); const [tone, setTone] = useState("urgente, mas honesto");
  const gen = useMutation({ mutationFn: () => fn({ data: { productId, count, ...(niche ? { niche } : {}), ...(tone ? { tone } : {}) } }), onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="space-y-4">
      <Card><CardContent className="grid gap-3 p-4 sm:grid-cols-4">
        <Field label="Produto" htmlFor="ai-prod" className="sm:col-span-2"><select id="ai-prod" className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">Selecione...</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Nicho do grupo" htmlFor="ai-niche"><select id="ai-niche" className={selectClass} value={niche} onChange={(e) => setNiche(e.target.value)}><option value="">Geral</option>{niches.map((n) => <option key={n.id} value={n.name}>{n.name}</option>)}</select></Field>
        <Field label="Versões" htmlFor="ai-count"><select id="ai-count" className={selectClass} value={count} onChange={(e) => setCount(Number(e.target.value) as 1 | 3 | 5)}><option value={1}>1 (enxuto)</option><option value={3}>3</option><option value={5}>5</option></select></Field>
        <Field label="Tom (opcional)" htmlFor="ai-tone" className="sm:col-span-3"><select id="ai-tone" className={selectClass} value={tone} onChange={(e) => setTone(e.target.value)}><option value="">Padrão</option><option>descontraído</option><option>urgente, mas honesto</option><option>informativo</option><option>premium</option></select></Field>
        <div className="flex items-end"><Button className="w-full" disabled={!productId || gen.isPending} onClick={() => gen.mutate()}>{gen.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Gerar legenda</Button></div>
      </CardContent></Card>
      <p className="text-xs text-muted-foreground">As informações completas ficam no criativo 16:9 4K. Aqui a IA gera apenas chamada para ação, link e tags (incluindo @mercadolivre para Mercado Livre).</p>
      {!products.length && <p className="text-sm text-muted-foreground">Cadastre um produto para gerar publicações.</p>}
      {gen.isPending && <Loading text="A IA está gerando legendas curtas..." />}
      <div className="grid gap-4 md:grid-cols-2">
        {gen.data?.variations.map((v, i) => (
          <Card key={i}><CardHeader className="pb-2"><CardTitle className="text-base">{v.title ? `Versão ${i + 1}: ${v.title}` : `Legenda ${i + 1}`}</CardTitle></CardHeader>
            <CardContent className="space-y-3"><pre className="whitespace-pre-wrap font-sans text-sm">{variationText(v, gen.data?.link, gen.data?.product)}</pre><SaveAsPost text={variationText(v, gen.data?.link, gen.data?.product)} productId={productId} /></CardContent></Card>
        ))}
      </div>
    </div>
  );
}

function Improver() {
  const fn = useServerFn(improveText);
  const [text, setText] = useState(""); const [mode, setMode] = useState<ImproveMode>("persuasivo");
  const run = useMutation({ mutationFn: () => fn({ data: { text, mode } }), onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="space-y-4">
      <AssistTextarea aria-label="Seu texto" rows={7} placeholder="Cole aqui o seu texto..." value={text} onChange={(e) => setText(e.target.value)} onValueChange={setText} />
      <div className="flex flex-wrap gap-2">
        <select aria-label="Tipo de melhoria" className={selectClass + " w-60"} value={mode} onChange={(e) => setMode(e.target.value as ImproveMode)}>
          {(Object.entries(AI_IMPROVE_LABELS) as [ImproveMode, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <Button disabled={text.trim().length < 5 || run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" /> : <Wand2 />}Melhorar</Button>
      </div>
      {run.data && <Card><CardContent className="space-y-3 p-4"><pre className="whitespace-pre-wrap font-sans text-sm">{run.data.result}</pre><SaveAsPost text={run.data.result} /></CardContent></Card>}
    </div>
  );
}

function Analyzer() {
  const { data: products = [] } = useProducts();
  const fn = useServerFn(analyzeProduct);
  const [productId, setProductId] = useState("");
  const run = useMutation({ mutationFn: () => fn({ data: { productId } }), onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Produto para análise" className={selectClass + " max-w-md"} value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">Selecione um produto...</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <Button disabled={!productId || run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" /> : <Lightbulb />}Analisar</Button>
      </div>
      {run.data && <AnalysisView a={run.data} />}
    </div>
  );
}

function AnalysisView({ a }: { a: Analysis }) {
  const block = (t: string, items: string[]) => items.length > 0 && <div><p className="mb-1 text-sm font-medium">{t}</p><ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
  return (
    <Card><CardContent className="space-y-4 p-4">
      {block("Benefícios reais", a.benefits)}{block("Argumentos comerciais", a.arguments)}
      <div><p className="mb-1 text-sm font-medium">Público recomendado</p><p className="text-sm text-muted-foreground">{a.audience}</p></div>
      {a.niches.length > 0 && <div className="flex flex-wrap gap-1">{a.niches.map((n) => <Badge key={n} variant="secondary">{n}</Badge>)}</div>}
      {block("Informações que faltam no cadastro", a.missing_info)}
    </CardContent></Card>
  );
}

function Assistant() {
  const fn = useServerFn(campaignAssistant);
  const [goal, setGoal] = useState("");
  const run = useMutation({ mutationFn: () => fn({ data: { goal } }), onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="space-y-4">
      <AssistTextarea aria-label="Objetivo da campanha" rows={3} placeholder="Ex.: divulgar ofertas de eletrônicos nesta semana nos melhores grupos" value={goal} onChange={(e) => setGoal(e.target.value)} onValueChange={setGoal} showEmoji={false} aiModes={["reescrever", "corrigir", "objetivo"]} />
      <Button disabled={goal.trim().length < 3 || run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" /> : <Megaphone />}Montar plano</Button>
      {run.data && <PlanView p={run.data} />}
    </div>
  );
}

function PlanView({ p }: { p: Plan }) {
  return (
    <Card><CardContent className="space-y-4 p-4 text-sm">
      <p>{p.summary}</p>
      {p.recommendations.map((r) => <div key={r.product} className="rounded-md border p-3"><p className="font-medium">{r.product}</p><p className="text-muted-foreground">Grupos: {r.groups.join(", ") || "—"}</p><p className="mt-1">{r.reason}</p></div>)}
      {p.tips.length > 0 && <ul className="list-disc pl-5 text-muted-foreground">{p.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
    </CardContent></Card>
  );
}

const KIND_LABEL: Record<string, string> = {
  variacoes: "Variações",
  analise: "Análise",
  assistente: "Assistente",
  importacao_ml: "Importação Mercado Livre",
  importacao_produto: "Importação de produto",
  criativo: "Criativo",
};

function HistoryList() {
  const qc = useQueryClient();
  const [compare, setCompare] = useState<string[]>([]);
  const { data, isLoading } = useQuery({
    queryKey: ["ai-history"],
    queryFn: async () => { const { data, error } = await supabase.from("ai_generations").select("*, products(name)").order("created_at", { ascending: false }).limit(50); if (error) throw error; return data; },
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("ai_generations").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Removido do histórico"); qc.invalidateQueries({ queryKey: ["ai-history"] }); }, onError: (e) => toast.error(errMsg(e)),
  });
  const textsOf = (o: Json, kind: string): string[] => {
    const obj = o as Record<string, unknown>;
    if (kind === "variacoes" && Array.isArray(obj["variations"])) return (obj["variations"] as Variation[]).map((v) => variationText(v));
    if (typeof obj["result"] === "string") return [obj["result"] as string];
    return [JSON.stringify(o, null, 2)];
  };
  if (isLoading) return <Loading />;
  if (!data?.length) return <EmptyState icon={History} title="Nenhum conteúdo gerado ainda" description="Tudo o que a IA gerar fica salvo aqui para reutilizar." />;
  const compared = data.filter((g) => compare.includes(g.id));
  return (
    <div className="space-y-3">
      {compared.length === 2 && (
        <div className="grid gap-3 md:grid-cols-2">{compared.map((g) => <Card key={g.id} className="border-primary/40"><CardContent className="p-4"><pre className="whitespace-pre-wrap font-sans text-sm">{textsOf(g.output, g.kind).join("\n\n———\n\n")}</pre></CardContent></Card>)}</div>
      )}
      <p className="text-xs text-muted-foreground">Marque dois itens para comparar lado a lado.</p>
      {data.map((g) => (
        <details key={g.id} className="rounded-xl border p-3">
          <summary className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm">
            <input type="checkbox" aria-label="Comparar" checked={compare.includes(g.id)} onChange={(e) => setCompare(e.target.checked ? [...compare.slice(-1), g.id] : compare.filter((c) => c !== g.id))} onClick={(e) => e.stopPropagation()} />
            <span className="truncate"><Badge variant="secondary" className="mr-2">{KIND_LABEL[g.kind] ?? (g.kind.startsWith("melhoria") ? "Melhoria" : g.kind)}</Badge>{g.products?.name ?? g.prompt}</span>
            <span className="text-xs text-muted-foreground">{formatDateTime(g.created_at)}</span>
          </summary>
          <div className="mt-3 space-y-3">
            {textsOf(g.output, g.kind).map((t, i) => <div key={i} className="space-y-2 rounded-md bg-muted p-3"><pre className="whitespace-pre-wrap font-sans text-sm">{t}</pre><SaveAsPost text={t} productId={g.product_id ?? undefined} /></div>)}
            <ConfirmAction title="Excluir do histórico?" onConfirm={() => del.mutate(g.id)} trigger={<Button size="sm" variant="ghost" className="text-destructive"><Trash2 />Excluir</Button>} />
          </div>
        </details>
      ))}
    </div>
  );
}
