'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Ban, ExternalLink, FileDown, FileText, ReceiptText, RefreshCw, RotateCcw, Send, Truck } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { CopyButton } from '@/components/admin/CopyButton';
import { PageActions, type PageAction } from '@/components/admin/PageActions';
import { SectionCard } from '@/components/admin/SectionCard';
import { packageStatusTone, StatusPill } from '@/components/admin/StatusPill';
import { Timeline } from '@/components/admin/Timeline';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { lineSummary } from '@/services/admin/shipping-modalities';
import { api, ApiError } from '@/services/api';
import { cny, formatDate, money, packageStatusLabel, type AdminPackage } from '@/types/api';
import type { DispatchLine } from '@/types/shipping-table';
import {
    brl,
    carrierMoney,
    carrierName,
    kilograms,
    usd,
    type CarrierRefresh,
    type CarrierShipment,
} from '@/types/carrier';
import { CreateCarrierShipmentDialog } from './CreateCarrierShipmentDialog';

interface CarrierShipmentSectionProps {
    pkg: AdminPackage;
    /** A linha do pacote (cotação e despacho), se ainda está na tabela. */
    line?: DispatchLine;
    /** Ações do pacote que mexem no envio (cotar, despachar, corrigir, medidas). */
    actions?: (PageAction | false | null | undefined)[];
    /** Imposto à Receita: quem pode informar recebe o callback. */
    onImportTax?: () => void;
    /** Declaração do lojista (modo e texto), quando houver. */
    declaration?: ReactNode;
    /** Só a partir do despacho há envio na transportadora para buscar. */
    carrierEnabled: boolean;
    /** Linha escolhida na cotação, para abrir a criação nela. */
    preferredChannelCode?: string;
    /** O despacho e o rastreio mexem no pacote; a página recarrega. */
    onPackageChanged: (updated?: AdminPackage) => void;
    /** Avisa a página se há envio vivo — o despacho manual perde o destaque. */
    onActiveChange?: (hasActive: boolean) => void;
}

type Dialog = 'create' | 'dispatch' | 'cancel' | null;

/** Etapas do envio na linha do tempo do cartão. */
const STAGES = ['quoted', 'paid', 'shipped', 'transit', 'delivered'] as const;
type Stage = (typeof STAGES)[number];

const TRANSIT_STATUSES = ['IN_TRANSIT', 'CUSTOMS', 'OUT_FOR_DELIVERY', 'EXCEPTION'];

/** Em que etapa o pacote está (a atual fica em destaque). */
function currentStage(pkg: AdminPackage): Stage | null {
    if (pkg.status === 'DELIVERED') return 'delivered';
    if (TRANSIT_STATUSES.includes(pkg.status)) return 'transit';
    if (pkg.status === 'SHIPPED') return 'transit';
    if (pkg.status === 'READY_FOR_DISPATCH') return 'shipped';
    if (pkg.status === 'AWAITING_FREIGHT_PAYMENT' || pkg.status === 'AWAITING_FREIGHT_DIFFERENCE') return 'paid';
    if (pkg.status === 'AWAITING_FREIGHT_QUOTE' || pkg.status === 'AWAITING_APPROVAL' || pkg.status === 'DRAFT')
        return 'quoted';
    return null;
}

/**
 * O cartão "Envio" do pacote (30/11/2026). Cabeçalho com o estado e a linha
 * inteira (código, modalidade, transportadora e quem entrega); linha do tempo
 * Cotado → Pago → Enviado → Em trânsito → Entregue; três colunas (Códigos,
 * Volume, Frete — que termina no resultado); o imposto à Receita como
 * pendência; declaração, rastreio e envios cancelados recolhidos. Ações
 * raras vão para "Mais ações".
 */
