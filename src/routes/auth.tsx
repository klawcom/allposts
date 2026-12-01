import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import logo from "@/assets/allposts_logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  ssr: false,
  beforeLoad: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Entrar — ALL POSTS" },
      { name: "description", content: "Acesse sua conta ALL POSTS." },
      { property: "og:title", content: "Entrar — ALL POSTS" },
      { property: "og:description", content: "Acesse sua conta ALL POSTS." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://allpost.dev/auth" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://allpost.dev/auth" }],
  }),
  component: AuthPage,
});

const credentials = z.object({
  email: z.string().trim().email("Informe um e-mail válido"),
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres"),
});

const GoogleLogo = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

const MicrosoftLogo = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 21 21"><rect x="1" y="1" width="9" height="9" fill="#F25022"/><rect x="11" y="1" width="9" height="9" fill="#7FBA00"/><rect x="1" y="11" width="9" height="9" fill="#00A4EF"/><rect x="11" y="11" width="9" height="9" fill="#FFB900"/></svg>
);

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    if (mode === "forgot") {
      const parsed = credentials.shape.email.safeParse(email);
      if (!parsed.success) { toast.error(parsed.error.issues[0]?.message); return; }
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${window.location.origin}/reset-password` });
      setBusy(false);
      if (error) { toast.error("Não foi possível enviar o e-mail. Tente novamente."); return; }
      toast.success("Enviamos um link de recuperação para o seu e-mail.");
      setMode("login"); return;
    }
    const parsed = credentials.safeParse({ email, password: form.get("password") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message); return; }
    setBusy(true);
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({ ...parsed.data, options: { emailRedirectTo: window.location.origin } });
      setBusy(false);
      if (error) { toast.error(error.message.includes("registered") ? "Este e-mail já está cadastrado." : "Não foi possível criar a conta."); return; }
      toast.success("Conta criada! Confira seu e-mail para confirmar o cadastro.");
      setMode("login"); return;
    }
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setBusy(false);
    if (error) { toast.error(error.message.includes("confirm") ? "Confirme seu e-mail antes de entrar." : "E-mail ou senha incorretos."); return; }
    navigate({ to: "/dashboard", replace: true });
  }

  async function social(provider: "google" | "microsoft" | "apple") {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (result.error) {
      setBusy(false);
      toast.error("Não foi possível entrar. Tente novamente.");
      return;
    }
    if (result.redirected) return;
    setBusy(false);
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r bg-sidebar p-10 lg:flex">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary/30 blur-3xl" />
        <div className="absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <img src={logo.url} alt="" width={40} height={40} className="h-10 w-10 rounded-xl" />
          <span className="text-xl font-bold">ALL POSTS</span>
        </div>
        <div className="relative max-w-md space-y-3">
          <h2 className="text-3xl font-bold leading-tight">Sua central de campanhas de afiliados.</h2>
          <p className="text-muted-foreground">Organize produtos, grupos e publicações em um só painel, com apoio de inteligência artificial e confirmação humana em cada post.</p>
        </div>
        <p className="relative text-xs text-muted-foreground">© {new Date().getFullYear()} ALL POSTS</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex flex-col items-center gap-3 lg:hidden">
            <img src={logo.url} alt="" width={56} height={56} className="h-14 w-14 rounded-2xl" />
            <span className="text-xl font-bold">ALL POSTS</span>
          </div>

          {mode === "forgot" ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold">Recuperar senha</h1>
                <p className="text-sm text-muted-foreground">Enviaremos um link para você criar uma nova senha.</p>
              </div>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2"><Label htmlFor="email-f">E-mail</Label><Input id="email-f" name="email" type="email" autoComplete="email" required /></div>
                <Button type="submit" className="w-full" disabled={busy}>Enviar link</Button>
              </form>
              <Button variant="link" className="w-full" onClick={() => setMode("login")}>Voltar para o login</Button>
            </div>
          ) : (
            <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "signup")}>
              <h1 className="mb-4 text-2xl font-bold">{mode === "signup" ? "Criar conta no ALL POSTS" : "Entrar no ALL POSTS"}</h1>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Criar conta</TabsTrigger>
              </TabsList>
              {(["login", "signup"] as const).map((m) => (
                <TabsContent key={m} value={m} className="space-y-4 pt-4">
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2"><Label htmlFor={`email-${m}`}>E-mail</Label><Input id={`email-${m}`} name="email" type="email" autoComplete="email" required /></div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor={`password-${m}`}>Senha</Label>
                        {m === "login" && <button type="button" className="text-xs text-accent hover:underline" onClick={() => setMode("forgot")}>Esqueci minha senha</button>}
                      </div>
                      <Input id={`password-${m}`} name="password" type="password" autoComplete={m === "login" ? "current-password" : "new-password"} required minLength={8} />
                    </div>
                    <Button type="submit" className="w-full" disabled={busy}>{m === "login" ? "Entrar" : "Criar conta"}</Button>
                  </form>
                </TabsContent>
              ))}
              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><div className="h-px flex-1 bg-border" />ou<div className="h-px flex-1 bg-border" /></div>
              <div className="space-y-2">
                <Button type="button" variant="outline" disabled={busy} className="w-full border-[#8E918F] bg-[#131314] text-[#E3E3E3] hover:bg-[#131314]/90 hover:text-[#E3E3E3]" onClick={() => social("google")}>
                  <GoogleLogo />Continuar com Google
                </Button>
                <Button type="button" variant="outline" disabled={busy} className="w-full" onClick={() => social("microsoft")}>
                  <MicrosoftLogo />Continuar com Microsoft
                </Button>
                <Button type="button" disabled={busy} className="w-full bg-[#FFFFFF] text-[#000000] hover:bg-[#FFFFFF]/90" onClick={() => social("apple")}>
                  Continuar com Apple
                </Button>
              </div>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}
