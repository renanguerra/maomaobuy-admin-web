'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import type { AdminProduct, Page } from '@/types/api';
import type { HubEvidence, HubListItem, HubSourceRef } from '@/types/hub';

/** Texto opcional: vazio é "não informado". */
export const orNull = (value: string): string | null => (value.trim() ? value : null);

interface PickerProps {
    kind: 'hub' | 'collection' | 'store';
    value: string | null;
    /** Nome do escolhido, quando a tela já sabe. */
    title?: string;
    onChange: (id: string | null) => void;
    /** A data não muda de ficha depois de criada. */
    locked?: boolean;
}

const PICKER_LABEL = {
    hub: 'hub.record.product',
    collection: 'hub.record.collection',
    store: 'hub.record.storeProduct',
} as const;
const PICKER_SEARCH = {
    hub: 'hub.record.productSearch',
    collection: 'hub.record.collectionSearch',
    store: 'hub.record.storeProductSearch',
} as const;

/** Escolhe uma ficha, uma coleção do Hub ou um produto da loja pela busca. */
export function HubPicker({ kind, value, title, onChange, locked }: PickerProps) {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const [found, setFound] = useState<{ id: string; title: string }[]>([]);
    const [picked, setPicked] = useState<{ id: string; title: string }>();
    const term = search.trim();
    const label = t(PICKER_LABEL[kind]);

    useEffect(() => {
        if (term.length < 2) return;
        let active = true;
        const timer = setTimeout(() => {
            const request =
                kind !== 'store'
                    ? api<Page<HubListItem>>(
                          `/hub/records?${new URLSearchParams({ kind: 'PRODUCT', q: term, ...(kind === 'collection' ? { category: 'COLLECTION' } : {}) }).toString()}`,
                      ).then((page) => page.data.map((item) => ({ id: item.id, title: item.title })))
                    : api<Page<AdminProduct>>(
                          `/products?${new URLSearchParams({ search: term, limit: '8', page: '1' }).toString()}`,
                      ).then((page) => page.data.map((item) => ({ id: item.id, title: item.name })));
            request.then((items) => active && setFound(items)).catch(() => active && setFound([]));
        }, 250);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [term, kind]);

    if (value)
        return (
            <div className="grid gap-1">
                <span className="text-sm font-semibold text-ink dark:text-night-text">{label}</span>
                <div className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-sm dark:border-night-line">
                    <span className="min-w-0 break-words">
                        {picked?.id === value ? picked.title : (title ?? value)}
                    </span>
                    {!locked && (
                        <Button onClick={() => onChange(null)} size="small" type="button" variant="ghost">
                            {t('hub.record.removeItem')}
                        </Button>
                    )}
                </div>
            </div>
        );
    return (
        <div className="grid gap-2">
            <Input
                hint={kind === 'store' ? t('hub.record.storeProductHint') : undefined}
                label={label}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t(PICKER_SEARCH[kind])}
                type="search"
                value={search}
            />
            {term.length >= 2 && found.length > 0 && (
                <ul className="m-0 list-none divide-y divide-line rounded-md border border-line p-0 dark:divide-night-line dark:border-night-line">
                    {found.map((item) => (
                        <li key={item.id}>
                            <button
                                className="w-full cursor-pointer px-3 py-2 text-left text-sm hover:bg-warm-100 dark:hover:bg-night-raised"
                                onClick={() => {
                                    setPicked(item);
                                    setSearch('');
                                    onChange(item.id);
                                }}
                                type="button"
                            >
                                {item.title}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** Fonte e trecho que sustentam um fato. */
export function EvidenceField({
    value,
    sources,
    onChange,
}: {
    value: HubEvidence | undefined;
    sources: HubSourceRef[];
    onChange: (value: HubEvidence | undefined) => void;
}) {
    const { t } = useTranslation();
    return (
        <fieldset className="m-0 grid gap-3 rounded-md border border-line p-3 sm:grid-cols-2 dark:border-night-line">
            <legend className="px-1 text-xs font-semibold text-muted dark:text-night-muted">
                {t('hub.record.evidence')}
            </legend>
            <Select
                label={t('hub.record.evidenceSource')}
                onChange={(event) =>
                    onChange(
                        event.target.value ? { source: event.target.value, excerpt: value?.excerpt ?? '' } : undefined,
                    )
                }
                options={sources.map((source) => ({ value: source.url, label: source.publisher || source.url }))}
                placeholderOption={t('hub.record.none')}
                value={value?.source ?? ''}
            />
            <Input
                disabled={!value}
                label={t('hub.record.evidenceExcerpt')}
                maxLength={500}
                onChange={(event) => value && onChange({ ...value, excerpt: event.target.value })}
                value={value?.excerpt ?? ''}
            />
        </fieldset>
    );
}

interface RowsProps<T> {
    label: string;
    rows: T[];
    empty: T;
    fields: { key: keyof T & string; label: string; type?: 'number' | 'date' | 'url'; required?: boolean }[];
    addLabel: string;
    hint?: string;
    max?: number;
    /** Campo que não é texto, como a imagem da linha. */
    renderExtra?: (row: T, update: (row: T) => void) => ReactNode;
    onChange: (rows: T[]) => void;
}

/** Lista de linhas com os mesmos campos (conteúdo, versões, fontes). */
export function RowsField<T extends object>({
    label,
    rows,
    empty,
    fields,
    addLabel,
    hint,
    max,
    renderExtra,
    onChange,
}: RowsProps<T>) {
    const { t } = useTranslation();
    return (
        <fieldset className="m-0 grid gap-3 border-0 p-0">
            <legend className="p-0 text-sm font-semibold text-ink dark:text-night-text">{label}</legend>
            {hint && <p className="m-0 text-xs text-muted dark:text-night-muted">{hint}</p>}
            {rows.map((row, index) => (
                <div
                    className="grid gap-3 border-l-2 border-line pl-3 sm:grid-cols-2 dark:border-night-line"
                    key={index}
                >
                    {fields.map((field) => (
                        <Input
                            key={field.key}
                            label={field.label}
                            min={field.type === 'number' ? 1 : undefined}
                            onChange={(event) => {
                                const text = event.target.value;
                                const value = field.type === 'number' ? (text ? Number(text) : null) : text || null;
                                onChange(
                                    rows.map((item, at) =>
                                        at === index
                                            ? { ...item, [field.key]: field.required ? (value ?? '') : value }
                                            : item,
                                    ),
                                );
                            }}
                            required={field.required}
                            type={field.type ?? 'text'}
                            value={String((row[field.key] as string | number | null) ?? '')}
                        />
                    ))}
                    {renderExtra && (
                        <div className="sm:col-span-2">
                            {renderExtra(row, (next) => onChange(rows.map((item, at) => (at === index ? next : item))))}
                        </div>
                    )}
                    <div className="sm:col-span-2">
                        <Button
                            onClick={() => onChange(rows.filter((_, at) => at !== index))}
                            size="small"
                            type="button"
                            variant="ghost"
                        >
                            {t('hub.record.removeItem')}
                        </Button>
                    </div>
                </div>
            ))}
            <div>
                <Button
                    disabled={max !== undefined && rows.length >= max}
                    onClick={() => onChange([...rows, empty])}
                    size="small"
                    type="button"
                    variant="secondary"
                >
                    {addLabel}
                </Button>
            </div>
        </fieldset>
    );
}
