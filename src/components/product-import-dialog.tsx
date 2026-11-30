import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/common/form-fields";
import { AssistInput, AssistTextarea } from "@/components/common/text-assist";
import { importProductFromUrl, type ImportedProduct } from "@/lib/ai.functions";
import { useNiches, computeDiscount, toNumber, errMsg } from "@/lib/data";
import { MARKETPLACE_LIST, detectMarketplaceFromUrl, getMarketplaceInfo } from "@/lib/marketplace";

export function ProductImportDialog({ onClose, initialUrl = "" }: { onClose: () => void; initialUrl?: string }) {
  const qc = useQueryClient();
  const fn = useServerFn(importProductFromUrl);
  const { data: niches = [] } = useNiches();
  const [link, setLink] = useState(initialUrl);
  const [affiliateLink, setAffiliateLink] = useState(initialUrl);
  const [draft, setDraft] = useState<ImportedProduct | null>(null);
  const [imgs, setImgs] = useState<string[]>([]);

  const detectedStore = getMarketplaceInfo(detectMarketplaceFromUrl(link));

  const run = useMutation({
    mutationFn: () => fn({ data: { url: link.trim() } }),
    onSuccess: (d) => {
      setDraft(d);
      setImgs(d.images.slice(0, 5));
      setAffiliateLink(link.trim());
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      const cleanAff = affiliateLink.trim();
      if (cleanAff && !/^https?:\/\//.test(cleanAff)) throw new Error("O link de afiliado precisa começar com http:// ou https://");
      const o = draft.original_price;
      const p = draft.promo_price;
      const nicheId = niches.find((n) => n.name.toLowerCase() === draft.suggested_niche.toLowerCase())?.id ?? null;
      const store = getMarketplaceInfo(draft.marketplace);
      const storeName = store?.name ?? draft.marketplace_name;
      const storeTag = store?.shortTag ?? "afiliado";
      const { data: prod, error } = await supabase
        .from("products")
        .insert({
          name: draft.name,
          description: draft.description,
          features: draft.features.join("\n"),
          category: draft.category || null,
          original_price: o ?? p,
          promo_price: o != null ? p : null,
          discount_percent: computeDiscount(o, p),
          product_url: draft.product_url,
          affiliate_url: cleanAff || link.trim(),
          image_url: imgs[0] ?? null,
          niche_id: nicheId,
          notes: `Importado (${storeName}) com IA. Confira preços antes de divulgar.`,
        })
        .select("id")
        .single();
      if (error) throw error;
      if (imgs.length > 1) {
        const { error: e2 } = await supabase.from("media").insert(
          imgs.slice(1).map((u, i) => ({
            name: `${draft.name} — foto ${i + 2}`,
            storage_path: u,
            mime_type: "image/jpeg",
            category: "Foto de produto",
            product_id: prod.id,
            tags: [storeTag],
          })),
        );
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      toast.success("Produto importado");
      for (const k of ["products", "media", "dashboard"]) qc.invalidateQueries({ queryKey: [k] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const set = <K extends keyof ImportedProduct>(k: K, v: ImportedProduct[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar produto por link</DialogTitle>
          <DialogDescription>
            Cole o link de afiliado ou do produto. A IA lê a página, busca as fotos e melhora a descrição. Revise antes de salvar.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5">
          {MARKETPLACE_LIST.map((m) => (
            <Badge
              key={m.id}
              variant={detectedStore?.id === m.id ? "default" : "outline"}
              className={detectedStore?.id === m.id ? m.badgeClass : "text-muted-foreground"}
            >
              {m.name}
            </Badge>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="Link do produto ou afiliado"
            placeholder="https://mercadolivre.com/sec/... ou https://s.click.aliexpress.com/..."
            value={link}
            onChange={(e) => setLink(e.target.value)}
            className="min-w-0"
          />
          <Button onClick={() => run.mutate()} disabled={!link.trim() || run.isPending}>
            {run.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Buscar
          </Button>
        </div>
        {run.isPending && (
          <p className="text-sm text-muted-foreground">
            Lendo a página{detectedStore ? ` (${detectedStore.name})` : ""} e preparando o produto... isso pode levar até 1 minuto.
          </p>
        )}
        {draft?.warning && (
          <p role="status" className="rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
            {draft.warning}
          </p>
        )}
        {draft && draft.images.length === 0 && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            Nenhuma foto foi encontrada nesta leitura. Tente buscar novamente ou adicione a foto depois ao editar o produto.
          </p>
        )}
        {draft && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center gap-2 sm:col-span-2">
              <span className="text-xs text-muted-foreground">Loja detectada:</span>
              <Badge variant="outline" className={getMarketplaceInfo(draft.marketplace)?.badgeClass}>
                {draft.marketplace_name}
              </Badge>
            </div>
            {draft.images.length > 0 && (
              <div className="min-w-0 sm:col-span-2">
                <p className="mb-2 text-sm font-medium">Fotos ({imgs.length} selecionadas — a primeira vira a imagem principal)</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {draft.images.map((u) => (
                    <label key={u} className="relative shrink-0 cursor-pointer">
                      <img src={u} alt="" className={`h-24 w-24 rounded-md object-cover ${imgs.includes(u) ? "ring-2 ring-primary" : "opacity-50"}`} />
                      <Checkbox
                        className="absolute left-1 top-1 bg-background"
                        checked={imgs.includes(u)}
                        onCheckedChange={(v) => setImgs(v ? [...imgs, u] : imgs.filter((x) => x !== u))}
                        aria-label="Usar foto"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
            <Field label="Nome" htmlFor="imp-name" className="min-w-0 sm:col-span-2">
              <AssistInput id="imp-name" value={draft.name} onChange={(e) => set("name", e.target.value)} onValueChange={(v) => set("name", v)} />
            </Field>
            <Field label="Descrição" htmlFor="imp-desc" className="min-w-0 sm:col-span-2">
              <AssistTextarea id="imp-desc" rows={4} value={draft.description} onChange={(e) => set("description", e.target.value)} onValueChange={(v) => set("description", v)} />
            </Field>
            <Field label="Características (uma por linha)" htmlFor="imp-feat" className="min-w-0 sm:col-span-2">
              <AssistTextarea
                id="imp-feat"
                rows={4}
                value={draft.features.join("\n")}
                onChange={(e) => set("features", e.target.value.split("\n"))}
                onValueChange={(v) => set("features", v.split("\n"))}
              />
            </Field>
            <Field label="Preço original (R$)" htmlFor="imp-o" className="min-w-0">
              <Input id="imp-o" inputMode="decimal" value={draft.original_price ?? ""} onChange={(e) => set("original_price", toNumber(e.target.value))} />
            </Field>
            <Field label="Preço promocional (R$)" htmlFor="imp-p" className="min-w-0">
              <Input id="imp-p" inputMode="decimal" value={draft.promo_price ?? ""} onChange={(e) => set("promo_price", toNumber(e.target.value))} />
            </Field>
            <Field label="Categoria" htmlFor="imp-cat" className="min-w-0">
              <Input id="imp-cat" value={draft.category} onChange={(e) => set("category", e.target.value)} />
            </Field>
            <Field label="Nicho sugerido" htmlFor="imp-niche" className="min-w-0">
              <Input id="imp-niche" value={draft.suggested_niche} onChange={(e) => set("suggested_niche", e.target.value)} />
            </Field>
            <Field label="Link de afiliado (para divulgação)" htmlFor="imp-aff" className="min-w-0 sm:col-span-2" hint="Se importou usando o link público da loja, cole aqui o seu link de afiliado gerado na plataforma.">
              <Input id="imp-aff" type="url" value={affiliateLink} onChange={(e) => setAffiliateLink(e.target.value)} placeholder="https://..." />
            </Field>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!draft || !draft.name.trim() || save.isPending} onClick={() => save.mutate()}>
            Salvar produto
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

