import type { ReceivingAddress } from './shipping-table';
import { LOCALE_INTL_TAG, type Locale } from '@/i18n/locale';
import { getStoreLocale } from '@/i18n/locale-store';

export interface Page<T> {
    data: T[];
    page: number;
    limit: number;
    total: number;
}

/**
 * Resultado das ações em lote de produtos. `ignoredIds` traz o que o banco não
 * alcançou — excluído por outro admin, por exemplo — para a tela dizer "3 de 4"
 * sem chutar.
 */
export interface BulkResult {
    requested: number;
    affected: number;
    ignoredIds: string[];
}

// ---------------------------------------------------------------------------
// Usuários
// ---------------------------------------------------------------------------

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'PENDING_ACTIVATION'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

const USER_STATUS_LABELS: Record<Locale, Record<UserStatus, string>> = {
    'pt-BR': {
        ACTIVE: 'Ativo',
        SUSPENDED: 'Suspenso',
        PENDING_ACTIVATION: 'Ativação pendente',
    },
    'zh-Hans': {
        ACTIVE: '正常',
        SUSPENDED: '已暂停',
        PENDING_ACTIVATION: '待激活',
    },
};

export function userStatusLabel(status: string) {
    return USER_STATUS_LABELS[getStoreLocale()][status as UserStatus] ?? status;
}

export interface AdminUser {
    id: string;
    name: string;
    username: string;
    email: string;
    emailVerifiedAt: string | null;
    status: string;
    /** Varejo, lojista ou lojista em análise (não compra). */
    accountType: AccountType;
    createdAt: string;
    passwordResetRequiredAt: string | null;
    /** Conta interna: fora dos relatórios financeiros. */
    excludedFromReports: boolean;
    /** CPF do titular: completo no detalhe, mascarado na lista. Nulo = não informado. */
    taxId?: string | null;
    taxIdName?: string | null;
}

export type AccountType = 'RETAIL' | 'WHOLESALE' | 'WHOLESALE_APPLICANT';

export type WholesaleApplicationStatus = 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED' | 'REVOKED' | 'CANCELLED';

/** Solicitação de conta de lojista, como o painel vê. */
export interface WholesaleApplication {
    id: string;
    origin: 'SIGNUP' | 'UPGRADE';
    status: WholesaleApplicationStatus;
    cnpj: string;
    legalName: string;
    tradeName: string | null;
    stateRegistration: string | null;
    postalCode: string;
    administrativeArea: string;
    locality: string;
    district: string | null;
    addressLine1: string;
    addressLine2: string | null;
    phoneE164: string;
    contactName: string;
    submittedAt: string;
    reviewedAt: string | null;
    rejectionReason: string | null;
    infoRequest: string | null;
    user: { id: string; name: string; username: string; email: string; accountType: AccountType };
    /** Consulta de situação cadastral: só avisa. Nulo = ainda não consultado. */
    cnpjLookupStatus: 'OK' | 'ALERT' | 'UNAVAILABLE' | null;
    cnpjLookupAt: string | null;
    cnpjLookup: Record<string, unknown> | null;
    reviewedBy: { id: string; name: string } | null;
    /** Vínculo de influencer: pendente ou aprovado impede aprovar (influencer é só varejo). */
    influencerStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'DISABLED' | null;
}

/** `12ABC34501DE35` → `12.ABC.345/01DE-35`. */
export function formatCnpj(value: string) {
    if (value.length !== 14) return value;
    return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}`;
}

export interface AdminUserAddress {
    id: string;
    recipientFullName: string;
    phoneE164: string;
    /** CPF em dígitos; nulo no endereço cadastrado antes do campo existir. */
    recipientTaxId: string | null;
    countryCode: string;
    postalCode: string;
    administrativeArea: string;
    locality: string;
    district: string | null;
    addressLine1: string;
    addressLine2: string | null;
    deliveryInstructions: string | null;
    isDefault: boolean;
}

// ---------------------------------------------------------------------------
// Contas de admin
// ---------------------------------------------------------------------------

export const ADMIN_ACCOUNT_STATUSES = ['ACTIVE', 'DISABLED'] as const;
export type AdminAccountStatus = (typeof ADMIN_ACCOUNT_STATUSES)[number];

const ADMIN_ACCOUNT_STATUS_LABELS: Record<Locale, Record<AdminAccountStatus, string>> = {
    'pt-BR': {
        ACTIVE: 'Ativo',
        DISABLED: 'Desativado',
    },
    'zh-Hans': {
        ACTIVE: '已启用',
        DISABLED: '已停用',
    },
};

export function adminAccountStatusLabel(status: string) {
    return ADMIN_ACCOUNT_STATUS_LABELS[getStoreLocale()][status as AdminAccountStatus] ?? status;
}

export const ADMIN_ROLES = ['SUPPORT', 'CATALOG', 'WAREHOUSE', 'FINANCE', 'SUPERADMIN'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

const ADMIN_ROLE_LABELS: Record<Locale, Record<AdminRole, string>> = {
    'pt-BR': {
        SUPPORT: 'Suporte',
        CATALOG: 'Catálogo',
        WAREHOUSE: 'Armazém',
        FINANCE: 'Financeiro',
        SUPERADMIN: 'Superadmin',
    },
    'zh-Hans': {
        SUPPORT: '客服',
        CATALOG: '商品目录',
        WAREHOUSE: '仓库',
        FINANCE: '财务',
        SUPERADMIN: '超级管理员',
    },
};

export function adminRoleLabel(role: string) {
    return ADMIN_ROLE_LABELS[getStoreLocale()][role as AdminRole] ?? role;
}

export interface AdminAccount {
    id: string;
    name: string;
    email: string;
    status: string;
    role: string;
    /** Autenticador TOTP cadastrado e confirmado no backend. */
    totpEnrolled: boolean;
    createdAt: string;
    passwordChangedAt: string;
}

export interface TotpEnrollmentStart {
    /** Base32, para digitar à mão quando a câmera não lê o QR. */
    secret: string;
    /** `otpauth://totp/...` — é o conteúdo do QR. */
    otpauthUri: string;
}

// ---------------------------------------------------------------------------
// Produtos
// ---------------------------------------------------------------------------

export const MARKETPLACE_NAMES = ['TAOBAO', 'XIANYU', 'ALIBABA'] as const;
export type MarketplaceName = (typeof MARKETPLACE_NAMES)[number];

/** Todas as origens possíveis de um produto, incluindo estoque próprio da MaoMaoBuy. */
export const PRODUCT_SOURCE_NAMES = [...MARKETPLACE_NAMES, 'MAOMAOBUY'] as const;
export type ProductSourceName = (typeof PRODUCT_SOURCE_NAMES)[number];

const PRODUCT_SOURCE_LABELS: Record<Locale, Record<ProductSourceName, string>> = {
    'pt-BR': {
        TAOBAO: 'Taobao',
        XIANYU: 'Xianyu',
        ALIBABA: 'Alibaba',
        MAOMAOBUY: 'MaoMaoBuy (estoque próprio)',
    },
    'zh-Hans': {
        TAOBAO: '淘宝',
        XIANYU: '闲鱼',
        ALIBABA: '阿里巴巴',
        MAOMAOBUY: 'MaoMaoBuy（自营库存）',
    },
};

export function productSourceLabel(source: string) {
    return PRODUCT_SOURCE_LABELS[getStoreLocale()][source as ProductSourceName] ?? source;
}

export const PRODUCT_MEDIA_TYPES = ['IMAGE', 'VIDEO', 'PDF'] as const;
export type ProductMediaType = (typeof PRODUCT_MEDIA_TYPES)[number];

export interface AdminProductVariant {
    id: string;
    externalId: string;
    label: string;
    amountAdjustmentMinor: string;
    isAvailable: boolean;
}

export interface AdminProductMedia {
    id: string;
    key: string;
    type: ProductMediaType;
    mimeType: string;
    sizeBytes: string;
    sortOrder: number;
    altText: string | null;
    url: string | null;
}

export interface AdminProductCategoryRef {
    id: string;
    name: string;
    slug: string;
}

export interface AdminProductSubcategoryRef {
    id: string;
    name: string;
    slug: string;
    categoryId: string;
}

/** Loja, Coin Shop ou "Leve junto" — fixo depois de criado. */
export type ProductKind = 'STORE' | 'COIN_SHOP' | 'CHECKOUT_ADDON' | 'BOX';

export type ProductSalesChannel = 'RETAIL_ONLY' | 'WHOLESALE_ONLY' | 'BOTH';

