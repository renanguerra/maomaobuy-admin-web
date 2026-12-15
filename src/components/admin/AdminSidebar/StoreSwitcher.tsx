'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { useAdminStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';

/**
 * Seletor de loja (fase 1, A10a). Trocar de loja leva à mesma tela na outra
 * loja; em tela da empresa, ao painel da loja escolhida. Uma loja por vez:
 * não existe opção "todas".
 */
export function StoreSwitcher({ onNavigate }: { onNavigate?: () => void }) {
    const { t } = useTranslation();
    const router = useRouter();
    const id = useId();
    const { stores, current, logicalPath } = useAdminStore();

    if (!stores || stores.length === 0) return null;

    function change(slug: string) {
        const target = current ? storeHref(slug, logicalPath) : `/admin/${slug}`;
        onNavigate?.();
        router.push(target);
    }

    return (
        <div className="px-2.5 pb-2.5">
            <label className="mb-1 block px-0.5 text-xs font-semibold text-white/70" htmlFor={id}>
                {t('stores.label')}
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/8 px-2.5">
                <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                    style={{ background: current?.brandColor ?? 'transparent' }}
                />
                <select
                    className="min-h-10 w-full cursor-pointer border-0 bg-transparent text-sm font-semibold text-white outline-none [&>option]:text-ink"
                    id={id}
                    onChange={(event) => change(event.target.value)}
                    title={t('stores.switchTo')}
                    value={current?.slug ?? ''}
                >
                    {!current && <option value="">{t('stores.company')}</option>}
                    {stores.map((store) => (
                        <option key={store.slug} value={store.slug}>
                            {store.name}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}
