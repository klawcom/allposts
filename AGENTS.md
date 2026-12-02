<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (ALL POSTS)
- Built in the 8 stages of the user's spec; track progress in roadmap.md. Why: user requires stage-by-stage delivery.
- Signed-in pages live under src/routes/_authenticated/ (ssr:false gate); nav items in src/lib/nav.ts. Why: one gate for all private pages.
- Client data access uses the browser Supabase client + React Query (RLS enforces ownership); server functions only for AI/secrets, always with requireSupabaseAuth. Why: simplest secure path.
- Pure business rules live in src/lib/{campaign,csv,report,format,data,storage}.ts with Vitest tests in src/test/. Why: testable logic.
- Storage bucket `media` is private (workspace blocks public buckets); show files via useSignedUrls; external http URLs pass through. Why: policy constraint.
- AI via @lovable.dev/ai-gateway with openai/gpt-6.1-sol and strict json_schema in src/lib/ai.server.ts. Why: zero-retention default model, typed output.
- Mercado Livre import scrapes via Firecrawl when FIRECRAWL_API_KEY exists (ML blocks direct fetches). Why: anti-bot.
- Sign-in: email/password, Google, Microsoft, Apple (Lovable removed by user). Why: user choice.
- src/lib/test-report.ts feeds /diagnostics; update after each test run. Why: user requires a visible test report.
- Every screen must work at 390px with no horizontal scroll (min-w-0 on grid children). Why: user operates 100% from phone.
- Every private table has user_id default auth.uid() with owner-only RLS; niches with user_id NULL are shared defaults. Why: per-user isolation.
- Dark-only theme defined in :root of src/styles.css (no .dark toggle). Why: brand is dark navy + electric blue from the logo.
- Never automate Facebook Group posting or use browser bots/session capture; Groups remain assisted with human confirmation. Facebook Pages may publish or natively schedule only via official Meta Graph API (src/lib/meta-pages.server.ts) with server-side Secrets guarded by META_OWNER_EMAIL/META_OWNER_USER_ID. Why: user spec and Meta policies.

- Leaf routes own page-specific head metadata; use src/lib/page-head.ts for private pages and keep root defaults sitewide only. Why: prevents duplicate titles and social previews.
- Sitemap paths derive from required staticData.sitemap route decisions through src/lib/sitemap.ts; exclude the authenticated subtree and recovery pages. Why: public discovery must never enumerate user data.
