'use client';

import { Search } from 'lucide-react';
import { ExchangeRateCard, QuickActions, QuickFreightQuote, useCurrentBrlRate } from '@/components/admin/Home';
import { PageHeader } from '@/components/admin/PageHeader';
import { useTranslation } from '@/i18n/LanguageProvider';
import { openSearch } from '@/services/admin/open-search';

/**
 * Início (novo painel, 22/12/2026): ferramentas de uso diário no lugar dos
 * cards de pendência, que ninguém usava. As pendências ficam como número ao
 * lado de cada item do menu.
 */
export function HomePage() {
    const { t } = useTranslation();
    const { rate, failed } = useCurrentBrlRate();

    return (
        <div className="grid grid-cols-1 gap-6">
            <PageHeader title={t('home.title')} />
            <button
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-4 text-left text-base text-muted shadow-sm transition hover:border-brand-300 dark:border-night-line dark:bg-night-raised dark:text-night-muted"
                type="button"
                onClick={openSearch}
            >
                <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate">{t('home.search')}</span>
                <kbd className="mm-data rounded border border-line px-1.5 py-0.5 text-xs max-lg:hidden dark:border-night-line">
                    Ctrl K
                </kbd>
            </button>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start">
                <QuickFreightQuote effectiveRate={rate?.effectiveRate ?? null} />
                <div className="grid grid-cols-1 gap-6">
                    <ExchangeRateCard failed={failed} rate={rate} />
                    <QuickActions />
                </div>
            </div>
        </div>
    );
}
