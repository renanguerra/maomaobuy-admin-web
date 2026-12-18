'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlarmClock, Flame, Handshake, Wallet } from 'lucide-react';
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
import { SearchInput } from '@/components/ui/SearchInput';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api, ApiError } from '@/services/api';
import { formatDate, type Page } from '@/types/api';
import { REQUEST_TONE, type QueueRow } from './quote-types';
import { refreshB2bQueueCounts, useB2bQueueCounts } from './queue-counts';

type Scope = 'unassigned' | 'mine' | 'all';
const SCOPES: Scope[] = ['unassigned', 'mine', 'all'];
const LIMIT = 25;

/**
 * Fila das cotações B2B (fase 2). Urgentes primeiro, depois a mais antiga.
 * Filtros no endereço. "Assumir" tem um vencedor só (a API decide).
 */
export function QuoteQueuePage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const { current } = useAdminStore();
    const slug = current?.slug ?? null;

    const scopeParam = params.get('fila');
    const scope: Scope = SCOPES.includes(scopeParam as Scope) ? (scopeParam as Scope) : 'unassigned';
    const search = params.get('busca') ?? '';
    const page = Math.max(1, Number(params.get('pagina')) || 1);

    // A lista vale só para a aba/busca/página que a pediu: trocou, some até chegar a nova.
    const key = `${scope}|${page}|${search}`;
    const [loaded, setLoaded] = useState<{ key: string; rows?: Page<QueueRow>; error?: string }>();
    const result = loaded?.key === key ? loaded.rows : undefined;
    const error = loaded?.key === key ? loaded.error : undefined;
    const { counts } = useB2bQueueCounts(slug);
    const [claiming, setClaiming] = useState<string>();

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

    /**
     * Só a última consulta vale: trocar de aba rápido cancela a anterior, e a
     * resposta que chegar fora de ordem é descartada pelo número.
     */
    const requestId = useRef(0);
    const controller = useRef<AbortController | undefined>(undefined);
    const load = useCallback(() => {
        controller.current?.abort();
        const current = new AbortController();
        controller.current = current;
        const id = ++requestId.current;
        const query = new URLSearchParams({ scope, page: String(page), limit: String(LIMIT) });
        if (search) query.set('search', search);
        api<Page<QueueRow>>(`/b2b/queue?${query}`, { signal: current.signal })
            .then((rows) => {
                if (id === requestId.current) setLoaded({ key, rows });
            })
            .catch(() => {
                if (id === requestId.current && !current.signal.aborted)
                    setLoaded({ key, error: t('b2bQuotes.loadError') });
            });
    }, [key, scope, page, search, t]);

    useEffect(() => {
        load();
        return () => controller.current?.abort();
    }, [load]);

    async function claim(row: QueueRow) {
        setClaiming(row.id);
        try {
            await api(`/b2b/quote-requests/${row.id}/claim`, { method: 'POST' });
            notify({ tone: 'success', title: t('b2bQuotes.claimed') });
            router.push(storeHref(slug, `/admin/b2b/${row.id}`));
        } catch (caught) {
            notify({ tone: 'danger', title: caught instanceof ApiError ? caught.message : t('b2bQuotes.loadError') });
            load();
            if (slug) void refreshB2bQueueCounts(slug);
        } finally {
            setClaiming(undefined);
        }
    }

    const columns: DataTableColumn<QueueRow>[] = [
        {
            key: 'code',
            header: t('b2bQuotes.columns.code'),
            cell: (row) => (
                <span className="flex items-center gap-2">
                    <Link
                        className="mm-data font-semibold text-ink no-underline hover:underline dark:text-night-text"
                        href={storeHref(slug, `/admin/b2b/${row.id}`)}
                    >
                        {row.code}
                    </Link>
                    {row.urgent && (
                        <span title={t('b2bQuotes.urgent')}>
                            <Flame className="h-4 w-4 text-danger" aria-label={t('b2bQuotes.urgent')} />
                        </span>
                    )}
                    {row.stale && (
                        <span title={t('b2bQuotes.stale')}>
                            <AlarmClock className="h-4 w-4 text-warning" aria-label={t('b2bQuotes.stale')} />
                        </span>
                    )}
                </span>
            ),
        },
        { key: 'customer', header: t('b2bQuotes.columns.customer'), cell: (row) => row.customer.name },
        { key: 'items', header: t('b2bQuotes.columns.items'), numeric: true, cell: (row) => row.itemCount },
        {
            key: 'status',
            header: t('b2bQuotes.columns.status'),
            cell: (row) => (
                <StatusPill tone={REQUEST_TONE[row.status]}>{t(`b2bQuotes.status.${row.status}`)}</StatusPill>
            ),
        },
        {
            key: 'assignee',
            header: t('b2bQuotes.columns.assignee'),
            hideBelow: 'md',
            cell: (row) => row.assignee?.name ?? <span className="text-muted">{t('b2bQuotes.nobody')}</span>,
        },
        {
            key: 'waiting',
            header: t('b2bQuotes.columns.waiting'),
            hideBelow: 'lg',
            numeric: true,
            cell: (row) => <span className="text-muted dark:text-night-muted">{formatDate(row.createdAt)}</span>,
        },
        {
            key: 'actions',
            header: <span className="sr-only">{t('b2bQuotes.columns.actions')}</span>,
            align: 'right',
            card: 'full',
            cell: (row) =>
                row.assignee === null && row.status === 'OPEN' ? (
                    <Button
                        disabled={claiming !== undefined}
                        leadingIcon={<Handshake className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => void claim(row)}
                        size="small"
                    >
                        {t('b2bQuotes.claim')}
                    </Button>
                ) : null,
        },
    ];

    const pages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;

    return (
        <div className="grid gap-6">
            <PageHeader
                actions={
                    <Link
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                        href={storeHref(slug, '/admin/b2b/a-receber')}
                    >
                        <Wallet className="h-4 w-4" aria-hidden="true" />
                        {t('b2bQuotes.receivables.open')}
                    </Link>
                }
                description={t('b2bQuotes.description')}
                title={t('b2bQuotes.title')}
            />

            {counts && (
                <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    {(
                        [
                            ['unassigned', counts.unassigned, null],
                            ['stale', counts.stale, null],
                            ['expiring', counts.expiringWithin24h, null],
                            // Fase 3: levam à lista de sinais e saldos já filtrada.
                            ['depositExpiring', counts.depositExpiringWithin24h, 'unpaid'],
                            ['balanceOverdue', counts.balanceOverdue, 'overdue'],
                        ] as const
                    ).map(([key, value, receivables]) => {
                        const body = (
                            <>
                                <p className="m-0 text-xs font-semibold text-muted dark:text-night-muted">
                                    {t(`b2bQuotes.counts.${key}`)}
                                </p>
                                <p
                                    className={`mm-data m-0 text-2xl font-bold ${
                                        key === 'balanceOverdue' && value > 0 ? 'text-danger' : ''
                                    }`}
                                >
                                    {value}
                                </p>
                            </>
                        );
                        const box =
                            'rounded-xl border border-line bg-surface px-4 py-3 dark:border-night-line dark:bg-night-surface';
                        return receivables ? (
                            <Link
                                className={`${box} text-ink no-underline hover:border-primary dark:text-night-text`}
                                href={storeHref(slug, `/admin/b2b/a-receber?filtro=${receivables}`)}
                                key={key}
                            >
                                {body}
                            </Link>
                        ) : (
                            <div className={box} key={key}>
                                {body}
                            </div>
                        );
                    })}
                </div>
            )}

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}

            <SectionCard flush title={t('b2bQuotes.title')}>
                <Toolbar>
                    <FilterTabs
                        label={t('b2bQuotes.title')}
                        onChange={(value) => setParams({ fila: value === 'unassigned' ? null : value })}
                        options={SCOPES.map((value) => ({ value, label: t(`b2bQuotes.scopes.${value}`) }))}
                        value={scope}
                    />
                    <SearchInput
                        label={t('b2bQuotes.searchPlaceholder')}
                        onChange={(value) => setParams({ busca: value || null })}
                        placeholder={t('b2bQuotes.searchPlaceholder')}
                        value={search}
                    />
                </Toolbar>
                <DataTable
                    caption={t('b2bQuotes.title')}
                    columns={columns}
                    empty={<EmptyState title={t('b2bQuotes.empty')} />}
                    loading={!result && !error}
                    loadingLabel={t('common.loading')}
                    minWidth="48rem"
                    rowKey={(row) => row.id}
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
