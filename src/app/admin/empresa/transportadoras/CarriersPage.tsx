'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MapPin, Plus, ShieldCheck, Truck } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { AnjunPortalSession } from '@/components/admin/AnjunPortal/AnjunPortalSession';
import { CopyButton } from '@/components/admin/CopyButton';
import { EmptyState } from '@/components/admin/EmptyState';
import { FreightTabs } from '@/components/admin/FreightTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { SupplierStatus } from '@/types/api';
import { carrierMoney, type CarrierChannels, type CarrierProviderStatus } from '@/types/carrier';
import {
    INTEGRATION_LABELS,
    receivingAddressText,
    type ShippingCarrier,
    type ShippingRateLine,
} from '@/types/shipping-table';
import { useShippingTable } from '../frete/ShippingTablePage';

/**
 * Transportadoras (30/11/2026): quem contratamos para levar o pacote. É o
 * cadastro de fornecedor de frete, com a API (Westlink ou 3CQ) e o endereço de
 * recebimento — o armazém dela na China, para onde o nosso armazém manda os
 * pacotes. As linhas de cada uma ficam em Modalidades e linhas.
 */
export function CarriersPage() {
    const { t } = useTranslation();
    const { table, error } = useShippingTable();

    return (
        <div className="grid gap-6">
            <FreightTabs />
            <PageHeader
                description={t('carriers.description')}
                title={t('freightTabs.carriers')}
                actions={
                    <ButtonLink
                        href="/admin/empresa/fornecedores/novo?tipo=SHIPPING"
                        leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                        size="small"
                    >
                        {t('carriers.new')}
                    </ButtonLink>
                }
            />
            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {!table && !error && <SkeletonCards label={t('freightTabs.carriers')} />}
            {table && table.carriers.length === 0 && <EmptyState title={t('carriers.empty')} />}
            {table && (
                <div className="grid gap-5 xl:grid-cols-2">
                    {table.carriers.map((carrier) => (
                        <CarrierCard
                            carrier={carrier}
                            key={carrier.id}
                            lines={table.lines.filter((line) => line.supplierId === carrier.id)}
                            apiConfigured={carrier.integration ? table.apiConfigured[carrier.integration] : false}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function CarrierCard({
    carrier,
    lines,
    apiConfigured,
}: {
    carrier: ShippingCarrier;
    lines: ShippingRateLine[];
    apiConfigured: boolean;
}) {
    const { t } = useTranslation();
    const active = lines.filter((line) => line.isActive);
    const address = carrier.receivingAddress;

    return (
        <SectionCard
            action={
                <ButtonLink href={`/admin/empresa/fornecedores/${carrier.id}/editar`} size="small" variant="ghost">
                    {t('carriers.edit')}
                </ButtonLink>
            }
            description={
                <span className="flex flex-wrap items-center gap-1.5">
                    {carrier.integration ? (
                        <StatusPill tone={apiConfigured ? 'success' : 'warning'}>
                            {apiConfigured
                                ? t('carriers.apiOn', { api: INTEGRATION_LABELS[carrier.integration] })
                                : t('carriers.apiNotConfigured', { api: INTEGRATION_LABELS[carrier.integration] })}
                        </StatusPill>
                    ) : (
                        <StatusPill tone="neutral">{t('carriers.manual')}</StatusPill>
                    )}
                    {carrier.status !== 'ACTIVE' && (
                        <StatusPill tone="neutral">
                            {t(`suppliers.statuses.${carrier.status as SupplierStatus}`)}
                        </StatusPill>
                    )}
                    <span>{t('carriers.lineCount', { active: active.length, total: lines.length })}</span>
                </span>
            }
            icon={<Truck aria-hidden="true" />}
            title={carrier.name}
        >
            <div className="grid gap-4 text-sm">
                <div className="grid gap-1">
                    <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-muted uppercase dark:text-night-muted">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('carriers.receivingAddress')}
                    </p>
                    {address ? (
                        <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-background p-3 dark:bg-night-soft">
                            <div className="min-w-0">
                                <p className="m-0 font-semibold text-ink dark:text-night-text">
                                    {address.recipient} · <span className="mm-data">{address.phone}</span>
                                </p>
                                <p className="m-0 break-words text-ink dark:text-night-text">{address.address}</p>
                                {address.notes && (
                                    <p className="m-0 mt-1 text-xs text-muted dark:text-night-muted">{address.notes}</p>
                                )}
                            </div>
                            <CopyButton iconOnly label={t('carriers.copy')} text={receivingAddressText(address)} />
                        </div>
                    ) : (
                        <p className="m-0 rounded-lg bg-amber-50 p-3 text-amber-800 dark:bg-night-soft dark:text-night-warning">
                            {t('carriers.noAddress')}
                        </p>
                    )}
                </div>

                <div className="grid gap-1">
                    <p className="m-0 text-xs font-semibold text-muted uppercase dark:text-night-muted">
                        {t('carriers.lines')}
                    </p>
                    {lines.length === 0 ? (
                        <p className="m-0 text-muted dark:text-night-muted">{t('carriers.noLines')}</p>
                    ) : (
                        <ul className="m-0 grid list-none gap-1 p-0">
                            {lines.map((line) => (
                                <li className="flex flex-wrap items-baseline gap-x-2" key={line.id}>
                                    <span className="mm-data font-semibold text-ink dark:text-night-text">
                                        {line.code}
                                    </span>
                                    <span className="text-ink dark:text-night-text">{line.name}</span>
                                    <span className="text-xs text-muted dark:text-night-muted">
                                        {[line.modalityName, line.deliveryCarrier].filter(Boolean).join(' · ')}
                                    </span>
                                    {!line.isActive && (
                                        <StatusPill tone="neutral">{t('shippingTable.status.inactive')}</StatusPill>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                    <Link
                        className="text-primary no-underline hover:underline dark:text-night-accent"
                        href="/admin/empresa/frete"
                    >
                        {t('carriers.openLines')}
                    </Link>
                </div>

                {carrier.integration === 'WESTLINK' && apiConfigured && <WestlinkAccount />}
                {carrier.integration === '3CQ' && apiConfigured && <ThreeCqAccount />}
                {carrier.integration === 'ANJUN' && apiConfigured && <AnjunPortalSession />}
            </div>
        </SectionCard>
    );
}

/**
 * Conferir a conta Westlink: testa as credenciais e lista canais liberados
 * que ainda não estão na tabela, com link para cadastrar.
 */
function WestlinkAccount() {
    const { t } = useTranslation();
    const [data, setData] = useState<CarrierChannels>();
    const [error, setError] = useState<string>();
    const [checking, setChecking] = useState(false);

    function check() {
        setChecking(true);
        api<CarrierChannels>('/carrier-shipments/channels?check=true')
            .then((loaded) => {
                setData(loaded);
                setError(undefined);
            })
            .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')))
            .finally(() => setChecking(false));
    }

    return (
        <div className="grid gap-2 border-t border-line pt-3 dark:border-night-line">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-xs font-semibold text-muted uppercase dark:text-night-muted">
                    {t('carriers.account')}
                </p>
                <Button
                    leadingIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                    loading={checking}
                    onClick={check}
                    size="small"
                    variant="secondary"
                >
                    {t('carrier.page.checkAccount')}
                </Button>
            </div>
            {error && <p className="m-0 text-origin-700 dark:text-night-coral">{error}</p>}
            {data?.accountError && <p className="m-0 text-origin-700 dark:text-night-coral">{data.accountError}</p>}
            {data && !data.accountError && data.otherAccountChannels.length === 0 && (
                <p className="m-0 text-muted dark:text-night-muted">{t('carriers.accountOk')}</p>
            )}
            {data && data.otherAccountChannels.length > 0 && (
                <>
                    <p className="m-0 text-muted dark:text-night-muted">{t('carrier.page.otherChannelsHint')}</p>
                    <ul className="m-0 grid list-none gap-1 p-0">
                        {data.otherAccountChannels.map((channel) => (
                            <li key={channel.code}>
                                <span className="mm-data font-semibold text-ink dark:text-night-text">
                                    {channel.code}
                                </span>{' '}
                                <span className="text-muted dark:text-night-muted">{channel.name}</span>{' '}
                                <a
                                    className="text-primary no-underline hover:underline dark:text-night-accent"
                                    href={`/admin/empresa/frete?westlink=${encodeURIComponent(channel.code)}&nome=${encodeURIComponent(channel.name)}`}
                                >
                                    {t('shippingTable.api.addFromAccount')}
                                </a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}

/** Conferir a conta 3CQ: testa as credenciais e mostra o saldo pré-pago (impostos). */
function ThreeCqAccount() {
    const { t } = useTranslation();
    const [data, setData] = useState<CarrierProviderStatus>();
    const [error, setError] = useState<string>();
    const [checking, setChecking] = useState(false);

    function check() {
        setChecking(true);
        api<CarrierChannels>('/carrier-shipments/channels?check=true')
            .then((loaded) => {
                setData(loaded.providers.find((provider) => provider.integration === '3CQ'));
                setError(undefined);
            })
            .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')))
            .finally(() => setChecking(false));
    }

    return (
        <div className="grid gap-2 border-t border-line pt-3 dark:border-night-line">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-xs font-semibold text-muted uppercase dark:text-night-muted">
                    {t('carriers.account')}
                </p>
                <Button
                    leadingIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                    loading={checking}
                    onClick={check}
                    size="small"
                    variant="secondary"
                >
                    {t('carrier.page.checkAccount')}
                </Button>
            </div>
            {error && <p className="m-0 text-origin-700 dark:text-night-coral">{error}</p>}
            {data?.accountError && <p className="m-0 text-origin-700 dark:text-night-coral">{data.accountError}</p>}
            {data && !data.accountError && (
                <p className="m-0 text-ink dark:text-night-text">
                    {data.balance
                        ? t('carrier.page.balance', {
                              amount: carrierMoney(Math.round(data.balance.amount * 100), data.balance.currency),
                          })
                        : t('carriers.accountOk')}
                </p>
            )}
        </div>
    );
}
