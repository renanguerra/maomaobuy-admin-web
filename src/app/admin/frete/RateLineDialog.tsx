'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Alert } from '@/components/admin/Alert';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { CARRIER_CARGO_TYPES, type CarrierCargoType } from '@/types/carrier';
import {
    DELIVERY_CARRIERS,
    INTEGRATION_LABELS,
    TAX_MODES,
    TRACKING_LEVELS,
    type RatePricing,
    type ShippingRateLine,
    type ShippingTable,
    type TaxMode,
    type TrackingLevel,
} from '@/types/shipping-table';
import { emptyPricing, PricingEditor } from './PricingEditor';

/** Valores já preenchidos ao cadastrar (linha da conta Westlink, "+ Linha" de uma modalidade). */
export interface RateLinePreset {
    integration?: 'WESTLINK' | '3CQ';
    code?: string;
    originalName?: string;
    modalityId?: string;
    supplierId?: string;
}

/** Campos numéricos como texto: o formulário aceita vazio. */
interface FormState {
    modalityId: string;
    supplierId: string;
    deliveryCarrier: string;
    code: string;
    name: string;
    originalName: string;
    destinationCountry: string;
    cargoTypes: CarrierCargoType[];
    taxMode: TaxMode;
    trackingLevel: TrackingLevel;
    minWeightGrams: string;
    maxWeightGrams: string;
    roundingGrams: string;
    volumetricDivisor: string;
    volumetricFromGrams: string;
    maxSumCm: string;
    maxSideCm: string;
    minLengthCm: string;
    minWidthCm: string;
    daysMin: string;
    daysMax: string;
    daysNote: string;
    pricing: RatePricing;
    currency: 'CNY' | 'USD';
    /** Margem cambial em %, como texto ("2" = 2%). */
    fxMarginPercent: string;
    summary: string;
    acceptedGoods: string;
    advantages: string;
    disadvantages: string;
    requirements: string;
    taxDisclaimer: string;
    notes: string;
    isActive: boolean;
    isPreferred: boolean;
    cpfOnly: boolean;
}

const text = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value));
const cm = (mm: number | null | undefined) => (mm === null || mm === undefined ? '' : String(mm / 10));

function initialState(
    line: ShippingRateLine | null,
    preset: RateLinePreset | undefined,
    table: ShippingTable,
): FormState {
    // Linha da conta Westlink: já vem com a transportadora que tem essa API.
    const presetCarrier =
        preset?.supplierId ??
        (preset?.integration
            ? table.carriers.find((carrier) => carrier.integration === preset.integration)?.id
            : undefined);
    return {
        modalityId: line?.modalityId ?? preset?.modalityId ?? '',
        supplierId: line?.supplierId ?? presetCarrier ?? '',
        deliveryCarrier: line?.deliveryCarrier ?? (preset?.integration ? 'Correios' : ''),
        code: line?.code ?? preset?.code ?? '',
        name: line?.name ?? '',
        originalName: line?.originalName ?? preset?.originalName ?? '',
        destinationCountry: line?.destinationCountry ?? 'BR',
        cargoTypes: line?.cargoTypes ?? ['GENERAL'],
        taxMode: line?.taxMode ?? 'RECIPIENT',
        trackingLevel: line?.trackingLevel ?? 'TRACKED',
        minWeightGrams: text(line?.minWeightGrams ?? 50),
        maxWeightGrams: text(line?.maxWeightGrams ?? 2000),
        roundingGrams: text(line?.roundingGrams),
        volumetricDivisor: text(line?.volumetricDivisor),
        volumetricFromGrams: text(line?.volumetricFromGrams),
        maxSumCm: cm(line?.maxSumMillimeters),
        maxSideCm: cm(line?.maxSideMillimeters),
        minLengthCm: cm(line?.minLengthMillimeters),
        minWidthCm: cm(line?.minWidthMillimeters),
        daysMin: text(line?.daysMin ?? 15),
        daysMax: text(line?.daysMax ?? 30),
        daysNote: line?.daysNote ?? '',
        pricing: line?.pricing ?? emptyPricing('PER_KG'),
        currency: line?.currency ?? 'CNY',
        fxMarginPercent: line ? String((line.fxMarginBasisPoints ?? 0) / 100) : '2',
        summary: line?.summary ?? '',
        acceptedGoods: line?.acceptedGoods ?? '',
        advantages: (line?.advantages ?? []).join('\n'),
        disadvantages: (line?.disadvantages ?? []).join('\n'),
        requirements: (line?.requirements ?? []).join('\n'),
        taxDisclaimer: line?.taxDisclaimer ?? '',
        notes: line?.notes ?? '',
        isActive: line?.isActive ?? true,
        isPreferred: line?.isPreferred ?? false,
        cpfOnly: line?.cpfOnly ?? false,
    };
}

