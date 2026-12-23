'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
    Calculator,
    CheckCircle2,
    History,
    ListPlus,
    ListRestart,
    MessageSquare,
    PackageCheck,
    Pencil,
    Send,
    Truck,
    Wallet,
    XCircle,
} from 'lucide-react';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import { OrderCostSheetDialog } from '@/components/admin/CostSheets';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { BoxContents } from '@/components/admin/BoxContents';
import { BillingCard } from '@/components/admin/BillingCard';
import { CustomerCard } from '@/components/admin/CustomerCard';
import { EmptyState } from '@/components/admin/EmptyState';
import { ListRow, ListRows } from '@/components/admin/ListRow';
import { MessageThread } from '@/components/admin/MessageThread';
import { PageActions } from '@/components/admin/PageActions';
import { PageHeader } from '@/components/admin/PageHeader';
import { PageNotices } from '@/components/admin/PageNotices';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { orderStatusTone, StatusPill } from '@/components/admin/StatusPill';
import { SummaryList } from '@/components/admin/SummaryList';
import { Timeline } from '@/components/admin/Timeline';
import { MediaGrid, MediaTile } from '@/components/admin/MediaGrid';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { MessageKey } from '@/i18n/translations';
import { customerHref } from '@/services/admin/customer-link';
import { api, ApiError } from '@/services/api';
import { refreshPendingCounts } from '@/services/admin/pending-counts';
import {
    formatDate,
    lineTotalMinor,
    money,
    moneyInCurrency,
    orderChangeLogTypeLabel,
    orderStatusLabel,
    totalUnits,
    type AdminOrder,
    type AdminOrderB2b,
    type AdminOrderDeposit,
    type AdminOrderItem,
} from '@/types/api';
import { NotFoundInStore, useAdminStore } from '@/components/admin/StoreContext';
import { storeHref } from '@/services/admin/store-paths';
import { QuantityBadge } from '@/components/admin/QuantityBadge';
import { OrderMediaManager } from './OrderMediaManager';
import { receiptDay, receiptNumber, type B2bOrderReceipts } from '@/components/admin/CommercialInvoice/payment-receipt';
import { formatMinor } from '@/components/admin/CommercialInvoice/commercial-invoice';
import { OrderOptionalServicesSection } from './OrderOptionalServices';
import { OrderAmountDialog, type OrderAmountDialogValues } from './OrderAmountDialog';

type ApprovalDialogKind =
    'approve' | 'reject' | 'request-customer-approval' | 'confirm-refund' | 'fail-sourcing' | 'cancel-keeping-deposit';
type AmountDialogKind = 'change-price' | 'change-shipping-estimate';
type DialogKind = ApprovalDialogKind | AmountDialogKind | 'edit-description' | 'override-status' | null;

const APPROVAL_FEEDBACK_KEY: Record<ApprovalDialogKind, MessageKey> = {
    approve: 'orders.detail.feedback.approve',
    reject: 'orders.detail.feedback.reject',
    'request-customer-approval': 'orders.detail.feedback.request-customer-approval',
    'confirm-refund': 'orders.detail.feedback.confirm-refund',
    'fail-sourcing': 'orders.detail.feedback.fail-sourcing',
    'cancel-keeping-deposit': 'orders.detail.feedback.cancel-keeping-deposit',
};

/**
 * Etapas de aquisição, na ordem. O botão mostrado é sempre o próximo passo do
 * pedido — a operação nunca escolhe para onde pular.
 */
/** Fases pagas em que o backend ainda aceita cancelar (`REJECTABLE_STATUSES`). */
const PAID_CANCELLABLE_STATUSES = ['SUBMITTED', 'PURCHASED', 'SELLER_SHIPPED', 'IN_WAREHOUSE', 'READY_TO_SHIP'];

/**
 * Ajuste manual de status (`POST /orders/:id/status`): origens e destinos que
 * o backend aceita. Fora daqui o pedido ainda não foi pago, já viajou ou foi
 * encerrado, e cada caso tem a própria ação.
 */
const OVERRIDABLE_FROM_STATUSES = ['SUBMITTED', 'PURCHASED', 'SELLER_SHIPPED', 'IN_WAREHOUSE', 'READY_TO_SHIP'];
const OVERRIDE_TARGET_STATUSES = ['PURCHASED', 'SELLER_SHIPPED', 'IN_WAREHOUSE', 'READY_TO_SHIP'];

const SOURCING_NEXT_STEP: Record<string, { status: string; labelKey: MessageKey }> = {
    SUBMITTED: { status: 'PURCHASED', labelKey: 'orders.detail.actions.markPurchased' },
    PURCHASED: { status: 'SELLER_SHIPPED', labelKey: 'orders.detail.actions.markSellerShipped' },
    SELLER_SHIPPED: { status: 'IN_WAREHOUSE', labelKey: 'orders.detail.actions.markInWarehouse' },
};

/**
 * Parte do item no que o pedido pagou pela mercadoria (mercadoria + taxa −
 * cupom), na proporção do preço dele entre todos os itens. Mesma conta de
 * `AdminOrdersRepository.itemRefundShare` no backend.
 */
function itemRefundShare(order: AdminOrder, item: AdminOrderItem): string {
    const line = (entry: AdminOrderItem) => BigInt(entry.unitAmountMinor) * BigInt(entry.quantity);
    const base = order.items.reduce((total, entry) => total + line(entry), BigInt(0));
    const paid = BigInt(order.totalAmountMinor) - BigInt(order.discountAmountMinor);
    if (base <= BigInt(0) || paid <= BigInt(0)) return '0';
    // Box não recebeu desconto: o cupom se divide só entre os outros.
    const boxes = order.items
        .filter((entry) => entry.boxContents)
        .reduce((total, entry) => total + line(entry), BigInt(0));
    const discount = BigInt(order.discountAmountMinor);
    if (boxes === BigInt(0) || discount === BigInt(0)) return ((paid * line(item)) / base).toString();
    const gross = (BigInt(order.totalAmountMinor) * line(item)) / base;
    if (item.boxContents) return gross.toString();
    const share = gross - (discount * line(item)) / (base - boxes);
    return (share > BigInt(0) ? share : BigInt(0)).toString();
}

