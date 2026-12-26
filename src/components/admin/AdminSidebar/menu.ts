import {
    ArrowDownToLine,
    BadgePercent,
    Boxes,
    Building2,
    CalendarClock,
    ChartColumn,
    ClipboardList,
    Coins,
    Contact,
    CreditCard,
    EyeOff,
    Gift,
    HandCoins,
    Handshake,
    House,
    KeyRound,
    Landmark,
    LayoutDashboard,
    Mail,
    Megaphone,
    Newspaper,
    MessageSquareQuote,
    Package,
    PackageOpen,
    PackageSearch,
    Settings,
    ShieldCheck,
    ShoppingBasket,
    SlidersHorizontal,
    Star,
    Store,
    Tags,
    TicketPercent,
    Truck,
    Undo2,
    Users,
    Wallet,
    type LucideIcon,
} from 'lucide-react';
import type { HubKey, MenuItem, MenuItemKey, MenuScope } from './AdminSidebar.types';
import { canSeeMenuItem } from './roles';

/**
 * Menu do painel (novo painel, 22/12/2026, artifact "Novo painel admin").
 *
 * - **Loja**: uma lista só, igual para todo mundo, com o dia a dia inteiro.
 *   Frete e Fornecedores moram em `/admin/empresa/…` (servem a todas as
 *   lojas), mas aparecem aqui porque são uso diário; a tela deles abre com o
 *   menu da loja.
 * - **Ajustes da loja**: a engrenagem do rodapé, telas em abas; o menu não troca.
 * - **Empresa**: cadastros que quase nunca mudam, abertos pelo menu da conta.
 *
 * Tela nova: ver "Regra para tela nova" no `CLAUDE.md`. Assunto de uma linha
 * que já existe vira aba dela (membro do grupo), nunca linha nova.
 */
const ITEMS: Readonly<Record<MenuItemKey, MenuItem>> = {
    dashboard: { key: 'dashboard', href: '/admin', icon: House },
    orders: { key: 'orders', href: '/admin/pedidos', icon: ClipboardList, badge: 'orders' },
    productRequests: {
        key: 'productRequests',
        href: '/admin/pedidos-de-produto',
        icon: PackageSearch,
        badge: 'productRequests',
    },
    b2bQuotes: { key: 'b2bQuotes', href: '/admin/b2b', icon: Handshake },
    packages: { key: 'packages', href: '/admin/pacotes', icon: Boxes, badge: 'packages' },
    unpacked: { key: 'unpacked', href: '/admin/sem-pacote', icon: PackageOpen },
    users: { key: 'users', href: '/admin/usuarios', icon: Users },
    wholesale: { key: 'wholesale', href: '/admin/lojistas', icon: Store },
    influencers: { key: 'influencers', href: '/admin/influencers', icon: Star },
    emails: { key: 'emails', href: '/admin/emails', icon: Mail },
    products: { key: 'products', href: '/admin/produtos', icon: Package },
    boxes: { key: 'boxes', href: '/admin/boxes', icon: Gift },
    coinShop: { key: 'coinShop', href: '/admin/coin-shop', icon: Coins },
    checkoutAddons: { key: 'checkoutAddons', href: '/admin/leve-junto', icon: ShoppingBasket },
    categories: { key: 'categories', href: '/admin/categorias', icon: Tags },
    suppliers: { key: 'suppliers', href: '/admin/empresa/fornecedores', icon: Contact },
    sale: { key: 'sale', href: '/admin/destaques', icon: BadgePercent },
    siteNotices: { key: 'siteNotices', href: '/admin/avisos', icon: Megaphone },
    hub: { key: 'hub', href: '/admin/hub', icon: Newspaper },
    storefrontFeedbacks: {
        key: 'storefrontFeedbacks',
        href: '/admin/vitrine/feedbacks',
        icon: MessageSquareQuote,
        badge: 'reviews',
    },
    coupons: { key: 'coupons', href: '/admin/cupons', icon: TicketPercent },
    freight: {
        key: 'freight',
        href: '/admin/empresa/frete',
        icon: Truck,
        also: ['/admin/empresa/embalagens', '/admin/empresa/transportadoras'],
    },
    profit: { key: 'profit', href: '/admin/lucro', icon: ChartColumn },
    finance: { key: 'finance', href: '/admin/financeiro', icon: Undo2, badge: 'finance' },
    topUps: { key: 'topUps', href: '/admin/recargas', icon: ArrowDownToLine },
    b2bReceivables: { key: 'b2bReceivables', href: '/admin/b2b/a-receber', icon: HandCoins },
    preSaleReceivables: { key: 'preSaleReceivables', href: '/admin/pre-vendas', icon: CalendarClock },
    paymentMethods: { key: 'paymentMethods', href: '/admin/meios-de-pagamento', icon: CreditCard },
    storeFreight: { key: 'storeFreight', href: '/admin/ajustes/frete', icon: Truck },
    storeSettingValues: { key: 'storeSettingValues', href: '/admin/ajustes', icon: SlidersHorizontal },
    storesOverview: { key: 'storesOverview', href: '/admin/empresa', icon: LayoutDashboard },
    storeSettings: { key: 'storeSettings', href: '/admin/empresa/lojas', icon: Store },
    sellers: { key: 'sellers', href: '/admin/empresa/vendedoras', icon: Landmark },
    admins: { key: 'admins', href: '/admin/empresa/administradores', icon: ShieldCheck },
    storeAccess: { key: 'storeAccess', href: '/admin/empresa/acessos', icon: KeyRound },
    companyPayments: { key: 'companyPayments', href: '/admin/empresa/meios-de-pagamento', icon: CreditCard },
    maoVitrine: { key: 'maoVitrine', href: '/admin/empresa/maovitrine', icon: EyeOff },
    settings: {
        key: 'settings',
        href: '/admin/empresa/configuracoes',
        icon: Settings,
        also: ['/admin/empresa/servicos-adicionais'],
    },
    // Fora do menu enquanto não há serviço (14/11/2026): o link fica em Configurações.
    optionalServices: { key: 'optionalServices', href: '/admin/empresa/servicos-adicionais', icon: Settings },
};

