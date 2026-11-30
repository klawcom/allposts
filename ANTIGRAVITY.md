# Guia de continuidade — ALL POSTS (para Antigravity ou outro ambiente)

Você vai continuar o desenvolvimento do ALL POSTS. Leia `README.md`, `AGENTS.md` e `roadmap.md` antes de mudar qualquer coisa. O dono do projeto não é desenvolvedor: tome as decisões técnicas, mantenha o app funcionando a cada passo e explique resultados em linguagem simples, em português.

## Estado atual (30/11/2026)
Todas as 8 etapas do documento original foram implementadas e testadas (ver página `/diagnostics` e `src/lib/test-report.ts`):
- Login (e-mail/senha com recuperação, Google, Microsoft, Apple), rotas privadas em `src/routes/_authenticated/`.
- Dashboard com dados reais; Produtos (cards, links de afiliado, upload de imagem, importação por link do Mercado Livre com IA); Grupos (filtros, seleção em lote, CSV e colar links, regras/permissão comercial); Nichos; Perfis do Facebook (somente organização).
- Campanhas: produtos×grupos, textos por produto (rodízio), revisão com alertas (regras, frequência 24h, volume), geração de fila com intervalos aleatórios, prevenção de duplicidade, "Usar novamente".
- Publicação assistida: fila, copiar texto, abrir grupo/produto, mídia, registrar publicado/pendente/não permitido/falha, pular, pausar/retomar/encerrar, limite diário.
- IA (servidor): gerador 3/5/10 variações por nicho, melhoria de texto, análise de produto, assistente de campanha, histórico com reutilização e comparação.
- Mídia (bucket privado + URLs assinadas), Calendário (mês/semana/dia, reprogramar, cancelar, lembretes in-app), Relatórios (período, rankings, métricas manuais separadas, CSV), Configurações (conta, lembretes, limite diário, exportação JSON, exclusão de dados), Diagnóstico.

## Regras que NÃO podem ser quebradas
1. Nunca publicar automaticamente no Facebook: sem extensões, bots, automação de navegador, captura de sessão ou APIs removidas. A Meta removeu a API de grupos em 22/04/2024.
2. Nunca armazenar senhas/cookies do Facebook.
3. A IA nunca inventa características, preços, avaliações. Prompts ficam em `src/lib/ai.server.ts`.
4. Nunca mostrar números fictícios como reais. Métricas manuais são rotuladas como "Registrado manualmente".
5. Toda tabela nova: `user_id uuid not null default auth.uid()`, GRANT para `authenticated`, RLS habilitado, políticas somente-dono.
6. Segredos só no servidor (`process.env[...]` dentro de handlers). Nada de chave com prefixo `VITE_`.
7. Tema escuro (tokens em `src/styles.css`), pt-BR, R$, datas dd/mm/aaaa. Tudo deve funcionar 100% no celular (testar em 390px de largura, sem rolagem lateral).
8. Não editar `src/integrations/supabase/*`, `src/routeTree.gen.ts`, `.env`.

## Pendências e próximos passos sugeridos (em ordem)
1. **Importação do Mercado Livre:** conectar Firecrawl (secret `FIRECRAWL_API_KEY`). Sem ele, o Mercado Livre bloqueia a leitura. Testar com 3 links reais (link curto de afiliado `mercadolivre.com/sec/...`, página `/p/MLB...` e anúncio `produto.mercadolivre.com.br/MLB-...`). Ajustar `parseHtml` se fotos não vierem.
2. **Fotos importadas:** hoje ficam como URL externa do Mercado Livre. Opcional: baixar no servidor e salvar no bucket `media`.
3. **Login social:** validar Google/Microsoft/Apple no app publicado.
4. **Notificações:** lembretes são in-app (enquanto o app está aberto). Opcional: e-mail via rotina agendada (rota em `src/routes/api/public/` + agendamento gerenciado).
5. **Relatórios oficiais Mercado Livre:** quando houver API autorizada, gravar em `performance_metrics` com `source = 'oficial'` (separado de `manual`).
6. **Mídia ao gerar fila:** permitir escolher mídias específicas por tarefa.
7. **PWA (instalar no celular):** manifesto + ícones apenas (sem service worker), se o dono pedir.

## Como testar
- `bun run test` (Vitest, regras em `src/test/`). Adicione um teste para cada regra nova.
- Teste ponta a ponta manual/automatizado: criar perfil → nicho → produto → grupo → campanha → gerar fila → publicar → relatório → métricas; repetir em 390px.
- Depois de testar, atualize `src/lib/test-report.ts` (aparece em `/diagnostics`) e `roadmap.md`.
