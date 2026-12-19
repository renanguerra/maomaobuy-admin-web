'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { Skeleton } from '@/components/admin/Skeleton';
import { ButtonLink } from '@/components/ui/Button';
import { useAdminStore, type AdminStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { ADMIN_STORE_HEADER, api } from '@/services/api';
import type { WorkQueue, WorkQueueStage } from '@/types/api';
import type { QueueCounts } from '@/app/admin/[loja]/b2b/quote-types';

type AdminStoreLite = Pick<AdminStore, 'slug' | 'name' | 'brandColor' | 'features'>;

type Snapshot =
    { status: 'loading' } | { status: 'error' } | { status: 'ready'; queue: WorkQueue; b2b: QueueCounts | null };

/** Fila de uma loja, pedindo pela loja certa (a tela da empresa não manda loja). */
async function loadStore(store: AdminStoreLite, signal: AbortSignal): Promise<Snapshot> {
    const headers = { [ADMIN_STORE_HEADER]: store.slug };
    const [queue, b2b] = await Promise.all([
        api<WorkQueue>('/dashboard/work-queue', { headers, signal }),
        store.features.b2b ? api<QueueCounts>('/b2b/queue/counts', { headers, signal }) : Promise.resolve(null),
    ]);
    return { status: 'ready', queue, b2b };
}

/**
 * Visão das lojas (E3 do estudo de navegação): o início do contexto Empresa.
 * Uma linha por loja com o que está com o time, o que atrasou e o B2B. Só
 * leitura: para agir, "Abrir na loja". Uma chamada por loja, com o cabeçalho
 * de cada uma; se o número de lojas crescer, vale uma rota única no backend.
 */
export function StoresOverviewPage() {
    const { t } = useTranslation();
    const { stores, failed } = useAdminStore();
    const [snapshots, setSnapshots] = useState<Record<string, Snapshot>>({});

    useEffect(() => {
        if (!stores) return;
        const controller = new AbortController();
        for (const store of stores) {
            loadStore(store, controller.signal).then(
                (snapshot) => setSnapshots((current) => ({ ...current, [store.slug]: snapshot })),
                () => {
                    if (!controller.signal.aborted)
                        setSnapshots((current) => ({ ...current, [store.slug]: { status: 'error' } }));
                },
            );
        }
        return () => controller.abort();
    }, [stores]);

    return (
        <>
            <PageHeader title={t('storesOverview.title')} description={t('storesOverview.description')} />
            {failed && <Alert tone="danger" title={t('storesOverview.loadError')} />}
            <div className="grid gap-3">
                {(stores ?? []).map((store) => (
                    <StoreRow
                        key={store.slug}
                        store={store}
                        snapshot={snapshots[store.slug] ?? { status: 'loading' }}
                    />
                ))}
                {!stores && !failed && <Skeleton className="h-32 w-full rounded-xl" />}
            </div>
        </>
    );
}

function teamTotals(stages: readonly WorkQueueStage[]) {
    const team = stages.filter((stage) => stage.owner === 'TEAM');
    return {
        count: team.reduce((sum, stage) => sum + stage.count, 0),
        overdue: stages.reduce((sum, stage) => sum + stage.overdue, 0),
        waitingCustomer: stages
            .filter((stage) => stage.owner === 'CUSTOMER')
            .reduce((sum, stage) => sum + stage.count, 0),
        // As etapas que mais pedem atenção: atrasadas primeiro, depois as maiores.
        top: team
            .filter((stage) => stage.count > 0)
            .sort((a, b) => b.overdue - a.overdue || b.count - a.count)
            .slice(0, 3),
    };
}

function StoreRow({ store, snapshot }: { store: AdminStoreLite; snapshot: Snapshot }) {
    const { t } = useTranslation();
    return (
        <section className="mm-card p-4">
            <div className="flex flex-wrap items-center gap-3">
                <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full"
                    style={{ background: store.brandColor }}
                />
                <h2 className="m-0 min-w-0 flex-1 truncate text-base font-bold">{store.name}</h2>
                <ButtonLink href={`/admin/${store.slug}`} size="small" variant="secondary">
                    {t('storesOverview.open')}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
            </div>
            {snapshot.status === 'loading' && <Skeleton className="mt-3 h-14 w-full rounded-lg" />}
            {snapshot.status === 'error' && (
                <p className="mt-3 mb-0 text-sm text-muted dark:text-night-muted">{t('storesOverview.storeError')}</p>
            )}
            {snapshot.status === 'ready' && <StoreNumbers snapshot={snapshot} />}
        </section>
    );
}

function StoreNumbers({ snapshot }: { snapshot: Extract<Snapshot, { status: 'ready' }> }) {
    const { t } = useTranslation();
    const totals = teamTotals(snapshot.queue.stages);
    const b2b = snapshot.b2b;
    const b2bLate = b2b ? b2b.stale + b2b.balanceOverdue : 0;
    return (
        <div className="mt-3 grid gap-3">
            <dl className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Figure label={t('storesOverview.team')} value={totals.count} />
                <Figure label={t('storesOverview.overdue')} value={totals.overdue} late={totals.overdue > 0} />
                <Figure label={t('storesOverview.waitingCustomer')} value={totals.waitingCustomer} />
                {b2b && <Figure label={t('storesOverview.b2b')} value={b2b.unassigned} late={b2bLate > 0} />}
            </dl>
            {totals.top.length > 0 ? (
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-sm">
                    {totals.top.map((stage) => (
                        <li
                            className={`rounded-full border px-2.5 py-0.5 ${stage.overdue > 0 ? 'border-origin-300 text-origin-700 dark:border-night-coral/50 dark:text-night-coral' : 'border-line text-muted dark:border-night-line dark:text-night-muted'}`}
                            key={stage.key}
                        >
                            {t(`dashboard.stages.${stage.key}`)}: <strong>{stage.count}</strong>
                            {stage.overdue > 0 && ` · ${t('storesOverview.lateCount', { count: stage.overdue })}`}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('storesOverview.allClear')}</p>
            )}
        </div>
    );
}

function Figure({ label, value, late = false }: { label: string; value: number; late?: boolean }) {
    return (
        <div
            className={`rounded-lg border px-3 py-2 ${late ? 'border-origin-300 dark:border-night-coral/50' : 'border-line dark:border-night-line'}`}
        >
            <dt className="text-xs text-muted dark:text-night-muted">{label}</dt>
            <dd
                className={`mm-data m-0 text-xl font-bold ${late ? 'text-origin-700 dark:text-night-coral' : 'text-ink dark:text-night-text'}`}
            >
                {value}
            </dd>
        </div>
    );
}
