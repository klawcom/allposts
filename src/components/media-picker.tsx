import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Film, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { rankMediaForSelection, resolveTaskMedia } from "@/lib/campaign";
import { useMedia } from "@/lib/data";
import { useSignedUrls } from "@/lib/storage";

export type MediaItem = NonNullable<ReturnType<typeof useMedia>["data"]>[number];

export function MediaPicker({
  selected,
  onChange,
  productIds = [],
  campaignId,
  emptyMessage = "Nenhuma arte cadastrada na Biblioteca de mídia ainda.",
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  productIds?: string[];
  campaignId?: string | null;
  emptyMessage?: string;
}) {
  const { data: allMedia = [], isLoading } = useMedia();
  const [showAll, setShowAll] = useState(productIds.length === 0);

  const ranked = useMemo(() => rankMediaForSelection(allMedia, productIds, campaignId), [allMedia, productIds, campaignId]);
  const relevantCount = useMemo(
    () => ranked.filter((m) => (m.product_id && productIds.includes(m.product_id)) || (campaignId && m.campaign_id === campaignId) || m.product_id === null).length,
    [ranked, productIds, campaignId],
  );
  const visible = useMemo(() => {
    if (showAll || productIds.length === 0) return ranked;
    const filtered = ranked.filter(
      (m) => (m.product_id && productIds.includes(m.product_id)) || (campaignId && m.campaign_id === campaignId) || m.product_id === null || selected.includes(m.id),
    );
    return filtered.length > 0 ? filtered : ranked;
  }, [ranked, showAll, productIds, campaignId, selected]);

  const signed = useSignedUrls(visible.map((m) => m.storage_path));

  const toggle = (id: string, checked: boolean) => {
    onChange(checked ? [...new Set([...selected, id])] : selected.filter((x) => x !== id));
  };

  if (isLoading) return <p className="text-xs text-muted-foreground">Carregando artes da biblioteca...</p>;
  if (allMedia.length === 0) {
    return (
      <div className="rounded-md border p-3 text-sm text-muted-foreground">
        <p>{emptyMessage}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild><Link to="/media">Enviar na Biblioteca</Link></Button>
          <Button size="sm" variant="outline" asChild><Link to="/ai">Gerar criativo com IA</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{selected.length} arte(s) selecionada(s)</span>
        <div className="flex items-center gap-2">
          {productIds.length > 0 && relevantCount < allMedia.length && (
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Mostrar apenas relacionadas" : `Ver toda a biblioteca (${allMedia.length})`}
            </Button>
          )}
          {selected.length > 0 && (
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onChange([])}>
              Limpar seleção
            </Button>
          )}
        </div>
      </div>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto rounded-md border p-2 sm:grid-cols-3">
        {visible.map((m) => {
          const isSelected = selected.includes(m.id);
          const url = signed(m.storage_path);
          return (
            <label
              key={m.id}
              className={`min-w-0 cursor-pointer overflow-hidden rounded-lg border text-left transition ${isSelected ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/60"}`}
            >
              <div className="relative aspect-video bg-muted">
                {m.mime_type?.startsWith("video") ? (
                  <div className="flex h-full items-center justify-center"><Film className="h-6 w-6 text-muted-foreground" /></div>
                ) : url ? (
                  <img src={url} alt={m.name} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>
                )}
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={(v) => toggle(m.id, !!v)}
                  aria-label={`Selecionar arte ${m.name}`}
                  className="absolute left-1.5 top-1.5 bg-background"
                />
              </div>
              <div className="min-w-0 space-y-1 p-2">
                <p className="truncate text-xs font-medium">{m.name}</p>
                <div className="flex flex-wrap gap-1">
                  {m.category && <Badge variant="secondary" className="max-w-full truncate text-[10px]">{m.category}</Badge>}
                  {m.products?.name && <Badge variant="outline" className="max-w-full truncate text-[10px]">{m.products.name}</Badge>}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function TaskMediaDialog({
  title,
  productId,
  campaignId,
  campaignSelectedIds,
  initialTaskSelectedIds,
  saving,
  onSave,
  onClose,
}: {
  title: string;
  productId: string | null;
  campaignId: string;
  campaignSelectedIds: string[];
  initialTaskSelectedIds: string[] | null;
  saving?: boolean;
  onSave: (nextSelectedIds: string[] | null) => void;
  onClose: () => void;
}) {
  const { data: allMedia = [] } = useMedia();
  const inheritedIds = useMemo(
    () => resolveTaskMedia({ product_id: productId, selected_media_ids: null }, campaignSelectedIds, allMedia).map((m) => m.id),
    [allMedia, campaignSelectedIds, productId],
  );
  const [mode, setMode] = useState<"inherit" | "custom" | "none">(
    initialTaskSelectedIds === null ? "inherit" : initialTaskSelectedIds.length === 0 ? "none" : "custom",
  );
  const [customIds, setCustomIds] = useState<string[]>(initialTaskSelectedIds ?? inheritedIds);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Artes da publicação</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={mode === "inherit" ? "default" : "outline"} onClick={() => setMode("inherit")}>
            Herdar da campanha ({inheritedIds.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "custom" ? "default" : "outline"}
            onClick={() => {
              if (mode === "inherit" && customIds.length === 0) setCustomIds(inheritedIds);
              setMode("custom");
            }}
          >
            Escolher artes ({customIds.length})
          </Button>
          <Button type="button" size="sm" variant={mode === "none" ? "default" : "outline"} onClick={() => setMode("none")}>
            Sem arte
          </Button>
        </div>
        {mode === "inherit" && (
          <p className="rounded-md border p-3 text-sm text-muted-foreground">
            Esta publicação usará automaticamente as artes selecionadas na campanha para este produto ({inheritedIds.length} selecionada(s)).
          </p>
        )}
        {mode === "none" && (
          <p className="rounded-md border p-3 text-sm text-muted-foreground">
            Nenhuma arte será exibida para esta publicação específica (substitui a seleção da campanha).
          </p>
        )}
        {mode === "custom" && (
          <MediaPicker
            selected={customIds}
            onChange={setCustomIds}
            productIds={productId ? [productId] : []}
            campaignId={campaignId}
          />
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => onSave(mode === "inherit" ? null : mode === "none" ? [] : customIds)}
          >
            {saving ? "Salvando..." : "Salvar artes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
