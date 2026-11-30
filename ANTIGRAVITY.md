# Prompt de continuidade — ALL POSTS (Antigravity)

Você vai continuar o desenvolvimento do ALL POSTS sem refazer o que já funciona. O dono do projeto não é desenvolvedor: tome as decisões técnicas, preserve o app funcionando e explique resultados em português simples. Antes de qualquer alteração, leia `README.md`, `AGENTS.md`, `roadmap.md`, `src/lib/test-report.ts` e as regras de memória do projeto. Ao terminar cada mudança, atualize testes, `src/lib/test-report.ts`, `roadmap.md` e este prompt.

## Estado atual (30/11/2026)

As 8 etapas originais estão implementadas. O app usa TanStack Start, React, Tailwind, Lovable Cloud e Supabase por meio dos clientes gerados. Todas as páginas privadas ficam em `src/routes/_authenticated/`.

- Login por e-mail/senha com recuperação, Google, Microsoft e Apple. Login com Lovable foi removido.
- Dashboard com dados reais; nichos; perfis do Facebook apenas para organização; produtos com preços, desconto, links, foto e status.
- Importação de produto do Mercado Livre por link curto ou completo, com Firecrawl, leitura alternativa, IA, revisão de fotos e campos antes de salvar. O link `https://meli.la/1gupBF5` foi corrigido para usar o endereço final da página e recuperar a foto.
- Grupos com cadastro, edição, filtros, seleção em lote, CSV e colagem de links. O botão **Encontrar grupos** pesquisa por nicho, cidade, UF e palavras-chave usando Firecrawl Search. Resultados são revisados pelo usuário; quando a visibilidade não está explícita, é obrigatório abrir o grupo e confirmar que é público. Regras e permissão comercial nunca são marcadas automaticamente.
- Campanhas com produtos × grupos, rodízio de textos, revisão, fila com intervalos variados, prevenção de duplicidade, pausar/retomar/encerrar e usar novamente.
- Publicação assistida: copiar texto, abrir grupo/produto/mídia e registrar o resultado humano. Não existe publicação automática no Facebook.
- IA: gerador de 3/5/10 textos, melhoria, análise, assistente de campanha e histórico. Texto usa `openai/gpt-6.1-sol` com JSON estrito em `src/lib/ai.server.ts`.
- Criativo para Facebook: disponível em **IA → Criativo** e no botão **Criativo** de cada produto. Usa a foto real do produto com `openai/gpt-image-2.5-sunburst`, gera imagem e legenda, recorta no navegador para exatamente **1200 × 630 px**, salva na biblioteca privada e permite copiar texto, salvar texto e baixar imagem. Não inventar dados do produto.
- Mídia privada com URLs assinadas, calendário, relatórios com métricas manuais identificadas, configurações e diagnóstico.

## Regras que não podem ser quebradas

1. Nunca automatizar publicação no Facebook, usar bots/extensões, capturar sessão ou contornar bloqueios. A publicação é sempre confirmada por uma pessoa.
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

- 25 testes automáticos passando em 8 arquivos, incluindo filtros de grupos e o recorte exato de 1200 × 630.
- Busca real por “Ofertas e promoções”: encontrou um grupo público, salvou, leu na lista e o registro de teste foi removido.
- Criativo real da Creatina Dark Lab 300 g: imagem 1200 × 630 conferida, texto gerado, arquivo salvo e lido na Biblioteca de mídia; a arte quadrada do teste anterior foi removida.
- Busca de grupos e criativo verificados a 390 px sem rolagem lateral e sem erros de console.
- Importação do Mercado Livre testada com links reais e fotos.

## Próximos passos, em ordem

1. Publicar o app e confirmar cadastro/recuperação de e-mail e login real com Google, Microsoft e Apple na URL publicada.
2. Testar a descoberta de grupos com outros nichos e cidades. Se os resultados forem fracos, melhorar consultas e filtros sem inventar grupos nem confirmar visibilidade automaticamente. Firecrawl Search retorna candidatos; a leitura direta de páginas do Facebook pode ser recusada.
3. Avaliar com o dono outras dimensões de criativo somente se solicitado. Hoje o padrão obrigatório é 1200 × 630 px.
4. Opcional: copiar fotos externas importadas para o bucket privado `media` para reduzir dependência de URLs externas.
5. Opcional: permitir escolher mídias específicas ao gerar cada item da fila.
6. Relatórios oficiais do Mercado Livre somente quando houver integração autorizada; manter separados dos dados manuais.
7. Notificações por e-mail ou PWA somente se o dono pedir.

## Como continuar e testar

- Consulte `roadmap.md` e conclua primeiro as pendências ainda abertas.
- Execute `bunx vitest run --maxWorkers=2` e `oj typecheck -b --noEmit` após mudanças.
- Para regras novas, crie testes pequenos em `src/test/` com valores concretos.
- Teste o fluxo real com sessão: produto → grupo → campanha → fila → publicação assistida → relatório. Para os recursos novos: buscar grupo → revisar visibilidade → salvar → reler na lista; produto com foto → gerar criativo → conferir 1200 × 630 → abrir na biblioteca → copiar/baixar.
- Atualize `src/lib/test-report.ts`, `roadmap.md` e este arquivo antes de encerrar ou quando os créditos estiverem perto do limite.
