'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Newspaper } from 'lucide-react';
import { canWrite } from '@/components/admin/AdminSidebar/roles';
import { Alert } from '@/components/admin/Alert';
import { EmptyState } from '@/components/admin/EmptyState';
import { FilterTabs } from '@/components/admin/FilterTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { Page } from '@/types/api';
import type { HubListItem, HubListState } from '@/types/hub';
import { HubImportDialog } from './HubImportDialog';
import { HubPublishDialog } from './HubPublishDialog';
import { HubSourcesDialog } from './HubSourcesDialog';
import { hubItemTitle } from './hub-labels';

const STATES: readonly HubListState[] = ['REVIEW', 'PUBLISHED', 'WITHDRAWN'];

/** Hub (Divulgação): importar novidades, revisar rascunhos e publicar no site. */
export function HubPage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const { current } = useAdminStore();
    const { admin } = useAdminAccountAuth();
    const canEdit = canWrite(admin?.role, 'hub');
    const canPublish = admin?.role === 'SUPERADMIN';
    const [state, setState] = useState<HubListState>('REVIEW');
    const [search, setSearch] = useState('');
    const [pageNumber, setPageNumber] = useState(1);
    const [version, setVersion] = useState(0);
    const [page, setPage] = useState<Page<HubListItem>>();
    const [error, setError] = useState<string>();
    const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
    const [dialog, setDialog] = useState<'import' | 'sources' | 'publish' | null>(null);
    const term = search.trim();

    useEffect(() => {
        let active = true;
        const timer = setTimeout(
            () => {
                const query = new URLSearchParams({ state, page: String(pageNumber), ...(term ? { q: term } : {}) });
                api<Page<HubListItem>>(`/hub/records?${query.toString()}`)
                    .then((loaded) => {
                        if (!active) return;
                        setPage(loaded);
                        setSelected(new Set());
                        setError(undefined);
                    })
                    .catch(() => active && setError(t('hub.loadError')));
            },
            term ? 250 : 0,
        );
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [state, pageNumber, term, version, t]);

    const items = page?.data ?? [];
    const ready = items.filter((item) => item.draft && item.draft.problems.length === 0);
    const chosen = ready.filter((item) => selected.has(item.id));

    function toggle(id: string) {
        setSelected((value) => {
            const next = new Set(value);
            if (!next.delete(id)) next.add(id);
            return next;
        });
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                actions={
                    canEdit && (
                        <>
                            <Button onClick={() => setDialog('sources')} variant="secondary">
                                {t('hub.sourcesButton')}
                            </Button>
                            <ButtonLink href={storeHref(current?.slug ?? null, '/admin/hub/novo')} variant="secondary">
                                {t('hub.create')}
                            </ButtonLink>
                            <Button onClick={() => setDialog('import')}>{t('hub.import')}</Button>
                        </>
                    )
                }
                description={t('hub.description')}
                title={t('hub.title')}
            />
            {current && current.features?.hub !== true && (
                <Alert tone="info">
                    <p>{t('hub.offNotice')}</p>
                </Alert>
            )}
            <SectionCard>
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <FilterTabs
                        label={t('hub.title')}
                        onChange={(next) => {
                            setPage(undefined);
                            setPageNumber(1);
                            setState(next);
                        }}
                        options={STATES.map((value) => ({ value, label: t(`hub.states.${value}`) }))}
                        value={state}
                    />
                    <Input
                        fieldClassName="w-full sm:w-72"
                        hideLabel
                        label={t('hub.search')}
                        onChange={(event) => {
                            setPageNumber(1);
                            setSearch(event.target.value);
                        }}
                        placeholder={t('hub.search')}
                        type="search"
                        value={search}
                    />
                </div>
                {canPublish && state === 'REVIEW' && ready.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                        <Checkbox
                            checked={chosen.length === ready.length}
                            label={t('hub.selectAll')}
                            onChange={(event) =>
                                setSelected(new Set(event.target.checked ? ready.map((item) => item.id) : []))
                            }
                        />
                        <Button disabled={chosen.length === 0} onClick={() => setDialog('publish')} size="small">
                            {t('hub.publishSelected', { count: chosen.length })}
                        </Button>
                    </div>
                )}
                {error && (
                    <Alert className="mt-4" tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
                {page && items.length === 0 && <EmptyState icon={Newspaper} title={t('hub.empty')} />}
                <ul className="m-0 mt-4 list-none divide-y divide-line p-0 dark:divide-night-line">
                    {items.map((item) => {
                        const title = hubItemTitle(t, item);
                        const problems = item.draft?.problems ?? [];
                        return (
                            <li className="flex items-start gap-3 py-3" key={item.id}>
                                {canPublish && state === 'REVIEW' && (
                                    <input
                                        aria-label={t('hub.select', { title })}
                                        checked={selected.has(item.id)}
                                        className="mt-1 h-4 w-4 accent-brand-700 disabled:opacity-40 dark:accent-brand-500"
                                        disabled={problems.length > 0}
                                        onChange={() => toggle(item.id)}
                                        type="checkbox"
                                    />
                                )}
                                <div className="min-w-0 flex-1">
                                    <Link
                                        className="font-semibold break-words text-primary hover:underline dark:text-night-accent"
                                        href={storeHref(current?.slug ?? null, `/admin/hub/${item.id}`)}
                                    >
                                        {title}
                                    </Link>
                                    <p className="m-0 mt-0.5 text-xs text-muted dark:text-night-muted">
                                        {t(`hub.kinds.${item.kind}`)}
                                        {item.publishedVersion !== null &&
                                            ` · ${t('hub.published', { version: item.publishedVersion })}`}
                                        {item.withdrawn && ` · ${t('hub.withdrawn')}`}
                                    </p>
                                    {problems.length > 0 && (
                                        <ul className="m-0 mt-1 list-disc pl-4 text-xs text-muted dark:text-night-muted">
                                            {problems.map((problem) => (
                                                <li key={problem}>{problem}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                                {item.draft && (
                                    <StatusPill tone={problems.length > 0 ? 'warning' : 'success'}>
                                        {t(problems.length > 0 ? 'hub.blocked' : 'hub.ready')}
                                    </StatusPill>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {page && page.total > page.limit && (
                    <Pagination
                        nextLabel={t('common.pagination.next')}
                        onChange={setPageNumber}
                        page={page.page}
                        previousLabel={t('common.pagination.previous')}
                        summary={t('common.pagination.page', {
                            page: page.page,
                            total: Math.ceil(page.total / page.limit),
                        })}
                        totalPages={Math.ceil(page.total / page.limit)}
                    />
                )}
            </SectionCard>
            {dialog === 'import' && (
                <HubImportDialog
                    onClose={() => setDialog(null)}
                    onDone={(replayed) => {
                        setDialog(null);
                        setState('REVIEW');
                        setVersion((value) => value + 1);
                        notify({
                            tone: replayed ? 'info' : 'success',
                            title: t(replayed ? 'hub.importDialog.replayed' : 'hub.importDialog.done'),
                        });
                    }}
                />
            )}
            {dialog === 'sources' && <HubSourcesDialog canEdit={canPublish} onClose={() => setDialog(null)} />}
            {dialog === 'publish' && (
                <HubPublishDialog
                    items={chosen.map((item) => ({ recordId: item.id, hash: item.draft!.hash }))}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        setVersion((value) => value + 1);
                    }}
                />
            )}
        </div>
    );
}
