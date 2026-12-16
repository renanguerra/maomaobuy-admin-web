'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/admin/Alert';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { EmptyState } from '@/components/admin/EmptyState';
import { FilterTabs } from '@/components/admin/FilterTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { Toolbar } from '@/components/admin/Toolbar';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import { cny, formatDate, type Page } from '@/types/api';
import type { Receivable } from '../quote-types';

type Scope = 'all' | 'overdue' | 'upcoming' | 'unpaid';
const SCOPES: Scope[] = ['all', 'overdue', 'upcoming', 'unpaid'];
const LIMIT = 25;

/**
 * Sinais e saldos a receber da loja (fase 3, `GET /b2b/receivables`). Do
 * vencimento mais próximo ao mais distante. Cancelar retendo o sinal é feito
 * no pedido, que confere papel, TOTP e se a retenção está ligada.
 */
export function ReceivablesPage() {
    const { t } = useTranslation();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const { current } = useAdminStore();
    const slug = current?.slug ?? null;

    const scopeParam = params.get('filtro');
    const scope: Scope = SCOPES.includes(scopeParam as Scope) ? (scopeParam as Scope) : 'all';
    const page = Math.max(1, Number(params.get('pagina')) || 1);

    const [result, setResult] = useState<Page<Receivable>>();
    const [error, setError] = useState<string>();

    const setParams = useCallback(
        (changes: Record<string, string | null>) => {
            const next = new URLSearchParams(params.toString());
            for (const [key, value] of Object.entries(changes))
                if (value) next.set(key, value);
                else next.delete(key);
            if (!('pagina' in changes)) next.delete('pagina');
            const query = next.toString();
            router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
        },
        [params, pathname, router],
    );

    useEffect(() => {
        const query = new URLSearchParams({ scope, page: String(page), limit: String(LIMIT) });
        api<Page<Receivable>>(`/b2b/receivables?${query}`)
            .then((rows) => {
                setResult(rows);
                setError(undefined);
            })
            .catch(() => setError(t('b2bQuotes.receivables.loadError')));
    }, [scope, page, t]);

    const columns: DataTableColumn<Receivable>[] = [
        {
            key: 'quote',
            header: t('b2bQuotes.receivables.columns.quote'),
            cell: (row) => (
                <Link
                    className="mm-data font-semibold text-ink no-underline hover:underline dark:text-night-text"
                    href={storeHref(slug, `/admin/b2b/${row.quoteRequestId}`)}
                >
                    {row.quoteCode}
                </Link>
            ),
        },
        {
            key: 'customer',
            header: t('b2bQuotes.receivables.columns.customer'),
            cell: (row) => (
                <span className="grid">
                    <span>{row.customer.name}</span>
                    <span className="text-xs text-muted dark:text-night-muted">{row.customer.email}</span>
                </span>
            ),
        },
        {
            key: 'purpose',
            header: t('b2bQuotes.receivables.columns.purpose'),
            cell: (row) => t(`b2bQuotes.receivables.purpose.${row.purpose}`),
        },
        {
            key: 'amount',
            header: t('b2bQuotes.receivables.columns.amount'),
            numeric: true,
            cell: (row) => (
                <span className="grid">
                    <span className="mm-data font-semibold">{cny(row.amountMinor)}</span>
                    {row.purpose !== 'FULL' && (
                        <span className="mm-data text-xs text-muted dark:text-night-muted">
                            {t('b2bQuotes.receivables.ofTotal', { total: cny(row.totalAmountMinor) })}
                        </span>
                    )}
                </span>
            ),
        },
        {
            key: 'due',
            header: t('b2bQuotes.receivables.columns.due'),
            cell: (row) => (
                <span className="flex flex-wrap items-center gap-2">
                    <span className="mm-data">{formatDate(row.dueAt)}</span>
                    {row.overdue && <StatusPill tone="danger">{t('b2bQuotes.receivables.overdue')}</StatusPill>}
                </span>
            ),
        },
        {
            key: 'order',
            header: t('b2bQuotes.receivables.columns.order'),
            align: 'right',
            cell: (row) => (
                <Link
                    className="mm-data text-sm font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                    href={storeHref(slug, `/admin/pedidos/${row.orderId}`)}
                >
                    #{row.orderId.slice(0, 8)}
                </Link>
            ),
        },
    ];

    const pages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref={storeHref(slug, '/admin/b2b')}
                backLabel={t('b2bQuotes.desk.back')}
                description={t('b2bQuotes.receivables.description')}
                title={t('b2bQuotes.receivables.title')}
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}

            <SectionCard flush title={t('b2bQuotes.receivables.title')}>
                <Toolbar>
                    <FilterTabs
                        label={t('b2bQuotes.receivables.title')}
                        onChange={(value) => setParams({ filtro: value === 'all' ? null : value })}
                        options={SCOPES.map((value) => ({ value, label: t(`b2bQuotes.receivables.scopes.${value}`) }))}
                        value={scope}
                    />
                </Toolbar>
                <DataTable
                    caption={t('b2bQuotes.receivables.title')}
                    columns={columns}
                    empty={<EmptyState title={t('b2bQuotes.receivables.empty')} />}
                    loading={!result && !error}
                    loadingLabel={t('common.loading')}
                    minWidth="48rem"
                    rowKey={(row) => row.orderId}
                    rows={result?.data ?? []}
                />
            </SectionCard>

            {result && pages > 1 && (
                <nav className="flex items-center justify-between text-sm">
                    <Button
                        disabled={page <= 1}
                        onClick={() => setParams({ pagina: page > 2 ? String(page - 1) : null })}
                        size="small"
                        variant="secondary"
                    >
                        {t('b2bQuotes.previous')}
                    </Button>
                    <span className="text-muted">{t('b2bQuotes.page', { page, pages })}</span>
                    <Button
                        disabled={page >= pages}
                        onClick={() => setParams({ pagina: String(page + 1) })}
                        size="small"
                        variant="secondary"
                    >
                        {t('b2bQuotes.next')}
                    </Button>
                </nav>
            )}
        </div>
    );
}
