'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgePercent, Pencil, Plus, X } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { CurrencyInput } from '@/components/ui/CurrencyInput/CurrencyInput';
import { Modal } from '@/components/ui/Modal';
import { SearchInput } from '@/components/ui/SearchInput';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { cny, type AdminProduct, type Page } from '@/types/api';

/** Preço de antes: o guardado na sale ou, fora dela, o preço atual. */
function beforeOf(product: AdminProduct): string {
    return product.saleCompareAtAmountMinor ?? product.sourceAmountMinor;
}

function discountPercent(product: AdminProduct): number {
    const before = Number(beforeOf(product));
    const now = Number(product.sourceAmountMinor);
    return before > 0 && now < before ? Math.floor(((before - now) / before) * 100) : 0;
}

/**
 * Sale da home (08/12/2026): a equipe escolhe os produtos e o preço da sale;
 * o preço atual vira o "antes". O site mostra antes, agora e o desconto na
 * faixa Sale, logo abaixo da pré-venda. Tirar da sale volta ao preço de antes.
 */
export function SalePage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const [products, setProducts] = useState<AdminProduct[]>();
    const [total, setTotal] = useState(0);
    const [error, setError] = useState<string>();
    const [editing, setEditing] = useState<AdminProduct | 'new'>();

    const load = useCallback(() => {
        const query = new URLSearchParams({ onSale: 'true', kind: 'STORE', limit: '100' });
        api<Page<AdminProduct>>(`/products?${query.toString()}`)
            .then((page) => {
                setProducts(page.data);
                setTotal(page.total);
                setError(undefined);
            })
            .catch(() => setError(t('sale.loadError')));
    }, [t]);

    useEffect(load, [load]);

    async function remove(product: AdminProduct) {
        const ok = await confirm({
            title: t('sale.removeTitle'),
            description: t('sale.removeConfirm', { name: product.name, price: cny(beforeOf(product)) }),
            confirmLabel: t('sale.remove'),
            tone: 'danger',
        });
        if (!ok) return;
        try {
            await api<AdminProduct>(`/products/${product.id}/sale`, { method: 'DELETE' });
            notify({ tone: 'success', title: t('sale.removed') });
            load();
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('common.errors.actionTitle'),
                description: err instanceof ApiError ? err.message : t('common.errors.generic'),
            });
        }
    }

    const columns: DataTableColumn<AdminProduct>[] = [
        {
            key: 'product',
            header: t('sale.columns.product'),
            cell: (product) => (
                <Link
                    className="font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                    href={`/admin/produtos/${product.id}`}
                >
                    {product.name}
                </Link>
            ),
        },
        {
            key: 'before',
            header: t('sale.columns.before'),
            numeric: true,
            cell: (product) => <span className="mm-data line-through">{cny(beforeOf(product))}</span>,
        },
        {
            key: 'now',
            header: t('sale.columns.now'),
            numeric: true,
            cell: (product) => <span className="mm-data font-semibold">{cny(product.sourceAmountMinor)}</span>,
        },
        {
            key: 'discount',
            header: t('sale.columns.discount'),
            numeric: true,
            cell: (product) => {
                const percent = discountPercent(product);
                // Preço editado acima do antes: o site já não mostra a sale.
                return percent > 0 ? `-${percent}%` : t('sale.inactive');
            },
        },
        {
            key: 'actions',
            header: <span className="sr-only">{t('sale.columns.actions')}</span>,
            cell: (product) => (
                <span className="flex justify-end gap-2">
                    <Button
                        leadingIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setEditing(product)}
                        size="small"
                        variant="secondary"
                    >
                        {t('sale.changePrice')}
                    </Button>
                    <Button
                        leadingIcon={<X className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => void remove(product)}
                        size="small"
                        variant="ghost"
                    >
                        {t('sale.remove')}
                    </Button>
                </span>
            ),
        },
    ];

    return (
        <div className="grid gap-4">
            <PageHeader
                title={t('sale.title')}
                description={t('sale.description')}
                actions={
                    <Button leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditing('new')}>
                        {t('sale.add')}
                    </Button>
                }
            />
            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {products && total > products.length && (
                <Alert tone="warning" title={t('sale.truncatedTitle')}>
                    <p>{t('sale.truncated', { shown: products.length, total })}</p>
                </Alert>
            )}
            <SectionCard flush>
                <DataTable
                    caption={t('sale.title')}
                    columns={columns}
                    loading={!products && !error}
                    loadingLabel={t('sale.dialog.searching')}
                    rowKey={(product) => product.id}
                    rows={products ?? []}
                    empty={
                        <EmptyState
                            description={t('sale.emptyDescription')}
                            icon={BadgePercent}
                            title={t('sale.emptyTitle')}
                        />
                    }
                />
            </SectionCard>
            {editing && (
                <SaleDialog
                    initial={editing === 'new' ? undefined : editing}
                    onClose={() => setEditing(undefined)}
                    onSaved={() => {
                        setEditing(undefined);
                        notify({ tone: 'success', title: t('sale.saved') });
                        load();
                    }}
                />
            )}
        </div>
    );
}