/** Sinal e saldo do pedido de proposta B2B (fase 3). */
function B2bPaymentCard({ orderId, b2b, currency }: { orderId: string; b2b: AdminOrderB2b; currency: string }) {
    const { t } = useTranslation();
    const { current } = useAdminStore();
    const [receipts, setReceipts] = useState<B2bOrderReceipts['receipts'] | null>(null);
    useEffect(() => {
        let active = true;
        // Sem a rota (API antiga) o cartão só não mostra os comprovantes.
        api<B2bOrderReceipts>(`/b2b/orders/${orderId}/receipts`)
            .then((data) => {
                if (active) setReceipts(data.receipts);
            })
            .catch(() => {
                if (active) setReceipts([]);
            });
        return () => {
            active = false;
        };
    }, [orderId, b2b.depositPaidAt, b2b.balanceDueMinor]);
    const receiptHref = (paymentId?: string) =>
        `/impressao/comprovante-b2b?pedido=${orderId}&loja=${current?.slug ?? ''}${paymentId ? `&pagamento=${paymentId}` : ''}`;
    const next = b2b.nextPayment;
    const balanceOpen = BigInt(b2b.balanceDueMinor) > BigInt(0);
    return (
        <SectionCard dense title={t('orders.detail.b2b.title')}>
            <SummaryList
                rows={[
                    ...(b2b.quote
                        ? [
                              {
                                  label: t('orders.detail.b2b.quote'),
                                  value: (
                                      <Link
                                          className="mm-data font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                                          href={storeHref(current?.slug ?? null, `/admin/b2b/${b2b.quote.requestId}`)}
                                      >
                                          {b2b.quote.code}
                                      </Link>
                                  ),
                              },
                          ]
                        : []),
                    {
                        label: t('orders.detail.b2b.deposit'),
                        value: b2b.depositAmountMinor
                            ? money(b2b.depositAmountMinor, currency)
                            : t('orders.detail.b2b.single'),
                    },
                    ...(b2b.depositPaidAt
                        ? [{ label: t('orders.detail.b2b.depositPaidAt'), value: formatDate(b2b.depositPaidAt) }]
                        : []),
                    ...(balanceOpen
                        ? [
                              { label: t('orders.detail.b2b.balanceDue'), value: money(b2b.balanceDueMinor, currency) },
                              { label: t('orders.detail.b2b.balanceDueAt'), value: formatDate(b2b.balanceDueAt) },
                          ]
                        : []),
                    ...(BigInt(b2b.retainedDepositMinor) > BigInt(0)
                        ? [{ label: t('orders.detail.b2b.retained'), value: money(b2b.retainedDepositMinor, currency) }]
                        : []),
                    {
                        label: t('orders.detail.b2b.next'),
                        value: next
                            ? `${t(`orders.detail.b2b.purpose.${next.purpose}`)} · ${t('orders.detail.b2b.dueBy', {
                                  amount: money(next.amountMinor, currency),
                                  date: formatDate(next.dueAt),
                              })}`
                            : t('orders.detail.b2b.nothingDue'),
                        emphasis: true,
                    },
                ]}
            />
            {balanceOpen && (
                <p className="m-0 mt-2 text-xs text-muted dark:text-night-muted">
                    {t('orders.detail.b2b.packingBlocked')}
                </p>
            )}
            {receipts && receipts.length > 0 && (
                <div className="mt-3 grid gap-2 border-t border-line pt-3 dark:border-night-line">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="m-0 text-xs font-semibold tracking-wide text-muted uppercase dark:text-night-muted">
                            {t('orders.detail.b2b.receipts.title')}
                        </p>
                        {receipts.length > 1 && (
                            <a
                                className="text-xs font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                                href={receiptHref()}
                                rel="noopener"
                                target="_blank"
                            >
                                {t('orders.detail.b2b.receipts.all')}
                            </a>
                        )}
                    </div>
                    <ul className="m-0 grid list-none gap-1.5 p-0">
                        {receipts.map((receipt) => (
                            <li
                                className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
                                key={receipt.id}
                            >
                                <span>
                                    <strong className="text-ink dark:text-night-text">
                                        {t(`orders.detail.b2b.receipts.kind.${receipt.kind}`)}
                                    </strong>{' '}
                                    <span className="mm-data text-muted dark:text-night-muted">
                                        {formatMinor(receipt.amountMinor, receipt.currency)} ·{' '}
                                        {receiptDay(receipt.paidAt)}
                                        {receipt.packageCode ? ` · ${receipt.packageCode}` : ''}
                                    </span>
                                </span>
                                <a
                                    aria-label={t('orders.detail.b2b.receipts.openAria', {
                                        number: receiptNumber(receipt),
                                    })}
                                    className="text-xs font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                                    href={receiptHref(receipt.id)}
                                    rel="noopener"
                                    target="_blank"
                                >
                                    {t('orders.detail.b2b.receipts.open')}
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </SectionCard>
    );
}

/** Sinal e restante de uma pré-venda do varejo. */
function DepositCard({ deposit, currency }: { deposit: AdminOrderDeposit; currency: string }) {
    const { t } = useTranslation();
    const open = BigInt(deposit.balanceDueMinor) > BigInt(0);
    return (
        <SectionCard dense title={t('orders.detail.deposit.title')}>
            <SummaryList
                rows={[
                    { label: t('orders.detail.deposit.amount'), value: money(deposit.depositAmountMinor, currency) },
                    { label: t('orders.detail.deposit.paidAt'), value: formatDate(deposit.depositPaidAt) },
                    ...(open
                        ? [
                              {
                                  label: t('orders.detail.deposit.dueAt'),
                                  value: deposit.balanceDueAt
                                      ? formatDate(deposit.balanceDueAt)
                                      : t('orders.detail.deposit.dueOnArrival', { days: deposit.balanceDueDays }),
                              },
                          ]
                        : []),
                    {
                        label: t('orders.detail.deposit.balance'),
                        value: open ? money(deposit.balanceDueMinor, currency) : t('orders.detail.deposit.nothingDue'),
                        emphasis: true,
                    },
                ]}
            />
            {open && (
                <p className="m-0 mt-2 text-xs text-muted dark:text-night-muted">
                    {deposit.overdue && deposit.graceEndsAt
                        ? t('orders.detail.deposit.overdue', { date: formatDate(deposit.graceEndsAt) })
                        : t('orders.detail.deposit.blocked')}
                </p>
            )}
        </SectionCard>
    );
}

/** Cotação sem os zeros à direita das 8 casas (`0.14500000` → `0,145`). */
function formatRate(rate: string): string {
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 8 }).format(Number(rate));
}

/**
 * Pedido de outra loja (fase 5): o que o provedor cobrou na moeda da loja e a
 * cotação congelada. Os valores do resumo seguem em yuan.
 */
function StoreChargeCard({ charge }: { charge: NonNullable<AdminOrder['charge']> }) {
    const { t } = useTranslation();
    return (
        <SectionCard dense title={t('orders.detail.charge.title')}>
            <SummaryList
                rows={[
                    { label: t('orders.detail.charge.currency'), value: charge.currency },
                    {
                        label: t('orders.detail.charge.amount'),
                        value: moneyInCurrency(charge.amountMinor, charge.currency),
                        emphasis: true,
                    },
                    {
                        label: t('orders.detail.charge.rate'),
                        value: t('orders.detail.charge.rateValue', {
                            rate: formatRate(charge.cnyRate),
                            currency: charge.currency,
                        }),
                    },
                ]}
            />
            <p className="m-0 mt-2 text-xs text-muted dark:text-night-muted">{t('orders.detail.charge.note')}</p>
        </SectionCard>
    );
}

/** Empresa vendedora da loja (fase 5), como o cliente a vê. */
function SellerCard({ seller }: { seller: NonNullable<AdminOrder['seller']> }) {
    const { t } = useTranslation();
    return (
        <SectionCard dense title={t('orders.detail.seller.title')}>
            <SummaryList
                rows={[
                    { label: t('orders.detail.seller.legalName'), value: seller.legalName },
                    { label: t('orders.detail.seller.country'), value: seller.countryCode },
                    { label: t('orders.detail.seller.email'), value: seller.email },
                ]}
            />
        </SectionCard>
    );
}

export function OrderDetailPage() {
    const { t } = useTranslation();
    const { admin } = useAdminAccountAuth();
    const { notify } = useToast();
    const params = useParams<{ id: string }>();
    const [order, setOrder] = useState<AdminOrder>();
    const [error, setError] = useState<string>();
    const [notFound, setNotFound] = useState(false);
    const [dialog, setDialog] = useState<DialogKind>(null);
    const [busy, setBusy] = useState<string>();
    const [costSheetOpen, setCostSheetOpen] = useState(false);
    const [cancelItemId, setCancelItemId] = useState<string>();

    const load = useCallback(() => {
        api<AdminOrder>(`/orders/${params.id}`)
            .then((loaded) => {
                setOrder(loaded);
                setError(undefined);
                setNotFound(false);
            })
            .catch((err: unknown) => {
                // 404 = de outra loja ou inexistente (a API não diz qual).
                if (err instanceof ApiError && err.status === 404) setNotFound(true);
                else setError(t('orders.detail.error'));
            });
    }, [params.id, t]);

    useEffect(() => {
        load();
    }, [load]);

    /** Toda transição de estado muda uma fila — os selos da lateral precisam acompanhar. */
    function applyUpdate(updated: AdminOrder, message: string) {
        setOrder(updated);
        setDialog(null);
        notify({ tone: 'success', title: message });
        void refreshPendingCounts();
    }

    async function handleApprovalConfirm(values: { totpCode: string; reason: string }) {
        const action = dialog as ApprovalDialogKind;
        try {
            const updated = await api<AdminOrder>(`/orders/${params.id}/${action}`, {
                method: 'POST',
                body: JSON.stringify(values),
            });
            applyUpdate(updated, t(APPROVAL_FEEDBACK_KEY[action]));
        } catch (err) {
            throw err instanceof ApiError ? err : new Error(t('common.errors.generic'));
        }
    }

    async function handleDescriptionConfirm(values: { reason: string; adminDescription: string }) {
        const updated = await api<AdminOrder>(`/orders/${params.id}/description`, {
            method: 'PATCH',
            body: JSON.stringify({ reason: values.reason, adminDescription: values.adminDescription }),
        });
        applyUpdate(updated, t('orders.detail.feedback.descriptionUpdated'));
    }

    async function handlePriceConfirm(values: OrderAmountDialogValues) {
        const updated = await api<AdminOrder>(`/orders/${params.id}/price`, {
            method: 'POST',
            body: JSON.stringify({
                totpCode: values.totpCode,
                reason: values.reason,
                newTotalAmountMinor: values.newAmountMinor,
            }),
        });
        applyUpdate(updated, t('orders.detail.feedback.priceChanged'));
    }

    async function handleCancelItemConfirm(values: OrderAmountDialogValues) {
        if (!cancelItemId) return;
        const updated = await api<AdminOrder>(`/orders/${params.id}/items/${cancelItemId}/cancel`, {
            method: 'POST',
            // Pedido de outra loja (fase 5): o valor é o congelado no
            // pagamento; o backend recusa valor informado.
            body: JSON.stringify(
                order?.charge
                    ? { totpCode: values.totpCode, reason: values.reason }
                    : { totpCode: values.totpCode, reason: values.reason, refundAmountMinor: values.newAmountMinor },
            ),
        });
        setCancelItemId(undefined);
        applyUpdate(
            updated,
            t(order?.charge ? 'orders.detail.feedback.itemCancelledStore' : 'orders.detail.feedback.itemCancelled'),
        );
    }

    async function handleShippingEstimateConfirm(values: OrderAmountDialogValues) {
        const updated = await api<AdminOrder>(`/orders/${params.id}/shipping-estimate`, {
            method: 'POST',
            body: JSON.stringify({
                totpCode: values.totpCode,
                reason: values.reason,
                newShippingEstimateAmountMinor: values.newAmountMinor,
            }),
        });
        applyUpdate(updated, t('orders.detail.feedback.shippingEstimateChanged'));
    }

    async function advanceSourcing(status: string) {
        setBusy('sourcing');
        try {
            const updated = await api<AdminOrder>(`/orders/${params.id}/sourcing`, {
                method: 'POST',
                body: JSON.stringify({ status }),
            });
            applyUpdate(updated, t('orders.detail.feedback.sourcingAdvanced'));
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('common.errors.actionTitle'),
                description: err instanceof ApiError ? err.message : t('common.errors.generic'),
            });
        } finally {
            setBusy(undefined);
        }
    }

    async function handleOverrideStatusConfirm(values: { reason: string } & Record<string, string>) {
        const updated = await api<AdminOrder>(`/orders/${params.id}/status`, {
            method: 'POST',
            body: JSON.stringify({
                status: values.status,
                reason: values.reason,
                notifyCustomer: values.notifyCustomer === 'yes',
            }),
        });
        applyUpdate(updated, t('orders.detail.feedback.statusOverridden'));
    }

    async function markReadyToShip() {
        setBusy('mark-ready-to-ship');
        try {
            // Sem motivo: o backend grava o texto que o cliente lê no histórico.
            const updated = await api<AdminOrder>(`/orders/${params.id}/mark-ready-to-ship`, {
                method: 'POST',
                body: JSON.stringify({}),
            });
            applyUpdate(updated, t('orders.detail.feedback.markedReadyToShip'));
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('common.errors.actionTitle'),
                description: err instanceof ApiError ? err.message : t('common.errors.generic'),
            });
        } finally {
            setBusy(undefined);
        }
    }

    if (notFound) return <NotFoundInStore listLabel={t('stores.backToOrders')} listPath="/admin/pedidos" />;

    if (error) {
        return (
            <div className="grid gap-6">
                <PageHeader
                    backHref="/admin/pedidos"
                    backLabel={t('orders.detail.backLink')}
                    title={t('orders.list.title')}
                />
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="grid gap-6">
                <PageHeader
                    backHref="/admin/pedidos"
                    backLabel={t('orders.detail.backLink')}
                    title={t('orders.detail.loading')}
                />
                <SkeletonCards label={t('orders.detail.loading')} />
            </div>
        );
    }

    const canDraft = order.status === 'AWAITING_REVIEW';
    const awaitingPayment = order.status === 'UNPAID';
    // Mídia e descrição ficam abertas até o pagamento ser confirmado: é o que
    // o cliente olha para decidir se paga.
    const canEditDescriptionAndMedia = canDraft || awaitingPayment || order.status === 'AWAITING_CUSTOMER_APPROVAL';
    // Valor e frete podem mudar enquanto ninguém foi cobrado. Em UNPAID,
    // subir o valor devolve o pedido à aprovação do cliente.
    const canReprice = canDraft || awaitingPayment || order.status === 'AWAITING_CUSTOMER_APPROVAL';
    const priceAuthorized =
        order.customerApprovedTotalMinor !== null &&
        BigInt(order.totalAmountMinor) <= BigInt(order.customerApprovedTotalMinor);
    const sourcingStep = order.fulfillmentMode === 'SOURCED' ? SOURCING_NEXT_STEP[order.status] : undefined;
    // Só o admin master devolve dinheiro (`@Roles(SUPERADMIN)` em confirm-refund).
    const canConfirmRefund = admin?.role === 'SUPERADMIN';
    // Espelha `REJECTABLE_STATUSES` do backend: pedido pago que ainda não
    // viajou pode ser cancelado e o pagamento volta ao saldo na hora. Como
    // devolve dinheiro, é do Financeiro (o backend responde 403 aos outros).
    const canCancelPaid =
        PAID_CANCELLABLE_STATUSES.includes(order.status) && (admin?.role === 'FINANCE' || admin?.role === 'SUPERADMIN');
    // Um item sozinho sai do pedido pago e a parte dele volta ao saldo. O
    // último item vivo não: aí é cancelar o pedido inteiro.
    const activeItemCount = order.items.filter((item) => !item.cancelledAt).length;
    const canCancelItem = canCancelPaid && activeItemCount > 1;
    const itemToCancel = order.items.find((item) => item.id === cancelItemId);
    // Pedido de outra loja (fase 5): cobrado pelo provedor, sem carteira; o
    // dinheiro volta como estorno no meio de pagamento original.
    const storeCharged = Boolean(order.charge);
    // Cancelar o pedido inteiro devolve só o que ainda não voltou por item.
    // Pedido com saldo em aberto (B2B ou pré-venda) só pagou o sinal.
    const remainingRefundMinor = order.items
        .reduce(
            (total, item) => total - BigInt(item.refundedAmountMinor ?? '0'),
            BigInt(order.chargeableTotalAmountMinor) -
                BigInt(order.b2b?.balanceDueMinor ?? order.deposit?.balanceDueMinor ?? '0'),
        )
        .toString();
    // Fase 3: saldo vencido, retenção ligada e papel de quem mexe em dinheiro.
    const canKeepDeposit =
        Boolean(order.b2b?.balanceOverdue && order.b2b.depositRetentionEnabled) &&
        (admin?.role === 'FINANCE' || admin?.role === 'SUPERADMIN');
    // Carência, aviso ao lojista e versão aceita: quem decide é a API.
    const retentionBlocked = order.b2b?.depositRetention?.blockedReason ?? undefined;
    const canOverrideStatus = order.fulfillmentMode === 'SOURCED' && OVERRIDABLE_FROM_STATUSES.includes(order.status);
    // Pedido montado pela equipe troca os itens até o cliente aceitar.
    const canEditItems = order.createdByAdminId !== null && order.status === 'AWAITING_CUSTOMER_APPROVAL';
    // Cada fase tem um jeito de cancelar; o rótulo diz o que acontece.
    const cancelLabel =
        order.status === 'AWAITING_CUSTOMER_APPROVAL'
            ? t('orders.detail.actions.cancelOrder')
            : awaitingPayment
              ? t('orders.detail.actions.cancelOrderRestock')
              : canCancelPaid
                ? t(
                      storeCharged
                          ? 'orders.detail.actions.cancelOrderRefundOriginal'
                          : 'orders.detail.actions.cancelOrderRefund',
                  )
                : undefined;

    return (
        <div className="grid gap-4">
            <PageHeader
                backHref="/admin/pedidos"
                backLabel={t('orders.detail.backLink')}
                badge={<StatusPill tone={orderStatusTone(order.status)}>{orderStatusLabel(order.status)}</StatusPill>}
                title={`#${order.id.slice(0, 8)}`}
                kicker={
                    order.origin === 'EXTERNAL_LINK'
                        ? t('orders.detail.kickerExternalLink')
                        : order.b2b
                          ? t('orders.detail.kickerB2b')
                          : t('orders.detail.kickerCatalog')
                }
                meta={
                    <>
                        <Link
                            className="font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                            href={customerHref(order.userId, 'pedido', order.id)}
                        >
                            {order.userName}
                        </Link>{' '}
                        · {order.userEmail}
                    </>
                }
                actions={
                    <PageActions
                        actions={[
                            {
                                key: 'cost-sheet',
                                label: t('profit.actions.costSheet'),
                                icon: Calculator,
                                inline: true,
                                onClick: () => setCostSheetOpen(true),
                            },
                            canEditItems && {
                                key: 'edit-items',
                                label: t('orders.detail.actions.editItems'),
                                icon: ListPlus,
                                inline: true,
                                href: `/admin/pedidos/${order.id}/itens`,
                            },
                            canEditDescriptionAndMedia && {
                                key: 'edit-description',
                                label: t('orders.detail.actions.editDescription'),
                                icon: Pencil,
                                onClick: () => setDialog('edit-description'),
                            },
                            canReprice && {
                                key: 'change-price',
                                label: t('orders.detail.actions.changePrice'),
                                icon: Wallet,
                                onClick: () => setDialog('change-price'),
                            },
                            canReprice && {
                                key: 'change-shipping-estimate',
                                label: t('orders.detail.actions.changeShippingEstimate'),
                                icon: Truck,
                                onClick: () => setDialog('change-shipping-estimate'),
                            },
                            canDraft && {
                                key: 'reject',
                                label: t('orders.detail.actions.reject'),
                                icon: XCircle,
                                tone: 'danger',
                                inline: true,
                                onClick: () => setDialog('reject'),
                            },
                            canDraft && {
                                key: 'approve',
                                label: t('orders.detail.actions.approve'),
                                icon: CheckCircle2,
                                // Sem o aval do cliente no valor, o próximo
                                // passo é pedir o aval.
                                tone: priceAuthorized ? 'primary' : 'default',
                                inline: true,
                                disabled: !priceAuthorized,
                                hint: priceAuthorized ? undefined : t('orders.detail.actions.needsCustomerApproval'),
                                onClick: () => setDialog('approve'),
                            },
                            (canDraft || awaitingPayment) &&
                                !priceAuthorized && {
                                    key: 'request-customer-approval',
                                    label: t('orders.detail.actions.requestCustomerApproval'),
                                    icon: Send,
                                    tone: 'primary',
                                    onClick: () => setDialog('request-customer-approval'),
                                },
                            sourcingStep && {
                                key: 'sourcing',
                                label: t(sourcingStep.labelKey),
                                icon: PackageCheck,
                                tone: 'primary',
                                loading: busy === 'sourcing',
                                onClick: () => void advanceSourcing(sourcingStep.status),
                            },
                            order.status === 'IN_WAREHOUSE' && {
                                key: 'mark-ready-to-ship',
                                label: t('orders.detail.actions.markReadyToShip'),
                                icon: PackageCheck,
                                tone: 'primary',
                                loading: busy === 'mark-ready-to-ship',
                                onClick: () => void markReadyToShip(),
                            },
                            order.status === 'REFUND_REQUESTED' &&
                                canConfirmRefund && {
                                    key: 'confirm-refund',
                                    label: t('orders.detail.actions.confirmRefund'),
                                    icon: Wallet,
                                    tone: 'primary',
                                    onClick: () => setDialog('confirm-refund'),
                                },
                            canOverrideStatus && {
                                key: 'override-status',
                                label: t('orders.detail.actions.overrideStatus'),
                                icon: ListRestart,
                                onClick: () => setDialog('override-status'),
                            },
                            sourcingStep && {
                                key: 'fail-sourcing',
                                label: t('orders.detail.actions.failSourcing'),
                                icon: XCircle,
                                tone: 'danger',
                                onClick: () => setDialog('fail-sourcing'),
                            },
                            canKeepDeposit && {
                                key: 'cancel-keeping-deposit',
                                label: t('orders.detail.b2b.keepDeposit'),
                                icon: XCircle,
                                tone: 'danger',
                                disabled: Boolean(retentionBlocked),
                                hint: retentionBlocked,
                                onClick: () => setDialog('cancel-keeping-deposit'),
                            },
                            cancelLabel !== undefined && {
                                key: 'cancel',
                                label: cancelLabel,
                                icon: XCircle,
                                tone: 'danger',
                                onClick: () => setDialog('reject'),
                            },
                        ]}
                    />
                }
            />
            <OrderCostSheetDialog onClose={() => setCostSheetOpen(false)} orderId={costSheetOpen ? order.id : null} />

            <PageNotices
                notices={[
                    Boolean(order.rejectionReason) && {
                        key: 'reason',
                        tone: 'danger',
                        title: t('orders.detail.fields.rejectionReason'),
                        body: order.rejectionReason,
                    },
                    order.status === 'REFUND_REQUESTED' &&
                        !canConfirmRefund && {
                            key: 'refund-superadmin',
                            tone: 'info',
                            title: t('orders.detail.actions.confirmRefundSuperadminOnly'),
                        },
                    Boolean(order.b2b?.balanceOverdue) && {
                        key: 'b2b-overdue',
                        tone: 'warning',
                        title: t('orders.detail.b2b.overdueNotice'),
                        body: order.b2b?.depositRetentionEnabled
                            ? retentionBlocked
                            : t('orders.detail.b2b.overdueRetentionOff'),
                    },
                ]}
            />

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
                <div className="grid min-w-0 gap-5">
                    <SectionCard
                        flush
                        title={t('orders.detail.itemsSection.title')}
                        description={t('orders.detail.itemsSection.summary', {
                            products: order.items.length,
                            units: totalUnits(order.items),
                        })}
                    >
                        <ListRows>
                            {order.items.map((item) => (
                                <li key={item.id}>
                                    <ListRow
                                        className={item.cancelledAt ? 'opacity-70' : ''}
                                        leading={<QuantityBadge quantity={item.quantity} />}
                                        title={
                                            <>
                                                <span className="sr-only">{item.quantity} × </span>
                                                <span className={item.cancelledAt ? 'line-through' : ''}>
                                                    {item.productName}
                                                </span>
                                            </>
                                        }
                                        pill={
                                            item.cancelledAt ? (
                                                <StatusPill tone="danger">
                                                    {t('orders.detail.itemsSection.cancelled')}
                                                </StatusPill>
                                            ) : undefined
                                        }
                                        actions={
                                            canCancelItem && !item.cancelledAt ? (
                                                <Button
                                                    leadingIcon={<XCircle className="h-4 w-4" aria-hidden="true" />}
                                                    onClick={() => setCancelItemId(item.id)}
                                                    size="small"
                                                    variant="ghost"
                                                >
                                                    {t('orders.detail.actions.cancelItem')}
                                                </Button>
                                            ) : undefined
                                        }
                                        value={money(
                                            lineTotalMinor(item.unitAmountMinor, item.quantity),
                                            item.currency,
                                        )}
                                        meta={
                                            <>
                                                {item.storeProductId
                                                    ? t('orders.detail.itemsSection.ownCatalog')
                                                    : item.marketplace}{' '}
                                                ·{' '}
                                                {t('orders.detail.itemsSection.unitPrice', {
                                                    count: item.quantity,
                                                    amount: money(item.unitAmountMinor, item.currency),
                                                })}
                                                {item.size
                                                    ? t('orders.detail.itemsSection.size', { size: item.size })
                                                    : ''}
                                                {item.category ? ` · ${item.category.name}` : ''}
                                                {item.referencePriceCnyMinor
                                                    ? ` · ${t('orders.detail.itemsSection.declaredPrice', {
                                                          amount: money(item.referencePriceCnyMinor, 'CNY'),
                                                      })}`
                                                    : ''}
                                                {item.cancelledAt && (
                                                    <span className="mt-1 block text-origin-700 dark:text-night-coral">
                                                        {t(
                                                            storeCharged
                                                                ? 'orders.detail.itemsSection.refundedOriginal'
                                                                : 'orders.detail.itemsSection.refunded',
                                                            {
                                                                amount: money(
                                                                    item.refundedAmountMinor ?? '0',
                                                                    item.currency,
                                                                ),
                                                            },
                                                        )}
                                                        {item.cancellationReason ? ` · ${item.cancellationReason}` : ''}
                                                    </span>
                                                )}
                                                {item.marketplaceUrl && (
                                                    <a
                                                        className="mt-1 block truncate text-primary dark:text-night-accent"
                                                        href={item.marketplaceUrl}
                                                        rel="noreferrer"
                                                        target="_blank"
                                                    >
                                                        {item.marketplaceUrl}
                                                    </a>
                                                )}
                                                <BoxContents contents={item.boxContents} />
                                            </>
                                        }
                                    />
                                </li>
                            ))}
                        </ListRows>
                    </SectionCard>

                    <OrderOptionalServicesSection order={order} onChanged={load} />

                    {order.adminDescription && (
                        <SectionCard title={t('orders.detail.fields.adminDescription')}>
                            <p className="m-0 text-sm leading-relaxed whitespace-pre-wrap text-ink dark:text-night-text">
                                {order.adminDescription}
                            </p>
                        </SectionCard>
                    )}

                    {canEditDescriptionAndMedia ? (
                        <OrderMediaManager media={order.media} onChanged={load} orderId={order.id} />
                    ) : (
                        <SectionCard title={t('orders.detail.mediaSection.title')}>
                            {order.media.length === 0 ? (
                                <EmptyState title={t('orders.detail.mediaSection.empty')} />
                            ) : (
                                <MediaGrid>
                                    {order.media.map((item) => (
                                        <MediaTile
                                            alt={item.altText ?? ''}
                                            key={item.id}
                                            kind={item.type}
                                            openLabel={t('common.actions.open')}
                                            url={item.url}
                                        />
                                    ))}
                                </MediaGrid>
                            )}
                        </SectionCard>
                    )}

                    <SectionCard
                        description={t('orders.detail.history.description')}
                        icon={<History aria-hidden="true" />}
                        title={t('orders.detail.history.title')}
                    >
                        {order.changeLogs.length === 0 ? (
                            <EmptyState icon={History} title={t('orders.detail.history.empty')} />
                        ) : (
                            <Timeline
                                entries={order.changeLogs.map((log) => ({
                                    id: log.id,
                                    title: orderChangeLogTypeLabel(log.type),
                                    meta: `${formatDate(log.createdAt)} · ${log.createdByAdminId ?? t('orders.detail.history.customerFallback')}`,
                                    body: log.reason,
                                    change:
                                        log.type === 'PRICE_CHANGED' && log.previousValue && log.newValue
                                            ? `${money(String(log.previousValue.totalAmountMinor))} → ${money(String(log.newValue.totalAmountMinor))}`
                                            : log.type === 'SHIPPING_ESTIMATE_CHANGED' &&
                                                log.previousValue &&
                                                log.newValue
                                              ? `${money(String(log.previousValue.shippingEstimateAmountMinor ?? '0'))} → ${money(String(log.newValue.shippingEstimateAmountMinor))}`
                                              : log.type === 'DESCRIPTION_UPDATED' && log.newValue
                                                ? `“${String(log.newValue.adminDescription) || t('orders.detail.history.emptyValue')}”`
                                                : undefined,
                                }))}
                            />
                        )}
                    </SectionCard>

                    <SectionCard
                        description={t('messages.description')}
                        icon={<MessageSquare aria-hidden="true" />}
                        title={t('messages.title')}
                    >
                        <MessageThread endpoint={`/orders/${params.id}/messages`} />
                    </SectionCard>
                </div>

                <div className="grid min-w-0 gap-5">
                    <CustomerCard
                        href={customerHref(order.userId, 'pedido', order.id)}
                        name={order.userName}
                        userId={order.userId}
                    />
                    {!order.b2b && (
                        <BillingCard
                            orderId={order.id}
                            payable={
                                order.status === 'UNPAID' ||
                                order.status === 'AWAITING_CUSTOMER_APPROVAL' ||
                                (order.deposit?.balanceDueMinor ?? '0') !== '0'
                            }
                            subject={`a compra #${order.id.slice(0, 8).toUpperCase()}`}
                            userId={order.userId}
                        />
                    )}
                    {order.b2b && <B2bPaymentCard b2b={order.b2b} currency={order.currency} orderId={order.id} />}
                    {order.deposit && <DepositCard currency={order.currency} deposit={order.deposit} />}
                    {order.charge && <StoreChargeCard charge={order.charge} />}
                    {order.seller && <SellerCard seller={order.seller} />}
                    <SectionCard dense title={t('orders.detail.summarySection')}>
                        <SummaryList
                            rows={[
                                {
                                    label: t('orders.detail.fields.shippingEstimate'),
                                    value: order.shippingEstimateAmountMinor
                                        ? money(order.shippingEstimateAmountMinor, order.currency)
                                        : t('common.dash'),
                                },
                                {
                                    label: t('orders.detail.fields.total'),
                                    value: money(order.totalAmountMinor, order.currency),
                                },
                                {
                                    label: t('orders.detail.fields.optionalServices'),
                                    value: money(order.optionalServicesAmountMinor, order.currency),
                                },
                                ...(order.couponCode
                                    ? [
                                          {
                                              label: t('orders.detail.fields.coupon', { code: order.couponCode }),
                                              value: `−${money(order.discountAmountMinor, order.currency)}`,
                                          },
                                      ]
                                    : []),
                                {
                                    label: t('orders.detail.fields.chargeableTotal'),
                                    value: money(order.chargeableTotalAmountMinor, order.currency),
                                    emphasis: true,
                                },
                                {
                                    label: t('orders.detail.fields.warehouseArrivedAt'),
                                    value: formatDate(order.warehouseArrivedAt),
                                },
                                {
                                    label: t('orders.detail.fields.storageFeeCharged'),
                                    value: money(order.storageFeeChargedMinor, order.currency),
                                },
                                { label: t('orders.detail.fields.createdAt'), value: formatDate(order.createdAt) },
                                { label: t('orders.detail.fields.paidAt'), value: formatDate(order.paidAt) },
                            ]}
                        />
                    </SectionCard>
                </div>
            </div>

            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.approve.confirmLabel')}
                description={t('orders.detail.dialogs.approve.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleApprovalConfirm}
                open={dialog === 'approve'}
                requireTotp={false}
                title={t('orders.detail.dialogs.approve.title')}
            />
            <ActionDialog
                confirmLabel={
                    canCancelPaid
                        ? t(
                              storeCharged
                                  ? 'orders.detail.dialogs.cancelRefundStore.confirmLabel'
                                  : 'orders.detail.dialogs.cancelRefund.confirmLabel',
                          )
                        : t('orders.detail.dialogs.reject.confirmLabel')
                }
                description={
                    canCancelPaid
                        ? storeCharged
                            ? t('orders.detail.dialogs.cancelRefundStore.description')
                            : t('orders.detail.dialogs.cancelRefund.description', {
                                  amount: money(remainingRefundMinor, order.currency),
                              })
                        : t('orders.detail.dialogs.reject.description')
                }
                onCancel={() => setDialog(null)}
                onConfirm={handleApprovalConfirm}
                open={dialog === 'reject'}
                requireReason
                title={
                    canCancelPaid
                        ? t('orders.detail.dialogs.cancelRefund.title')
                        : t('orders.detail.dialogs.reject.title')
                }
                variant="danger"
            />
            {order.b2b && (
                <ActionDialog
                    confirmLabel={t('orders.detail.b2b.keepDepositConfirm')}
                    description={t('orders.detail.b2b.keepDepositDescription', {
                        deposit: money(order.b2b.depositAmountMinor ?? '0', order.currency),
                    })}
                    onCancel={() => setDialog(null)}
                    onConfirm={handleApprovalConfirm}
                    open={dialog === 'cancel-keeping-deposit'}
                    requireReason
                    title={t('orders.detail.b2b.keepDepositTitle')}
                    variant="danger"
                />
            )}
            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.requestCustomerApproval.confirmLabel')}
                description={t('orders.detail.dialogs.requestCustomerApproval.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleApprovalConfirm}
                open={dialog === 'request-customer-approval'}
                requireTotp={false}
                title={t('orders.detail.dialogs.requestCustomerApproval.title')}
            />
            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.overrideStatus.confirmLabel')}
                description={t('orders.detail.dialogs.overrideStatus.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleOverrideStatusConfirm}
                open={dialog === 'override-status'}
                requireReason
                requireTotp={false}
                title={t('orders.detail.dialogs.overrideStatus.title')}
                fields={[
                    {
                        name: 'status',
                        kind: 'select',
                        label: t('orders.detail.dialogs.overrideStatus.statusLabel'),
                        defaultValue: order.status === 'READY_TO_SHIP' ? 'IN_WAREHOUSE' : 'READY_TO_SHIP',
                        options: OVERRIDE_TARGET_STATUSES.filter((status) => status !== order.status).map((status) => ({
                            value: status,
                            label: orderStatusLabel(status),
                        })),
                    },
                    {
                        name: 'notifyCustomer',
                        kind: 'select',
                        label: t('orders.detail.dialogs.overrideStatus.notifyLabel'),
                        hint: t('orders.detail.dialogs.overrideStatus.notifyHint'),
                        defaultValue: 'no',
                        options: [
                            { value: 'no', label: t('orders.detail.dialogs.overrideStatus.notifyNo') },
                            { value: 'yes', label: t('orders.detail.dialogs.overrideStatus.notifyYes') },
                        ],
                    },
                ]}
            />
            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.failSourcing.confirmLabel')}
                description={t('orders.detail.dialogs.failSourcing.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleApprovalConfirm}
                open={dialog === 'fail-sourcing'}
                requireReason
                title={t('orders.detail.dialogs.failSourcing.title')}
                variant="danger"
            />
            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.confirmRefund.confirmLabel')}
                description={t('orders.detail.dialogs.confirmRefund.description')}
                onCancel={() => setDialog(null)}
                onConfirm={handleApprovalConfirm}
                open={dialog === 'confirm-refund'}
                requireReason
                title={t('orders.detail.dialogs.confirmRefund.title')}
            />
            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.editDescription.confirmLabel')}
                description={t('orders.detail.dialogs.editDescription.description')}
                onCancel={() => setDialog(null)}
                open={dialog === 'edit-description'}
                title={t('orders.detail.dialogs.editDescription.title')}
                fields={[
                    {
                        name: 'adminDescription',
                        kind: 'textarea',
                        label: t('orders.detail.dialogs.editDescription.fieldLabel'),
                        placeholder: t('orders.detail.dialogs.editDescription.fieldPlaceholder'),
                        defaultValue: order.adminDescription ?? '',
                        maxLength: 4000,
                    },
                ]}
                onConfirm={(values) =>
                    handleDescriptionConfirm({ reason: values.reason, adminDescription: values.adminDescription ?? '' })
                }
            />
            <OrderAmountDialog
                currency={order.currency}
                confirmLabel={t('orders.detail.dialogs.changePrice.confirmLabel')}
                currentAmountMinor={order.totalAmountMinor}
                description={t('orders.detail.dialogs.changePrice.description')}
                fieldLabel={t('orders.detail.dialogs.changePrice.fieldLabel')}
                fieldName="newTotalAmountMinor"
                onCancel={() => setDialog(null)}
                onConfirm={handlePriceConfirm}
                open={dialog === 'change-price'}
                title={t('orders.detail.dialogs.changePrice.title')}
            />
            <ActionDialog
                confirmLabel={t('orders.detail.dialogs.cancelItemStore.confirmLabel')}
                description={t('orders.detail.dialogs.cancelItemStore.description', {
                    product: itemToCancel?.productName ?? '',
                })}
                onCancel={() => setCancelItemId(undefined)}
                onConfirm={(values) =>
                    handleCancelItemConfirm({ totpCode: values.totpCode, reason: values.reason, newAmountMinor: '0' })
                }
                open={storeCharged && Boolean(itemToCancel)}
                requireReason
                title={t('orders.detail.dialogs.cancelItemStore.title')}
                variant="danger"
            />
            <OrderAmountDialog
                confirmLabel={t('orders.detail.dialogs.cancelItem.confirmLabel')}
                currency={order.currency}
                currentAmountMinor={itemToCancel ? itemRefundShare(order, itemToCancel) : '0'}
                hint={t('orders.detail.dialogs.cancelItem.hint', {
                    amount: money(itemToCancel ? itemRefundShare(order, itemToCancel) : '0', order.currency),
                })}
                description={t('orders.detail.dialogs.cancelItem.description', {
                    product: itemToCancel?.productName ?? '',
                })}
                fieldLabel={t('orders.detail.dialogs.cancelItem.fieldLabel')}
                fieldName="refundAmountMinor"
                onCancel={() => setCancelItemId(undefined)}
                onConfirm={handleCancelItemConfirm}
                open={!storeCharged && Boolean(itemToCancel)}
                requireReason
                title={t('orders.detail.dialogs.cancelItem.title')}
            />
            <OrderAmountDialog
                currency={order.currency}
                confirmLabel={t('orders.detail.dialogs.changeShippingEstimate.confirmLabel')}
                currentAmountMinor={order.shippingEstimateAmountMinor ?? '0'}
                description={t('orders.detail.dialogs.changeShippingEstimate.description')}
                fieldLabel={t('orders.detail.dialogs.changeShippingEstimate.fieldLabel')}
                fieldName="newShippingEstimateAmountMinor"
                onCancel={() => setDialog(null)}
                onConfirm={handleShippingEstimateConfirm}
                open={dialog === 'change-shipping-estimate'}
                requireTotp={false}
                title={t('orders.detail.dialogs.changeShippingEstimate.title')}
            />
        </div>
    );
}
