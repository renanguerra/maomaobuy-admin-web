'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { isInactiveStore, useAdminStore } from '@/components/admin/StoreContext';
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
 *
 * Só o nome da loja com a faixa da cor dela (decisão de 19/12/2026), sem
 * rótulo à vista. Loja desligada leva "inativa": selo quando o nome está
 * sozinho; na lista, no texto da opção (`<option>` não aceita selo).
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

    const inactive = isInactiveStore(current);
    // Faixa da cor da loja, à esquerda do nome: o mesmo sinal da faixa do topo.
    const stripe = (
        <span
            aria-hidden="true"
            className="w-1.5 shrink-0 self-stretch rounded-full"
            style={{ background: current?.brandColor ?? 'rgb(255 255 255 / 0.25)' }}
        />
    );
    const inactiveBadge = inactive && (
        <span className="shrink-0 rounded-full bg-white/15 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-white/85">
            {t('stores.inactive')}
        </span>
    );
    const boxClass = 'flex items-center gap-2 rounded-lg border border-white/20 bg-white/8 py-1.5 pr-2 pl-1.5';

    // Só o nome da loja (e a faixa): o rótulo "Loja" fica só para leitor de tela.
    if (stores.length === 1 && current && !canOpenCompany)
        return (
            <div className="px-2.5 pb-2.5">
                <div
                    className={`${boxClass} min-h-10 text-sm font-semibold`}
                    title={t('stores.current', { store: current.name })}
                >
                    {stripe}
                    <span className="sr-only">{t('stores.label')}: </span>
                    <span className="min-w-0 flex-1 truncate">{current.name}</span>
                    {inactiveBadge}
                </div>
            </div>
        );

    return (
        <div className="px-2.5 pb-2.5">
            <label className="sr-only" htmlFor={id}>
                {t('stores.label')}
            </label>
            <div className={boxClass}>
                {stripe}
                <select
                    className="min-h-7 w-full min-w-0 cursor-pointer border-0 bg-transparent text-sm font-semibold text-white outline-none [&>option]:text-ink"
                    id={id}
                    onChange={(event) => change(event.target.value)}
                    title={t('stores.switchTo')}
                    value={current?.slug ?? COMPANY}
                >
                    {(canOpenCompany || !current) && <option value={COMPANY}>{t('stores.company')}</option>}
                    {stores.map((store) => (
                        <option key={store.slug} value={store.slug}>
                            {isInactiveStore(store) ? t('stores.inactiveOption', { store: store.name }) : store.name}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}
