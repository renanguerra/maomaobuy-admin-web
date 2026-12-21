import {
    BadgePercent,
    PanelsTopLeft,
    Building2,
    Boxes,
    ChartColumn,
    ClipboardList,
    Coins,
    Gift,
    HandCoins,
    KeyRound,
    Handshake,
    EyeOff,
    Contact,
    CreditCard,
    Landmark,
    LayoutDashboard,
    Mail,
    Megaphone,
    MessageSquareQuote,
    ArrowDownToLine,
    Package,
    PackageOpen,
    PackageSearch,
    Settings,
    SlidersHorizontal,
    ShieldCheck,
    ShoppingBasket,
    Star,
    Store,
    Tags,
    TicketPercent,
    Truck,
    Undo2,
    Users,
    Wallet,
    Warehouse,
    type LucideIcon,
} from 'lucide-react';
import type {
    CheckedMenuArea,
    HubKey,
    MenuArea,
    MenuAreaKey,
    MenuItem,
    MenuItemKey,
    MenuScope,
} from './AdminSidebar.types';
import { canSeeMenuItem, DAILY_COMPANY_ITEMS } from './roles';

/**
 * Menu do painel em dois contextos (estudo de navegação, 19/12/2026):
 *
 * - **Loja** (`/admin/<loja>/…`): o que muda de loja para loja, por assunto.
 *   Recurso desligado tira o item (e a área, se ficar vazia).
 * - **Empresa** (`/admin/empresa/…`): o que serve a todas as lojas (dado sem
 *   `store_id`, rota `@CompanyScope()`).
 *
 * Tela nova: ver "Regra para tela nova" no `CLAUDE.md`. Dois níveis e nada
 * mais — assunto dentro de uma tela vira aba, e aba nunca mistura contexto.
 */
