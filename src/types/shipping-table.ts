/**
 * Tabela de frete (modalidades e linhas de fornecedor). Espelha
 * `apps/admin/src/shipping-table/types/admin-shipping-table.response.ts`.
 */
import type { CarrierCargoType } from './carrier';

export type RatePricing =
    | {
          kind: 'WEIGHT_BANDS';
          bands: { uptoGrams: number; amountMinor: string }[];
          beyond: { stepGrams: number; stepAmountMinor: string } | null;
      }
    | {
          kind: 'PER_KG';
          ratePerKgMinor: string;
          fixedFeeMinor: string;
          feeBands: { uptoGrams: number; feeMinor: string }[];
          beyondFee: { stepGrams: number; stepFeeMinor: string } | null;
      }
    | {
          kind: 'FIRST_PLUS_STEP';
          firstGrams: number;
          firstAmountMinor: string;
          stepGrams: number;
          stepAmountMinor: string;
      }
    | {
          /** Sem tabela: o preço sai dos fretes informados nos pacotes. */
          kind: 'ON_REQUEST';
          minSamples: number;
          windowDays: number;
      };

/** O que os fretes informados ensinaram (linha sob consulta). */
export interface LearnedRatePricing {
    method: 'LINEAR' | 'PER_KG';
    fixedMinor: string;
    perKgMinor: string;
    minGrams: number;
    maxGrams: number;
    samples: number;
    outliers: number;
    windowDays: number;
    computedAt: string;
}

/** Um frete informado na linha (`GET /shipping-table/lines/:id/learned`). */
export interface LearnedRateSample {
    packageId: string;
    packageCode: string;
    quotedAt: string;
    weightGrams: number;
    lengthMillimeters: number | null;
    widthMillimeters: number | null;
    heightMillimeters: number | null;
    chargeableWeightGrams: number;
    costAmountMinor: string;
    excluded: boolean;
    outlier: boolean;
}

export interface LearnedRate {
    lineId: string;
    onRequest: boolean;
    minSamples: number | null;
    windowDays: number | null;
    learnedPricing: LearnedRatePricing | null;
    samples: LearnedRateSample[];
}

export type RatePricingKind = RatePricing['kind'];
/**
 * `WITH_FREIGHT`: imposto cobrado junto com o frete — exato na cotação (3CQ) ou pela fórmula (Anjun).
 * `INCLUDED`: a LTSD — impostos já no preço da linha.
 */
export type TaxMode = 'DDP' | 'DDU' | 'RECIPIENT' | 'INCLUDED' | 'WITH_FREIGHT';
export type TrackingLevel = 'LIMITED' | 'TRACKED' | 'SIGNED';

export const PRICING_KINDS: RatePricingKind[] = ['WEIGHT_BANDS', 'PER_KG', 'FIRST_PLUS_STEP', 'ON_REQUEST'];
export const TAX_MODES: TaxMode[] = ['RECIPIENT', 'DDU', 'DDP', 'INCLUDED', 'WITH_FREIGHT'];
export const TRACKING_LEVELS: TrackingLevel[] = ['TRACKED', 'SIGNED', 'LIMITED'];

export interface ShippingModality {
    id: string;
    code: string;
    name: string;
    description: string | null;
    position: number;
    isActive: boolean;
    /** Lojas que oferecem a modalidade (fase 4, A8); antes da fase 4, só a BR. */
    storeIds?: number[];
    lineCount: number;
    activeLineCount: number;
    updatedAt: string;
}

export interface RateLineApiSample {
    weightGrams: number;
    tableAmountMinor: string | null;
    apiAmountMinor: string | null;
    apiCurrency: string | null;
    apiChargeableWeight: number | null;
    apiFees: { name: string; amount: number; currency: string }[];
    error: string | null;
}

export interface RateLineApiCheck {
    checkedAt: string;
    enabledForAccount: boolean | null;
    accountName: string | null;
    lengthMillimeters: number;
    widthMillimeters: number;
    heightMillimeters: number;
    samples: RateLineApiSample[];
}

export interface ShippingRateLine {
    id: string;
    modalityId: string | null;
    modalityName: string | null;
    supplierId: string | null;
    supplierName: string | null;
    integration: 'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN' | null;
    /** Quem entrega no Brasil (Correios, Anjun…): vai para o pacote no despacho. */
    deliveryCarrier: string | null;
    /** Linha de antes de 30/11/2026 sem modalidade, transportadora ou entrega. */
    needsCompletion: boolean;
    code: string;
    name: string;
    originalName: string | null;
    destinationCountry: string;
    cargoTypes: CarrierCargoType[];
    taxMode: TaxMode;
    trackingLevel: TrackingLevel;
    minWeightGrams: number;
    maxWeightGrams: number;
    roundingGrams: number | null;
    volumetricDivisor: number | null;
    volumetricFromGrams: number | null;
    /** Só entrega para CPF: pacote no CNPJ não vai por esta linha. */
    cpfOnly?: boolean;
    maxSumMillimeters: number | null;
    maxSideMillimeters: number | null;
    minLengthMillimeters: number | null;
    minWidthMillimeters: number | null;
    daysMin: number;
    daysMax: number;
    daysNote: string | null;
    pricing: RatePricing;
    /** Moeda dos valores de `pricing`; `USD` vira yuan na conta, pelo câmbio do dia. */
    currency: 'CNY' | 'USD';
    /** Margem cambial da linha em dólar, em pontos-base (200 = 2%). */
    fxMarginBasisPoints: number;
    summary: string | null;
    acceptedGoods: string | null;
    advantages: string[];
    disadvantages: string[];
    requirements: string[];
    taxDisclaimer: string | null;
    notes: string | null;
    isActive: boolean;
    isPreferred: boolean;
    ratesUpdatedAt: string | null;
    apiCheck: RateLineApiCheck | null;
    learnedPricing: LearnedRatePricing | null;
    updatedAt: string;
}

