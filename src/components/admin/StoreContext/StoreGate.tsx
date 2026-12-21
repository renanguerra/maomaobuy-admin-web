'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTranslation } from '@/i18n/LanguageProvider';
import { featureOfPath, isBrOnlyPath } from '@/components/admin/AdminSidebar/menu';
import { BR_STORE_ID, useAdminStore } from './StoreContext';

/**
 * Envolve as telas de loja (`app/admin/[loja]/layout.tsx`): loja que não
 * existe ou sem acesso não abre a tela. A trava de verdade é a API
 * (`AdminStoreContextGuard`); aqui é só para não mostrar tela vazia.
 */
export function StoreGate({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const { stores, current, slug, logicalPath, failed } = useAdminStore();

    if (!stores && !failed) return null;
    // Tela de recurso desligado aberta pelo endereço (o menu já a esconde).
    // A API também recusa; aqui é para não abrir tela vazia ou com erro.
    // Tela só da BR (cupom, pedido montado pela equipe) aberta em outra loja.
    const feature = featureOfPath(logicalPath);
    const unavailable =
        (feature !== null && current?.features[feature] !== true) ||
        (current?.id !== BR_STORE_ID && isBrOnlyPath(logicalPath));
    if (current && unavailable)
        return (
            <div className="mx-auto max-w-lg p-6">
                <h1 className="mm-display text-xl">{t('stores.featureOffTitle')}</h1>
                <p className="text-muted dark:text-night-muted">
                    {t('stores.featureOffBody', { store: current.name })}
                </p>
                <Link className="mt-4 inline-block font-semibold" href={`/admin/${current.slug}`}>
                    {t('stores.featureOffBack')}
                </Link>
            </div>
        );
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
