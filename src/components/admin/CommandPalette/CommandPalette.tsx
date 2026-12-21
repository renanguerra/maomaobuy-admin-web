'use client';

import { useAdminStore, useIsBrStore } from '@/components/admin/StoreContext';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
    Boxes,
    ArrowLeftRight,
    ClipboardList,
    CornerDownLeft,
    History,
    LoaderCircle,
    Package,
    Plus,
    Search,
    Settings,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { describeSetting, KNOWN_SETTING_KEYS } from '@/app/admin/empresa/configuracoes/settings-catalog';
import { isCompanyPath, visibleAreas } from '@/components/admin/AdminSidebar/menu';
import { canSeeMenuItem } from '@/components/admin/AdminSidebar/roles';
import { useTranslation } from '@/i18n/LanguageProvider';
import { normalize } from '@/services/admin/normalize';
import { rememberEntry, useRecentEntries, type RecentEntry } from '@/services/admin/panel-prefs';
import { api } from '@/services/api';
import { parseAdminPath, storeHref } from '@/services/admin/store-paths';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import {
    orderStatusLabel,
    packageStatusLabel,
    type AdminOrder,
    type AdminPackage,
    type AdminProduct,
    type AdminUser,
    type Page,
} from '@/types/api';

type GroupKey =
    'recent' | 'stores' | 'actions' | 'screens' | 'settings' | 'orders' | 'packages' | 'customers' | 'products';
type RemoteKey = 'orders' | 'packages' | 'customers' | 'products';

interface PaletteEntry extends RecentEntry {
    icon: LucideIcon;
    /** Ação ou troca de loja: não entra nos últimos acessos. */
    transient?: boolean;
}

interface PaletteGroup {
    key: GroupKey;
    entries: readonly PaletteEntry[];
}

/** As listas pedem ao menos dois caracteres; abaixo disso só telas e ações. */
const MIN_REMOTE_LENGTH = 2;
const REMOTE_DELAY_MS = 300;
const REMOTE_LIMIT = 5;
const REMOTE_KEYS: readonly RemoteKey[] = ['orders', 'packages', 'customers', 'products'];
const LOCAL_LIMIT = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Duas letras casam com quase toda chave técnica. */
const MIN_SETTINGS_LENGTH = 3;

/**
 * Busca geral (Ctrl+K): telas, ações e configurações saem do próprio menu;
 * pedidos, pacotes, clientes e produtos, da busca que cada lista já tem. Só
 * mostra o que o papel alcança pelo menu.
 */
