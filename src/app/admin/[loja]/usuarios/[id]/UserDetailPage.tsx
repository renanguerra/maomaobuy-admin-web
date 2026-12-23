'use client';

import { useIsBrStore } from '@/components/admin/StoreContext';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
    ClipboardPlus,
    KeyRound,
    MapPin,
    Package,
    PackagePlus,
    ShieldOff,
    ShieldCheck,
    ShoppingBag,
    Store,
} from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { DescriptionList } from '@/components/admin/DescriptionList';
import { EmptyState } from '@/components/admin/EmptyState';
import { LazySection } from '@/components/admin/LazySection';
import { ListRow, ListRows } from '@/components/admin/ListRow';
import { PageActions } from '@/components/admin/PageActions';
import { PageHeader } from '@/components/admin/PageHeader';
import { PageNotices } from '@/components/admin/PageNotices';
import { PageTabs } from '@/components/admin/PageTabs';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { orderStatusTone, packageStatusTone, StatusPill, userStatusTone } from '@/components/admin/StatusPill';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { returnLink } from '@/services/admin/customer-link';
import { api, ApiError } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { AdminOrder, AdminPackage, AdminUser, AdminUserAddress, Page } from '@/types/api';
import {
    formatCpf,
    formatDate,
    formatPhone,
    money,
    orderStatusLabel,
    packageStatusLabel,
    userStatusLabel,
} from '@/types/api';
import { BillingCard } from '@/components/admin/BillingCard';
import { CreatePackageDialog } from './CreatePackageDialog';
import { CustomerOverview } from './CustomerOverview';
import { UserCoinsCard } from './UserCoinsCard';
import { UserWalletCard } from './UserWalletCard';

type DialogKind =
    | 'suspend'
    | 'reactivate'
    | 'request-password-reset'
    | 'create-package'
    | 'revoke-wholesale'
    | 'report-exclusion'
    | 'tax-id'
    | null;

const USER_TABS = ['resumo', 'compras', 'saldo', 'conta'] as const;
type UserTab = (typeof USER_TABS)[number];

function userTabOf(value: string | null): UserTab {
    return USER_TABS.find((tab) => tab === value) ?? 'resumo';
}

