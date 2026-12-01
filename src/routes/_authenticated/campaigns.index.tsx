import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone, Plus, Search, Trash2, Pencil, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, EmptyState, Loading, ErrorBox, ConfirmAction } from "@/components/common/page";
import { selectClass } from "@/components/common/form-fields";
import { CampaignDialog } from "@/components/campaign-dialog";
import { useCampaigns, errMsg } from "@/lib/data";
import { CAMPAIGN_STATUS, label } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/campaigns/")({
  staticData: { sitemap: false },
  head: () => pageHead("Campanhas — ALL POSTS", "Campanhas de divulgação."),
  component: CampaignsPage,
});

function CampaignsPage() {
  const { data: campaigns, isLoading, error } = useCampaigns();
  const qc = useQueryClient();
  const [q, setQ] = useState(""); const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<string | null | "new">(null);
  const filtered = useMemo(() => (campaigns ?? []).filter((c) => (!q || c.name.toLowerCase().includes(q.toLowerCase())) && (!status || c.status === status)), [campaigns, q, status]);
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("campaigns").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Campanha excluída"); qc.invalidateQueries({ queryKey: ["campaigns"] }); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Campanhas" description="Combine produtos e grupos, revise e gere a fila de publicação assistida." actions={<Button onClick={() => setEditing("new")}><Plus />Nova campanha</Button>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px]">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Pesquisar campanhas" placeholder="Pesquisar campanhas..." className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Filtrar por status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos os status</option>{Object.entries(CAMPAIGN_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : filtered.length === 0 ? (
        <EmptyState icon={Megaphone} title={campaigns?.length ? "Nenhuma campanha encontrada" : "Nenhuma campanha criada"} description="Uma campanha reúne produtos, grupos, textos e horários." action={!campaigns?.length && <Button onClick={() => setEditing("new")}><Plus />Nova campanha</Button>} />
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => (
            <Card key={c.id}><CardContent className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2"><p className="truncate font-semibold">{c.name}</p><Badge variant={c.status === "cancelada" ? "destructive" : "secondary"}>{label(CAMPAIGN_STATUS, c.status)}</Badge></div>
                <p className="text-xs text-muted-foreground">
                  {c.campaign_products[0]?.count ?? 0} produtos · {c.campaign_groups[0]?.count ?? 0} grupos · {c.facebook_profiles?.name ?? "sem perfil"} · {c.planned_at ? formatDateTime(c.planned_at) : "sem data"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" aria-label="Editar campanha" onClick={() => setEditing(c.id)}><Pencil /></Button>
                <ConfirmAction title="Excluir campanha?" description="As tarefas da fila desta campanha também serão removidas." onConfirm={() => del.mutate(c.id)} trigger={<Button size="icon" variant="ghost" aria-label="Excluir campanha" className="text-destructive"><Trash2 /></Button>} />
                <Button size="sm" asChild><Link to="/campaigns/$campaignId" params={{ campaignId: c.id }}>Abrir<ArrowRight /></Link></Button>
              </div>
            </CardContent></Card>
          ))}
        </div>
      )}
      {editing && <CampaignDialog campaignId={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
