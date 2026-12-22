'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowLeftRight, Building2, ChevronUp, LoaderCircle, LogOut, Search } from 'lucide-react';
import { isInactiveStore, useAdminStore, useMenuStore } from '@/components/admin/StoreContext';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useTranslation } from '@/i18n/LanguageProvider';
import { clearRecentEntries, getWorkHref, rememberWorkHref } from '@/services/admin/panel-prefs';
import { clearPendingCounts, usePendingCounts, type MenuBadgeCount } from '@/services/admin/pending-counts';
import { storeHref } from '@/services/admin/store-paths';
import { logoutAdminAccount, useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { MenuItem } from './AdminSidebar.types';
import {
    homeHref,
    initials,
    isMenuEntryActive,
    menuEntries,
    menuScopeOfPath,
    storeSettingsEntry,
    type MenuContext,
    type MenuEntry,
} from './menu';

export interface AdminSidebarProps {
    /** Chamado ao navegar — fecha a gaveta no celular. */
    onNavigate?: () => void;
    /** Abre a busca geral (a mesma do Ctrl+K). */
    onSearch: () => void;
}

/**
 * Navegação do painel (novo painel, 22/12/2026). O mesmo componente serve à
 * barra fixa do desktop e à gaveta do celular.
 *
 * Uma lista só, igual para todo mundo: o dia a dia da loja, com Frete e
 * Fornecedores. Ajustes da loja é a engrenagem do rodapé e não troca a barra.
 * Trocar de loja e entrar na Empresa ficam no menu da conta (avatar), de
 * propósito um passo mais longe: quase nunca se faz.
 */
export function AdminSidebar({ onNavigate, onSearch }: AdminSidebarProps) {
    const pathname = usePathname();
    const { t } = useTranslation();
    const { stores, logicalPath, lastStore } = useAdminStore();
    // Frete e Fornecedores moram na empresa, mas abrem com o menu da loja.
    const { store: menuStore, isBr } = useMenuStore();
    const slug = menuStore?.slug ?? null;
    const { admin } = useAdminAccountAuth();
    const { counts } = usePendingCounts();

    const scope = menuScopeOfPath(logicalPath);
    const inCompany = scope === 'company';
    const context: MenuContext = {
        role: admin?.role,
        features: menuStore?.features ?? null,
        isBr,
        storeCount: stores?.length ?? 0,
    };
    const entries = menuEntries(scope, context);
    const settings = inCompany ? null : storeSettingsEntry(context);
    const companyEntries = menuEntries('company', context);

    useEffect(() => {
        // "Voltar para a loja" (na Empresa) leva à última tela da loja.
        if (!inCompany) rememberWorkHref(`${pathname}${window.location.search}`);
    }, [inCompany, pathname]);

    const home = storeHref(slug, homeHref());
    const backHref = getWorkHref() ?? (lastStore ? `/admin/${lastStore.slug}` : '/admin');

    function badgeOf(entry: MenuEntry): MenuBadgeCount {
        return entry.items.reduce(
            (sum, item: MenuItem) => {
                const badge = (item.badge && counts?.[item.badge]) || { count: 0, overdue: 0 };
                return { count: sum.count + badge.count, overdue: sum.overdue + badge.overdue };
            },
            { count: 0, overdue: 0 },
        );
    }

    function renderEntry(entry: MenuEntry) {
        return (
            <MenuLink
                active={isMenuEntryActive(entry, logicalPath)}
                badge={badgeOf(entry)}
                href={storeHref(slug, entry.items[0].href)}
                icon={entry.icon}
                key={entry.hub}
                label={t(`sidebar.hubs.${entry.hub}`)}
                pendingLabel={t('sidebar.pendingAria')}
                onNavigate={onNavigate}
            />
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col bg-brand-800 text-white dark:bg-night-deep">
            <Link
                className="flex items-center gap-3 px-4 pt-3 pb-2.5 text-inherit no-underline"
                href={inCompany ? '/admin/empresa' : home}
                onClick={onNavigate}
            >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white p-1.5 shadow-sm">
                    <Image
                        alt="MaoMaoBuy"
                        className="h-full w-full"
                        height={40}
                        priority
                        src="/brand/logo-kit/svg/maomaobuy-symbol.svg"
                        width={40}
                    />
                </span>
                <span className="flex min-w-0 items-center gap-2">
                    {!inCompany && menuStore && (
                        <span
                            aria-hidden="true"
                            className="h-8 w-1.5 shrink-0 rounded-full"
                            style={{ background: menuStore.brandColor }}
                        />
                    )}
                    <span className="min-w-0">
                        <strong className="block truncate text-sm">
                            {inCompany ? t('stores.company') : (menuStore?.name ?? t('sidebar.brandName'))}
                        </strong>
                        <span className="mt-0.5 block truncate text-xs text-white/70">
                            {!inCompany && isInactiveStore(menuStore)
                                ? t('stores.inactive')
                                : t('sidebar.brandTagline')}
                        </span>
                    </span>
                </span>
            </Link>

            <div className="px-2.5 pb-2.5">
                <button
                    className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-white/20 bg-white/8 px-2.5 text-left text-sm text-white/80 transition hover:bg-white/15 hover:text-white"
                    type="button"
                    onClick={onSearch}
                >
                    <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1 truncate">{t('sidebar.search')}</span>
                    <kbd className="mm-data rounded border border-white/20 px-1.5 py-0.5 text-[0.65rem] text-white/70 max-lg:hidden">
                        Ctrl K
                    </kbd>
                </button>
            </div>

            <nav className="mm-scroll-x min-h-0 flex-1 overflow-y-auto px-2.5 pb-3" aria-label={t('sidebar.areasLabel')}>
                {inCompany && (
                    <Link
                        className="mb-2 flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold text-white/80 no-underline transition hover:bg-white/8 hover:text-white"
                        href={backHref}
                        onClick={onNavigate}
                    >
                        <ArrowLeft className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                            {lastStore
                                ? t('sidebar.backToStore', { store: lastStore.name })
                                : t('sidebar.backToAnyStore')}
                        </span>
                    </Link>
                )}
                <ul className="m-0 grid list-none gap-0.5 p-0">{entries.map(renderEntry)}</ul>
            </nav>

            {settings && (
                <div className="shrink-0 border-t border-white/12 px-2.5 py-1.5">
                    <ul className="m-0 grid list-none p-0">{renderEntry(settings)}</ul>
                </div>
            )}

            <AccountMenu
                canOpenCompany={companyEntries.length > 0}
                companyHref={companyEntries[0]?.items[0].href ?? '/admin/empresa'}
                inCompany={inCompany}
                onNavigate={onNavigate}
            />
        </div>
    );
}

/**
 * Menu da conta (avatar no rodapé): trocar de loja (só com mais de uma),
 * Empresa (só com alguma tela dela visível), tema, idioma e sair.
 */
function AccountMenu({
    canOpenCompany,
    companyHref,
    inCompany,
    onNavigate,
}: {
    canOpenCompany: boolean;
    companyHref: string;
    inCompany: boolean;
    onNavigate?: () => void;
}) {
    const { t } = useTranslation();
    const router = useRouter();
    const panelId = useId();
    const { admin } = useAdminAccountAuth();
    const { current, stores, logicalPath } = useAdminStore();
    const { store: menuStore } = useMenuStore();
    const [open, setOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const name = admin?.name ?? t('sidebar.accountFallback');
    const otherStores = (stores ?? []).filter((store) => store.slug !== menuStore?.slug);
    const showStores = (stores?.length ?? 0) > 1;

    async function logout() {
        setIsLoggingOut(true);
        try {
            clearRecentEntries(admin?.id);
            await logoutAdminAccount();
            clearPendingCounts();
            router.replace('/login');
            router.refresh();
        } finally {
            setIsLoggingOut(false);
        }
    }

    function go() {
        setOpen(false);
        onNavigate?.();
    }

    const rowClass =
        'flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold text-white/80 no-underline transition hover:bg-white/8 hover:text-white';

    return (
        <div className="shrink-0 border-t border-white/12 p-2.5">
            {open && (
                <div className="mb-2 grid gap-0.5 border-b border-white/12 pb-2" id={panelId}>
                    {showStores && (
                        <section aria-label={t('sidebar.switchStore')}>
                            <h2 className="mt-0 mb-1 flex items-center gap-1.5 px-2.5 text-xs font-semibold text-white/70">
                                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                                {t('sidebar.switchStore')}
                            </h2>
                            <ul className="m-0 grid list-none gap-0.5 p-0">
                                {otherStores.map((store) => (
                                    <li key={store.slug}>
                                        <Link
                                            className={rowClass}
                                            href={
                                                current && !inCompany
                                                    ? storeHref(store.slug, logicalPath)
                                                    : `/admin/${store.slug}`
                                            }
                                            onClick={go}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="h-4 w-1.5 shrink-0 rounded-full"
                                                style={{ background: store.brandColor }}
                                            />
                                            <span className="flex-1 truncate">
                                                {isInactiveStore(store)
                                                    ? t('stores.inactiveOption', { store: store.name })
                                                    : store.name}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    {canOpenCompany && !inCompany && (
                        <Link className={rowClass} href={companyHref} onClick={go}>
                            <Building2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                            <span className="flex-1">{t('sidebar.company')}</span>
                        </Link>
                    )}
                    <div className="mt-1 flex items-center gap-2 px-1">
                        <ThemeToggle variant="inverted" />
                        <LanguageSwitcher className="min-w-0 flex-1" variant="inverted" />
                    </div>
                    <button
                        className={`${rowClass} cursor-pointer border-0 bg-transparent text-left disabled:cursor-not-allowed disabled:opacity-60`}
                        type="button"
                        onClick={logout}
                        disabled={isLoggingOut}
                        aria-busy={isLoggingOut}
                    >
                        {isLoggingOut ? (
                            <LoaderCircle className="h-4.5 w-4.5 shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                            <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="flex-1">{isLoggingOut ? t('sidebar.signingOut') : t('sidebar.signOut')}</span>
                    </button>
                </div>
            )}

            <button
                aria-controls={panelId}
                aria-expanded={open}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-1.5 py-1 text-left text-white transition hover:bg-white/8"
                type="button"
                onClick={() => setOpen((value) => !value)}
            >
                <span
                    className="mm-display grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold"
                    aria-hidden="true"
                >
                    {initials(name)}
                </span>
                <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm">{name}</strong>
                    <span className="block truncate text-xs text-white/70">{t('sidebar.accountMenu')}</span>
                </span>
                <ChevronUp
                    className={`h-4 w-4 shrink-0 text-white/70 transition ${open ? '' : 'rotate-180'}`}
                    aria-hidden="true"
                />
            </button>
        </div>
    );
}

function CountBadge({ badge, pendingLabel }: { badge: MenuBadgeCount; pendingLabel: string }) {
    if (badge.count === 0) return null;
    return (
        <span
            className={`mm-data grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[0.65rem] leading-none font-bold ${
                badge.overdue > 0 ? 'bg-origin-700 text-white' : 'bg-amber-300 text-amber-950'
            }`}
        >
            {badge.count}
            <span className="sr-only"> {pendingLabel}</span>
        </span>
    );
}

function MenuLink({
    icon: Icon,
    href,
    label,
    active,
    badge,
    pendingLabel,
    onNavigate,
}: {
    icon: MenuEntry['icon'];
    /** Endereço já com a loja. */
    href: string;
    label: string;
    active: boolean;
    /** Parte de `count` que passou do prazo deixa o selo vermelho. */
    badge: MenuBadgeCount;
    pendingLabel: string;
    onNavigate?: () => void;
}) {
    return (
        <li>
            <Link
                className={`flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold no-underline transition pointer-coarse:min-h-11 ${
                    active ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/8 hover:text-white'
                }`}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={onNavigate}
            >
                <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden={true} />
                <span className="flex-1 truncate">{label}</span>
                <CountBadge badge={badge} pendingLabel={pendingLabel} />
            </Link>
        </li>
    );
}
