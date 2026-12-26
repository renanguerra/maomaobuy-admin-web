import type { MenuItemKey } from './AdminSidebar.types';

/**
 * Espelho das restrições de escrita do backend (`@Roles` nos controllers do
 * `apps/admin`). Leitura é aberta a todo admin. Quem não está listado aqui é
 * balcão comum (pedidos, itens sem pacote, painel). Lista vazia = só o
 * `SUPERADMIN`, inclusive para ler.
 */
const WRITE_ROLES: Partial<Record<MenuItemKey, readonly string[]>> = {
    packages: ['WAREHOUSE'],
    productRequests: ['SUPPORT', 'CATALOG'],
    users: ['SUPPORT'],
    influencers: ['SUPPORT', 'FINANCE'],
    wholesale: ['SUPPORT'],
    siteNotices: ['SUPPORT'],
    // Importar e editar; aprovar e publicar são do SUPERADMIN.
    hub: ['CATALOG', 'SUPPORT'],
    // Loja à parte só por link (04/12/2026): backend é só SUPERADMIN.
    maoVitrine: [],
    suppliers: ['CATALOG', 'WAREHOUSE', 'FINANCE'],
    freight: ['WAREHOUSE', 'FINANCE'],
    storefrontFeedbacks: ['CATALOG', 'SUPPORT'],
    emails: ['SUPPORT', 'FINANCE'],
    profit: ['FINANCE', 'WAREHOUSE', 'CATALOG'],
    products: ['CATALOG'],
    coinShop: ['CATALOG'],
    checkoutAddons: ['CATALOG'],
    boxes: ['CATALOG'],
    sale: ['CATALOG'],
    categories: ['CATALOG'],
    // Fora do menu enquanto não há serviço (decisão de 14/11/2026): o
    // link fica em Configurações, para o SUPERADMIN.
    optionalServices: [],
    coupons: ['FINANCE'],
    finance: ['FINANCE'],
    topUps: ['FINANCE'],
    paymentMethods: ['FINANCE'],
    companyPayments: ['FINANCE'],
    admins: [],
    settings: [],
    // Cadastros da empresa (fase 5): o backend é só SUPERADMIN.
    sellers: [],
    storeSettings: [],
    // Configurações (da loja e da empresa) e acessos por loja: só SUPERADMIN no backend.
    storeSettingValues: [],
    // Modalidades da loja: mesmos papéis que escrevem no frete (`shipping-table`).
    storeFreight: ['WAREHOUSE', 'FINANCE'],
    storeAccess: [],
};

/**
 * Quem pode escrever na tela (espelho dos `@Roles` do backend): decide
 * botões e ações rápidas, não o menu. `SUPERADMIN` escreve em tudo.
 */
export function canWrite(role: string | undefined, key: MenuItemKey): boolean {
    if (role === 'SUPERADMIN') return true;
    const allowed = WRITE_ROLES[key];
    if (!allowed) return true;
    return role !== undefined && allowed.includes(role);
}

/**
 * O menu é igual para todo mundo (novo painel, 22/12/2026: uma ou duas
 * pessoas tocam o fluxo inteiro). Só some a tela que o backend reserva ao
 * `SUPERADMIN` (lista vazia acima), porque nela qualquer outro só leria 403.
 */
export function canSeeMenuItem(role: string | undefined, key: MenuItemKey): boolean {
    if (role === 'SUPERADMIN') return true;
    return WRITE_ROLES[key]?.length !== 0;
}
