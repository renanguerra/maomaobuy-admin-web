# Painel: B2B + multiloja

Documentação central (decisões, contratos de API, fases): `maomaobuy-backend/docs/b2b-multiloja/`. Aqui fica só o que é do painel.

> **Situação (23/12/2026):** fases 0–5 na `main`. As seções seguem a ordem em que cada parte entrou. O menu e a página inicial de hoje estão em `CLAUDE.md` ("Áreas do painel").

## Fase 0: código (SKU) e margem mínima

- Formulário de produto: código ao lado do slug (só loja); margem mínima do atacado (%) no canal de venda, com a margem do preço de atacado sobre o custo. Vazio = padrão da configuração.
- Importação e edição em lote: campos `sku` e `minMarginBp` (pontos-base, 1500 = 15%). Ausente não mexe; `null` apaga.
- Configurações: `wholesale_min_margin_bp` em percentual.
- O backend recusa preço abaixo do piso para qualquer papel; o painel só mostra a mensagem.

## Fase 1: loja no endereço (A10a)

### Endereços

| Tipo | Endereço | Exemplos |
|---|---|---|
| Tela de loja | `/admin/<slug>/<tela>` | `/admin/br/pedidos/123`, `/admin/br` (pendências) |
| Tela da empresa | `/admin/empresa/<tela>` | `/admin/empresa` (Visão das lojas), `/admin/empresa/lojas`, `/admin/empresa/vendedoras`, `/admin/empresa/fornecedores`, `/admin/empresa/maovitrine`, `/admin/empresa/frete` (e Transportadoras, Embalagens), `/admin/empresa/administradores`, `/admin/empresa/configuracoes` |

- Telas de loja moram em `src/app/admin/[loja]/`. As listas estão em `src/services/admin/store-paths.ts` (`STORE_SEGMENTS`, `COMPANY_SEGMENTS`). **Slug de loja não pode ser nome de tela.**
- `/admin` vai para a última loja aberta.
- Link antigo (`/admin/pedidos/1`, e-mails, favoritos, código que ainda monta assim) é redirecionado pelo `src/proxy.ts` para a loja da página de onde se clicou (`Referer`); sem página de origem, a última loja aberta (cookie `admin_store`); senão `br`.
- Código novo monta o caminho com `storeHref(slug, '/admin/pedidos')`. A loja atual vem de `useAdminStore()` (`components/admin/StoreContext`).

### Loja na API

- `api()` (`src/services/api.ts`) manda `x-admin-store: <slug>` lido do endereço da página. Tela da empresa não manda.
- O proxy `/api` repassa o cabeçalho. A API decide acesso e papel por loja (`AdminStoreContextGuard`); o painel nunca escolhe a loja de outro jeito.
- `GET /stores/mine` (empresa) lista as lojas do admin: `{ id, slug, name, brandColor, features, role }[]`. Carregado uma vez no `StoreProvider`.

### O que a pessoa vê

- Seletor de loja no topo da barra lateral (`StoreSwitcher`). Trocar leva à mesma tela na outra loja (sem os filtros, que são da loja anterior). Não existe "todas as lojas".
- Faixa fina com a cor da loja (`brandColor`) no topo de toda tela; nome da loja no cabeçalho do celular.
- Menu sem os itens de recurso desligado na loja: CoinShop (`coinShop`), Influencers (`influencers`), Lojistas (`wholesale`), Recargas (`wallet`), Encomendas (`productRequests`). Mapa em `ITEM_FEATURE` (`AdminSidebar/menu.ts`).
- Loja sem acesso ou inexistente no endereço: tela "Sem acesso a esta loja" com as lojas da conta (`StoreGate`).
- Contadores do menu são da loja do endereço; trocar de loja descarta os da anterior. Tela da empresa mantém os da última loja e não busca.

### Limites conhecidos

- A busca geral (Ctrl+K) numa tela da empresa usa rotas de loja sem cabeçalho: vale a BR até `ADMIN_STORE_HEADER_REQUIRED=true` na API; depois disso, buscar a partir de tela da empresa falha. Resolver na fase 5 (A10b) junto com o cadastro de lojas.
- As páginas de impressão (`/impressao/*`) não têm loja no endereço: usam a BR. Entram na fase 5.
- Telas de loja viraram dinâmicas no build (segmento `[loja]`), sem efeito para o uso no painel.

### Testar sem o banco de produção

