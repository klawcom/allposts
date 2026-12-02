import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Download, ImagePlus, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, selectClass } from "@/components/common/form-fields";
import { AssistTextarea } from "@/components/common/text-assist";
import { Loading } from "@/components/common/page";
import { useNiches, useProducts, errMsg } from "@/lib/data";
import { generateCreative } from "@/lib/creative.functions";
import { CREATIVE_THEMES, prepareFacebookCreative, resolveCreativeTheme } from "@/lib/creative";
import { uploadToMedia } from "@/lib/storage";

export function CreativeStudio({ fixedProductId }: { fixedProductId?: string }) {
  const qc = useQueryClient();
  const fn = useServerFn(generateCreative);
  const { data: products = [] } = useProducts();
  const { data: niches = [] } = useNiches();
  const [productId, setProductId] = useState(fixedProductId ?? "");
  const [niche, setNiche] = useState("");
  const [tone, setTone] = useState("urgente, mas honesto");
  const [themeId, setThemeId] = useState("auto");
  const [captionDraft, setCaptionDraft] = useState("");
  const product = products.find((p) => p.id === productId);
  const effectiveNiche = niche || product?.niches?.name || product?.category || "";
  const autoTheme = resolveCreativeTheme(effectiveNiche, "auto");
  const activeTheme = resolveCreativeTheme(effectiveNiche, themeId);

  const generate = useMutation({
    mutationFn: async () => {
      const generated = await fn({
        data: {
          productId,
          ...(niche ? { niche } : {}),
          tone: tone as "informativo" | "descontraído" | "premium" | "urgente, mas honesto",
          themeId,
        },
      });
      const blob = await prepareFacebookCreative(generated.imageBase64, generated.mimeType);
      const file = new File([blob], "criativo-16x9-4k.jpg", { type: "image/jpeg" });
      const path = await uploadToMedia(file, "creatives");
      const { error } = await supabase.from("media").insert({
        name: `${product?.name ?? "Produto"} — ${generated.themeLabel} (4K 16:9)`,
        storage_path: path,
        mime_type: "image/jpeg",
        size_bytes: blob.size,
        category: "Arte promocional",
        product_id: productId,
        tags: ["ia", "facebook", "16x9-4k", `tema:${generated.themeId}`],
      });
      if (error) throw error;
      return {
        headline: generated.headline,
        cta: generated.cta,
        priceText: generated.priceText,
        highlights: generated.highlights,
        caption: generated.caption,
        imageUrl: URL.createObjectURL(blob),
        dimensions: "3840 × 2160 (16:9 4K)",
        themeLabel: generated.themeLabel,
      };
    },
    onSuccess: (res) => {
      setCaptionDraft(res.caption);
      toast.success("Criativo gerado e salvo na biblioteca de mídia");
      qc.invalidateQueries({ queryKey: ["media"] });
      qc.invalidateQueries({ queryKey: ["ai-history"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  useEffect(() => {
    if (generate.data?.caption) setCaptionDraft(generate.data.caption);
  }, [generate.data?.caption]);

  const saveCaption = useMutation({
    mutationFn: async (caption: string) => {
      const { error } = await supabase.from("posts").insert({ body: caption, product_id: productId, source: "ia" });
      if (error) throw error;
    },
    onSuccess: () => toast.success("Texto salvo para reutilizar"),
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="space-y-4">
      <Card><CardContent className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Produto" htmlFor="creative-product">
          <select id="creative-product" className={selectClass} value={productId} disabled={!!fixedProductId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Selecione...</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Nicho do público" htmlFor="creative-niche"><select id="creative-niche" className={selectClass} value={niche} onChange={(e) => setNiche(e.target.value)}><option value="">Usar nicho do produto</option>{niches.map((n) => <option key={n.id} value={n.name}>{n.name}</option>)}</select></Field>
        <Field label="Tema visual" htmlFor="creative-theme">
          <select id="creative-theme" className={selectClass} value={themeId} onChange={(e) => setThemeId(e.target.value)}>
            <option value="auto">Automático pelo nicho ({autoTheme.label})</option>
            {CREATIVE_THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="Tom do anúncio" htmlFor="creative-tone"><select id="creative-tone" className={selectClass} value={tone} onChange={(e) => setTone(e.target.value)}><option value="informativo">Informativo</option><option value="descontraído">Descontraído</option><option value="premium">Premium</option><option value="urgente, mas honesto">Urgente, mas honesto</option></select></Field>
        <div className="flex min-w-0 items-center gap-2 rounded-md border px-3 py-2 text-xs text-muted-foreground sm:col-span-2">
          <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
            <span className="h-3.5 w-3.5 rounded-full border" style={{ backgroundColor: activeTheme.swatch[0] }} />
            <span className="h-3.5 w-3.5 rounded-full border" style={{ backgroundColor: activeTheme.swatch[1] }} />
          </span>
          <span className="min-w-0 flex-1 truncate">{activeTheme.label}: {activeTheme.description}</span>
        </div>
        <div className="flex items-end sm:col-span-2"><Button className="w-full" disabled={!productId || !product?.image_url || generate.isPending} onClick={() => generate.mutate()}>{generate.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />}{generate.data ? "Gerar nova versão 16:9 4K" : "Gerar criativo 16:9 4K + legenda"}</Button></div>
      </CardContent></Card>
      {productId && product && !product.image_url && <p className="rounded-md border p-3 text-sm text-muted-foreground">Este produto precisa de uma imagem principal. Edite o produto e adicione a foto antes de gerar o criativo.</p>}
      {!products.length && <p className="text-sm text-muted-foreground">Cadastre um produto com foto para criar um anúncio.</p>}
      {generate.isPending && <Loading text={`A IA está montando o criativo hiper-realista 16:9 em 4K (${activeTheme.label}) com CTA, valor e destaques...`} />}
      {generate.data && !generate.isPending && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="overflow-hidden"><img src={generate.data.imageUrl} alt={`Criativo para ${product?.name ?? "produto"}`} className="h-auto w-full" /><CardContent className="p-3"><p className="text-xs text-muted-foreground">16:9 Hiper-realista · {generate.data.dimensions} · {generate.data.themeLabel} · salvo na Biblioteca de mídia</p></CardContent></Card>
          <Card><CardContent className="flex h-full min-w-0 flex-col gap-3 p-4">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Destaques no criativo</p>
              <p className="font-semibold">{generate.data.headline} · <span className="text-accent">{generate.data.cta}</span></p>
              {generate.data.priceText && <p className="text-xs font-medium text-emerald-400">{generate.data.priceText}</p>}
              {generate.data.highlights.length > 0 && (
                <p className="text-xs text-muted-foreground">{generate.data.highlights.join(" · ")}</p>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Legenda curta (CTA + link + tags)</p>
              <AssistTextarea aria-label="Legenda do criativo" rows={5} value={captionDraft} onChange={(e) => setCaptionDraft(e.target.value)} onValueChange={setCaptionDraft} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(captionDraft); toast.success("Texto copiado"); }}><Copy />Copiar texto</Button>
              <Button size="sm" variant="outline" asChild><a href={generate.data.imageUrl} download="criativo-16x9-4k.jpg" target="_blank" rel="noreferrer"><Download />Baixar 4K</a></Button>
              <Button size="sm" variant="secondary" disabled={saveCaption.isPending || !captionDraft.trim()} onClick={() => saveCaption.mutate(captionDraft)}><Save />Salvar legenda</Button>
            </div>
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
