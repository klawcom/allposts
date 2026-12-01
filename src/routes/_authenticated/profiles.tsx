import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Pencil, Plus, ShieldCheck, Trash2, UserCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, EmptyState, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { Field, selectClass } from "@/components/common/form-fields";
import { AssistTextarea } from "@/components/common/text-assist";
import { useFbProfiles, useGroups, toText, errMsg } from "@/lib/data";
import { PROFILE_STATUS, label } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/profiles")({
  staticData: { sitemap: false },
  head: () => pageHead("Perfis do Facebook — ALL POSTS", "Organizador de perfis usados nas publicações."),
  component: ProfilesPage,
});

type Profile = Tables<"facebook_profiles">;

function ProfilesPage() {
  const { data: profiles, isLoading, error } = useFbProfiles();
  const { data: groups = [] } = useGroups();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Profile | null | "new">(null);
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("facebook_profiles").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Perfil excluído"); qc.invalidateQueries({ queryKey: ["facebook_profiles"] }); qc.invalidateQueries({ queryKey: ["groups"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const check = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("facebook_profiles").update({ last_checked_at: new Date().toISOString() }).eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Verificação registrada"); qc.invalidateQueries({ queryKey: ["facebook_profiles"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Perfis do Facebook" description="Apenas organização: nenhuma senha ou sessão é armazenada. O Facebook abre no seu próprio navegador."
        actions={<Button onClick={() => setEditing("new")}><Plus />Novo perfil</Button>} />
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : !profiles?.length ? (
        <EmptyState icon={UserCircle} title="Nenhum perfil cadastrado" description="Cadastre os perfis que você usa para organizar grupos e campanhas." action={<Button onClick={() => setEditing("new")}><Plus />Novo perfil</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {profiles.map((p) => {
            const linked = groups.filter((g) => g.facebook_profile_id === p.id);
            return (
              <Card key={p.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2 text-base"><span className="truncate">{p.name}</span><Badge variant={p.status === "ativo" ? "default" : "secondary"}>{label(PROFILE_STATUS, p.status)}</Badge></CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {p.description && <p className="text-muted-foreground">{p.description}</p>}
                  <p><span className="text-muted-foreground">Grupos associados:</span> {linked.length ? linked.map((g) => g.name).join(", ") : "nenhum"}</p>
                  {p.usage_preferences && <p><span className="text-muted-foreground">Preferências:</span> {p.usage_preferences}</p>}
                  <p className="text-xs text-muted-foreground">Última verificação: {p.last_checked_at ? formatDateTime(p.last_checked_at) : "nunca"}</p>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" asChild><a href={p.profile_url || "https://www.facebook.com/"} target="_blank" rel="noreferrer"><ExternalLink />Abrir Facebook</a></Button>
                    <Button size="sm" variant="ghost" onClick={() => check.mutate(p.id)}><ShieldCheck />Marcar verificado</Button>
                    <Button size="icon" variant="ghost" aria-label="Editar perfil" onClick={() => setEditing(p)}><Pencil /></Button>
                    <ConfirmAction title="Excluir perfil?" description="Grupos e campanhas associados ficarão sem perfil." onConfirm={() => del.mutate(p.id)} trigger={<Button size="icon" variant="ghost" aria-label="Excluir perfil" className="text-destructive"><Trash2 /></Button>} />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {editing && <ProfileDialog profile={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ProfileDialog({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const name = toText(f.get("name")); if (!name) throw new Error("Informe o nome identificador");
      const url = toText(f.get("profile_url")); if (url && !/^https?:\/\//.test(url)) throw new Error("O link precisa começar com https://");
      const row = { name, profile_url: url, description: toText(f.get("description")), usage_preferences: toText(f.get("usage_preferences")), notes: toText(f.get("notes")), status: String(f.get("status") ?? "ativo") };
      const { error } = profile ? await supabase.from("facebook_profiles").update(row).eq("id", profile.id) : await supabase.from("facebook_profiles").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { toast.success(profile ? "Perfil atualizado" : "Perfil cadastrado"); qc.invalidateQueries({ queryKey: ["facebook_profiles"] }); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-auto">
        <DialogHeader><DialogTitle>{profile ? "Editar perfil" : "Novo perfil"}</DialogTitle></DialogHeader>
        <form id="profile-form" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }} className="grid gap-4">
          <Field label="Nome identificador *" htmlFor="p-name"><Input id="p-name" name="name" defaultValue={profile?.name} required /></Field>
          <Field label="Link do perfil (opcional)" htmlFor="p-url"><Input id="p-url" name="profile_url" type="url" defaultValue={profile?.profile_url ?? ""} /></Field>
          <Field label="Descrição" htmlFor="p-desc"><AssistTextarea id="p-desc" name="description" rows={2} defaultValue={profile?.description ?? ""} /></Field>
          <Field label="Preferências de uso" htmlFor="p-pref"><Input id="p-pref" name="usage_preferences" defaultValue={profile?.usage_preferences ?? ""} placeholder="Ex.: usar para grupos de tecnologia" /></Field>
          <Field label="Status" htmlFor="p-status"><select id="p-status" name="status" className={selectClass} defaultValue={profile?.status ?? "ativo"}>{Object.entries(PROFILE_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Observações" htmlFor="p-notes"><AssistTextarea id="p-notes" name="notes" rows={2} defaultValue={profile?.notes ?? ""} /></Field>
        </form>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="profile-form" disabled={save.isPending}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