interface MenuGroup {
    key: HubKey;
    icon: LucideIcon;
    members: readonly MenuItemKey[];
}

/** Menu da loja, na ordem da barra. As abas seguem a ordem de `members`. */
const STORE_GROUPS: readonly MenuGroup[] = [
    { key: 'home', icon: House, members: ['dashboard'] },
    { key: 'orders', icon: ClipboardList, members: ['orders', 'productRequests', 'b2bQuotes'] },
    { key: 'shipments', icon: Boxes, members: ['packages', 'unpacked'] },
    { key: 'customers', icon: Users, members: ['users', 'wholesale', 'influencers', 'emails'] },
    {
        key: 'catalog',
        icon: Package,
        members: ['products', 'boxes', 'coinShop', 'checkoutAddons', 'categories', 'suppliers'],
    },
    { key: 'promotion', icon: Megaphone, members: ['sale', 'hub', 'siteNotices', 'storefrontFeedbacks', 'coupons'] },
    { key: 'freight', icon: Truck, members: ['freight'] },
    { key: 'finance', icon: Wallet, members: ['profit', 'finance', 'topUps', 'preSaleReceivables', 'b2bReceivables'] },
];

/** Engrenagem do rodapé da loja: uma linha, telas em abas. */
const STORE_SETTINGS_GROUP: MenuGroup = {
    key: 'storeSettings',
    icon: Settings,
    members: ['paymentMethods', 'storeFreight', 'storeSettingValues'],
};

/** Menu da Empresa (aberto pelo menu da conta). */
const COMPANY_GROUPS: readonly MenuGroup[] = [
    { key: 'companyHome', icon: LayoutDashboard, members: ['storesOverview'] },
    { key: 'companyStores', icon: Building2, members: ['storeSettings', 'sellers'] },
    { key: 'people', icon: ShieldCheck, members: ['admins', 'storeAccess'] },
    { key: 'maoVitrine', icon: EyeOff, members: ['maoVitrine'] },
    { key: 'companySettings', icon: Settings, members: ['settings', 'companyPayments'] },
];

const ALL_ITEMS = Object.values(ITEMS);

/** Uma linha do menu já filtrada: a tela só, ou um grupo de telas (abas) com 2 ou mais visíveis. */
export interface MenuEntry {
    hub: HubKey;
    icon: LucideIcon;
    /** Telas visíveis, na ordem das abas. */
    items: MenuItem[];
}

