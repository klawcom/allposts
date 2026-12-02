# Prompt de continuidade — ALL POSTS (Antigravity)

Você vai continuar o desenvolvimento do ALL POSTS sem refazer o que já funciona. O dono do projeto não é desenvolvedor: tome as decisões técnicas, preserve o app funcionando e explique resultados em português simples. Antes de qualquer alteração, leia `README.md`, `AGENTS.md`, `roadmap.md`, `src/lib/test-report.ts` e as regras de memória do projeto. Ao terminar cada mudança, atualize testes, `src/lib/test-report.ts`, `roadmap.md` e este prompt.

## Estado atual (02/12/2026)

As 8 etapas originais estão implementadas. O app usa TanStack Start, React, Tailwind, Lovable Cloud e Supabase por meio dos clientes gerados. Todas as páginas privadas ficam em `src/routes/_authenticated/`.

- SEO corrigido: layout raiz mantém apenas metadados globais; páginas têm título, descrição e prévia próprios, com helper `src/lib/page-head.ts` nas telas privadas. Página inicial preserva ALL POSTS e acrescenta descrição do serviço no H1; login/cadastro/recuperação têm um único H1 por modo.
- Sitemap novo em `src/routes/sitemap[.]xml.ts`, usando `src/lib/sitemap.ts` e decisões obrigatórias `staticData.sitemap` em todas as rotas. Apenas `/` é incluída; `/auth`, `/reset-password`, sitemap e todo o bloco autenticado ficam excluídos. Recuperação tem `noindex, follow`. Não enumerar produtos/campanhas de usuários nem usar credenciais privilegiadas. `public/robots.txt` preserva os blocos anteriores e referencia `https://allpost.dev/sitemap.xml`. Canonical e og:url estão somente nas folhas públicas e apontam à própria página. Sem lastmod inventado.
- As quatro correções de SEO foram verificadas na prévia; precisam de nova publicação para chegar a `https://allpost.dev`. O estado `fixed` dos achados aguarda confirmação do scanner, não comprova indexação no Google. Resultado inicial registrado em `.lovable/reviews/seo.md`.

