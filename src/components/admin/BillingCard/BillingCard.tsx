'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Link2, Plus } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { CopyButton } from '@/components/admin/CopyButton';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill, type StatusTone } from '@/components/admin/StatusPill';
import { useIsBrStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { buttonClasses } from '@/components/ui/Button/button-styles';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import { cny, formatDate, type CreatedPaymentLink, type ExtraCharge, type PaymentLink } from '@/types/api';
import { customerMessage, type BillingTarget } from './BillingCard.utils';

const STATUS_TONES: Record<ExtraCharge['status'], StatusTone> = {
    OPEN: 'warning',
    PAID: 'success',
    CANCELLED: 'neutral',
    REFUNDED: 'neutral',
};

export interface BillingCardProps {
    userId: string;
    /** Sem compra nem envio (página do cliente), lista todas as cobranças dele. */
    orderId?: string;
    packageId?: string;
    /** A compra ou o frete espera pagamento agora: aí dá para mandar o link. */
    payable?: boolean;
    /** O que o cliente paga, na mensagem pronta: "a compra #A1B2C3D4". */
    subject?: string;
}

type Dialog =
    { kind: 'create' } | { kind: 'cancel' | 'refund'; charge: ExtraCharge } | { kind: 'revoke'; target: BillingTarget };

/**
 * Cobrar sem o cliente entrar na conta (23/12/2026): o link da compra ou do
 * frete e as cobranças adicionais. O Pix nasce na página do link, na hora em
 * que o cliente abre, porque um QR vence em até uma hora.
 */
export function BillingCard({ userId, orderId, packageId, payable = false, subject = '' }: BillingCardProps) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const { admin } = useAdminAccountAuth();
    // Pix e carteira em yuan são da loja BR.
    const hasWallet = useIsBrStore();
    const [charges, setCharges] = useState<ExtraCharge[]>();
    const [links, setLinks] = useState<PaymentLink[]>([]);
    const [failed, setFailed] = useState(false);
    const [creating, setCreating] = useState<string>();
    const [created, setCreated] = useState<{ link: CreatedPaymentLink; subject: string }>();
    const [dialog, setDialog] = useState<Dialog>();

    const canRefund = admin?.role === 'FINANCE' || admin?.role === 'SUPERADMIN';
    const targetQuery = orderId ? `orderId=${orderId}` : packageId ? `packageId=${packageId}` : `userId=${userId}`;

    const load = useCallback(async () => {
        try {
            const [loadedCharges, loadedLinks] = await Promise.all([
                api<ExtraCharge[]>(`/extra-charges?${targetQuery}`),
                orderId || packageId ? api<PaymentLink[]>(`/payment-links?${targetQuery}`) : [],
            ]);
            setCharges(loadedCharges);
            setLinks(loadedLinks);
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, [orderId, packageId, targetQuery]);

    useEffect(() => {
        if (!hasWallet) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load();
    }, [hasWallet, load]);

    if (!hasWallet) return null;

    async function createLink(target: BillingTarget, linkSubject: string, key: string) {
        setCreating(key);
        try {
            const link = await api<CreatedPaymentLink>('/payment-links', {
                method: 'POST',
                body: JSON.stringify(target),
            });
            setCreated({ link, subject: linkSubject });
            void load();
        } catch (err) {
            notify({ tone: 'danger', title: err instanceof ApiError ? err.message : t('common.errors.generic') });
        } finally {
            setCreating(undefined);
        }
    }

    async function send(path: string, body: object, done: string) {
        try {
            await api(path, { method: 'POST', body: JSON.stringify(body) });
        } catch (err) {
            throw err instanceof ApiError ? err : new Error(t('common.errors.generic'));
        }
        setDialog(undefined);
        notify({ tone: 'success', title: done });
        void load();
    }

    async function revokeLinks(target: BillingTarget) {
        const confirmed = await confirm({
            title: t('billing.link.revokeTitle'),
            description: t('billing.link.revokeDescription'),
            confirmLabel: t('billing.link.revokeConfirm'),
            tone: 'danger',
        });
        if (!confirmed) return;
        try {
            await send('/payment-links/revoke', target, t('billing.link.revoked'));
        } catch (err) {
            notify({ tone: 'danger', title: err instanceof Error ? err.message : t('common.errors.generic') });
        }
    }

    const mainTarget: BillingTarget | null = orderId ? { orderId } : packageId ? { packageId } : null;
    const visible = charges ?? [];

    return (
        <>
            <SectionCard
                dense
                title={t('billing.title')}
                action={
                    <Button
                        leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setDialog({ kind: 'create' })}
                        size="small"
                        variant="secondary"
                    >
                        {t('billing.charge.createButton')}
                    </Button>
                }
            >
                <div className="grid gap-4 text-sm">
                    {failed && (
                        <Alert tone="danger" title={t('common.errors.loadTitle')}>
                            <Button onClick={() => void load()} size="small" variant="secondary">
                                {t('common.actions.retry')}
                            </Button>
                        </Alert>
                    )}

                    {mainTarget && payable && (
                        <div className="grid gap-2">
                            <p className="m-0 text-muted dark:text-night-muted">{t('billing.link.description')}</p>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    leadingIcon={<Link2 className="h-4 w-4" aria-hidden="true" />}
                                    loading={creating === 'main'}
                                    onClick={() => void createLink(mainTarget, subject, 'main')}
                                    size="small"
                                >
                                    {t('billing.link.createButton')}
                                </Button>
                                {links.length > 0 && (
                                    <Button
                                        onClick={() => void revokeLinks(mainTarget)}
                                        size="small"
                                        variant="dangerGhost"
                                    >
                                        {t('billing.link.revokeButton', { count: links.length })}
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}

                    {charges && visible.length === 0 && !(mainTarget && payable) && (
                        <p className="m-0 text-muted dark:text-night-muted">{t('billing.charge.empty')}</p>
                    )}

                    {visible.length > 0 && (
                        <ul className="m-0 grid list-none divide-y divide-line p-0 dark:divide-night-line">
                            {visible.map((charge) => (
                                <li className="grid gap-2 py-3 first:pt-0 last:pb-0" key={charge.id}>
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="min-w-0 break-words text-ink dark:text-night-text">
                                            {charge.description}
                                        </span>
                                        <strong className="shrink-0 font-mono">{cny(charge.amountMinor)}</strong>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted dark:text-night-muted">
                                        <StatusPill tone={STATUS_TONES[charge.status]}>
                                            {t(`billing.charge.status.${charge.status}`)}
                                        </StatusPill>
                                        <span>{formatDate(charge.paidAt ?? charge.createdAt)}</span>
                                        {charge.status === 'OPEN' && charge.holdShipment && (
                                            <span>{t('billing.charge.holding')}</span>
                                        )}
                                    </div>
                                    {charge.status === 'OPEN' && (
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                leadingIcon={<Link2 className="h-4 w-4" aria-hidden="true" />}
                                                loading={creating === charge.id}
                                                onClick={() =>
                                                    void createLink(
                                                        { extraChargeId: charge.id },
                                                        `o valor pendente (${charge.description})`,
                                                        charge.id,
                                                    )
                                                }
                                                size="small"
                                                variant="secondary"
                                            >
                                                {t('billing.link.createButton')}
                                            </Button>
                                            <Button
                                                onClick={() => setDialog({ kind: 'cancel', charge })}
                                                size="small"
                                                variant="dangerGhost"
                                            >
                                                {t('billing.charge.cancelButton')}
                                            </Button>
                                        </div>
                                    )}
                                    {charge.status === 'PAID' && canRefund && (
                                        <div>
                                            <Button
                                                onClick={() => setDialog({ kind: 'refund', charge })}
                                                size="small"
                                                variant="ghost"
                                            >
                                                {t('billing.charge.refundButton')}
                                            </Button>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </SectionCard>

            {created && (
                <LinkModal link={created.link} onClose={() => setCreated(undefined)} subject={created.subject} />
            )}

            <ActionDialog
                confirmLabel={t('billing.charge.create.confirmLabel')}
                description={t('billing.charge.create.description')}
                fields={[
                    {
                        name: 'amountMinor',
                        kind: 'currency',
                        suffix: 'CNY',
                        label: t('billing.charge.create.amount'),
                    },
                    {
                        name: 'holdShipment',
                        kind: 'select',
                        label: t('billing.charge.create.hold'),
                        hint: orderId || packageId ? undefined : t('billing.charge.create.holdAllHint'),
                        defaultValue: 'false',
                        options: [
                            { value: 'false', label: t('billing.charge.create.holdNo') },
                            { value: 'true', label: t('billing.charge.create.holdYes') },
                        ],
                    },
                    {
                        name: 'description',
                        kind: 'textarea',
                        label: t('billing.charge.create.text'),
                        hint: t('billing.charge.create.textHint'),
                        minLength: 3,
                        maxLength: 300,
                    },
                ]}
                onCancel={() => setDialog(undefined)}
                onConfirm={(values) =>
                    send(
                        '/extra-charges',
                        {
                            userId,
                            ...(orderId ? { orderId } : packageId ? { packageId } : {}),
                            totpCode: values.totpCode,
                            amountMinor: values.amountMinor,
                            description: values.description,
                            holdShipment: values.holdShipment === 'true',
                        },
                        t('billing.charge.create.done'),
                    )
                }
                open={dialog?.kind === 'create'}
                title={t('billing.charge.create.title')}
            />

            <ActionDialog
                confirmLabel={
                    dialog?.kind === 'refund' ? t('billing.charge.refundButton') : t('billing.charge.cancelButton')
                }
                description={
                    dialog?.kind === 'refund'
                        ? t('billing.charge.refundDescription', { amount: cny(dialog.charge.amountMinor) })
                        : t('billing.charge.cancelDescription')
                }
                onCancel={() => setDialog(undefined)}
                onConfirm={async (values) => {
                    if (dialog?.kind !== 'cancel' && dialog?.kind !== 'refund') return;
                    await send(
                        `/extra-charges/${dialog.charge.id}/${dialog.kind}`,
                        { totpCode: values.totpCode, reason: values.reason },
                        dialog.kind === 'refund' ? t('billing.charge.refunded') : t('billing.charge.cancelled'),
                    );
                }}
                open={dialog?.kind === 'cancel' || dialog?.kind === 'refund'}
                requireReason
                title={dialog?.kind === 'refund' ? t('billing.charge.refundTitle') : t('billing.charge.cancelTitle')}
                variant="danger"
            />
        </>
    );
}

/** O endereço só existe agora: o banco guarda o hash. Perdeu, cria outro. */
function LinkModal({ link, subject, onClose }: { link: CreatedPaymentLink; subject: string; onClose: () => void }) {
    const { t } = useTranslation();
    const message = customerMessage(link, subject);
    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={t('billing.link.ready.description', { date: formatDate(link.expiresAt) })}
            onClose={onClose}
            open
            title={t('billing.link.ready.title')}
            footer={
                <Button onClick={onClose} variant="ghost">
                    {t('common.closeAria')}
                </Button>
            }
        >
            <div className="grid grid-cols-1 gap-4 text-sm">
                {link.taxIdMissing && (
                    <Alert tone="warning" title={t('billing.link.ready.taxIdTitle')}>
                        <p>{t('billing.link.ready.taxIdBody')}</p>
                    </Alert>
                )}
                <p className="m-0 rounded-lg border border-line bg-warm-50 p-3 leading-relaxed wrap-anywhere whitespace-pre-wrap text-ink dark:border-night-line dark:bg-night-canvas dark:text-night-text">
                    {message}
                </p>
                <div className="flex flex-wrap gap-2">
                    <CopyButton label={t('billing.link.ready.copyMessage')} text={message} />
                    <CopyButton label={t('billing.link.ready.copyLink')} text={link.url} />
                    <a
                        className={buttonClasses({ variant: 'ghost', size: 'small' })}
                        href={link.url}
                        rel="noreferrer"
                        target="_blank"
                    >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        {t('billing.link.ready.openPage')}
                    </a>
                </div>
                <p className="m-0 text-xs leading-relaxed text-muted dark:text-night-muted">
                    {t('billing.link.ready.qrHint')}
                </p>
            </div>
        </Modal>
    );
}