export interface ShippingTable {
    markupBasisPoints: number;
    westlinkConfigured: boolean;
    /** Cada API de transportadora está configurada neste ambiente? */
    apiConfigured: Record<'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN', boolean>;
    modalities: ShippingModality[];
    lines: ShippingRateLine[];
    /** Transportadoras = fornecedores de frete. */
    carriers: ShippingCarrier[];
}

/** Armazém da transportadora na China, para onde o nosso armazém manda os pacotes. */
export interface ReceivingAddress {
    recipient: string;
    phone: string;
    address: string;
    notes: string | null;
}

/** Texto do endereço para colar na etiqueta ou no WeChat. */
export function receivingAddressText(address: ReceivingAddress): string {
    return [address.recipient, address.phone, address.address].join('\n');
}

/** Nome da API para quem lê (o código WESTLINK é interno). */
export const INTEGRATION_LABELS: Record<'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN', string> = {
    WESTLINK: 'Westlink',
    LTSD: 'LTSD',
    '3CQ': '3CQ',
    ANJUN: 'Anjun',
};

export interface ShippingCarrier {
    id: string;
    name: string;
    status: string;
    integration: 'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN' | null;
    receivingAddress: ReceivingAddress | null;
}

export interface ShippingSimulation {
    lines: {
        lineId: string;
        lineCode: string;
        lineName: string;
        integration: string | null;
        modalityId: string | null;
        isActive: boolean;
        quote: {
            chargeableWeightGrams: number;
            volumetricWeightGrams: number;
            amountMinor: string;
            freightAmountMinor: string;
            breakdown: { label: string; amountMinor: string }[];
            estimatedFromSamples: number | null;
        } | null;
        rejection: string | null;
        onRequest: boolean;
    }[];
    modalities: {
        modalityId: string;
        modalityName: string;
        lineId: string | null;
        lineCode: string | null;
        costAmountMinor: string | null;
        freightAmountMinor: string | null;
        estimatedFromSamples: number | null;
        onRequest: boolean;
        estimatedDays: { min: number; max: number } | null;
        rejection: string | null;
    }[];
}

/**
 * Linhas completas para cotar e despachar (30/11/2026): escolher a linha é
 * escolher modalidade, transportadora e quem entrega.
 */
export interface DispatchLine {
    id: string;
    code: string;
    name: string;
    modalityId: string;
    modalityName: string;
    modalityActive: boolean;
    carrierId: string;
    carrierName: string;
    integration: 'WESTLINK' | 'LTSD' | '3CQ' | 'ANJUN' | null;
    deliveryCarrier: string;
    receivingAddress: ReceivingAddress | null;
    destinationCountry: string;
    isActive: boolean;
    isPreferred: boolean;
    /** `WITH_FREIGHT`: imposto cobrado com o frete (3CQ, Anjun); `INCLUDED`: impostos no preço (LTSD). */
    taxMode?: TaxMode;
    onRequest: boolean;
}

export interface DispatchOptions {
    lines: DispatchLine[];
}

/** Prazo real e imposto do histórico (`GET /shipping-table/performance`). */
export interface ShippingPerformanceEntry {
    /** `null` = envios sem modalidade cadastrada (ou o total geral). */
    modalityId: string | null;
    modalityName: string | null;
    deliveries: number;
    averageDays: number | null;
    medianDays: number | null;
    minDays: number | null;
    maxDays: number | null;
    /** Envios com imposto informado, inclusive os não taxados. */
    taxReported: number;
    taxCharged: number;
    /** Média só dos taxados, em centavos de real. */
    averageTaxAmountMinor: string | null;
}

export interface ShippingPerformance {
    modalities: ShippingPerformanceEntry[];
    overall: ShippingPerformanceEntry;
}

/** Quem entrega no Brasil: o campo da linha aceita outro, mas sugere estes. */
export const DELIVERY_CARRIERS = ['Correios', 'Anjun', 'Jadlog', 'DHL', 'FedEx', 'UPS'] as const;

/** Quem pode mexer na tabela (o backend é a fonte da verdade). */
export function canWriteShippingTable(role: string | undefined): boolean {
    return role === 'SUPERADMIN' || role === 'WAREHOUSE' || role === 'FINANCE';
}

/** ¥ em centavos de yuan. */
export function yuan(minor: string | number | null | undefined): string {
    return money(minor, 'CNY');
}

/** Valor em centavos na moeda da linha (yuan ou dólar). */
export function money(minor: string | number | null | undefined, currency: 'CNY' | 'USD' = 'CNY'): string {
    if (minor === null || minor === undefined) return '—';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(Number(minor) / 100);
}