O painel local aponta para o banco de produção. Para ver a navegação, suba uma API falsa que responda `POST /v1/admin-auth/login` (`{ token, admin }`), `GET /v1/admin-auth/me`, `GET /v1/stores/mine` e `GET /v1/dashboard/work-queue` (`{ stages: [] }`), e rode o build com `ADMIN_API_URL` apontando para ela.

## Fase 2: cotações B2B

Contratos da API: `maomaobuy-backend/docs/b2b-multiloja/fase-2.md` (seção 5).

- Menu: "Cotações B2B" na área Operação (`b2bQuotes`, `/admin/<loja>/b2b`), só em loja com o recurso `b2b` (`ITEM_FEATURE`). `b2b` entrou em `STORE_SEGMENTS`.
- `/admin/<loja>/b2b` (`QuoteQueuePage`): contadores (`GET /b2b/queue/counts`), abas Sem responsável | Minhas | Todas, busca por código/cliente/e-mail, filtros no endereço (`fila`, `busca`, `pagina`). Urgente e "parada 24 h" aparecem por ícone. "Assumir" leva à mesa; se outra pessoa assumiu antes, a API responde 409 e a lista recarrega.
- `/admin/<loja>/b2b/<id>` (`QuoteDeskPage`, a mesa): cabeçalho com assumir, devolver, transferir (`GET /b2b/team`), urgência e encerrar; itens pedidos e observação; próximo passo; ofertas (`OffersSection`, diálogo de registrar oferta com fornecedor de `GET /suppliers?kind=PRODUCT`); propostas (`ProposalsSection`): uma por modo, rascunho editável (tipo, validade, sinal e prazos, frete estimado, itens com oferta, preço e custo, margem e mínima por linha), "Enviar" salva e envia, e a lista de problemas do 400 aparece no rascunho; versões enviadas só leitura, "Nova versão" copia a última. Linha do tempo com nota interna ou mensagem ao lojista.
- Sem TOTP: nada aqui move dinheiro (a margem mínima é conferida na API).
- Textos no namespace `b2bQuotes` dos dois dicionários.
- Conferido no navegador com API falsa: fila, mesa, envio bloqueado mostrando os problemas, item de menu só na loja com B2B.

## Fase 3: sinal e saldo (15/12/2026)

Contratos da API: `maomaobuy-backend/docs/b2b-multiloja/fase-3.md` (seções 5b e 5c). Backend: PRs #151 (a receber, retenção) e #153 (pedido no painel).

- Fila (`/admin/<loja>/b2b`): mais dois contadores, "Sinais vencendo em 24 h" e "Saldos vencidos" (vermelho quando > 0); os dois levam à lista já filtrada. Link "Sinais e saldos" no cabeçalho.
- `/admin/<loja>/b2b/a-receber` (`ReceivablesPage`, `GET /b2b/receivables`): abas Tudo | Saldo vencido | Saldo no prazo | Esperando sinal (`?filtro=`), cotação (link da mesa), lojista, o quê (sinal, saldo, total), valor (com o total), vencimento com selo "Vencido", link do pedido. Paginado.
- Mesa da cotação: a versão aceita mostra o pedido criado (situação, próximo pagamento e "Abrir o pedido").
- Pedido B2B (`/admin/<loja>/pedidos/<id>`): subtítulo "Pedido de proposta B2B"; cartão "Sinal e saldo" (cotação com link, sinal e quando foi pago, saldo em aberto e vencimento, sinal retido, próximo pagamento; aviso de que os itens só entram em pacote depois do saldo). Saldo vencido vira aviso no topo; sem a retenção ligada, o aviso diz o que falta (configuração e cláusula nos termos).
- "Cancelar retendo o sinal" (menu Mais ações): só aparece com saldo vencido, `depositRetentionEnabled` e papel FINANCE/SUPERADMIN. Fica desabilitado, com o motivo (`depositRetention.blockedReason`: carência de 7 dias, aviso ao lojista, condições aceitas), até a API liberar. A desistência no prazo é do portal; o prazo é a configuração `b2b_deposit_withdrawal_days`. Diálogo com TOTP e motivo; chama `POST /orders/:id/cancel-keeping-deposit`. O cancelamento comum de pedido B2B com saldo em aberto mostra como devolução só o que foi pago (o sinal).
- Textos: `b2bQuotes.receivables`, `b2bQuotes.counts.*`, `b2bQuotes.desk.order*` e `orders.detail.b2b` nos dois dicionários.
- Conferido no navegador com API falsa local (nunca o banco de produção): contadores, filtros da lista, pedido na mesa, cartão do pedido e o cancelamento retendo o sinal (corpo `{ totpCode, reason }`, cabeçalho `x-admin-store: br`).

