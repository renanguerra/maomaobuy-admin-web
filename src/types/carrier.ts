/**
 * Envio pela transportadora com API: Westlink (ITS) e 3CQ. Espelha
 * `libs/types/src/shipping/carrier-shipment.response.ts` do backend.
 */

/** Transportadora da linha/envio. */
export type CarrierIntegration = 'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN';

/** Nome de cada transportadora, para os textos do painel. */
export const CARRIER_NAMES: Record<CarrierIntegration, string> = { WESTLINK: 'Westlink', LTSD: 'LTSD', '3CQ': '3CQ', ANJUN: 'Anjun' };

export function carrierName(provider: string): string {
    return CARRIER_NAMES[provider as CarrierIntegration] ?? provider;
}

export type CarrierCargoType = 'GENERAL' | 'BATTERY_INTERNAL' | 'BATTERY_STANDALONE';

export interface CarrierChannel {
    /** Id da linha na tabela de frete (`/admin/empresa/frete`). */
    id: string;
    /** Moeda da tabela da linha (`USD` na LTSD). */
    currency: 'CNY' | 'USD';
    code: string;
    name: string;
    originalName: string | null;
    isActive: boolean;
    preferred: boolean;
    summary: string | null;
    acceptedGoods: string | null;
    cargoTypes: CarrierCargoType[];
    minWeightGrams: number;
    maxWeightGrams: number;
    volumetricDivisor: number | null;
    maxSideMillimeters: number | null;
    maxSumMillimeters: number | null;
    minimumSize: { lengthMillimeters: number; widthMillimeters: number } | null;
    estimatedDays: { min: number; max: number; note: string | null };
    advantages: string[];
    disadvantages: string[];
    requirements: string[];
    taxDisclaimer: string | null;
    enabledForAccount: boolean | null;
    integration: CarrierIntegration;
}

export interface CarrierProviderStatus {
    integration: CarrierIntegration;
    name: string;
    configured: boolean;
    /** Saldo pré-pago (3CQ), na moeda da conta. */
    balance: { amount: number; currency: string } | null;
    accountError: string | null;
}

export interface CarrierChannels {
    provider: string;
    configured: boolean;
    providers: CarrierProviderStatus[];
    channels: CarrierChannel[];
    otherAccountChannels: { code: string; name: string }[];
    accountError: string | null;
}

export interface CarrierFee {
    name: string;
    amount: number;
    currency: string;
}

/** Imposto estimado pela fórmula (3CQ, Anjun), antes de salvar. Valores em centavos de real; total em fen. */
export interface CarrierTaxEstimate {
    amountMinor: string | null;
    importTaxBrlCents: number | null;
    icmsTaxBrlCents: number | null;
    /** Taxa da Anjun sobre o imposto, já em `amountMinor`. */
    serviceFeeBrlCents?: number | null;
    declaredBrlCents: number | null;
    freightBrlCents: number | null;
    cifBrlCents: number | null;
    unlinked: string[];
    reason: string | null;
    /** Número do portal da transportadora agora; senão, a conta do backend. */
    live?: boolean;
    /** Bases que a linha oferece (Anjun DDP): a equipe escolhe uma. */
    options?: (Omit<CarrierTaxEstimate, 'options'> & { basis: CarrierTaxBasis })[];
}

/** `TABLE` = planilha; `PORTAL` = portal com o frete; `PORTAL_GOODS` = portal só com a mercadoria. */
export type CarrierTaxBasis = 'TABLE' | 'PORTAL' | 'PORTAL_GOODS';

/** Sessão do portal da Anjun (`GET /carrier-shipments/anjun-portal`). */
export interface CarrierPortalStatus {
    configured: boolean;
    online: boolean;
    expiresAt: string | null;
}

export interface CarrierQuoteLine {
    /** ID da linha na tabela de frete. */
    lineId: string;
    /** `WITH_FREIGHT`: o imposto é cobrado junto com o frete (3CQ, Anjun). */
    taxMode?: string;
    integration: CarrierIntegration;
    channelCode: string;
    channelName: string;
    preferred: boolean;
    table: {
        amountMinor: string;
        chargeableWeightGrams: number;
        volumetricWeightGrams: number;
        breakdown: { label: string; amountMinor: string }[];
    } | null;
    tableRejection: string | null;
    api: {
        amountMinor: string;
        currency: string;
        /** Preço do portal da transportadora agora (Anjun). */
        live?: boolean;
        chargeableWeight: number | null;
        weightUnit: string | null;
        fees: CarrierFee[];
    } | null;
    apiError: string | null;
    suggestedCostAmountMinor: string | null;
    /** Frete que o cliente pagaria: custo sugerido mais a margem atual, em fen. */
    customerAmountMinor: string | null;
    /** Custo pela API já em fen (convertido quando ela cota em reais); nulo sem API. */
    apiCostAmountMinor?: string | null;
    /** Linha que cobra o imposto junto com o frete (3CQ), na cotação de um pacote. */
    taxEstimate?: CarrierTaxEstimate | null;
    /** Linha da conta fora da tabela, cotada só pela API (simulação de outro país). */
    outsideTable?: boolean;
}

