import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, Search, Sparkles, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, selectClass } from "@/components/common/form-fields";
import { errMsg } from "@/lib/data";
import { MARKETPLACE_LIST, getMarketplaceInfo } from "@/lib/marketplace";
import {
  DISCOVERY_MODE_LABELS,
  type DiscoveredMarketplaceProduct,
  type DiscoveryMode,
  type MarketplaceFilter,
} from "@/lib/marketplace-discovery";
import { discoverMarketplaceProducts } from "@/lib/marketplace-discovery.functions";

export function MarketplaceDiscoveryDialog({
  onClose,
  onImportUrl,
}: {
  onClose: () => void;
  onImportUrl: (url: string) => void;
}) {
  const fn = useServerFn(discoverMarketplaceProducts);
  const [marketplace, setMarketplace] = useState<MarketplaceFilter>("all");
  const [mode, setMode] = useState<DiscoveryMode>("mais_vendidos");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<DiscoveredMarketplaceProduct[]>([]);
  const [searched, setSearched] = useState(false);

  const search = useMutation({
    mutationFn: () => fn({ data: { marketplace, mode, query } }),
    onSuccess: (res) => {
      setItems(res.items);
      setSearched(true);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-accent" />
            Buscar produtos em alta nos marketplaces
          </DialogTitle>
          <DialogDescription>
            Pesquise produtos públicos em destaque (mais virais, mais vendidos, mais curtidos ou ofertas). Abra na loja para gerar seu link de afiliado ou importe direto para editar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Marketplace" htmlFor="md-store" className="min-w-0">
            <select
              id="md-store"
              className={selectClass}
              value={marketplace}
              onChange={(e) => setMarketplace(e.target.value as MarketplaceFilter)}
            >
              <option value="all">Todas as lojas (ML, AliExpress, Shopee, TikTok, Temu)</option>
              {MARKETPLACE_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Critério" htmlFor="md-mode" className="min-w-0" hint={DISCOVERY_MODE_LABELS[mode].hint}>
            <select
              id="md-mode"
              className={selectClass}
              value={mode}
              onChange={(e) => setMode(e.target.value as DiscoveryMode)}
            >
              {(Object.entries(DISCOVERY_MODE_LABELS) as [DiscoveryMode, (typeof DISCOVERY_MODE_LABELS)[DiscoveryMode]][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field
            label="Produto, nicho ou palavra-chave (opcional)"
            htmlFor="md-query"
            className="min-w-0 sm:col-span-2"
          >
            <Input
              id="md-query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex.: fone bluetooth, air fryer, skincare, creatina..."
            />
          </Field>
        </div>

        <Button className="w-full" disabled={search.isPending} onClick={() => search.mutate()}>
          {search.isPending ? <Loader2 className="animate-spin" /> : <Search />}
          Buscar produtos em alta
        </Button>

        {search.isPending && (
          <p className="text-center text-sm text-muted-foreground">
            Consultando resultados públicos nos marketplaces e filtrando com IA...
          </p>
        )}

        {searched && !search.isPending && items.length === 0 && (
          <div className="rounded-lg border p-4 text-sm">
            <p className="font-medium">Nenhum produto encontrado para essa combinação.</p>
            <p className="mt-1 text-muted-foreground">
              Tente selecionar outra loja (ex.: Mercado Livre ou AliExpress), trocar o critério ou usar um termo mais amplo. Lojas com acesso restrito por app (como TikTok Shop e Temu) podem ter menos resultados públicos indexados.
            </p>
          </div>
        )}

        {items.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">{items.length} produto(s) encontrado(s)</p>
            {items.map((item) => {
              const info = getMarketplaceInfo(item.marketplace);
              return (
                <div key={item.url} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={info?.badgeClass}>
                      {item.marketplaceName}
                    </Badge>
                    {item.priceText && <Badge variant="secondary">{item.priceText}</Badge>}
                  </div>
                  <p className="break-words text-sm font-medium">{item.title}</p>
                  {item.highlight && <p className="line-clamp-2 text-xs text-muted-foreground">{item.highlight}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" asChild>
                      <a href={item.url} target="_blank" rel="noreferrer">
                        <ExternalLink />
                        Abrir na loja
                      </a>
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        onImportUrl(item.url);
                      }}
                    >
                      <Sparkles />
                      Importar produto
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