const DECLARED_AREAS = [
    {
        key: 'operations',
        scope: 'store',
        icon: Warehouse,
        items: [
            { key: 'dashboard', href: '/admin', icon: LayoutDashboard },
            { key: 'orders', href: '/admin/pedidos', icon: ClipboardList, badge: 'orders' },
            {
                key: 'packages',
                href: '/admin/pacotes',
                icon: Boxes,
                badge: 'packages',
                // "Sem pacote" é aba de Pacotes (26/11/2026).
                also: ['/admin/sem-pacote'],
            },
            { key: 'unpacked', href: '/admin/sem-pacote', icon: PackageOpen },
            {
                key: 'productRequests',
                href: '/admin/pedidos-de-produto',
                icon: PackageSearch,
                badge: 'productRequests',
            },
        ],
    },
    {
        // Atacado da loja: portal B2B (`b2b`) e cadastro de lojistas (`wholesale`).
        key: 'b2b',
        scope: 'store',
        icon: Handshake,
        items: [
            { key: 'b2bQuotes', href: '/admin/b2b', icon: Handshake },
            // "Sinais e saldos": antes só tinha link dentro da fila.
            { key: 'b2bReceivables', href: '/admin/b2b/a-receber', icon: HandCoins },
            { key: 'wholesale', href: '/admin/lojistas', icon: Store },
        ],
    },
    {
        key: 'store',
        scope: 'store',
        icon: Package,
        items: [
            { key: 'products', href: '/admin/produtos', icon: Package },
            { key: 'boxes', href: '/admin/boxes', icon: Gift },
            { key: 'sale', href: '/admin/destaques', icon: BadgePercent },
            { key: 'coinShop', href: '/admin/coin-shop', icon: Coins },
            { key: 'checkoutAddons', href: '/admin/leve-junto', icon: ShoppingBasket },
            { key: 'categories', href: '/admin/categorias', icon: Tags },
            { key: 'storefrontFeedbacks', href: '/admin/vitrine/feedbacks', icon: MessageSquareQuote },
            { key: 'siteNotices', href: '/admin/avisos', icon: Megaphone },
        ],
    },
    {
        key: 'customers',
        scope: 'store',
        icon: Users,
        items: [
            { key: 'users', href: '/admin/usuarios', icon: Users },
            { key: 'influencers', href: '/admin/influencers', icon: Star },
            { key: 'coupons', href: '/admin/cupons', icon: TicketPercent },
            { key: 'emails', href: '/admin/emails', icon: Mail },
        ],
    },
    {
        key: 'finance',
        scope: 'store',
        icon: Wallet,
        items: [
            { key: 'profit', href: '/admin/lucro', icon: ChartColumn },
            { key: 'topUps', href: '/admin/recargas', icon: ArrowDownToLine },
            { key: 'finance', href: '/admin/financeiro', icon: Undo2, badge: 'finance' },
        ],
    },
    {
        // Ajustes da loja: troca a barra inteira (entra-se de vez em quando).
        // Configurações da loja = chaves com escopo de loja (E6, `GET /settings/store`).
        key: 'settings',
        scope: 'store',
        icon: Settings,
        items: [
            { key: 'paymentMethods', href: '/admin/meios-de-pagamento', icon: CreditCard },
            { key: 'storeSettingValues', href: '/admin/ajustes', icon: SlidersHorizontal },
            // Frete da loja (19/12/2026): quais modalidades a loja oferece. Linhas,
            // preços e transportadoras são da empresa (Logística).
            { key: 'storeFreight', href: '/admin/ajustes/frete', icon: Truck },
        ],
    },
    {
        key: 'companyHome',
        scope: 'company',
        icon: Building2,
        items: [{ key: 'storesOverview', href: '/admin/empresa', icon: LayoutDashboard }],
    },
    {
        // Cadastros da empresa (fase 5, A10b): só SUPERADMIN (`roles.ts`).
        key: 'company',
        scope: 'company',
        icon: Store,
        items: [
            { key: 'storeSettings', href: '/admin/empresa/lojas', icon: Store },
            { key: 'sellers', href: '/admin/empresa/vendedoras', icon: Landmark },
        ],
    },
    {
        key: 'registry',
        scope: 'company',
        icon: Contact,
        items: [
            { key: 'suppliers', href: '/admin/empresa/fornecedores', icon: Contact },
            { key: 'maoVitrine', href: '/admin/empresa/maovitrine', icon: EyeOff },
        ],
    },
    {
        key: 'logistics',
        scope: 'company',
        icon: Truck,
        items: [
            {
                key: 'freight',
                href: '/admin/empresa/frete',
                icon: Truck,
                also: ['/admin/empresa/embalagens', '/admin/empresa/transportadoras'],
            },
        ],
    },
    {
        key: 'people',
        scope: 'company',
        icon: ShieldCheck,
        items: [
            { key: 'admins', href: '/admin/empresa/administradores', icon: ShieldCheck },
            // Papel de cada admin em cada loja (E5, `/admin-store-access`).
            { key: 'storeAccess', href: '/admin/empresa/acessos', icon: KeyRound },
        ],
    },
    {
        // Ajustes gerais: todas as chaves; nas de loja, o valor é o padrão da empresa.
        key: 'companySettings',
        scope: 'company',
        icon: Settings,
        items: [
            {
                key: 'settings',
                href: '/admin/empresa/configuracoes',
                icon: Settings,
                also: ['/admin/empresa/servicos-adicionais'],
            },
        ],
    },
] satisfies readonly CheckedMenuArea[];

export const MENU_AREAS: readonly MenuArea[] = DECLARED_AREAS;

/**
 * Menu enxuto (etapa 1, 21/12/2026): telas do mesmo assunto viram um item só
 * no menu e abas na tela (`HubTabs`). A tela continua com a chave e o endereço
 * de antes; o grupo só muda como se chega a ela. Quem vê só uma das telas do
 * grupo continua vendo o item dela, sem abas.
 */
interface MenuHub {
    key: HubKey;
    icon: LucideIcon;
    members: readonly MenuItemKey[];
}

const MENU_HUBS: readonly MenuHub[] = [
    { key: 'orders', icon: ClipboardList, members: ['orders', 'productRequests'] },
    { key: 'catalog', icon: Package, members: ['products', 'boxes', 'coinShop', 'checkoutAddons'] },
    { key: 'showcase', icon: PanelsTopLeft, members: ['sale', 'categories', 'storefrontFeedbacks', 'siteNotices'] },
    { key: 'customers', icon: Users, members: ['users', 'influencers', 'coupons', 'emails'] },
    { key: 'finance', icon: Wallet, members: ['profit', 'topUps', 'finance'] },
    { key: 'b2b', icon: Handshake, members: ['b2bQuotes', 'b2bReceivables', 'wholesale'] },
    { key: 'companyStores', icon: Store, members: ['storeSettings', 'sellers'] },
    { key: 'registry', icon: Contact, members: ['suppliers', 'maoVitrine'] },
    { key: 'people', icon: ShieldCheck, members: ['admins', 'storeAccess'] },
];