function intOrNull(value: string): number | null {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) ? parsed : null;
}

function mmOrNull(centimeters: string): number | null {
    const trimmed = centimeters.trim().replace(',', '.');
    if (trimmed === '') return null;
    const parsed = Number.parseFloat(trimmed);
    return Number.isFinite(parsed) ? Math.round(parsed * 10) : null;
}

const lines = (value: string) =>
    value
        .split('\n')
        .map((entry) => entry.trim())
        .filter(Boolean);

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <fieldset className="m-0 grid gap-3 border-0 border-t border-line p-0 pt-4 dark:border-night-line">
            <legend className="mb-1 text-xs font-semibold text-muted uppercase dark:text-night-muted">{title}</legend>
            {children}
        </fieldset>
    );
}

/**
 * Notas internas da linha (resumo, vantagens, requisitos...): não vão para o
 * site, só ajudam a equipe a escolher a linha. Começam recolhidas (26/11/2026)
 * para o diálogo abrir no que muda a conta: preço, limites e prazo.
 */
function FoldedSection({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
    return (
        <details className="group border-t border-line pt-4 dark:border-night-line">
            <summary className="cursor-pointer list-none text-xs font-semibold text-muted uppercase dark:text-night-muted">
                <span className="mr-1 inline-block transition group-open:rotate-90" aria-hidden="true">
                    ›
                </span>
                {title}
                <span className="ml-2 font-normal normal-case">{hint}</span>
            </summary>
            <div className="mt-3 grid gap-3">{children}</div>
        </details>
    );
}

export function RateLineDialog({
    line,
    preset,
    table,
    onClose,
    onSaved,
}: {
    /** `null` = nova linha. */
    line: ShippingRateLine | null;
    preset?: RateLinePreset;
    table: ShippingTable;
    onClose: () => void;
    onSaved: () => void;
}) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const [form, setForm] = useState<FormState>(() => initialState(line, preset, table));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string>();

    const deliveryListId = useId();
    const carrier = table.carriers.find((option) => option.id === form.supplierId);
    const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
        setForm((current) => ({ ...current, [key]: value }));
    const optional = (label: string) => `${label} (${t('shippingTable.lineForm.optional')})`;

    /**
     * Linha nova da LTSD já vem com o que a cotação dela define: dólar com 2%
     * de margem cambial, impostos inclusos, Anjun na entrega, volumétrico
     * ÷5000 (o que a LTSD mandou em 01/12), 30 kg e caixa de até 100 cm (soma 240).
     */
    function chooseCarrier(supplierId: string) {
        const chosen = table.carriers.find((option) => option.id === supplierId);
        setForm((current) =>
            !line && chosen?.integration === 'LTSD'
                ? {
                      ...current,
                      supplierId,
                      currency: 'USD',
                      fxMarginPercent: '2',
                      taxMode: 'INCLUDED',
                      deliveryCarrier: current.deliveryCarrier || 'Anjun',
                      code: current.code || 'BR_DDP_GENERAL',
                      volumetricDivisor: current.volumetricDivisor || '5000',
                      maxWeightGrams: '30000',
                      maxSumCm: current.maxSumCm || '240',
                      maxSideCm: current.maxSideCm || '100',
                      minLengthCm: current.minLengthCm || '10',
                      minWidthCm: current.minWidthCm || '10',
                  }
                : { ...current, supplierId },
        );
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError(undefined);
        try {
            await api(line ? `/shipping-table/lines/${line.id}` : '/shipping-table/lines', {
                method: line ? 'PUT' : 'POST',
                body: JSON.stringify({
                    modalityId: form.modalityId,
                    supplierId: form.supplierId,
                    deliveryCarrier: form.deliveryCarrier,
                    code: form.code,
                    name: form.name,
                    originalName: form.originalName,
                    destinationCountry: form.destinationCountry,
                    cargoTypes: form.cargoTypes,
                    taxMode: form.taxMode,
                    trackingLevel: form.trackingLevel,
                    minWeightGrams: intOrNull(form.minWeightGrams) ?? 0,
                    maxWeightGrams: intOrNull(form.maxWeightGrams) ?? 0,
                    roundingGrams: intOrNull(form.roundingGrams),
                    volumetricDivisor: intOrNull(form.volumetricDivisor),
                    volumetricFromGrams: intOrNull(form.volumetricFromGrams),
                    maxSumMillimeters: mmOrNull(form.maxSumCm),
                    maxSideMillimeters: mmOrNull(form.maxSideCm),
                    minLengthMillimeters: mmOrNull(form.minLengthCm),
                    minWidthMillimeters: mmOrNull(form.minWidthCm),
                    daysMin: intOrNull(form.daysMin) ?? 0,
                    daysMax: intOrNull(form.daysMax) ?? 0,
                    daysNote: form.daysNote,
                    pricing: form.pricing,
                    currency: form.currency,
                    fxMarginBasisPoints:
                        form.currency === 'USD'
                            ? Math.round((Number.parseFloat(form.fxMarginPercent.replace(',', '.')) || 0) * 100)
                            : 0,
                    summary: form.summary,
                    acceptedGoods: form.acceptedGoods,
                    advantages: lines(form.advantages),
                    disadvantages: lines(form.disadvantages),
                    requirements: lines(form.requirements),
                    taxDisclaimer: form.taxDisclaimer,
                    notes: form.notes,
                    isActive: form.isActive,
                    isPreferred: form.isPreferred,
                    cpfOnly: form.cpfOnly,
                }),
            });
            onSaved();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
            setSaving(false);
        }
    }

    async function remove() {
        if (!line) return;
        const ok = await confirm({
            title: t('shippingTable.lineForm.delete'),
            description: t('shippingTable.lineForm.deleteConfirm', { code: line.code }),
            tone: 'danger',
        });
        if (!ok) return;
        setSaving(true);
        try {
            await api(`/shipping-table/lines/${line.id}`, { method: 'DELETE' });
            onSaved();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
            setSaving(false);
        }
    }

    const numberInput = (label: string, key: keyof FormState, props: { required?: boolean; step?: string } = {}) => (
        <Input
            inputMode="decimal"
            label={label}
            min={0}
            onChange={(event) => set(key, event.target.value as never)}
            required={props.required}
            step={props.step ?? '1'}
            type="number"
            value={form[key] as string}
        />
    );

    return (
        <Modal
            closeLabel={t('common.actions.cancel')}
            onClose={onClose}
            open
            size="large"
            title={
                line
                    ? t('shippingTable.lineForm.editTitle', { code: line.code })
                    : t('shippingTable.lineForm.createTitle')
            }
            footer={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    {line ? (
                        <Button disabled={saving} onClick={remove} size="small" type="button" variant="dangerGhost">
                            {t('shippingTable.lineForm.delete')}
                        </Button>
                    ) : (
                        <span />
                    )}
                    <div className="flex gap-2">
                        <Button onClick={onClose} type="button" variant="secondary">
                            {t('common.actions.cancel')}
                        </Button>
                        <Button form="rate-line-form" loading={saving} type="submit">
                            {t('common.actions.save')}
                        </Button>
                    </div>
                </div>
            }
        >
            <form className="grid gap-5" id="rate-line-form" onSubmit={submit}>
                {error && (
                    <Alert tone="danger" title={t('common.errors.generic')}>
                        <p>{error}</p>
                    </Alert>
                )}

                <Section title={t('shippingTable.lineForm.sectionIdentity')}>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Select
                            hint={
                                carrier?.integration
                                    ? t('shippingTable.lineForm.carrierApiHint', {
                                          api: INTEGRATION_LABELS[carrier.integration],
                                      })
                                    : undefined
                            }
                            label={t('shippingTable.lineForm.carrier')}
                            onChange={(event) => chooseCarrier(event.target.value)}
                            options={[
                                { value: '', label: t('shippingTable.lineForm.choose') },
                                ...table.carriers.map((option) => ({ value: option.id, label: option.name })),
                            ]}
                            required
                            value={form.supplierId}
                        />
                        <Select
                            hint={t('shippingTable.lineForm.modalityHint')}
                            label={t('shippingTable.lineForm.modality')}
                            onChange={(event) => set('modalityId', event.target.value)}
                            options={[
                                { value: '', label: t('shippingTable.lineForm.choose') },
                                ...table.modalities.map((modality) => ({ value: modality.id, label: modality.name })),
                            ]}
                            required
                            value={form.modalityId}
                        />
                        <Input
                            hint={t('shippingTable.lineForm.deliveryCarrierHint')}
                            label={t('shippingTable.lineForm.deliveryCarrier')}
                            list={deliveryListId}
                            maxLength={80}
                            minLength={2}
                            onChange={(event) => set('deliveryCarrier', event.target.value)}
                            required
                            value={form.deliveryCarrier}
                        />
                        <datalist id={deliveryListId}>
                            {DELIVERY_CARRIERS.map((value) => (
                                <option key={value} value={value} />
                            ))}
                        </datalist>
                        <div className="grid grid-cols-[1fr_6rem] gap-3">
                            <Input
                                label={t('shippingTable.lineForm.code')}
                                maxLength={40}
                                onChange={(event) => set('code', event.target.value)}
                                required
                                value={form.code}
                            />
                            <Input
                                label={t('shippingTable.lineForm.country')}
                                maxLength={2}
                                onChange={(event) => set('destinationCountry', event.target.value.toUpperCase())}
                                required
                                value={form.destinationCountry}
                            />
                        </div>
                        <Input
                            label={t('shippingTable.lineForm.name')}
                            maxLength={160}
                            onChange={(event) => set('name', event.target.value)}
                            required
                            value={form.name}
                        />
                        <Input
                            label={optional(t('shippingTable.lineForm.originalName'))}
                            maxLength={200}
                            onChange={(event) => set('originalName', event.target.value)}
                            value={form.originalName}
                        />
                    </div>
                    <div>
                        <p className="m-0 mb-1.5 text-sm font-semibold text-ink dark:text-night-text">
                            {t('shippingTable.lineForm.cargo')}
                        </p>
                        <div className="flex flex-wrap gap-4">
                            {CARRIER_CARGO_TYPES.map((type) => (
                                <Checkbox
                                    checked={form.cargoTypes.includes(type)}
                                    key={type}
                                    label={t(`carrier.cargo.${type}`)}
                                    onChange={(event) =>
                                        set(
                                            'cargoTypes',
                                            event.target.checked
                                                ? [...form.cargoTypes, type]
                                                : form.cargoTypes.filter((entry) => entry !== type),
                                        )
                                    }
                                />
                            ))}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-6">
                        <Checkbox
                            checked={form.isActive}
                            label={t('shippingTable.lineForm.active')}
                            onChange={(event) => set('isActive', event.target.checked)}
                        />
                        <Checkbox
                            checked={form.isPreferred}
                            description={t('shippingTable.lineForm.preferredHint')}
                            label={t('shippingTable.lineForm.preferred')}
                            onChange={(event) => set('isPreferred', event.target.checked)}
                        />
                        <Checkbox
                            checked={form.cpfOnly}
                            description={t('shippingTable.lineForm.cpfOnlyHint')}
                            label={t('shippingTable.lineForm.cpfOnly')}
                            onChange={(event) => set('cpfOnly', event.target.checked)}
                        />
                    </div>
                </Section>

                <Section title={t('shippingTable.lineForm.sectionPrice')}>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Select
                            hint={t('shippingTable.lineForm.currencyHint')}
                            label={t('shippingTable.lineForm.currency')}
                            onChange={(event) => set('currency', event.target.value as 'CNY' | 'USD')}
                            options={[
                                { value: 'CNY', label: t('shippingTable.lineForm.currencyCNY') },
                                { value: 'USD', label: t('shippingTable.lineForm.currencyUSD') },
                            ]}
                            value={form.currency}
                        />
                        {form.currency === 'USD' && (
                            <Input
                                hint={t('shippingTable.lineForm.fxMarginHint')}
                                inputMode="decimal"
                                label={t('shippingTable.lineForm.fxMargin')}
                                max={50}
                                min={0}
                                onChange={(event) => set('fxMarginPercent', event.target.value)}
                                step="0.1"
                                type="number"
                                value={form.fxMarginPercent}
                            />
                        )}
                    </div>
                    <PricingEditor
                        currency={form.currency}
                        onChange={(pricing) => set('pricing', pricing)}
                        value={form.pricing}
                    />
                </Section>

                <Section title={t('shippingTable.lineForm.sectionLimits')}>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {numberInput(t('shippingTable.lineForm.minWeight'), 'minWeightGrams', { required: true })}
                        {numberInput(t('shippingTable.lineForm.maxWeight'), 'maxWeightGrams', { required: true })}
                        {numberInput(optional(t('shippingTable.lineForm.rounding')), 'roundingGrams')}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                            hint={t('shippingTable.lineForm.volumetricHint')}
                            inputMode="numeric"
                            label={optional(t('shippingTable.lineForm.volumetric'))}
                            min={0}
                            onChange={(event) => set('volumetricDivisor', event.target.value)}
                            type="number"
                            value={form.volumetricDivisor}
                        />
                        {numberInput(optional(t('shippingTable.lineForm.volumetricFrom')), 'volumetricFromGrams')}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-4">
                        {numberInput(optional(t('shippingTable.lineForm.maxSum')), 'maxSumCm', { step: '0.1' })}
                        {numberInput(optional(t('shippingTable.lineForm.maxSide')), 'maxSideCm', { step: '0.1' })}
                        {numberInput(optional(t('shippingTable.lineForm.minLength')), 'minLengthCm', { step: '0.1' })}
                        {numberInput(optional(t('shippingTable.lineForm.minWidth')), 'minWidthCm', { step: '0.1' })}
                    </div>
                </Section>

                <Section title={t('shippingTable.lineForm.sectionDays')}>
                    <div className="grid gap-3 sm:grid-cols-4">
                        {numberInput(t('shippingTable.lineForm.daysMin'), 'daysMin', { required: true })}
                        {numberInput(t('shippingTable.lineForm.daysMax'), 'daysMax', { required: true })}
                        <Select
                            label={t('shippingTable.lineForm.taxMode')}
                            onChange={(event) => set('taxMode', event.target.value as TaxMode)}
                            options={TAX_MODES.map((mode) => ({ value: mode, label: t(`shippingTable.tax.${mode}`) }))}
                            value={form.taxMode}
                        />
                        <Select
                            label={t('shippingTable.lineForm.tracking')}
                            onChange={(event) => set('trackingLevel', event.target.value as TrackingLevel)}
                            options={TRACKING_LEVELS.map((level) => ({
                                value: level,
                                label: t(`shippingTable.tracking.${level}`),
                            }))}
                            value={form.trackingLevel}
                        />
                    </div>
                    <Input
                        label={optional(t('shippingTable.lineForm.daysNote'))}
                        maxLength={300}
                        onChange={(event) => set('daysNote', event.target.value)}
                        value={form.daysNote}
                    />
                    <Textarea
                        label={optional(t('shippingTable.lineForm.taxDisclaimer'))}
                        maxLength={2000}
                        onChange={(event) => set('taxDisclaimer', event.target.value)}
                        rows={2}
                        value={form.taxDisclaimer}
                    />
                </Section>

                <FoldedSection
                    hint={t('shippingTable.lineForm.sectionNotesHint')}
                    title={t('shippingTable.lineForm.sectionNotes')}
                >
                    <Textarea
                        label={optional(t('shippingTable.lineForm.summary'))}
                        maxLength={2000}
                        onChange={(event) => set('summary', event.target.value)}
                        rows={2}
                        value={form.summary}
                    />
                    <Textarea
                        label={optional(t('shippingTable.lineForm.acceptedGoods'))}
                        maxLength={2000}
                        onChange={(event) => set('acceptedGoods', event.target.value)}
                        rows={2}
                        value={form.acceptedGoods}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Textarea
                            label={optional(t('shippingTable.lineForm.advantages'))}
                            onChange={(event) => set('advantages', event.target.value)}
                            rows={4}
                            value={form.advantages}
                        />
                        <Textarea
                            label={optional(t('shippingTable.lineForm.disadvantages'))}
                            onChange={(event) => set('disadvantages', event.target.value)}
                            rows={4}
                            value={form.disadvantages}
                        />
                    </div>
                    <Textarea
                        label={optional(t('shippingTable.lineForm.requirements'))}
                        onChange={(event) => set('requirements', event.target.value)}
                        rows={3}
                        value={form.requirements}
                    />
                    <Textarea
                        label={optional(t('shippingTable.lineForm.notes'))}
                        maxLength={5000}
                        onChange={(event) => set('notes', event.target.value)}
                        rows={3}
                        value={form.notes}
                    />
                </FoldedSection>
            </form>
        </Modal>
    );
}
