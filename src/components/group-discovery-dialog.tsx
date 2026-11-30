import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, Search, ShieldAlert, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, selectClass } from "@/components/common/form-fields";
import { useGroups, useNiches, errMsg } from "@/lib/data";
import { discoverFacebookGroups } from "@/lib/group-discovery.functions";
import { normalizeFacebookGroupUrl, type DiscoveredGroup } from "@/lib/group-discovery";

type EditableDiscovery = DiscoveredGroup & {
  editedName: string;
  editedNicheId: string;
};

export function GroupDiscoveryDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const searchFn = useServerFn(discoverFacebookGroups);
  const { data: niches = [] } = useNiches();
  const { data: existing = [] } = useGroups();
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [keywords, setKeywords] = useState("");
  const [results, setResults] = useState<EditableDiscovery[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [searched, setSearched] = useState(false);
  const existingUrls = new Set(existing.map((g) => (g.url ? normalizeFacebookGroupUrl(g.url) : null)).filter(Boolean));

  const search = useMutation({
    mutationFn: () => searchFn({ data: { niche, city, state, keywords } }),
    onSuccess: (data) => {
      const searchedNicheId = niches.find((n) => n.name === niche)?.id ?? "";
      const mapped = data.groups.map((g) => ({
        ...g,
        editedName: g.name,
        editedNicheId: g.suggestedNicheId ?? searchedNicheId,
      }));
      setResults(mapped);
      setSelected(mapped.filter((g) => g.publicEvidence && !existingUrls.has(g.url)).map((g) => g.url));
      setConfirmed([]);
      setSearched(true);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const updateRow = (url: string, patch: Partial<Pick<EditableDiscovery, "editedName" | "editedNicheId">>) => {
    setResults((prev) => prev.map((r) => (r.url === url ? { ...r, ...patch } : r)));
  };

  const save = useMutation({
    mutationFn: async () => {
      const nicheMap = new Map(niches.map((n) => [n.id, n.name]));
      const rows = results
        .filter((g) => selected.includes(g.url) && !existingUrls.has(g.url))
        .map((g) => {
          const nicheId = g.editedNicheId || null;
          return {
            name: g.editedName.trim() || g.name,
            url: g.url,
            description: g.description || null,
            niche_id: nicheId,
            category: (nicheId ? nicheMap.get(nicheId) : null) ?? niche,
            notes: `Encontrado pela busca pública${city ? ` · ${city}` : ""}${state ? `/${state.toUpperCase()}` : ""}. Confirme a visibilidade e as regras antes de divulgar.`,
            rules_verified: false,
            commercial_allowed: false,
            status: "ativo",
          };
        });
      if (!rows.length) throw new Error("Selecione ao menos um grupo novo.");
      const { error } = await supabase.from("groups").insert(rows);
      if (error) throw error;
      return rows.length;
    },
    onSuccess: (count) => {
      toast.success(`${count} grupo(s) salvo(s). Confirme as regras de cada um.`);
      qc.invalidateQueries({ queryKey: ["groups"] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const eligibleToSelect = results.filter((g) => {
    const saved = existingUrls.has(g.url);
    const isPublic = g.publicEvidence || confirmed.includes(g.url);
    return !saved && isPublic;
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Encontrar grupos públicos</DialogTitle>
          <DialogDescription>
            Buscamos em múltiplas consultas públicas e a IA sugere o nicho de cada grupo encontrado (você pode editar antes de salvar). As regras nunca são marcadas como verificadas automaticamente.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nicho *" htmlFor="discover-niche" className="min-w-0">
            <select id="discover-niche" className={selectClass} value={niche} onChange={(e) => setNiche(e.target.value)}>
              <option value="">Selecione...</option>
              {niches.map((n) => (
                <option key={n.id} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Palavras-chave" htmlFor="discover-keywords" className="min-w-0">
            <Input
              id="discover-keywords"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Ex.: ofertas, achadinhos, shopee"
            />
          </Field>
          <Field label="Cidade ou região" htmlFor="discover-city" className="min-w-0">
            <Input id="discover-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ex.: São Paulo" />
          </Field>
          <Field label="UF" htmlFor="discover-state" className="min-w-0">
            <Input
              id="discover-state"
              value={state}
              onChange={(e) => setState(e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 2))}
              placeholder="SP"
              maxLength={2}
            />
          </Field>
        </div>
        <Button className="w-full" disabled={!niche || search.isPending} onClick={() => search.mutate()}>
          {search.isPending ? <Loader2 className="animate-spin" /> : <Search />}Buscar grupos públicos
        </Button>
        {search.isPending && (
          <p className="text-center text-sm text-muted-foreground">
            Executando busca ampliada em fontes públicas e categorizando nichos com IA...
          </p>
        )}
        {searched && !search.isPending && results.length === 0 && (
          <div className="rounded-lg border p-4 text-sm">
            <p className="font-medium">Nenhum grupo relacionado encontrado nesta busca.</p>
            <p className="mt-1 text-muted-foreground">
              Tente outro nicho, deixe cidade/UF vazios ou use menos palavras-chave. Você também pode colar links em Importar grupos.
            </p>
          </div>
        )}
        {results.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{results.length} resultado(s) para revisar</p>
              {eligibleToSelect.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setSelected(
                      selected.length === eligibleToSelect.length ? [] : eligibleToSelect.map((g) => g.url),
                    )
                  }
                >
                  {selected.length === eligibleToSelect.length ? "Desmarcar todos" : "Selecionar confirmados"}
                </Button>
              )}
            </div>
            {results.map((group) => {
              const saved = existingUrls.has(group.url);
              const checked = selected.includes(group.url);
              const isPublic = group.publicEvidence || confirmed.includes(group.url);
              return (
                <div key={group.url} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-lg border p-3">
                  <Checkbox
                    aria-label={`Selecionar ${group.editedName}`}
                    disabled={saved || !isPublic}
                    checked={checked}
                    onCheckedChange={(value) =>
                      setSelected(value ? [...selected, group.url] : selected.filter((url) => url !== group.url))
                    }
                  />
                  <div className="min-w-0 space-y-2">
                    <Input
                      aria-label="Nome do grupo"
                      value={group.editedName}
                      disabled={saved}
                      onChange={(e) => updateRow(group.url, { editedName: e.target.value })}
                      className="h-8 text-sm font-medium"
                    />
                    {group.description && (
                      <p className="line-clamp-2 text-xs text-muted-foreground">{group.description}</p>
                    )}
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <select
                        aria-label={`Nicho de ${group.editedName}`}
                        className={selectClass + " h-8 text-xs"}
                        disabled={saved}
                        value={group.editedNicheId}
                        onChange={(e) => updateRow(group.url, { editedNicheId: e.target.value })}
                      >
                        <option value="">Sem nicho</option>
                        {niches.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                      {group.suggestedNicheName && (
                        <Badge variant="secondary" className="w-fit gap-1 text-[10px]">
                          <Sparkles className="h-3 w-3" />
                          IA: {group.suggestedNicheName}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-primary">
                        {group.publicEvidence
                          ? "Público indicado na busca"
                          : isPublic
                            ? "Público confirmado por você"
                            : "Público a confirmar"}
                        {saved ? " · já cadastrado" : ""}
                      </p>
                      {!group.publicEvidence && !saved && (
                        <Button
                          size="sm"
                          variant="link"
                          className="h-auto px-0 text-xs"
                          onClick={() =>
                            setConfirmed(
                              isPublic ? confirmed.filter((url) => url !== group.url) : [...confirmed, group.url],
                            )
                          }
                        >
                          {isPublic ? "Desfazer confirmação" : "Confirmei que é público"}
                        </Button>
                      )}
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" asChild aria-label={`Abrir ${group.editedName}`}>
                    <a href={group.url} target="_blank" rel="noreferrer">
                      <ExternalLink />
                    </a>
                  </Button>
                </div>
              );
            })}
            <p className="flex gap-2 rounded-md bg-muted p-3 text-xs text-muted-foreground">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Quando a busca não confirmar a visibilidade, abra o grupo no Facebook e use “Confirmei que é público”. Verifique também as regras comerciais.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!selected.length || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Salvando..." : `Salvar selecionados (${selected.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