export interface AdminProduct {
    id: string;
    slug: string;
    name: string;
    kind: ProductKind;
    description: string;
    sourceCurrency: string;
    sourceAmountMinor: string;
    /** Sale (08/12/2026): preço de antes; nulo fora da sale. */
    saleCompareAtAmountMinor?: string | null;
    saleStartedAt?: string | null;
    /** Destaque da home marcado à mão (12/12/2026); nulo fora do destaque. */
    featuredAt?: string | null;
    /** Custo unitário em fen — só o painel recebe. Nulo = não cadastrado. */
    costAmountMinor: string | null;
    /** Código do produto (pedido rápido do B2B). Nulo = sem código. */
    sku?: string | null;
    /** Piso de margem do atacado em pontos-base; nulo = padrão da configuração. */
    minMarginBp?: number | null;
    stock: number;
    /** Peso e medidas do item embalado — só a importação em lote os edita hoje. */
    weightGrams: number | null;
    lengthMm: number | null;
    widthMm: number | null;
    heightMm: number | null;
    isPublished: boolean;
    /** Pré-venda e o dia de lançamento anunciado (`YYYY-MM-DD`), sempre juntos. */
    isPreSale: boolean;
    releaseDate: string | null;
    /** Sinal da pré-venda em pontos-base (5000 = 50%); `null` = paga tudo na reserva. */
    depositBasisPoints?: number | null;
    /** Limite de unidades por cliente do varejo; `null` = sem limite. */
    maxUnitsPerCustomer?: number | null;
    /** Sob demanda e o prazo até o armazém, em dias, sempre juntos. */
    isOnDemand: boolean;
    onDemandLeadDays: number | null;
    /** Coin Shop: preço em MaoMaoCoins; `null` = não é recompensa. */
    coinPrice: number | null;
    isCoinExclusive: boolean;
    /** Selo "Exclusivo da China" no card da loja. */
    isChinaExclusive: boolean;
    /** Produto da maoVitrine que declara este na 3CQ. */
    vitrineProductId?: string | null;
    language?: string | null;
    condition?: 'SEALED' | 'LOOSE' | null;
    contents?: string | null;
    /** Declaração aduaneira e commercial invoice; só o painel recebe. */
    customsNameEn?: string | null;
    customsNameZh?: string | null;
    hsCode?: string | null;
    customsBrand?: string | null;
    customsMaterial?: string | null;
    customsPurpose?: string | null;
    /** `null` = não informado. */
    customsElectricMagnetic?: boolean | null;
    coinRedeemLimitPerUser: number | null;
    coinAvailableFrom: string | null;
    coinAvailableUntil: string | null;
    /** Produto adicional do checkout ("Leve junto"). */
    isCheckoutAddon: boolean;
    /** Box: janela de venda e quantas estão montadas (vendidas incluídas). */
    boxAvailableFrom: string | null;
    boxAvailableUntil: string | null;
    boxUnitsTotal: number;
    /** Varejo, atacado ou os dois. Só produto da loja vende no atacado. */
    salesChannel: ProductSalesChannel;
    /** Preço de atacado em fen: da caixa no só atacado, da unidade nos dois canais. */
    wholesaleAmountMinor: string | null;
    /** Nos dois canais: a partir de quantas unidades (somando variações) vale o atacado. */
    wholesaleMinQuantity: number | null;
    /** F5: faixas de preço por quantidade além do preço de atacado (vazia sem faixa). Fen como texto. */
    wholesalePriceTiers?: { minQuantity: number; amountMinor: string }[];
    /** F5: o lojista compra de N em N (caixa fechada). 1 = qualquer quantidade. */
    wholesaleQuantityStep?: number;
    unitsPerPackage: number | null;
    variants: AdminProductVariant[];
    media: AdminProductMedia[];
    categories: AdminProductCategoryRef[];
    subcategories: AdminProductSubcategoryRef[];
    createdAt: string;
    updatedAt: string;
}

/** Um produto dentro da box, como está agora. */
export interface AdminBoxItem {
    productId: string;
    name: string;
    variantExternalId: string;
    variantLabel: string | null;
    quantity: number;
    isGift: boolean;
    /** Nulo quando o produto não se vende sozinho: não entra na soma. */
    unitAmountMinor: string | null;
    unitCostAmountMinor: string | null;
    stock: number;
    weightGrams: number | null;
    thumbnailUrl: string | null;
    problem: string | null;
}

export interface AdminBox {
    productId: string;
    items: AdminBoxItem[];
    amountMinor: string;
    regularAmountMinor: string;
    savingsMinor: string;
    savingsBasisPoints: number;
    costAmountMinor: string | null;
    contentsWeightGrams: number | null;
    buildable: number;
    stock: number;
    unitsTotal: number;
    /** Presas em pedidos não pagos (ausente em backend antigo). */
    reserved?: number;
    sold: number;
    locked: boolean;
}