export function UserDetailPage() {
    const { t } = useTranslation();
    const isBr = useIsBrStore();
    const { notify } = useToast();
    const params = useParams<{ id: string }>();
    const [user, setUser] = useState<AdminUser>();
    const [error, setError] = useState<string>();
    // `?acao=pacote` chega da tela "Sem pacote": abre direto o "Montar pacote".
    // `?acao=creditar` chega do Início: abre a aba Saldo com o crédito manual.
    const searchParams = useSearchParams();
    const [dialog, setDialog] = useState<DialogKind>(searchParams.get('acao') === 'pacote' ? 'create-package' : null);
    // `?aba=` guarda a aba no endereço: voltar de um pedido cai na mesma.
    const [tab, setTab] = useState<UserTab>(() =>
        searchParams.get('acao') === 'creditar' ? 'saldo' : userTabOf(searchParams.get('aba')),
    );
    // `?de=` diz de que pedido, pacote ou encomenda se veio.
    const origin = returnLink(searchParams.get('de'));
    const backHref = origin?.href ?? '/admin/usuarios';
    const backLabel = t(origin?.label ?? 'users.detail.backLink');
    const { admin } = useAdminAccountAuth();
    const canMarkInternal = admin?.role === 'FINANCE' || admin?.role === 'SUPERADMIN';
    const canChangeTaxId = admin?.role === 'SUPPORT' || admin?.role === 'SUPERADMIN';

    useEffect(() => {
        let active = true;
        api<AdminUser>(`/users/${params.id}`)
            .then((loaded) => {
                if (active) setUser(loaded);
            })
            .catch(() => {
                if (active) setError(t('users.detail.error'));
            });
        return () => {
            active = false;
        };
    }, [params.id, t]);

    const addressLabel = useCallback(
        (address: AdminUserAddress) =>
            `${address.recipientFullName} · ${address.addressLine1}, ${address.locality}/${address.administrativeArea}${
                address.isDefault ? t('users.detail.addressDefaultSuffix') : ''
            }`,
        [t],
    );

    async function setReportExclusion(values: { totpCode: string; reason: string }) {
        const excluded = !user?.excludedFromReports;
        try {
            await api(`/finance/users/${params.id}/report-exclusion`, {
                method: 'POST',
                body: JSON.stringify({ ...values, excluded }),
            });
            setUser((current) => current && { ...current, excludedFromReports: excluded });
            setDialog(null);
            notify({
                tone: 'success',
                title: excluded
                    ? t('users.detail.feedback.markedInternal')
                    : t('users.detail.feedback.unmarkedInternal'),
            });
        } catch (err) {
            throw err instanceof ApiError ? err : new Error(t('common.errors.generic'));
        }
    }

    async function setTaxId(values: Record<string, string>) {
        const taxId = (values.taxId ?? '').replace(/\D/g, '');
        const updated = await api<AdminUser>(`/users/${params.id}/tax-id`, {
            method: 'PUT',
            body: JSON.stringify({
                totpCode: values.totpCode,
                reason: values.reason,
                ...(taxId ? { taxId, name: values.name } : {}),
            }),
        });
        setUser(updated);
        setDialog(null);
        notify({ tone: 'success', title: t('users.taxId.saved') });
    }

    async function handleConfirm(values: { totpCode: string; reason: string }) {
        const action = dialog;
        if (!action || action === 'create-package' || action === 'report-exclusion' || action === 'tax-id') return;
        if (action === 'revoke-wholesale') {
            // A resposta é a solicitação; a conta é relida para o selo mudar.
            await api(`/users/${params.id}/revoke-wholesale`, { method: 'POST', body: JSON.stringify(values) });
            setUser(await api<AdminUser>(`/users/${params.id}`));
            setDialog(null);
            notify({ tone: 'success', title: t('users.detail.feedback.wholesaleRevoked') });
            return;
        }

        try {
            const updated = await api<AdminUser>(`/users/${params.id}/${action}`, {
                method: 'POST',
                body: JSON.stringify(values),
            });
            setUser(updated);
            setDialog(null);
            notify({
                tone: 'success',
                title:
                    action === 'suspend'
                        ? t('users.detail.feedback.suspended')
                        : action === 'reactivate'
                          ? t('users.detail.feedback.reactivated')
                          : t('users.detail.feedback.passwordResetRequested'),
            });
        } catch (err) {
            throw err instanceof ApiError ? err : new Error(t('common.errors.generic'));
        }
    }

    function selectTab(next: UserTab) {
        setTab(next);
        const query = new URLSearchParams(window.location.search);
        query.delete('acao');
        query.set('aba', next);
        window.history.replaceState(null, '', `${window.location.pathname}?${query.toString()}`);
    }

    if (error) {
        return (
            <div className="grid gap-6">
                <PageHeader backHref={backHref} backLabel={backLabel} title={t('users.detail.kicker')} />
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="grid gap-6">
                <PageHeader backHref={backHref} backLabel={backLabel} title={t('users.detail.loading')} />
                <SkeletonCards label={t('users.detail.loading')} />
            </div>
        );
    }

    const isActive = user.status === 'ACTIVE';

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref={backHref}
                backLabel={backLabel}
                badge={
                    <span className="flex flex-wrap gap-1.5">
                        <StatusPill tone={userStatusTone(user.status)}>{userStatusLabel(user.status)}</StatusPill>
                        {user.accountType !== 'RETAIL' && (
                            <StatusPill hideDot tone={user.accountType === 'WHOLESALE' ? 'info' : 'warning'}>
                                {t(`users.accountTypes.${user.accountType}`)}
                            </StatusPill>
                        )}
                        {user.excludedFromReports && (
                            <StatusPill hideDot tone="warning">
                                {t('users.detail.internalAccount')}
                            </StatusPill>
                        )}
                    </span>
                }
                meta={`@${user.username} · ${user.email}`}
                title={user.name}
                actions={
                    <PageActions
                        actions={[
                            isActive &&
                                isBr && {
                                key: 'create-order',
                                label: t('orders.create.fromUserButton'),
                                icon: ClipboardPlus,
                                inline: true,
                                href: `/admin/pedidos/novo?usuario=${user.id}`,
                            },
                            {
                                key: 'create-package',
                                label: t('users.createPackage.title'),
                                icon: PackagePlus,
                                inline: true,
                                onClick: () => setDialog('create-package'),
                            },
                            !user.passwordResetRequiredAt && {
                                key: 'request-password-reset',
                                label: t('users.detail.requestPasswordResetButton'),
                                icon: KeyRound,
                                onClick: () => setDialog('request-password-reset'),
                            },
                            user.accountType === 'WHOLESALE' && {
                                key: 'revoke-wholesale',
                                label: t('users.detail.revokeWholesaleButton'),
                                icon: Store,
                                tone: 'danger',
                                onClick: () => setDialog('revoke-wholesale'),
                            },
                            isActive
                                ? {
                                      key: 'suspend',
                                      label: t('users.detail.suspendButton'),
                                      icon: ShieldOff,
                                      tone: 'danger',
                                      onClick: () => setDialog('suspend'),
                                  }
                                : {
                                      key: 'reactivate',
                                      label: t('users.detail.reactivateButton'),
                                      icon: ShieldCheck,
                                      tone: 'primary',
                                      onClick: () => setDialog('reactivate'),
                                  },
                        ]}
                    />
                }
            />

            <PageNotices
                notices={[
                    Boolean(user.passwordResetRequiredAt) && {
                        key: 'password-reset',
                        tone: 'warning',
                        title: t('users.detail.fields.passwordResetPendingSince', {
                            date: formatDate(user.passwordResetRequiredAt),
                        }),
                        body: t('users.detail.fields.passwordResetHint'),
                    },
                ]}
            />

            <PageTabs<UserTab>
                label={t('customers.tabs.label')}
                onChange={selectTab}
                tabs={[
                    {
                        key: 'resumo',
                        label: t('customers.tabs.overview'),
                        content: <CustomerOverview userId={user.id} />,
                    },
                    {
                        key: 'compras',
                        label: t('customers.tabs.purchases'),
                        content: (
                            <>
                                <LazySection<AdminOrder[]>
                                    defaultOpen
                                    description={t('users.detail.ordersSection.description')}
                                    errorMessage={t('users.detail.ordersSection.error')}
                                    fetcher={() =>
                                        api<Page<AdminOrder>>(`/orders?userId=${user.id}`).then((page) => page.data)
                                    }
                                    icon={<ShoppingBag aria-hidden="true" />}
                                    summary={(orders) =>
                                        t('users.detail.ordersSection.count', { count: orders.length })
                                    }
                                    title={t('users.detail.ordersSection.title')}
                                >
                                    {(orders) =>
                                        orders.length === 0 ? (
                                            <EmptyState
                                                icon={ShoppingBag}
                                                title={t('users.detail.ordersSection.empty')}
                                            />
                                        ) : (
                                            <div className="-mx-5 -my-5">
                                                <ListRows>
                                                    {orders.map((order) => (
                                                        <li key={order.id}>
                                                            <ListRow
                                                                href={`/admin/pedidos/${order.id}`}
                                                                meta={formatDate(order.createdAt)}
                                                                title={`#${order.id.slice(0, 8)}`}
                                                                value={money(order.totalAmountMinor, order.currency)}
                                                                pill={
                                                                    <StatusPill tone={orderStatusTone(order.status)}>
                                                                        {orderStatusLabel(order.status)}
                                                                    </StatusPill>
                                                                }
                                                            />
                                                        </li>
                                                    ))}
                                                </ListRows>
                                            </div>
                                        )
                                    }
                                </LazySection>

                                <LazySection<AdminPackage[]>
                                    defaultOpen
                                    description={t('users.detail.packagesSection.description')}
                                    errorMessage={t('users.detail.packagesSection.error')}
                                    fetcher={() =>
                                        api<Page<AdminPackage>>(`/packages?userId=${user.id}`).then((page) => page.data)
                                    }
                                    icon={<Package aria-hidden="true" />}
                                    summary={(packages) =>
                                        t('users.detail.packagesSection.count', { count: packages.length })
                                    }
                                    title={t('users.detail.packagesSection.title')}
                                >
                                    {(packages) =>
                                        packages.length === 0 ? (
                                            <EmptyState
                                                icon={Package}
                                                title={t('users.detail.packagesSection.empty')}
                                            />
                                        ) : (
                                            <div className="-mx-5 -my-5">
                                                <ListRows>
                                                    {packages.map((pkg) => (
                                                        <li key={pkg.id}>
                                                            <ListRow
                                                                href={`/admin/pacotes/${pkg.id}`}
                                                                meta={formatDate(pkg.createdAt)}
                                                                title={pkg.packageCode}
                                                                pill={
                                                                    <StatusPill tone={packageStatusTone(pkg.status)}>
                                                                        {packageStatusLabel(pkg.status)}
                                                                    </StatusPill>
                                                                }
                                                            />
                                                        </li>
                                                    ))}
                                                </ListRows>
                                            </div>
                                        )
                                    }
                                </LazySection>
                            </>
                        ),
                    },
                    {
                        key: 'saldo',
                        label: t('customers.tabs.balance'),
                        content: (
                            <>
                                <UserWalletCard openCredit={searchParams.get('acao') === 'creditar'} userId={user.id} />
                                <BillingCard userId={user.id} />
                                <UserCoinsCard userId={user.id} />
                            </>
                        ),
                    },
                    {
                        key: 'conta',
                        label: t('customers.tabs.account'),
                        content: (
                            <>
                                <SectionCard title={t('users.detail.accountSection')}>
                                    <DescriptionList
                                        items={[
                                            { label: t('users.detail.fields.username'), value: user.username },
                                            { label: t('users.detail.fields.email'), value: user.email },
                                            {
                                                label: t('users.detail.fields.emailVerified'),
                                                value: user.emailVerifiedAt
                                                    ? formatDate(user.emailVerifiedAt)
                                                    : t('users.detail.fields.notVerified'),
                                            },
                                            {
                                                label: t('users.detail.fields.status'),
                                                value: (
                                                    <StatusPill tone={userStatusTone(user.status)}>
                                                        {userStatusLabel(user.status)}
                                                    </StatusPill>
                                                ),
                                            },
                                            {
                                                label: t('users.detail.fields.accountType'),
                                                value: (
                                                    <span className="flex flex-wrap items-center gap-2">
                                                        {t(`users.accountTypes.${user.accountType}`)}
                                                        {user.accountType !== 'RETAIL' && (
                                                            <a
                                                                className="text-sm text-primary no-underline hover:underline dark:text-night-accent"
                                                                href={`/admin/lojistas?busca=${encodeURIComponent(user.email)}`}
                                                            >
                                                                {t('users.detail.wholesaleLink')}
                                                            </a>
                                                        )}
                                                    </span>
                                                ),
                                            },
                                            {
                                                label: t('users.taxId.label'),
                                                value: (
                                                    <span className="flex flex-wrap items-center gap-2">
                                                        {user.taxId
                                                            ? `${formatCpf(user.taxId)} · ${user.taxIdName ?? ''}`
                                                            : t('users.taxId.missing')}
                                                        {canChangeTaxId && (
                                                            <button
                                                                className="cursor-pointer border-0 bg-transparent p-0 text-sm text-primary hover:underline dark:text-night-accent"
                                                                onClick={() => setDialog('tax-id')}
                                                                type="button"
                                                            >
                                                                {t('users.taxId.change')}
                                                            </button>
                                                        )}
                                                    </span>
                                                ),
                                            },
                                            {
                                                label: t('users.detail.fields.reports'),
                                                value: (
                                                    <span className="flex flex-wrap items-center gap-2">
                                                        {user.excludedFromReports
                                                            ? t('users.detail.fields.reportsExcluded')
                                                            : t('users.detail.fields.reportsIncluded')}
                                                        {canMarkInternal && (
                                                            <button
                                                                className="cursor-pointer border-0 bg-transparent p-0 text-sm text-primary hover:underline dark:text-night-accent"
                                                                onClick={() => setDialog('report-exclusion')}
                                                                type="button"
                                                            >
                                                                {user.excludedFromReports
                                                                    ? t('users.detail.unmarkInternalButton')
                                                                    : t('users.detail.markInternalButton')}
                                                            </button>
                                                        )}
                                                    </span>
                                                ),
                                            },
                                            {
                                                label: t('users.detail.fields.createdAt'),
                                                value: formatDate(user.createdAt),
                                                numeric: true,
                                            },
                                            {
                                                label: t('users.detail.fields.id'),
                                                value: <span className="font-mono text-xs break-all">{user.id}</span>,
                                            },
                                        ]}
                                    />
                                </SectionCard>

                                <LazySection<AdminUserAddress[]>
                                    defaultOpen
                                    description={t('users.detail.addressesSection.description')}
                                    errorMessage={t('users.detail.addressesSection.error')}
                                    fetcher={() => api<AdminUserAddress[]>(`/users/${user.id}/addresses`)}
                                    icon={<MapPin aria-hidden="true" />}
                                    summary={(addresses) =>
                                        t('users.detail.addressesSection.count', { count: addresses.length })
                                    }
                                    title={t('users.detail.addressesSection.title')}
                                >
                                    {(addresses) =>
                                        addresses.length === 0 ? (
                                            <EmptyState
                                                icon={MapPin}
                                                title={t('users.detail.addressesSection.empty')}
                                            />
                                        ) : (
                                            <div className="grid gap-2">
                                                {addresses.map((address) => (
                                                    <div
                                                        className="rounded-lg border border-line px-4 py-3 dark:border-night-line"
                                                        key={address.id}
                                                    >
                                                        <p className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                                                            {addressLabel(address)}
                                                        </p>
                                                        <p className="mt-1 mb-0 text-xs text-muted dark:text-night-muted">
                                                            {address.postalCode} · {formatPhone(address.phoneE164)}
                                                            {address.recipientTaxId
                                                                ? ` · CPF ${formatCpf(address.recipientTaxId)}`
                                                                : ''}
                                                            {address.deliveryInstructions
                                                                ? ` · ${address.deliveryInstructions}`
                                                                : ''}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        )
                                    }
                                </LazySection>
                            </>
                        ),
                    },
                ]}
                value={tab}
            />

            <ActionDialog
                confirmLabel={t('users.taxId.confirm')}
                description={t('users.taxId.dialogDescription')}
                fields={[
                    {
                        name: 'taxId',
                        label: t('users.taxId.fieldTaxId'),
                        defaultValue: user.taxId ? formatCpf(user.taxId) : '',
                        optional: true,
                        inputMode: 'numeric',
                        maxLength: 14,
                    },
                    {
                        name: 'name',
                        label: t('users.taxId.fieldName'),
                        defaultValue: user.taxIdName ?? user.name,
                        optional: true,
                        maxLength: 120,
                    },
                ]}
                onCancel={() => setDialog(null)}
                onConfirm={setTaxId}
                open={dialog === 'tax-id'}
                requireReason
                title={t('users.taxId.dialogTitle')}
            />
            <ActionDialog
                confirmLabel={t('users.detail.dialogs.suspend.confirmLabel')}
                description={t('users.detail.dialogs.suspend.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleConfirm}
                open={dialog === 'suspend'}
                requireReason
                title={t('users.detail.dialogs.suspend.title')}
                variant="danger"
            />
            <ActionDialog
                confirmLabel={t('users.detail.dialogs.reactivate.confirmLabel')}
                description={t('users.detail.dialogs.reactivate.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleConfirm}
                open={dialog === 'reactivate'}
                title={t('users.detail.dialogs.reactivate.title')}
            />
            <ActionDialog
                confirmLabel={t('users.detail.dialogs.requestPasswordReset.confirmLabel')}
                description={t('users.detail.dialogs.requestPasswordReset.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleConfirm}
                open={dialog === 'request-password-reset'}
                title={t('users.detail.dialogs.requestPasswordReset.title')}
                variant="danger"
            />
            <ActionDialog
                confirmLabel={t('users.detail.dialogs.revokeWholesale.confirmLabel')}
                description={t('users.detail.dialogs.revokeWholesale.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleConfirm}
                open={dialog === 'revoke-wholesale'}
                requireReason
                title={t('users.detail.dialogs.revokeWholesale.title')}
                variant="danger"
            />
            <ActionDialog
                confirmLabel={
                    user.excludedFromReports
                        ? t('users.detail.dialogs.unmarkInternal.confirmLabel')
                        : t('users.detail.dialogs.markInternal.confirmLabel')
                }
                description={
                    user.excludedFromReports
                        ? t('users.detail.dialogs.unmarkInternal.description')
                        : t('users.detail.dialogs.markInternal.description')
                }
                onCancel={() => setDialog(null)}
                onConfirm={setReportExclusion}
                open={dialog === 'report-exclusion'}
                title={
                    user.excludedFromReports
                        ? t('users.detail.dialogs.unmarkInternal.title')
                        : t('users.detail.dialogs.markInternal.title')
                }
            />
            <CreatePackageDialog
                isWholesale={user.accountType === 'WHOLESALE'}
                onClose={() => setDialog(null)}
                open={dialog === 'create-package'}
                userId={user.id}
            />
        </div>
    );
}
