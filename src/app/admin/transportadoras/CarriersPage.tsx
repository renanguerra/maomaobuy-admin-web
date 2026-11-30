'use client';

import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Truck } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { CarrierChannelBadges, CarrierChannelDetails, CarrierSimulator } from '@/components/admin/CarrierShipments';
import { FreightTabs } from '@/components/admin/FreightTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import {
    carrierMoney,
    carrierName,
    kilograms,
    type CarrierChannel,
    type CarrierChannels,
    type CarrierProviderStatus,
} from '@/types/carrier';

/**
 * As linhas da Westlink e da 3CQ para o Brasil, com tudo o que a tabela de
 * preços diz de cada uma. "Conferir conta" pergunta às APIs quais linhas
 * estão liberadas (Westlink) e o saldo (3CQ) — é também o teste mais rápido
 * de que as credenciais funcionam.
 */
export function CarriersPage() {
    const { t } = useTranslation();
    const [data, setData] = useState<CarrierChannels>();
    const [error, setError] = useState<string>();
    const [checking, setChecking] = useState(false);

    const load = useCallback(
        (check: boolean) => {
            api<CarrierChannels>(`/carrier-shipments/channels${check ? '?check=true' : ''}`)
                .then((loaded) => {
                    setData(loaded);
                    setError(undefined);
                })
                .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')))
                .finally(() => setChecking(false));
        },
        [t],
    );

    useEffect(() => {
        load(false);
    }, [load]);

    return (
        <div className="grid gap-6">
            <FreightTabs />
            <PageHeader
                description={t('carrier.page.description')}
                title={t('carrier.page.title')}
                actions={
                    <Button
                        disabled={!data?.configured}
                        leadingIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                        loading={checking}
                        onClick={() => {
                            setChecking(true);
                            load(true);
                        }}
                        size="small"
                        variant="secondary"
                    >
                        {t('carrier.page.checkAccount')}
                    </Button>
                }
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {data && !data.configured && (
                <Alert tone="warning" title={t('carrier.page.notConfiguredTitle')}>
                    <p>{t('carrier.page.notConfigured')}</p>
                </Alert>
            )}
            {data?.providers
                ?.filter((provider) => provider.accountError)
                .map((provider) => (
                    <Alert
                        key={provider.integration}
                        tone="danger"
                        title={t('carrier.page.accountError', { carrier: provider.name })}
                    >
                        <p>{provider.accountError}</p>
                    </Alert>
                ))}
            {data?.providers && <ProviderAccounts providers={data.providers} />}
            {!data && !error && <SkeletonCards label={t('carrier.page.title')} />}

            {data && <CarrierSimulator />}

            {data && <ChannelComparison channels={data.channels} />}

            {data && (
                <div className="grid gap-5 xl:grid-cols-2">
                    {data.channels.map((channel) => (
                        <ChannelCard channel={channel} key={channel.code} />
                    ))}
                </div>
            )}

            {data && data.otherAccountChannels.length > 0 && (
                <SectionCard description={t('carrier.page.otherChannelsHint')} title={t('carrier.page.otherChannels')}>
                    <ul className="m-0 grid list-none gap-1 p-0 text-sm sm:grid-cols-2">
                        {data.otherAccountChannels.map((channel) => (
                            <li key={channel.code}>
                                <span className="mm-data font-semibold text-ink dark:text-night-text">
                                    {channel.code}
                                </span>{' '}
                                <span className="text-muted dark:text-night-muted">{channel.name}</span>{' '}
                                <a
                                    className="text-primary no-underline hover:underline dark:text-night-accent"
                                    href={`/admin/frete?westlink=${encodeURIComponent(channel.code)}&nome=${encodeURIComponent(channel.name)}`}
                                >
                                    {t('shippingTable.api.addFromAccount')}
                                </a>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}
        </div>
    );
}

/**
 * As dez linhas lado a lado, para escolher sem ler dez cartões. Cada código
 * leva ao cartão completo.
 */
function ChannelComparison({ channels }: { channels: CarrierChannel[] }) {
    const { t } = useTranslation();
    const headers = [
        t('carrier.page.compare.line'),
        t('carrier.page.compare.weight'),
        t('carrier.channel.volumetric'),
        t('carrier.channel.cargo'),
        t('carrier.channel.days'),
        t('carrier.page.compare.account'),
    ];
    return (
        <SectionCard flush title={t('carrier.page.compare.title')}>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-sm">
                    <thead>
                        <tr className="border-b border-line text-left text-xs text-muted dark:border-night-line dark:text-night-muted">
                            {headers.map((header) => (
                                <th className="px-4 py-2 font-semibold" key={header} scope="col">
                                    {header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {channels.map((channel) => (
                            <tr
                                className="border-b border-line last:border-0 dark:border-night-line"
                                key={channel.code}
                            >
                                <th className="px-4 py-2 text-left font-normal" scope="row">
                                    <span className="text-xs text-muted dark:text-night-muted">
                                        {carrierName(channel.integration)}
                                    </span>{' '}
                                    <a
                                        className="mm-data font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                                        href={`#linha-${channel.code}`}
                                    >
                                        {channel.code}
                                    </a>{' '}
                                    <span className="text-ink dark:text-night-text">{channel.name}</span>
                                    {channel.preferred && (
                                        <span className="ml-1.5 align-middle">
                                            <StatusPill tone="success">{t('carrier.channel.preferred')}</StatusPill>
                                        </span>
                                    )}
                                </th>
                                <td className="mm-data px-4 py-2 whitespace-nowrap">
                                    {kilograms(channel.maxWeightGrams)}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap">
                                    {channel.volumetricDivisor
                                        ? `÷${channel.volumetricDivisor}`
                                        : t('carrier.channel.noVolumetric')}
                                </td>
                                <td className="px-4 py-2">
                                    {channel.cargoTypes.map((type) => t(`carrier.cargo.${type}`)).join(', ')}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap">
                                    {t('carrier.channel.daysValue', {
                                        min: channel.estimatedDays.min,
                                        max: channel.estimatedDays.max,
                                    })}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap">
                                    {channel.enabledForAccount === null
                                        ? t('common.dash')
                                        : channel.enabledForAccount
                                          ? t('carrier.page.enabled')
                                          : t('carrier.page.notEnabled')}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </SectionCard>
    );
}

function ChannelCard({ channel }: { channel: CarrierChannel }) {
    const { t } = useTranslation();
    return (
        <div className="scroll-mt-6" id={`linha-${channel.code}`}>
            <SectionCard
                icon={<Truck aria-hidden="true" />}
                title={
                    <span className="inline-flex flex-wrap items-center gap-2">
                        <span className="text-muted dark:text-night-muted">{carrierName(channel.integration)}</span>
                        <span className="mm-data">{channel.code}</span>
                        <span>{channel.name}</span>
                    </span>
                }
                action={
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                        <CarrierChannelBadges channel={channel} />
                        {channel.enabledForAccount !== null && (
                            <StatusPill tone={channel.enabledForAccount ? 'success' : 'danger'}>
                                {channel.enabledForAccount ? t('carrier.page.enabled') : t('carrier.page.notEnabled')}
                            </StatusPill>
                        )}
                    </span>
                }
            >
                <CarrierChannelDetails channel={channel} />
            </SectionCard>
        </div>
    );
}

/** Cada transportadora com API: ligada ou não e, depois de conferir, o saldo. */
function ProviderAccounts({ providers }: { providers: CarrierProviderStatus[] }) {
    const { t } = useTranslation();
    return (
        <SectionCard title={t('carrier.page.providers')}>
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
                {providers.map((provider) => (
                    <li className="grid gap-1" key={provider.integration}>
                        <span className="inline-flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-ink dark:text-night-text">{provider.name}</strong>
                            <StatusPill tone={provider.configured ? 'success' : 'neutral'}>
                                {provider.configured ? t('carrier.page.providerOn') : t('carrier.page.providerOff')}
                            </StatusPill>
                        </span>
                        {provider.balance && (
                            <span className="mm-data text-sm text-ink dark:text-night-text">
                                {t('carrier.page.balance', {
                                    amount: carrierMoney(
                                        Math.round(provider.balance.amount * 100),
                                        provider.balance.currency,
                                    ),
                                })}
                            </span>
                        )}
                        {!provider.configured && (
                            <span className="text-xs leading-relaxed text-muted dark:text-night-muted">
                                {provider.integration === '3CQ'
                                    ? t('carrier.page.threeCqNotConfigured')
                                    : t('carrier.page.notConfigured')}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </SectionCard>
    );
}
