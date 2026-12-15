'use client';

import { useState, type FormEvent } from 'react';
import { MapPin } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { CopyButton } from '@/components/admin/CopyButton';
import { Button } from '@/components/ui/Button';
import { CurrencyInput } from '@/components/ui/CurrencyInput';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { lineOptions, lineSummary } from '@/services/admin/shipping-modalities';
import { api, ApiError } from '@/services/api';
import { cny, type AdminPackage } from '@/types/api';
import { receivingAddressText, type DispatchLine } from '@/types/shipping-table';

const FORM_ID = 'dispatch-form';

/**
 * Despachar e corrigir o despacho (30/11/2026): a linha vem da cotação e
 * diz modalidade, transportadora, quem entrega e para onde o armazém manda
 * o pacote. Pacote pago sai pela linha paga (02/12/2026): a escolha fica
 * presa nela, e outra linha passa antes por "Trocar linha", que acerta a
 * diferença com o cliente. Sem pagamento, outra linha pede o custo real.
 */
export function DispatchDialog({
    mode,
    pkg,
    lines,
    linesFailed,
    onClose,
    onDone,
}: {
    mode: 'dispatch' | 'correct';
    pkg: AdminPackage;
    lines: readonly DispatchLine[] | undefined;
    linesFailed: boolean;
    onClose: () => void;
    onDone: (updated: AdminPackage) => void;
}) {
    const { t } = useTranslation();
    const [lineId, setLineId] = useState(pkg.freightRateLineId ?? '');
    const [trackingCode, setTrackingCode] = useState(mode === 'correct' ? (pkg.trackingCode ?? '') : '');
    const [cost, setCost] = useState(pkg.freightCostAmountMinor ?? '0');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string>();

    const line = lines?.find((candidate) => candidate.id === lineId);
    // Pacote cotado sem linha (antes de 30/11/2026): escolher a primeira não é trocar.
    const changed = pkg.freightRateLineId !== null && lineId !== '' && lineId !== pkg.freightRateLineId;
    const locked = pkg.paidAt !== null && pkg.freightRateLineId !== null;
    const listed = lineOptions(lines ?? [], pkg, (label) =>
        t('packages.detail.dialogs.shipment.rateLineInactive', { label }),
    ).filter((option) => !locked || option.value === pkg.freightRateLineId);
    // Linha paga excluída da tabela não vem na lista, mas o pacote ainda sai
    // por ela (o backend aceita a linha do próprio pacote).
    const options =
        locked && lines && listed.length === 0 && pkg.freightRateLineId
            ? [
                  {
                      value: pkg.freightRateLineId,
                      label: t('packages.detail.dialogs.shipment.rateLineInactive', {
                          label: [pkg.carrierService, pkg.carrier].filter(Boolean).join(' · ') || '—',
                      }),
                  },
              ]
            : listed;
    // Na correção, o endereço do despacho é o copiado; só uma linha nova mostra o atual.
    const address =
        mode === 'correct' && !changed
            ? (pkg.carrierReceivingAddress ?? line?.receivingAddress)
            : line?.receivingAddress;

    async function submit(event: FormEvent) {
        event.preventDefault();
        setSubmitting(true);
        setError(undefined);
        try {
            const updated = await api<AdminPackage>(`/packages/${pkg.id}/dispatch`, {
                method: mode === 'correct' ? 'PATCH' : 'POST',
                body: JSON.stringify({
                    trackingCode,
                    freightRateLineId: lineId,
                    ...(changed ? { freightCostAmountMinor: cost } : {}),
                }),
            });
            onDone(updated);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
            setSubmitting(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={
                mode === 'correct'
                    ? t('packages.detail.dialogs.correctDispatch.description')
                    : t('packages.detail.dialogs.dispatch.description')
            }
            onClose={onClose}
            open
            size="medium"
            title={
                mode === 'correct'
                    ? t('packages.detail.dialogs.correctDispatch.title')
                    : t('packages.detail.dialogs.dispatch.title')
            }
            footer={
                <>
                    <Button disabled={submitting} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button form={FORM_ID} loading={submitting} type="submit">
                        {mode === 'correct'
                            ? t('packages.detail.dialogs.correctDispatch.confirmLabel')
                            : t('packages.detail.dialogs.dispatch.confirmLabel')}
                    </Button>
                </>
            }
        >
            <form className="grid gap-4" id={FORM_ID} onSubmit={submit}>
                <Select
                    disabled={locked}
                    hint={
                        linesFailed
                            ? t('packages.detail.dialogs.shipment.rateLineError')
                            : locked
                              ? t('packages.detail.dialogs.dispatch.lineLockedHint')
                              : line
                              ? lineSummary(line, (carrier) => t('shippingTable.lines.deliveredBy', { carrier }))
                              : t('packages.detail.dialogs.dispatch.lineHint')
                    }
                    label={t('packages.detail.dialogs.dispatch.line')}
                    onChange={(event) => setLineId(event.target.value)}
                    options={options}
                    placeholderOption={
                        lines ? t('packages.detail.dialogs.shipment.rateLinePlaceholder') : t('common.loading')
                    }
                    required
                    value={lineId}
                />

                {changed && (
                    <CurrencyInput
                        currency="CNY"
                        hint={t('packages.detail.dialogs.dispatch.realCostHint', {
                            quoted: cny(pkg.freightCostAmountMinor ?? '0'),
                        })}
                        label={t('packages.detail.dialogs.dispatch.realCost')}
                        minor={cost}
                        name="freightCostAmountMinor"
                        onMinorChange={setCost}
                        required
                    />
                )}

                {line && (
                    <div className="grid gap-1 rounded-lg bg-background p-3 text-sm dark:bg-night-soft">
                        <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-muted uppercase dark:text-night-muted">
                            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('packages.detail.dialogs.dispatch.sendTo', { carrier: line.carrierName })}
                        </p>
                        {address ? (
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <p className="m-0 min-w-0 break-words whitespace-pre-line text-ink dark:text-night-text">
                                    {receivingAddressText(address)}
                                    {address.notes ? `\n${address.notes}` : ''}
                                </p>
                                <CopyButton iconOnly label={t('carriers.copy')} text={receivingAddressText(address)} />
                            </div>
                        ) : (
                            <p className="m-0 text-amber-800 dark:text-night-warning">
                                {t('packages.detail.dialogs.dispatch.noAddress')}
                            </p>
                        )}
                    </div>
                )}

                <Input
                    label={t('packages.detail.dialogs.dispatch.trackingCode')}
                    maxLength={100}
                    minLength={2}
                    onChange={(event) => setTrackingCode(event.target.value.trim())}
                    placeholder={t('packages.detail.dialogs.dispatch.trackingCodePlaceholder')}
                    required
                    value={trackingCode}
                />

                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
            </form>
        </Modal>
    );
}