export interface CarrierQuote {
    configured: boolean;
    lines: CarrierQuoteLine[];
    /** Avisos do destinatário (ex.: CPF com pedido recente na 3CQ). */
    warnings?: string[];
}

export interface CarrierParcel {
    weightGrams: number;
    lengthMillimeters: number;
    widthMillimeters: number;
    heightMillimeters: number;
}

export interface CarrierConsignee {
    name: string;
    phone: string;
    email: string;
    taxId: string | null;
    countryCode: string;
    state: string;
    city: string;
    district: string | null;
    address: string;
    address2: string | null;
    postalCode: string;
}

export interface CarrierDraftItem {
    /** Único por linha: a box vira uma linha por produto de dentro, com o mesmo `orderItemId`. */
    lineKey: string;
    orderItemId: string;
    productId: string | null;
    productName: string;
    /** Box de onde o produto saiu; nulo fora de box. */
    boxName: string | null;
    quantity: number;
    englishName: string;
    chineseName: string;
    hsCode: string;
    /** Campos do invoice vindos do cadastro do produto; vazio = não cadastrado. */
    brand?: string;
    material?: string;
    purpose?: string;
    electricMagnetic?: boolean | null;
    unitNetWeightGrams: number;
    unitDeclaredUsdCents: number;
    unitPaidAmountMinor: string;
    /** Valor declarado por unidade em centavos de real (3CQ); `null` sem cotação. */
    unitDeclaredBrlCents: number | null;
    /** Link da venda (página do produto) — a 3CQ pede. */
    saleUrl: string;
}

export interface CarrierDraft {
    packageId: string;
    packageCode: string;
    packageStatus: string;
    /** Pedido reservado na cotação (3CQ): criar o envio por ela despacha ele. */
    taxReservation?: {
        provider: string;
        externalId: string;
        importTaxBrl: string;
        icmsTaxBrl: string;
    } | null;
    readyToCreate: boolean;
    blockingReason: string | null;
    defaultChannelCode: string | null;
    /** Linha em que o frete foi pago: o envio só sai por ela (02/12/2026). */
    lockedChannelCode: string | null;
    parcel: {
        weightGrams: number | null;
        lengthMillimeters: number | null;
        widthMillimeters: number | null;
        heightMillimeters: number | null;
    };
    consignee: CarrierConsignee;
    usdToCnyRate: number;
    cnyToBrlRate: string | null;
    /** Documento do envio; `switchable` só no pacote de lojista (troca nome e documento juntos). */
    recipientDocument?: { current: 'CPF' | 'CNPJ'; switchable: boolean };
    items: CarrierDraftItem[];
    /** Só quando há linha da 3CQ ativa: vínculo de cada item e avisos do pacote. */
    threeCq?: ThreeCqDraft | null;
}

/** Produto da 3CQ marcado por um item nosso (cópia do SKU cadastrado lá). */
export interface ThreeCqProductLink {
    id: string;
    storeProductId: string;
    /** `null` = todas as variações. */
    variantExternalId: string | null;
    productCode: string;
    threeCqProductId: string;
    skuId: string;
    skuCode: string | null;
    title: string;
    foreignName: string;
    chineseName: string;
    hsCode: string | null;
    priceBrlCents: number | null;
    imageUrl: string | null;
    /** Link da venda que vai no pedido da 3CQ; sem ele o envio não sai. */
    saleUrl: string | null;
    checkedAt: string;
    missingAt: string | null;
    brand: { brand: string; listed: boolean } | null;
}

/** Produto da 3CQ lido pelo código, antes de vincular. */
export interface ThreeCqProductLookup {
    productCode: string;
    productId: string;
    title: string | null;
    foreignName: string | null;
    chineseName: string | null;
    hsCode: string | null;
    imageUrl: string | null;
    skus: { skuId: string; skuCode: string | null; priceBrlCents: number | null; imageUrl: string | null }[];
    problem: string | null;
    brand: { brand: string; listed: boolean } | null;
}

/** Produto da maoVitrine que declara um produto nosso na 3CQ (`products/:id/vitrine`). */
export interface VitrineDeclarationSummary {
    id: string;
    title: string;
    url: string | null;
    priceBrlCents: number;
    namePt: string | null;
    nameZh: string | null;
    hsCode: string | null;
    weightGrams: number | null;
    /** Produto e SKU já criados na 3CQ. */
    synced: boolean;
    syncError: string | null;
    missing: string[];
    isActive: boolean;
}

export interface ThreeCqDraft {
    items: {
        lineKey: string;
        storeProductId: string | null;
        variantExternalId: string | null;
        paidBrlCents: number | null;
        link: ThreeCqProductLink | null;
        vitrine: VitrineDeclarationSummary | null;
    }[];
    warnings: string[];
    unlinkedCount: number;
    /** As linhas que vão para o pedido da 3CQ (dividir unidades, kit). */
    composition?: ThreeCqComposition;
    /** Frete declarado no pedido sem edição (centavos de real): o da reserva ou o custo convertido. */
    declaredFreightBrlCents?: number | null;
    /** Frete declarado na reserva viva da cotação (0 = sem frete; null = sem reserva); mudar recria o pedido lá. */
    reservedFreightBrlCents?: number | null;
}