export interface PresignedUpload {
    key: string;
    uploadUrl: string;
    expiresAt: string;
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

export const ORDER_STATUSES = [
    'AWAITING_REVIEW',
    'AWAITING_CUSTOMER_APPROVAL',
    'UNPAID',
    'SUBMITTED',
    'PURCHASED',
    'SELLER_SHIPPED',
    'IN_WAREHOUSE',
    'READY_TO_SHIP',
    'PARTIALLY_SHIPPED',
    'SHIPPED',
    'COMPLETED',
    'REFUND_REQUESTED',
    'REFUND',
    'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const ORDER_STATUS_LABELS: Record<Locale, Record<OrderStatus, string>> = {
    'pt-BR': {
        AWAITING_REVIEW: 'Aguardando análise',
        AWAITING_CUSTOMER_APPROVAL: 'Aguardando aprovação do cliente',
        UNPAID: 'Aguardando pagamento',
        SUBMITTED: 'Enviado ao fornecedor',
        PURCHASED: 'Comprado',
        SELLER_SHIPPED: 'Enviado pelo vendedor',
        IN_WAREHOUSE: 'No depósito',
        READY_TO_SHIP: 'Pronto para envio',
        PARTIALLY_SHIPPED: 'Parcialmente enviado',
        SHIPPED: 'Enviado',
        COMPLETED: 'Concluído',
        REFUND_REQUESTED: 'Reembolso pendente',
        REFUND: 'Reembolsado',
        CANCELLED: 'Cancelado',
    },
    'zh-Hans': {
        AWAITING_REVIEW: '待审核',
        AWAITING_CUSTOMER_APPROVAL: '待客户确认',
        UNPAID: '待付款',
        SUBMITTED: '已提交给供应商',
        PURCHASED: '已购买',
        SELLER_SHIPPED: '卖家已发货',
        IN_WAREHOUSE: '已到仓',
        READY_TO_SHIP: '可发货',
        PARTIALLY_SHIPPED: '部分发货',
        SHIPPED: '已发货',
        COMPLETED: '已完成',
        REFUND_REQUESTED: '待退款',
        REFUND: '已退款',
        CANCELLED: '已取消',
    },
};

export function orderStatusLabel(status: string) {
    return ORDER_STATUS_LABELS[getStoreLocale()][status as OrderStatus] ?? status;
}

export interface BoxContent {
    name: string;
    variantLabel: string | null;
    quantity: number;
}

export interface AdminOrderItem {
    id: string;
    productName: string;
    quantity: number;
    currency: string;
    unitAmountMinor: string;
    /** O que vinha na box comprada (ausente em backend antigo). */
    boxContents?: BoxContent[] | null;
    storeProductId: string | null;
    storeProductVariantExternalId: string | null;
    marketplace: string | null;
    marketplaceUrl: string | null;
    size: string | null;
    productDescription: string | null;
    category: { id: string; name: string; slug: string } | null;
    /** Preço declarado pelo cliente em yuan (fen), só informativo. */
    referencePriceCnyMinor: string | null;
    /** Item cancelado sozinho num pedido pago (ausente em backend antigo). */
    cancelledAt?: string | null;
    cancellationReason?: string | null;
    /** O que voltou ao saldo por este item, em fen. */
    refundedAmountMinor?: string;
}

export interface AdminOrderMedia {
    id: string;
    type: string;
    mimeType: string;
    sizeBytes: string;
    sortOrder: number;
    altText: string | null;
    url: string | null;
    createdByAdminId: string;
    createdAt: string;
}

export interface AdminOrderChangeLog {
    id: string;
    type: string;
    reason: string;
    previousValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    createdByAdminId: string | null;
    createdByUserId: string | null;
    createdAt: string;
}

export interface OptionalService {
    id: string;
    code: string;
    name: string;
    description: string;
    kind: 'SERVICE' | 'BUNDLE';
    pricingUnit: 'PER_ITEM' | 'PER_PHOTO' | 'PER_ORDER';
    currency: string;
    priceCnyMinor: string;
    /** Teto da faixa em adicional de preço variável; `null` em preço fixo. */
    maxPriceCnyMinor: string | null;
    maxQuantity: number | null;
    isActive: boolean;
    sortOrder: number;
}

// ---------------------------------------------------------------------------
// Cupons
// ---------------------------------------------------------------------------

/** `GIFT` é cupom de brinde: sem desconto, dá um produto da CoinShop no checkout. */
export type CouponScope = 'ORDER' | 'SHIPPING' | 'GIFT';
export type CouponDiscountType = 'PERCENTAGE' | 'FIXED';
export type CouponAudience = 'RETAIL' | 'WHOLESALE' | 'ALL';

export interface Coupon {
    id: string;
    code: string;
    name: string;
    description: string | null;
    scope: CouponScope;
    /** Nulo no cupom de brinde. */
    discountType: CouponDiscountType | null;
    /** Pontos-base no percentual (1000 = 10%), fen no fixo. Nulo no brinde. */
    discountValue: string | null;
    /** Só no cupom de brinde: o produto da CoinShop que ele dá. */
    gift: { productId: string; productName: string } | null;
    maxDiscountMinor: string | null;
    minAmountMinor: string | null;
    maxUses: number | null;
    /** Nulo é sem limite por pessoa (padrão do cupom de influencer). */
    maxUsesPerUser: number | null;
    usedCount: number;
    startsAt: string | null;
    expiresAt: string | null;
    isActive: boolean;
    /** Varejo (padrão), lojista ou todos. Cupom de influencer é sempre varejo. */
    audience: CouponAudience;
    /** Cupom de influencer: só se altera pela tela do influencer. */
    influencerId?: string | null;
    /** `null` é cupom aberto a todo mundo. */
    user: { id: string; name: string; email: string } | null;
    createdAt: string;
    updatedAt: string;
}

export interface CouponRedemption {
    id: string;
    user: { id: string; name: string; email: string };
    referenceType: 'order' | 'checkout' | 'package';
    referenceId: string;
    discountAmountMinor: string;
    createdAt: string;
}

export interface CouponDetail extends Coupon {
    redemptions: CouponRedemption[];
}

/**
 * Situação derivada: o backend só guarda `isActive`; expirado e esgotado
 * são lidos das datas e do contador, e importam mais para quem olha a
 * lista do que o interruptor.
 */
export type CouponStatus = 'ACTIVE' | 'SCHEDULED' | 'INACTIVE' | 'EXPIRED' | 'EXHAUSTED';

export function couponStatus(coupon: Coupon, now = new Date()): CouponStatus {
    if (!coupon.isActive) return 'INACTIVE';
    if (coupon.expiresAt && new Date(coupon.expiresAt) <= now) return 'EXPIRED';
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return 'EXHAUSTED';
    if (coupon.startsAt && new Date(coupon.startsAt) > now) return 'SCHEDULED';
    return 'ACTIVE';
}

export interface OrderOptionalService {
    id: string;
    optionalServiceId: string;
    code: string;
    name: string;
    pricingUnit: 'PER_ITEM' | 'PER_PHOTO' | 'PER_ORDER';
    currency: string;
    quantity: number;
    unitAmountMinor: string;
    totalAmountMinor: string;
    status: 'REQUESTED' | 'COMPLETED' | 'CANCELLED';
    customerNote: string | null;
    adminNote: string | null;
    completedAt: string | null;
}

export interface AdminOrder {
    id: string;
    userId: string;
    userEmail: string;
    userName: string;
    origin: string | null;
    /** `IN_STOCK` já está no armazém; `SOURCED` ainda precisa ser comprado. */
    fulfillmentMode: 'IN_STOCK' | 'SOURCED';
    /** Varejo ou atacado (D16). */
    salesChannel: 'RETAIL' | 'WHOLESALE';
    status: string;
    currency: string;
    /** Valor da mercadoria, sem os adicionais. */
    totalAmountMinor: string;
    /** Soma dos adicionais contratados. */
    optionalServicesAmountMinor: string;
    /** Cupom aplicado no pagamento e quanto abateu. */
    couponCode: string | null;
    discountAmountMinor: string;
    /** O que sai da carteira do cliente: mercadoria mais adicionais. */
    chargeableTotalAmountMinor: string;
    /** Entrada no armazém — início da contagem da armazenagem. */
    warehouseArrivedAt: string | null;
    /** Armazenagem já cobrada deste pedido, em fen. */
    storageFeeChargedMinor: string;
    /** Último total autorizado pelo cliente. Menor que o total = precisa de nova aprovação. */
    customerApprovedTotalMinor: string | null;
    shippingEstimateAmountMinor: string | null;
    createdAt: string;
    /** Desde quando o pedido está no status atual. */
    stageSince: string;
    /** Quando a etapa atual passa do prazo; `null` = etapa sem prazo (vez do cliente). */
    stageDeadlineAt: string | null;
    reviewedAt: string | null;
    reviewedByAdminId: string | null;
    /** Admin que montou o pedido para o cliente; `null` quando foi o próprio cliente. */
    createdByAdminId: string | null;
    rejectionReason: string | null;
    paidAt: string | null;
    stockReservationExpiresAt: string | null;
    shippedAt: string | null;
    completedAt: string | null;
    adminDescription: string | null;
    items: AdminOrderItem[];
    optionalServices: OrderOptionalService[];
    media: AdminOrderMedia[];
    changeLogs: AdminOrderChangeLog[];
    /** Sinal e saldo, só em pedido de proposta B2B (fase 3). */
    b2b?: AdminOrderB2b;
    /** Só em pré-venda do varejo com sinal. */
    deposit?: AdminOrderDeposit;
    /**
     * Só em pedido de outra loja (fase 5): total na moeda da loja e a cotação
     * CNY → moeda congelada no fechamento. Ausente na BR e em API antiga.
     */
    charge?: { currency: string; amountMinor: string; cnyRate: string };
    /** Só fora da BR: empresa vendedora da loja; `null` sem vendedora cadastrada. */
    seller?: { legalName: string; countryCode: string; email: string } | null;
}

/** Sinal e restante de uma pré-venda do varejo. */
export interface AdminOrderDeposit {
    depositAmountMinor: string;
    depositPaidAt: string | null;
    /** O que falta; `'0'` depois de quitado ou cancelado. */
    balanceDueMinor: string;
    /** `null` enquanto o item não chegou: o prazo abre ao liberar no armazém. */
    balanceDueAt: string | null;
    balanceDueDays: number;
    overdue: boolean;
    graceEndsAt: string | null;
}

/** Linha de `GET /orders/pre-sale-receivables`. */
export interface PreSaleReceivable {
    orderId: string;
    orderStatus: string;
    customer: { id: string; name: string; email: string };
    productName: string;
    quantity: number;
    depositAmountMinor: string;
    depositPaidAt: string | null;
    balanceDueMinor: string;
    balanceDueAt: string | null;
    overdue: boolean;
    /** A tolerância acabou: já dá para cancelar e devolver o sinal. */
    graceEnded: boolean;
}

/** Bloco B2B do pedido no painel (fase 3). */
export interface AdminOrderB2b {
    /** Sinal combinado; `null` = pagamento único. */
    depositAmountMinor: string | null;
    depositPaidAt: string | null;
    /** Saldo em aberto depois do sinal; `'0'` antes do sinal e quitado. */
    balanceDueMinor: string;
    balanceDueAt: string | null;
    /** Sinal retido no cancelamento por saldo vencido. */
    retainedDepositMinor: string;
    nextPayment: {
        purpose: 'DEPOSIT' | 'BALANCE' | 'FULL';
        amountMinor: string;
        dueAt: string | null;
        fullAmountMinor: string | null;
    } | null;
    quote: { requestId: string; code: string } | null;
    balanceOverdue: boolean;
    /** A retenção do sinal está ligada na configuração. */
    depositRetentionEnabled: boolean;
    /** Com saldo em aberto: por que ainda não dá para reter (`null` = dá). */
    depositRetention?: { allowedAt: string | null; blockedReason: string | null } | null;
}

/** Linha da prévia do pedido montado pela equipe. */
export interface AdminOrderPreviewLine {
    productId: string;
    variantExternalId: string;
    productName: string | null;
    variantLabel: string | null;
    quantity: number;
    unitAmountMinor: string | null;
    /** Por que a linha não pode entrar; `null` quando pode. */
    problem: string | null;
}

/** Um dos pedidos que vão nascer — um por modo de atendimento. */
export interface AdminOrderPreviewGroup {
    /** Varejo ou atacado: cliente lojista pode receber os dois pedidos. */
    salesChannel: 'RETAIL' | 'WHOLESALE';
    fulfillmentMode: 'IN_STOCK' | 'SOURCED';
    productAmountMinor: string;
    totalAmountMinor: string;
    shippingEstimateAmountMinor: string | null;
    itemCount: number;
}

export interface AdminOrderPreview {
    user: { id: string; name: string; email: string };
    lines: AdminOrderPreviewLine[];
    groups: AdminOrderPreviewGroup[];
}

const ORDER_CHANGE_LOG_TYPE_LABELS: Record<Locale, Record<string, string>> = {
    'pt-BR': {
        DESCRIPTION_UPDATED: 'Descrição atualizada',
        PRICE_CHANGED: 'Valor alterado',
        MEDIA_ADDED: 'Mídia adicionada',
        MEDIA_REMOVED: 'Mídia removida',
        APPROVED: 'Pedido aprovado',
        OPTIONAL_SERVICES_UPDATED: 'Serviços adicionais atualizados',
        OPTIONAL_SERVICE_COMPLETED: 'Serviço adicional concluído',
        OPTIONAL_SERVICE_CANCELLED: 'Serviço adicional cancelado',
        STORAGE_FEE_CHARGED: 'Armazenagem cobrada',
        REJECTED: 'Pedido rejeitado',
        SHIPPING_ESTIMATE_CHANGED: 'Frete estimado alterado',
        CHANGES_REQUESTED: 'Aprovação do cliente solicitada',
        CUSTOMER_APPROVED_CHANGES: 'Cliente aprovou as alterações',
        CUSTOMER_REJECTED_CHANGES: 'Cliente rejeitou as alterações',
        CANCELLED_BY_CUSTOMER: 'Cliente cancelou o pedido',
        SOURCING_FAILED: 'Compra no vendedor falhou; pedido em reembolso',
        PACKAGE_RETURNED: 'Pacote devolvido ao armazém; item liberado',
        PACKAGE_SHIPPING_FAILED: 'Problema no envio; item segue em pacote substituto',
        PAYMENT_DATA_SENT: 'Pedido liberado para pagamento',
        MARKED_PAID_BY_CUSTOMER: 'Cliente marcou como pago',
        PAYMENT_CONFIRMED: 'Pagamento confirmado',
        CREATED_BY_ADMIN: 'Pedido montado pela equipe',
        ITEM_CANCELLED: 'Item cancelado',
        SUBMITTED_TO_SELLER: 'Compra feita com o vendedor',
        SELLER_SHIPPED: 'Vendedor enviou ao armazém',
        ARRIVED_IN_WAREHOUSE: 'Chegou ao armazém',
        READY_TO_SHIP: 'Liberado para envio',
        SHIPPED: 'Enviado ao cliente',
        DELIVERED: 'Entregue',
        STOCK_RESERVATION_EXPIRED: 'Reserva de estoque expirada',
        REFUND_REQUESTED: 'Reembolso solicitado',
        INSPECTION_PUBLISHED: 'Inspeção publicada (fluxo antigo)',
        INSPECTION_DECIDED: 'Cliente decidiu a inspeção (fluxo antigo)',
    },
    'zh-Hans': {
        DESCRIPTION_UPDATED: '描述已更新',
        PRICE_CHANGED: '金额已修改',
        MEDIA_ADDED: '已添加素材',
        MEDIA_REMOVED: '已移除素材',
        APPROVED: '订单已批准',
        OPTIONAL_SERVICES_UPDATED: '增值服务已更新',
        OPTIONAL_SERVICE_COMPLETED: '增值服务已完成',
        OPTIONAL_SERVICE_CANCELLED: '增值服务已取消',
        STORAGE_FEE_CHARGED: '仓储费已计收',
        REJECTED: '订单已拒绝',
        SHIPPING_ESTIMATE_CHANGED: '预估运费已修改',
        CHANGES_REQUESTED: '已请求客户确认',
        CUSTOMER_APPROVED_CHANGES: '客户已确认修改',
        CUSTOMER_REJECTED_CHANGES: '客户已拒绝修改',
        CANCELLED_BY_CUSTOMER: '客户已取消订单',
        SOURCING_FAILED: '向卖家采购失败；订单进入退款',
        PACKAGE_RETURNED: '包裹已退回仓库；商品已释放',
        PACKAGE_SHIPPING_FAILED: '运输问题；商品转入替代包裹',
        PAYMENT_DATA_SENT: '订单已开放付款',
        MARKED_PAID_BY_CUSTOMER: '客户已标记为已付款',
        PAYMENT_CONFIRMED: '付款已确认',
        CREATED_BY_ADMIN: '订单由团队代建',
        ITEM_CANCELLED: '商品已取消',
        SUBMITTED_TO_SELLER: '已向卖家下单',
        SELLER_SHIPPED: '卖家已发往仓库',
        ARRIVED_IN_WAREHOUSE: '已到仓',
        READY_TO_SHIP: '已放行发货',
        SHIPPED: '已发给客户',
        DELIVERED: '已签收',
        STOCK_RESERVATION_EXPIRED: '库存预留已过期',
        REFUND_REQUESTED: '已申请退款',
        INSPECTION_PUBLISHED: '验货单已发布（旧流程）',
        INSPECTION_DECIDED: '客户已决定验货结果（旧流程）',
    },
};

export function orderChangeLogTypeLabel(type: string) {
    return ORDER_CHANGE_LOG_TYPE_LABELS[getStoreLocale()][type] ?? type;
}

// ---------------------------------------------------------------------------
// Pacotes
// ---------------------------------------------------------------------------

export const PACKAGE_STATUSES = [
    'DRAFT',
    'AWAITING_APPROVAL',
    'AWAITING_FREIGHT_QUOTE',
    'AWAITING_FREIGHT_PAYMENT',
    'AWAITING_FREIGHT_DIFFERENCE',
    'READY_FOR_DISPATCH',
    'SHIPPED',
    'IN_TRANSIT',
    'CUSTOMS',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'EXCEPTION',
    'RETURNED',
    'SHIPPING_FAILED',
    'CANCELLED',
] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];

