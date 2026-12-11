'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAdminStore } from './StoreContext';

/**
 * Envolve as telas de loja (`app/admin/[loja]/layout.tsx`): loja que não
 * existe ou sem acesso não abre a tela. A trava de verdade é a API
 * (`AdminStoreContextGuard`); aqui é só para não mostrar tela vazia.
 */
export function StoreGate({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const { stores, current, slug, failed } = useAdminStore();

    if (!stores && !failed) return null;
    if (current || failed) return <>{children}</>;

    return (
        <div className="mx-auto max-w-lg p-6">
            <h1 className="mm-display text-xl">{t('stores.noAccessTitle')}</h1>
            <p className="text-muted dark:text-night-muted">{t('stores.noAccessBody', { store: slug ?? '' })}</p>
            <ul className="mt-4 flex flex-col gap-2">
                {stores?.map((store) => (
                    <li key={store.slug}>
                        <Link className="font-semibold" href={`/admin/${store.slug}`}>
                            {store.name}
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
