'use client';

import { useEffect, useState } from 'react';
import { Mail, Settings2, Store } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminStoreDetail } from '@/types/company';
import { SuperadminOnly } from '../company-shared';

/** Lojas da empresa (fase 5, A10b): cada uma abre o cadastro e a identidade dos e-mails. */
export function StoresListPage() {
    return (
        <SuperadminOnly>
            <StoresList />
        </SuperadminOnly>
    );
}

function StoresList() {
    const { t } = useTranslation();
    const [stores, setStores] = useState<AdminStoreDetail[]>();
    const [error, setError] = useState<string>();

    useEffect(() => {
        api<AdminStoreDetail[]>('/stores')
            .then(setStores)
            .catch((err) => setError(err instanceof ApiError ? err.message : t('company.stores.loadError')));
    }, [t]);

    return (
        <div className="grid gap-6">
            <PageHeader title={t('company.stores.title')} description={t('company.stores.description')} />
            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {!stores && !error && <SkeletonCards label={t('company.stores.title')} />}
            {stores && (
                <div className="grid gap-4 lg:grid-cols-2">
                    {stores.map((store) => (
                        <SectionCard
                            key={store.id}
                            icon={
                                <span
                                    aria-hidden="true"
                                    className="block h-4 w-4 rounded-full border border-line dark:border-night-line"
                                    style={{ background: store.brandColor }}
                                />
                            }
                            title={store.name}
                            description={`${store.slug} · ${store.code}`}
                            action={
                                <StatusPill tone={store.isActive ? 'success' : 'neutral'}>
                                    {store.isActive ? t('company.stores.active') : t('company.stores.inactive')}
                                </StatusPill>
                            }
                        >
                            <div className="grid gap-3 text-sm">
                                <p className="m-0 text-muted dark:text-night-muted">
                                    {[
                                        store.locales.join(', '),
                                        store.currencies.join(', '),
                                        t('company.stores.countryCount', { count: store.countries.length }),
                                    ].join(' · ')}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {store.isBr && <StatusPill tone="info">{t('company.stores.brBadge')}</StatusPill>}
                                    {!store.isBr && (
                                        <StatusPill tone={store.seller ? 'success' : 'warning'}>
                                            {store.seller
                                                ? t('company.stores.sellerOf', { name: store.seller.legalName })
                                                : t('company.stores.noSeller')}
                                        </StatusPill>
                                    )}
                                    <StatusPill tone={store.emailThemeSaved ? 'success' : 'warning'}>
                                        {store.emailThemeSaved
                                            ? t('company.stores.themeSaved')
                                            : t('company.stores.themeMissing')}
                                    </StatusPill>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <ButtonLink
                                        href={`/admin/empresa/lojas/${store.slug}`}
                                        leadingIcon={<Settings2 className="h-4 w-4" aria-hidden="true" />}
                                        size="small"
                                        variant="secondary"
                                    >
                                        {t('company.stores.openSettings')}
                                    </ButtonLink>
                                    <ButtonLink
                                        href={`/admin/empresa/lojas/${store.slug}/emails`}
                                        leadingIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
                                        size="small"
                                        variant="ghost"
                                    >
                                        {t('company.stores.openEmails')}
                                    </ButtonLink>
                                </div>
                            </div>
                        </SectionCard>
                    ))}
                </div>
            )}
            {stores && stores.length === 0 && (
                <p className="m-0 flex items-center gap-2 text-sm text-muted dark:text-night-muted">
                    <Store className="h-4 w-4" aria-hidden="true" />
                    {t('company.stores.empty')}
                </p>
            )}
        </div>
    );
}