export function CommandPalette({ onClose }: { onClose: () => void }) {
    const { t } = useTranslation();
    const isBr = useIsBrStore();
    const { stores, current, logicalPath } = useAdminStore();
    const slug = current?.slug ?? null;
    const features = current?.features ?? null;
    const router = useRouter();
    const { admin } = useAdminAccountAuth();
    const role = admin?.role;
    const recents = useRecentEntries(admin?.id);
    const [text, setText] = useState('');
    // Pelo endereço e não pela posição: resultado que chega depois não troca a escolha.
    const [selectedKey, setSelectedKey] = useState<string>();
    const [remote, setRemote] = useState<{ term: string; groups: PaletteGroup[]; failed: boolean }>();
    const baseId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const term = text.trim();
    const searchesRemote = term.length >= MIN_REMOTE_LENGTH;

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        document.body.dataset.dialogOpen = 'true';
        inputRef.current?.focus();
        return () => {
            delete document.body.dataset.dialogOpen;
            previouslyFocused?.focus?.();
        };
    }, []);

    useEffect(() => {
        if (!searchesRemote) return;
        const controller = new AbortController();
        const timeout = setTimeout(() => {
            const query = new URLSearchParams({ search: term, limit: String(REMOTE_LIMIT) }).toString();
            const fetchers: Record<RemoteKey, () => Promise<PaletteEntry[]>> = {
                orders: () =>
                    api<Page<AdminOrder>>(`/orders?${query}`, { signal: controller.signal }).then((page) =>
                        page.data.map((order) => ({
                            href: `/admin/pedidos/${order.id}`,
                            icon: ClipboardList,
                            title: `#${order.id.slice(0, 8)} · ${order.userName}`,
                            meta: [order.items[0]?.productName, orderStatusLabel(order.status)]
                                .filter(Boolean)
                                .join(' · '),
                        })),
                    ),
                packages: () =>
                    api<Page<AdminPackage>>(`/packages?${query}`, { signal: controller.signal }).then((page) =>
                        page.data.map((pkg) => ({
                            href: `/admin/pacotes/${pkg.id}`,
                            icon: Boxes,
                            title: `${pkg.packageCode} · ${pkg.userName}`,
                            meta: packageStatusLabel(pkg.status),
                        })),
                    ),
                customers: () =>
                    api<Page<AdminUser>>(`/users?${query}`, { signal: controller.signal }).then((page) =>
                        page.data.map((user) => ({
                            href: `/admin/usuarios/${user.id}`,
                            icon: Users,
                            title: user.name,
                            meta: `@${user.username} · ${user.email}`,
                        })),
                    ),
                products: () =>
                    api<Page<AdminProduct>>(`/products?${query}`, { signal: controller.signal }).then((page) =>
                        page.data.map((product) => ({
                            // O endereço de loja leva sozinho à CoinShop ou ao Leve junto.
                            href: `/admin/produtos/${product.id}`,
                            icon: Package,
                            title: product.name,
                        })),
                    ),
            };
            const menuKey = {
                orders: 'orders',
                packages: 'packages',
                customers: 'users',
                products: 'products',
            } as const;
            const keys = REMOTE_KEYS.filter((key) => canSeeMenuItem(role, menuKey[key]));
            void Promise.allSettled(keys.map((key) => fetchers[key]())).then((results) => {
                if (controller.signal.aborted) return;
                setRemote({
                    term,
                    failed: results.some((result) => result.status === 'rejected'),
                    groups: results.flatMap((result, index) =>
                        result.status === 'fulfilled' && result.value.length > 0
                            ? [{ key: keys[index], entries: result.value }]
                            : [],
                    ),
                });
            });
        }, REMOTE_DELAY_MS);
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [role, searchesRemote, term]);

    const localGroups = useMemo<PaletteGroup[]>(() => {
        /** Último acesso de outra loja diz de qual é (o endereço guarda a loja). */
        function recentMeta(entry: RecentEntry): string | undefined {
            const entryStore = parseAdminPath(entry.href.split(/[?#]/)[0]).store;
            if (!entryStore || entryStore === slug) return entry.meta;
            const name = stores?.find((store) => store.slug === entryStore)?.name ?? entryStore;
            return [entry.meta, name].filter(Boolean).join(' · ');
        }
        // As mesmas telas do menu (papel, recursos da loja e "só BR"), dos dois
        // contextos; as da empresa dizem que são da empresa.
        const companyMeta = t('stores.company');
        const items = visibleAreas(role, features, isBr, stores?.length ?? 0).flatMap((area) => area.items);
        const screens: PaletteEntry[] = items.map((item) => ({
            href: item.href,
            icon: item.icon,
            title: t(`sidebar.items.${item.key}`),
            meta: isCompanyPath(item.href) ? companyMeta : undefined,
        }));
        // As abas de Frete também são telas que se procura pelo nome.
        if (canSeeMenuItem(role, 'freight'))
            screens.push(
                {
                    href: '/admin/empresa/embalagens',
                    icon: Boxes,
                    title: t('freightTabs.shippingBoxes'),
                    meta: companyMeta,
                },
                {
                    href: '/admin/empresa/transportadoras',
                    icon: Boxes,
                    title: t('freightTabs.carriers'),
                    meta: companyMeta,
                },
            );
        // Pedido montado pela equipe só existe na BR (fase 5).
        const actions: PaletteEntry[] = isBr
            ? [{ href: '/admin/pedidos/novo', icon: Plus, title: t('palette.actions.newOrder'), transient: true }]
            : [];
        if (canSeeMenuItem(role, 'products'))
            actions.push(
                { href: '/admin/produtos/novo', icon: Plus, title: t('palette.actions.newProduct'), transient: true },
                {
                    href: '/admin/produtos/importar',
                    icon: Plus,
                    title: t('palette.actions.importProducts'),
                    transient: true,
                },
            );
        if (canSeeMenuItem(role, 'suppliers'))
            actions.push({
                href: '/admin/empresa/fornecedores/novo',
                icon: Plus,
                title: t('palette.actions.newSupplier'),
                transient: true,
            });
        if (canSeeMenuItem(role, 'freight'))
            actions.push({
                href: '/admin/empresa/frete/simular',
                icon: Plus,
                title: t('palette.actions.simulateFreight'),
                transient: true,
            });
        if (isBr && canSeeMenuItem(role, 'coupons'))
            actions.push({
                href: '/admin/cupons',
                icon: Plus,
                title: t('palette.actions.newCoupon'),
                transient: true,
            });
        // Código colado (id do pedido, pacote ou cliente): abre direto, sem
        // depender da busca por texto.
        const pastedId = UUID.test(term) ? term.toLowerCase() : null;
        const idEntries: PaletteEntry[] = pastedId
            ? [
                  { href: `/admin/pedidos/${pastedId}`, icon: ClipboardList, title: t('palette.actions.openOrderId'), meta: pastedId.slice(0, 8), transient: true },
                  { href: `/admin/pacotes/${pastedId}`, icon: Boxes, title: t('palette.actions.openPackageId'), meta: pastedId.slice(0, 8), transient: true },
                  { href: `/admin/usuarios/${pastedId}`, icon: Users, title: t('palette.actions.openCustomerId'), meta: pastedId.slice(0, 8), transient: true },
              ]
            : [];
        // Trocar de loja leva à mesma tela na outra loja, como o seletor.
        const storeSwitches: PaletteEntry[] = (stores ?? [])
            .filter((store) => store.slug !== slug)
            .map((store) => ({
                href: current ? storeHref(store.slug, logicalPath) : `/admin/${store.slug}`,
                icon: ArrowLeftRight,
                title: t('palette.actions.goToStore', { store: store.name }),
                transient: true,
            }));
        const settings: PaletteEntry[] = canSeeMenuItem(role, 'settings')
            ? KNOWN_SETTING_KEYS.map((key) => ({
                  href: `/admin/empresa/configuracoes#${key}`,
                  icon: Settings,
                  title: describeSetting(key, t).name,
                  meta: key,
              }))
            : [];

        const needle = normalize(term);
        if (!needle) {
            return [
                {
                    key: 'recent',
                    entries: recents.map((entry) => ({ ...entry, icon: History, meta: recentMeta(entry) })),
                },
                { key: 'stores', entries: storeSwitches },
                { key: 'actions', entries: actions },
                { key: 'screens', entries: screens },
            ];
        }
        const matching = (entries: PaletteEntry[]) =>
            entries
                .filter((entry) => normalize(`${entry.title} ${entry.meta ?? ''}`).includes(needle))
                .slice(0, LOCAL_LIMIT);
        if (idEntries.length > 0) return [{ key: 'actions', entries: idEntries }];
        return [
            { key: 'screens', entries: matching(screens) },
            { key: 'stores', entries: matching(storeSwitches) },
            { key: 'actions', entries: matching(actions) },
            { key: 'settings', entries: needle.length >= MIN_SETTINGS_LENGTH ? matching(settings) : [] },
        ];
    }, [current, features, isBr, logicalPath, recents, role, slug, stores, t, term]);

    const remoteReady = searchesRemote && remote?.term === term;
    const loading = searchesRemote && !remoteReady;
    // Configuração fica por último: quem busca um nome quer o cliente primeiro.
    const groups = [
        ...localGroups.filter((group) => group.key !== 'settings'),
        ...(remoteReady ? remote.groups : []),
        ...localGroups.filter((group) => group.key === 'settings'),
    ].filter((group) => group.entries.length > 0);
    const flat = groups.flatMap((group) =>
        group.entries.map((entry) => ({ entry, key: `${group.key}:${entry.href}` })),
    );
    const active = Math.max(
        0,
        flat.findIndex(({ key }) => key === selectedKey),
    );

    function open(entry: PaletteEntry) {
        // Endereço com a loja: o último acesso abre na loja em que foi visto,
        // e não na loja de onde se clica (o `proxy.ts` usaria o Referer).
        const href = storeHref(slug, entry.href);
        // Ação não é lugar: "Novo pedido" já está sempre à mão.
        if (!entry.transient) {
            const meta = entry.icon === History ? undefined : entry.meta;
            const saved = recents.find((recent) => recent.href === entry.href);
            rememberEntry(admin?.id, {
                href,
                title: entry.title,
                ...((saved?.meta ?? meta) && { meta: saved?.meta ?? meta }),
            });
        }
        onClose();
        router.push(href);
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
        } else if (event.key === 'Tab') {
            // Um campo só: as opções são percorridas com as setas.
            event.preventDefault();
        } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && flat.length > 0) {
            event.preventDefault();
            const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length;
            setSelectedKey(flat[next].key);
            listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
        } else if (event.key === 'Enter' && !event.nativeEvent.isComposing && flat[active]) {
            event.preventDefault();
            open(flat[active].entry);
        }
    }

    const offsets = groups.map((_, index) =>
        groups.slice(0, index).reduce((sum, group) => sum + group.entries.length, 0),
    );

    return (
        <div
            className="fixed inset-0 z-50 flex justify-center bg-warm-950/45 px-4 pt-[10vh] pb-4 backdrop-blur-[2px] dark:bg-black/65"
            role="presentation"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                className="mm-card flex max-h-full w-full max-w-xl flex-col self-start overflow-hidden"
                role="dialog"
                aria-modal="true"
                aria-label={t('palette.title')}
                onKeyDown={handleKeyDown}
            >
                <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 dark:border-night-line">
                    {loading ? (
                        <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                    ) : (
                        <Search className="h-4 w-4 shrink-0 text-muted dark:text-night-muted" aria-hidden="true" />
                    )}
                    <input
                        className="min-h-13 min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-muted dark:text-night-text dark:placeholder:text-night-muted"
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        autoComplete="off"
                        spellCheck={false}
                        aria-activedescendant={flat[active] ? `${baseId}-${active}` : undefined}
                        aria-controls={`${baseId}-list`}
                        aria-expanded={flat.length > 0}
                        aria-label={t('palette.title')}
                        maxLength={120}
                        placeholder={t('palette.placeholder')}
                        value={text}
                        onChange={(event) => {
                            setText(event.target.value);
                            setSelectedKey(undefined);
                        }}
                    />
                    <button
                        className="min-h-9 shrink-0 cursor-pointer rounded-md border-0 bg-transparent px-2 text-xs font-semibold text-muted hover:text-ink dark:text-night-muted dark:hover:text-night-text"
                        type="button"
                        tabIndex={-1}
                        onClick={onClose}
                    >
                        {t('common.closeAria')}
                    </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-2" id={`${baseId}-list`} ref={listRef} role="listbox">
                    {groups.map((group, groupIndex) => (
                        <div
                            className="mb-2 last:mb-0"
                            key={group.key}
                            role="group"
                            aria-label={t(`palette.groups.${group.key}`)}
                        >
                            <p
                                className="m-0 px-2.5 py-1 text-xs font-semibold text-muted dark:text-night-muted"
                                aria-hidden="true"
                            >
                                {t(`palette.groups.${group.key}`)}
                            </p>
                            {group.entries.map((entry, entryIndex) => {
                                const index = offsets[groupIndex] + entryIndex;
                                const isActive = index === active;
                                return (
                                    <div
                                        aria-selected={isActive}
                                        className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 ${
                                            isActive ? 'bg-brand-50 dark:bg-night-brand' : ''
                                        }`}
                                        data-index={index}
                                        id={`${baseId}-${index}`}
                                        key={`${group.key}:${entry.href}`}
                                        role="option"
                                        onClick={() => open(entry)}
                                        onMouseMove={() => setSelectedKey(flat[index].key)}
                                    >
                                        <entry.icon
                                            className="h-4 w-4 shrink-0 text-muted dark:text-night-muted"
                                            aria-hidden={true}
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-ink dark:text-night-text">
                                                {entry.title}
                                            </span>
                                            {entry.meta && (
                                                <span className="block truncate text-xs text-muted dark:text-night-muted">
                                                    {entry.meta}
                                                </span>
                                            )}
                                        </span>
                                        {isActive && (
                                            <CornerDownLeft
                                                className="h-3.5 w-3.5 shrink-0 text-muted dark:text-night-muted"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                    <p className="m-0 px-2.5 py-2 text-sm text-muted empty:hidden dark:text-night-muted" role="status">
                        {loading
                            ? t('palette.loading')
                            : remoteReady && remote.failed
                              ? t('palette.partialError')
                              : flat.length === 0
                                ? t('palette.empty')
                                : null}
                    </p>
                </div>
            </div>
        </div>
    );
}
