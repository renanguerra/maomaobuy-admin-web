'use client';

import { useCallback, useEffect, useState } from 'react';
import { Percent } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { SectionCard } from '@/components/admin/SectionCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';

export interface ProviderFees {
    provider: string;
    cardFees: Array<{ installments: number; basisPoints: number | null }>;
    cardFixedMinor: number | null;
    settlementBasisPoints: number | null;
    iofBasisPoints: number | null;
    missingForCard: string[];
    usedByBr: boolean;
}

/** Provedores cujas taxas o painel cadastra (a AbacatePay usa chaves antigas). */
export const FEE_PROVIDERS = ['ANTOM', 'AIRWALLEX', 'STRIPE'] as const;

const PERCENT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function percentText(basisPoints: number | null) {
    return basisPoints === null ? '' : PERCENT.format(basisPoints / 100);
}

/** Texto vazio → nulo (tira a chave); número fora de 0–99,99 → inválido. */
function parsePercent(text: string) {
    const trimmed = text.trim();
    if (trimmed === '') return { value: null, invalid: false };
    const number = Number(trimmed.replace(',', '.'));
    const invalid = !Number.isFinite(number) || number < 0 || number > 99.99;
    return { value: invalid ? null : Math.round(number * 100), invalid };
}

function parseMinor(text: string) {
    const trimmed = text.trim();
    if (trimmed === '') return { value: null, invalid: false };
    const number = Number(trimmed.replace(',', '.'));
    const invalid = !Number.isFinite(number) || number < 0 || number > 1000;
    return { value: invalid ? null : Math.round(number * 100), invalid };
}

/**
 * Taxas de um provedor que a BR não usa: cartão por parcela (1x–12x), fixo do
 * cartão e câmbio da liquidação. São as chaves que a troca de provedor exige
 * (`GET/PUT /payment-methods/provider-fees/:provider`, com TOTP). O provedor
 * que cobra a BR não aparece aqui: as taxas dele mudam o preço da BR e seguem
 * em Configurações.
 */
export function ProviderFeesCard({ provider }: { provider: string }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [fees, setFees] = useState<ProviderFees>();
    const [hidden, setHidden] = useState(false);
    const [open, setOpen] = useState(false);
    const [cardValues, setCardValues] = useState<Record<number, string>>({});
    const [fixedText, setFixedText] = useState('');
    const [settlementText, setSettlementText] = useState('');

    const apply = useCallback((fresh: ProviderFees) => {
        setFees(fresh);
        setCardValues(
            Object.fromEntries(fresh.cardFees.map((row) => [row.installments, percentText(row.basisPoints)])),
        );
        setFixedText(fresh.cardFixedMinor === null ? '' : PERCENT.format(fresh.cardFixedMinor / 100));
        setSettlementText(percentText(fresh.settlementBasisPoints));
    }, []);

    useEffect(() => {
        api<ProviderFees>(`/payment-methods/provider-fees/${provider}`)
            .then(apply)
            .catch(() => setHidden(true));
    }, [apply, provider]);

    if (hidden || !fees || fees.usedByBr) return null;

    const card = fees.cardFees.map((row) => ({
        installments: row.installments,
        before: row.basisPoints,
        ...parsePercent(cardValues[row.installments] ?? ''),
    }));
    const fixed = parseMinor(fixedText);
    const settlement = parsePercent(settlementText);
    const invalid = card.some((row) => row.invalid) || fixed.invalid || settlement.invalid;
    const changedCard = card.filter((row) => row.value !== row.before);
    const fixedChanged = fixed.value !== fees.cardFixedMinor;
    const settlementChanged = settlement.value !== fees.settlementBasisPoints;
    const dirty = changedCard.length > 0 || fixedChanged || settlementChanged;

    async function save(totpCode: string, reason: string) {
        try {
            apply(
                await api<ProviderFees>(`/payment-methods/provider-fees/${provider}`, {
                    method: 'PUT',
                    body: JSON.stringify({
                        ...(changedCard.length > 0
                            ? {
                                  cardFees: changedCard.map(({ installments, value }) => ({
                                      installments,
                                      basisPoints: value,
                                  })),
                              }
                            : {}),
                        ...(fixedChanged ? { cardFixedMinor: fixed.value } : {}),
                        ...(settlementChanged ? { settlementBasisPoints: settlement.value } : {}),
                        totpCode,
                        ...(reason.trim() ? { reason: reason.trim() } : {}),
                    }),
                }),
            );
            notify({ tone: 'success', title: t('paymentMethods.saved') });
            setOpen(false);
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('paymentMethods.saveError'),
                description: err instanceof ApiError ? err.message : undefined,
            });
            throw err;
        }
    }

    return (
        <SectionCard>
            <div className="grid gap-4">
                <div>
                    <h2 className="m-0 flex items-center gap-1.5 text-base font-semibold text-ink dark:text-night-text">
                        <Percent className="h-4 w-4" aria-hidden="true" />
                        {t('paymentMethods.providerFees.title', { provider })}
                    </h2>
                    <p className="mt-1 mb-0 max-w-2xl text-sm text-muted dark:text-night-muted">
                        {t('paymentMethods.providerFees.description')}
                    </p>
                </div>

                {fees.missingForCard.length > 0 && (
                    <p className="m-0 text-sm text-origin-700 dark:text-night-coral">
                        {t('paymentMethods.providerFees.missing', { count: fees.missingForCard.length })}
                    </p>
                )}

                <div className="grid gap-2">
                    <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                        {t('paymentMethods.providerFees.cardTitle')}
                    </h3>
                    <div className="grid grid-cols-6 gap-3 max-[900px]:grid-cols-4 max-[520px]:grid-cols-2">
                        {fees.cardFees.map((row) => (
                            <Input
                                inputMode="decimal"
                                key={row.installments}
                                label={t('paymentMethods.store.installmentLabel', { count: row.installments })}
                                onChange={(event) =>
                                    setCardValues((current) => ({
                                        ...current,
                                        [row.installments]: event.target.value,
                                    }))
                                }
                                suffix="%"
                                value={cardValues[row.installments] ?? ''}
                            />
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 max-[520px]:grid-cols-1">
                    <Input
                        hint={t('paymentMethods.providerFees.fixedHint')}
                        inputMode="decimal"
                        label={t('paymentMethods.providerFees.fixed')}
                        onChange={(event) => setFixedText(event.target.value)}
                        suffix="R$"
                        value={fixedText}
                    />
                    <Input
                        hint={t('paymentMethods.providerFees.settlementHint')}
                        inputMode="decimal"
                        label={t('paymentMethods.providerFees.settlement')}
                        onChange={(event) => setSettlementText(event.target.value)}
                        suffix="%"
                        value={settlementText}
                    />
                </div>

                {invalid && (
                    <p className="m-0 text-sm text-origin-700 dark:text-night-coral">
                        {t('paymentMethods.providerFees.problem')}
                    </p>
                )}
                <div>
                    <Button disabled={!dirty || invalid} onClick={() => setOpen(true)} size="small" variant="secondary">
                        {t('paymentMethods.store.saveCardFees')}
                    </Button>
                </div>
            </div>
            <ActionDialog
                open={open}
                title={t('paymentMethods.providerFees.dialogTitle', { provider })}
                description={t('paymentMethods.providerFees.dialogDescription')}
                confirmLabel={t('common.actions.save')}
                onCancel={() => setOpen(false)}
                onConfirm={({ totpCode, reason }) => save(totpCode, reason)}
            />
        </SectionCard>
    );
}
