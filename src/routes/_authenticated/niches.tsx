import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { useNiches, errMsg } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/niches")({
  staticData: { sitemap: false },
  head: () => pageHead("Nichos — ALL POSTS", "Categorias e nichos para organizar grupos e produtos."),
  component: NichesPage,
});

function NichesPage() {
  const { data: niches, isLoading, error } = useNiches();
  const qc = useQueryClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const { data: usage } = useQuery({
    queryKey: ["niche-usage"],
    queryFn: async () => {
      const [g, p] = await Promise.all([supabase.from("groups").select("niche_id"), supabase.from("products").select("niche_id")]);
      const m: Record<string, { g: number; p: number }> = {};
      for (const r of g.data ?? []) if (r.niche_id) (m[r.niche_id] ??= { g: 0, p: 0 }).g++;
      for (const r of p.data ?? []) if (r.niche_id) (m[r.niche_id] ??= { g: 0, p: 0 }).p++;
      return m;
    },
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["niches"] });
  const add = useMutation({
    mutationFn: async (name: string) => {
      if (!name) throw new Error("Informe o nome do nicho");
      if (niches?.some((n) => n.name.toLowerCase() === name.toLowerCase())) throw new Error("Já existe um nicho com esse nome");
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("niches").insert({ name, user_id: user?.id ?? null });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Nicho criado"); invalidate(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const rename = useMutation({
    mutationFn: async () => { if (!editName.trim()) throw new Error("Informe o nome"); const { error } = await supabase.from("niches").update({ name: editName.trim() }).eq("id", editId!); if (error) throw error; },
    onSuccess: () => { toast.success("Nicho atualizado"); setEditId(null); invalidate(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("niches").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Nicho excluído"); invalidate(); }, onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Nichos" description="Categorias iniciais do sistema e nichos personalizados criados por você." />
      <form className="mb-6 flex gap-2" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = e.currentTarget; add.mutate(String(new FormData(f).get("name") ?? "").trim(), { onSuccess: () => f.reset() }); }}>
        <Input name="name" aria-label="Nome do novo nicho" placeholder="Novo nicho personalizado" maxLength={60} />
        <Button type="submit" disabled={add.isPending}><Plus />Adicionar</Button>
      </form>
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {niches?.map((n) => (
            <Card key={n.id}><CardContent className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-4">
              {editId === n.id ? (
                <Input aria-label="Novo nome" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
              ) : (
                <div className="min-w-0">
                  <p className="flex items-center gap-2 truncate font-medium"><Tags className="h-4 w-4 shrink-0 text-accent" />{n.name}</p>
                  <p className="text-xs text-muted-foreground">{usage?.[n.id]?.g ?? 0} grupos · {usage?.[n.id]?.p ?? 0} produtos</p>
                </div>
              )}
              <div className="flex items-center gap-1">
                {n.user_id === null ? <Badge variant="secondary">Padrão</Badge> : editId === n.id ? (
                  <><Button size="icon" variant="ghost" aria-label="Salvar" onClick={() => rename.mutate()}><Check /></Button><Button size="icon" variant="ghost" aria-label="Cancelar" onClick={() => setEditId(null)}><X /></Button></>
                ) : (
                  <><Button size="icon" variant="ghost" aria-label={`Editar ${n.name}`} onClick={() => { setEditId(n.id); setEditName(n.name); }}><Pencil /></Button>
                    <ConfirmAction title="Excluir nicho?" description="Grupos e produtos deste nicho ficarão sem nicho." onConfirm={() => del.mutate(n.id)} trigger={<Button size="icon" variant="ghost" aria-label={`Excluir ${n.name}`} className="text-destructive"><Trash2 /></Button>} /></>
                )}
              </div>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
