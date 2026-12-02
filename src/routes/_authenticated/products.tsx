import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Link2, Package, Pencil, Plus, Search, Trash2, Copy, Sparkles, ImagePlus, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, EmptyState, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { AssistInput, AssistTextarea } from "@/components/common/text-assist";
import { useNiches, useProducts, toNumber, toText, computeDiscount, errMsg } from "@/lib/data";
import { PRODUCT_STATUS, label } from "@/lib/constants";
import { formatBRL, formatDate } from "@/lib/format";
import { ProductImportDialog } from "@/components/product-import-dialog";
import { MarketplaceDiscoveryDialog } from "@/components/marketplace-discovery-dialog";
import { CreativeStudio } from "@/components/creative-studio";
import { uploadToMedia, useSignedUrls, validateUpload } from "@/lib/storage";
import { MARKETPLACE_LIST, detectProductMarketplace, getMarketplaceInfo } from "@/lib/marketplace";

export const Route = createFileRoute("/_authenticated/products")({
  staticData: { sitemap: false },
  head: () => pageHead("Produtos — ALL POSTS", "Produtos de afiliados (Mercado Livre, AliExpress, Shopee, TikTok Shop e Temu)."),
  component: ProductsPage,
});

type Product = Tables<"products"> & { niches: { name: string } | null };

