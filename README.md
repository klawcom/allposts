# ALL POSTS

Plataforma SaaS privada para organizar, criar e gerenciar campanhas de divulgação de produtos de afiliados do Mercado Livre em grupos do Facebook, com IA e **publicação assistida** (confirmação humana em cada post).

## Arquitetura
- **Frontend/SSR:** TanStack Start (React 19, TanStack Router file-based, Vite), Tailwind CSS v4, shadcn/ui, Recharts. Deploy em Cloudflare Workers.
- **Backend:** Lovable Cloud (Supabase): PostgreSQL com RLS, Auth (e-mail/senha, Google, Microsoft, Apple), Storage (bucket privado `media`).
- **IA:** Lovable AI Gateway (`@lovable.dev/ai-gateway`), modelo `openai/gpt-6.1-sol`, chamado somente no servidor (`src/lib/ai.functions.ts` + `ai.server.ts`).
- **Leitura de páginas (opcional):** Firecrawl para importar produtos do Mercado Livre (`src/lib/ml-import.server.ts`).

```
src/
  routes/                 páginas (file-based). _authenticated/* = área logada
  components/             layout, comuns (page, form-fields), diálogos
  lib/                    dados (data.ts), regras puras (campaign.ts, csv.ts, report.ts, format.ts),
                          storage.ts, *.functions.ts (server fns), *.server.ts (somente servidor)
  integrations/supabase/  gerado automaticamente — não editar
  test/                   testes Vitest
drizzle/migrations/       migrações SQL (gerenciadas pelo Lovable)
```

## Banco de dados
Tabelas: profiles, niches, facebook_profiles, groups, group_rules, products, media, campaigns, campaign_products, campaign_groups, posts, scheduled_tasks, publication_logs, performance_metrics, ai_generations, notifications, settings. Toda tabela privada tem `user_id` (default `auth.uid()`) e políticas RLS "somente o dono". Nichos com `user_id NULL` são padrões do sistema (somente leitura). `scheduled_tasks` tem índice único (campanha, produto, grupo) para evitar duplicidade.

## Variáveis de ambiente
- `.env` (público, gerado): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.
- Secrets do servidor (nunca no repositório): `LOVABLE_API_KEY` (IA), `FIRECRAWL_API_KEY` (opcional, importação do Mercado Livre).

## Instalação e execução
```bash
bun install
bun run dev        # http://localhost:8080
bun run test       # testes automáticos (Vitest)
bun run build
```

## Desenvolvimento
- Regras de negócio puras ficam em `src/lib/*.ts` com testes em `src/test/`.
- Server functions protegidas usam `requireSupabaseAuth`.
- Nunca automatizar postagens no Facebook (sem bots, sessões ou cliques automáticos).
- Página **Diagnóstico** no app mostra testes executados e status das integrações.
- Veja `ANTIGRAVITY.md` para o guia de continuidade.
