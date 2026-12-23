'use client';

import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill, type StatusTone } from '@/components/admin/StatusPill';
import { SummaryList } from '@/components/admin/SummaryList';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { MessageKey } from '@/i18n/translations';
import { formatDate, moneyInCurrency, type AdminPackage, type AdminStoreFreightCharge } from '@/types/api';

const STATUS_TONE: Record<string, StatusTone> = {
    PENDING: 'warning',
    PAID: 'info',
    SETTLING: 'info',
    SETTLED: 'success',
    REFUND: 'neutral',
    FAILED: 'danger',
    CANCELLED: 'neutral',
};
const REFUND_TONE: Record<string, StatusTone> = { PENDING: 'warning', SUCCEEDED: 'success', FAILED: 'danger' };

/**
 * O que a cotação mostra ao lado do yuan num pacote de outra loja: a moeda do
 * destino e o valor congelado da cotação anterior. `undefined` na BR.
 */
export function storeFreightOf(pkg: AdminPackage): StoreFreightQuoteInfo | undefined {
    if (pkg.freightCharge === undefined && pkg.freightCharges === undefined) return undefined;
    return {
        currency: pkg.freightCharge?.currency ?? (pkg.destination.countryCode === 'BR' ? 'BRL' : 'USD'),
        current: pkg.freightCharge ?? null,
    };
}

export interface StoreFreightQuoteInfo {
    currency: string;
    current: AdminPackage['freightCharge'] | null;
}

/** Bloco "O cliente paga" do diálogo de cotação (outra loja). */
export function StoreFreightQuoteNote({ info }: { info: StoreFreightQuoteInfo }) {
    const { t } = useTranslation();
    return (
        <div className="rounded-lg border border-line p-3 text-sm sm:col-span-2 dark:border-night-line">
            <p className="m-0 font-semibold text-ink dark:text-night-text">
                {t('packages.detail.storeFreight.customerPays')}
                {info.current
                    ? `: ${moneyInCurrency(info.current.amountMinor, info.current.currency)}`
                    : ` (${info.currency})`}
            </p>
            <p className="mt-1 mb-0 text-xs text-muted dark:text-night-muted">
                {info.current
                    ? `${t('packages.detail.storeFreight.rate', {
                          rate: formatRate(info.current.cnyRate),
                          currency: info.current.currency,
                      })}. ${t('packages.detail.storeFreight.requote', { currency: info.currency })}`
                    : t('packages.detail.storeFreight.notQuoted', { currency: info.currency })}
            </p>
        </div>
    );
}

/** Cotação sem os zeros à direita das 8 casas (`0.14147400` → `0,141474`). */
function formatRate(rate: string): string {
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 8 }).format(Number(rate));
}

/** Rótulo de um código vindo da API; código novo que o painel não conhece aparece cru. */
function useLabel() {
    const { t } = useTranslation();
    return (group: string, code: string) => {
        const key = `packages.detail.storeFreight.${group}.${code}`;
        const label = t(key as MessageKey);
        return label === key ? code : label;
    };
}

/**
 * Pacote de outra loja (fase 5): o frete que o cliente paga, congelado na
 * moeda do destino na cotação, e as cobranças no provedor (meio, parcelas,
 * situação, estornos). Não aparece na BR, onde o frete sai da carteira.
 */
