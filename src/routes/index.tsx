import { createFileRoute, Link } from "@tanstack/react-router";
import logo from "@/assets/allposts_logo.png.asset.json";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ALL POSTS — Gestão de campanhas de afiliados" },
      { name: "description", content: "Plataforma inteligente de gestão e publicação de campanhas de afiliados." },
      { property: "og:title", content: "ALL POSTS — Gestão de campanhas de afiliados" },
      { property: "og:description", content: "Plataforma inteligente de gestão e publicação de campanhas de afiliados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-background px-4 text-center">
      <div className="absolute left-1/2 top-1/3 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <img src={logo.url} alt="Logo ALL POSTS" width={112} height={112} fetchPriority="high" className="relative h-28 w-28 rounded-3xl shadow-[var(--shadow-glow)]" />
      <h1 className="relative bg-[image:var(--gradient-primary)] bg-clip-text text-5xl font-bold tracking-tight text-transparent">ALL POSTS</h1>
      <p className="relative max-w-md text-muted-foreground">Plataforma inteligente de gestão e publicação de campanhas de afiliados.</p>
      <div className="relative flex gap-3">
        <Button asChild size="lg"><Link to="/auth">Entrar</Link></Button>
        <Button asChild size="lg" variant="outline"><Link to="/dashboard">Ir para o painel</Link></Button>
      </div>
    </main>
  );
}