const PACKAGE_STATUS_LABELS: Record<Locale, Record<PackageStatus, string>> = {
    'pt-BR': {
        DRAFT: 'Rascunho',
        AWAITING_APPROVAL: 'Aguardando conferência',
        AWAITING_FREIGHT_QUOTE: 'Aguardando cotação do frete',
        AWAITING_FREIGHT_PAYMENT: 'Aguardando pagamento do frete',
        AWAITING_FREIGHT_DIFFERENCE: 'Aguardando a diferença do frete',
        READY_FOR_DISPATCH: 'Pronto para despacho',
        SHIPPED: 'Enviado',
        IN_TRANSIT: 'Em trânsito',
        CUSTOMS: 'Na alfândega',
        OUT_FOR_DELIVERY: 'Saiu para entrega',
        DELIVERED: 'Entregue',
        EXCEPTION: 'Ocorrência',
        RETURNED: 'Devolvido',
        SHIPPING_FAILED: 'Problema no envio',
        CANCELLED: 'Cancelado',
    },
    'zh-Hans': {
        DRAFT: '草稿',
        AWAITING_APPROVAL: '待审核',
        AWAITING_FREIGHT_QUOTE: '待报价运费',
        AWAITING_FREIGHT_PAYMENT: '待支付运费',
        AWAITING_FREIGHT_DIFFERENCE: '待补运费差价',
        READY_FOR_DISPATCH: '待发货',
        SHIPPED: '已发货',
        IN_TRANSIT: '运输中',
        CUSTOMS: '清关中',
        OUT_FOR_DELIVERY: '派送中',
        DELIVERED: '已签收',
        EXCEPTION: '异常',
        RETURNED: '已退回',
        SHIPPING_FAILED: '运输问题',
        CANCELLED: '已取消',
    },
};

export function packageStatusLabel(status: string) {
    return PACKAGE_STATUS_LABELS[getStoreLocale()][status as PackageStatus] ?? status;
}

export interface AddressSnapshot {
    recipientFullName: string;
    phoneE164: string;
    /** CPF em dígitos ou, no pacote de lojista, o CNPJ; nulo nos pacotes montados antes do campo existir. */
    recipientTaxId?: string | null;
    recipientTaxIdType?: 'CPF' | 'CNPJ';
    /** Razão social, no pacote de lojista que sai no CNPJ; nulo quando sai no CPF. */
    recipientCompanyName?: string | null;
    /** CPF do endereço guardado no pacote de lojista, para trocar o documento. */
    addressTaxId?: string | null;
    countryCode: string;
    postalCode: string;
    administrativeArea: string;
    locality: string;
    district: string | null;
    addressLine1: string;
    addressLine2: string | null;
    deliveryInstructions?: string | null;
}

export interface AdminPackageItem {
    id: string;
    quantity: number;
    orderItem: AdminOrderItem;
}

export interface AdminPackageAttachment {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    url: string;
    createdAt: string;
}

export interface AdminPackageDeclaration {
    mode: 'FULL' | 'CUSTOM';
    description: string | null;
    riskAcceptedAt: string | null;
}

/**
 * Empresa vendedora do pacote (fase 5, A10b), só no detalhe e só fora da BR:
 * a gravada nas compras ou, sem ela, a da loja. É o exportador do invoice.
 */
export interface AdminPackageSeller {
    id: string;
    legalName: string;
    tradeName: string | null;
    countryCode: string;
    registration: string | null;
    address: string | null;
    email: string;
}