/** Uma linha do menu: uma tela só, ou um grupo de telas (abas) com 2 ou mais visíveis. */
export interface MenuEntry {
    /** Chave do grupo; nula quando é uma tela só. */
    hub: HubKey | null;
    icon: LucideIcon;
    /** Telas visíveis, na ordem das abas. */
    items: MenuItem[];
}

/**
 * Linhas do menu a partir das áreas já filtradas (papel, recurso e loja). O
 * grupo fica na posição da primeira tela dele; grupo com uma tela visível só
 * vira essa tela.
 */
export function menuEntries(areas: readonly MenuArea[]): MenuEntry[] {
    const items = areas.flatMap((area) => area.items);
    const seen = new Set<HubKey>();
    return items.flatMap((item): MenuEntry[] => {
        const hub = MENU_HUBS.find((candidate) => candidate.members.includes(item.key));
        if (!hub) return [{ hub: null, icon: item.icon, items: [item] }];
        if (seen.has(hub.key)) return [];
        seen.add(hub.key);
        const members = hub.members.flatMap((key) => items.filter((candidate) => candidate.key === key));
        if (members.length < 2) return [{ hub: null, icon: item.icon, items: [item] }];
        return [{ hub: hub.key, icon: hub.icon, items: members }];
    });
}

/** O grupo cuja aba é esta tela exata (`/admin/produtos`, não `/admin/produtos/12`); nulo sem abas. */
export function hubEntryOfPath(entries: readonly MenuEntry[], logicalPath: string): MenuEntry | null {
    return entries.find((entry) => entry.hub && entry.items.some((item) => item.href === logicalPath)) ?? null;
}

/** Área do rodapé de cada contexto: troca a barra inteira e tem "voltar". */
export const FOOTER_AREA: Readonly<Record<MenuScope, MenuAreaKey>> = {
    store: 'settings',
    company: 'companySettings',
};

const ALL_ITEMS = MENU_AREAS.flatMap((area) => area.items);

/** Por onde cada papel começa, depois do login e ao clicar na marca. */
const HOME_BY_ROLE: Readonly<Record<string, string>> = {
    CATALOG: '/admin/produtos',
    SUPPORT: '/admin/usuarios',
    FINANCE: '/admin/lucro',
};

export function homeHref(role: string | undefined) {
    return HOME_BY_ROLE[role ?? ''] ?? '/admin';
}

/** Início da loja e da empresa: só na rota exata. */
const EXACT_HREFS = new Set(['/admin', '/admin/empresa']);

function coversPath(href: string, pathname: string): boolean {
    if (EXACT_HREFS.has(href)) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
}

/** Quanto do endereço o item cobre (o mais longo vence: `/admin/b2b/a-receber` não acende `/admin/b2b`). */
function matchLength(item: MenuItem, pathname: string): number {
    return Math.max(
        0,
        ...[item.href, ...(item.also ?? [])].map((href) => (coversPath(href, pathname) ? href.length : 0)),
    );
}

/**
 * O item acende na própria tela, nas de detalhe (`/admin/pedidos/<id>`) e nas
 * abas (`also`), a menos que outro item cubra o endereço com mais precisão.
 */
export function isMenuItemActive(item: MenuItem, pathname: string) {
    const own = matchLength(item, pathname);
    return own > 0 && !ALL_ITEMS.some((other) => other !== item && matchLength(other, pathname) > own);
}

/** A área da tela atual; endereço fora do menu fica em Operação (ou no início da empresa). */
export function areaOfPath(pathname: string): MenuAreaKey {
    const found = MENU_AREAS.find((area) => area.items.some((item) => isMenuItemActive(item, pathname)))?.key;
    return found ?? (isCompanyPath(pathname) ? 'companyHome' : 'operations');
}

