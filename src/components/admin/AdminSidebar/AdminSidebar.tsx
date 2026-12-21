'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    ArrowUpRight,
    ChevronDown,
    ChevronRight,
    LoaderCircle,
    LogOut,
    Pin,
    PinOff,
    Search,
} from 'lucide-react';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useTranslation } from '@/i18n/LanguageProvider';
import {
    clearRecentEntries,
    getWorkHref,
    MAX_PINS,
    rememberWorkHref,
    usePinnedItems,
} from '@/services/admin/panel-prefs';
import { clearPendingCounts, usePendingCounts, type MenuBadgeCount } from '@/services/admin/pending-counts';
import { logoutAdminAccount, useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { MenuArea, MenuAreaKey, MenuItem } from './AdminSidebar.types';
import {
    areaOfPath,
    dailyCompanyItems,
    FOOTER_AREA,
    homeHref,
    initials,
    isCompanyPath,
    isMenuItemActive,
    visibleAreas,
} from './menu';
import { useAdminStore, useIsBrStore } from '@/components/admin/StoreContext';
import { storeHref } from '@/services/admin/store-paths';
import { StoreSwitcher } from './StoreSwitcher';

export interface AdminSidebarProps {
    /** Chamado ao navegar — fecha a gaveta no celular. */
    onNavigate?: () => void;
    /** Abre a busca geral (a mesma do Ctrl+K). */
    onSearch: () => void;
}

/**
 * Navegação do painel. O mesmo componente serve à barra fixa do desktop e à
 * gaveta do celular, então o estado de "onde estou" nunca diverge entre os
 * dois tamanhos de tela.
 *
 * Dois contextos (19/12/2026): a loja do endereço e a Empresa. Cada um mostra
 * só as suas áreas; o que a loja usa da empresa no dia a dia fica no grupo
 * "Da empresa", marcado, porque o clique sai da loja. As áreas ficam sempre à
 * vista e abrem no lugar; a da tela atual já vem aberta. Os ajustes de cada
 * contexto trocam a barra inteira, porque se entra lá de vez em quando e fica
 * um tempo.
 */
export function AdminSidebar({ onNavigate, onSearch }: AdminSidebarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const { t } = useTranslation();
    // O menu compara com o caminho sem a loja (`/admin/pedidos`) e monta os
    // links com a loja do endereço (fase 1, A10a).
    const { current: store, stores, logicalPath, lastStore } = useAdminStore();
    const slug = store?.slug ?? null;
    const isBr = useIsBrStore();
    const { admin } = useAdminAccountAuth();
    const { counts } = usePendingCounts();
    const { pins, toggle } = usePinnedItems(admin?.id);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const scope = isCompanyPath(logicalPath) ? 'company' : 'store';
    const inCompany = scope === 'company';
    const footerKey = FOOTER_AREA[scope];
    const currentArea = areaOfPath(logicalPath);
    const inSettings = currentArea === footerKey;
    // Abrir ou fechar uma área à mão vale até a próxima troca de área.
    const [manual, setManual] = useState<{ area: MenuAreaKey; open: Partial<Record<MenuAreaKey, boolean>> }>({
        area: currentArea,
        open: {},
    });
    const manualOpen = manual.area === currentArea ? manual.open : {};

    useEffect(() => {
        // "Voltar" leva à última tela de trabalho da loja (nem ajustes, nem empresa).
        if (!inSettings && !inCompany) rememberWorkHref(`${pathname}${window.location.search}`);
    }, [inCompany, inSettings, pathname]);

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

    const name = admin?.name ?? t('sidebar.accountFallback');
    const home = storeHref(slug, homeHref(admin?.role));
    const areas = visibleAreas(admin?.role, store?.features ?? null, isBr, stores?.length ?? 0).filter(
        (area) => area.scope === scope,
    );
    const workAreas = areas.filter((area) => area.key !== footerKey);
    const settingsArea = areas.find((area) => area.key === footerKey);
    const fromCompany = inCompany ? [] : dailyCompanyItems(admin?.role);
    // Fixado só aparece no contexto dele (um fixado da loja não serve na empresa).
    const pinnable = [...areas.flatMap((area) => area.items), ...fromCompany];
    const pinnedItems = pins.flatMap((pin) => {
        const item = pinnable.find((candidate) => candidate.key === pin);
        return item ? [item] : [];
    });
    const backHref = inCompany ? (getWorkHref() ?? (lastStore ? `/admin/${lastStore.slug}` : '/admin')) : null;

    function badgeOf(item: MenuItem): MenuBadgeCount {
        return (item.badge && counts?.[item.badge]) || { count: 0, overdue: 0 };
    }

    function areaBadge(area: MenuArea): MenuBadgeCount {
        return area.items.reduce(
            (sum, item) => {
                const badge = badgeOf(item);
                return { count: sum.count + badge.count, overdue: sum.overdue + badge.overdue };
            },
            { count: 0, overdue: 0 },
        );
    }

    function renderItem(item: MenuItem) {
        const label = t(`sidebar.items.${item.key}`);
        const pinned = pins.includes(item.key);
        return (
            <MenuLink
                active={isMenuItemActive(item, logicalPath)}
                badge={badgeOf(item)}
                href={storeHref(slug, item.href)}
                item={item}
                leavesStore={!inCompany && isCompanyPath(item.href)}
                leavesStoreLabel={t('sidebar.leavesStore')}
                key={item.key}
                label={label}
                pendingLabel={t('sidebar.pendingAria')}
                pinned={pinned}
                canPin={pinned || pins.length < MAX_PINS}
                pinLabel={t(pinned ? 'sidebar.unpin' : 'sidebar.pin', { item: label })}
                onNavigate={onNavigate}
                onTogglePin={() => toggle(item.key)}
            />
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col bg-brand-800 text-white dark:bg-night-deep">
            <Link
                className="flex items-center gap-3 px-4 pt-3 pb-2.5 text-inherit no-underline"
                href={home}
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
                <span className="min-w-0">
                    <strong className="block truncate text-sm">{t('sidebar.brandName')}</strong>
                    <span className="mt-0.5 block truncate text-xs text-white/70">{t('sidebar.brandTagline')}</span>
                </span>
            </Link>

            <StoreSwitcher onNavigate={onNavigate} />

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

            <nav
                className="mm-scroll-x min-h-0 flex-1 overflow-y-auto px-2.5 pb-3"
                aria-label={t('sidebar.areasLabel')}
            >
                {inSettings && settingsArea ? (
                    <>
                        <Link
                            className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold text-white/80 no-underline transition hover:bg-white/8 hover:text-white"
                            href={inCompany ? '/admin/empresa' : (getWorkHref() ?? home)}
                        >
                            <ArrowLeft className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                            {t(inCompany ? 'sidebar.backToCompany' : 'sidebar.backToPanel')}
                        </Link>
                        <h2 className="mt-4 mb-1.5 px-2.5 text-sm font-bold text-white">
                            {t(`sidebar.areas.${footerKey}`)}
                        </h2>
                        <ul className="m-0 grid list-none gap-0.5 p-0">{settingsArea.items.map(renderItem)}</ul>
                    </>
                ) : (
                    <>
                        {backHref && (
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
                        {pinnedItems.length > 0 && (
                            <section className="mb-2">
                                <h2 className="mt-0 mb-1.5 px-2.5 text-xs font-semibold text-white/70">
                                    {t('sidebar.pinned')}
                                </h2>
                                <ul className="m-0 grid list-none gap-0.5 p-0">{pinnedItems.map(renderItem)}</ul>
                            </section>
                        )}
                        {workAreas.map((area) => {
                            // Início da empresa: um item só, sem cabeçalho de área.
                            if (area.key === 'companyHome')
                                return (
                                    <ul className="m-0 mb-1 grid list-none gap-0.5 p-0" key={area.key}>
                                        {area.items.map(renderItem)}
                                    </ul>
                                );
                            const open = manualOpen[area.key] ?? area.key === currentArea;
                            return (
                                <AreaSection
                                    area={area}
                                    badge={areaBadge(area)}
                                    current={area.key === currentArea}
                                    key={area.key}
                                    label={t(`sidebar.areas.${area.key}`)}
                                    open={open}
                                    pendingLabel={t('sidebar.pendingAria')}
                                    onToggle={() =>
                                        setManual((current) => ({
                                            area: currentArea,
                                            open: {
                                                ...(current.area === currentArea ? current.open : {}),
                                                [area.key]: !open,
                                            },
                                        }))
                                    }
                                >
                                    {area.items.map(renderItem)}
                                </AreaSection>
                            );
                        })}
                        {fromCompany.length > 0 && (
                            <section className="mt-2 border-t border-white/12 pt-2">
                                <h2 className="mt-0 mb-1.5 px-2.5 text-xs font-semibold text-white/70">
                                    {t('sidebar.areas.fromCompany')}
                                </h2>
                                <ul className="m-0 grid list-none gap-0.5 p-0">{fromCompany.map(renderItem)}</ul>
                            </section>
                        )}
                    </>
                )}
            </nav>

            {!inSettings && settingsArea && (
                <div className="shrink-0 border-t border-white/12 px-2.5 py-1.5">
                    <Link
                        className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold text-white/80 no-underline transition hover:bg-white/8 hover:text-white"
                        href={storeHref(slug, settingsArea.items[0].href)}
                    >
                        <settingsArea.icon className="h-4.5 w-4.5 shrink-0" aria-hidden={true} />
                        <span className="flex-1">{t(`sidebar.areas.${footerKey}`)}</span>
                        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </Link>
                </div>
            )}

            <div className="shrink-0 border-t border-white/12 p-2.5">
                <div className="flex items-center gap-2.5 px-1.5 py-1">
                    <span
                        className="mm-display grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold"
                        aria-hidden="true"
                    >
                        {initials(name)}
                    </span>
                    <div className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{name}</strong>
                        <span className="block truncate text-xs text-white/70">{admin?.email ?? t('common.dash')}</span>
                    </div>
                </div>

                <div className="mt-1 flex items-center gap-2">
                    <ThemeToggle variant="inverted" />
                    <LanguageSwitcher className="min-w-0 flex-1" variant="inverted" />
                    <button
                        className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-white/20 bg-white/10 transition hover:bg-white/18 disabled:cursor-not-allowed disabled:opacity-60"
                        type="button"
                        onClick={logout}
                        disabled={isLoggingOut}
                        aria-busy={isLoggingOut}
                        title={t('sidebar.signOut')}
                    >
                        {isLoggingOut ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                            <LogOut className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span className="sr-only">{isLoggingOut ? t('sidebar.signingOut') : t('sidebar.signOut')}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}

function AreaSection({
    area,
    label,
    open,
    current,
    badge,
    pendingLabel,
    onToggle,
    children,
}: {
    area: MenuArea;
    label: string;
    open: boolean;
    current: boolean;
    badge: MenuBadgeCount;
    pendingLabel: string;
    onToggle: () => void;
    children: ReactNode;
}) {
    const Icon = area.icon;
    // A barra existe duas vezes na página (fixa e gaveta): id próprio em cada uma.
    const panelId = useId();

    return (
        <section>
            <h2 className="m-0">
                <button
                    className={`flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 pointer-coarse:min-h-11 bg-transparent px-2.5 text-left text-sm font-bold transition hover:bg-white/8 ${
                        current ? 'text-white' : 'text-white/80'
                    }`}
                    type="button"
                    aria-controls={panelId}
                    aria-expanded={open}
                    onClick={onToggle}
                >
                    <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden={true} />
                    <span className="flex-1 truncate">{label}</span>
                    {/* Aberta, cada item mostra o seu selo; o da área seria o mesmo número duas vezes. */}
                    {!open && <CountBadge badge={badge} pendingLabel={pendingLabel} />}
                    <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
                        aria-hidden="true"
                    />
                </button>
            </h2>
            <ul className="m-0 mb-1 grid list-none gap-px p-0 pl-3" hidden={!open} id={panelId}>
                {children}
            </ul>
        </section>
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
    item,
    href,
    leavesStore,
    leavesStoreLabel,
    label,
    active,
    badge,
    pendingLabel,
    pinned,
    canPin,
    pinLabel,
    onNavigate,
    onTogglePin,
}: {
    item: MenuItem;
    /** Endereço já com a loja. */
    href: string;
    /** Tela da empresa no menu da loja: marcada, porque o clique sai da loja. */
    leavesStore: boolean;
    leavesStoreLabel: string;
    label: string;
    active: boolean;
    /** Parte de `count` que passou do prazo deixa o selo vermelho. */
    badge: MenuBadgeCount;
    pendingLabel: string;
    pinned: boolean;
    canPin: boolean;
    pinLabel: string;
    onNavigate?: () => void;
    onTogglePin: () => void;
}) {
    const Icon = item.icon;
    const PinIcon = pinned ? PinOff : Pin;

    return (
        <li className="group relative">
            <Link
                className={`flex min-h-9 items-center gap-2.5 rounded-lg pr-9 pointer-coarse:min-h-11 pl-2.5 text-sm font-semibold no-underline transition ${
                    active ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/8 hover:text-white'
                }`}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={onNavigate}
            >
                <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden={true} />
                <span className="flex-1 truncate">
                    {label}
                    {leavesStore && <span className="sr-only"> ({leavesStoreLabel})</span>}
                </span>
                {leavesStore && <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-white/60" aria-hidden="true" />}
                <CountBadge badge={badge} pendingLabel={pendingLabel} />
            </Link>
            {canPin && (
                <button
                    className="absolute top-1/2 right-1 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-white/70 opacity-0 transition group-hover:opacity-100 hover:bg-white/15 hover:text-white focus-visible:opacity-100 pointer-coarse:opacity-60"
                    type="button"
                    aria-label={pinLabel}
                    aria-pressed={pinned}
                    title={pinLabel}
                    onClick={onTogglePin}
                >
                    <PinIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            )}
        </li>
    );
}
