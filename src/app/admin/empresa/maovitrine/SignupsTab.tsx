'use client';

import { useEffect, useState } from 'react';
import { Alert } from '@/components/admin/Alert';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { Pagination } from '@/components/admin/Pagination';
import { SectionCard } from '@/components/admin/SectionCard';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { formatDate, type Page } from '@/types/api';
import type { VitrineSignup } from './maovitrine-types';

const LIMIT = 50;

/** Quem tentou se cadastrar na vitrine. A senha nunca é gravada. */
export function SignupsTab() {
    const { t } = useTranslation();
    const [pageNumber, setPageNumber] = useState(1);
    const [loaded, setLoaded] = useState<{ page: number; data: Page<VitrineSignup> }>();
    const [error, setError] = useState<string>();

    useEffect(() => {
        let active = true;
        api<Page<VitrineSignup>>(`/vitrine/signups?page=${pageNumber}&limit=${LIMIT}`)
            .then((data) => {
                if (active) setLoaded({ page: pageNumber, data });
            })
            .catch(() => {
                if (active) setError(t('maoVitrine.loadError'));
            });
        return () => {
            active = false;
        };
    }, [pageNumber, t]);

    const result = loaded?.page === pageNumber ? loaded.data : undefined;
    const totalPages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;

    const columns: DataTableColumn<VitrineSignup>[] = [
        {
            key: 'person',
            header: t('maoVitrine.signups.columns.person'),
            cell: (signup) => (
                <span className="block min-w-0">
                    <span className="block text-sm font-semibold">{signup.name}</span>
                    <span className="block break-all text-xs text-muted dark:text-night-muted">{signup.email}</span>
                </span>
            ),
        },
        {
            key: 'product',
            header: t('maoVitrine.signups.columns.product'),
            hideBelow: 'md',
            cell: (signup) => (
                <span className="line-clamp-2 text-xs">{signup.product?.title ?? t('maoVitrine.signups.fromHome')}</span>
            ),
        },
        {
            key: 'origin',
            header: t('maoVitrine.signups.columns.origin'),
            hideBelow: 'lg',
            cell: (signup) => (
                <span className="block max-w-xs text-xs text-muted dark:text-night-muted">
                    <span className="block tabular-nums">{signup.ip ?? '—'}</span>
                    <span className="line-clamp-1 block" title={signup.userAgent ?? undefined}>
                        {signup.userAgent ?? '—'}
                    </span>
                </span>
            ),
        },
        {
            key: 'createdAt',
            header: t('maoVitrine.signups.columns.createdAt'),
            cell: (signup) => <span className="text-xs tabular-nums">{formatDate(signup.createdAt)}</span>,
        },
    ];

    return (
        <SectionCard description={t('maoVitrine.signups.description')} title={t('maoVitrine.tabs.signups')}>
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
            <DataTable
                caption={t('maoVitrine.tabs.signups')}
                columns={columns}
                empty={<p className="text-sm text-muted dark:text-night-muted">{t('maoVitrine.signups.empty')}</p>}
                loading={!result && !error}
                loadingLabel={t('maoVitrine.loading')}
                rowKey={(signup) => signup.id}
                rows={result?.data ?? []}
            />
            {result && totalPages > 1 && (
                <Pagination
                    nextLabel={t('common.pagination.next')}
                    onChange={setPageNumber}
                    page={pageNumber}
                    previousLabel={t('common.pagination.previous')}
                    summary={`${t('common.pagination.page', { page: pageNumber, total: totalPages })} · ${t('maoVitrine.signups.count', { count: result.total })}`}
                    totalPages={totalPages}
                />
            )}
        </SectionCard>
    );
}
