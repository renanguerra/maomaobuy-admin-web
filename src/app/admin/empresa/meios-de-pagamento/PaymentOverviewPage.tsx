'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Calculator, CreditCard, QrCode } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { Skeleton } from '@/components/admin/Skeleton';
import { StatusPill, type StatusTone } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { brl, cny } from '@/types/api';
import type {
    PaymentCostSimulation,
    PaymentOverview,
    PaymentOverviewMethod,
    PaymentOverviewProvider,
    PaymentOverviewUse,
    PaymentStatus,
} from './overview-types';

const STATUS_TONES: Record<PaymentStatus, StatusTone> = {
    ACTIVE: 'success',
    READY: 'info',
    BLOCKED: 'neutral',
};
const STATUS_ORDER: Record<PaymentStatus, number> = { ACTIVE: 0, READY: 1, BLOCKED: 2 };

const PERCENT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const RATE = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const DEFAULT_CREDIT = '100000';

const percent = (basisPoints: number) => `${PERCENT.format(basisPoints / 100)}%`;

/** "1.000,50" ou "1000.50" em fen; fora de ¥ 1 a ¥ 100.000 = inválido. */
function parseYuan(text: string): string | null {
    const trimmed = text.trim();
    const normalized = trimmed.includes(',') ? trimmed.replaceAll('.', '').replace(',', '.') : trimmed;
    if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
    const minor = Math.round(Number(normalized) * 100);
    return minor >= 100 && minor <= 10_000_000 ? String(minor) : null;
}

/** O repasse sobre o que fica conosco (produto + nossa taxa). */
function passThroughPercent(row: PaymentCostSimulation) {
    const kept = Number(row.productMinor) + Number(row.marginMinor);
    return `${PERCENT.format((Number(row.passThroughMinor) / kept) * 100)}%`;
}

/**
 * Meios de pagamento da empresa: o que cobra hoje, o que dá para ligar e quanto
 * custa receber em cada um. Só leitura; ligar, trocar provedor e cadastrar taxa
 * ficam na tela da loja. As contas vêm do backend, das mesmas funções que cobram
 * o cliente.
 */
export function PaymentOverviewPage() {
    const { t } = useTranslation();
    const [text, setText] = useState('1.000,00');
    const [credit, setCredit] = useState(DEFAULT_CREDIT);
    const [loaded, setLoaded] = useState<{ credit: string; overview?: PaymentOverview; error?: string }>();
    const parsed = parseYuan(text);

    useEffect(() => {
        const controller = new AbortController();
        api<PaymentOverview>(`/payment-methods/overview?creditAmountMinor=${credit}`, { signal: controller.signal })
            .then((overview) => setLoaded({ credit, overview }))
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                setLoaded({
                    credit,
                    error:
                        err instanceof ApiError && err.status === 403
                            ? t('paymentOverview.forbidden')
                            : t('paymentOverview.error'),
                });
            });
        return () => controller.abort();
    }, [credit, t]);

    const overview = loaded?.overview;
    const loading = loaded?.credit !== credit;

    function simulate(event: FormEvent) {
        event.preventDefault();
        if (parsed) setCredit(parsed);
    }

    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
            <PageHeader title={t('paymentOverview.title')} description={t('paymentOverview.description')} />
            {loaded?.error && !loading && <Alert tone="danger" title={loaded.error} />}
            {!loaded && <Skeleton className="h-64 w-full rounded-xl" />}
            {overview && (
                <>
                    <SectionCard
                        icon={<Calculator />}
                        title={t('paymentOverview.compare.title')}
                        description={t('paymentOverview.compare.description', {
                            margin: percent(overview.marginBasisPoints),
                            rate: RATE.format(Number(overview.spotRate)),
                        })}
                        action={
                            <form className="flex items-end gap-2" onSubmit={simulate}>
                                <Input
                                    aria-invalid={!parsed}
                                    className="w-40"
                                    inputMode="decimal"
                                    label={t('paymentOverview.compare.amount')}
                                    onChange={(event) => setText(event.target.value)}
                                    suffix="CN¥"
                                    value={text}
                                />
                                <Button disabled={!parsed} loading={loading} type="submit" variant="secondary">
                                    {t('paymentOverview.compare.simulate')}
                                </Button>
                            </form>
                        }
                        flush
                    >
                        {!parsed && (
                            <p className="m-0 px-5 pt-3 text-sm text-origin-700 dark:text-night-coral">
                                {t('paymentOverview.compare.invalid')}
                            </p>
                        )}
                        <CompareTable overview={overview} />
                        <p className="m-0 border-t border-line px-5 py-3 text-xs leading-relaxed text-muted dark:border-night-line dark:text-night-muted">
                            {t('paymentOverview.compare.rule')}
                            {overview.providers.some((provider) => provider.methods.some((item) => item.estimated)) &&
                                ` ${t('paymentOverview.compare.estimatedNote')}`}
                        </p>
                    </SectionCard>
                    {overview.providers.map((provider) => (
                        <ProviderCard key={provider.provider} provider={provider} />
                    ))}
                </>
            )}
        </div>
    );
}

