'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CircleCheck, X } from 'lucide-react';
import { useAdminStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { stopFocusQueue, useFocusQueue } from '@/services/admin/queue-focus';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import type { Page } from '@/types/api';

const DETAIL = /^\/admin\/(pacotes|pedidos)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const LIMIT = 100;

/**
 * Faixa do modo foco, no topo da ficha de pacote ou pedido aberta de dentro
 * de uma fila: onde estou na fila, anterior e próximo. A fila vem do servidor
 * a cada ficha (o mais parado primeiro), então o item que acabou de ser
 * resolvido já não conta, e "Próximo" leva ao que vem depois dele.
 */
export function QueueFocusBar() {
    const { t } = useTranslation();
    const queue = useFocusQueue();
    const { current, logicalPath } = useAdminStore();
    const slug = current?.slug ?? null;
    const match = DETAIL.exec(logicalPath);
    const activeId = queue && match && match[1] === queue.kind ? match[2] : null;
    const statusKey = queue?.statuses.join(',') ?? '';
    const resource = queue?.kind === 'pacotes' ? 'packages' : 'orders';
    const [loaded, setLoaded] = useState<{ key: string; ids: string[] | null }>();
    const key = `${resource}|${statusKey}|${activeId ?? ''}|${slug ?? ''}`;

    useEffect(() => {
        if (!activeId) return;
        let active = true;
        const query = new URLSearchParams({ sort: 'oldest', limit: String(LIMIT) });
        if (statusKey) query.set('status', statusKey);
        api<Page<{ id: string }>>(`/${resource}?${query.toString()}`)
            .then((page) => {
                if (active) setLoaded({ key, ids: page.data.map((row) => row.id) });
            })
            .catch(() => {
                if (active) setLoaded({ key, ids: null });
            });
        return () => {
            active = false;
        };
    }, [activeId, key, resource, statusKey]);

    if (!queue || !activeId) return null;
    const ids = loaded?.key === key ? loaded.ids : undefined;
    const detailHref = (id: string) => storeHref(slug, `/admin/${queue.kind}/${id}`);

    let position = -1;
    let previous: string | undefined;
    let next: string | undefined;
    if (ids) {
        position = ids.indexOf(activeId);
        previous = position > 0 ? ids[position - 1] : undefined;
        next = position >= 0 ? ids[position + 1] : ids[0];
    }
    const finished = ids !== undefined && ids !== null && next === undefined;

    return (
        <div
            aria-label={t('queueFocus.label', { queue: queue.label })}
            className="mm-card mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-brand-300 px-3.5 py-2.5 dark:border-night-accent/40"
            role="region"
        >
            <div className="min-w-0 flex-1 text-sm">
                <strong className="text-ink dark:text-night-text">{queue.label}</strong>
                <span className="ml-2 text-muted dark:text-night-muted">
                    {ids === undefined
                        ? t('queueFocus.loading')
                        : ids === null
                          ? t('queueFocus.error')
                          : position >= 0
                            ? t('queueFocus.position', { current: position + 1, total: ids.length })
                            : t('queueFocus.left', { total: ids.length })}
                </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {previous && (
                    <Link
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-ink no-underline hover:border-brand-300 dark:border-night-line dark:text-night-text"
                        href={detailHref(previous)}
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t('queueFocus.previous')}
                    </Link>
                )}
                {next && (
                    <Link
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white no-underline hover:bg-brand-800"
                        href={detailHref(next)}
                    >
                        {t('queueFocus.next')}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                )}
                {finished && (
                    <Link
                        className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-ink no-underline dark:text-night-text"
                        href={storeHref(slug, queue.listHref)}
                        onClick={stopFocusQueue}
                    >
                        <CircleCheck className="h-4 w-4" aria-hidden="true" />
                        {t('queueFocus.finished')}
                    </Link>
                )}
                <button
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-2 text-sm text-muted hover:text-ink dark:text-night-muted dark:hover:text-night-text"
                    type="button"
                    onClick={stopFocusQueue}
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                    {t('queueFocus.leave')}
                </button>
            </div>
        </div>
    );
}
