'use client';

import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { SectionCard } from '@/components/admin/SectionCard';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/i18n/LanguageProvider';
import { type CurrentBrlRate, formatRate, parseAmount } from './exchange';

/** Até duas casas, sem separador de milhar: é o que se digita de volta no campo. */
function plain(value: number): string {
    return value.toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false });
}

/**
 * Câmbio e conversor no Início (novo painel, 22/12/2026): o yuan agora pelo
 * VET (o que o cliente paga por yuan) e um conversor ¥ ⇄ R$. Editar um campo
 * recalcula o outro.
 */
export function ExchangeRateCard({ rate, failed }: { rate: CurrentBrlRate | undefined; failed: boolean }) {
    const { t } = useTranslation();
    const [cny, setCny] = useState('100');
    const [brlText, setBrlText] = useState<string>();
    const effective = rate ? Number(rate.effectiveRate) : null;

    const cnyValue = parseAmount(cny);
    // Sem digitar em reais, o campo de reais segue o de yuan.
    const brlShown = brlText ?? (effective && cnyValue !== null ? plain(cnyValue * effective) : '');

    function changeCny(text: string) {
        setCny(text);
        setBrlText(undefined);
    }

    function changeBrl(text: string) {
        setBrlText(text);
        const value = parseAmount(text);
        if (effective && value !== null) setCny(plain(value / effective));
    }

    const time = rate
        ? new Date(rate.obtainedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        : '';

    return (
        <SectionCard
            description={t('home.exchange.description')}
            icon={<ArrowLeftRight aria-hidden="true" />}
            title={t('home.exchange.title')}
        >
            {failed && <p className="m-0 text-sm text-muted dark:text-night-muted">{t('home.exchange.error')}</p>}
            {!failed && !rate && <p className="m-0 text-sm text-muted dark:text-night-muted">{t('common.loading')}</p>}
            {rate && effective && (
                <>
                    <p className="m-0">
                        <span className="mm-display text-2xl font-bold text-ink dark:text-night-text">
                            ¥ 1 = {formatRate(effective)}
                        </span>
                    </p>
                    <p className="m-0 mt-1 text-xs text-muted dark:text-night-muted">
                        {t('home.exchange.meta', { rate: formatRate(Number(rate.rate)), time })}
                    </p>
                    <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                        <Input
                            id="home-exchange-cny"
                            inputMode="decimal"
                            label={t('home.exchange.cny')}
                            onChange={(event) => changeCny(event.target.value)}
                            value={cny}
                        />
                        <ArrowLeftRight className="mb-3 h-4 w-4 text-muted dark:text-night-muted" aria-hidden="true" />
                        <Input
                            id="home-exchange-brl"
                            inputMode="decimal"
                            label={t('home.exchange.brl')}
                            onChange={(event) => changeBrl(event.target.value)}
                            value={brlShown}
                        />
                    </div>
                </>
            )}
        </SectionCard>
    );
}
