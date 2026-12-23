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
import { useAdminStore } from '@/components/admin/StoreContext';
import { Toolbar } from '@/components/admin/Toolbar';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import { cny, formatDate, type Page, type PreSaleReceivable } from '@/types/api';

type Scope = 'all' | 'waiting' | 'due' | 'overdue';
const SCOPES: Scope[] = ['all', 'waiting', 'due', 'overdue'];
const LIMIT = 25;

/**
 * Restantes de pré-venda com sinal (`GET /orders/pre-sale-receivables`). Do
 * vencimento mais próximo ao mais distante; sem vencimento, na ordem em que os
 * sinais foram pagos — a ordem de destinar as unidades se vier menos. Cancelar
 * e devolver o sinal é feito no pedido.
 */
export function PreSaleReceivablesPage() {
    const { t } = useTranslation();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const { current } = useAdminStore();
    const slug = current?.slug ?? null;

    const scopeParam = params.get('filtro');
    const scope: Scope = SCOPES.includes(scopeParam as Scope) ? (scopeParam as Scope) : 'all';
    const page = Math.max(1, Number(params.get('pagina')) || 1);

    const [result, setResult] = useState<Page<PreSaleReceivable> & { totalBalanceMinor: string }>();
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
        let active = true;
        const query = new URLSearchParams({ scope, page: String(page), limit: String(LIMIT) });
        api<Page<PreSaleReceivable> & { totalBalanceMinor: string }>(`/orders/pre-sale-receivables?${query}`)
            .then((rows) => {
                if (!active) return;
                setResult(rows);
                setError(undefined);
            })
            .catch(() => {
                if (active) setError(t('preSaleReceivables.loadError'));
            });
        return () => {
            active = false;
        };
    }, [scope, page, t]);

    const columns: DataTableColumn<PreSaleReceivable>[] = [
        {
            key: 'order',
            header: t('preSaleReceivables.columns.order'),
            cell: (row) => (
                <Link
                    className="mm-data font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                    href={storeHref(slug, `/admin/pedidos/${row.orderId}`)}
                >
                    #{row.orderId.slice(0, 8)}
                </Link>
            ),
        },
        {
            key: 'product',
            header: t('preSaleReceivables.columns.product'),
            cell: (row) => (
                <span>
                    {row.quantity > 1 ? `${row.quantity}× ` : ''}
                    {row.productName}
                </span>
            ),
        },
        {
            key: 'customer',
            header: t('preSaleReceivables.columns.customer'),
            cell: (row) => (
                <span className="grid">
                    <span>{row.customer.name}</span>
                    <span className="text-xs text-muted dark:text-night-muted">{row.customer.email}</span>
                </span>
            ),
        },
        {
            key: 'balance',
            header: t('preSaleReceivables.columns.balance'),
            numeric: true,
            cell: (row) => (
                <span className="grid">
                    <span className="mm-data font-semibold">{cny(row.balanceDueMinor)}</span>
                    <span className="mm-data text-xs text-muted dark:text-night-muted">
                        {t('preSaleReceivables.depositPaid', {
                            amount: cny(row.depositAmountMinor),
                            date: formatDate(row.depositPaidAt),
                        })}
                    </span>
                </span>
            ),
        },
        {
            key: 'due',
            header: t('preSaleReceivables.columns.due'),
            cell: (row) =>
                row.balanceDueAt ? (
                    <span className="flex flex-wrap items-center gap-2">
                        <span className="mm-data">{formatDate(row.balanceDueAt)}</span>
                        {row.overdue && (
                            <StatusPill tone={row.graceEnded ? 'danger' : 'warning'}>
                                {t(row.graceEnded ? 'preSaleReceivables.graceEnded' : 'preSaleReceivables.overdue')}
                            </StatusPill>
                        )}
                    </span>
                ) : (
                    <span className="text-muted dark:text-night-muted">{t('preSaleReceivables.notArrived')}</span>
                ),
        },
    ];

    const pages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;

    return (
        <div className="grid gap-6">
            <PageHeader description={t('preSaleReceivables.description')} title={t('preSaleReceivables.title')} />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}

            <SectionCard
                description={
                    result && result.total > 0
                        ? t('preSaleReceivables.sum', {
                              amount: cny(result.totalBalanceMinor),
                              count: result.total,
                          })
                        : undefined
                }
                flush
                title={t('preSaleReceivables.listTitle')}
            >
                <Toolbar>
                    <FilterTabs
                        label={t('preSaleReceivables.listTitle')}
                        onChange={(value) => setParams({ filtro: value === 'all' ? null : value })}
                        options={SCOPES.map((value) => ({ value, label: t(`preSaleReceivables.scopes.${value}`) }))}
                        value={scope}
                    />
                </Toolbar>
                <DataTable
                    caption={t('preSaleReceivables.listTitle')}
                    columns={columns}
                    empty={<EmptyState title={t('preSaleReceivables.empty')} />}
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
