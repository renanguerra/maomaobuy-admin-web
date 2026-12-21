import type { MenuItemKey } from './AdminSidebar.types';

/**
 * Espelho das restrições de escrita do backend (`@Roles` nos controllers do
 * `apps/admin`). Leitura é aberta a todo admin, mas mostrar no menu uma área
 * em que a pessoa só vai tomar 403 ao clicar em qualquer botão é pior do que
 * escondê-la. `SUPERADMIN` vê tudo; quem não está listado aqui é porque a
 * área é balcão comum (pedidos, itens sem pacote, painel).
 *
 * `emails` é a exceção: ninguém escreve lá, mas a tela responde "o cliente
 * foi avisado?", que é pergunta de atendimento.
 */
const WRITE_ROLES: Partial<Record<MenuItemKey, readonly string[]>> = {
    packages: ['WAREHOUSE'],
    productRequests: ['SUPPORT', 'CATALOG'],
    users: ['SUPPORT'],
    influencers: ['SUPPORT', 'FINANCE'],
    wholesale: ['SUPPORT'],
    siteNotices: ['SUPPORT'],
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
 * Telas da empresa que um papel usa no dia a dia, além de quem escreve nelas:
 * aparecem no grupo "Da empresa" do menu da loja (marcadas, porque o clique
 * sai da loja). O resto da empresa fica no contexto Empresa.
 */
export const DAILY_COMPANY_ITEMS: readonly MenuItemKey[] = ['suppliers', 'freight'];

export function canSeeMenuItem(role: string | undefined, key: MenuItemKey): boolean {
    // "Sem pacote" é aba de Pacotes; vira item próprio só para quem não vê
    // Pacotes no menu (é balcão comum: o atendimento lembra o cliente).
    if (key === 'unpacked') return !canSeeMenuItem(role, 'packages');
    if (role === 'SUPERADMIN') return true;
    const allowed = WRITE_ROLES[key];
    if (!allowed) return true;
    return role !== undefined && allowed.includes(role);
}