export interface AdminPackage {
    id: string;
    /** Só no detalhe (`GET /packages/:id`): nulo na BR; ausente em API antiga. */
    seller?: AdminPackageSeller | null;
    packageCode: string;
    status: string;
    trackingCode: string | null;
    carrier: string | null;
    carrierService: string | null;
    weightGrams: number | null;
    chargeableWeightGrams: number | null;
    lengthMillimeters: number | null;
    widthMillimeters: number | null;
    heightMillimeters: number | null;
    shippingCurrency: string | null;
    /** Frete cobrado do cliente: custo mais margem. */
    shippingAmountMinor: string | null;
    /** Custo da transportadora, digitado pelo admin. */
    freightCostAmountMinor: string | null;
    /** Embalagem usada (Embalagens); o custo dela vai à planilha da caixa. */
    shippingBoxId: string | null;
    /** Margem aplicada naquela cotação, em pontos-base. */
    freightMarkupBasisPoints: number | null;
    /** Modalidade cadastrada do envio; o nome está em `carrierService`. */
    shippingModalityId: string | null;
    /** Linha de frete consultada na cotação; nula = outra/não informada. */
    freightRateLineId: string | null;
    /** Transportadora do despacho e o endereço de recebimento dela, copiado no despacho. */
    shippingSupplierId: string | null;
    carrierReceivingAddress: ReceivingAddress | null;
    freightSampleExcluded: boolean;
    /** Imposto pago à Receita, em centavos de real; `'0'` = não foi taxado. */
    importTaxAmountMinor: string | null;
    importTaxRecordedAt: string | null;
    /** Armazenagem dos pedidos do pacote, cobrada junto com o frete. */
    storageFeeAmountMinor: string;
    /** Cupom de frete aplicado ao pagar e quanto abateu. */
    couponCode: string | null;
    discountAmountMinor: string;
    /** Imposto de importação cobrado junto com o frete, em fen (só a 3CQ). */
    carrierTaxAmountMinor: string | null;
    /** II e ICMS que a transportadora calculou, em reais (texto decimal). */
    carrierTax: { importTaxBrl: string; icmsTaxBrl: string } | null;
    /** Pedido reservado na transportadora para calcular o imposto (3CQ). */
    carrierTaxReservation?: {
        provider: string;
        status: 'RESERVED' | 'USED' | 'RELEASED';
        externalId: string;
        reservedAt: string;
        releasedAt: string | null;
        releaseReason: string | null;
    } | null;
    /** Frete mais armazenagem, menos o cupom, mais o imposto: o que sai da carteira do cliente. */
    totalDueAmountMinor: string | null;
    /** Linha trocada por uma mais cara depois do pagamento: o que o cliente ainda paga. */
    freightDifferenceDueMinor: string | null;
    /** Quanto o cliente já pagou de frete (nulo antes do pagamento). */
    freightPaidAmountMinor: string | null;
    destination: AddressSnapshot;
    shippedAt: string | null;
    estimatedDeliveryAt: string | null;
    deliveredAt: string | null;
    lastTrackingEventAt: string | null;
    reviewedAt: string | null;
    rejectionReason: string | null;
    paidAt: string | null;
    markedPaidByUserAt: string | null;
    photoUrls: string[];
    /** Chaves do bucket paralelas a `photoUrls` (mesmo índice) — usadas para remover uma foto. */
    photoKeys: string[];
    attachments: AdminPackageAttachment[];
    /** Só pacote de lojista; `null` no varejo e em pacote antigo. */
    declaration: AdminPackageDeclaration | null;
    createdAt: string;
    /** Última alteração; a listagem ordena por ela. */
    updatedAt: string;
    /** Desde quando o pacote está no status atual. */
    stageSince: string;
    /** Quando a etapa atual passa do prazo; `null` = etapa sem prazo (vez do cliente). */
    stageDeadlineAt: string | null;
    items: AdminPackageItem[];
    userId: string;
    userEmail: string;
    userName: string;
    /** Pacote com problema no envio que este substitui (frete já pago lá). */
    replacesPackage: LinkedPackage | null;
    /** Substituto deste pacote, quando ele teve problema no envio. */
    replacedByPackage: LinkedPackage | null;
    /**
     * Outra loja (fase 5): frete congelado na moeda do destino na cotação
     * (o que o cliente paga). Ausente na BR; `null` antes da cotação.
     */
    freightCharge?: AdminPackageFreightCharge | null;
    /** Outra loja: diferença de frete a pagar após trocar a linha por uma mais cara. */
    freightDifferenceCharge?: { currency: string; amountMinor: string } | null;
    /** Outra loja, só no detalhe: cobranças do frete com os estornos. */
    freightCharges?: AdminStoreFreightCharge[];
}

export interface AdminPackageFreightCharge {
    currency: string;
    amountMinor: string;
    /** Cotação efetiva congelada (yuan → moeda), já com a margem cambial. */
    cnyRate: string;
    quotedAt: string;
    payableUntil: string;
}

/** Cobrança do frete de outra loja (A7) como o painel a vê. */
export interface AdminStoreFreightCharge {
    chargeId: string;
    purpose?: 'FREIGHT' | 'FREIGHT_DIFFERENCE';
    /** PENDING, PAID, SETTLING, SETTLED, REFUND, FAILED, CANCELLED. */
    status: string;
    method: 'PIX' | 'CARD';
    currency: string;
    amountMinor: string;
    baseAmountMinor: string;
    installmentFeeMinor: string;
    installments: number;
    failureReason: string | null;
    createdAt: string;
    paidAt: string | null;
    refundedMinor: string;
    refunds: Array<{
        id: string;
        /** FREIGHT, LATE_PAYMENT, SETTLEMENT_FAILED… */
        reason: string;
        /** PENDING, SUCCEEDED, FAILED. */
        status: string;
        currency: string;
        amountMinor: string;
        failureReason: string | null;
        createdAt: string;
        completedAt: string | null;
    }>;
}

/** Ação da equipe no pacote (`GET /packages/:id/history`). */
export interface AdminPackageHistoryEntry {
    id: string;
    action: string;
    /** `null` quando o admin confirmou sem escrever motivo. */
    reason: string | null;
    /** `null` quando a conta do admin não existe mais. */
    adminName: string | null;
    createdAt: string;
}

/** O outro lado do vínculo de problema no envio. */
export interface LinkedPackage {
    id: string;
    packageCode: string;
}

// ---------------------------------------------------------------------------
// Folha de montagem (`GET /packages/assembly-sheet?ids=…`)
// ---------------------------------------------------------------------------

export interface AdminPackageAssemblyOrder {
    id: string;
    status: string;
    fulfillmentMode: 'IN_STOCK' | 'SOURCED';
    adminDescription: string | null;
    paidAt: string | null;
    thumbnailUrl: string | null;
    optionalServices: OrderOptionalService[];
}

export interface AdminPackageAssemblyItem extends AdminPackageItem {
    orderId: string;
    /** Rótulo da variação do catálogo ("Azul / M"); `null` fora do catálogo. */
    variantLabel: string | null;
}

/** Uma folha por pacote: o pacote, os itens e os pedidos de onde eles vêm. */
export interface AdminPackageAssembly extends Omit<AdminPackage, 'items'> {
    items: AdminPackageAssemblyItem[];
    orders: AdminPackageAssemblyOrder[];
}

// ---------------------------------------------------------------------------
// Configurações
// ---------------------------------------------------------------------------

export interface AdminSetting {
    key: string;
    type: 'INTEGER' | 'DECIMAL';
    value: string;
    /**
     * `STORE`: o valor é o padrão da empresa e cada loja pode ter o seu
     * (`GET /settings/store`, fase 5 E6). Ausente em backend antigo = empresa.
     */
    scope?: 'COMPANY' | 'STORE';
    description: string | null;
    updatedAt: string;
}

/** Chave de loja em `GET /settings/store`: `value` é o que vale na loja. */
export interface AdminStoreSetting {
    key: string;
    type: 'INTEGER' | 'DECIMAL';
    value: string;
    companyValue: string;
    /** Valor próprio da loja; nulo = usa o da empresa. */
    storeValue: string | null;
    description: string | null;
    updatedAt: string;
}

/** Loja na matriz de acessos (`/admin-store-access`, fase 5 E5). */
export interface AdminStoreAccessStore {
    id: number;
    slug: string;
    name: string;
    isActive: boolean;
}

export interface AdminStoreAccess {
    admin: AdminAccount;
    /** SUPERADMIN da conta: acessa todas as lojas sem acesso por loja. */
    allStores: boolean;
    stores: Array<AdminStoreAccessStore & { role: string }>;
}

