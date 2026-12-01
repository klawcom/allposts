import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({
    meta: [
      { title: "Nova senha — ALL POSTS" },
      { name: "robots", content: "noindex, follow" },
      { name: "description", content: "Defina uma nova senha para sua conta ALL POSTS." },
      { property: "og:title", content: "Nova senha — ALL POSTS" },
      { property: "og:description", content: "Defina uma nova senha para sua conta ALL POSTS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const isRecovery = typeof window !== "undefined" && window.location.hash.includes("type=recovery");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password.length < 8) { toast.error("A senha precisa ter pelo menos 8 caracteres"); return; }
    if (password !== f.get("confirm")) { toast.error("As senhas não coincidem"); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { toast.error("Não foi possível alterar a senha. Solicite um novo link."); return; }
    toast.success("Senha alterada com sucesso.");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-bold">Definir nova senha</h1>
        {!isRecovery && <p className="text-sm text-muted-foreground">Abra esta página pelo link enviado ao seu e-mail.</p>}
        <div className="space-y-2"><Label htmlFor="password">Nova senha</Label><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} /></div>
        <div className="space-y-2"><Label htmlFor="confirm">Confirmar senha</Label><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} /></div>
        <Button type="submit" className="w-full" disabled={busy}>Salvar nova senha</Button>
      </form>
    </div>
  );
}
