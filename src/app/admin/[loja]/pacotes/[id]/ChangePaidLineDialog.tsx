'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/admin/Alert';
import { useTotpEnrollmentGate } from '@/components/admin/ActionDialog';
import { TotpEnrollmentDialog } from '@/components/admin/TotpEnrollmentDialog';
import { Button } from '@/components/ui/Button';
import { CurrencyInput } from '@/components/ui/CurrencyInput';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { lineOptions, lineSummary } from '@/services/admin/shipping-modalities';
import { api, ApiError } from '@/services/api';
import { cny, type AdminPackage } from '@/types/api';
import type { DispatchLine, ShippingSimulation } from '@/types/shipping-table';
import { FreightCarrierPanel } from './FreightCarrierPanel';
import type { CarrierTaxBasis } from '@/types/carrier';

const FORM_ID = 'change-paid-line-form';

/** O mesmo arredondamento do backend (`applyFreightMarkup`): para cima. */
function withMarkup(costMinor: bigint, basisPoints: number): bigint {
    const total = costMinor * BigInt(10_000 + basisPoints);
    return (total + BigInt(9_999)) / BigInt(10_000);
}

/**
 * Trocar a linha de um pacote com frete pago (02/12/2026). O custo vem da
 * tabela da linha nova (editável) e o cliente paga esse custo com a mesma
 * margem do pacote. O diálogo mostra a diferença antes de salvar: menor volta
 * ao saldo, maior fica para o cliente pagar antes do despacho. Mexe no
 * dinheiro do cliente: TOTP e motivo.
 */
export function ChangePaidLineDialog({
    pkg,
    lines,
    onClose,
    onDone,
}: {
    pkg: AdminPackage;
    lines: readonly DispatchLine[] | undefined;
    onClose: () => void;
    onDone: (updated: AdminPackage) => void;
}) {
    const needsEnrollment = useTotpEnrollmentGate(true, true);
    if (needsEnrollment) return <TotpEnrollmentDialog onCancel={onClose} onEnrolled={() => undefined} open />;
    return <ChangePaidLineForm lines={lines} onClose={onClose} onDone={onDone} pkg={pkg} />;
}

