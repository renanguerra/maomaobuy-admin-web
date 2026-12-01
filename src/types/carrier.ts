/**
 * Envio pela transportadora (Westlink, API ITS). Espelha
 * `libs/types/src/shipping/carrier-shipment.response.ts` do backend.
 */

export type CarrierCargoType = 'GENERAL' | 'BATTERY_INTERNAL' | 'BATTERY_STANDALONE';

export interface CarrierChannel {
    /** Id da linha na tabela de frete (`/admin/frete`). */
    id: string;
    /** API da linha: `WESTLINK` ou `LTSD`. */
    provider: 'WESTLINK' | 'LTSD';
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
}

export interface CarrierChannels {
    provider: string;
    configured: boolean;
    /** A chave da LTSD está no ambiente. */
    ltsdConfigured: boolean;
    channels: CarrierChannel[];
    otherAccountChannels: { code: string; name: string }[];
    accountError: string | null;
}

export interface CarrierFee {
    name: string;
    amount: number;
    currency: string;
}

export interface CarrierQuoteLine {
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
        chargeableWeight: number | null;
        weightUnit: string | null;
        fees: CarrierFee[];
    } | null;
    apiError: string | null;
    suggestedCostAmountMinor: string | null;
    /** Frete que o cliente pagaria: custo sugerido mais a margem atual, em fen. */
    customerAmountMinor: string | null;
}

export interface CarrierQuote {
    configured: boolean;
    lines: CarrierQuoteLine[];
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
    /** Página do produto na loja (a LTSD pede o link da venda). */
    productUrl: string | null;
}

export interface CarrierDraft {
    packageId: string;
    packageCode: string;
    packageStatus: string;
    readyToCreate: boolean;
    blockingReason: string | null;
    defaultChannelCode: string | null;
    parcel: {
        weightGrams: number | null;
        lengthMillimeters: number | null;
        widthMillimeters: number | null;
        heightMillimeters: number | null;
    };
    consignee: CarrierConsignee;
    usdToCnyRate: number;
    /** Documento do envio; `switchable` só no pacote de lojista (troca nome e documento juntos). */
    recipientDocument?: { current: 'CPF' | 'CNPJ'; switchable: boolean };
    items: CarrierDraftItem[];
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
        currency: string;
        totalUsdCents: number;
        items: {
            englishName: string;
            chineseName: string;
            quantity: number;
            unitDeclaredUsdCents: number;
            hsCode: string | null;
        }[];
        parcel: CarrierParcel | null;
    };
    createdAt: string;
    createdByAdminId: string;
    cancelledAt: string | null;
}

export interface CarrierRefresh {
    shipment: CarrierShipment;
    warnings: string[];
    packageStatus: string | null;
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
