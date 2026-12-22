'use client';

import { useCallback, useEffect, useState } from 'react';
import { Truck } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { BR_STORE_ID, useAdminStore } from '@/components/admin/StoreContext';
import { canWrite as roleCanWrite } from '@/components/admin/AdminSidebar/roles';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { ShippingModality, ShippingTable } from '@/types/shipping-table';

/** Lojas da modalidade; antes da fase 4 (sem a coluna) toda modalidade era da BR. */
function storesOf(modality: ShippingModality): number[] {
    return modality.storeIds ?? [BR_STORE_ID];
}

/**
 * Frete da loja (Ajustes da loja, 19/12/2026): quais modalidades a loja do
 * endereço oferece no site. É o que muda por loja no frete hoje
 * (`shipping_modalities.store_ids`, fase 4, A8). Transportadoras, linhas e
 * preços são da empresa (`/admin/empresa/frete`): a mesma linha serve a
 * todas as lojas que oferecem a modalidade.
 *
 * Grava com `PUT /shipping-table/modalities/:id` (rota da empresa) mandando a
 * modalidade inteira e a nova lista de lojas. Sem TOTP, como no cadastro de
 * modalidades: muda a estimativa do site, não cobra ninguém.
 */
export function StoreFreightPage() {
    const { t } = useTranslation();
    const { current } = useAdminStore();
    const { admin } = useAdminAccountAuth();
    const { notify } = useToast();
    const confirm = useConfirm();
    const [modalities, setModalities] = useState<ShippingModality[]>();
    const [error, setError] = useState(false);
    const [pendingId, setPendingId] = useState<string>();
    const canWrite = roleCanWrite(admin?.role, 'storeFreight');
    const storeId = current?.id;
    const storeName = current?.name ?? '';

    const load = useCallback(() => {
        api<ShippingTable>('/shipping-table')
            .then((table) => {
                setModalities([...table.modalities].sort((a, b) => a.position - b.position));
                setError(false);
            })
            .catch(() => setError(true));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    async function toggle(modality: ShippingModality, offered: boolean) {
        if (storeId === undefined) return;
        const before = storesOf(modality);
        const storeIds = offered ? before.filter((id) => id !== storeId) : [...before, storeId];
        const confirmed = await confirm({
            title: t(offered ? 'storeFreight.removeTitle' : 'storeFreight.addTitle', {
                modality: modality.name,
                store: storeName,
            }),
            description: t(offered ? 'storeFreight.removeConfirm' : 'storeFreight.addConfirm', { store: storeName }),
            confirmLabel: t(offered ? 'storeFreight.removeButton' : 'storeFreight.addButton'),
        });
        if (!confirmed) return;
        setPendingId(modality.id);
        try {
            await api(`/shipping-table/modalities/${modality.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                    code: modality.code,
                    name: modality.name,
                    description: modality.description,
                    position: modality.position,
                    isActive: modality.isActive,
                    storeIds,
                }),
            });
            setModalities((list) => list?.map((item) => (item.id === modality.id ? { ...item, storeIds } : item)));
            notify({
                tone: 'success',
                title: t(offered ? 'storeFreight.removedFeedback' : 'storeFreight.addedFeedback', {
                    modality: modality.name,
                    store: storeName,
                }),
            });
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('common.errors.actionTitle'),
                description: err instanceof ApiError ? err.message : t('storeFreight.actionError'),
            });
        } finally {
            setPendingId(undefined);
        }
    }

    const offeredCount = modalities?.filter((item) => storeId !== undefined && storesOf(item).includes(storeId)).length;

    return (
        <div className="grid gap-6">
            <PageHeader
                actions={
                    <ButtonLink href="/admin/empresa/frete" variant="secondary">
                        {t('storeFreight.companyLink')}
                    </ButtonLink>
                }
                description={t('storeFreight.description')}
                title={t('storeFreight.title')}
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{t('storeFreight.error')}</p>
                </Alert>
            )}

            {!error && !modalities && <SkeletonCards label={t('storeFreight.loading')} />}

            {!error && modalities && offeredCount === 0 && modalities.length > 0 && (
                <Alert tone="warning" title={t('storeFreight.noneTitle', { store: storeName })}>
                    <p>{t('storeFreight.noneBody')}</p>
                </Alert>
            )}

            {!error && modalities && (
                <SectionCard flush>
                    {modalities.length === 0 ? (
                        <EmptyState icon={Truck} title={t('storeFreight.empty')} />
                    ) : (
                        <ul className="m-0 list-none p-0">
                            {modalities.map((modality) => {
                                const stores = storesOf(modality);
                                const offered = storeId !== undefined && stores.includes(storeId);
                                // A API exige ao menos uma loja por modalidade.
                                const lastStore = offered && stores.length === 1;
                                return (
                                    <li
                                        className="flex flex-wrap items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 dark:border-night-line"
                                        key={modality.id}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink dark:text-night-text">
                                                {modality.name}
                                                <StatusPill tone={offered ? 'success' : 'neutral'}>
                                                    {offered ? t('storeFreight.offered') : t('storeFreight.notOffered')}
                                                </StatusPill>
                                                {!modality.isActive && (
                                                    <StatusPill tone="warning">
                                                        {t('storeFreight.inactiveModality')}
                                                    </StatusPill>
                                                )}
                                            </p>
                                            <p className="mt-0.5 mb-0 text-xs text-muted dark:text-night-muted">
                                                <span className="font-mono">{modality.code}</span>
                                                {' · '}
                                                {t('storeFreight.lines', {
                                                    active: modality.activeLineCount,
                                                    total: modality.lineCount,
                                                })}
                                                {stores.length > 1 &&
                                                    ` · ${t('storeFreight.sharedWith', { count: stores.length - 1 })}`}
                                            </p>
                                            {lastStore && (
                                                <p className="mt-0.5 mb-0 text-xs text-muted dark:text-night-muted">
                                                    {t('storeFreight.lastStoreHint')}
                                                </p>
                                            )}
                                        </div>
                                        {canWrite && (
                                            <Button
                                                disabled={lastStore}
                                                loading={pendingId === modality.id}
                                                onClick={() => toggle(modality, offered)}
                                                size="small"
                                                variant={offered ? 'ghost' : 'secondary'}
                                            >
                                                {offered ? t('storeFreight.removeButton') : t('storeFreight.addButton')}
                                            </Button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </SectionCard>
            )}
        </div>
    );
}