export function CarrierShipmentSection({
    pkg,
    line,
    actions = [],
    onImportTax,
    declaration,
    carrierEnabled,
    preferredChannelCode,
    onPackageChanged,
    onActiveChange,
}: CarrierShipmentSectionProps) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [loadedShipments, setShipments] = useState<CarrierShipment[]>();
    // Antes do despacho não há envio na transportadora: nem se busca.
    const shipments = carrierEnabled ? loadedShipments : [];
    const [loadError, setLoadError] = useState<string>();
    const [dialog, setDialog] = useState<Dialog>(null);
    const [busy, setBusy] = useState<string>();

    const load = useCallback(() => {
        if (!carrierEnabled) return;
        api<CarrierShipment[]>(`/packages/${pkg.id}/carrier-shipments`)
            .then((loaded) => {
                setShipments(loaded);
                setLoadError(undefined);
            })
            .catch(() => setLoadError(t('carrier.section.loadError')));
    }, [pkg.id, carrierEnabled, t]);

    useEffect(() => {
        load();
    }, [load, pkg.status]);

    const active = shipments?.find((shipment) => shipment.status === 'CREATED');
    const hasActive = Boolean(active);
    const carrier = active ? carrierName(active.provider) : '';
    const isWestlink = active?.provider === 'WESTLINK';
    // A LTSD não tem etiqueta em PDF: a caixa leva o número de rastreio dela.
    const isLtsd = active?.provider === 'LTSD';
    const threeCq = active?.threeCq ?? null;
    // Despacho da 3CQ sem número: refaz lá sem criar pedido novo.
    const canRetryDispatch = active?.provider === '3CQ' && !active.trackingNumber;

    useEffect(() => {
        onActiveChange?.(hasActive);
    }, [hasActive, onActiveChange]);
    const cancelled = shipments?.filter((shipment) => shipment.status === 'CANCELLED') ?? [];
    // Envio pela API só quando a linha do pacote tem API (Westlink ou 3CQ).
    const lineHasApi = Boolean(line?.integration);
    const canCreate = Boolean(shipments) && !active && pkg.status === 'READY_FOR_DISPATCH' && lineHasApi;

    function reportError(err: unknown) {
        notify({
            tone: 'danger',
            title: t('common.errors.actionTitle'),
            description: err instanceof ApiError ? err.message : t('common.errors.generic'),
        });
    }

    function replace(shipment: CarrierShipment) {
        setShipments((current) => [shipment, ...(current ?? []).filter((entry) => entry.id !== shipment.id)]);
    }

    function announce(result: CarrierRefresh, title: string) {
        replace(result.shipment);
        notify({
            tone: result.warnings.length > 0 ? 'warning' : 'success',
            title: result.warnings.length > 0 ? t('carrier.section.warnings') : title,
            description:
                [
                    ...result.warnings,
                    result.packageStatus
                        ? t('carrier.section.packageMoved', { status: packageStatusLabel(result.packageStatus) })
                        : '',
                ]
                    .filter(Boolean)
                    .join(' ') || undefined,
        });
        if (result.packageStatus) onPackageChanged();
    }

    async function refresh(shipment: CarrierShipment) {
        setBusy('refresh');
        try {
            announce(
                await api<CarrierRefresh>(`/carrier-shipments/${shipment.id}/refresh`, { method: 'POST' }),
                t('carrier.section.refreshed'),
            );
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    async function retryDispatch(shipment: CarrierShipment) {
        setBusy('retry');
        try {
            announce(
                await api<CarrierRefresh>(`/carrier-shipments/${shipment.id}/retry`, { method: 'POST' }),
                t('carrier.section.retried'),
            );
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    async function openLabel(shipment: CarrierShipment) {
        // A aba nasce no clique: aberta depois do `await`, o navegador a
        // trataria como pop-up e bloquearia.
        const tab = window.open('', '_blank');
        setBusy('label');
        try {
            const { url } = await api<{ url: string }>(`/carrier-shipments/${shipment.id}/label`);
            if (tab) tab.location.href = url;
            else window.location.assign(url);
            if (!shipment.hasLabel) load();
        } catch (err) {
            tab?.close();
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    async function downloadProof(shipment: CarrierShipment, type: 'SHIPPING' | 'DELIVERY') {
        setBusy(`proof-${type}`);
        try {
            const proof = await api<{ fileName: string; contentBase64: string }>(
                `/carrier-shipments/${shipment.id}/proof?type=${type}`,
            );
            const bytes = Uint8Array.from(atob(proof.contentBase64), (char) => char.charCodeAt(0));
            const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = proof.fileName;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    const dash = t('common.dash');
    const currency = pkg.shippingCurrency ?? 'CNY';
    const billed = active?.billed ?? null;
    const quotedCost =
        pkg.freightCostAmountMinor && BigInt(pkg.freightCostAmountMinor) > BigInt(0)
            ? pkg.freightCostAmountMinor
            : null;
    // Custo real: o faturado em yuan, quando chegou; senão o cotado.
    const cost = billed && billed.currency === 'CNY' ? billed.amountMinor : quotedCost;
    // O que o cliente pagou de fato: depois de uma troca de linha, o total
    // novo pode ser maior (diferença em aberto) ou o excesso já voltou ao saldo.
    const received = pkg.paidAt ? (pkg.freightPaidAmountMinor ?? pkg.totalDueAmountMinor) : null;
    // 3CQ e Anjun: o II + ICMS sai do nosso saldo lá e também é custo do frete.
    const carrierTax = active?.taxCnyMinor ?? threeCq?.taxCnyMinor ?? null;
    const taxCost = carrierTax && BigInt(carrierTax) > BigInt(0) ? carrierTax : null;
    const result =
        received && cost
            ? (BigInt(received) - BigInt(pkg.storageFeeAmountMinor) - BigInt(cost) - BigInt(taxCost ?? 0)).toString()
            : null;

    // Cabeçalho: a linha inteira; sem linha na tabela, o que ficou gravado no pacote.
    const routeText = line
        ? `${line.code} ${line.name} · ${lineSummary(line, (carrier) => t('shippingTable.lines.deliveredBy', { carrier }))}`
        : [pkg.carrierService, pkg.carrier].filter(Boolean).join(' · ') || t('carrier.section.noLine');

    const stage = currentStage(pkg);
    const stageIndex = stage ? STAGES.indexOf(stage) : -1;
    const lastEvent = active?.trackingEvents[0];
    const stageDetail: Record<Stage, string> = {
        quoted: pkg.shippingAmountMinor ? money(pkg.shippingAmountMinor, currency) : t('carrier.section.stage.pending'),
        paid: pkg.paidAt ? formatDate(pkg.paidAt) : t('carrier.section.stage.pending'),
        shipped: pkg.shippedAt ? formatDate(pkg.shippedAt) : t('carrier.section.stage.pending'),
        transit:
            stage === 'transit'
                ? (lastEvent?.statusLabel ??
                  active?.trackingStatusLabel ??
                  (pkg.status === 'SHIPPED' ? t('carrier.section.stage.noEvent') : packageStatusLabel(pkg.status)))
                : stageIndex > 3
                  ? t('carrier.section.stage.done')
                  : dash,
        delivered:
            pkg.deliveredAt && pkg.shippedAt
                ? t('carrier.section.stage.deliveredIn', {
                      date: formatDate(pkg.deliveredAt),
                      days: Math.max(
                          1,
                          Math.round(
                              (new Date(pkg.deliveredAt).getTime() - new Date(pkg.shippedAt).getTime()) / 86_400_000,
                          ),
                      ),
                  })
                : pkg.deliveredAt
                  ? formatDate(pkg.deliveredAt)
                  : dash,
    };

    const canDispatchShipment = Boolean(active) && pkg.status === 'READY_FOR_DISPATCH';
    const cardActions: (PageAction | false | null | undefined)[] = [
        active && {
            key: 'carrier-refresh',
            label: t('carrier.section.refresh'),
            icon: RefreshCw,
            inline: true,
            loading: busy === 'refresh',
            onClick: () => void refresh(active),
        },
        active &&
            !isLtsd && {
                key: 'label',
                label: t('carrier.section.label'),
                icon: FileText,
                inline: true,
                loading: busy === 'label',
                onClick: () => void openLabel(active),
            },
        active &&
            isLtsd &&
            Boolean(active.trackingNumber) && {
                key: 'label',
                label: t('carrier.section.printLabel'),
                icon: FileText,
                inline: true,
                href: `/impressao/etiqueta?pacote=${pkg.id}`,
                newTab: true,
            },
        isWestlink &&
            active &&
            pkg.shippedAt !== null && {
                key: 'proof-shipping',
                label: t('carrier.section.proofShipping'),
                icon: FileDown,
                loading: busy === 'proof-SHIPPING',
                onClick: () => void downloadProof(active, 'SHIPPING'),
            },
        isWestlink &&
            active &&
            pkg.status === 'DELIVERED' && {
                key: 'proof-delivery',
                label: t('carrier.section.proofDelivery'),
                icon: FileDown,
                loading: busy === 'proof-DELIVERY',
                onClick: () => void downloadProof(active, 'DELIVERY'),
            },
        isWestlink &&
            billed && {
                key: 'freight-receipt',
                label: t('carrier.section.freightReceipt'),
                icon: ReceiptText,
                href: `/impressao/frete?pacote=${pkg.id}`,
                newTab: true,
            },
        ...actions,
        canCreate && {
            key: 'carrier-create',
            label: t('carrier.section.createOn', {
                carrier: line?.integration ? carrierName(line.integration) : (line?.carrierName ?? 'Westlink'),
            }),
            icon: Truck,
            tone: 'primary',
            onClick: () => setDialog('create'),
        },
        active &&
            canRetryDispatch && {
                key: 'carrier-retry',
                label: t('carrier.section.retryDispatch'),
                icon: RotateCcw,
                loading: busy === 'retry',
                onClick: () => void retryDispatch(active),
            },
        canDispatchShipment && {
            key: 'carrier-dispatch',
            label: t('carrier.section.dispatch'),
            icon: Send,
            tone: 'primary',
            disabled: !active?.trackingNumber,
            hint: active?.trackingNumber ? undefined : t('carrier.section.waitingNumber', { carrier }),
            onClick: () => setDialog('dispatch'),
        },
        active &&
            pkg.shippedAt === null && {
                key: 'carrier-cancel',
                label: t('carrier.section.cancel'),
                icon: Ban,
                tone: 'danger',
                onClick: () => setDialog('cancel'),
            },
    ];

    // Números: o rastreio do cliente primeiro; os da transportadora só se diferentes.
    const codes: { label: string; value: string; copy?: boolean; href?: string }[] = [
        ...(pkg.trackingCode
            ? [
                  {
                      label: t('packages.detail.fields.trackingCode'),
                      value: pkg.trackingCode,
                      copy: true,
                      href: trackingUrl(pkg.carrier, pkg.trackingCode),
                  },
              ]
            : []),
        ...(isWestlink && active?.waybillNo
            ? [{ label: t('carrier.section.waybill', { carrier }), value: active.waybillNo, copy: true }]
            : []),
        ...(active?.trackingNumber && active.trackingNumber !== pkg.trackingCode
            ? [
                  {
                      label: t('carrier.section.trackingNumber', { carrier }),
                      value: active.trackingNumber,
                      copy: true,
                      href: threeCq?.trackingUrl ?? undefined,
                  },
              ]
            : []),
        ...(threeCq ? [{ label: t('carrier.section.threeCqOrder'), value: threeCq.orderId, copy: true }] : []),
        ...(active && active.customerOrderNo !== pkg.packageCode
            ? [{ label: t('carrier.section.ourNumber'), value: active.customerOrderNo }]
            : []),
    ];

    const measuredKg = active?.warehouseMeasurement?.weightKg ?? null;
    const hasSize = pkg.lengthMillimeters && pkg.widthMillimeters && pkg.heightMillimeters;
    const chargeable = billed?.weightGrams ?? pkg.chargeableWeightGrams;

    // DDP da 3CQ: imposto de importação + ICMS que ela debita do saldo.
    const threeCqTax =
        threeCq && (threeCq.importTaxBrl !== null || threeCq.icmsTaxBrl !== null)
            ? Math.round((Number(threeCq.importTaxBrl ?? 0) + Number(threeCq.icmsTaxBrl ?? 0)) * 100)
            : null;

    const declaredSummary = active
        ? t('carrier.section.declaredSummary', {
              count: active.declared.items.reduce((sum, item) => sum + item.quantity, 0),
              total:
                  active.declared.currency === 'BRL'
                      ? brl(active.declared.totalBrlCents ?? 0)
                      : usd(active.declared.totalUsdCents),
          })
        : null;

    return (
        <>
            <SectionCard
                action={<PageActions actions={cardActions} />}
                bodyClassName="grid gap-5"
                description={routeText}
                icon={<Truck aria-hidden="true" />}
                title={
                    <span className="inline-flex flex-wrap items-center gap-2">
                        {t('packages.detail.shippingSection')}
                        <StatusPill tone={packageStatusTone(pkg.status)}>{packageStatusLabel(pkg.status)}</StatusPill>
                    </span>
                }
            >
                {loadError && (
                    <Alert tone="danger">
                        <p>{loadError}</p>
                    </Alert>
                )}

                {stage && (
                    <ol className="m-0 grid list-none grid-cols-2 overflow-hidden rounded-lg border border-line p-0 sm:grid-cols-5 dark:border-night-line">
                        {STAGES.map((key, index) => {
                            const done = index < stageIndex || (key === 'delivered' && stage === 'delivered');
                            const now = index === stageIndex && key !== 'delivered';
                            return (
                                <li
                                    aria-current={now ? 'step' : undefined}
                                    className={`grid gap-0.5 border-line px-3 py-2 text-xs sm:border-r sm:last:border-r-0 dark:border-night-line ${
                                        now
                                            ? 'bg-brand-50 text-brand-800 dark:bg-night-brand dark:text-night-text'
                                            : done
                                              ? 'bg-background text-muted dark:bg-night-soft dark:text-night-muted'
                                              : 'text-subtle dark:text-night-subtle'
                                    }`}
                                    key={key}
                                >
                                    <span
                                        className={`text-sm font-semibold ${done || now ? 'text-ink dark:text-night-text' : ''}`}
                                    >
                                        {t(`carrier.section.stage.${key}`)}
                                    </span>
                                    <span className="min-w-0 truncate">{stageDetail[key]}</span>
                                </li>
                            );
                        })}
                    </ol>
                )}

                <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-x-8 gap-y-5">
                    <Column title={t('carrier.section.codesBlock')}>
                        {codes.length === 0 ? (
                            <p className="m-0 text-sm text-muted dark:text-night-muted">
                                {t('carrier.section.noCodes')}
                            </p>
                        ) : (
                            codes.map((code) => (
                                <div
                                    className="grid gap-0.5 border-b border-line pb-1.5 text-sm dark:border-night-line"
                                    key={code.label}
                                >
                                    <span className="text-muted dark:text-night-muted">{code.label}</span>
                                    <span className="flex min-w-0 items-center gap-0.5">
                                        <span className="mm-data min-w-0 font-semibold break-all text-ink dark:text-night-text">
                                            {code.value}
                                        </span>
                                        {code.copy && (
                                            <CopyButton iconOnly label={t('carriers.copy')} text={code.value} />
                                        )}
                                        {code.href && (
                                            <ButtonLink
                                                aria-label={t('carrier.section.openTracking')}
                                                className="-my-1"
                                                href={code.href}
                                                iconOnly
                                                rel="noopener noreferrer"
                                                size="small"
                                                target="_blank"
                                                title={t('carrier.section.openTracking')}
                                                variant="ghost"
                                            >
                                                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                            </ButtonLink>
                                        )}
                                    </span>
                                </div>
                            ))
                        )}
                    </Column>

                    <Column title={t('carrier.section.volumeBlock')}>
                        <Pair label={t('packages.detail.fields.weight')}>
                            {pkg.weightGrams ? kilograms(pkg.weightGrams) : dash}
                        </Pair>
                        <Pair label={t('packages.detail.fields.dimensions')}>
                            {hasSize
                                ? `${Number(pkg.lengthMillimeters) / 10} × ${Number(pkg.widthMillimeters) / 10} × ${Number(pkg.heightMillimeters) / 10} cm`
                                : dash}
                        </Pair>
                        <Pair
                            label={
                                billed?.weightGrams
                                    ? t('carrier.section.billedWeight')
                                    : t('carrier.section.chargeableWeight')
                            }
                        >
                            {chargeable ? kilograms(chargeable) : t('carrier.section.billedWeightPending')}
                        </Pair>
                        {measuredKg && Math.round(measuredKg * 1000) !== billed?.weightGrams && (
                            <Pair label={t('carrier.section.measured')}>
                                {kilograms(Math.round(measuredKg * 1000))}
                            </Pair>
                        )}
                    </Column>

                    <Column title={t('carrier.section.freightBlock')}>
                        <Pair label={t('packages.detail.fields.shipping')}>
                            {pkg.shippingAmountMinor ? money(pkg.shippingAmountMinor, currency) : dash}
                        </Pair>
                        {BigInt(pkg.storageFeeAmountMinor) > BigInt(0) && (
                            <Pair label={t('packages.detail.fields.storageFee')}>
                                {money(pkg.storageFeeAmountMinor, currency)}
                            </Pair>
                        )}
                        {pkg.couponCode && (
                            <Pair label={t('packages.detail.fields.coupon', { code: pkg.couponCode })}>
                                −{money(pkg.discountAmountMinor, currency)}
                            </Pair>
                        )}
                        {pkg.carrierTaxAmountMinor && (
                            <Pair
                                label={t('carrier.section.carrierTaxCharged', {
                                    importTax: brlText(pkg.carrierTax?.importTaxBrl),
                                    icms: brlText(pkg.carrierTax?.icmsTaxBrl),
                                })}
                            >
                                {money(pkg.carrierTaxAmountMinor, currency)}
                            </Pair>
                        )}
                        {pkg.carrierTaxReservation && (
                            <Pair
                                label={t('carrier.section.reservation', {
                                    provider: pkg.carrierTaxReservation.provider,
                                })}
                            >
                                <span className="mm-data text-xs">
                                    {t(`carrier.section.reservationStatus.${pkg.carrierTaxReservation.status}`, {
                                        number: pkg.carrierTaxReservation.externalId,
                                        reason: pkg.carrierTaxReservation.releaseReason ?? dash,
                                    })}
                                </span>
                            </Pair>
                        )}
                        <Pair
                            label={
                                pkg.paidAt
                                    ? t('carrier.section.received', { date: formatDate(pkg.paidAt) })
                                    : t('packages.detail.fields.totalDue')
                            }
                        >
                            {pkg.paidAt && received
                                ? money(received, currency)
                                : pkg.totalDueAmountMinor
                                  ? money(pkg.totalDueAmountMinor, currency)
                                  : dash}
                        </Pair>
                        {pkg.freightDifferenceDueMinor && (
                            <Pair label={t('packages.detail.fields.freightDifferenceDue')}>
                                <span className="text-amber-800 dark:text-night-warning">
                                    {money(pkg.freightDifferenceDueMinor, currency)}
                                </span>
                            </Pair>
                        )}
                        {cost && (
                            <Pair
                                label={
                                    billed && billed.currency === 'CNY'
                                        ? t('carrier.section.costBilled')
                                        : active
                                          ? t('carrier.section.costNotBilled')
                                          : t('carrier.section.quotedCost')
                                }
                            >
                                −{cny(cost)}
                            </Pair>
                        )}
                        {active?.quoted?.originalAmount && (
                            <Pair label={t('carrier.section.quotedBy', { carrier })}>
                                {t('carrier.section.quotedValue', {
                                    original: carrierMoney(
                                        Math.round(Number(active.quoted.originalAmount) * 100),
                                        active.quoted.originalCurrency ?? 'USD',
                                    ),
                                    converted: cny(active.quoted.amountMinor),
                                    rate: Number(active.quoted.exchangeRate ?? 0).toFixed(4),
                                })}
                            </Pair>
                        )}
                        {taxCost && <Pair label={t('carrier.section.carrierTaxCost', { carrier })}>−{cny(taxCost)}</Pair>}
                        {billed && billed.currency !== 'CNY' && (
                            <Pair label={t('carrier.section.billed', { carrier })}>
                                {carrierMoney(billed.amountMinor, billed.currency)}
                            </Pair>
                        )}
                        {result && (
                            <Pair label={t('carrier.section.result')} strong>
                                <span
                                    className={
                                        BigInt(result) < BigInt(0)
                                            ? 'text-origin-700 dark:text-night-coral'
                                            : 'text-jade-700 dark:text-night-text'
                                    }
                                >
                                    {BigInt(result) < BigInt(0) ? `−${cny(result.slice(1))}` : cny(result)}
                                </span>
                            </Pair>
                        )}
                    </Column>
                </div>

                {pkg.shippedAt && pkg.destination.countryCode === 'BR' && line?.taxMode === 'INCLUDED' && (
                    <p className="m-0 rounded-lg bg-background px-3 py-2 text-sm text-ink dark:bg-night-soft dark:text-night-text">
                        <span className="font-semibold">{t('packages.detail.fields.importTax')}</span>{' '}
                        {t('carrier.section.importTaxIncluded')}
                    </p>
                )}

                {pkg.shippedAt && pkg.destination.countryCode === 'BR' && line?.taxMode !== 'INCLUDED' && (
                    <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${
                            pkg.importTaxAmountMinor === null
                                ? 'bg-amber-50 text-amber-800 dark:bg-night-warning-surface dark:text-night-warning'
                                : 'bg-background text-ink dark:bg-night-soft dark:text-night-text'
                        }`}
                    >
                        <span>
                            <span className="font-semibold">{t('packages.detail.fields.importTax')}</span>{' '}
                            {pkg.importTaxAmountMinor === null
                                ? t('packages.detail.fields.importTaxUnknown')
                                : pkg.importTaxAmountMinor === '0'
                                  ? t('packages.detail.fields.importTaxNone')
                                  : money(pkg.importTaxAmountMinor, 'BRL')}
                        </span>
                        {onImportTax && (
                            <Button onClick={onImportTax} size="small" variant="secondary">
                                {pkg.importTaxAmountMinor === null
                                    ? t('carrier.section.importTaxInform')
                                    : t('carrier.section.importTaxEdit')}
                            </Button>
                        )}
                    </div>
                )}

                {threeCqTax !== null && (
                    <div className="rounded-lg bg-background px-3 py-2 text-sm text-ink dark:bg-night-soft dark:text-night-text">
                        <span className="font-semibold">{t('carrier.section.threeCqTax')}</span>{' '}
                        {t('carrier.section.threeCqTaxValue', {
                            total: brl(threeCqTax),
                            importTax: brl(Math.round(Number(threeCq?.importTaxBrl ?? 0) * 100)),
                            icms: brl(Math.round(Number(threeCq?.icmsTaxBrl ?? 0) * 100)),
                        })}
                    </div>
                )}
                {threeCq?.exception && (
                    <Alert tone="warning" title={t('carrier.section.threeCqException')}>
                        <p>{threeCq.exception}</p>
                        {active && <p>{t('carrier.section.threeCqExceptionHint')}</p>}
                    </Alert>
                )}
                {active && threeCq?.awaitingPayment && (
                    <Alert tone="warning" title={t('carrier.section.threeCqAwaitingPayment')}>
                        <p>{t('carrier.section.threeCqAwaitingPaymentHint')}</p>
                    </Alert>
                )}

                {(declaration || active) && (
                    <Fold summary={declaredSummary ?? undefined} title={t('carrier.section.declarationBlock')}>
                        <div className="grid gap-3">
                            {declaration}
                            {active && <DeclaredItems declared={active.declared} />}
                        </div>
                    </Fold>
                )}

                {active && <TrackingEvents shipment={active} />}

                {cancelled.length > 0 && (
                    <Fold title={t('carrier.section.cancelled', { count: cancelled.length })}>
                        <ul className="m-0 grid list-none gap-1 p-0 text-xs text-muted dark:text-night-muted">
                            {cancelled.map((shipment) => (
                                <li key={shipment.id}>
                                    <span className="mm-data">{shipment.customerOrderNo}</span> · {shipment.channelCode}{' '}
                                    · {t('carrier.section.cancelledAt', { date: formatDate(shipment.cancelledAt) })}
                                </li>
                            ))}
                        </ul>
                    </Fold>
                )}
            </SectionCard>

            {dialog === 'create' && (
                <CreateCarrierShipmentDialog
                    initialChannelCode={preferredChannelCode ?? (lineHasApi ? line?.code : undefined)}
                    onClose={() => setDialog(null)}
                    onCreated={(created) => {
                        setDialog(null);
                        announce(
                            created,
                            t('carrier.section.createdToast', { carrier: carrierName(created.shipment.provider) }),
                        );
                    }}
                    onPackageChanged={onPackageChanged}
                    packageId={pkg.id}
                />
            )}

            <ActionDialog
                confirmLabel={t('carrier.dialogs.dispatch.confirm')}
                description={t('carrier.dialogs.dispatch.description', {
                    code: active?.trackingNumber ?? t('common.dash'),
                    carrier,
                    lastMile: active?.lastMileCarrier ?? line?.deliveryCarrier ?? 'Correios',
                })}
                onCancel={() => setDialog(null)}
                onConfirm={async () => {
                    if (!active) return;
                    const updated = await api<AdminPackage>(`/carrier-shipments/${active.id}/dispatch`, {
                        method: 'POST',
                        body: JSON.stringify({}),
                    });
                    setDialog(null);
                    notify({ tone: 'success', title: t('carrier.section.dispatchedToast', { carrier }) });
                    onPackageChanged(updated);
                }}
                open={dialog === 'dispatch'}
                requireTotp={false}
                title={t('carrier.dialogs.dispatch.title', { carrier })}
            />
            <ActionDialog
                confirmLabel={t('carrier.dialogs.cancel.confirm')}
                description={t('carrier.dialogs.cancel.description', { carrier })}
                onCancel={() => setDialog(null)}
                onConfirm={async (values) => {
                    if (!active) return;
                    const updated = await api<CarrierShipment>(`/carrier-shipments/${active.id}/cancel`, {
                        method: 'POST',
                        body: JSON.stringify({ totpCode: values.totpCode }),
                    });
                    setDialog(null);
                    replace(updated);
                    notify({ tone: 'success', title: t('carrier.section.cancelledToast', { carrier }) });
                }}
                open={dialog === 'cancel'}
                title={t('carrier.dialogs.cancel.title', { carrier })}
                variant="danger"
            />
        </>
    );
}

/** Link de rastreio público, quando a empresa que entrega tem um conhecido. */
function trackingUrl(carrier: string | null, code: string): string | undefined {
    const name = (carrier ?? '').toLowerCase();
    if (name.includes('correios'))
        return `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(code)}`;
    return `https://t.17track.net/pt#nums=${encodeURIComponent(code)}`;
}

function Column({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="grid min-w-0 content-start gap-1.5">
            <BlockTitle className="mb-1 border-b-2 border-line pb-1.5 dark:border-night-line">{title}</BlockTitle>
            {children}
        </div>
    );
}

/** Rótulo à esquerda, valor à direita, linha fina embaixo. */
function Pair({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
    return (
        <div
            className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pb-1.5 text-sm ${
                strong ? 'font-semibold' : 'border-b border-line dark:border-night-line'
            }`}
        >
            <span className="text-muted dark:text-night-muted">{label}</span>
            <span className="mm-data text-right text-ink dark:text-night-text">{children}</span>
        </div>
    );
}

/** Bloco recolhido: o título e um resumo à vista, o conteúdo ao abrir. */
function Fold({ title, summary, children }: { title: string; summary?: string; children: ReactNode }) {
    return (
        <details className="group border-t border-line pt-3 dark:border-night-line">
            <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2">
                <span className="text-muted transition group-open:rotate-90 dark:text-night-muted" aria-hidden="true">
                    ›
                </span>
                <BlockTitle className="inline">{title}</BlockTitle>
                {summary && <span className="text-xs text-muted dark:text-night-muted">{summary}</span>}
            </summary>
            <div className="mt-3">{children}</div>
        </details>
    );
}

/**
 * Título de bloco (Códigos, Volume, Frete, Declaração, Rastreio): forte e em
 * cor de texto, para não se confundir com os rótulos das linhas.
 */
function BlockTitle({ children, className = 'mb-1' }: { children: ReactNode; className?: string }) {
    return <h3 className={`m-0 text-sm font-bold text-ink dark:text-night-text ${className}`}>{children}</h3>;
}

/** Recolhido: a lista cresce a cada consulta. O resumo diz o último evento. */
function TrackingEvents({ shipment }: { shipment: CarrierShipment }) {
    const { t } = useTranslation();
    const last = shipment.trackingEvents[0];
    const summary = [
        last ? `${last.statusLabel ?? last.status ?? last.content} · ${last.time}` : t('carrier.section.noEvents'),
        shipment.trackingSyncedAt ? t('carrier.section.syncedAt', { date: formatDate(shipment.trackingSyncedAt) }) : '',
    ]
        .filter(Boolean)
        .join(' · ');
    return (
        <Fold summary={summary} title={t('carrier.section.events')}>
            {shipment.trackingEvents.length === 0 ? (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('carrier.section.noEvents')}</p>
            ) : (
                <Timeline
                    entries={shipment.trackingEvents.map((event, index) => ({
                        id: `${event.time}-${index}`,
                        title: event.statusLabel ?? event.status ?? event.content,
                        meta: [event.time, event.timeZone, event.fromLastMile ? t('carrier.section.lastMileEvent') : '']
                            .filter(Boolean)
                            .join(' · '),
                        body: [event.content, event.location].filter(Boolean).join(' — '),
                    }))}
                />
            )}
        </Fold>
    );
}

/**
 * O que foi declarado à transportadora na criação do envio, como ficou gravado nele
 * (não o cadastro atual do produto): é o que a alfândega recebeu.
 */
function DeclaredItems({ declared }: { declared: CarrierShipment['declared'] }) {
    const { t } = useTranslation();
    const parcel = declared.parcel;
    const cell = 'border-t border-line px-2 py-1.5 align-top dark:border-night-line';
    const inBrl = declared.currency === 'BRL';
    const unit = (item: CarrierShipment['declared']['items'][number]) =>
        inBrl ? (item.unitDeclaredBrlCents ?? 0) : item.unitDeclaredUsdCents;
    const declaredMoney = inBrl ? brl : usd;

    return (
        <div>
            <p className="m-0 mb-2 text-xs text-muted dark:text-night-muted">
                {t('carrier.section.declaredHint', { currency: declared.currency })}
            </p>
            <div className="mm-scroll-x">
                <table className="w-full min-w-[34rem] border-collapse text-sm text-ink dark:text-night-text">
                    <thead>
                        <tr className="text-left text-xs text-muted dark:text-night-muted">
                            <th className="px-2 py-1.5 font-semibold">{t('carrier.section.declaredItem')}</th>
                            <th className="px-2 py-1.5 font-semibold">HS</th>
                            <th className="px-2 py-1.5 text-right font-semibold">
                                {t('carrier.section.declaredQuantity')}
                            </th>
                            <th className="px-2 py-1.5 text-right font-semibold">
                                {t('carrier.section.declaredUnit')}
                            </th>
                            <th className="px-2 py-1.5 text-right font-semibold">
                                {t('carrier.section.declaredSubtotal')}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {declared.items.map((item, index) => (
                            <tr key={`${item.englishName}-${index}`}>
                                <td className={cell}>
                                    <span className="block">{item.englishName}</span>
                                    <span className="block text-xs text-muted dark:text-night-muted">
                                        {item.chineseName}
                                    </span>
                                </td>
                                <td className={`${cell} mm-data`}>{item.hsCode ?? t('common.dash')}</td>
                                <td className={`${cell} mm-data text-right`}>{item.quantity}</td>
                                <td className={`${cell} mm-data text-right whitespace-nowrap`}>
                                    {declaredMoney(unit(item))}
                                </td>
                                <td className={`${cell} mm-data text-right whitespace-nowrap`}>
                                    {declaredMoney(unit(item) * item.quantity)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="font-semibold">
                            <td className={cell} colSpan={4}>
                                {t('carrier.section.declaredTotalLabel')}
                            </td>
                            <td className={`${cell} mm-data text-right whitespace-nowrap`}>
                                {declaredMoney(inBrl ? (declared.totalBrlCents ?? 0) : declared.totalUsdCents)}
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            {parcel && (
                <p className="m-0 mt-2 text-xs text-muted dark:text-night-muted">
                    {t('carrier.section.declaredParcel', {
                        weight: kilograms(parcel.weightGrams),
                        size: `${parcel.lengthMillimeters / 10} × ${parcel.widthMillimeters / 10} × ${parcel.heightMillimeters / 10} cm`,
                    })}
                </p>
            )}
        </div>
    );
}

/** "18.00" → "18,00" (o imposto vem em reais, texto decimal). */
function brlText(value: string | null | undefined): string {
    return value ? Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
}