function ProductsPage() {
  const { data: products, isLoading, error } = useProducts();
  const { data: niches = [] } = useNiches();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [niche, setNiche] = useState("");
  const [status, setStatus] = useState("");
  const [store, setStore] = useState("");
  const [editing, setEditing] = useState<Product | null | "new">(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importInitialUrl, setImportInitialUrl] = useState("");
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [creativeId, setCreativeId] = useState("");
  const imgUrl = useSignedUrls((products ?? []).map((p) => p.image_url));

  const filtered = useMemo(
    () =>
      (products ?? []).filter((p) => {
        const market = detectProductMarketplace(p);
        const matchesStore = !store || (store === "other" ? market === null : market === store);
        return (
          matchesStore &&
          (!q || `${p.name} ${p.category ?? ""} ${p.description ?? ""}`.toLowerCase().includes(q.toLowerCase())) &&
          (!niche || p.niche_id === niche) &&
          (!status || p.status === status)
        );
      }),
    [products, q, niche, status, store],
  );

  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("products").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Produto excluído"); qc.invalidateQueries({ queryKey: ["products"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Produtos" description="Cadastre e organize ofertas de afiliados (Mercado Livre, AliExpress, Shopee, TikTok Shop e Temu)."
        actions={<>
          <Button variant="outline" onClick={() => setDiscoverOpen(true)}><TrendingUp />Produtos em alta</Button>
          <Button variant="outline" onClick={() => { setImportInitialUrl(""); setImportOpen(true); }}><Sparkles />Importar por link</Button>
          <Button onClick={() => setEditing("new")}><Plus />Novo produto</Button>
        </>} />
      <Tabs defaultValue="cards">
        <TabsList><TabsTrigger value="cards">Produtos</TabsTrigger><TabsTrigger value="links">Links de afiliado</TabsTrigger></TabsList>
        <div className="my-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px_170px_150px]">
          <div className="relative min-w-0"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Pesquisar produtos" placeholder="Pesquisar por nome, categoria..." className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select aria-label="Filtrar por loja" className={selectClass} value={store} onChange={(e) => setStore(e.target.value)}>
            <option value="">Todas as lojas</option>
            {MARKETPLACE_LIST.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            <option value="other">Outras / Manual</option>
          </select>
          <select aria-label="Filtrar por nicho" className={selectClass} value={niche} onChange={(e) => setNiche(e.target.value)}>
            <option value="">Todos os nichos</option>{niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
          <select aria-label="Filtrar por status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos os status</option>{Object.entries(PRODUCT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : filtered.length === 0 ? (
          <EmptyState icon={Package} title={products?.length ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"}
            description={products?.length ? "Ajuste a pesquisa ou os filtros." : "Importe por link ou cadastre seu primeiro produto de afiliado."}
            action={!products?.length && <Button onClick={() => setEditing("new")}><Plus />Novo produto</Button>} />
        ) : (
          <>
            <TabsContent value="cards">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filtered.map((p) => {
                  const market = getMarketplaceInfo(detectProductMarketplace(p));
                  return (
                  <Card key={p.id} className="min-w-0 overflow-hidden">
                    <div className="aspect-square bg-muted">
                      {imgUrl(p.image_url) ? <img src={imgUrl(p.image_url)} alt={p.name} loading="lazy" className="h-full w-full object-cover" /> :
                        <div className="flex h-full items-center justify-center text-muted-foreground"><Package className="h-10 w-10" /></div>}
                    </div>
                    <CardContent className="space-y-2 p-4">
                      <div className="flex flex-wrap gap-1">
                        {market && <Badge variant="outline" className={market.badgeClass}>{market.name}</Badge>}
                        {p.niches?.name && <Badge variant="secondary">{p.niches.name}</Badge>}
                        {p.category && <Badge variant="outline">{p.category}</Badge>}
                        {p.status !== "ativo" && <Badge variant="destructive">{label(PRODUCT_STATUS, p.status)}</Badge>}
                      </div>
                      <p className="line-clamp-2 font-medium">{p.name}</p>
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-accent">{formatBRL(p.promo_price ?? p.original_price)}</span>
                        {p.promo_price != null && p.original_price != null && <span className="text-xs text-muted-foreground line-through">{formatBRL(p.original_price)}</span>}
                        {p.discount_percent != null && <Badge className="ml-auto">-{p.discount_percent}%</Badge>}
                      </div>
                      <div className="flex gap-1 pt-1">
                        <Button size="sm" variant="outline" onClick={() => setEditing(p)}><Pencil />Editar</Button>
                        <Button size="sm" variant="secondary" onClick={() => setCreativeId(p.id)}><ImagePlus />Criativo</Button>
                        {p.product_url && <Button size="icon" variant="ghost" asChild aria-label="Abrir produto"><a href={p.product_url} target="_blank" rel="noreferrer"><ExternalLink /></a></Button>}
                        <ConfirmAction title="Excluir produto?" description={`"${p.name}" será removido permanentemente.`} onConfirm={() => del.mutate(p.id)}
                          trigger={<Button size="icon" variant="ghost" aria-label="Excluir produto" className="ml-auto text-destructive"><Trash2 /></Button>} />
                      </div>
                    </CardContent>
                  </Card>
                  );
                })}
              </div>
            </TabsContent>
            <TabsContent value="links">
              <div className="divide-y rounded-xl border">
                {filtered.map((p) => {
                  const market = getMarketplaceInfo(detectProductMarketplace(p));
                  return (
                  <div key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        {market && <Badge variant="outline" className={`shrink-0 text-[10px] ${market.badgeClass}`}>{market.name}</Badge>}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{p.affiliate_url ?? "Sem link de afiliado"}</p>
                    </div>
                    <div className="flex gap-1">
                      {p.affiliate_url && <>
                        <Button size="icon" variant="ghost" aria-label="Copiar link de afiliado" onClick={async () => { await navigator.clipboard.writeText(p.affiliate_url ?? ""); toast.success("Link copiado"); }}><Copy /></Button>
                        <Button size="icon" variant="ghost" asChild aria-label="Abrir link de afiliado"><a href={p.affiliate_url} target="_blank" rel="noreferrer"><Link2 /></a></Button>
                      </>}
                      <Button size="icon" variant="ghost" aria-label="Editar produto" onClick={() => setEditing(p)}><Pencil /></Button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </TabsContent>
          </>
        )}
      </Tabs>
      {discoverOpen && (
        <MarketplaceDiscoveryDialog
          onClose={() => setDiscoverOpen(false)}
          onImportUrl={(url) => {
            setDiscoverOpen(false);
            setImportInitialUrl(url);
            setImportOpen(true);
          }}
        />
      )}
      {importOpen && (
        <ProductImportDialog
          key={importInitialUrl || "manual"}
          initialUrl={importInitialUrl}
          onClose={() => {
            setImportOpen(false);
            setImportInitialUrl("");
          }}
        />
      )}
      {creativeId && <Dialog open onOpenChange={(open) => !open && setCreativeId("")}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>Criativo 16:9 4K para Facebook</DialogTitle></DialogHeader><CreativeStudio key={creativeId} fixedProductId={creativeId} /></DialogContent></Dialog>}
      {editing && <ProductDialog product={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ProductDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: niches = [] } = useNiches();
  const [file, setFile] = useState<File | null>(null);
  const [original, setOriginal] = useState(product?.original_price?.toString() ?? "");
  const [promo, setPromo] = useState(product?.promo_price?.toString() ?? "");
  const discount = computeDiscount(toNumber(original), toNumber(promo));

  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const name = toText(form.get("name"));
      if (!name) throw new Error("Informe o nome do produto");
      for (const k of ["product_url", "affiliate_url"]) {
        const v = toText(form.get(k));
        if (v && !/^https?:\/\//.test(v)) throw new Error("Os links precisam começar com http:// ou https://");
      }
      const o = toNumber(form.get("original_price")); const pr = toNumber(form.get("promo_price"));
      if (o != null && pr != null && pr > o) throw new Error("O preço promocional não pode ser maior que o original");
      let image_url = product?.image_url ?? null;
      if (file) image_url = await uploadToMedia(file, "products");
      const row = {
        name, description: toText(form.get("description")), original_price: o, promo_price: pr,
        discount_percent: computeDiscount(o, pr), product_url: toText(form.get("product_url")), affiliate_url: toText(form.get("affiliate_url")),
        category: toText(form.get("category")), niche_id: toText(form.get("niche_id")), features: toText(form.get("features")),
        notes: toText(form.get("notes")), status: String(form.get("status") ?? "ativo"), image_url,
      };
      const { error } = product ? await supabase.from("products").update(row).eq("id", product.id) : await supabase.from("products").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { toast.success(product ? "Produto atualizado" : "Produto cadastrado"); qc.invalidateQueries({ queryKey: ["products"] }); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{product ? "Editar produto" : "Novo produto"}</DialogTitle></DialogHeader>
        <form id="product-form" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do produto *" htmlFor="name" className="sm:col-span-2"><AssistInput id="name" name="name" defaultValue={product?.name} required maxLength={200} /></Field>
          <Field label="Descrição" htmlFor="description" className="sm:col-span-2"><AssistTextarea id="description" name="description" defaultValue={product?.description ?? ""} rows={3} /></Field>
          <Field label="Preço original (R$)" htmlFor="original_price"><Input id="original_price" name="original_price" inputMode="decimal" value={original} onChange={(e) => setOriginal(e.target.value)} /></Field>
          <Field label="Preço promocional (R$)" htmlFor="promo_price" hint={discount != null ? `Desconto calculado: ${discount}%` : undefined}><Input id="promo_price" name="promo_price" inputMode="decimal" value={promo} onChange={(e) => setPromo(e.target.value)} /></Field>
          <Field label="URL do produto" htmlFor="product_url"><Input id="product_url" name="product_url" type="url" defaultValue={product?.product_url ?? ""} placeholder="https://..." /></Field>
          <Field label="Link de afiliado" htmlFor="affiliate_url"><Input id="affiliate_url" name="affiliate_url" type="url" defaultValue={product?.affiliate_url ?? ""} /></Field>
          <Field label="Categoria" htmlFor="category"><Input id="category" name="category" defaultValue={product?.category ?? ""} /></Field>
          <Field label="Nicho" htmlFor="niche_id">
            <select id="niche_id" name="niche_id" className={selectClass} defaultValue={product?.niche_id ?? ""}>
              <option value="">Sem nicho</option>{niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </Field>
          <Field label="Características e benefícios" htmlFor="features" className="sm:col-span-2" hint="Um item por linha. A IA usa apenas estas informações."><AssistTextarea id="features" name="features" defaultValue={product?.features ?? ""} rows={3} /></Field>
          <Field label="Imagem principal" htmlFor="image" hint="JPG, PNG ou WebP até 50 MB">
            <Input id="image" type="file" accept="image/*" onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              const err = f && validateUpload(f);
              if (err) { toast.error(err); e.target.value = ""; return; }
              setFile(f);
            }} />
          </Field>
          <Field label="Status" htmlFor="status">
            <select id="status" name="status" className={selectClass} defaultValue={product?.status ?? "ativo"}>
              {Object.entries(PRODUCT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Observações" htmlFor="notes" className="sm:col-span-2"><AssistTextarea id="notes" name="notes" defaultValue={product?.notes ?? ""} rows={2} /></Field>
          {product && <p className="text-xs text-muted-foreground sm:col-span-2">Cadastrado em {formatDate(product.created_at)}</p>}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="product-form" disabled={save.isPending}>{save.isPending ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