export function StoreFreightChargeCard({ pkg }: { pkg: AdminPackage }) {
    const { t } = useTranslation();
    const label = useLabel();
    if (pkg.freightCharge === undefined && pkg.freightCharges === undefined) return null;
    const currency = pkg.freightCharge?.currency ?? (pkg.destination.countryCode === 'BR' ? 'BRL' : 'USD');
    const charges = pkg.freightCharges ?? [];
    return (
        <SectionCard dense title={t('packages.detail.storeFreight.title')}>
            {pkg.freightCharge ? (
                <>
                    <SummaryList
                        rows={[
                            {
                                label: t('packages.detail.storeFreight.customerPays'),
                                value: moneyInCurrency(pkg.freightCharge.amountMinor, pkg.freightCharge.currency),
                                emphasis: true,
                            },
                        ]}
                    />
                    <p className="mt-1 mb-0 text-xs text-muted dark:text-night-muted">
                        {t('packages.detail.storeFreight.rate', {
                            rate: formatRate(pkg.freightCharge.cnyRate),
                            currency: pkg.freightCharge.currency,
                        })}
                        <br />
                        {t('packages.detail.storeFreight.quotedAt', {
                            date: formatDate(pkg.freightCharge.quotedAt),
                            until: formatDate(pkg.freightCharge.payableUntil),
                        })}
                    </p>
                </>
            ) : (
                <p className="m-0 text-sm text-muted dark:text-night-muted">
                    {t('packages.detail.storeFreight.notQuoted', { currency })}
                </p>
            )}
            {pkg.freightDifferenceCharge && (
                <p className="mt-2 mb-0 text-sm font-semibold text-ink dark:text-night-text">
                    {t('packages.detail.storeFreight.difference', {
                        amount: moneyInCurrency(
                            pkg.freightDifferenceCharge.amountMinor,
                            pkg.freightDifferenceCharge.currency,
                        ),
                    })}
                </p>
            )}
            {charges.length === 0 ? (
                <p className="mt-3 mb-0 text-xs text-muted dark:text-night-muted">
                    {t('packages.detail.storeFreight.empty')}
                </p>
            ) : (
                <ul className="m-0 mt-3 grid list-none gap-3 p-0">
                    {charges.map((charge) => (
                        <ChargeRow charge={charge} key={charge.chargeId} label={label} />
                    ))}
                </ul>
            )}
        </SectionCard>
    );
}

function ChargeRow({
    charge,
    label,
}: {
    charge: AdminStoreFreightCharge;
    label: (group: string, code: string) => string;
}) {
    const { t } = useTranslation();
    return (
        <li className="rounded-lg border border-line p-3 dark:border-night-line">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-ink dark:text-night-text">
                    {label('purpose', charge.purpose ?? 'FREIGHT')} ·{' '}
                    {moneyInCurrency(charge.amountMinor, charge.currency)}
                </strong>
                <StatusPill tone={STATUS_TONE[charge.status] ?? 'neutral'}>{label('status', charge.status)}</StatusPill>
            </div>
            <p className="mt-1 mb-0 text-xs text-muted dark:text-night-muted">
                {label('method', charge.method)} ·{' '}
                {charge.installments > 1 || charge.installmentFeeMinor !== '0'
                    ? t('packages.detail.storeFreight.installments', {
                          count: charge.installments,
                          fee: moneyInCurrency(charge.installmentFeeMinor, charge.currency),
                      })
                    : t('packages.detail.storeFreight.cashPayment')}{' '}
                · {formatDate(charge.paidAt ?? charge.createdAt)}
            </p>
            {charge.failureReason && (
                <p className="mt-1 mb-0 text-xs text-danger dark:text-night-danger">{charge.failureReason}</p>
            )}
            {charge.refunds.length > 0 && (
                <div className="mt-2">
                    <p className="m-0 text-xs font-semibold text-ink dark:text-night-text">
                        {t('packages.detail.storeFreight.refundsTitle')} ·{' '}
                        {t('packages.detail.storeFreight.refunded', {
                            amount: moneyInCurrency(charge.refundedMinor, charge.currency),
                        })}
                    </p>
                    <ul className="m-0 mt-1 grid list-none gap-1 p-0">
                        {charge.refunds.map((refund) => (
                            <li
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted dark:text-night-muted"
                                key={refund.id}
                            >
                                <span>
                                    {label('refundReason', refund.reason)} ·{' '}
                                    {moneyInCurrency(refund.amountMinor, refund.currency)} ·{' '}
                                    {formatDate(refund.completedAt ?? refund.createdAt)}
                                </span>
                                <StatusPill tone={REFUND_TONE[refund.status] ?? 'neutral'}>
                                    {label('refundStatus', refund.status)}
                                </StatusPill>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </li>
    );
}
