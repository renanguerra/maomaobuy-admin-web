'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FileUp, Plus, TicketPercent, Wallet, Zap } from 'lucide-react';
import { canWrite } from '@/components/admin/AdminSidebar/roles';
import { SectionCard } from '@/components/admin/SectionCard';
import { useAdminStore, useIsBrStore } from '@/components/admin/StoreContext';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SearchInput } from '@/components/ui/SearchInput';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { storeHref } from '@/services/admin/store-paths';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { AdminUser, Page } from '@/types/api';

/**
 * Ações rápidas do Início (novo painel, 22/12/2026): as mesmas do Ctrl+K, à
 * vista. Cada uma só aparece para quem pode fazê-la e na loja onde existe.
 */
export function QuickActions() {
    const { t } = useTranslation();
    const { current } = useAdminStore();
    const slug = current?.slug ?? null;
    const isBr = useIsBrStore();
    const { admin } = useAdminAccountAuth();
    const role = admin?.role;
    const [picking, setPicking] = useState(false);

    const links = [
        // Pedido montado pela equipe, cupom e crédito manual só existem na BR (fase 5).
        isBr && { href: '/admin/pedidos/novo', icon: Plus, label: t('home.actions.newOrder'), primary: true },
        canWrite(role, 'products') && {
            href: '/admin/produtos/novo',
            icon: Plus,
            label: t('home.actions.newProduct'),
            primary: true,
        },
        canWrite(role, 'products') && {
            href: '/admin/produtos/importar',
            icon: FileUp,
            label: t('home.actions.importProducts'),
            primary: false,
        },
        isBr &&
            canWrite(role, 'coupons') && {
                href: '/admin/cupons',
                icon: TicketPercent,
                label: t('home.actions.newCoupon'),
                primary: false,
            },
    ].filter((link) => link !== false);
    const canCredit = isBr && (role === 'FINANCE' || role === 'SUPERADMIN');

    return (
        <SectionCard icon={<Zap aria-hidden="true" />} title={t('home.actions.title')}>
            <div className="flex flex-wrap gap-2">
                {links.map((link) => (
                    <ButtonLink
                        href={storeHref(slug, link.href)}
                        key={link.href}
                        leadingIcon={<link.icon className="h-4 w-4" aria-hidden="true" />}
                        variant={link.primary ? 'primary' : 'secondary'}
                    >
                        {link.label}
                    </ButtonLink>
                ))}
                {canCredit && (
                    <Button
                        leadingIcon={<Wallet className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setPicking(true)}
                        variant="secondary"
                    >
                        {t('home.actions.credit')}
                    </Button>
                )}
            </div>
            {picking && <CustomerPicker slug={slug} onClose={() => setPicking(false)} />}
        </SectionCard>
    );
}

/** Escolhe o cliente do crédito manual; a ficha dele abre já no diálogo (`?acao=creditar`). */
function CustomerPicker({ slug, onClose }: { slug: string | null; onClose: () => void }) {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const [result, setResult] = useState<{ term: string; users: AdminUser[]; failed: boolean }>();
    const term = search.trim();

    useEffect(() => {
        if (term.length < 2) return;
        const controller = new AbortController();
        const query = new URLSearchParams({ search: term, limit: '8' }).toString();
        api<Page<AdminUser>>(`/users?${query}`, { signal: controller.signal }).then(
            (page) => setResult({ term, users: page.data, failed: false }),
            () => {
                if (!controller.signal.aborted) setResult({ term, users: [], failed: true });
            },
        );
        return () => controller.abort();
    }, [term]);

    const ready = term.length >= 2 && result?.term === term;

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={t('home.actions.creditPicker.description')}
            onClose={onClose}
            open
            title={t('home.actions.creditPicker.title')}
        >
            <SearchInput
                clearLabel={t('common.actions.clearSearch')}
                label={t('home.actions.creditPicker.search')}
                onChange={setSearch}
                placeholder={t('home.actions.creditPicker.placeholder')}
                value={search}
            />
            {ready && result.failed && (
                <p className="m-0 mt-3 text-sm text-muted dark:text-night-muted">{t('common.errors.generic')}</p>
            )}
            {ready && !result.failed && result.users.length === 0 && (
                <p className="m-0 mt-3 text-sm text-muted dark:text-night-muted">
                    {t('home.actions.creditPicker.empty')}
                </p>
            )}
            {ready && result.users.length > 0 && (
                <ul className="m-0 mt-3 grid list-none gap-1 p-0">
                    {result.users.map((user) => (
                        <li key={user.id}>
                            <Link
                                className="block rounded-lg border border-line px-3 py-2 no-underline transition hover:border-brand-300 dark:border-night-line"
                                href={storeHref(slug, `/admin/usuarios/${user.id}?acao=creditar`)}
                                onClick={onClose}
                            >
                                <span className="block text-sm font-semibold text-ink dark:text-night-text">
                                    {user.name}
                                </span>
                                <span className="block truncate text-xs text-muted dark:text-night-muted">
                                    @{user.username} · {user.email}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </Modal>
    );
}
