import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/common/form-fields";
import { AssistInput, AssistTextarea } from "@/components/common/text-assist";
import { importFromMercadoLivre, type ImportedProduct } from "@/lib/ai.functions";
import { useNiches, computeDiscount, toNumber, errMsg } from "@/lib/data";

export function MlImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const fn = useServerFn(importFromMercadoLivre);
  const { data: niches = [] } = useNiches();
  const [link, setLink] = useState("");
  const [draft, setDraft] = useState<ImportedProduct | null>(null);
  const [imgs, setImgs] = useState<string[]>([]);

  const run = useMutation({
    mutationFn: () => fn({ data: { url: link.trim() } }),
    onSuccess: (d) => { setDraft(d); setImgs(d.images.slice(0, 5)); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      const o = draft.original_price, p = draft.promo_price;
      const nicheId = niches.find((n) => n.name.toLowerCase() === draft.suggested_niche.toLowerCase())?.id ?? null;
      const { data: prod, error } = await supabase.from("products").insert({
        name: draft.name, description: draft.description, features: draft.features.join("\n"), category: draft.category || null,
        original_price: o ?? p, promo_price: o != null ? p : null, discount_percent: computeDiscount(o, p),
        product_url: draft.product_url, affiliate_url: link.trim(), image_url: imgs[0] ?? null, niche_id: nicheId,
        notes: "Importado do Mercado Livre com IA. Confira preços antes de divulgar.",
      }).select("id").single();
      if (error) throw error;
      if (imgs.length > 1) {
        const { error: e2 } = await supabase.from("media").insert(imgs.slice(1).map((u, i) => ({ name: `${draft.name} — foto ${i + 2}`, storage_path: u, mime_type: "image/jpeg", category: "Foto de produto", product_id: prod.id, tags: ["mercado-livre"] })));
        if (e2) throw e2;
      }
    },
    onSuccess: () => { toast.success("Produto importado"); for (const k of ["products", "media", "dashboard"]) qc.invalidateQueries({ queryKey: [k] }); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const set = <K extends keyof ImportedProduct>(k: K, v: ImportedProduct[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar do Mercado Livre</DialogTitle>
          <DialogDescription>Cole o link de afiliado ou do produto. A IA lê a página, busca as fotos e melhora a descrição. Revise antes de salvar.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input aria-label="Link do Mercado Livre" placeholder="https://mercadolivre.com/sec/..." value={link} onChange={(e) => setLink(e.target.value)} />
          <Button onClick={() => run.mutate()} disabled={!link.trim() || run.isPending}>{run.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Buscar</Button>
        </div>
        {run.isPending && <p className="text-sm text-muted-foreground">Lendo a página e preparando o produto... isso pode levar até 1 minuto.</p>}
        {draft && draft.images.length === 0 && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">Nenhuma foto foi encontrada nesta leitura. Tente buscar novamente antes de salvar o produto.</p>
        )}
        {draft && (
          <div className="grid gap-4 sm:grid-cols-2">
            {draft.images.length > 0 && (
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium">Fotos ({imgs.length} selecionadas — a primeira vira a imagem principal)</p>
                <div className="flex gap-2 overflow-x-auto">
                  {draft.images.map((u) => (
                    <label key={u} className="relative shrink-0 cursor-pointer">
                      <img src={u} alt="" className={`h-24 w-24 rounded-md object-cover ${imgs.includes(u) ? "ring-2 ring-primary" : "opacity-50"}`} />
                      <Checkbox className="absolute left-1 top-1 bg-background" checked={imgs.includes(u)} onCheckedChange={(v) => setImgs(v ? [...imgs, u] : imgs.filter((x) => x !== u))} aria-label="Usar foto" />
                    </label>
                  ))}
                </div>
              </div>
            )}
            <Field label="Nome" htmlFor="ml-name" className="sm:col-span-2"><AssistInput id="ml-name" value={draft.name} onChange={(e) => set("name", e.target.value)} onValueChange={(v) => set("name", v)} /></Field>
            <Field label="Descrição" htmlFor="ml-desc" className="sm:col-span-2"><AssistTextarea id="ml-desc" rows={4} value={draft.description} onChange={(e) => set("description", e.target.value)} onValueChange={(v) => set("description", v)} /></Field>
            <Field label="Características (uma por linha)" htmlFor="ml-feat" className="sm:col-span-2"><AssistTextarea id="ml-feat" rows={4} value={draft.features.join("\n")} onChange={(e) => set("features", e.target.value.split("\n"))} onValueChange={(v) => set("features", v.split("\n"))} /></Field>
            <Field label="Preço original (R$)" htmlFor="ml-o"><Input id="ml-o" inputMode="decimal" value={draft.original_price ?? ""} onChange={(e) => set("original_price", toNumber(e.target.value))} /></Field>
            <Field label="Preço promocional (R$)" htmlFor="ml-p"><Input id="ml-p" inputMode="decimal" value={draft.promo_price ?? ""} onChange={(e) => set("promo_price", toNumber(e.target.value))} /></Field>
            <Field label="Categoria" htmlFor="ml-cat"><Input id="ml-cat" value={draft.category} onChange={(e) => set("category", e.target.value)} /></Field>
            <Field label="Nicho sugerido" htmlFor="ml-niche"><Input id="ml-niche" value={draft.suggested_niche} onChange={(e) => set("suggested_niche", e.target.value)} /></Field>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!draft || !draft.name.trim() || save.isPending} onClick={() => save.mutate()}>Salvar produto</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
