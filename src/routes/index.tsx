import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import logo from "@/assets/allposts_logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { parseAuthCallbackState } from "@/lib/auth-redirect";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const callback = parseAuthCallbackState(window.location.hash, window.location.search);
    if (callback.isRecovery) throw redirect({ to: "/reset-password" });
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) throw redirect({ to: "/dashboard" });
    }
  },
  head: () => ({
    meta: [
      { title: "ALL POSTS — Gestão de campanhas de afiliados" },
      { name: "description", content: "Plataforma inteligente de gestão e publicação de campanhas de afiliados." },
      { property: "og:title", content: "ALL POSTS — Gestão de campanhas de afiliados" },
      { property: "og:description", content: "Plataforma inteligente de gestão e publicação de campanhas de afiliados." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://allpost.dev/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://allpost.dev/" }],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [checkingSession, setCheckingSession] = useState(false);

  useEffect(() => {
    let active = true;
    const callback = parseAuthCallbackState(window.location.hash, window.location.search);
    if (callback.errorMessage) {
      toast.error("Não foi possível concluir o login. Tente novamente.");
      navigate({ to: "/auth", replace: true });
      return;
    }
    if (callback.isRecovery) {
      navigate({ to: "/reset-password", replace: true });
      return;
    }
    if (callback.hasTokens) setCheckingSession(true);

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active) return;
      if (!session) {
        setCheckingSession(false);
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (user) {
        navigate({ to: "/dashboard", replace: true });
      } else {
        setCheckingSession(false);
      }
    });

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-background px-4 text-center">
      <div className="absolute left-1/2 top-1/3 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <img src={logo.url} alt="Logo ALL POSTS" width={112} height={112} fetchPriority="high" className="relative h-28 w-28 rounded-3xl shadow-[var(--shadow-glow)]" />
      <h1 className="relative bg-[image:var(--gradient-primary)] bg-clip-text text-5xl font-bold tracking-tight text-transparent">ALL POSTS<span className="mt-3 block max-w-lg text-2xl leading-snug text-foreground">Gestão e publicação de campanhas de afiliados</span></h1>
      <p className="relative max-w-md text-muted-foreground">Plataforma inteligente de gestão e publicação de campanhas de afiliados.</p>
      {checkingSession ? (
        <div className="relative flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Concluindo acesso ao painel...</span>
        </div>
      ) : (
        <div className="relative flex gap-3">
          <Button asChild size="lg"><Link to="/auth">Entrar</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/dashboard">Ir para o painel</Link></Button>
        </div>
      )}
    </main>
  );
}