- Login por e-mail/senha com recuperação, Google, Microsoft e Apple. Login com Lovable foi removido. Retorno de login/OAuth em `/` (`/#`) redireciona automaticamente para `/dashboard` via `src/routes/index.tsx`, `src/routes/__root.tsx` e `src/lib/auth-redirect.ts` (sem travar na tela inicial).
- Dashboard com dados reais; nichos; perfis do Facebook apenas para organização; produtos com preços, desconto, links, foto e status.
- Importação de produto multi-afiliados por link curto ou completo (Mercado Livre, AliExpress, Shopee, TikTok Shop e Temu) em `src/lib/product-import.server.ts`, `src/lib/marketplace.ts` e `src/components/product-import-dialog.tsx` (`ml-import-dialog.tsx` mantido como reexport). Identificação automática da loja na lista e filtro de produtos em `src/routes/_authenticated/products.tsx`, tags nas mídias e frase de urgência adaptada por loja em `defaultPostText`. Quando a loja exige JavaScript ou bloqueia parcialmente (ex.: fallback sem Firecrawl), preserva título, fotos e exibe aviso para o usuário completar preço/descrição antes de salvar.
- Importação do Mercado Livre testada anteriormente com links reais (incluindo `https://meli.la/1gupBF5`). Importação do AliExpress validada pelo usuário no app com Firecrawl ativo (`_c3cXFWMd`, `_c4OQx6Lb`, `_c399nrPX`). Falta testar links reais de Shopee, TikTok Shop e Temu quando disponíveis.
- Grupos com cadastro, edição, filtros, seleção em lote (incluindo **Categorizar nicho (IA)**), CSV e colagem de links. Tanto o **Importar grupos** quanto o **Encontrar grupos** (`src/lib/group-discovery.ts`, `src/lib/group-discovery.functions.ts`, `src/components/group-discovery-dialog.tsx`) usam múltiplas consultas paralelas no Firecrawl Search (inclusive extraindo o grupo pai de posts públicos indexados) e categorizam o nicho de cada grupo com IA (`categorizeGroupNiches`), sempre mantendo nome e nicho editáveis antes de salvar. Resultados de busca são revisados pelo usuário; quando a visibilidade não está explícita, é obrigatório abrir o grupo e confirmar que é público. Regras e permissão comercial nunca são marcadas automaticamente.
- Busca direta nos marketplaces (`src/lib/marketplace-discovery.ts`, `src/lib/marketplace-discovery.functions.ts`, `src/components/marketplace-discovery-dialog.tsx`): botão **Produtos em alta** em Produtos para pesquisar itens ativos nacionais (mais vendidos, mais relevantes, mais virais, mais curtidos/avaliados ou ofertas) nas 5 lojas. No Mercado Livre, prioriza leitura ao vivo de `lista.mercadolivre.com.br/<termo>`, `/mais-vendidos` e `/ofertas`, além de filtrar páginas de pesquisa/categoria, anúncios pausados e compras internacionais; permite abrir na loja para gerar o link de afiliado ou importar diretamente editando o campo `Link de afiliado`.
- Campanhas com produtos × grupos, rodízio de textos, revisão, seleção de artes da biblioteca na campanha (`campaigns.selected_media_ids`) e por publicação (`scheduled_tasks.selected_media_ids` com herança por produto ou substituição explícita), fila com intervalos variados, prevenção de duplicidade, pausar/retomar/encerrar e usar novamente.
- Publicação assistida e Páginas oficiais (`src/routes/_authenticated/publications.tsx`, `src/lib/meta-pages.ts`, `src/lib/meta-pages.server.ts`, `src/lib/meta-pages.functions.ts`): para **Grupos**, mantém publicação assistida (copiar texto, copiar texto e abrir destino em 1 clique, editar texto inline com emojis e IA, escolher/baixar via Blob em `downloadMediaFile` ou copiar imagem em `copyImageToClipboard`, alerta quando falta URL com `safeExternalUrl` e confirmar resultado humano). Para **Páginas do Facebook**, suporta publicação imediata, agendamento nativo individual (inclusive atalho `Agendar (+15 min)` quando o horário venceu) e **agendamento automático em lote com 1 clique** (`Agendar toda a fila na Página` via `planPageScheduleTimes` e `eligibleBatchPageTasks`, ajustando horários vencidos/ausentes a partir de `+15 min` com intervalos configuráveis e enviando para o agendador oficial da Meta Graph API v22.0 sem depender de aba aberta), além de opção `+15 min` ao gerar fila em `campaigns.$campaignId.tsx`, sincronização de Páginas em `groups.tsx` e teste/guia em `settings.tsx` e `diagnostics.tsx`. Todas as Secrets continuam protegidas por `META_OWNER_EMAIL`/`META_OWNER_USER_ID`.
- IA e edição assistida: foco principal na geração de criativos (`defaultValue="creative"` em `ai.tsx`); legendas curtas com apenas CTA, link e tags (`formatVariationPost` e `defaultPostText`), marcando obrigatoriamente `@mercadolivre` para Mercado Livre e sem dizer "link de afiliado"/"comissão"/"#publi". Gerador enxuto (1/3/5), melhoria, análise, assistente e histórico usam `openai/gpt-6.1-sol` com JSON estrito em `src/lib/ai.server.ts`. Campos de edição possuem barra com seletor de emojis e botão de IA (`src/components/common/text-assist.tsx`) com opção de desfazer.
- Criativo 16:9 4K hiper-realista (`src/components/creative-studio.tsx`, `src/lib/creative.ts`, `src/lib/creative.functions.ts`): disponível em **IA → Criativo 16:9 4K** e no botão **Criativo** de cada produto. Usa a foto real do produto com `openai/gpt-image-2.5-sunburst` (`size: "3840x2160"`, fallback `1920x1088`, `quality: "high"`, JPEG 90%) e temas visuais por nicho (`resolveCreativeTheme`), inserindo no criativo título em letras grandes, CTA (`Compre Agora`, `Não Perca`, `Oferta Imperdível`), valores/descontos reais (`formatCreativePriceBadge`) e 3–4 destaques persuasivos curtos com alta legibilidade no celular; exporta exatamente **3840 × 2160 px (16:9 4K)** no navegador, salva na biblioteca privada e gera legenda curta pronta para postar. Nunca inventar dados nem preços.
- Mídia privada com URLs assinadas, calendário, relatórios com métricas manuais identificadas, configurações e diagnóstico.

## Regras que não podem ser quebradas

1. Nunca automatizar publicação em Grupos do Facebook, usar bots/extensões, capturar sessão ou contornar bloqueios; grupos são sempre confirmados por uma pessoa. Páginas do Facebook só podem publicar/agendar via API oficial da Meta (Meta Graph API) com Secrets no servidor protegidas por `META_OWNER_EMAIL`/`META_OWNER_USER_ID`.
2. Nunca armazenar senhas ou cookies do Facebook. A descoberta consulta somente resultados públicos da web; não acessa grupos privados.
3. A IA usa somente dados cadastrados e nunca inventa características, preços, avaliações, estoque ou garantias.
4. Não mostrar dados fictícios como reais. Métricas manuais ficam identificadas como “Registrado manualmente”.
5. Toda tabela privada nova precisa de `user_id uuid not null default auth.uid()`, RLS, políticas somente-dono e GRANT adequado.
6. Segredos somente no servidor, lidos com `process.env[...]` dentro do handler. Nunca expor chaves no navegador.
7. Manter pt-BR, R$, datas brasileiras e tema azul-marinho/azul elétrico definido por tokens.
8. Tudo deve funcionar no celular: testar a 390 px, sem rolagem horizontal, inclusive formulários, resultados e criativos.
9. Não editar arquivos gerados de `src/integrations/supabase/`, `src/routeTree.gen.ts` ou `.env`.
10. Antes de os créditos acabarem, sempre atualize este arquivo com um prompt detalhado suficiente para outra sessão continuar sem perder contexto.

