'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { useAdminStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import { canSeeMenuItem } from './roles';

/** Valor da opção "Empresa" no seletor (slug de loja nunca é vazio). */
const COMPANY = '';
/** Onde "Empresa" leva: a Visão das lojas, início do contexto Empresa. */
const COMPANY_HOME = '/admin/empresa';

/**
 * Seletor de loja (fase 1, A10a). Trocar de loja leva à mesma tela na outra
 * loja; em tela da empresa, ao painel da loja escolhida. Uma loja por vez:
 * não existe opção "todas". "Empresa" é um lugar à parte, não todas as lojas.
 * Com uma loja só e sem acesso à empresa, mostra só o nome.
 */
export function StoreSwitcher({ onNavigate }: { onNavigate?: () => void }) {
    const { t } = useTranslation();
    const router = useRouter();
    const id = useId();
    const { stores, current, logicalPath } = useAdminStore();
    const { admin } = useAdminAccountAuth();
    // Empresa: cadastros (SUPERADMIN) ou, para quem cuida de mais de uma loja, a Visão das lojas.
    const canOpenCompany = canSeeMenuItem(admin?.role, 'storeSettings') || (stores?.length ?? 0) > 1;

    if (!stores || stores.length === 0) return null;

    function change(slug: string) {
        const target = slug === COMPANY ? COMPANY_HOME : current ? storeHref(slug, logicalPath) : `/admin/${slug}`;
        onNavigate?.();
        router.push(target);
    }

    const dot = (
        <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 rounded-full border border-white/40"
            style={{ background: current?.brandColor ?? 'transparent' }}
        />
    );

    if (stores.length === 1 && current && !canOpenCompany)
        return (
            <div className="px-2.5 pb-2.5">
                <p className="mb-1 px-0.5 text-xs font-semibold text-white/70">{t('stores.label')}</p>
                <div className="flex min-h-10 items-center gap-2 rounded-lg border border-white/20 bg-white/8 px-2.5 text-sm font-semibold">
                    {dot}
                    <span className="truncate">{current.name}</span>
                </div>
            </div>
        );

    return (
        <div className="px-2.5 pb-2.5">
            <label className="mb-1 block px-0.5 text-xs font-semibold text-white/70" htmlFor={id}>
                {t('stores.label')}
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/8 px-2.5">
                {dot}
                <select
                    className="min-h-10 w-full cursor-pointer border-0 bg-transparent text-sm font-semibold text-white outline-none [&>option]:text-ink"
                    id={id}
                    onChange={(event) => change(event.target.value)}
                    title={t('stores.switchTo')}
                    value={current?.slug ?? COMPANY}
                >
                    {(canOpenCompany || !current) && <option value={COMPANY}>{t('stores.company')}</option>}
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
