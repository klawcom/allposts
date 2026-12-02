import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ExternalLink, Loader2, Pencil, Plus, Search, Sparkles, Trash2, Upload, Users, ShieldCheck, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, EmptyState, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { AssistTextarea } from "@/components/common/text-assist";
import { useFbProfiles, useGroups, useMetaPages, useNiches, toNumber, toText, errMsg } from "@/lib/data";
import { GROUP_STATUS, label } from "@/lib/constants";
import { parseCsv } from "@/lib/csv";
import { GroupDiscoveryDialog } from "@/components/group-discovery-dialog";
import { categorizeGroupNiches } from "@/lib/group-discovery.functions";
import { suggestNicheByKeywords } from "@/lib/group-discovery";
import { parseDestinationLine, safeExternalUrl } from "@/lib/campaign";

export const Route = createFileRoute("/_authenticated/groups")({
  staticData: { sitemap: false },
  head: () => pageHead("Meus grupos — ALL POSTS", "Grupos do Facebook organizados por nicho."),
  component: GroupsPage,
});

type Group = Tables<"groups"> & { niches: { name: string } | null; facebook_profiles: { name: string } | null };

function GroupsPage() {
  const { data: groups, isLoading, error } = useGroups();
  const { data: niches = [] } = useNiches();
  const { data: profiles = [] } = useFbProfiles();
  const meta = useMetaPages();
  const qc = useQueryClient();
  const categorizeFn = useServerFn(categorizeGroupNiches);
  const [q, setQ] = useState(""); const [niche, setNiche] = useState(""); const [profile, setProfile] = useState(""); const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Group | null | "new">(null);
  const [importOpen, setImportOpen] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);

  const filtered = useMemo(() => (groups ?? []).filter((g) =>
    (!q || g.name.toLowerCase().includes(q.toLowerCase())) && (!niche || g.niche_id === niche) &&
    (!profile || g.facebook_profile_id === profile) && (!status || g.status === status)), [groups, q, niche, profile, status]);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["groups"] }); setSelected([]); };
  const syncPages = useMutation({
    mutationFn: async () => {
      const pages = meta.data?.pages ?? [];
      if (!pages.length) throw new Error("Nenhuma Página conectada via Meta Graph API.");
      let added = 0;
      let updated = 0;
      for (const p of pages) {
        const match = (groups ?? []).find(
          (g) => (g.url && (g.url.includes(p.id) || g.url.toLowerCase() === p.link.toLowerCase())) || g.name.trim().toLowerCase() === p.name.trim().toLowerCase(),
        );
        if (match) {
          const { error } = await supabase
            .from("groups")
            .update({
              url: p.link,
              category: "Página do Facebook",
              rules_verified: true,
              commercial_allowed: true,
              notes: match.notes || `Página oficial conectada via Meta Graph API (ID: ${p.id})`,
            })
            .eq("id", match.id);
          if (error) throw error;
          updated++;
        } else {
          const { error } = await supabase.from("groups").insert({
            name: p.name,
            url: p.link,
            category: "Página do Facebook",
            rules_verified: true,
            commercial_allowed: true,
            status: "ativo",
            notes: `Página oficial conectada via Meta Graph API (ID: ${p.id})`,
          });
          if (error) throw error;
          added++;
        }
      }
      return { added, updated };
    },
    onSuccess: ({ added, updated }) => {
      toast.success(`Páginas sincronizadas (${added} nova(s), ${updated} atualizada(s))`);
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const bulk = useMutation({
    mutationFn: async (action: "ativo" | "inativo" | "delete") => {
      const { error } = action === "delete" ? await supabase.from("groups").delete().in("id", selected) : await supabase.from("groups").update({ status: action }).in("id", selected);
      if (error) throw error;
      return action;
    },
    onSuccess: (a) => { toast.success(a === "delete" ? "Grupos excluídos" : "Status atualizado"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const bulkCategorize = useMutation({
    mutationFn: async () => {
      const targets = (groups ?? []).filter((g) => selected.includes(g.id));
      if (!targets.length) throw new Error("Selecione ao menos um grupo.");
      const { suggestions } = await categorizeFn({
        data: {
          groups: targets.map((g) => ({
            key: g.id,
            name: g.name,
            description: g.description ?? undefined,
          })),
        },
      });
      let updated = 0;
      for (const g of targets) {
        const s = suggestions[g.id];
        if (!s?.niche_id) continue;
        const { error } = await supabase
          .from("groups")
          .update({ niche_id: s.niche_id, category: s.niche_name ?? g.category })
          .eq("id", g.id);
        if (error) throw error;
        updated++;
      }
      return updated;
    },
    onSuccess: (count) => {
      toast.success(
        count > 0
          ? `${count} grupo(s) categorizado(s) com IA. Você pode editar qualquer um individualmente.`
          : "Nenhum nicho correspondente encontrado automaticamente.",
      );
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const toggle = useMutation({
    mutationFn: async (g: Group) => { const { error } = await supabase.from("groups").update({ status: g.status === "ativo" ? "inativo" : "ativo" }).eq("id", g.id); if (error) throw error; },
    onSuccess: refresh, onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("groups").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Grupo excluído"); refresh(); }, onError: (e) => toast.error(errMsg(e)),
  });

  const allChecked = filtered.length > 0 && filtered.every((g) => selected.includes(g.id));

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Meus grupos e páginas" description="Cadastrar um grupo não significa ter autorização para divulgar nele. Registre a verificação das regras."
        actions={<>
          {meta.data?.pages && meta.data.pages.length > 0 && (
            <Button variant="secondary" disabled={syncPages.isPending} onClick={() => syncPages.mutate()}>
              {syncPages.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Sincronizar Páginas ({meta.data.pages.length})
            </Button>
          )}
          <Button variant="outline" onClick={() => setDiscoverOpen(true)}><Search />Encontrar grupos</Button>
          <Button variant="outline" onClick={() => setImportOpen(true)}><Upload />Importar grupos</Button>
          <Button onClick={() => setEditing("new")}><Plus />Novo destino</Button>
        </>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_140px]">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Pesquisar grupos" placeholder="Pesquisar por nome..." className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Filtrar por nicho" className={selectClass} value={niche} onChange={(e) => setNiche(e.target.value)}><option value="">Todos os nichos</option>{niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
        <select aria-label="Filtrar por perfil" className={selectClass} value={profile} onChange={(e) => setProfile(e.target.value)}><option value="">Todos os perfis</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Filtrar por status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos os status</option>{Object.entries(GROUP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      {selected.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 p-2 text-sm">
          <span className="px-2">{selected.length} selecionado(s)</span>
          <Button size="sm" variant="outline" onClick={() => bulk.mutate("ativo")}>Ativar</Button>
          <Button size="sm" variant="outline" onClick={() => bulk.mutate("inativo")}>Desativar</Button>
          <Button size="sm" variant="secondary" disabled={bulkCategorize.isPending} onClick={() => bulkCategorize.mutate()}>
            {bulkCategorize.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Categorizar nicho (IA)
          </Button>
          <ConfirmAction title={`Excluir ${selected.length} grupo(s)?`} onConfirm={() => bulk.mutate("delete")} trigger={<Button size="sm" variant="destructive">Excluir</Button>} />
        </div>
      )}
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : filtered.length === 0 ? (
        <EmptyState icon={Users} title={groups?.length ? "Nenhum grupo encontrado" : "Nenhum grupo cadastrado"} description={groups?.length ? "Ajuste os filtros." : "Adicione grupos manualmente ou importe um arquivo CSV."}
          action={!groups?.length && <Button onClick={() => setEditing("new")}><Plus />Novo grupo</Button>} />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="w-10"><Checkbox aria-label="Selecionar todos" checked={allChecked} onCheckedChange={(v) => setSelected(v ? filtered.map((g) => g.id) : [])} /></TableHead>
              <TableHead>Nome</TableHead><TableHead className="hidden md:table-cell">Nicho</TableHead><TableHead className="hidden lg:table-cell">Perfil</TableHead>
              <TableHead className="hidden md:table-cell">Regras</TableHead><TableHead>Ativo</TableHead><TableHead className="text-right">Ações</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {filtered.map((g) => (
                <TableRow key={g.id}>
                  <TableCell><Checkbox aria-label={`Selecionar ${g.name}`} checked={selected.includes(g.id)} onCheckedChange={(v) => setSelected(v ? [...selected, g.id] : selected.filter((s) => s !== g.id))} /></TableCell>
                  <TableCell className="max-w-56">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-medium">{g.name}</p>
                      {g.category === "Página do Facebook" && <Badge variant="secondary" className="text-[10px]">Página</Badge>}
                    </div>
                    {g.member_count != null && <p className="text-xs text-muted-foreground">{g.member_count.toLocaleString("pt-BR")} membros</p>}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{g.niches?.name ?? "—"}</TableCell>
                  <TableCell className="hidden lg:table-cell">{g.facebook_profiles?.name ?? "—"}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {g.rules_verified && g.commercial_allowed ? <Badge className="gap-1"><ShieldCheck className="h-3 w-3" />Divulgação permitida</Badge> :
                      <Badge variant="outline" className="gap-1"><ShieldAlert className="h-3 w-3" />{g.rules_verified ? "Divulgação não permitida" : "Não verificado"}</Badge>}
                  </TableCell>
                  <TableCell><Switch aria-label={`Ativar ${g.name}`} checked={g.status === "ativo"} onCheckedChange={() => toggle.mutate(g)} /></TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {g.url && <Button size="icon" variant="ghost" asChild aria-label="Abrir grupo"><a href={g.url} target="_blank" rel="noreferrer"><ExternalLink /></a></Button>}
                    <Button size="icon" variant="ghost" aria-label="Editar grupo" onClick={() => setEditing(g)}><Pencil /></Button>
                    <ConfirmAction title="Excluir grupo?" description={`"${g.name}" será removido.`} onConfirm={() => del.mutate(g.id)} trigger={<Button size="icon" variant="ghost" aria-label="Excluir grupo" className="text-destructive"><Trash2 /></Button>} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{filtered.length} de {groups?.length ?? 0} grupos · status: {label(GROUP_STATUS, status) === "—" ? "todos" : label(GROUP_STATUS, status)}</p>
      {editing && <GroupDialog group={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} />}
      {discoverOpen && <GroupDiscoveryDialog onClose={() => setDiscoverOpen(false)} />}
    </div>
  );
}

function GroupDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: niches = [] } = useNiches();
  const { data: profiles = [] } = useFbProfiles();
  const [verified, setVerified] = useState(group?.rules_verified ?? false);
  const [commercial, setCommercial] = useState(group?.commercial_allowed ?? false);
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const name = toText(f.get("name")); if (!name) throw new Error("Informe o nome do grupo");
      const url = toText(f.get("url")); if (url && !/^https?:\/\//.test(url)) throw new Error("A URL precisa começar com https://");
      const row = {
        name, url, niche_id: toText(f.get("niche_id")), category: toText(f.get("category")), description: toText(f.get("description")),
        member_count: toNumber(f.get("member_count")), facebook_profile_id: toText(f.get("facebook_profile_id")), rules: toText(f.get("rules")),
        post_frequency: toText(f.get("post_frequency")), recommended_times: toText(f.get("recommended_times")), notes: toText(f.get("notes")),
        status: String(f.get("status") ?? "ativo"), rules_verified: verified, commercial_allowed: commercial,
      };
      const { error } = group ? await supabase.from("groups").update(row).eq("id", group.id) : await supabase.from("groups").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { toast.success(group ? "Grupo atualizado" : "Grupo cadastrado"); qc.invalidateQueries({ queryKey: ["groups"] }); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{group ? "Editar grupo" : "Novo grupo"}</DialogTitle></DialogHeader>
        <form id="group-form" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome *" htmlFor="g-name" className="sm:col-span-2"><Input id="g-name" name="name" defaultValue={group?.name} required /></Field>
          <Field label="URL do grupo ou página" htmlFor="g-url" className="sm:col-span-2"><Input id="g-url" name="url" type="url" defaultValue={group?.url ?? ""} placeholder="https://www.facebook.com/groups/... ou /sua-pagina" /></Field>
          <Field label="Nicho" htmlFor="g-niche"><select id="g-niche" name="niche_id" className={selectClass} defaultValue={group?.niche_id ?? ""}><option value="">Sem nicho</option>{niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Field>
          <Field label="Categoria" htmlFor="g-cat"><Input id="g-cat" name="category" defaultValue={group?.category ?? ""} /></Field>
          <Field label="Perfil associado" htmlFor="g-prof"><select id="g-prof" name="facebook_profile_id" className={selectClass} defaultValue={group?.facebook_profile_id ?? ""}><option value="">Nenhum</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Membros (se conhecido)" htmlFor="g-mem"><Input id="g-mem" name="member_count" inputMode="numeric" defaultValue={group?.member_count ?? ""} /></Field>
          <Field label="Descrição" htmlFor="g-desc" className="sm:col-span-2"><AssistTextarea id="g-desc" name="description" rows={2} defaultValue={group?.description ?? ""} /></Field>
          <Field label="Regras do grupo" htmlFor="g-rules" className="sm:col-span-2"><AssistTextarea id="g-rules" name="rules" rows={3} defaultValue={group?.rules ?? ""} /></Field>
          <Field label="Frequência permitida" htmlFor="g-freq"><Input id="g-freq" name="post_frequency" placeholder="Ex.: 1 post por dia" defaultValue={group?.post_frequency ?? ""} /></Field>
          <Field label="Horários recomendados" htmlFor="g-times"><Input id="g-times" name="recommended_times" placeholder="Ex.: 12h, 19h" defaultValue={group?.recommended_times ?? ""} /></Field>
          <div className="flex items-center gap-2"><Switch id="g-ver" checked={verified} onCheckedChange={setVerified} /><Label htmlFor="g-ver">Regras verificadas</Label></div>
          <div className="flex items-center gap-2"><Switch id="g-com" checked={commercial} onCheckedChange={setCommercial} /><Label htmlFor="g-com">Divulgação comercial permitida</Label></div>
          <Field label="Status" htmlFor="g-status"><select id="g-status" name="status" className={selectClass} defaultValue={group?.status ?? "ativo"}>{Object.entries(GROUP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Observações" htmlFor="g-notes" className="sm:col-span-2"><AssistTextarea id="g-notes" name="notes" rows={2} defaultValue={group?.notes ?? ""} /></Field>
        </form>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="group-form" disabled={save.isPending}>{save.isPending ? "Salvando..." : "Salvar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ImportRowDraft = {
  key: string;
  name: string;
  url: string | null;
  nicheId: string;
  category: string | null;
  memberCount: number | null;
  description: string | null;
  aiSuggested: boolean;
};

/** One Facebook group or page link (or ID) per line → rows named after the link slug. */
function linesToRows(text: string) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map(parseDestinationLine);
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const categorizeFn = useServerFn(categorizeGroupNiches);
  const { data: niches = [] } = useNiches();
  const [rows, setRows] = useState<ImportRowDraft[]>([]);

  const toDrafts = (rawRows: Record<string, string>[]): ImportRowDraft[] => {
    const byName = new Map(niches.map((n) => [n.name.toLowerCase(), n.id]));
    return rawRows
      .map((r, idx) => {
        const name = (r["nome"] || r["name"] || "").trim();
        const url = safeExternalUrl(r["url"]) ?? null;
        const explicitNiche = (r["nicho"] || r["niche"] || "").trim();
        const explicitId = byName.get(explicitNiche.toLowerCase()) ?? "";
        const description = (r["descricao"] || r["descrição"] || "").trim() || null;
        const localFallback = !explicitId ? suggestNicheByKeywords(`${name} ${description ?? ""}`, niches) : null;
        return {
          key: `${idx}-${url ?? name}`,
          name,
          url,
          nicheId: explicitId || localFallback?.id || "",
          category: (r["categoria"] || r["category"] || "").trim() || null,
          memberCount: Number(r["membros"] || r["members"]) || null,
          description,
          aiSuggested: Boolean(!explicitId && localFallback),
        };
      })
      .filter((r) => r.name);
  };

  const categorize = useMutation({
    mutationFn: async (drafts: ImportRowDraft[]) => {
      if (!drafts.length) return {};
      const { suggestions } = await categorizeFn({
        data: {
          groups: drafts.slice(0, 100).map((r) => ({
            key: r.key,
            name: r.name,
            description: r.description ?? undefined,
          })),
        },
      });
      return suggestions;
    },
    onSuccess: (suggestions) => {
      setRows((prev) =>
        prev.map((row) => {
          const s = suggestions[row.key];
          if (!s?.niche_id) return row;
          return { ...row, nicheId: s.niche_id, aiSuggested: true };
        }),
      );
      toast.success("Nichos sugeridos pela IA. Revise ou edite se precisar.");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const handleLoadRows = (rawRows: Record<string, string>[]) => {
    const drafts = toDrafts(rawRows);
    setRows(drafts);
    if (drafts.length > 0 && drafts.length <= 100) {
      categorize.mutate(drafts);
    }
  };

  const imp = useMutation({
    mutationFn: async () => {
      const nicheMap = new Map(niches.map((n) => [n.id, n.name]));
      const data = rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          name: r.name.trim(),
          url: r.url,
          category: r.category ?? (r.nicheId ? nicheMap.get(r.nicheId) ?? null : null),
          niche_id: r.nicheId || null,
          member_count: r.memberCount,
          description: r.description,
        }));
      if (!data.length) throw new Error("Nenhuma linha válida. A coluna 'nome' é obrigatória.");
      const { error } = await supabase.from("groups").insert(data);
      if (error) throw error;
      return data.length;
    },
    onSuccess: (n) => {
      toast.success(`${n} grupo(s) importado(s)`);
      qc.invalidateQueries({ queryKey: ["groups"] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar grupos</DialogTitle>
          <DialogDescription>
            Envie um CSV ou cole os links abaixo. A IA categoriza os nichos pelo nome do grupo e você pode editar tudo antes de importar.
          </DialogDescription>
        </DialogHeader>
        <Input
          type="file"
          accept=".csv,text/csv"
          aria-label="Arquivo CSV"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) handleLoadRows(parseCsv(await f.text()));
          }}
        />
        <p className="text-center text-xs text-muted-foreground">ou cole os links dos grupos, um por linha</p>
        <Textarea
          aria-label="Links dos grupos"
          rows={4}
          placeholder={"https://www.facebook.com/groups/123\nhttps://www.facebook.com/groups/achadinhos"}
          onChange={(e) => setRows(toDrafts(linesToRows(e.target.value)))}
          onPaste={(e) => {
            const el = e.currentTarget;
            setTimeout(() => {
              const drafts = toDrafts(linesToRows(el.value));
              if (drafts.length > 0 && drafts.length <= 100) categorize.mutate(drafts);
            }, 0);
          }}
        />
        {rows.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{rows.length} grupo(s) pronto(s) para revisar</p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={categorize.isPending}
                onClick={() => categorize.mutate(rows)}
              >
                {categorize.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
                Categorizar nichos com IA
              </Button>
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {rows.map((r) => (
                <div key={r.key} className="grid gap-2 rounded-lg border p-2.5 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-center">
                  <Input
                    aria-label="Nome do grupo importado"
                    value={r.name}
                    onChange={(e) =>
                      setRows((prev) => prev.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))
                    }
                    className="h-8 min-w-0 text-sm"
                  />
                  <select
                    aria-label={`Nicho de ${r.name}`}
                    className={selectClass + " h-8 text-xs"}
                    value={r.nicheId}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x) => (x.key === r.key ? { ...x, nicheId: e.target.value, aiSuggested: false } : x)),
                      )
                    }
                  >
                    <option value="">Sem nicho</option>
                    {niches.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remover ${r.name}`}
                    className="h-8 w-8 text-destructive"
                    onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!rows.length || imp.isPending} onClick={() => imp.mutate()}>
            {imp.isPending ? "Importando..." : `Importar (${rows.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
