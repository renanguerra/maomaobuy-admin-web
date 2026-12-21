import type { StoreSegment } from '@/services/admin/store-paths';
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
    | 'suppliers'
    | 'products'
    | 'coinShop'
    | 'checkoutAddons'
    | 'boxes'
    | 'sale'
    | 'categories'
    | 'storefrontFeedbacks'
    | 'siteNotices'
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
    | 'storeAccess';

/** Áreas do contexto Loja (`/admin/<loja>/…`). `settings` é "Ajustes da loja", no rodapé. */
export type StoreAreaKey = 'operations' | 'b2b' | 'store' | 'customers' | 'finance' | 'settings';

/** Áreas do contexto Empresa (`/admin/empresa/…`). `companySettings` é "Ajustes gerais", no rodapé. */
export type CompanyAreaKey = 'companyHome' | 'company' | 'registry' | 'logistics' | 'people' | 'companySettings';

/** Sufixos válidos em `sidebar.areas.*`. `fromCompany` é o grupo "Da empresa" do menu da loja. */
export type MenuAreaKey = StoreAreaKey | CompanyAreaKey | 'fromCompany';

/**
 * Item do menu que reúne várias telas como abas (sufixos de `sidebar.hubs.*`).
 * Cada tela segue com a própria chave (papel, recurso, só-BR e fixados valem
 * por tela); o menu mostra um item só e a tela mostra as abas.
 */
export type HubKey =
    | 'orders'
    | 'catalog'
    | 'showcase'
    | 'customers'
    | 'finance'
    | 'b2b'
    | 'companyStores'
    | 'registry'
    | 'people';

/** Em que contexto a tela vive: na loja do endereço ou na empresa. */
export type MenuScope = 'store' | 'company';

/**
 * Endereço de tela de loja, sem a loja (`/admin/pedidos`): o primeiro trecho
 * tem de estar em `STORE_SEGMENTS`, senão o `storeHref` não põe a loja.
 */
export type StoreScreenHref = '/admin' | `/admin/${StoreSegment}` | `/admin/${StoreSegment}/${string}`;

/** Endereço de tela da empresa: sempre em `/admin/empresa`. */
export type CompanyScreenHref = '/admin/empresa' | `/admin/empresa/${string}`;

export interface MenuItem {
    key: MenuItemKey;
    href: string;
    icon: LucideIcon;
    badge?: MenuBadge;
    /** Outros endereços da mesma tela (abas), que também acendem o item. */
    also?: readonly string[];
}

export interface MenuArea {
    key: MenuAreaKey;
    scope: MenuScope;
    icon: LucideIcon;
    items: readonly MenuItem[];
}

type ScopedItem<H extends string> = Omit<MenuItem, 'href' | 'also'> & { href: H; also?: readonly H[] };

/**
 * Área do menu como é declarada em `menu.ts`. O tipo é a regra de lugar (E7
 * do estudo de navegação): área da loja só aceita endereço de loja e área da
 * empresa só `/admin/empresa/…`. Pôr uma tela no contexto errado quebra o
 * `tsc` (e o build).
 */
export type CheckedMenuArea =
    | { key: StoreAreaKey; scope: 'store'; icon: LucideIcon; items: readonly ScopedItem<StoreScreenHref>[] }
    | {
          key: CompanyAreaKey;
          scope: 'company';
          icon: LucideIcon;
          items: readonly ScopedItem<CompanyScreenHref>[];
      };