/** Item do pacote numa linha da composição. */
export interface ThreeCqCompositionMember {
    /** `orderItemId`, ou `orderItemId:productId` (produto de dentro da box). */
    unitKey: string;
    label: string;
    quantity: number;
}

/** Linha da composição montada à mão, como o backend grava. */
export interface DeclarationGroupInput {
    vitrineProductId: string;
    quantity: number;
    members: { unitKey: string; quantity: number }[];
}

/**
 * Composição da declaração do pacote na 3CQ (08/12/2026). `custom` = montada
 * à mão; senão, cada produto pelo produto da maoVitrine dele, juntando o que
 * cai no mesmo SKU.
 */
export interface ThreeCqComposition {
    custom: boolean;
    problem: string | null;
    groups: DeclarationGroupInput[] | null;
    units: ThreeCqCompositionMember[];
    lines: {
        vitrineProductId: string | null;
        title: string;
        vitrineTitle: string | null;
        priceBrlCents: number | null;
        synced: boolean;
        quantity: number;
        members: ThreeCqCompositionMember[];
    }[];
}

export interface CarrierTrackingEvent {
    time: string;
    timeZone: string | null;
    status: string | null;
    statusLabel: string | null;
    content: string;
    location: string | null;
    fromLastMile: boolean;
}

export interface CarrierShipment {
    id: string;
    packageId: string;
    provider: string;
    channelCode: string;
    channelName: string;
    status: 'CREATED' | 'CANCELLED';
    customerOrderNo: string;
    waybillNo: string | null;
    deliveryNo: string | null;
    postalTrackingNo: string | null;
    lastMileCarrier: string | null;
    trackingNumber: string | null;
    hasLabel: boolean;
    labelFetchedAt: string | null;
    trackingStatus: string | null;
    trackingStatusLabel: string | null;
    trackingEvents: CarrierTrackingEvent[];
    trackingSyncedAt: string | null;
    /** Imposto que a transportadora debita de nós (fen). Ausente em backend antigo. */
    taxCnyMinor?: string | null;
    /** O que a transportadora disse que vai cobrar (LTSD: dólar, com impostos). */
    quoted: {
        amountMinor: string;
        currency: string;
        originalAmount: string | null;
        originalCurrency: string | null;
        exchangeRate: string | null;
        billableWeightKg: string | null;
    } | null;
    billed: {
        amountMinor: string;
        currency: string;
        weightGrams: number | null;
        fees: CarrierFee[];
        billedAt: string | null;
    } | null;
    warehouseMeasurement: {
        weightKg: number | null;
        lengthCm: number | null;
        widthCm: number | null;
        heightCm: number | null;
        volumetricWeightKg: number | null;
        chargeableWeightKg: number | null;
        fetchedAt: string;
    } | null;
    declared: {
        /** `USD` (Westlink) ou `BRL` (3CQ). */
        currency: string;
        totalUsdCents: number;
        totalBrlCents: number | null;
        items: {
            englishName: string;
            chineseName: string;
            quantity: number;
            unitDeclaredUsdCents: number;
            unitDeclaredBrlCents: number | null;
            hsCode: string | null;
        }[];
        parcel: CarrierParcel | null;
    };
    /** Só 3CQ: pedido lá e o que ela calculou (em reais). */
    threeCq: {
        orderId: string;
        importTaxBrl: string | null;
        icmsTaxBrl: string | null;
        /** II + ICMS em fen, para descontar do resultado; `null` sem cotação. */
        taxCnyMinor?: string | null;
        shippingFeeBrl: string | null;
        totalAmountBrl: string | null;
        trackingUrl: string | null;
        packageStatusLabel: string | null;
        exception: string | null;
        /** Pedido "a pagar" na 3CQ: sem etiqueta até pagar (saldo da conta). */
        awaitingPayment?: boolean;
    } | null;
    createdAt: string;
    createdByAdminId: string;
    cancelledAt: string | null;
}

export interface CarrierRefresh {
    shipment: CarrierShipment;
    warnings: string[];
    packageStatus: string | null;
}

/** Centavos de real em R$ 12,50. */
export function brl(cents: number) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

/** Centavos de dólar em US$ 12,50. */
export function usd(cents: number) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

/** Valor da transportadora em centésimos, na moeda que ela informou. */
export function carrierMoney(minor: string | number, currency: string) {
    try {
        return new Intl.NumberFormat(currency === 'CNY' ? 'zh-CN' : 'pt-BR', { style: 'currency', currency }).format(
            Number(minor) / 100,
        );
    } catch {
        return `${(Number(minor) / 100).toFixed(2)} ${currency}`;
    }
}

export function kilograms(grams: number) {
    return `${(grams / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} kg`;
}

export const CARRIER_CARGO_TYPES: CarrierCargoType[] = ['GENERAL', 'BATTERY_INTERNAL', 'BATTERY_STANDALONE'];
