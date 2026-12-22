'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Calculator } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { CARRIER_CARGO_TYPES, type CarrierCargoType } from '@/types/carrier';
import { yuan, type ShippingSimulation } from '@/types/shipping-table';
import { approxBrl } from './exchange';

/**
 * Cotar frete no Início (novo painel, 22/12/2026): o mesmo simulador de
 * Frete › Simular (`POST /shipping-table/simulate`), só com o que cada
 * modalidade ativa mostraria no site. As linhas uma a uma ficam em Simular.
 */
export function QuickFreightQuote({ effectiveRate }: { effectiveRate: string | null }) {
    const { t } = useTranslation();
    const [form, setForm] = useState({ weight: '1000', length: '30', width: '25', height: '10' });
    const [cargoType, setCargoType] = useState<CarrierCargoType>('GENERAL');
    const [result, setResult] = useState<ShippingSimulation>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState(false);

    const mm = (value: string) => Math.max(0, Math.round((Number.parseFloat(value.replace(',', '.')) || 0) * 10));

    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
            setResult(
                await api<ShippingSimulation>('/shipping-table/simulate', {
                    method: 'POST',
                    body: JSON.stringify({
                        weightGrams: Math.max(1, Number.parseInt(form.weight, 10) || 0),
                        lengthMillimeters: mm(form.length),
                        widthMillimeters: mm(form.width),
                        heightMillimeters: mm(form.height),
                        cargoType,
                    }),
                }),
            );
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <SectionCard
            action={
                <Link className="text-sm font-semibold" href="/admin/empresa/frete/simular">
                    {t('home.freight.allLines')}
                </Link>
            }
            description={t('home.freight.description')}
            icon={<Calculator aria-hidden="true" />}
            title={t('home.freight.title')}
        >
            <form className="grid grid-cols-2 gap-3 sm:grid-cols-4" onSubmit={submit}>
                {(['weight', 'length', 'width', 'height'] as const).map((field) => (
                    <Input
                        id={`quick-freight-${field}`}
                        inputMode="decimal"
                        key={field}
                        label={t(`shippingTable.simulator.${field}`)}
                        onChange={(event) => setForm((value) => ({ ...value, [field]: event.target.value }))}
                        value={form[field]}
                    />
                ))}
                <div className="col-span-2 sm:col-span-3">
                    <Select
                        id="quick-freight-cargo"
                        label={t('shippingTable.simulator.cargo')}
                        onChange={(event) => setCargoType(event.target.value as CarrierCargoType)}
                        options={CARRIER_CARGO_TYPES.map((type) => ({ value: type, label: t(`carrier.cargo.${type}`) }))}
                        value={cargoType}
                    />
                </div>
                <div className="col-span-2 flex items-end sm:col-span-1">
                    <Button fullWidth loading={busy} type="submit">
                        {t('home.freight.submit')}
                    </Button>
                </div>
            </form>

            {error && (
                <div className="mt-4">
                    <Alert tone="danger" title={t('common.errors.generic')}>
                        <p>{error}</p>
                    </Alert>
                </div>
            )}

            {result && result.modalities.length === 0 && (
                <p className="m-0 mt-4 text-sm text-muted dark:text-night-muted">{t('home.freight.none')}</p>
            )}

            {result && result.modalities.length > 0 && (
                <ul className="m-0 mt-4 grid list-none gap-0 divide-y divide-line p-0 dark:divide-night-line">
                    {result.modalities.map((row) => (
                        <li className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2.5" key={row.modalityId}>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-ink dark:text-night-text">
                                    {row.modalityName}
                                </span>
                                <span className="block text-xs text-muted dark:text-night-muted">
                                    {row.freightAmountMinor
                                        ? [
                                              row.lineCode && t('shippingTable.simulator.via', { code: row.lineCode }),
                                              `${t('shippingTable.simulator.cost')} ${yuan(row.costAmountMinor)}`,
                                              row.estimatedDays && t('carrier.channel.daysValue', row.estimatedDays),
                                          ]
                                              .filter(Boolean)
                                              .join(' · ')
                                        : row.onRequest
                                          ? t('home.freight.onRequest')
                                          : row.rejection}
                                </span>
                            </span>
                            {row.freightAmountMinor && (
                                <span className="text-right">
                                    <span className="mm-data block text-base font-semibold text-ink dark:text-night-text">
                                        {yuan(row.freightAmountMinor)}
                                    </span>
                                    {effectiveRate && (
                                        <span className="mm-data block text-xs text-muted dark:text-night-muted">
                                            {t('home.freight.approx', {
                                                value: approxBrl(row.freightAmountMinor, effectiveRate),
                                            })}
                                        </span>
                                    )}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </SectionCard>
    );
}
