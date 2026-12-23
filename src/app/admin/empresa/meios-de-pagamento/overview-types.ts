/** Resposta de `GET /payment-methods/overview` (backend, `AdminPaymentOverviewService`). */
export type PaymentBlocker = 'CREDENTIAL' | 'DEPLOY' | 'METHOD_SWITCH' | 'FEES';
export type PaymentStatus = 'ACTIVE' | 'READY' | 'BLOCKED';

export interface PaymentCostSimulation {
    installments: number;
    /** Centavos de BRL, como texto. */
    chargeMinor: string;
    productMinor: string;
    marginMinor: string;
    processorFeeMinor: string;
    fxCostMinor: string;
    iofMinor: string;
    passThroughMinor: string;
    receivedMinor: string;
    differenceMinor: string;
}

export interface PaymentOverviewUse {
    storeId: number;
    storeName: string;
    storeSlug: string;
    storeActive: boolean;
    role: 'ALL' | 'PILOT';
    accessMode: 'ENABLED' | 'DISABLED' | 'ONLY_LISTED' | 'EXCEPT_LISTED';
    /** Cobra na moeda da loja, sem câmbio travado: o total difere da simulação. */
    foreignStore: boolean;
}

export interface PaymentOverviewMethod {
    method: 'PIX' | 'CARD';
    status: PaymentStatus;
    blockers: PaymentBlocker[];
    missingFees: string[];
    uses: PaymentOverviewUse[];
    maxInstallments: number;
    fxMode: 'BRL' | 'LOCKED';
    estimated: boolean;
    fees: {
        processorBasisPoints: number | null;
        processorFixedMinor: number | null;
        fxBasisPoints: number | null;
        iofBasisPoints: number | null;
    };
    simulations: PaymentCostSimulation[];
}

export type PaymentProviderName = 'ABACATEPAY' | 'AIRWALLEX' | 'ANTOM' | 'STRIPE';

export interface PaymentOverviewProvider {
    provider: PaymentProviderName;
    configured: boolean;
    enabled: boolean;
    methods: PaymentOverviewMethod[];
}

export interface PaymentOverview {
    creditAmountMinor: string;
    spotRate: string;
    rateObtainedAt: string;
    marginBasisPoints: number;
    providers: PaymentOverviewProvider[];
}
