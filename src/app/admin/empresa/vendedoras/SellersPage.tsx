'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Landmark, Pencil, Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminSeller, SellerInput } from '@/types/company';
import { apiErrorCode, countryLabel, SuperadminOnly } from '../company-shared';

/**
 * Empresas vendedoras (fase 5, A10b): quem vende ao cliente de cada loja fora
 * da BR. Razão social, país e e-mail vão ao cliente (rodapé, termos);
 * registro e endereço só ao invoice. Da empresa, só SUPERADMIN, sem TOTP.
 * Excluir é recusado (409) enquanto alguma loja aponta para a empresa.
 */
export function SellersPage() {
    return (
        <SuperadminOnly>
            <SellersList />
        </SuperadminOnly>
    );
}

function SellersList() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const [sellers, setSellers] = useState<AdminSeller[]>();
    const [error, setError] = useState<string>();
    const [editing, setEditing] = useState<AdminSeller | 'new' | null>(null);
    const [removing, setRemoving] = useState<string>();

    const load = useCallback(() => {
        api<AdminSeller[]>('/sellers')
            .then((rows) => {
                setSellers(rows);
                setError(undefined);
            })
            .catch((err) => setError(err instanceof ApiError ? err.message : t('company.sellers.loadError')));
    }, [t]);

    useEffect(() => {
        load();
    }, [load]);

    async function remove(seller: AdminSeller) {
        const ok = await confirm({
            title: t('company.sellers.removeTitle', { name: seller.legalName }),
            description: t('company.sellers.removeDescription'),
            confirmLabel: t('company.sellers.remove'),
            tone: 'danger',
        });
        if (!ok) return;
        setRemoving(seller.id);
        try {
            await api<void>(`/sellers/${seller.id}`, { method: 'DELETE' });
            setSellers((rows) => rows?.filter((row) => row.id !== seller.id));
            notify({ tone: 'success', title: t('company.sellers.removed') });
        } catch (err) {
            // 409 `seller_in_use`: a mensagem da API já diz qual loja.
            const inUse = err instanceof ApiError && apiErrorCode(err.body) === 'seller_in_use';
            notify({
                tone: 'danger',
                title: inUse ? t('company.sellers.inUseTitle') : t('company.sellers.removeError'),
                description: err instanceof ApiError ? err.message : undefined,
            });
            if (inUse) load();
        } finally {
            setRemoving(undefined);
        }
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                title={t('company.sellers.title')}
                description={t('company.sellers.description')}
                actions={
                    <Button onClick={() => setEditing('new')} size="small" disabled={!sellers}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t('company.sellers.new')}
                    </Button>
                }
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {!sellers && !error && <SkeletonCards label={t('company.sellers.title')} />}
            {sellers && sellers.length === 0 && (
                <EmptyState title={t('company.sellers.empty')} description={t('company.sellers.emptyHint')} />
            )}

            {sellers && sellers.length > 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                    {sellers.map((seller) => (
                        <SectionCard
                            key={seller.id}
                            icon={<Landmark className="h-4 w-4" aria-hidden="true" />}
                            title={seller.legalName}
                            description={seller.tradeName ?? undefined}
                            action={
                                <div className="flex gap-1">
                                    <Button
                                        aria-label={t('company.sellers.editAria', { name: seller.legalName })}
                                        onClick={() => setEditing(seller)}
                                        size="small"
                                        variant="ghost"
                                    >
                                        <Pencil className="h-4 w-4" aria-hidden="true" />
                                        <span className="max-sm:sr-only">{t('company.sellers.edit')}</span>
                                    </Button>
                                    <Button
                                        aria-label={t('company.sellers.removeAria', { name: seller.legalName })}
                                        disabled={removing === seller.id}
                                        onClick={() => void remove(seller)}
                                        size="small"
                                        variant="dangerGhost"
                                    >
                                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                </div>
                            }
                        >
                            <dl className="m-0 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
                                <dt className="text-muted dark:text-night-muted">{t('company.sellers.country')}</dt>
                                <dd className="m-0 text-ink dark:text-night-text">
                                    {countryLabel(seller.countryCode)} ({seller.countryCode})
                                </dd>
                                <dt className="text-muted dark:text-night-muted">{t('company.sellers.email')}</dt>
                                <dd className="m-0 break-all text-ink dark:text-night-text">{seller.email}</dd>
                                <dt className="text-muted dark:text-night-muted">
                                    {t('company.sellers.registration')}
                                </dt>
                                <dd className="m-0 text-ink dark:text-night-text">{seller.registration ?? '—'}</dd>
                                <dt className="text-muted dark:text-night-muted">{t('company.sellers.address')}</dt>
                                <dd className="m-0 whitespace-pre-line text-ink dark:text-night-text">
                                    {seller.address ?? '—'}
                                </dd>
                                <dt className="text-muted dark:text-night-muted">{t('company.sellers.stores')}</dt>
                                <dd className="m-0 flex flex-wrap gap-1.5">
                                    {seller.stores.length === 0 ? (
                                        <span className="text-muted dark:text-night-muted">
                                            {t('company.sellers.noStores')}
                                        </span>
                                    ) : (
                                        seller.stores.map((slug) => (
                                            <Link
                                                className="no-underline"
                                                href={`/admin/empresa/lojas/${slug}`}
                                                key={slug}
                                            >
                                                <StatusPill tone="info">{slug}</StatusPill>
                                            </Link>
                                        ))
                                    )}
                                </dd>
                            </dl>
                        </SectionCard>
                    ))}
                </div>
            )}

            {editing && (
                <SellerDialog
                    seller={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                    onSaved={(saved) => {
                        setSellers((rows) => {
                            const others = (rows ?? []).filter((row) => row.id !== saved.id);
                            return [...others, saved].sort((a, b) => a.legalName.localeCompare(b.legalName));
                        });
                        setEditing(null);
                        notify({ tone: 'success', title: t('company.sellers.saved') });
                    }}
                />
            )}
        </div>
    );
}