/** O que decide se uma tela aparece, além do papel. */
export interface MenuContext {
    role: string | undefined;
    /** Recursos da loja; nulo (lojas carregando, tela da empresa) não esconde nada. */
    features: Record<string, boolean> | null;
    isBr: boolean;
    storeCount: number;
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
const BR_ONLY_ITEMS: ReadonlySet<MenuItemKey> = new Set<MenuItemKey>([
    'coupons',
    'hub',
    'boxes',
    'checkoutAddons',
    'preSaleReceivables',
]);
const BR_ONLY_PATHS = [
    '/admin/cupons',
    '/admin/hub',
    '/admin/pedidos/novo',
    '/admin/boxes',
    '/admin/leve-junto',
    '/admin/pre-vendas',
];

export function itemHasFeature(key: MenuItemKey, features: Record<string, boolean> | null): boolean {
    const feature = ITEM_FEATURE[key];
    return !feature || !features || features[feature] === true;
}

function isVisible(item: MenuItem, context: MenuContext): boolean {
    return (
        canSeeMenuItem(context.role, item.key) &&
        itemHasFeature(item.key, context.features) &&
        (context.isBr || !BR_ONLY_ITEMS.has(item.key)) &&
        // Visão das lojas só serve a quem cuida de mais de uma.
        (item.key !== 'storesOverview' || context.storeCount > 1)
    );
}

function entriesOf(groups: readonly MenuGroup[], context: MenuContext): MenuEntry[] {
    return groups.flatMap((group): MenuEntry[] => {
        const items = group.members.map((key) => ITEMS[key]).filter((item) => isVisible(item, context));
        return items.length > 0 ? [{ hub: group.key, icon: group.icon, items }] : [];
    });
}

/** Linhas do menu de um contexto. */
export function menuEntries(scope: MenuScope, context: MenuContext): MenuEntry[] {
    return entriesOf(scope === 'store' ? STORE_GROUPS : COMPANY_GROUPS, context);
}

/** Ajustes da loja (engrenagem do rodapé); nulo se nenhuma tela é visível. */
export function storeSettingsEntry(context: MenuContext): MenuEntry | null {
    return entriesOf([STORE_SETTINGS_GROUP], context)[0] ?? null;
}

/** Todas as linhas (loja, ajustes e empresa), para as abas e a busca. */
export function allMenuEntries(context: MenuContext): MenuEntry[] {
    return entriesOf([...STORE_GROUPS, STORE_SETTINGS_GROUP, ...COMPANY_GROUPS], context);
}

/** O grupo cuja aba é esta tela exata (`/admin/produtos`, não `/admin/produtos/12`); nulo sem abas. */
export function hubEntryOfPath(entries: readonly MenuEntry[], logicalPath: string): MenuEntry | null {
    return (
        entries.find((entry) => entry.items.length > 1 && entry.items.some((item) => item.href === logicalPath)) ?? null
    );
}

/** Telas visíveis (busca geral). */
export function visibleItems(context: MenuContext): MenuItem[] {
    return allMenuEntries(context).flatMap((entry) => entry.items);
}

/** Por onde todo mundo começa, depois do login e ao clicar na marca: o Início. */
export function homeHref(): string {
    return '/admin';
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

export function isMenuEntryActive(entry: MenuEntry, pathname: string) {
    return entry.items.some((item) => isMenuItemActive(item, pathname));
}

/** Tela da empresa (`/admin/empresa/…`), inclusive Frete e Fornecedores. */
export function isCompanyPath(pathname: string): boolean {
    return pathname === '/admin/empresa' || pathname.startsWith('/admin/empresa/');
}

/**
 * Telas da empresa de uso diário (Frete, Transportadoras, Embalagens,
 * Fornecedores): abrem com o menu da loja, e a tela diz que vale para todas
 * as lojas.
 */
const SHARED_PATHS = [
    '/admin/empresa/frete',
    '/admin/empresa/transportadoras',
    '/admin/empresa/embalagens',
    '/admin/empresa/fornecedores',
];

export function isSharedPath(pathname: string): boolean {
    return SHARED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Que menu a tela usa: o da loja (inclusive Frete e Fornecedores) ou o da Empresa. */
export function menuScopeOfPath(pathname: string): MenuScope {
    return isCompanyPath(pathname) && !isSharedPath(pathname) ? 'company' : 'store';
}

/** Caminho (sem a loja) de tela só da BR. */
export function isBrOnlyPath(logicalPath: string): boolean {
    return BR_ONLY_PATHS.some((path) => logicalPath === path || logicalPath.startsWith(`${path}/`));
}

/**
 * Recurso que a tela do caminho exige (caminho sem a loja, `/admin/coin-shop/1`).
 * Vale o item de caminho mais longo que cobre o endereço; tela fora do menu
 * ou sem recurso = nulo.
 */
export function featureOfPath(logicalPath: string): string | null {
    let best: MenuItem | null = null;
    for (const item of ALL_ITEMS) {
        if (logicalPath !== item.href && !logicalPath.startsWith(`${item.href}/`)) continue;
        if (!best || item.href.length > best.href.length) best = item;
    }
    return best ? (ITEM_FEATURE[best.key] ?? null) : null;
}

export function isMenuItemKey(value: string): value is MenuItemKey {
    return value in ITEMS;
}

/** Iniciais do admin logado para o avatar do rodapé. */
export function initials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