function ChangePaidLineForm({
    pkg,
    lines,
    onClose,
    onDone,
}: {
    pkg: AdminPackage;
    lines: readonly DispatchLine[] | undefined;
    onClose: () => void;
    onDone: (updated: AdminPackage) => void;
}) {
    const { t } = useTranslation();
    const [lineId, setLineId] = useState('');
    const [cost, setCost] = useState('0');
    const [tableNote, setTableNote] = useState<string>();
    // Custo digitado à mão não é trocado pela tabela até a linha mudar.
    const manualCost = useRef(false);
    // A API cotou a linha: a tabela não sobrescreve mais o custo.
    const apiCost = useRef(false);
    const [tableAmount, setTableAmount] = useState<string | null>(null);
    const [blocking, setBlocking] = useState<string | null>(null);
    // Base do imposto da Anjun: a planilha até a equipe escolher outra.
    const [taxBasis, setTaxBasis] = useState<CarrierTaxBasis>('TABLE');
    // Imposto estimado da linha nova (3CQ): entra no total, como no backend.
    const [taxEstimate, setTaxEstimate] = useState<string | null>(null);
    const handleApiCost = useCallback((amountMinor: string) => {
        if (manualCost.current) return;
        apiCost.current = true;
        setCost(amountMinor);
    }, []);
    const handleUseCost = useCallback((amountMinor: string) => {
        manualCost.current = true;
        setCost(amountMinor);
    }, []);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string>();

    const line = lines?.find((candidate) => candidate.id === lineId);
    const options = lineOptions(lines ?? [], pkg, (label) =>
        t('packages.detail.dialogs.shipment.rateLineInactive', { label }),
    ).filter((option) => option.value !== pkg.freightRateLineId);

    // Custo da tabela da linha nova, com o peso e as medidas do pacote.
    useEffect(() => {
        if (!lineId || !pkg.weightGrams || !pkg.lengthMillimeters || !pkg.widthMillimeters || !pkg.heightMillimeters)
            return;
        let current = true;
        api<ShippingSimulation>('/shipping-table/simulate', {
            method: 'POST',
            body: JSON.stringify({
                weightGrams: pkg.weightGrams,
                lengthMillimeters: pkg.lengthMillimeters,
                widthMillimeters: pkg.widthMillimeters,
                heightMillimeters: pkg.heightMillimeters,
                cargoType: 'GENERAL',
                destinationCountry: pkg.destination.countryCode || 'BR',
            }),
        })
            .then((simulation) => {
                if (!current) return;
                const simulated = simulation.lines.find((candidate) => candidate.lineId === lineId);
                setTableAmount(
                    simulated?.quote && simulated.quote.estimatedFromSamples === null
                        ? simulated.quote.amountMinor
                        : null,
                );
                if (simulated?.quote && simulated.quote.estimatedFromSamples === null) {
                    if (!manualCost.current && !apiCost.current) setCost(simulated.quote.amountMinor);
                    setTableNote(t('packages.detail.dialogs.shipment.tablePriced'));
                } else if (simulated?.quote)
                    setTableNote(
                        t('packages.detail.dialogs.shipment.tableLearned', {
                            amount: cny(simulated.quote.amountMinor),
                        }),
                    );
                else if (simulated?.onRequest) setTableNote(t('packages.detail.dialogs.shipment.tableOnRequest'));
                else
                    setTableNote(
                        t('packages.detail.dialogs.shipment.tableRejected', { reason: simulated?.rejection ?? '' }),
                    );
            })
            .catch(() => current && setTableNote(t('packages.detail.dialogs.shipment.tableFailed')));
        return () => {
            current = false;
        };
    }, [lineId, pkg, t]);

    // Prévia da diferença: a mesma conta do backend, sem o imposto da 3CQ
    // (só sai ao salvar, quando o pedido é reservado lá).
    const paid = BigInt(pkg.freightPaidAmountMinor ?? pkg.totalDueAmountMinor ?? '0');
    const shipping = withMarkup(BigInt(cost || '0'), pkg.freightMarkupBasisPoints ?? 0);
    const gross = shipping + BigInt(pkg.storageFeeAmountMinor);
    const discount = BigInt(pkg.discountAmountMinor);
    const withFreightTax = line?.taxMode === 'WITH_FREIGHT';
    const total =
        (discount >= gross ? BigInt(0) : gross - discount) +
        (withFreightTax && taxEstimate ? BigInt(taxEstimate) : BigInt(0));
    const difference = total - paid;

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setSubmitting(true);
        setError(undefined);
        try {
            const updated = await api<AdminPackage>(`/packages/${pkg.id}/freight-line`, {
                method: 'POST',
                body: JSON.stringify({
                    totpCode: String(data.get('totpCode') ?? ''),
                    reason: String(data.get('reason') ?? '').trim(),
                    freightRateLineId: lineId,
                    ...(line?.integration === 'ANJUN' ? { carrierTaxBasis: taxBasis } : {}),
                    freightCostAmountMinor: cost,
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
            description={t('packages.detail.dialogs.changeLine.description')}
            onClose={onClose}
            open
            size="medium"
            title={t('packages.detail.dialogs.changeLine.title')}
            footer={
                <>
                    <Button disabled={submitting} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button disabled={!lineId || blocking !== null} form={FORM_ID} loading={submitting} type="submit">
                        {t('packages.detail.dialogs.changeLine.confirmLabel')}
                    </Button>
                </>
            }
        >
            <form className="grid gap-4" id={FORM_ID} onSubmit={submit}>
                <Select
                    hint={
                        line
                            ? lineSummary(line, (carrier) => t('shippingTable.lines.deliveredBy', { carrier }))
                            : t('packages.detail.dialogs.dispatch.lineHint')
                    }
                    label={t('packages.detail.dialogs.changeLine.line')}
                    onChange={(event) => {
                        setLineId(event.target.value);
                        manualCost.current = false;
                        apiCost.current = false;
                        setTableAmount(null);
                        setTableNote(undefined);
                    }}
                    options={options}
                    placeholderOption={
                        lines ? t('packages.detail.dialogs.shipment.rateLinePlaceholder') : t('common.loading')
                    }
                    required
                    value={lineId}
                />
                {line && (
                    <FreightCarrierPanel
                        cost={cost}
                        key={line.id}
                        line={line}
                        onApiCost={handleApiCost}
                        onBlockingChange={setBlocking}
                        onTaxBasisChange={setTaxBasis}
                        taxBasis={taxBasis}
                        onTaxEstimate={setTaxEstimate}
                        onUseCost={handleUseCost}
                        packageId={pkg.id}
                        parcel={
                            pkg.weightGrams && pkg.lengthMillimeters && pkg.widthMillimeters && pkg.heightMillimeters
                                ? {
                                      weightGrams: pkg.weightGrams,
                                      lengthMillimeters: pkg.lengthMillimeters,
                                      widthMillimeters: pkg.widthMillimeters,
                                      heightMillimeters: pkg.heightMillimeters,
                                  }
                                : null
                        }
                        tableAmountMinor={tableAmount}
                    />
                )}
                <CurrencyInput
                    currency="CNY"
                    hint={tableNote ?? t('packages.detail.dialogs.changeLine.costHint')}
                    label={t('packages.detail.dialogs.changeLine.cost')}
                    minor={cost}
                    name="freightCostAmountMinor"
                    onMinorChange={(minor) => {
                        manualCost.current = true;
                        setCost(minor);
                    }}
                    required
                />

                {lineId && (
                    <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg bg-background p-3 text-sm dark:bg-night-soft">
                        <dt className="text-muted dark:text-night-muted">
                            {t('packages.detail.dialogs.changeLine.paid')}
                        </dt>
                        <dd className="m-0 text-right tabular-nums">{cny(paid.toString())}</dd>
                        <dt className="text-muted dark:text-night-muted">
                            {t('packages.detail.dialogs.changeLine.newTotal')}
                        </dt>
                        <dd className="m-0 text-right tabular-nums">{cny(total.toString())}</dd>
                        <dt className="font-semibold">
                            {difference > BigInt(0)
                                ? t('packages.detail.dialogs.changeLine.differenceDue')
                                : difference < BigInt(0)
                                  ? t('packages.detail.dialogs.changeLine.differenceCredit')
                                  : t('packages.detail.dialogs.changeLine.differenceNone')}
                        </dt>
                        <dd className="m-0 text-right font-semibold tabular-nums">
                            {cny((difference < BigInt(0) ? -difference : difference).toString())}
                        </dd>
                    </dl>
                )}
                {withFreightTax && (
                    <Alert tone="info">
                        <p>
                            {t(
                                line?.integration === 'ANJUN'
                                    ? 'packages.detail.dialogs.changeLine.withFreightTaxAnjun'
                                    : 'packages.detail.dialogs.changeLine.withFreightTax',
                            )}
                        </p>
                    </Alert>
                )}

                <Textarea
                    label={t('packages.detail.dialogs.changeLine.reason')}
                    maxLength={2000}
                    minLength={5}
                    name="reason"
                    placeholder={t('packages.detail.dialogs.changeLine.reasonPlaceholder')}
                    required
                    rows={2}
                />
                <Input
                    autoComplete="one-time-code"
                    className="font-mono tracking-[0.3em]"
                    inputMode="numeric"
                    label={t('common.fields.totpCode')}
                    maxLength={6}
                    minLength={6}
                    name="totpCode"
                    pattern="\d{6}"
                    placeholder="000000"
                    required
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
