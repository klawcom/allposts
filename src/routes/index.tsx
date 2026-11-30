import { createFileRoute } from "@tanstack/react-router";
import logo from "@/assets/allposts_logo.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "ALL POSTS" }] }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 text-center">
      <img
        src={logo.url}
        alt="Logo ALL POSTS"
        width={112}
        height={112}
        className="h-28 w-28 rounded-3xl shadow-[var(--shadow-glow)]"
      />
      <h1 className="bg-[image:var(--gradient-primary)] bg-clip-text text-5xl font-bold tracking-tight text-transparent">
        ALL POSTS
      </h1>
      <p className="max-w-md text-muted-foreground">
        Plataforma inteligente de gestão e publicação de campanhas.
      </p>
    </main>
  );
}