const FORM_ID = 'seller-form';

function SellerDialog({
    seller,
    onClose,
    onSaved,
}: {
    seller: AdminSeller | null;
    onClose: () => void;
    onSaved: (seller: AdminSeller) => void;
}) {
    const { t } = useTranslation();
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string>();

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const text = (name: string) => String(data.get(name) ?? '').trim();
        const body: SellerInput = {
            legalName: text('legalName'),
            tradeName: text('tradeName') || null,
            countryCode: text('countryCode').toUpperCase(),
            registration: text('registration') || null,
            address: text('address') || null,
            email: text('email'),
        };
        setSubmitting(true);
        setError(undefined);
        try {
            const saved = await api<AdminSeller>(seller ? `/sellers/${seller.id}` : '/sellers', {
                method: seller ? 'PATCH' : 'POST',
                body: JSON.stringify(body),
            });
            onSaved(saved);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('company.sellers.saveError'));
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={t('company.sellers.formDescription')}
            onClose={onClose}
            open
            size="medium"
            title={seller ? t('company.sellers.editTitle') : t('company.sellers.newTitle')}
            footer={
                <>
                    <Button disabled={submitting} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button form={FORM_ID} loading={submitting} type="submit">
                        {t('common.actions.save')}
                    </Button>
                </>
            }
        >
            <form className="grid gap-4 sm:grid-cols-2" id={FORM_ID} onSubmit={submit}>
                <Input
                    defaultValue={seller?.legalName}
                    fieldClassName="sm:col-span-2"
                    hint={t('company.sellers.legalNameHint')}
                    label={t('company.sellers.legalName')}
                    maxLength={160}
                    minLength={2}
                    name="legalName"
                    required
                />
                <Input
                    defaultValue={seller?.tradeName ?? ''}
                    label={t('company.sellers.tradeName')}
                    maxLength={160}
                    name="tradeName"
                />
                <Input
                    autoCapitalize="characters"
                    defaultValue={seller?.countryCode}
                    hint={t('company.sellers.countryHint')}
                    label={t('company.sellers.country')}
                    maxLength={2}
                    minLength={2}
                    name="countryCode"
                    pattern="[A-Za-z]{2}"
                    required
                />
                <Input
                    defaultValue={seller?.email}
                    fieldClassName="sm:col-span-2"
                    hint={t('company.sellers.emailHint')}
                    label={t('company.sellers.email')}
                    maxLength={254}
                    name="email"
                    required
                    type="email"
                />
                <Input
                    defaultValue={seller?.registration ?? ''}
                    fieldClassName="sm:col-span-2"
                    hint={t('company.sellers.registrationHint')}
                    label={t('company.sellers.registration')}
                    maxLength={80}
                    name="registration"
                />
                <Textarea
                    defaultValue={seller?.address ?? ''}
                    fieldClassName="sm:col-span-2"
                    hint={t('company.sellers.addressHint')}
                    label={t('company.sellers.address')}
                    maxLength={1000}
                    name="address"
                    rows={3}
                />
                {error && (
                    <Alert className="sm:col-span-2" tone="danger" title={t('company.sellers.saveError')}>
                        <p>{error}</p>
                    </Alert>
                )}
            </form>
        </Modal>
    );
}