export interface AdminStoreAccessMatrix {
    stores: AdminStoreAccessStore[];
    data: AdminStoreAccess[];
    page: number;
    limit: number;
    total: number;
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export interface AdminSubcategory {
    id: string;
    name: string;
    slug: string;
}

export type CategoryKind = 'TYPE' | 'COLLECTION';

export interface AdminCategory {
    id: string;
    name: string;
    slug: string;
    /** Tipo de produto ou coleção (campanha), 30/11/2026. */
    kind: CategoryKind;
    wholesaleOnly: boolean;
    /** Padrões do invoice para o produto novo da categoria (26/11/2026). */
    customsNameEn: string | null;
    customsNameZh: string | null;
    hsCode: string | null;
    customsMaterial: string | null;
    customsPurpose: string | null;
    subcategories: AdminSubcategory[];
}

// ---------------------------------------------------------------------------
// Financeiro
// ---------------------------------------------------------------------------

export const REFUND_STATUSES = [
    'REQUESTED',
    'APPROVED',
    'AWAITING_PROVIDER',
    'PROCESSING',
    'COMPLETED',
    'REJECTED',
    'FAILED',
] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

const REFUND_STATUS_LABELS: Record<Locale, Record<RefundStatus, string>> = {
    'pt-BR': {
        REQUESTED: 'Solicitado',
        APPROVED: 'Aprovado',
        AWAITING_PROVIDER: 'Aguardando provedor',
        PROCESSING: 'Em processamento',
        COMPLETED: 'Concluído',
        REJECTED: 'Rejeitado',
        FAILED: 'Falhou',
    },
    'zh-Hans': {
        REQUESTED: '已申请',
        APPROVED: '已批准',
        AWAITING_PROVIDER: '等待支付方',
        PROCESSING: '处理中',
        COMPLETED: '已完成',
        REJECTED: '已拒绝',
        FAILED: '失败',
    },
};

export function refundStatusLabel(status: string) {
    return REFUND_STATUS_LABELS[getStoreLocale()][status as RefundStatus] ?? status;
}

/**
 * Reembolsos que ainda dependem de alguém do financeiro.
 *
 * `REQUESTED` espera a decisão; os outros três esperam o dinheiro voltar —
 * pelo provedor ou por baixa manual. Contar só `REQUESTED` escondia da fila
 * justamente os que já foram aprovados e nunca foram fechados.
 */
export const REFUND_STATUSES_NEEDING_ACTION: RefundStatus[] = [
    'REQUESTED',
    'AWAITING_PROVIDER',
    'PROCESSING',
    'FAILED',
];

export function refundNeedsAction(status: string): boolean {
    return REFUND_STATUSES_NEEDING_ACTION.includes(status as RefundStatus);
}

// ---------------------------------------------------------------------------
// Pedidos de produto
// ---------------------------------------------------------------------------

export const PRODUCT_REQUEST_STATUSES = ['NEW', 'REVIEWING', 'FULFILLED', 'DECLINED'] as const;
export type ProductRequestStatus = (typeof PRODUCT_REQUEST_STATUSES)[number];

const PRODUCT_REQUEST_STATUS_LABELS: Record<Locale, Record<ProductRequestStatus, string>> = {
    'pt-BR': {
        NEW: 'Novo',
        REVIEWING: 'Em análise',
        FULFILLED: 'Disponibilizado',
        DECLINED: 'Recusado',
    },
    'zh-Hans': {
        NEW: '新请求',
        REVIEWING: '审核中',
        FULFILLED: '已提供',
        DECLINED: '已拒绝',
    },
};

export function productRequestStatusLabel(status: string) {
    return PRODUCT_REQUEST_STATUS_LABELS[getStoreLocale()][status as ProductRequestStatus] ?? status;
}

/**
 * Uma linha da fila de saída de e-mails. Sem o endereço do destinatário: o
 * painel precisa saber se o e-mail saiu, não ler o e-mail de ninguém — por
 * isso o backend devolve só o domínio.
 */
export interface AdminEmailDelivery {
    id: string;
    kind: string;
    category: string;
    status: string;
    recipientDomain: string;
    /** Nome do cliente; nulo nos alertas da operação (ou em backend antigo). */
    recipientName?: string | null;
    userId: string | null;
    subjectId: string | null;
    attempts: number;
    scheduledFor: string;
    sentAt: string | null;
    lastError: string | null;
    createdAt: string;
}

export const TOP_UP_STATUSES = [
    'AWAITING_PROVIDER',
    'PENDING',
    'CONFIRMED',
    'FAILED',
    'EXPIRED',
    'PARTIALLY_REFUNDED',
    'REFUNDED',
    'REVERSED',
    'CANCELLED',
] as const;

export type TopUpStatus = (typeof TOP_UP_STATUSES)[number];

/** `GET /finance/top-ups`: uma recarga do histórico. */
export interface AdminTopUp {
    id: string;
    userId: string;
    userName: string;
    /** Conta interna: a linha aparece, mas não entra nos totais. */
    internalAccount: boolean;
    status: string;
    /** O que o cliente pagou, em centavos de real. */
    amountMinor: string;
    /** O que entrou no saldo, em fen. */
    creditAmountMinor: string;
    effectiveRate: string | null;
    fxSpreadMinor: string;
    pspFeeMinor: string;
    /** `MANUAL` = pagamento recebido por fora e lançado pelo painel. */
    providerName: string | null;
    /** A cobrança no provedor, para achar no painel dele. */
    providerPaymentId?: string | null;
    /** Parada em conferência: o Financeiro credita ou encerra. */
    reviewable?: boolean;
    paymentMethod: PaymentMethod;
    cardBrand: string | null;
    cardLastFour: string | null;
    createdAt: string;
    confirmedAt: string | null;
    expiresAt: string | null;
}

/** `GET /finance/top-ups/:id/provider-check`: a recarga em conferência, vista pelo provedor. */
export interface AdminTopUpCheck {
    providerName: string | null;
    providerPaymentId: string | null;
    state:
        | 'PENDING'
        | 'PAID'
        | 'EXPIRED'
        | 'CANCELLED'
        | 'REFUNDED'
        | 'DISPUTED'
        | 'FAILED'
        | 'UNREACHABLE'
        | 'NOT_OPENED';
    expectedAmountMinor: string;
    /** Centavos; em outra moeda vem como `USD:10`. */
    providerAmountMinor: string | null;
    /** Só com câmbio travado, em fen. */
    expectedYuanMinor: string | null;
    providerYuanMinor: string | null;
    canCredit: boolean;
}

export type PaymentMethod = 'PIX' | 'CARD';

export const PAYMENT_METHOD_ACCESS_MODES = ['ENABLED', 'DISABLED', 'ONLY_LISTED', 'EXCEPT_LISTED'] as const;

export type PaymentMethodAccessMode = (typeof PAYMENT_METHOD_ACCESS_MODES)[number];

/** Pix cobrado em reais ou em yuan com o câmbio travado pelo provedor. */
export type PaymentFxMode = 'BRL' | 'LOCKED';

/** `GET /payment-methods`: a chave de um meio de pagamento da recarga. */
export interface AdminPaymentMethod {
    method: PaymentMethod;
    /** Loja do contexto (`x-admin-store`, fase 5). Backend anterior não manda. */
    storeId?: number;
    /**
     * Fora da BR (fase 5, A10b): onde o meio vale. Nulo = todos os países /
     * moedas da loja. Na BR, nulos (país e moeda seguem as regras de hoje).
     */
    countries?: string[] | null;
    currencies?: string[] | null;
    /** Teto de parcelas do cartão fora da BR; na BR, 1 (vale `topup_card_max_installments`). */
    maxInstallments?: number;
    accessMode: PaymentMethodAccessMode;
    updatedAt: string;
    /** O sentido da lista depende do modo: liberados em ONLY_LISTED, bloqueados em EXCEPT_LISTED. */
    users: Array<{ userId: string; name: string; email: string; addedAt: string }>;
    /** Taxa do processador que o cliente paga neste meio (pontos-base + centavos). */
    feeBasisPoints: number;
    feeFixedMinor: string;
    /** Teto por recarga neste meio, em fen. */
    maxCreditAmountMinor: string;
    /** Só no cartão: taxa repassada ao cliente em cada número de parcelas (1 = à vista). */
    installmentFees: Array<{ installmentCount: number; feeBasisPoints: number }>;
    /** Menor parcela aceita, em centavos de BRL. */
    minInstallmentMinor: string;
    /** Quem cobra este meio para todos (`ABACATEPAY`, `AIRWALLEX`). */
    providerName: string;
    /** Quem cobra os clientes da lista de piloto; nulo = sem piloto. */
    pilotProviderName: string | null;
    pilotUsers: Array<{ userId: string; name: string; email: string; addedAt: string }>;
    /** Provedores ligados no deploy e com credencial: a troca é entre eles. */
    availableProviders: string[];
    /** A rota aponta para um provedor desligado: o meio some para os clientes. */
    providerUnavailable: boolean;
    /**
     * Provedores entre os quais este meio desta loja alterna agora (ligados,
     * com credencial e que cobram o meio aqui). Backend anterior a 20/12/2026
     * não manda: aí vale `availableProviders`.
     */
    selectableProviders?: string[];
    /**
     * Regra de 20/12/2026: este é o último meio ativo da loja e não pode ser
     * desligado (o backend recusa).
     */
    lastActiveMethod?: boolean;
    /** Só no Pix. Backend anterior ao modo de câmbio não manda. */
    fxMode?: PaymentFxMode | null;
    /** Provedores ligados que travam o câmbio do Pix; vazio = o modo não tem efeito. */
    lockedFxProviders?: string[];
    /** Taxas do modo travado no provedor deste Pix; nulo se ele não trava. */
    lockedFees?: { feeBasisPoints: number; feeFixedCnyMinor: string; settlementBasisPoints: number } | null;
}

export interface AdminTopUpsPage extends Page<AdminTopUp> {
    /** `total` sem as recargas de contas internas; `total` segue valendo para a paginação. */
    reportableTotal: number;
    /** Soma das confirmadas no filtro, sem contas internas: pago (centavos) e creditado (fen). */
    confirmedAmountMinor: string;
    confirmedCreditMinor: string;
}

export const EMAIL_DELIVERY_STATUSES = ['PENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;

export type EmailDeliveryStatus = (typeof EMAIL_DELIVERY_STATUSES)[number];

/** Interesse somado por ficha do Hub, sem as contas internas. */
export interface AdminProductRequestDemand {
    id: string;
    slug: string;
    title: string;
    customers: number;
    requests: number;
    open: number;
    units: number;
}

export interface AdminProductRequest {
    id: string;
    userId: string;
    description: string;
    referenceUrl: string | null;
    status: string;
    adminNote: string | null;
    /** Produto da loja que atendeu a encomenda; obrigatório para marcar como disponibilizada. */
    fulfilledProduct: { id: string; slug: string; name: string; isPublished: boolean } | null;
    /** Ficha do Hub de onde saiu a encomenda; nula nas escritas à mão. */
    catalogEntry?: { id: string; slug: string; title: string } | null;
    quantity?: number | null;
    userName: string | null;
    userEmail: string | null;
    createdAt: string;
    updatedAt: string;
}

/**
 * A carteira de um cliente vista pela operação. Todos os valores são fen: o
 * saldo conta em yuan desde que a recarga passou a cobrar o câmbio uma vez só.
 */
export interface AdminWallet {
    userId: string;
    currency: string;
    status: string;
    pendingAmountMinor: string;
    availableAmountMinor: string;
    reservedAmountMinor: string;
    blockedAmountMinor: string;
    /** Valor em aberto depois de um estorno; é o que trava a carteira. */
    debtAmountMinor: string;
    totalAmountMinor: string;
    lockReason: string | null;
    lockedAt: string | null;
}

export interface AdminRefundRequest {
    id: string;
    userId: string;
    /** Fen retirados do saldo do cliente. */
    amountMinor: string;
    feeAmountMinor: string;
    netAmountMinor: string;
    currency: string;
    /**
     * Centavos de BRL que voltam ao cliente: a soma do que cada recarga de
     * origem custou, não uma conversão do câmbio de hoje. É este o valor que o
     * provedor precisa estornar, e é por ele que a devolução automática só
     * funciona quando bate com a cobrança original.
     */
    payoutAmountMinor: string;
    payoutCurrency: string;
    status: string;
    reason: string;
    adminNote: string | null;
    reviewedAt: string | null;
    createdAt: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Soma das unidades — o que a caixa carrega, não quantas linhas a lista tem. */
export function totalUnits(items: ReadonlyArray<{ quantity: number }>) {
    return items.reduce((sum, item) => sum + item.quantity, 0);
}

/** Preço unitário vezes a quantidade, em centavos/fen. */
export function lineTotalMinor(unitAmountMinor: string, quantity: number) {
    return (BigInt(unitAmountMinor) * BigInt(quantity)).toString();
}

export function money(minor: string | number, currency = 'BRL') {
    const locale = currency === 'CNY' ? 'zh-CN' : 'pt-BR';
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(Number(minor) / 100);
}

/**
 * Valor na menor unidade de qualquer moeda, com as casas dela (JPY sem
 * centavos, USD com dois). `money` supõe sempre duas casas.
 */
export function moneyInCurrency(minor: string | number, currency: string) {
    const format = new Intl.NumberFormat('pt-BR', { style: 'currency', currency });
    const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
    return format.format(Number(minor) / 10 ** digits);
}

export function brl(minor: string | number) {
    return money(minor, 'BRL');
}

export function cny(minor: string | number) {
    return money(minor, 'CNY');
}

/** Telefone em E.164 (+5511987654321) para (11) 98765-4321; estrangeiro sai como veio. */
export function formatPhone(value: string) {
    const digits = value.replace(/\D/g, '');
    if (!value.startsWith('+55') || (digits.length !== 12 && digits.length !== 13)) return value;

    const local = digits.slice(2);
    const ddd = local.slice(0, 2);
    const subscriber = local.slice(2);
    return `(${ddd}) ${subscriber.slice(0, subscriber.length - 4)}-${subscriber.slice(-4)}`;
}

/** CPF em dígitos para `000.000.000-00`; texto vazio quando não há número. */
export function formatCpf(value: string | null | undefined) {
    const digits = (value ?? '').replace(/\D/g, '');
    if (digits.length !== 11) return '';
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

/**
 * Documento do destinatário com o nome certo: CNPJ no pacote de lojista, CPF no
 * de varejo. O tamanho decide quando o pacote é anterior ao campo de tipo.
 */
export function recipientTaxIdLabel(destination: AddressSnapshot): string | null {
    const taxId = destination.recipientTaxId;
    if (!taxId) return null;
    return destination.recipientTaxIdType === 'CNPJ' || taxId.length === 14
        ? `CNPJ ${formatCnpj(taxId)}`
        : `CPF ${formatCpf(taxId)}`;
}

export function formatDate(value: string | null) {
    if (!value) return '—';
    return new Intl.DateTimeFormat(LOCALE_INTL_TAG[getStoreLocale()], {
        dateStyle: 'short',
        timeStyle: 'short',
    }).format(new Date(value));
}

export interface AdminCoinTransaction {
    id: string;
    type: 'PURCHASE' | 'REFERRAL' | 'ADMIN_ADJUSTMENT' | 'REDEEM' | 'REDEEM_REFUND' | 'REVERSAL' | 'EXPIRED';
    status: 'PENDING' | 'AVAILABLE' | 'REVERSED';
    amount: number;
    description: string;
    orderId: string | null;
    createdAt: string;
    confirmedAt: string | null;
    reason: string | null;
    createdByAdminId: string | null;
}

export interface AdminCoinSummary {
    wallet: {
        available: number;
        pending: number;
        lifetimeEarned: number;
        lifetimeSpent: number;
    };
    transactions: AdminCoinTransaction[];
}

/** Aviso que o site abre num modal na entrada da loja (`/admin/avisos`). */
export interface SiteNotice {
    id: string;
    title: string;
    /** Nulo no aviso só com imagem. */
    body: string | null;
    /** Rótulo e destino do botão vêm juntos ou nenhum dos dois. */
    ctaLabel: string | null;
    ctaUrl: string | null;
    /** Aviso só com imagem: o site mostra a arte e nada mais. */
    image: SiteNoticeImage | null;
    /** Chave da imagem no storage; volta no salvar para manter a arte. */
    imageKey: string | null;
    displayFrequency: SiteNoticeFrequency;
    revision: string;
    isActive: boolean;
    startsAt: string | null;
    endsAt: string | null;
    /** É este o aviso que o site mostra agora. */
    isCurrent: boolean;
    createdBy: { id: string; name: string } | null;
    createdAt: string;
    updatedAt: string;
}

export type SiteNoticeFrequency = 'ONCE' | 'EVERY_VISIT';

export interface SiteNoticeImage {
    url: string;
    alt: string;
    /** Destino ao clicar; mesmas regras do destino do botão. */
    linkUrl: string | null;
}

/**
 * `LIVE` é o que o site mostra agora. `OVERRIDDEN` está ativo e dentro da
 * janela, mas outro aviso mais recente ocupa o lugar — o site mostra um
 * por vez.
 */
export type SiteNoticeStatus = 'LIVE' | 'OVERRIDDEN' | 'SCHEDULED' | 'ENDED' | 'INACTIVE';

export function siteNoticeStatus(notice: SiteNotice, now = new Date()): SiteNoticeStatus {
    if (notice.isCurrent) return 'LIVE';
    if (!notice.isActive) return 'INACTIVE';
    if (notice.endsAt && new Date(notice.endsAt) <= now) return 'ENDED';
    if (notice.startsAt && new Date(notice.startsAt) > now) return 'SCHEDULED';
    return 'OVERRIDDEN';
}

// ---------------------------------------------------------------------------
// Filas de trabalho (`GET /dashboard/work-queue`) e armazém sem pacote
// ---------------------------------------------------------------------------

/** De quem é a vez: nossa, do cliente, ou de um terceiro (vendedor, transporte). */
export type WorkQueueOwner = 'TEAM' | 'CUSTOMER' | 'EXTERNAL';

export type WorkQueueStageKey =
    | 'ordersToReview'
    | 'ordersToPurchase'
    | 'ordersInWarehouse'
    | 'ordersRefundToConfirm'
    | 'packagesDraft'
    | 'packagesToReview'
    | 'packagesToQuote'
    | 'packagesToDispatch'
    | 'packagesException'
    | 'productRequestsNew'
    | 'customerReviewsNew'
    | 'refundRequests'
    | 'ordersWithSeller'
    | 'ordersInboundToWarehouse'
    | 'packagesInTransit'
    | 'ordersAwaitingCustomerApproval'
    | 'ordersAwaitingPayment'
    | 'preSaleBalancesDue'
    | 'ordersUnpacked'
    | 'packagesAwaitingFreightPayment';

export interface WorkQueueStage {
    key: WorkQueueStageKey;
    owner: WorkQueueOwner;
    count: number;
    /** Registros que passaram do prazo da etapa. */
    overdue: number;
    /** Início da etapa do registro mais antigo; `null` com a fila vazia. */
    oldestSince: string | null;
    deadlineHours: number | null;
}

export interface WorkQueue {
    generatedAt: string;
    stages: WorkQueueStage[];
}

export interface AdminUnpackedItem {
    orderId: string;
    orderItemId: string;
    orderStatus: string;
    productName: string;
    /** Unidades que ainda cabem num pacote novo. */
    quantity: number;
    arrivedAt: string | null;
}

export interface AdminUnpackedCustomer {
    userId: string;
    userName: string;
    userEmail: string;
    oldestArrivedAt: string | null;
    /** Fim da armazenagem grátis do item mais antigo. */
    freeStorageUntil: string | null;
    items: AdminUnpackedItem[];
}

// ---------------------------------------------------------------------------
// Custos e lucro
// ---------------------------------------------------------------------------

export const COST_CATEGORIES = [
    'PACKAGING',
    'GIFTS',
    'DOMESTIC_FREIGHT',
    'INTERNATIONAL_FREIGHT',
    'PRODUCT',
    'TAXES',
    'MARKETING',
    'PLATFORM',
    'PAYROLL',
    'OTHER',
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];
export type CostCurrency = 'CNY' | 'BRL';
export type CostAutoApply = 'ORDER' | 'PACKAGE';

export interface CostEntry {
    id: string;
    category: CostCategory;
    description: string;
    quantity: number;
    unitAmountMinor: string;
    amountMinor: string;
    currency: CostCurrency;
    exchangeRate: string | null;
    amountCnyMinor: string;
    incurredOn: string;
    orderId: string | null;
    packageId: string | null;
    packageCode: string | null;
    createdBy: { id: string; name: string } | null;
    /** Lançado sozinho no pagamento (embalagem/brinde automático). */
    automatic: boolean;
    createdAt: string;
}

export interface CostEntryPage extends Page<CostEntry> {
    totalCnyMinor: string;
}

export interface CostPreset {
    id: string;
    name: string;
    category: CostCategory;
    unitAmountMinor: string;
    currency: CostCurrency;
    /** Entra sozinho em todo pedido pago ou toda caixa paga; nulo = só manual. */
    autoApply: CostAutoApply | null;
    autoQuantity: number;
    isActive: boolean;
}

export interface OrderCostItem {
    id: string;
    productName: string;
    productId: string | null;
    quantity: number;
    unitAmountMinor: string;
    unitCostAmountMinor: string | null;
    productCostAmountMinor: string | null;
    effectiveUnitCostAmountMinor: string | null;
}

export interface OrderCostSheet {
    orderId: string;
    status: string;
    paidAt: string | null;
    customerName: string | null;
    revenue: {
        merchandiseMinor: string;
        optionalServicesMinor: string;
        discountMinor: string;
        totalMinor: string;
    };
    items: OrderCostItem[];
    entries: CostEntry[];
    costs: { productsMinor: string; entriesMinor: string; totalMinor: string };
    profitMinor: string;
    itemsMissingCost: number;
}

export interface PackageCostSheet {
    packageId: string;
    packageCode: string;
    status: string;
    paidAt: string | null;
    customerName: string | null;
    revenue: { shippingMinor: string; storageMinor: string; discountMinor: string; totalMinor: string };
    entries: CostEntry[];
    costs: { freightMinor: string; entriesMinor: string; totalMinor: string };
    profitMinor: string;
}

export interface ProfitSummary {
    from: string;
    to: string;
    groupBy: 'day' | 'month';
    revenue: {
        merchandiseMinor: string;
        optionalServicesMinor: string;
        shippingMinor: string;
        storageMinor: string;
        /** Ausente enquanto o backend não sobe com a cobrança adicional. */
        extraChargesMinor?: string;
        fxSpreadMinor: string;
        discountsMinor: string;
        totalMinor: string;
    };
    costs: {
        productsMinor: string;
        freightMinor: string;
        entriesByCategory: Partial<Record<CostCategory, string>>;
        entriesMinor: string;
        totalMinor: string;
    };
    profitMinor: string;
    marginBasisPoints: number | null;
    counts: { orders: number; packages: number; topUps: number; costEntries: number; itemsMissingCost: number };
    fxSpreadBrlMinor: string;
    currentCnyToBrlRate: string | null;
    series: Array<{ bucket: string; revenueMinor: string; costsMinor: string; profitMinor: string }>;
}

export interface ProfitOrderRow {
    orderId: string;
    paidAt: string;
    status: string;
    salesChannel: 'RETAIL' | 'WHOLESALE';
    customerName: string | null;
    itemsSummary: string;
    revenueMinor: string;
    productCostMinor: string;
    entriesCostMinor: string;
    profitMinor: string;
    itemsMissingCost: number;
}

export interface ProfitPackageRow {
    packageId: string;
    packageCode: string;
    paidAt: string;
    status: string;
    customerName: string | null;
    revenueMinor: string;
    freightCostMinor: string;
    entriesCostMinor: string;
    profitMinor: string;
}

// ---------------------------------------------------------------------------
// Influencers
// ---------------------------------------------------------------------------

export type InfluencerStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'DISABLED';
export type InfluencerCommissionStatus = 'PENDING' | 'CREDITED' | 'REVERSED' | 'CANCELLED';
export type InfluencerBenefitKind = 'SHIPPING' | 'GIFT';
export type InfluencerBenefitStatus = 'PENDING' | 'GRANTED' | 'DISMISSED';

export const INFLUENCER_SOCIAL_NETWORKS = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'KWAI', 'X', 'FACEBOOK', 'OTHER'] as const;
export type InfluencerSocialNetwork = (typeof INFLUENCER_SOCIAL_NETWORKS)[number];

export interface InfluencerTotals {
    /** Comissões de pedidos pagos que ainda não saíram do armazém. */
    pendingMinor: string;
    creditedMinor: string;
    reversedMinor: string;
    /** Estornos que o saldo não cobriu; as próximas comissões pagam. */
    debtMinor: string;
}

export interface Influencer {
    id: string;
    status: InfluencerStatus;
    user: { id: string; name: string; email: string };
    socialHandles: { network: InfluencerSocialNetwork; handle: string }[];
    appliedAt: string;
    decisionReason: string | null;
    reviewedAt: string | null;
    reviewedBy: { id: string; name: string } | null;
    approvedAt: string | null;
    coupon: {
        id: string;
        code: string;
        discountBasisPoints: number;
        maxUsesPerUser: number | null;
        usedCount: number;
        isActive: boolean;
    } | null;
    /** Nulo = padrão das configurações. */
    commissionBasisPoints: number | null;
    effectiveCommissionBasisPoints: number;
    level: { id: string; name: string } | null;
    totals: InfluencerTotals;
    /** Pedidos com item enviado e não estornado — o que conta para o nível. */
    qualifiedOrders: number;
    /** Pedidos pagos com o cupom, enviados ou não. */
    paidOrders: number;
    pendingBenefits: number;
}

export interface InfluencerCommission {
    id: string;
    status: InfluencerCommissionStatus;
    baseAmountMinor: string;
    commissionBasisPoints: number;
    amountMinor: string;
    debtPaidMinor: string;
    createdAt: string;
    creditedAt: string | null;
    reversedAt: string | null;
    orderId: string;
    orderItemId: string;
    productName: string;
    buyer: { id: string; name: string; email: string };
    packageId: string | null;
    reversalReason: string | null;
    clawbackWalletMinor: string;
    clawbackDebtMinor: string;
}

export interface InfluencerBenefit {
    id: string;
    kind: InfluencerBenefitKind;
    status: InfluencerBenefitStatus;
    /** `AAAA-MM` no frete; `LEVEL` no brinde. */
    period: string;
    levelName: string;
    coupon: { code: string; expiresAt: string | null; usedCount: number; maxUses: number | null } | null;
    giftOrderId: string | null;
    createdAt: string;
    grantedAt: string | null;
    lastError: string | null;
    attempts: number;
    dismissReason: string | null;
}

export interface InfluencerDetail extends Influencer {
    commissions: InfluencerCommission[];
    benefits: InfluencerBenefit[];
    previousCoupons: { id: string; code: string; usedCount: number }[];
}

export interface InfluencerLevel {
    id: string;
    name: string;
    minOrders: number;
    benefitsText: string | null;
    /** Resumo gerado pelo backend — o mesmo texto que o influencer lê. */
    benefitsSummary: string;
    shippingDiscountBasisPoints: number | null;
    shippingMaxDiscountMinor: string | null;
    shippingUsesPerMonth: number;
    gift: { productId: string; productName: string } | null;
    giftVariantExternalId: string | null;
    isActive: boolean;
    influencerCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface InfluencerDefaults {
    discountBasisPoints: number;
    commissionBasisPoints: number;
    /** Nulo = sem limite. */
    maxUsesPerUser: number | null;
}

/** 500 → "5%"; 1250 → "12,5%". */
export function basisPointsLabel(basisPoints: number) {
    return `${(basisPoints / 100).toLocaleString(LOCALE_INTL_TAG[getStoreLocale()], { maximumFractionDigits: 2 })}%`;
}

/* Fornecedores (controle interno) */

export type SupplierKind = 'PRODUCT' | 'SHIPPING';
export type SupplierStatus = 'EVALUATING' | 'ACTIVE' | 'PAUSED' | 'DISCARDED';

export interface SupplierContact {
    name: string;
    role: string | null;
    phone: string | null;
    email: string | null;
    wechat: string | null;
    notes: string | null;
}

export interface SupplierSummary {
    id: string;
    kind: SupplierKind;
    status: SupplierStatus;
    name: string;
    country: string | null;
    city: string | null;
    supplies: string | null;
    modalities: string[];
    mainContact: SupplierContact | null;
    contactCount: number;
    updatedAt: string;
}

export interface SupplierAttachment {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    url: string;
    createdAt: string;
}

export interface Supplier {
    id: string;
    kind: SupplierKind;
    status: SupplierStatus;
    name: string;
    country: string | null;
    city: string | null;
    website: string | null;
    supplies: string | null;
    modalities: string[];
    contacts: SupplierContact[];
    strengths: string | null;
    weaknesses: string | null;
    notes: string | null;
    minOrder: string | null;
    leadTime: string | null;
    paymentTerms: string | null;
    currency: string | null;
    priceReference: string | null;
    /** Transportadora: API e armazém onde recebe (30/11/2026). */
    integration: 'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN' | null;
    receivingAddress: ReceivingAddress | null;
    rateLineCount: number;
    attachments: SupplierAttachment[];
    createdBy: { id: string; name: string } | null;
    updatedBy: { id: string; name: string } | null;
    createdAt: string;
    updatedAt: string;
}

export interface SupplierModality {
    kind: SupplierKind;
    modality: string;
}

/** Link de pagamento ativo de uma compra, de um envio ou de uma cobrança. */
export interface PaymentLink {
    id: string;
    createdAt: string;
    expiresAt: string;
}

/** Só na criação: o endereço não é guardado. */
export interface CreatedPaymentLink extends PaymentLink {
    url: string;
    amountMinor: string;
    customerFirstName: string;
    taxIdMissing: boolean;
}

/** Cobrança adicional: valor pendente fora do preço da compra e do frete. */
export interface ExtraCharge {
    id: string;
    userId: string;
    orderId: string | null;
    packageId: string | null;
    amountMinor: string;
    currency: 'CNY';
    description: string;
    holdShipment: boolean;
    status: 'OPEN' | 'PAID' | 'CANCELLED' | 'REFUNDED';
    createdAt: string;
    paidAt: string | null;
    closedAt: string | null;
}
