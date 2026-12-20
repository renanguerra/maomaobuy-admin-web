/**
 * Cotações B2B no painel (fase 2). Formato das respostas da API admin:
 * `maomaobuy-backend/docs/b2b-multiloja/fase-2.md`, seção 5.
 */
import type { StatusTone } from '@/components/admin/StatusPill/status-tone';

export type QuoteRequestStatus = 'OPEN' | 'IN_PROGRESS' | 'PROPOSAL_SENT' | 'ACCEPTED' | 'CLOSED';
export type QuoteVersionStatus = 'DRAFT' | 'SENT' | 'EXPIRED' | 'ACCEPTED' | 'DECLINED' | 'REPLACED';
export type QuoteMode = 'IN_STOCK' | 'SOURCED';
export type QuoteKind = 'ESTIMATE' | 'FIRM';

export interface QueueRow {
    id: string;
    code: string;
    status: QuoteRequestStatus;
    urgent: boolean;
    createdAt: string;
    lastActivityAt: string;
    nextStep: string | null;
    nextStepDueAt: string | null;
    assignee: { id: string; name: string } | null;
    customer: { id: string; name: string };
    itemCount: number;
    stale: boolean;
}

/** Teto de quantidade e MOQ do DTO (oferta e linha da proposta): quantidade × preço cabe no bigint. */
export const B2B_QUANTITY_MAX = 100_000;

/** Inteiro de 1 a `B2B_QUANTITY_MAX`, como a API aceita. */
export function validQuantity(value: string): boolean {
    return /^[1-9]\d*$/.test(value) && Number(value) <= B2B_QUANTITY_MAX;
}

export interface QueueCounts {
    unassigned: number;
    stale: number;
    expiringWithin24h: number;
    /** Fase 3: saldo vencido e sinal cujo prazo acaba em 24 h. */
    balanceOverdue: number;
    depositExpiringWithin24h: number;
}

export type B2bPaymentPurpose = 'DEPOSIT' | 'BALANCE' | 'FULL';

/** O próximo pagamento do pedido B2B (fase 3). */
export interface NextPayment {
    purpose: B2bPaymentPurpose;
    amountMinor: string;
    dueAt: string | null;
    /** No sinal: o total, para pagar tudo de uma vez. */
    fullAmountMinor: string | null;
}

/** Pedido que a versão aceita gerou. */
export interface VersionOrder {
    id: string;
    status: string;
    nextPayment: NextPayment | null;
}

/** Linha de `GET /b2b/receivables` (fase 3). */
export interface Receivable {
    orderId: string;
    orderStatus: string;
    quoteRequestId: string;
    quoteCode: string;
    customer: { id: string; name: string; email: string };
    purpose: B2bPaymentPurpose;
    amountMinor: string;
    totalAmountMinor: string;
    depositAmountMinor: string | null;
    depositPaidAt: string | null;
    dueAt: string | null;
    overdue: boolean;
    canKeepDeposit: boolean;
    retentionBlockedReason?: string | null;
}

export interface RequestItem {
    id: string;
    productId: string | null;
    productName: string | null;
    productSlug: string | null;
    sku: string | null;
    description: string | null;
    quantity: number;
    /** F5: foto ou arquivo que o lojista anexou à linha livre. URL de leitura curta. */
    attachment?: { mimeType: string | null; sizeBytes: number; url: string | null } | null;
}

export interface Offer {
    id: string;
    supplier: { id: string; name: string };
    productId: string | null;
    description: string | null;
    requestItemId: string | null;
    quantity: number;
    moq: number | null;
    unitPriceMinor: string;
    leadDays: number | null;
    validUntil: string;
    expired: boolean;
    hasAttachment: boolean;
    note: string | null;
    createdAt: string;
}

/** Variação escolhida na linha da proposta (fase 4). */
export interface LineVariant {
    id: string;
    label: string;
    sku: string | null;
    optionValues: Record<string, string>;
}

/** Variações vivas de um produto da cotação, para a mesa escolher (fase 4). */
export interface ProductVariants {
    productId: string;
    /** `VARIANT`: o saldo é de cada variação e a linha precisa escolher uma. */
    stockTracking: 'PRODUCT' | 'VARIANT';
    variants: {
        id: string;
        label: string;
        sku: string | null;
        /** Saldo da variação; nulo fora do estoque por variação. */
        stock: number | null;
        isAvailable: boolean;
        optionValues: Record<string, string>;
    }[];
}

export interface VersionItem {
    id: string;
    requestItemId: string | null;
    productId: string | null;
    productName: string | null;
    productSlug: string | null;
    sku: string | null;
    /** Fase 4: ausente em API antiga. */
    variant?: LineVariant | null;
    description: string | null;
    quantity: number;
    unitPriceMinor: string;
    unitCostMinor: string | null;
    offerId: string | null;
    marginBp: number | null;
    floorBp: number;
}

export interface QuoteVersion {
    id: string;
    number: number;
    kind: QuoteKind;
    status: QuoteVersionStatus;
    validUntil: string | null;
    depositMinor: string | null;
    depositDueDays: number | null;
    balanceDueDays: number | null;
    freightEstimateMinor: string | null;
    terms: string | null;
    totalMinor: string;
    sentAt: string | null;
    decidedAt: string | null;
    decisionReason: string | null;
    items: VersionItem[];
    /** Fase 3: o pedido criado no aceite; `null` nas outras versões. */
    order?: VersionOrder | null;
}

export interface Quote {
    id: string;
    mode: QuoteMode;
    versions: QuoteVersion[];
}

export interface QuoteEvent {
    type: string;
    body: string | null;
    data: Record<string, unknown> | null;
    actorAdminId: string | null;
    actorUserId: string | null;
    createdAt: string;
}

export interface QuoteDetail {
    id: string;
    code: string;
    status: QuoteRequestStatus;
    urgent: boolean;
    note: string | null;
    desiredBy: string | null;
    nextStep: string | null;
    nextStepDueAt: string | null;
    lastActivityAt: string;
    closedReason: string | null;
    createdAt: string;
    customer: { id: string; name: string; email: string };
    assignee: { id: string; name: string } | null;
    items: RequestItem[];
    /** Fase 4: só produtos com variação viva; ausente em API antiga. */
    productVariants?: ProductVariants[];
    offers: Offer[];
    quotes: Quote[];
    events: QuoteEvent[];
}

export const REQUEST_TONE: Record<QuoteRequestStatus, StatusTone> = {
    OPEN: 'warning',
    IN_PROGRESS: 'info',
    PROPOSAL_SENT: 'warning',
    ACCEPTED: 'success',
    CLOSED: 'neutral',
};

export const VERSION_TONE: Record<QuoteVersionStatus, StatusTone> = {
    DRAFT: 'neutral',
    SENT: 'warning',
    EXPIRED: 'danger',
    ACCEPTED: 'success',
    DECLINED: 'danger',
    REPLACED: 'neutral',
};

export function itemLabel(item: {
    productName: string | null;
    description: string | null;
    sku?: string | null;
    variant?: LineVariant | null;
}) {
    const base = item.productName ?? item.description ?? '—';
    const name = item.variant ? `${base} — ${item.variant.label}` : base;
    const sku = item.variant?.sku ?? item.sku;
    return sku ? `${sku} · ${name}` : name;
}

/** Data da API (UTC) no formato do `<input type="datetime-local">`, no fuso de quem usa. */
export function toLocalInput(value: string | null) {
    if (!value) return '';
    const date = new Date(value);
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function percent(bp: number | null) {
    return bp === null ? '—' : `${(bp / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}
