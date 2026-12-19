'use client';

import { usePathname } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAdminStore } from './StoreContext';

/**
 * Onde se está: nome e cor da loja do endereço ou, nas telas da empresa,
 * "Empresa" em cinza (sem cor de loja). Aparece no topo de toda tela do
 * desktop e nos diálogos com TOTP, para não agir na loja errada.
 * `storeOnly` não mostra "Empresa" (diálogo de tela da empresa).
 */
export function StoreBadge({ className = '', storeOnly = false }: { className?: string; storeOnly?: boolean }) {
    const { t } = useTranslation();
    const pathname = usePathname();
    const { current, slug } = useAdminStore();
    const base = `inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`;

    if (current)
        return (
            <span
                className={`${base} border-line bg-surface text-ink dark:border-night-line dark:bg-night-raised dark:text-night-text`}
                title={t('stores.current', { store: current.name })}
            >
                <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: current.brandColor }}
                />
                <span className="sr-only">{t('stores.label')}: </span>
                <span className="truncate">{current.name}</span>
            </span>
        );

    if (storeOnly || slug !== null || !pathname.startsWith('/admin/')) return null;
    return (
        <span
            className={`${base} border-line bg-warm-100 text-muted dark:border-night-line dark:bg-night-canvas dark:text-night-muted`}
        >
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t('stores.company')}
        </span>
    );
}
