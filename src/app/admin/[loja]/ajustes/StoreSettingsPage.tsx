'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, SlidersHorizontal } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminStoreSetting } from '@/types/api';
import { SettingFormDialog } from '@/app/admin/empresa/configuracoes/SettingFormDialog';
import { describeSetting, friendlySettingValue } from '@/app/admin/empresa/configuracoes/settings-catalog';

/**
 * Configurações da loja (fase 5, E6): só as chaves com escopo de loja
 * (`GET /settings/store`, pela loja do endereço). Sem valor próprio, a loja
 * usa o da empresa, editado em `/admin/empresa/configuracoes`.
 */
export function StoreSettingsPage() {
    const { locale, t } = useTranslation();
    const { current } = useAdminStore();
    const { notify } = useToast();
    const confirm = useConfirm();
    const [settings, setSettings] = useState<AdminStoreSetting[]>();
    const [error, setError] = useState<string>();
    const [editing, setEditing] = useState<AdminStoreSetting>();
    const [pendingKey, setPendingKey] = useState<string>();
    const storeName = current?.name ?? '';

    const load = useCallback(() => {
        api<AdminStoreSetting[]>('/settings/store')
            .then((list) => {
                setSettings(list);
                setError(undefined);
            })
            .catch((err) =>
                setError(
                    err instanceof ApiError && err.status === 403
                        ? t('storeSettingValues.forbidden')
                        : t('storeSettingValues.error'),
                ),
            );
    }, [t]);

    useEffect(() => {
        load();
    }, [load]);

    function replace(updated: AdminStoreSetting) {
        setSettings((list) => list?.map((item) => (item.key === updated.key ? updated : item)));
    }

    async function submitEdit(value: string) {
        if (!editing) return;
        const updated = await api<AdminStoreSetting>(`/settings/store/${editing.key}`, {
            method: 'PUT',
            body: JSON.stringify({ value }),
        });
        replace(updated);
        notify({
            tone: 'success',
            title: t('storeSettingValues.updatedFeedback', {
                key: describeSetting(editing.key, t).name,
                store: storeName,
            }),
        });
        setEditing(undefined);
    }

    async function reset(setting: AdminStoreSetting, name: string, companyText: string) {
        const confirmed = await confirm({
            title: t('storeSettingValues.resetTitle', { key: name }),
            description: t('storeSettingValues.resetConfirm', { store: storeName, value: companyText }),
            confirmLabel: t('storeSettingValues.resetButton'),
        });
        if (!confirmed) return;
        setPendingKey(setting.key);
        try {
            replace(await api<AdminStoreSetting>(`/settings/store/${setting.key}`, { method: 'DELETE' }));
            notify({ tone: 'success', title: t('storeSettingValues.resetFeedback', { key: name, store: storeName }) });
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('common.errors.actionTitle'),
                description: err instanceof ApiError ? err.message : t('storeSettingValues.actionError'),
            });
        } finally {
            setPendingKey(undefined);
        }
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                actions={
                    <ButtonLink href="/admin/empresa/configuracoes" variant="secondary">
                        {t('storeSettingValues.companyLink')}
                    </ButtonLink>
                }
                description={t('storeSettingValues.description')}
                title={t('storeSettingValues.title')}
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}

            {!error && !settings && <SkeletonCards label={t('storeSettingValues.loading')} />}

            {!error && settings && (
                <SectionCard flush>
                    {settings.length === 0 ? (
                        <EmptyState icon={SlidersHorizontal} title={t('storeSettingValues.empty')} />
                    ) : (
                        <ul className="m-0 list-none p-0">
                            {settings.map((setting) => {
                                const { name, unit } = describeSetting(setting.key, t);
                                const show = (value: string) => friendlySettingValue(value, unit, locale, t) ?? value;
                                const own = setting.storeValue !== null;
                                return (
                                    <li
                                        className="flex items-start gap-4 border-b border-line px-5 py-3 last:border-b-0 dark:border-night-line"
                                        key={setting.key}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink dark:text-night-text">
                                                {name}
                                                <StatusPill tone={own ? 'info' : 'neutral'}>
                                                    {own
                                                        ? t('storeSettingValues.own', { store: storeName })
                                                        : t('storeSettingValues.inherited')}
                                                </StatusPill>
                                            </p>
                                            {setting.description && (
                                                <p className="mt-0.5 mb-0 max-w-3xl text-sm leading-snug text-muted dark:text-night-muted">
                                                    {setting.description}
                                                </p>
                                            )}
                                            {name !== setting.key && (
                                                <p className="mt-0.5 mb-0 font-mono text-xs break-all text-muted dark:text-night-subtle">
                                                    {setting.key}
                                                </p>
                                            )}
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="mm-data m-0 text-sm font-semibold text-ink dark:text-night-text">
                                                {show(setting.value)}
                                            </p>
                                            {own && (
                                                <p className="mm-data m-0 text-xs text-muted dark:text-night-muted">
                                                    {t('storeSettingValues.companyValue', {
                                                        value: show(setting.companyValue),
                                                    })}
                                                </p>
                                            )}
                                        </div>
                                        <span className="flex shrink-0 gap-1">
                                            {own && (
                                                <Button
                                                    loading={pendingKey === setting.key}
                                                    onClick={() => reset(setting, name, show(setting.companyValue))}
                                                    size="small"
                                                    variant="ghost"
                                                >
                                                    {t('storeSettingValues.resetButton')}
                                                </Button>
                                            )}
                                            <Button
                                                aria-label={t('settings.editAria', { key: name })}
                                                iconOnly
                                                onClick={() => setEditing(setting)}
                                                size="small"
                                                variant="ghost"
                                            >
                                                <Pencil className="h-4 w-4" aria-hidden="true" />
                                            </Button>
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </SectionCard>
            )}

            <SettingFormDialog
                name={editing ? describeSetting(editing.key, t).name : undefined}
                onClose={() => setEditing(undefined)}
                onSubmit={submitEdit}
                open={editing !== undefined}
                setting={editing}
            />
        </div>
    );
}
