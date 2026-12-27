@AGENTS.md

## Git workflow

- Never commit directly to `main`. Before starting any new feature or code change (each new chat/task), create a new branch from `main`.
- Sync first: `git checkout main && git pull` before branching off.
- Branch naming: `feature/<short-description>` for features, `fix/<short-description>` for bug fixes.
- Each task gets its own branch; do not reuse a branch left over from an unrelated task.

## Áreas do painel (novo menu, 22/12/2026)

- O menu (`components/admin/AdminSidebar/menu.ts`) é uma lista única de itens, sem áreas nem grupos. **Loja** (`/admin/<loja>/…`): Início, Pedidos, Envios, Clientes, Produtos, Divulgação, Frete, Finanças e, no rodapé, Ajustes da loja (engrenagem). Cada item é um hub (`STORE_GROUPS`): as telas dele viram abas (`HubTabs`), por exemplo Pedidos = Pedidos | Encomendas | Cotações de atacado; Envios = Envios | Sem envio; Produtos inclui Fornecedores. O contador do item soma os badges das telas dele (`usePendingCounts`).
- Atacado não é item próprio: cotações em Pedidos, lojistas em Clientes, recebíveis em Finanças.
- **Telas compartilhadas** (`isSharedPath`): Frete (`/admin/empresa/frete`, transportadoras, embalagens) e Fornecedores moram na empresa, mas abrem com o menu da loja atual (`current ?? lastStore`) e o selo "Vale para todas as lojas".
- **Empresa** sai do menu lateral: fica no menu da conta (avatar no rodapé), junto com "Trocar de loja" (só com mais de uma loja), tema, idioma e sair. Trocar de loja é de propósito um passo a mais. No contexto da empresa (`COMPANY_GROUPS`: Visão das lojas, Lojas e vendedores, Pessoas e acessos, maoVitrine, Ajustes gerais) o topo tem "Voltar para <loja>".
- Sem divisão por papel no menu: um ou dois operadores fazem tudo. `canSeeMenuItem` só esconde tela só de SUPERADMIN; quem pode gravar continua em `canWrite` (`roles.ts`). Sem Fixados (últimos acessos continuam em `panel-prefs.ts`).
- **Início** (`app/admin/[loja]/HomePage.tsx`, `components/admin/Home/`): busca grande (abre o Ctrl+K por `openSearch()`), cotar frete rápido (`/shipping-table/simulate`, ¥ e ≈ R$), câmbio e conversor (`GET /exchange-rates/brl`, `@CompanyScope()` no backend) e ações rápidas (montar pedido, novo produto, importar, novo cupom, creditar pagamento → ficha do cliente com `?acao=creditar`). Nada de cartões de pendências: o contador fica só no menu.
- **Loja no endereço (fase 1, 10/12/2026):** telas de loja em `/admin/<slug>/…` (`app/admin/[loja]`), telas da empresa em `/admin/empresa/<tela>` (`app/admin/empresa`). Link antigo sem loja, e o endereço antigo de tela que foi para a empresa (`MOVED_TO_COMPANY`), são redirecionados pelo `proxy.ts`. Código novo usa `storeHref` e `useAdminStore`. Detalhe em `docs/b2b-multiloja.md`.
- Ajustes da loja são abas (Meios de pagamento | Modalidades da loja | Configurações). Frete é um item só (`also` + prefixo): Modalidades e linhas (`/admin/empresa/frete`), Transportadoras (`/admin/empresa/transportadoras`), Simular (`/admin/empresa/frete/simular`), Embalagens (`/admin/empresa/embalagens`) e Desempenho (`/admin/empresa/frete/desempenho`).
- Abas por endereço usam `RouteTabs`/`HubTabs`. Serviços adicionais saiu do menu (lista vazia desde 14/11) e abre por um link em Configurações (`/admin/empresa/servicos-adicionais`), só SUPERADMIN.
- Frete (30/11/2026): cada modalidade mostra as linhas dela; linha exige transportadora, modalidade e quem entrega (linhas antigas aparecem em "a completar"). Transportadoras é o cadastro de fornecedor de frete (API e endereço de recebimento, editados no formulário de fornecedor). No diálogo da linha, as notas internas (não vão para o site) ficam recolhidas.
- Pacote: escolher a linha (`useDispatchFields`, opções agrupadas por modalidade) define modalidade, transportadora e quem entrega. Despacho e correção usam `DispatchDialog` (linha, endereço da transportadora com copiar, rastreio; custo real só se a linha mudar). O cartão Envio (`CarrierShipmentSection`) tem estado + linha no cabeçalho, linha do tempo, Códigos | Volume | Frete com resultado, imposto como pendência e o resto recolhido; as ações de envio ficam nele, não no cabeçalho da página.
- Tela nova entra em `ITEMS` e num hub de `menu.ts`, nos dois dicionários (`sidebar.items`) e, se só alguns papéis escrevem, em `roles.ts`. Hub sem tela visível some.
- **Regra para tela nova (onde ela mora):**
  1. De quem é o dado? Sem `store_id`, ou servindo várias lojas: Empresa (`/admin/empresa/…`, rota `@CompanyScope()`). Com loja: Loja. Tela da empresa usada no dia a dia da loja (como Frete e Fornecedores) entra num hub da loja e em `isSharedPath`.
  2. Só existe com um recurso? Entra em `ITEM_FEATURE` (ou `BR_ONLY_ITEMS`/`BR_ONLY_PATHS`) e na área do recurso. Menu, Ctrl+K e `StoreGate` usam a mesma regra.
  3. É fila do dia, cadastro ou configuração? Fila: aba no hub do assunto, com contador no work-queue se tiver prazo. Cadastro: hub do assunto. Configuração: Ajustes da loja ou Ajustes gerais, nunca no meio da operação.
  4. É assunto de uma tela que já existe? Vira aba (`RouteTabs`), e as abas de uma tela nunca misturam contexto.
  5. Quem escreve? `canWrite` em `roles.ts`.
  6. Não crie item novo no menu da loja (são 8 + Ajustes): tela nova vira aba de um hub. Item novo só com o aval do usuário.