const HEAD = 'px-2.5 py-2 text-right text-xs font-semibold whitespace-nowrap text-muted dark:text-night-muted';
const CELL = 'mm-data px-2.5 py-2.5 text-right whitespace-nowrap';

/** Todos os meios lado a lado, à vista: em uso primeiro, depois do mais barato ao mais caro. */
function CompareTable({ overview }: { overview: PaymentOverview }) {
    const { t } = useTranslation();
    const rows = overview.providers
        .flatMap((provider) =>
            provider.methods.map((method) => ({
                provider: provider.provider,
                method,
                cost: method.simulations.find((item) => item.installments === 1),
            })),
        )
        .sort(
            (a, b) =>
                STATUS_ORDER[a.method.status] - STATUS_ORDER[b.method.status] ||
                Number(a.cost?.chargeMinor ?? Infinity) - Number(b.cost?.chargeMinor ?? Infinity) ||
                0,
        );
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
                <caption className="sr-only">
                    {t('paymentOverview.compare.caption', { amount: cny(overview.creditAmountMinor) })}
                </caption>
                <thead>
                    <tr className="border-b border-line dark:border-night-line">
                        <th className={`${HEAD} pl-5 text-left!`} scope="col">
                            {t('paymentOverview.columns.method')}
                        </th>
                        <CostHeads />
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ provider, method, cost }) => (
                        <tr
                            className="border-b border-line last:border-0 dark:border-night-line"
                            key={`${provider}-${method.method}`}
                        >
                            <th className="py-2.5 pr-3 pl-5 text-left font-semibold whitespace-nowrap" scope="row">
                                {t(`paymentMethods.providerNames.${provider}`)} ·{' '}
                                {t(`paymentOverview.methods.${method.method}`)}
                                <span className="mt-1 block">
                                    <StatusPill tone={STATUS_TONES[method.status]}>
                                        {t(`paymentOverview.status.${method.status}`)}
                                    </StatusPill>
                                </span>
                            </th>
                            {cost ? (
                                <CostCells cost={cost} estimated={method.estimated} />
                            ) : (
                                <td className="px-3 py-2.5 text-right text-muted dark:text-night-muted" colSpan={6}>
                                    {t('paymentOverview.unknownCost')}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function CostHeads() {
    const { t } = useTranslation();
    return (['charge', 'processor', 'fx', 'passThrough', 'margin', 'received'] as const).map((key) => (
        <th className={`${HEAD} last:pr-5`} key={key} scope="col">
            {t(`paymentOverview.columns.${key}`)}
        </th>
    ));
}

function CostCells({ cost, estimated }: { cost: PaymentCostSimulation; estimated: boolean }) {
    const { t } = useTranslation();
    return (
        <>
            <td className={`${CELL} font-bold`}>
                {brl(cost.chargeMinor)}
                {estimated && (
                    <span className="block text-xs font-normal text-muted dark:text-night-muted">
                        {t('paymentOverview.estimated')}
                    </span>
                )}
            </td>
            <td className={CELL}>{brl(cost.processorFeeMinor)}</td>
            <td className={CELL}>{brl(String(BigInt(cost.fxCostMinor) + BigInt(cost.iofMinor)))}</td>
            <td className={CELL}>
                {brl(cost.passThroughMinor)}
                <span className="block text-xs text-muted dark:text-night-muted">{passThroughPercent(cost)}</span>
            </td>
            <td className={CELL}>{brl(cost.marginMinor)}</td>
            <td className={`${CELL} pr-5 font-bold text-jade-700 dark:text-night-success`}>
                {brl(cost.receivedMinor)}
            </td>
        </>
    );
}

function ProviderCard({ provider }: { provider: PaymentOverviewProvider }) {
    const { t } = useTranslation();
    return (
        <SectionCard
            title={t(`paymentMethods.providerNames.${provider.provider}`)}
            description={t(`paymentOverview.providerNotes.${provider.provider}`)}
            flush
        >
            <div className="divide-y divide-line dark:divide-night-line">
                {provider.methods.map((method) => (
                    <MethodBlock key={method.method} method={method} provider={provider} />
                ))}
            </div>
        </SectionCard>
    );
}

function MethodBlock({ method, provider }: { method: PaymentOverviewMethod; provider: PaymentOverviewProvider }) {
    const { t } = useTranslation();
    const Icon = method.method === 'PIX' ? QrCode : CreditCard;
    return (
        <div className="grid gap-3 px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="m-0 flex items-center gap-2 text-sm font-bold">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {t(`paymentOverview.methods.${method.method}`)}
                </h3>
                <StatusPill tone={STATUS_TONES[method.status]}>
                    {t(`paymentOverview.status.${method.status}`)}
                </StatusPill>
                <span className="text-sm text-muted dark:text-night-muted">
                    <FeeText method={method} />
                </span>
            </div>

            {method.uses.length > 0 && (
                <ul className="m-0 grid list-none gap-1 p-0 text-sm">
                    {method.uses.map((use) => (
                        <UseRow key={use.storeId} use={use} />
                    ))}
                </ul>
            )}

            {/* Em uso, o que falta é detalhe de outro caminho; só interessa a quem vai ligar. */}
            {method.status === 'READY' && (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('paymentOverview.readyHint')}</p>
            )}
            {method.status === 'BLOCKED' && (
                <div className="text-sm">
                    <p className="m-0 font-semibold">{t('paymentOverview.missingTitle')}</p>
                    <ol className="mt-1 mb-0 grid gap-1 pl-5 text-muted dark:text-night-muted">
                        {method.blockers.map((blocker) => (
                            <li key={blocker}>
                                {t(`paymentOverview.blockers.${blocker}`, { provider: provider.provider })}
                                {blocker === 'FEES' && (
                                    <code className="block text-xs break-all">{method.missingFees.join(', ')}</code>
                                )}
                            </li>
                        ))}
                    </ol>
                </div>
            )}

            {method.simulations.length > 1 && (
                <details>
                    <summary className="cursor-pointer text-sm font-semibold text-primary dark:text-night-accent">
                        {t('paymentOverview.installments', { count: method.maxInstallments })}
                    </summary>
                    <div className="mt-2 overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-line dark:border-night-line">
                                    <th className={`${HEAD} text-left!`} scope="col">
                                        {t('paymentOverview.columns.installments')}
                                    </th>
                                    <CostHeads />
                                </tr>
                            </thead>
                            <tbody>
                                {method.simulations.map((cost) => (
                                    <tr
                                        className="border-b border-line last:border-0 dark:border-night-line"
                                        key={cost.installments}
                                    >
                                        <th className="px-3 py-2 text-left font-semibold" scope="row">
                                            {cost.installments}x
                                        </th>
                                        <CostCells cost={cost} estimated={method.estimated} />
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </details>
            )}
        </div>
    );
}

/** As taxas do contrato: percentual + fixo do processador e o câmbio. */
function FeeText({ method }: { method: PaymentOverviewMethod }) {
    const { t } = useTranslation();
    const { processorBasisPoints, processorFixedMinor, fxBasisPoints, iofBasisPoints } = method.fees;
    const fixed =
        processorFixedMinor === null
            ? '?'
            : method.fxMode === 'LOCKED'
              ? cny(processorFixedMinor)
              : brl(processorFixedMinor);
    return (
        <>
            {t('paymentOverview.fees.processor', {
                percent: processorBasisPoints === null ? '?' : percent(processorBasisPoints),
                fixed,
            })}
            {' · '}
            {t(`paymentOverview.fees.${method.fxMode}`, {
                percent: fxBasisPoints === null ? '?' : percent(fxBasisPoints),
            })}
            {iofBasisPoints !== null &&
                iofBasisPoints > 0 &&
                ` · ${t('paymentOverview.fees.iof', { percent: percent(iofBasisPoints) })}`}
        </>
    );
}

function UseRow({ use }: { use: PaymentOverviewUse }) {
    const { t } = useTranslation();
    return (
        <li>
            <Link
                className="font-semibold text-primary dark:text-night-accent"
                href={`/admin/${use.storeSlug}/meios-de-pagamento`}
            >
                {use.storeName}
            </Link>
            {': '}
            {t(`paymentMethods.modes.${use.accessMode}`)}
            {use.role === 'PILOT' && ` · ${t('paymentOverview.pilot')}`}
            {!use.storeActive && ` · ${t('paymentOverview.storeInactive')}`}
            <span className="block text-xs text-muted dark:text-night-muted">
                {t(`paymentOverview.passThrough.${use.foreignStore ? 'foreign' : 'brazil'}`)}
            </span>
        </li>
    );
}
