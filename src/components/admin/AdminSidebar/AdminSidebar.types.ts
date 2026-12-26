import type { LucideIcon } from 'lucide-react';
import type { PendingCounts } from '@/services/admin/pending-counts';

/** Contador de fila exibido como selo ao lado do item de menu. */
export type MenuBadge = keyof PendingCounts;

/** Sufixos válidos em `sidebar.items.*` — mantém o `t()` verificado pelo TypeScript. */
export type MenuItemKey =
    | 'dashboard'
    | 'orders'
    | 'packages'
    | 'unpacked'
    | 'productRequests'
    | 'b2bQuotes'
    | 'b2bReceivables'
    | 'preSaleReceivables'
    | 'suppliers'
    | 'products'
    | 'coinShop'
    | 'checkoutAddons'
    | 'boxes'
    | 'sale'
    | 'categories'
    | 'storefrontFeedbacks'
    | 'siteNotices'
    | 'hub'
    | 'maoVitrine'
    | 'users'
    | 'wholesale'
    | 'influencers'
    | 'coupons'
    | 'emails'
    | 'profit'
    | 'topUps'
    | 'finance'
    | 'settings'
    | 'freight'
    | 'optionalServices'
    | 'paymentMethods'
    | 'admins'
    | 'sellers'
    | 'storeSettings'
    | 'storesOverview'
    | 'storeSettingValues'
    | 'storeFreight'
    | 'storeAccess'
    | 'companyPayments';

/**
 * Linha do menu (sufixos de `sidebar.hubs.*`). Linha com duas ou mais telas
 * visíveis vira abas na tela (`HubTabs`); cada tela segue com a própria chave
 * (recurso e só-BR valem por tela).
 */
export type HubKey =
    | 'home'
    | 'orders'
    | 'shipments'
    | 'customers'
    | 'catalog'
    | 'promotion'
    | 'freight'
    | 'finance'
    | 'storeSettings'
    | 'companyHome'
    | 'companyStores'
    | 'people'
    | 'maoVitrine'
    | 'companySettings';

/**
 * Em que menu a linha mora: o da loja (o dia a dia, com Frete e Fornecedores,
 * que servem a todas as lojas) ou o da Empresa (aberto pelo menu da conta).
 */
export type MenuScope = 'store' | 'company';

export interface MenuItem {
    key: MenuItemKey;
    href: string;
    icon: LucideIcon;
    badge?: MenuBadge;
    /** Outros endereços da mesma tela (abas), que também acendem o item. */
    also?: readonly string[];
}