- Escopo por loja no backend (PR do backend #178, 19/12/2026): Custos e lucro, Avisos e E-mails enviados filtram pela loja do endereço; Reembolsos e Recargas só existem em loja com `wallet` (`ITEM_FEATURE`). Tela de loja não mostra dado de outra loja: se o backend ainda não filtra, a tela vai para a empresa.
- Frete da loja (19/12/2026): `/admin/<loja>/ajustes/frete`, em Ajustes da loja, liga e desliga as modalidades da loja (`storeIds` da modalidade). Linhas, preços e transportadoras continuam só na empresa. Troca de loja (menu da conta): só nome + faixa de cor; loja com `isActive: false` aparece "(inativa)" e as telas dela mostram o aviso.
- Configurações (E6): chave `scope: 'STORE'` tem o padrão em Configurações da empresa (marcada "Padrão das lojas") e o valor da loja em Ajustes da loja › Configurações da loja (`/admin/<loja>/ajustes`, `GET/PUT/DELETE /settings/store`). Hoje só `order_stock_reservation_minutes`.
- Acessos por loja (E5): `/admin/empresa/acessos`, matriz admin × loja × papel (`/admin-store-access`), só SUPERADMIN, com TOTP. O SUPERADMIN da conta acessa todas e não tem papel por loja.
- Últimos acessos ficam no `sessionStorage` (levam nome de cliente, saem no logout), por admin: `services/admin/panel-prefs.ts`.
- Busca geral (`CommandPalette`, Ctrl+K) usa a busca das listas (`/orders`, `/packages`, `/users`, `/products`) e só mostra o que o papel vê no menu.
- Configurações (`/admin/empresa/configuracoes`, Ajustes gerais): nome, assunto e unidade em `empresa/configuracoes/settings-catalog.ts` + `settings.names` nos dicionários. Chave sem cadastro aparece com o nome técnico.
- Ficha do cliente: link a partir de pedido, pacote ou encomenda usa `customerHref` (`?de=`), para o "voltar" levar de onde se veio.

## Vitrine da home (14/11/2026)

- Uma página por assunto (o hub de cada uma está em `menu.ts`):
  - **Categorias** (`/admin/categorias`, hub Produtos): o cadastro de categorias e, embaixo, foto e ordem dos atalhos da home (`CategoriesTab`).
  - **Feedbacks** (`/admin/vitrine/feedbacks`, hub Divulgação): aba Avaliações ("Quem já recebeu" da home, 24/12/2026: aprovar as do site e cadastrar o que veio por WhatsApp ou Instagram, `/customer-reviews`) e aba Posts do Instagram (fora da home desde 01/12).
  - **Avisos** (`/admin/avisos`, hub Divulgação).
  Tudo fala com `/home/*` no backend.
- Feedbacks e fotos de categoria gravam sem TOTP desde 26/11/2026 (rotina); avisos do site continuam pedindo. Imagens sobem por PUT presignado (`ImageUploadField`, alvo `BANNER`/`CATEGORY`/`FEEDBACK`) e só valem depois de salvas.
- Feedback só vai ao site com a autorização do cliente marcada. Banner e prateleiras escolhem só produtos da loja de varejo (o backend recusa CoinShop, "Leve junto" e só atacado).
- O cadastro de produto tem idioma, estado (lacrado/avulso) e conteúdo da caixa — alimentam o card e os filtros da loja.
- Textos do painel ficam nos dois dicionários (`pt-br.ts` e `zh-hans.ts`, namespace `storefront`).

## TOTP (26/11/2026)

- TOTP só em dinheiro, cancelamento, preço, permissão e conta. Ações de rotina passam `requireTotp={false}` no `ActionDialog`/`OrderAmountDialog`: aprovar pacote, peso e medidas, despachar, corrigir rastreio; aprovar pedido, pedir aprovação ao cliente, frete estimado do pedido; vitrine (feedbacks e categorias).
- A regra vem do backend (`AdminRoutineActionDto`); não ligue TOTP no painel em ação cujo DTO não pede, nem desligue onde pede.
- 08/12/2026: ajuste manual de status do pacote, criar envio e despachar pela transportadora também sem TOTP (com confirmação). Exceções: o ajuste com frete ainda não pago pede TOTP (pode dar o frete por pago); cancelar envio na transportadora continua com TOTP.

## Destaques (era Sale, desde 12/12/2026)

- `/admin/<loja>/destaques` (hub Divulgação, papel CATALOG): põe o produto em destaque ou em sale. Na sale, o preço atual vira o "antes"; tirar da sale volta a ele. O site mostra os dois em "Ofertas e destaques". `/sale` redireciona.
- Lista de produtos tem busca por nome/slug. Invoice: "Gerar invoice" também nas ações do pacote, em qualquer modalidade; anexar ao pacote deixa visível para o cliente.


## 3CQ: declaração pela maoVitrine

- A declaração da 3CQ é o produto da maoVitrine, que o backend espelha lá ao salvar (`POST /vitrine/products/:id/sync-3cq` repete o envio). O produto da loja aponta para um produto da vitrine: na ficha (`ProductVitrineSection`), no `VitrinePicker` dos diálogos de frete e envio, ou em lote. O vínculo manual (`ThreeCqLink.tsx`) só vale para produto que ainda não aponta para a vitrine.
- No diálogo de envio pela 3CQ os nomes, o NCM e o valor vêm da vitrine e são só leitura; só o peso é editado. Item sem produto da vitrine, ou com ele desativado ou não sincronizado, desliga o botão. Os avisos (2 iguais/5 SKUs, CIF acima de US$ 50, preço do SKU diferente do pago, marca) vêm do backend e não bloqueiam.
- O cartão Envio desconta do resultado o imposto que a 3CQ debitou do saldo (`threeCq.taxCnyMinor`).
- Imposto cobrado junto com o frete (02/12/2026): linha com modo "Cobrado com o frete (3CQ)" (`WITH_FREIGHT`) avisa na cotação (`FreightQuoteDialog`) que salvar cria o pedido na 3CQ para o imposto exato. O cartão Envio mostra "Impostos de importação" cobrados e o pedido reservado (esperando pagamento, usado ou cancelado); o diálogo de envio avisa que vai despachar a reserva (ou cancelá-la, se a linha for outra). O resultado do frete já fecha: o recebido inclui o imposto cobrado e o imposto debitado lá continua descontado.
- Definir frete e Trocar linha (03/12/2026): `FreightCarrierPanel` mostra o custo pela tabela e pela API (`/packages/:id/carrier-quotes`, API como padrão enquanto ninguém digita), e na linha `WITH_FREIGHT` os produtos com o SKU da vitrine (escolhido ali mesmo) e o resumo frete + imposto estimado = total. Produto sem vitrine ou linha que recusa o pacote (ex.: só CPF com pacote no CNPJ) desligam o Salvar. Linha com "Só entrega para CPF" (`cpfOnly`) no cadastro de linhas.

## 3CQ: linhas da declaração e lote da maoVitrine (08/12/2026)

- Composição (`components/admin/ThreeCq/DeclarationComposition.tsx`): as linhas do pedido na 3CQ. Padrão = cada produto pelo produto da maoVitrine dele, juntando o que cai no mesmo SKU. "Montar linhas" grava no pacote (`PUT /packages/:id/declaration-composition`, `null` volta ao padrão): cada linha é um produto da vitrine + quantidade declarada + quantas unidades de cada item ela cobre (dividir unidades, kit). Toda unidade do pacote em exatamente uma linha. Aparece no Definir frete (linha `WITH_FREIGHT`) e no diálogo de envio da 3CQ; composição que não bate com o pacote desliga o Salvar. Mudou depois da cotação: o backend avisa (recotar, ou a diferença de imposto fica conosco).
- maoVitrine: seleção na lista (pôr no ar, desativar, mandar à 3CQ um por vez) e aba "Editar em lote" (exporta JSON com `id`, reenvia; só o que mudou vai no PATCH; fotos não mudam por ali).
- Editor em lote da loja aceita `vitrineProductId` (aplicado no fim, uma chamada por vitrine: `POST /products/bulk/vitrine`).
- Editor em lote da loja aceita pasta (27/12/2026, leitura comum em `produtos/bulk-folder.ts`): `coverImage` troca a capa pela imagem da pasta. Item só com `id`, `slug`, `name` e `coverImage` não recebe PATCH. A capa anterior vai para o fim da galeria e nada é apagado (`product-cover.ts`). Testes: `npm test`.

## Pacote pago sai pela linha paga (02/12/2026)

- Com o frete pago, `DispatchDialog` trava a linha na paga e `CreateCarrierShipmentDialog` só mostra a linha paga (`lockedChannelCode` do rascunho). Outra linha é pela ação "Trocar linha" (`ChangePaidLineDialog`, TOTP e motivo): custo pela tabela, prévia da diferença (volta ao saldo ou o cliente paga) e o imposto da 3CQ calculado ao salvar.
- Status `AWAITING_FREIGHT_DIFFERENCE` (aguardando a diferença) entra na aba de frete a pagar. O cartão Envio mostra o recebido de fato (`freightPaidAmountMinor`) e a diferença em aberto.