## Revisão fases 0–2 (14/12/2026)

Revisão de #96, #97 e #99 contra `maomaobuy-backend/docs/b2b-multiloja/` (branch `feature/b2b-multiloja-f2-fechamento`). Conferido no navegador com API falsa local (nunca o banco de produção): mesa da cotação, rascunho, envio com problemas, cabeçalho `x-admin-store` em toda chamada de loja.

### Corrigido (#99, commit da revisão)

- Rascunho com linha sem preço ou sem quantidade: a API recusa até no rascunho (`unitPriceMinor` ≥ 1) e devolve a mensagem de validação em lista, que o painel mostrava como erro genérico. Agora a tela barra antes e diz qual linha.
- Margem e mínima de cada linha ficavam as de quando a mesa abriu; agora voltam do servidor ao salvar (o editor renasce quando os itens mudam). Os problemas do envio continuam visíveis junto da margem nova.
- Estimativa não manda sinal nem prazos; prazo do saldo só vai com sinal.
- "Nova proposta" só oferece o modo que ainda não tem proposta (uma por modo).
- Próximo passo: o prazo era lido em UTC e salvo como hora local, andando 3 h a cada salvar.
- Qualquer 409 na mesa (outra pessoa assumiu, enviou ou encerrou) recarrega a cotação.

### Conferido sem mudança

- Fase 0: código e margem batem com o DTO (mesmo padrão de SKU, 0–9999 pontos-base; ausente não mexe, `null` apaga).
- Fase 1: telas da empresa não mandam `x-admin-store`; trocar de loja remonta a árvore `[loja]` (nada de estado de uma loja na outra); contadores descartados na troca; link antigo vai para a loja do `Referer`, depois a do cookie, depois `br`.
- Dicionários pt-br e zh-hans com as mesmas chaves; todos os eventos da linha do tempo traduzidos.

### Aberto