/** Escolhe o produto (só ao adicionar) e o preço da sale; mostra antes e desconto. */
function SaleDialog({
    initial,
    onClose,
    onSaved,
}: {
    initial: AdminProduct | undefined;
    onClose: () => void;
    onSaved: () => void;
}) {
    const { t } = useTranslation();
    const [product, setProduct] = useState<AdminProduct | undefined>(initial);
    const [term, setTerm] = useState('');
    const [found, setFound] = useState<{ term: string; products: AdminProduct[] }>();
    const [priceMinor, setPriceMinor] = useState(initial?.sourceAmountMinor ?? '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string>();
    const searching = !product && term.trim().length >= 2;
    const results = found?.term === term.trim() ? found.products : undefined;

    useEffect(() => {
        if (!searching) return;
        let active = true;
        const current = term.trim();
        const query = new URLSearchParams({ search: current, kind: 'STORE', status: 'published', limit: '8' });
        api<Page<AdminProduct>>(`/products?${query.toString()}`)
            .then((page) => {
                if (active) setFound({ term: current, products: page.data });
            })
            .catch(() => {
                if (active) setFound({ term: current, products: [] });
            });
        return () => {
            active = false;
        };
    }, [term, searching]);

    const before = product ? Number(beforeOf(product)) : 0;
    const price = Number(priceMinor || '0');
    const valid = Boolean(product) && price > 0 && price < before;
    const percent = valid ? Math.floor(((before - price) / before) * 100) : 0;

    async function save() {
        if (!product || !valid) return;
        setSaving(true);
        setError(undefined);
        try {
            await api<AdminProduct>(`/products/${product.id}/sale`, {
                method: 'PUT',
                body: JSON.stringify({ salePriceMinor: String(price) }),
            });
            onSaved();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={t('sale.dialog.description')}
            footer={
                <>
                    <Button disabled={saving} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button disabled={!valid} loading={saving} onClick={() => void save()} type="button">
                        {t('sale.dialog.confirm')}
                    </Button>
                </>
            }
            onClose={onClose}
            open
            title={initial ? t('sale.dialog.editTitle') : t('sale.dialog.addTitle')}
        >
            <div className="grid gap-4">
                {error && (
                    <Alert tone="danger" title={t('common.errors.actionTitle')}>
                        <p>{error}</p>
                    </Alert>
                )}
                {product ? (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 dark:border-night-line">
                        <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-ink dark:text-night-text">
                                {product.name}
                            </span>
                            <span className="mm-data block text-xs text-muted dark:text-night-muted">
                                {t('sale.dialog.before', { price: cny(beforeOf(product)) })}
                            </span>
                        </span>
                        {!initial && (
                            <Button onClick={() => setProduct(undefined)} size="small" variant="ghost">
                                {t('sale.dialog.changeProduct')}
                            </Button>
                        )}
                    </div>
                ) : (
                    <>
                        <SearchInput
                            clearLabel={t('common.actions.clearSearch')}
                            delay={250}
                            label={t('sale.dialog.searchLabel')}
                            onChange={setTerm}
                            placeholder={t('products.list.searchPlaceholder')}
                            value={term}
                        />
                        {searching && (
                            <ul className="m-0 grid list-none divide-y divide-line p-0 dark:divide-night-line">
                                {results === undefined ? (
                                    <li className="py-2 text-sm text-muted dark:text-night-muted">
                                        {t('sale.dialog.searching')}
                                    </li>
                                ) : results.length === 0 ? (
                                    <li className="py-2 text-sm text-muted dark:text-night-muted">
                                        {t('sale.dialog.none')}
                                    </li>
                                ) : (
                                    results.map((option) => (
                                        <li className="flex items-center gap-3 py-2.5" key={option.id}>
                                            <span className="min-w-0 flex-1">
                                                <span className="line-clamp-2 text-sm font-semibold text-ink dark:text-night-text">
                                                    {option.name}
                                                </span>
                                                <span className="mm-data block text-xs text-muted dark:text-night-muted">
                                                    {cny(option.sourceAmountMinor)}
                                                    {option.saleCompareAtAmountMinor && ` · ${t('sale.dialog.alreadyOnSale')}`}
                                                </span>
                                            </span>
                                            <Button
                                                onClick={() => {
                                                    setProduct(option);
                                                    setPriceMinor('');
                                                }}
                                                size="small"
                                                variant="secondary"
                                            >
                                                {t('sale.dialog.choose')}
                                            </Button>
                                        </li>
                                    ))
                                )}
                            </ul>
                        )}
                    </>
                )}
                {product && (
                    <CurrencyInput
                        currency="CNY"
                        error={priceMinor && !valid ? t('sale.dialog.priceError') : undefined}
                        hint={valid ? t('sale.dialog.discount', { percent }) : t('sale.dialog.priceHint')}
                        label={t('sale.dialog.priceLabel')}
                        minor={priceMinor}
                        onMinorChange={setPriceMinor}
                        required
                    />
                )}
            </div>
        </Modal>
    );
}
