'use client';

import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { ButtonLink } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminStoreAccess, AdminStoreAccessMatrix, AdminStoreAccessStore } from '@/types/api';
import { ADMIN_ROLES, adminRoleLabel } from '@/types/api';

const PAGE_SIZE = 20;

/** Mudança escolhida na matriz, à espera do TOTP. `role` vazio = tirar o acesso. */
interface PendingChange {
    row: AdminStoreAccess;
    store: AdminStoreAccessStore;
    from: string;
    role: string;
}

/**
 * Acessos por loja (fase 5, E5): a matriz admin × loja × papel de
 * `/admin-store-access`. Dar, trocar e tirar acesso é permissão: só
 * SUPERADMIN, sempre com TOTP. O SUPERADMIN da conta acessa todas as lojas e
 * não tem acesso por loja para mudar.
 */
export function StoreAccessPage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [matrix, setMatrix] = useState<AdminStoreAccessMatrix>();
    const [error, setError] = useState<string>();
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pending, setPending] = useState<PendingChange>();

    useEffect(() => {
        let alive = true;
        const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
        if (search.trim()) query.set('search', search.trim());
        // Espera a digitação parar antes de buscar.
        const timer = window.setTimeout(() => {
            setLoading(true);
            api<AdminStoreAccessMatrix>(`/admin-store-access?${query}`)
                .then((result) => {
                    if (!alive) return;
                    setMatrix(result);
                    setError(undefined);
                })
                .catch(() => alive && setError(t('storeAccess.error')))
                .finally(() => alive && setLoading(false));
        }, 250);
        return () => {
            alive = false;
            window.clearTimeout(timer);
        };
    }, [page, search, t]);

    function roleIn(row: AdminStoreAccess, store: AdminStoreAccessStore) {
        return row.stores.find((item) => item.id === store.id)?.role ?? '';
    }

    async function apply({ totpCode, reason }: { totpCode: string; reason: string }) {
        if (!pending) return;
        const { row, store, role } = pending;
        const body = { totpCode, ...(reason.trim() ? { reason: reason.trim() } : {}) };
        const path = `/admin-store-access/${row.admin.id}/${store.slug}`;
        const updated = await api<AdminStoreAccess>(role ? path : `${path}/revoke`, {
            method: role ? 'PUT' : 'POST',
            body: JSON.stringify(role ? { ...body, role } : body),
        });
        setMatrix((current) =>
            current
                ? {
                      ...current,
                      data: current.data.map((item) => (item.admin.id === updated.admin.id ? updated : item)),
                  }
                : current,
        );
        setPending(undefined);
        notify({
            tone: 'success',
            title: role
                ? t('storeAccess.grantedFeedback', {
                      name: row.admin.name,
                      store: store.name,
                      role: adminRoleLabel(role),
                  })
                : t('storeAccess.revokedFeedback', { name: row.admin.name, store: store.name }),
        });
    }

    const stores = matrix?.stores ?? [];
    const roleOptions = [
        { value: '', label: t('storeAccess.noAccess') },
        ...ADMIN_ROLES.map((role) => ({ value: role, label: adminRoleLabel(role) })),
    ];

    const columns: DataTableColumn<AdminStoreAccess>[] = [
        {
            key: 'admin',
            header: t('storeAccess.adminColumn'),
            cell: (row) => (
                <span className="grid">
                    <span className="font-semibold text-ink dark:text-night-text">{row.admin.name}</span>
                    <span className="text-xs text-muted dark:text-night-muted">{row.admin.email}</span>
                </span>
            ),
        },
        ...stores.map<DataTableColumn<AdminStoreAccess>>((store) => ({
            key: `store-${store.id}`,
            header: (
                <span>
                    {store.name}
                    {!store.isActive && (
                        <span className="ml-1 font-normal text-muted dark:text-night-subtle">
                            ({t('storeAccess.inactiveStore')})
                        </span>
                    )}
                </span>
            ),
            cell: (row) =>
                row.allStores ? (
                    <span title={t('storeAccess.allStoresHint')}>
                        <StatusPill tone="info">{t('storeAccess.allStores')}</StatusPill>
                    </span>
                ) : (
                    <Select
                        disabled={pending !== undefined}
                        fieldClassName="min-w-36"
                        hideLabel
                        label={t('storeAccess.roleAria', { name: row.admin.name, store: store.name })}
                        onChange={(event) => {
                            const from = roleIn(row, store);
                            if (event.target.value !== from) setPending({ row, store, from, role: event.target.value });
                        }}
                        options={roleOptions}
                        value={roleIn(row, store)}
                    />
                ),
        })),
    ];

    const totalPages = matrix ? Math.max(1, Math.ceil(matrix.total / matrix.limit)) : 1;
    const dialog = pending && describeChange(pending, t);

    return (
        <div className="grid gap-6">
            <PageHeader
                actions={
                    <ButtonLink href="/admin/empresa/administradores" variant="secondary">
                        {t('storeAccess.adminsLink')}
                    </ButtonLink>
                }
                description={t('storeAccess.description')}
                title={t('storeAccess.title')}
            />

            <SearchInput
                className="max-w-md"
                label={t('storeAccess.searchLabel')}
                onChange={(value) => {
                    setSearch(value);
                    setPage(1);
                }}
                placeholder={t('storeAccess.searchPlaceholder')}
                value={search}
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}

            <SectionCard flush>
                <DataTable
                    caption={t('storeAccess.tableCaption')}
                    columns={columns}
                    loading={loading && !matrix}
                    loadingLabel={t('storeAccess.loading')}
                    minWidth={`${16 + stores.length * 10}rem`}
                    rowKey={(row) => row.admin.id}
                    rows={matrix?.data ?? []}
                    empty={<EmptyState icon={KeyRound} title={t('storeAccess.empty')} />}
                />
                {matrix && totalPages > 1 && (
                    <Pagination
                        disabled={loading}
                        nextLabel={t('common.pagination.next')}
                        onChange={setPage}
                        page={page}
                        previousLabel={t('common.pagination.previous')}
                        summary={`${t('common.pagination.page', { page, total: totalPages })} · ${t('storeAccess.countUnit', { count: matrix.total })}`}
                        totalPages={totalPages}
                    />
                )}
            </SectionCard>

            <ActionDialog
                confirmLabel={dialog?.confirmLabel}
                description={dialog?.description}
                onCancel={() => setPending(undefined)}
                onConfirm={async (values) => {
                    try {
                        await apply(values);
                    } catch (err) {
                        throw new Error(err instanceof ApiError ? err.message : t('storeAccess.actionError'));
                    }
                }}
                open={pending !== undefined}
                title={dialog?.title ?? ''}
                variant={pending?.role === '' ? 'danger' : 'primary'}
            />
        </div>
    );
}

function describeChange({ row, store, from, role }: PendingChange, t: ReturnType<typeof useTranslation>['t']) {
    const name = row.admin.name;
    if (!role)
        return {
            title: t('storeAccess.revokeTitle', { store: store.name }),
            description: t('storeAccess.revokeDescription', { name, store: store.name }),
            confirmLabel: t('storeAccess.revokeButton'),
        };
    if (!from)
        return {
            title: t('storeAccess.grantTitle', { store: store.name }),
            description: t('storeAccess.grantDescription', { name, store: store.name, role: adminRoleLabel(role) }),
            confirmLabel: t('storeAccess.grantButton'),
        };
    return {
        title: t('storeAccess.changeTitle', { store: store.name }),
        description: t('storeAccess.changeDescription', {
            name,
            store: store.name,
            from: adminRoleLabel(from),
            role: adminRoleLabel(role),
        }),
        confirmLabel: t('storeAccess.changeButton'),
    };
}