| Gravidade | O quê |
|---|---|
| Alta (antes de `ADMIN_STORE_HEADER_REQUIRED=true`) | Embalagens (`/shipping-boxes`) e Transportadoras (`/shipping-table`, `/carrier-shipments/channels`) são telas da empresa, mas as rotas são de loja: sem o cabeçalho, dão 400 quando a exigência ligar. Decidir no backend (`@CompanyScope()`) ou mover as telas para a loja. |
| Média | Conflito com a `main` (#100 Destaques): `sale/SalePage.tsx` foi renomeado nos dois lados. Ao resolver, `destaques` vai para `app/admin/[loja]/destaques` e entra em `STORE_SEGMENTS`; o redirecionamento `sale → destaques` da `main` passa a montar `/admin/<loja>/destaques`. Sem isso, `/admin/destaques` é lido como loja "destaques" e abre "Sem acesso". |
| Média (backend) | A API aceita duas propostas no mesmo modo (`createQuote` não confere, sem índice único). O painel já esconde o modo usado. |
| Baixa | Tela de recurso desligado aberta pelo endereço (ex.: `/admin/<loja>/b2b` em loja sem B2B) abre; só o menu esconde. |
| Baixa | Fila de cotações: trocar de aba rápido pode deixar a resposta antiga por cima da nova. |
| Baixa | Diálogo de oferta lista os 100 primeiros fornecedores, ativos ou não. |
| Baixa | Margem mínima digitada inválida no produto vira "padrão" sem aviso. |

### Fechamento das pendências (14/12/2026)

| Pendência | Como ficou | Branch |
|---|---|---|
| Alta: Embalagens e Transportadoras chamavam rotas de loja | Resolvido no backend: `shipping-boxes`, `shipping-table` e `carrier-shipments/channels`/`simulate` viraram rotas da empresa (`@CompanyScope()`, backend #138). Varredura das telas da empresa (admins, embalagens, fornecedores, maoVitrine, transportadoras): todas as outras chamadas já eram de rotas da empresa. Sobra só a busca geral (`CommandPalette`) aberta a partir de tela da empresa, que já estava registrada para a A10b. | backend #138 |
| Baixa: margem mínima inválida virava "padrão" | Ao salvar (novo e edição), margem fora de 0–99,99 para com a mensagem "Margem mínima inválida…"; vazio continua sendo o padrão (`invalidMinMargin` em `product-form.ts`). | #96 |
| Baixa: tela de recurso desligado abria pelo endereço | `StoreGate` confere o recurso do item de menu do caminho (`featureOfPath` em `AdminSidebar/menu.ts`) e mostra "Não disponível nesta loja" com link para o início da loja. Vale para Coin Shop, influencers, lojistas, recargas, pedidos de produto e cotações B2B. | #97 |
| Média (backend): duas propostas no mesmo modo | API responde 409 e tem índice único (migração 25900). O painel já escondia o modo usado; um 409 recarrega a mesa. | backend #140 |
| Média: conflito com a `main` (Destaques) | Resolvido na branch `feature/b2b-multiloja-sync-main` (ver PR). | sync |

Conferido: lint (só os 4 avisos antigos), `tsc` e build em #96, #97 e #99. Sem conferência no navegador desta vez (o painel sem `.env` exige o login real).

Continuam abertos: fila de cotações com resposta antiga por cima da nova ao trocar de aba rápido; diálogo de oferta com os 100 primeiros fornecedores; quantidade/MOQ acima de 100.000 só recusada pela API (400).

### Ordem de mesclagem

#96 → #97 → #99 em `feature/b2b-multiloja` (empilhados). Depois trazer a `main` para `feature/b2b-multiloja` resolvendo o conflito de Destaques acima, e só então `feature/b2b-multiloja` → `main`, junto do backend.

## Fase 4: variação na proposta B2B (18/12/2026)

Contrato: `maomaobuy-backend/docs/b2b-multiloja/fase-4.md` §6b (backend #167, migração `26500`). Base do painel na fase 4: `feature/b2b-multiloja-f4` (criada da `main` em 18/12/2026).

- Mesa (`ProposalsSection`): linha de produto com variação mostra o seletor **Variação** (`VariantSelect`), com as opções de `productVariants` do detalhe (vem junto da mesa, sem chamada por linha).
  - Estoque por variação (`VARIANT`): "Escolha a variação", com o saldo de cada uma. Sem escolher, o envio lista o problema da API.
  - Saldo no produto: "Sem variação" é válido.
  - Variação indisponível aparece marcada; a API recusa no envio.
- O rascunho manda `variantId` por item (`null` sem variação). A versão nova e as versões enviadas mostram `SKU · Produto — Variação` (`itemLabel`).
- Variação que saiu do catálogo depois de salva continua visível no seletor ("Variação fora do catálogo") até trocar; salvar com ela dá 400.
- API antiga (sem `productVariants`/`variant`): a mesa fica como antes.
- Conferido no navegador com API falsa (`localhost`, sem banco): seletor, opções com saldo/indisponível e o `PUT` com `variantId`.

## Fase 4: A6, checkout por loja (18/12/2026)

Contrato: `maomaobuy-backend/docs/b2b-multiloja/fase-4.md` §4 (backend #168, migrações `24400`–`24600`).

O painel não muda nesta etapa:

- Pedidos e pacotes ganharam loja (`orders.store_id`, `packages.store_id`). Pedido de outra loja traz `charge` (moeda, valor cobrado e cotação congelada); na BR o campo não aparece.
- As rotas B2B respondem igual: a loja vem do próprio pedido e a cotação fica como conferência.
- Empresa vendedora (`sellers`): o cadastro é da A10b. O invoice comercial passa a ler o exportador dela quando a API expuser o vendedor no pacote (A10b).

## Fase 5: painel por loja (18/12/2026)

Contrato: `maomaobuy-backend/docs/b2b-multiloja/fase-5.md` §2 (backend #173). Listas, detalhe, ações, filas e busca de cliente já vêm só da loja do `x-admin-store`.

- Detalhe do pedido de outra loja: cartões **Cobrança** (moeda, valor cobrado na moeda com as casas dela via `moneyInCurrency`, cotação congelada `1 CNY = x MOEDA`) e **Empresa vendedora** (razão social, país, e-mail), lidos de `charge` e `seller`. Resumo e itens seguem em yuan (base interna). API sem os campos (BR ou versão antiga): a tela fica como antes.
- Só na BR (`useIsBrStore()`, `BR_STORE_ID = 10` em `StoreContext`): pedido montado pela equipe (`/admin/<loja>/pedidos/novo`, botões na lista, na ficha do cliente, na encomenda e no Ctrl+K), cupons (item de menu) e crédito manual na carteira do cliente. Aberto pelo endereço em outra loja, `StoreGate` mostra "Não disponível nesta loja" (`isBrOnlyPath` em `AdminSidebar/menu.ts`). Nenhuma regra nova: a API já recusa fora da BR.
- Pedido ou pacote que dá 404 (de outra loja, link antigo, troca de loja no detalhe): "Não encontrado nesta loja" com link para a lista da loja (`NotFoundInStore`). A tela não diz se o registro existe em outra loja.
- Conferido no navegador com API falsa local (nunca a produção): pedido da BR sem os cartões novos, pedido da MaoBloom com Cobrança e Vendedora, 404 ao abrir o pedido da MaoBloom na BR, cupons e "novo pedido" fora da MaoBloom e presentes na BR.
- Aberto: no pedido de outra loja o cancelamento ainda se chama "Cancelar pedido (devolve saldo)", mas o estorno vai pelo meio original (A7). Ajustar o texto quando a API expuser como o pedido devolve.

## Fase 5: cadastros da empresa e das lojas, A10b (19/12/2026)

- Área nova **Empresa** no menu (só SUPERADMIN): **Lojas** (`/admin/empresa/lojas`) e **Empresas vendedoras** (`/admin/empresa/vendedoras`). `empresa` entrou em `COMPANY_SEGMENTS`, então essas telas não mandam `x-admin-store`; a loja editada vai no caminho da API (`/stores/:slug`).
- **Cadastro da loja** (`/admin/empresa/lojas/<slug>`): idiomas, moedas, margem, países, vendedora, remetente e recursos. Grava com TOTP e só manda o que mudou. A tela espelha as recusas do backend (vendedora para ativar, tema para ligar fora da BR) e mostra os `warnings` (país com endereço ativo). Na BR só nome, cor e remetente; o resto fica "Só leitura". Mudança vale em até 5 minutos.
- **Identidade dos e-mails** (`/admin/empresa/lojas/<slug>/emails`): tema (logo PNG por URL presignada, cores com o contraste AA calculado igual ao backend, fonte da lista fechada, cantos, rodapé e assinatura por idioma, redes, link de ajuda) e prévia pela API com o rascunho (PT/EN, celular/computador). O teste usa o tema salvo. Na BR, publicar ainda exige `emails:build` + `emails:push`.
- **Meios de pagamento** de loja fora da BR: só ativo/desativado, "Onde vale" (países, moedas, parcelas) e taxa por parcela do provedor, os dois com TOTP. A BR não mudou.
- **Invoice comercial:** com `seller` no pacote, o exportador padrão é a empresa vendedora; sem ele (BR), o de sempre.
- Criar a linha de meio de pagamento de uma loja nova ainda é pelo backend (sem tela).

## Ganhos rápidos de navegação (19/12/2026)

Do estudo de organização do painel multiloja (R1–R7). Só painel.

- **Busca geral (Ctrl+K):** as telas seguem o menu (papel, recursos da loja e "só BR", via `visibleAreas`). O último acesso guarda o endereço com a loja e mostra o nome dela quando é de outra loja; antes, abria na loja de onde se clicava. Grupo "Lojas" com "Ir para a loja X" (mesma tela na outra loja).
- **Só BR:** Boxes e Leve junto entraram em `BR_ONLY_ITEMS`/`BR_ONLY_PATHS` (fase 4, A3). O filtro de canal da lista de pedidos só aparece com o recurso `wholesale` ou `b2b`.
- **Seletor:** "Empresa" (não mais "Empresa (todas as lojas)"); para o SUPERADMIN, é a primeira opção e leva a `/admin/empresa/lojas`. Com uma loja só e sem acesso à empresa, mostra só o nome.
- **Onde se está:** `StoreBadge` (nome e cor da loja, ou "Empresa" em cinza) no topo de toda tela do desktop e no cabeçalho de todo diálogo com campo TOTP (`Modal` detecta `autocomplete="one-time-code"`).
- **Área "Loja" virou "Catálogo"** nos dois dicionários.
- **Pendências:** etapas do papel primeiro (`ROLE_STAGES`), etapas zeradas recolhidas em "n etapas sem nada pendente", e faixa B2B (loja com `b2b`) com os números de `/b2b/queue/counts`, levando à fila ou a Sinais e saldos já filtrada.

## Contexto Empresa (19/12/2026)

Mudanças estruturais do estudo de navegação (E1–E7), só no painel.

- **E2 · Contexto Empresa:** Fornecedores, maoVitrine, Frete (as 5 abas), Administradores e Configurações (com Serviços adicionais) foram para `/admin/empresa/…`. O `proxy.ts` redireciona o endereço antigo (308), inclusive o de loja (`/admin/br/frete/simular` → `/admin/empresa/frete/simular`); a lista está em `MOVED_TO_COMPANY` (`store-paths.ts`) e os nomes antigos continuam reservados para slug. A barra da empresa tem as próprias áreas e "Voltar para <loja>"; o menu da loja tem "Da empresa ↗" para quem usa Fornecedores ou Frete e não é SUPERADMIN.
- **E3 · Visão das lojas** (`/admin/empresa`, início da empresa; só para quem tem mais de uma loja): por loja, o que está com o time, o que atrasou, o que espera o cliente e o B2B, com "Abrir na loja". Só leitura; uma chamada de `/dashboard/work-queue` (e `/b2b/queue/counts`, se a loja tem B2B) por loja, com o `x-admin-store` de cada uma. O seletor leva "Empresa" para cá.
- **E4 · Área B2B:** Cotações B2B, Sinais e saldos (`/admin/b2b/a-receber`) e Lojistas saíram de Operação e Clientes; a área some sem `b2b` e `wholesale`. As Pendências por papel e a faixa B2B vieram nos ganhos rápidos (R6).
- **E1:** com o backend filtrando (`costs`, `site-notices`, `email-deliveries` pela loja; `finance` só em loja com `wallet`), o aviso `AllStoresNotice` saiu e Reembolsos some fora da loja com carteira, como Recargas.
- **E7:** regra de lugar no `CLAUDE.md` e no tipo de `menu.ts` (`CheckedMenuArea`): área de loja só aceita endereço de `STORE_SEGMENTS`, área da empresa só `/admin/empresa/…`.
- **E5 · Acessos por loja** (`/admin/empresa/acessos`, Pessoas e acessos): matriz admin × loja × papel de `GET /admin-store-access`. Mudar uma célula abre o diálogo com TOTP; papel → `PUT /admin-store-access/:adminId/:loja`, "Sem acesso" → `POST …/revoke`. Superadmin da conta aparece como "Todas as lojas", sem seletor.
- **E6 · Configurações da loja** (`/admin/<loja>/ajustes`, Ajustes da loja): só as chaves de loja (`GET /settings/store`), com o valor da loja ou o da empresa; editar grava o da loja (`PUT`), "Voltar ao da empresa" apaga (`DELETE`). Em Configurações da empresa, a chave de loja leva "Padrão das lojas".

## Organização do painel: Frete, Catálogo, seletor e loja inativa (19/12/2026)

Decisões do dono no estudo de organização (19/12/2026). Branch `feature/b2b-multiloja-f5-organizacao-painel`.

- **Frete e Configurações divididos.** O que é da empresa fica só em Empresa: transportadoras, modalidades, linhas e preços (`/admin/empresa/frete` e abas) e as Configurações gerais. O que muda por loja fica em **Ajustes da loja**:
  - **Configurações da loja** (`/admin/<loja>/ajustes`, E6): hoje só `order_stock_reservation_minutes` (tempo de reserva).
  - **Frete da loja** (`/admin/<loja>/ajustes/frete`, novo): quais modalidades a loja oferece no site (`shipping_modalities.store_ids`, fase 4 A8). Lê `GET /shipping-table` e grava com `PUT /shipping-table/modalities/:id` mandando a modalidade inteira e a nova lista `storeIds` (rota da empresa, sem TOTP; escrevem WAREHOUSE, FINANCE e SUPERADMIN). A API exige uma loja por modalidade: a última não sai por aqui.
  - Preço ou regra de frete **por loja** não existe no backend (linha e markup são da empresa); fica anotado no PR, sem rota nova.
  - Endereços antigos continuam redirecionando (308, `MOVED_TO_COMPANY`): `/admin/frete`, `/admin/<loja>/frete/…`, `/admin/<loja>/configuracoes` → `/admin/empresa/…`.
- **Catálogo:** o grupo "Loja" do menu (produtos, categorias, vitrine…) chama-se "Catálogo" (`sidebar.areas.store`) em pt-BR e zh-Hans (商品目录).
- **Seletor de loja:** só o nome da loja com a faixa da cor dela, sem rótulo à vista (o "Loja" ficou só para leitor de tela). "Empresa" continua como opção.
- **Loja inativa:** `GET /stores/mine` traz `isActive: false` (backend #177). No seletor a opção vira "Nome (inativa)" (com o nome sozinho, um selo "inativa"); dentro da loja, toda tela mostra o aviso "<loja> está inativa" (`AdminShell`). `isActive` ausente = ativa (backend antigo).
- **Meio de pagamento:** loja fora da BR com `GET /payment-methods` vazio mostra "Configurar meio de pagamento", que abre o diálogo com TOTP (provedor e motivo opcionais) e chama `POST /payment-methods/setup` `{ totpCode, reason?, providerName? }` com o `x-admin-store` da loja. Os meios entram desligados; a resposta é a lista nova. Na BR o botão não aparece (a API recusa).

## Fase 5: atacado com faixas de preço e anexo na mesa (19/12/2026)

Backend: PR do backend #179 (`fase-5.md` §14). Branch `feature/b2b-multiloja-f5-atacado-recursos`.

- **Produto, canal de venda (atacado ou os dois):** campo "Vender de quantas em quantas" (`wholesaleQuantityStep`; vazio = 1) e "Faixas de preço por quantidade": até 3 linhas (a partir de N un., preço por unidade), cada uma com a margem da faixa ao lado. "Adicionar faixa" some na terceira. Linha sem quantidade ou sem preço não vai. O backend recusa faixa fora de ordem e faixa abaixo da margem mínima (D2), e a mensagem da API aparece no aviso. Só varejo apaga faixas e incremento. `AdminProduct` ganhou `wholesalePriceTiers` e `wholesaleQuantityStep`.
- **Mesa da cotação:** a linha livre com anexo mostra a foto em miniatura (ou um clipe para PDF), com tamanho, e abre em outra aba. A URL é curta (bucket privado): recarregar a mesa gera outra. Sem URL, aparece "Anexo indisponível agora".
- Edição em lote e importação de produtos não mexem em faixas nem no incremento (ficam como estão).
- Conferido no navegador com API falsa local (scratchpad da sessão, não commitada): faixa abaixo da margem recusada com a mensagem da API, faixa válida salva, foto e PDF na mesa.

## Fase 5: invoice padrão e comprovantes B2B (19/12/2026)

Pedido do dono: um commercial invoice só, para o site e para o B2B, com uma caixa por campo e sem perder nenhum campo dos modelos antigos. Backend: `fase-5.md` §15.

- **Um layout** (`src/components/admin/CommercialInvoice/`): `invoice-fields.ts` (catálogo, conjuntos por despachante), `commercial-invoice.ts` (`invoiceDocument` → planilha), `InvoiceSheet.tsx` (a mesma folha em HTML, que vira PDF). Os modelos DETAILED, SIMPLE, ABC_LEO e MIYU saíram; os conjuntos de mesmo nome sobram como pontos de partida.
- **Diálogo do pacote** (site e B2B): "Conjunto" + "Escolher campos"; "Salvar como padrão da loja" grava em `PUT /invoice-settings` (armazém e SUPERADMIN). Botões: baixar planilha, abrir PDF (`/impressao/invoice`, o invoice vai pelo `localStorage` e é apagado ao abrir), anexar planilha ao pacote. Conjunto Miyu sugere o exportador HiMao, como antes.
- **Comprovantes B2B**: no pedido B2B, cartão "Sinal e saldo" lista os pagamentos (`GET /b2b/orders/:id/receipts`) com o PDF de cada um e "Todos em PDF" (`/impressao/comprovante-b2b?pedido=&loja=&pagamento=`, loja no cabeçalho porque a folha fica fora de `/admin/<loja>`). Bilíngue EN/PT, valores em fen como texto.
- Dinheiro: totais do invoice em `BigInt`, formatação por texto (`formatMinor`); `number` só na célula da planilha.
- Conferido com API falsa local (scratchpad, não commitada): os cinco conjuntos geram planilha válida (ABC Leo sem frete), PDF do invoice e do comprovante na tela de impressão.

### Campos e de onde vieram

Sempre entram: título, descrição em inglês, quantidade, valor unitário, total da linha e total do invoice.

| Campo (chave)                                                         | Veio de                  | DETAILED | Starlink | ABC Leo | Miyu |
| --------------------------------------------------------------------- | ------------------------ | -------- | -------- | ------- | ---- |
| Rótulos bilíngues (`bilingual`)                                       | DETAILED                 | ✓        |          | ✓       | ✓    |
| Nº do invoice (`invoiceNumber`)                                       | DETAILED                 | ✓        | ✓        | ✓       |      |
| Data (`date`)                                                         | DETAILED                 | ✓        | ✓        | ✓       | ✓    |
| Conhecimento (`waybill`)                                              | DETAILED                 | ✓        | ✓        | ✓       | ✓    |
| Exportador: empresa, endereço                                         | DETAILED                 | ✓        | ✓        | ✓       | ✓    |
| Exportador: CEP, contato, telefone                                    | DETAILED                 | ✓        |          | ✓       | ✓    |
| Destinatário: empresa, contato, endereço, CEP, telefone, CPF/CNPJ, IE | DETAILED                 | ✓        | ✓        | ✓       | ✓    |
| Destinatário: e-mail                                                  | DETAILED                 | ✓        | ✓        | ✓       |      |
| Destinatário: cidade (`consignee.city`)                               | **Miyu**                 |          |          |         | ✓    |
| País de origem                                                        | DETAILED                 | ✓        |          | ✓       | ✓    |
| País de exportação (`exportCountry`)                                  | **ABC Leo**              |          |          | ✓       |      |
| País de destino (`destinationCountry`)                                | **ABC Leo** (e Miyu)     |          |          | ✓       | ✓    |
| Modo de envio (`shippingWay`)                                         | **Starlink**             |          | ✓        |         |      |
| Incoterm (`terms`)                                                    | DETAILED                 | ✓        | ✓        |         |      |
| Volumes (`numberOfUnits`)                                             | DETAILED                 | ✓        |          | ✓       |      |
| Item: nº da linha (`item.lineNumber`)                                 | **Starlink**             |          | ✓        |         |      |
| Item: nome em chinês                                                  | DETAILED                 | ✓        |          |         | ✓    |
| Item: foto (`item.photo`)                                             | **Miyu**                 |          |          |         | ✓    |
| Item: modelo (`item.model`)                                           | **Miyu**                 |          |          |         | ✓    |
| Item: marca                                                           | DETAILED                 | ✓        |          |         | ✓    |
| Item: elétrico/magnético                                              | DETAILED                 | ✓        |          |         |      |
| Item: HS, material, uso                                               | DETAILED                 | ✓        | ✓        | ✓       | ✓    |
| Item: unidade (`item.unit`)                                           | **Starlink** (e ABC Leo) |          | ✓        | ✓       |      |
| Frete declarado (`freight`)                                           | DETAILED                 | ✓        | ✓        |         | ✓    |
| Motivo da exportação                                                  | DETAILED                 | ✓        | ✓        |         |      |
| Declaração                                                            | DETAILED                 | ✓        | ✓        |         | ✓    |
| Assinatura (`signature`)                                              | DETAILED                 | ✓        | ✓        | ✓       | ✓    |
| Assinatura do comprador (`buyerSignature`)                            | **Starlink**             |          | ✓        |         |      |
| Carimbo (`stamp`)                                                     | **ABC Leo**              |          |          | ✓       |      |

Aba "Documentos" no portal (`f5-documentos`, 19/12/2026; `fase-5.md` §15.1): o lojista abre em `/compras/<id>` os mesmos comprovantes, pela rota do portal `GET /b2b/orders/:id/documents`, e baixa o invoice anexado ao pacote (o arquivo `commercial-invoice-<pacote>.xlsx` do botão "Anexar"; outro nome não aparece lá). **O portal tem cópia de `InvoiceSheet.tsx` e `payment-receipt.ts`** (`maomaobuy-b2b/src/components/documents/`): mudou a folha ou o comprovante aqui, muda lá também, e não renomeie o arquivo anexado.

## Vitrine e curadoria da MaoBloom (28/12/2026)

Contratos: `maomaobuy-backend/docs/b2b-multiloja/fase-6-maobloom.md` ("Curadoria das coleções"). Só fora da BR (`useIsBrStore`).

- Produto → **Vitrine da loja** (`ProductStorefrontSection`): publicar nesta loja, origem, nota de curadoria e ficha técnica por idioma.
- Categorias → **Curadoria**, nas categorias do tipo coleção (`/admin/<loja>/categorias/<id>/curadoria`): situação, abertura, ordem, protagonistas, notas, composições e link de prévia. Salva tudo de uma vez com a versão lida; 409 se outra pessoa salvou antes.
- Lógica do rascunho em `curation-draft.ts`, testada em `tests/curation-draft.test.mjs`.