/** Tela da empresa (`/admin/empresa/…`). */
export function isCompanyPath(pathname: string): boolean {
    return pathname === '/admin/empresa' || pathname.startsWith('/admin/empresa/');
}

/**
 * Item que só existe em loja com o recurso ligado (fase 1, "B2B por loja").
 * Sem recurso aqui = item de toda loja.
 */
const ITEM_FEATURE: Partial<Record<MenuItemKey, string>> = {
    coinShop: 'coinShop',
    influencers: 'influencers',
    wholesale: 'wholesale',
    topUps: 'wallet',
    // Reembolsos e carteira só existem na loja com carteira (E1: fora dela o backend responde vazio/404).
    finance: 'wallet',
    productRequests: 'productRequests',
    b2bQuotes: 'b2b',
    b2bReceivables: 'b2b',
};

/**
 * Telas que só existem na loja BR (fase 5): cupom e pedido montado pela equipe
 * (`POST /orders/for-user` responde 404 nas outras lojas). Box e "Leve junto"
 * também são da BR (fase 4, A3: fora da BR só produto de loja entra em listing).
 */
const BR_ONLY_ITEMS: ReadonlySet<MenuItemKey> = new Set<MenuItemKey>(['coupons', 'boxes', 'checkoutAddons']);
const BR_ONLY_PATHS = ['/admin/cupons', '/admin/pedidos/novo', '/admin/boxes', '/admin/leve-junto'];

/** Caminho (sem a loja) de tela só da BR. */
export function isBrOnlyPath(logicalPath: string): boolean {
    return BR_ONLY_PATHS.some((path) => logicalPath === path || logicalPath.startsWith(`${path}/`));
}

/**
 * Recurso que a tela do caminho exige (caminho sem a loja, `/admin/coin-shop/1`).
 * Vale o item do menu de caminho mais longo que cobre o endereço; tela fora
 * do menu ou sem recurso = nulo.
 */
export function featureOfPath(logicalPath: string): string | null {
    let best: MenuItem | null = null;
    for (const item of ALL_ITEMS) {
        if (logicalPath !== item.href && !logicalPath.startsWith(`${item.href}/`)) continue;
        if (!best || item.href.length > best.href.length) best = item;
    }
    return best ? (ITEM_FEATURE[best.key] ?? null) : null;
}

export function itemHasFeature(key: MenuItemKey, features: Record<string, boolean> | null): boolean {
    const feature = ITEM_FEATURE[key];
    return !feature || !features || features[feature] === true;
}

/**
 * Áreas com o que o papel alcança e a loja tem; área sem nenhum item some.
 * `features` nulo (tela da empresa, lojas ainda carregando) não esconde nada.
 * `isBr` falso tira as telas que só existem na BR.
 */
export function visibleAreas(
    role: string | undefined,
    features: Record<string, boolean> | null = null,
    isBr = true,
    storeCount = 1,
): MenuArea[] {
    return MENU_AREAS.map((area) => ({
        ...area,
        items: area.items.filter(
            (item) =>
                canSeeMenuItem(role, item.key) &&
                itemHasFeature(item.key, features) &&
                (isBr || !BR_ONLY_ITEMS.has(item.key)) &&
                // Visão das lojas só serve a quem cuida de mais de uma.
                (item.key !== 'storesOverview' || storeCount > 1),
        ),
    })).filter((area) => area.items.length > 0);
}

/**
 * Telas da empresa do dia a dia do papel (grupo "Da empresa" do menu da
 * loja). Quem abre o contexto Empresa pelo seletor (SUPERADMIN) não precisa
 * do atalho.
 */
export function dailyCompanyItems(role: string | undefined): MenuItem[] {
    if (canSeeMenuItem(role, 'storeSettings')) return [];
    return ALL_ITEMS.filter((item) => DAILY_COMPANY_ITEMS.includes(item.key) && canSeeMenuItem(role, item.key));
}

export function visibleItems(role: string | undefined): MenuItem[] {
    return ALL_ITEMS.filter((item) => canSeeMenuItem(role, item.key));
}

export function isMenuItemKey(value: string): value is MenuItemKey {
    return ALL_ITEMS.some((item) => item.key === value);
}

/** Iniciais do admin logado para o avatar do rodapé. */
export function initials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
