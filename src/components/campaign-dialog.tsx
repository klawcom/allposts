import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, selectClass, CheckList } from "@/components/common/form-fields";
import { AssistInput, AssistTextarea } from "@/components/common/text-assist";
import { Loading } from "@/components/common/page";
import { MediaPicker } from "@/components/media-picker";
import { useFbProfiles, useGroups, useProducts, toText, errMsg } from "@/lib/data";
import { CAMPAIGN_STATUS } from "@/lib/constants";

const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export function CampaignDialog({ campaignId, onClose }: { campaignId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: products = [] } = useProducts();
  const { data: groups = [] } = useGroups();
  const { data: profiles = [] } = useFbProfiles();
  const { data: existing, isLoading } = useQuery({
    queryKey: ["campaign", campaignId],
    enabled: !!campaignId,
    queryFn: async () => {
      const { data, error } = await supabase.from("campaigns").select("*, campaign_products(product_id), campaign_groups(group_id)").eq("id", campaignId!).single();
      if (error) throw error;
      return data;
    },
  });
  const [prodIds, setProdIds] = useState<string[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  useEffect(() => {
    if (existing) {
      setProdIds(existing.campaign_products.map((x) => x.product_id));
      setGroupIds(existing.campaign_groups.map((x) => x.group_id));
      setMediaIds(existing.selected_media_ids ?? []);
    }
  }, [existing]);

  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const name = toText(f.get("name")); if (!name) throw new Error("Informe o nome da campanha");
      const planned = toText(f.get("planned_at"));
      const row = {
        name,
        facebook_profile_id: toText(f.get("facebook_profile_id")),
        planned_at: planned ? new Date(planned).toISOString() : null,
        notes: toText(f.get("notes")),
        status: String(f.get("status") ?? "rascunho"),
        selected_media_ids: mediaIds,
      };
      let id = campaignId;
      if (id) { const { error } = await supabase.from("campaigns").update(row).eq("id", id); if (error) throw error; }
      else { const { data, error } = await supabase.from("campaigns").insert(row).select("id").single(); if (error) throw error; id = data.id; }
      const before = { p: existing?.campaign_products.map((x) => x.product_id) ?? [], g: existing?.campaign_groups.map((x) => x.group_id) ?? [] };
      const rmP = before.p.filter((x) => !prodIds.includes(x)); const addP = prodIds.filter((x) => !before.p.includes(x));
      const rmG = before.g.filter((x) => !groupIds.includes(x)); const addG = groupIds.filter((x) => !before.g.includes(x));
      const ops = [];
      if (rmP.length) ops.push(supabase.from("campaign_products").delete().eq("campaign_id", id).in("product_id", rmP));
      if (addP.length) ops.push(supabase.from("campaign_products").insert(addP.map((product_id) => ({ campaign_id: id!, product_id }))));
      if (rmG.length) ops.push(supabase.from("campaign_groups").delete().eq("campaign_id", id).in("group_id", rmG));
      if (addG.length) ops.push(supabase.from("campaign_groups").insert(addG.map((group_id) => ({ campaign_id: id!, group_id }))));
      for (const r of await Promise.all(ops)) if (r.error) throw r.error;
    },
    onSuccess: () => {
      toast.success(campaignId ? "Campanha atualizada" : "Campanha criada");
      for (const k of ["campaigns", "campaign", "campaign-detail", "tasks", "dashboard"]) qc.invalidateQueries({ queryKey: [k] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{campaignId ? "Editar campanha" : "Nova campanha"}</DialogTitle></DialogHeader>
        {campaignId && isLoading ? <Loading /> : (
          <form id="campaign-form" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }} className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome da campanha *" htmlFor="c-name" className="sm:col-span-2"><AssistInput id="c-name" name="name" defaultValue={existing?.name} required /></Field>
            <Field label="Perfil organizacional" htmlFor="c-prof"><select id="c-prof" name="facebook_profile_id" className={selectClass} defaultValue={existing?.facebook_profile_id ?? ""}><option value="">Nenhum</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Data e horário planejados" htmlFor="c-date"><Input id="c-date" name="planned_at" type="datetime-local" defaultValue={toLocalInput(existing?.planned_at ?? null)} /></Field>
            <Field label={`Produtos (${prodIds.length})`} htmlFor="c-prods" className="sm:col-span-2">
              <CheckList items={products.filter((p) => p.status === "ativo").map((p) => ({ id: p.id, label: p.name, hint: p.niches?.name }))} selected={prodIds} onChange={setProdIds} empty="Cadastre produtos ativos primeiro." />
            </Field>
            <Field label={`Grupos (${groupIds.length})`} htmlFor="c-groups" className="sm:col-span-2">
              <CheckList items={groups.filter((g) => g.status === "ativo").map((g) => ({ id: g.id, label: g.name, hint: g.niches?.name }))} selected={groupIds} onChange={setGroupIds} empty="Cadastre grupos ativos primeiro." />
            </Field>
            <Field label={`Artes e mídias da campanha (${mediaIds.length})`} htmlFor="c-media" className="sm:col-span-2" hint="Se nenhuma arte for selecionada, a campanha fica sem mídia por padrão. Você também pode personalizar por publicação.">
              <MediaPicker selected={mediaIds} onChange={setMediaIds} productIds={prodIds} campaignId={campaignId} />
            </Field>
            <Field label="Status" htmlFor="c-status"><select id="c-status" name="status" className={selectClass} defaultValue={existing?.status ?? "rascunho"}>{Object.entries(CAMPAIGN_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Observações" htmlFor="c-notes" className="sm:col-span-2"><AssistTextarea id="c-notes" name="notes" rows={2} defaultValue={existing?.notes ?? ""} /></Field>
          </form>
        )}
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="campaign-form" disabled={save.isPending}>{save.isPending ? "Salvando..." : "Salvar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
