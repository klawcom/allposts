import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Film, ImageIcon, Pencil, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, EmptyState, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { useCampaigns, useProducts, errMsg } from "@/lib/data";
import { MEDIA_CATEGORIES } from "@/lib/constants";
import { uploadToMedia, useSignedUrls, validateUpload } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/media")({
  head: () => ({ meta: [{ title: "Biblioteca de mídia — ALL POSTS" }, { name: "description", content: "Imagens e vídeos das campanhas." }] }),
  component: MediaPage,
});

type Media = Tables<"media">;
const isExternal = (p: string) => /^https?:\/\//.test(p);

function MediaPage() {
  const qc = useQueryClient();
  const { data: items, isLoading, error } = useQuery({
    queryKey: ["media"],
    queryFn: async () => { const { data, error } = await supabase.from("media").select("*, products(name), campaigns(name)").order("created_at", { ascending: false }); if (error) throw error; return data; },
  });
  const url = useSignedUrls((items ?? []).map((m) => m.storage_path));
  const [q, setQ] = useState(""); const [cat, setCat] = useState("");
  const [editing, setEditing] = useState<Media | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState<Media | null>(null);
  const filtered = useMemo(() => (items ?? []).filter((m) => (!q || `${m.name} ${m.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())) && (!cat || m.category === cat)), [items, q, cat]);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["media"] });

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) { const e = validateUpload(f); if (e) throw new Error(`${f.name}: ${e}`); }
      for (const f of files) {
        const path = await uploadToMedia(f, "library");
        const { error } = await supabase.from("media").insert({ name: f.name, storage_path: path, mime_type: f.type, size_bytes: f.size, category: f.type.startsWith("video") ? "Vídeo" : "Foto de produto" });
        if (error) throw error;
      }
      return files.length;
    },
    onSuccess: (n) => { toast.success(`${n} arquivo(s) enviado(s)`); invalidate(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const replace = useMutation({
    mutationFn: async ({ m, f }: { m: Media; f: File }) => {
      const path = await uploadToMedia(f, "library");
      const { error } = await supabase.from("media").update({ storage_path: path, mime_type: f.type, size_bytes: f.size }).eq("id", m.id);
      if (error) throw error;
      if (!isExternal(m.storage_path)) await supabase.storage.from("media").remove([m.storage_path]);
    },
    onSuccess: () => { toast.success("Arquivo substituído"); invalidate(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (m: Media) => {
      if (!isExternal(m.storage_path)) await supabase.storage.from("media").remove([m.storage_path]);
      const { error } = await supabase.from("media").delete().eq("id", m.id); if (error) throw error;
    },
    onSuccess: () => { toast.success("Arquivo excluído"); invalidate(); }, onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Biblioteca de mídia" description="Imagens até 50 MB e vídeos MP4, WebM ou MOV."
        actions={<Button onClick={() => inputRef.current?.click()} disabled={upload.isPending}><Upload />{upload.isPending ? "Enviando..." : "Enviar arquivos"}</Button>} />
      <input ref={inputRef} type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" aria-label="Enviar arquivos" onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) upload.mutate(f); e.target.value = ""; }} />
      <input ref={replaceRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" aria-label="Arquivo substituto" onChange={(e) => { const f = e.target.files?.[0]; if (f && replacing) replace.mutate({ m: replacing, f }); e.target.value = ""; }} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px]">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Pesquisar mídia" placeholder="Pesquisar por nome ou tag..." className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Filtrar por categoria" className={selectClass} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas as categorias</option>{MEDIA_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : filtered.length === 0 ? (
        <EmptyState icon={ImageIcon} title={items?.length ? "Nenhum arquivo encontrado" : "Biblioteca vazia"} description="Envie fotos de produtos, artes e vídeos." action={!items?.length && <Button onClick={() => inputRef.current?.click()}><Upload />Enviar arquivos</Button>} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {filtered.map((m) => (
            <Card key={m.id} className="overflow-hidden">
              <a href={url(m.storage_path)} target="_blank" rel="noreferrer" className="block aspect-square bg-muted">
                {m.mime_type?.startsWith("video") ? <div className="flex h-full items-center justify-center"><Film className="h-10 w-10 text-muted-foreground" /></div> :
                  url(m.storage_path) ? <img src={url(m.storage_path)} alt={m.name} loading="lazy" className="h-full w-full object-cover" /> : null}
              </a>
              <CardContent className="space-y-1 p-2">
                <p className="truncate text-xs font-medium">{m.name}</p>
                <div className="flex flex-wrap gap-1">{m.category && <Badge variant="secondary" className="text-[10px]">{m.category}</Badge>}{m.tags.slice(0, 2).map((t) => <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>)}</div>
                {(m.products?.name || m.campaigns?.name) && <p className="truncate text-[11px] text-muted-foreground">{m.products?.name ?? m.campaigns?.name}</p>}
                <div className="flex justify-end">
                  <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Editar mídia" onClick={() => setEditing(m)}><Pencil /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Substituir arquivo" onClick={() => { setReplacing(m); replaceRef.current?.click(); }}><RefreshCw /></Button>
                  <ConfirmAction title="Excluir arquivo?" onConfirm={() => del.mutate(m)} trigger={<Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label="Excluir mídia"><Trash2 /></Button>} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {editing && <MediaDialog media={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function MediaDialog({ media, onClose }: { media: Media; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: products = [] } = useProducts();
  const { data: campaigns = [] } = useCampaigns();
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const name = String(f.get("name") ?? "").trim(); if (!name) throw new Error("Informe o nome");
      const { error } = await supabase.from("media").update({
        name, category: String(f.get("category") || "") || null, product_id: String(f.get("product_id") || "") || null, campaign_id: String(f.get("campaign_id") || "") || null,
        tags: String(f.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
      }).eq("id", media.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Mídia atualizada"); qc.invalidateQueries({ queryKey: ["media"] }); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Editar mídia</DialogTitle></DialogHeader>
        <form id="media-form" className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }}>
          <Field label="Nome" htmlFor="m-name"><Input id="m-name" name="name" defaultValue={media.name} /></Field>
          <Field label="Categoria" htmlFor="m-cat"><select id="m-cat" name="category" className={selectClass} defaultValue={media.category ?? ""}><option value="">Sem categoria</option>{MEDIA_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Tags (separadas por vírgula)" htmlFor="m-tags"><Input id="m-tags" name="tags" defaultValue={media.tags.join(", ")} /></Field>
          <Field label="Produto associado" htmlFor="m-prod"><select id="m-prod" name="product_id" className={selectClass} defaultValue={media.product_id ?? ""}><option value="">Nenhum</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Campanha associada" htmlFor="m-camp"><select id="m-camp" name="campaign_id" className={selectClass} defaultValue={media.campaign_id ?? ""}><option value="">Nenhuma</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        </form>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="media-form" disabled={save.isPending}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
