import {
    BadgePercent,
    Building2,
    Boxes,
    ChartColumn,
    ClipboardList,
    Coins,
    Gift,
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
} from 'lucide-react';
import type { MenuArea, MenuAreaKey, MenuItem, MenuItemKey } from './AdminSidebar.types';
import { canSeeMenuItem } from './roles';

/**
 * Menu do painel por área de trabalho (24/11/2026). Só o agrupamento é daqui:
 * os endereços são os de sempre e a área é descoberta por eles, então link de
 * e-mail e favorito continuam valendo. Dois níveis e nada mais — assunto
 * dentro de uma tela vira aba.
 */
export const MENU_AREAS: readonly MenuArea[] = [
    {
        key: 'operations',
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
            // Cotações do portal B2B (fase 2): só em loja com o recurso `b2b`.
            { key: 'b2bQuotes', href: '/admin/b2b', icon: Handshake },
            {
                key: 'productRequests',
                href: '/admin/pedidos-de-produto',
                icon: PackageSearch,
                badge: 'productRequests',
            },
            { key: 'suppliers', href: '/admin/fornecedores', icon: Contact },
        ],
    },
    {
        key: 'store',
        icon: Store,
        items: [
            { key: 'products', href: '/admin/produtos', icon: Package },
            { key: 'boxes', href: '/admin/boxes', icon: Gift },
            { key: 'sale', href: '/admin/destaques', icon: BadgePercent },
            { key: 'coinShop', href: '/admin/coin-shop', icon: Coins },
            { key: 'checkoutAddons', href: '/admin/leve-junto', icon: ShoppingBasket },
            { key: 'categories', href: '/admin/categorias', icon: Tags },
            { key: 'storefrontFeedbacks', href: '/admin/vitrine/feedbacks', icon: MessageSquareQuote },
            { key: 'siteNotices', href: '/admin/avisos', icon: Megaphone },
            { key: 'maoVitrine', href: '/admin/maovitrine', icon: EyeOff },
        ],
    },
    {
        key: 'customers',
        icon: Users,
        items: [
            { key: 'users', href: '/admin/usuarios', icon: Users },
            { key: 'wholesale', href: '/admin/lojistas', icon: Store },
            { key: 'influencers', href: '/admin/influencers', icon: Star },
            { key: 'coupons', href: '/admin/cupons', icon: TicketPercent },
            { key: 'emails', href: '/admin/emails', icon: Mail },
        ],
    },
    {
        key: 'finance',
        icon: Wallet,
        items: [
            { key: 'profit', href: '/admin/lucro', icon: ChartColumn },
            { key: 'topUps', href: '/admin/recargas', icon: ArrowDownToLine },
            { key: 'finance', href: '/admin/financeiro', icon: Undo2, badge: 'finance' },
        ],
    },
    {
        // Cadastros da empresa (fase 5, A10b): telas em `/admin/empresa/…`,
        // sem loja no endereço. Só SUPERADMIN (`roles.ts`).
        key: 'company',
        icon: Building2,
        items: [
            { key: 'storeSettings', href: '/admin/empresa/lojas', icon: Store },
            { key: 'sellers', href: '/admin/empresa/vendedoras', icon: Landmark },
        ],
    },
    {
        key: 'settings',
        icon: Settings,
        items: [
            {
                key: 'settings',
                href: '/admin/configuracoes',
                icon: Settings,
                also: ['/admin/servicos-adicionais'],
            },
            {
                key: 'freight',
                href: '/admin/frete',
                icon: Truck,
                also: ['/admin/embalagens', '/admin/transportadoras'],
            },
            { key: 'paymentMethods', href: '/admin/meios-de-pagamento', icon: CreditCard },
            { key: 'admins', href: '/admin/admins', icon: ShieldCheck },
        ],
    },
];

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

/**
 * `/admin` só fica ativo na rota exata; os demais também acendem nas telas de
 * detalhe (`/admin/pedidos/<id>`) e nas abas (`also`).
 */
export function isMenuItemActive(item: MenuItem, pathname: string) {
    if (item.href === '/admin') return pathname === item.href;
    return [item.href, ...(item.also ?? [])].some((href) => pathname === href || pathname.startsWith(`${href}/`));
}

/** A área da tela atual; endereço fora do menu fica em Operação. */
export function areaOfPath(pathname: string): MenuAreaKey {
    return MENU_AREAS.find((area) => area.items.some((item) => isMenuItemActive(item, pathname)))?.key ?? 'operations';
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
    productRequests: 'productRequests',
    b2bQuotes: 'b2b',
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
): MenuArea[] {
    return MENU_AREAS.map((area) => ({
        ...area,
        items: area.items.filter(
            (item) =>
                canSeeMenuItem(role, item.key) &&
                itemHasFeature(item.key, features) &&
                (isBr || !BR_ONLY_ITEMS.has(item.key)),
        ),
    })).filter((area) => area.items.length > 0);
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
