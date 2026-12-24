'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import type { AdminPackage, Page } from '@/types/api';

export interface PickedPackage {
    id: string;
    packageCode: string;
    /** "Fortaleza, CE · 05/12/2026", para conferir se é o envio certo. */
    detail?: string;
}

interface PackagePickerProps {
    value: PickedPackage | null;
    onChange: (picked: PickedPackage | null) => void;
}

function detailOf(pkg: AdminPackage) {
    const { locality, administrativeArea } = pkg.destination;
    const day =
        pkg.deliveredAt && new Date(pkg.deliveredAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    return [[locality, administrativeArea].filter(Boolean).join(', '), day].filter(Boolean).join(' · ');
}

/** Busca um envio já entregue pelo cliente, código ou produto. */
export function PackagePicker({ value, onChange }: PackagePickerProps) {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const [found, setFound] = useState<{ term: string; packages: AdminPackage[] }>();
    const term = search.trim();

    useEffect(() => {
        if (term.length < 2) return;
        let active = true;
        const timer = setTimeout(() => {
            const query = new URLSearchParams({ search: term, status: 'DELIVERED', limit: '8', page: '1' });
            api<Page<AdminPackage>>(`/packages?${query.toString()}`)
                .then((page) => active && setFound({ term, packages: page.data }))
                .catch(() => active && setFound({ term, packages: [] }));
        }, 250);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [term]);

    if (value)
        return (
            <div className="grid gap-1">
                <span className="text-sm font-semibold text-ink dark:text-night-text">
                    {t('storefront.reviews.package')}
                </span>
                <div className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-sm dark:border-night-line">
                    <span className="min-w-0">
                        <span className="block truncate">{value.packageCode}</span>
                        {value.detail && (
                            <span className="block truncate text-xs text-muted dark:text-night-muted">
                                {value.detail}
                            </span>
                        )}
                    </span>
                    <button
                        className="cursor-pointer text-xs font-semibold text-primary dark:text-night-accent"
                        onClick={() => onChange(null)}
                        type="button"
                    >
                        {t('storefront.product.change')}
                    </button>
                </div>
            </div>
        );

    return (
        <div className="grid gap-1">
            <Input
                hint={t('storefront.reviews.packageHint')}
                label={t('storefront.reviews.package')}
                onChange={(event) => setSearch(event.target.value)}
                // Enter aqui salvaria o formulário no meio da busca.
                onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                placeholder={t('storefront.reviews.packagePlaceholder')}
                value={search}
            />
            {term.length >= 2 && found?.term === term && (
                <ul className="m-0 grid max-h-56 list-none gap-0.5 overflow-auto rounded-md border border-line p-1 dark:border-night-line">
                    {found.packages.length === 0 && (
                        <li className="px-2 py-1.5 text-xs text-muted dark:text-night-muted">
                            {t('storefront.reviews.packageNoResults')}
                        </li>
                    )}
                    {found.packages.map((pkg) => (
                        <li key={pkg.id}>
                            <button
                                className="w-full cursor-pointer rounded px-2 py-1.5 text-left text-sm hover:bg-brand-50 dark:hover:bg-night-raised"
                                onClick={() => {
                                    onChange({
                                        id: pkg.id,
                                        packageCode: `${pkg.packageCode} · ${pkg.userName}`,
                                        detail: detailOf(pkg),
                                    });
                                    setSearch('');
                                }}
                                type="button"
                            >
                                <span className="block truncate">
                                    {pkg.packageCode} · {pkg.userName}
                                </span>
                                <span className="block truncate text-xs text-muted dark:text-night-muted">
                                    {detailOf(pkg)}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