## Verificações já realizadas

- Em 02/12/2026: Secrets da Meta conectadas no Lovable Cloud e 4 publicações reais validadas na Página `Achadinhos Virais Top` em `https://allpost.dev`.
- Em 02/12/2026: suíte completa (`bunx vitest run --maxWorkers=2`), `bunx tsc --noEmit`, `eslint` nos arquivos alterados e `bun run build` aprovados (92 testes em 17 arquivos, incluindo criativos 16:9 4K hiper-realistas 3840 × 2160 com CTA/preço/desconto/destaques legíveis, legendas curtas com `@mercadolivre` e remoção automática de termos de afiliado, agendamento em lote para Páginas em 1 clique, Meta Graph API, publicação assistida, download via Blob, sitemap seguro e busca de grupos/produtos).
- Verificação de SEO anterior na prévia: navegador testou `/`, `/auth`, `/reset-password`, `/sitemap.xml` e `/robots.txt` no desktop e a 390 px, com sitemap HTTP 200 contendo somente `https://allpost.dev/`.
- Busca real por “Ofertas e promoções”: encontrou um grupo público, salvou, leu na lista e o registro de teste foi removido.
- Criativo real da Creatina Dark Lab 300 g: imagem 1200 × 630 conferida, texto gerado, arquivo salvo e lido na Biblioteca de mídia; a arte quadrada do teste anterior foi removida.
- Busca de grupos e criativo verificados a 390 px sem rolagem lateral e sem erros de console.
- Importação do Mercado Livre testada com links reais e fotos.

## Próximos passos, em ordem

0. Publicar no Lovable a atualização com os criativos 16:9 4K hiper-realistas (com CTA, preços e legenda curta com `@mercadolivre`) e o agendamento automático em lote (1 clique) na Página; testar em `https://allpost.dev` (e conferir metadados/`/sitemap.xml` e revisão do app Meta quando quiser alcance público).

1. Publicar o app em URL própria e confirmar cadastro/recuperação de e-mail e login real com Google, Microsoft e Apple na URL publicada.
2. No navegador (inclusive a 390 px), validar visualmente a seleção de artes na campanha e na publicação assistida, a barra de emojis + IA nos formulários e a geração de criativos com diferentes temas por nicho.
3. Testar a descoberta de grupos com outros nichos e cidades. Se os resultados forem fracos, melhorar consultas e filtros sem inventar grupos nem confirmar visibilidade automaticamente. Firecrawl Search retorna candidatos; a leitura direta de páginas do Facebook pode ser recusada.
4. Avaliar com o dono outras dimensões de criativo somente se solicitado. Hoje o padrão obrigatório é 16:9 em 4K (`3840 × 2160 px`).
5. Opcional: copiar fotos externas importadas para o bucket privado `media` para reduzir dependência de URLs externas.
6. Relatórios oficiais do Mercado Livre somente quando houver integração autorizada; manter separados dos dados manuais.
7. Notificações por e-mail ou PWA somente se o dono pedir.

## Como continuar e testar

- Antes de editar localmente, execute `git pull origin main` para trazer mudanças feitas no Lovable; ao concluir e testar, faça commit e `git push origin main` sem reescrever histórico (`--force`, `rebase`, `amend`, `squash`), mantendo local, GitHub e Lovable sempre sincronizados.
- Consulte `roadmap.md` e conclua primeiro as pendências ainda abertas.
- Execute `bunx vitest run --maxWorkers=2`, `bunx tsc -b --noEmit` e `bun run build` após mudanças.
- Para regras novas, crie testes pequenos em `src/test/` com valores concretos.
- Teste o fluxo real com sessão: produto → grupo → campanha (escolhendo artes) → fila → publicação assistida (editando texto/emojis e escolhendo/baixando artes) → relatório. Para os recursos novos: buscar grupo → revisar visibilidade → salvar → reler na lista; produto com foto → gerar criativo escolhendo tema por nicho → conferir 1200 × 630 → abrir na biblioteca → copiar/baixar.
- Atualize `src/lib/test-report.ts`, `roadmap.md` e este arquivo antes de encerrar ou quando os créditos estiverem perto do limite. Sempre mantenha tudo sincronizado com github e lovable.
