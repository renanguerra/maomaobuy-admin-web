'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, Trash2, X } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { DescriptionList } from '@/components/admin/DescriptionList';
import { PageActions } from '@/components/admin/PageActions';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { publishedTone, StatusPill } from '@/components/admin/StatusPill';
import { useIsBrStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminCategory, AdminProduct, ProductKind } from '@/types/api';
import { BoxContentsManager } from './BoxContentsManager';
import { ProductFormFields } from '../ProductFormFields';
import { ProductMediaManager } from '../ProductMediaManager';
import { productPath } from '../product-kind';
import { invalidMinMargin, toProductPayload, useProductForm } from '../product-form';
import { ProductVariantsManager } from './ProductVariantsManager';
import { ProductStorefrontSection } from './ProductStorefrontSection';
import { ProductVitrineSection } from './ProductVitrineSection';
import { minorToAmount } from './ProductDetailPage.utils';

/** "05/12/2026 00:00 → 25/12/2026 00:00", sempre em horário de Brasília. */
function periodLabel(product: AdminProduct, empty: string) {
    const format = (value: string) =>
        new Date(value).toLocaleString('pt-BR', {
            dateStyle: 'short',
            timeStyle: 'short',
            timeZone: 'America/Sao_Paulo',
        });
    const from = product.boxAvailableFrom ? format(product.boxAvailableFrom) : null;
    const until = product.boxAvailableUntil ? format(product.boxAvailableUntil) : null;
    return [from, until].some(Boolean) ? `${from ?? '…'} → ${until ?? '…'}` : empty;
}

/**
 * Detalhe de um produto no endereço do tipo dele. Aberto pelo endereço de
 * outro tipo (link antigo de `/admin/produtos/<id>` para um item da Coin
 * Shop, por exemplo), redireciona para o certo.
 */
export function ProductDetailPage({ kind = 'STORE' }: { kind?: ProductKind }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const [product, setProduct] = useState<AdminProduct>();
    const [categories, setCategories] = useState<AdminCategory[]>([]);
    const [error, setError] = useState<string>();
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState<string>();
    const form = useProductForm(product);
    const isBr = useIsBrStore();

    const load = useCallback(() => {
        api<AdminProduct>(`/products/${params.id}`)
            .then((loaded) => {
                setProduct(loaded);
                setError(undefined);
            })
            .catch(() => setError(t('products.detail.error')));
    }, [params.id, t]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (product && product.kind !== kind) router.replace(productPath(product.kind, product.id));
    }, [product, kind, router]);

    useEffect(() => {
        api<AdminCategory[]>('/categories')
            .then(setCategories)
            .catch(() => {
                /* seleção de categorias é opcional; falha silenciosa aqui */
            });
    }, []);

    function reportError(err: unknown) {
        notify({
            tone: 'danger',
            title: t('common.errors.actionTitle'),
            description: err instanceof ApiError ? err.message : t('common.errors.generic'),
        });
    }

    function startEditing(loaded: AdminProduct) {
        form.reset(loaded);
        setEditing(true);
    }

    async function saveInfo(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (product?.kind !== 'COIN_SHOP' && form.values.sourceAmountMinor === '0') {
            notify({ tone: 'warning', title: t('products.detail.priceRequiredError') });
            return;
        }
        if (invalidMinMargin(form.values)) {
            notify({ tone: 'warning', title: t('products.new.wholesale.minMarginInvalid') });
            return;
        }

        setBusy('save-info');
        try {
            const updated = await api<AdminProduct>(`/products/${params.id}`, {
                method: 'PATCH',
                body: JSON.stringify(toProductPayload(form.values)),
            });
            setProduct(updated);
            setEditing(false);
            notify({ tone: 'success', title: t('products.detail.savedFeedback') });
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    async function deleteProduct() {
        const confirmed = await confirm({
            title: t('products.detail.deleteTitle', { name: product?.name ?? '' }),
            description: t('products.detail.deleteConfirm'),
            confirmLabel: t('common.actions.delete'),
            tone: 'danger',
        });
        if (!confirmed) return;

        setBusy('delete-product');
        try {
            await api(`/products/${params.id}`, { method: 'DELETE' });
            notify({ tone: 'success', title: t('products.detail.deletedToast') });
            router.replace(productPath(kind));
        } catch (err) {
            reportError(err);
            setBusy(undefined);
        }
    }

    if (error) {
        return (
            <div className="grid gap-6">
                <PageHeader
                    backHref={productPath(kind)}
                    backLabel={t(`productKinds.${kind}.backLink`)}
                    title={t(`productKinds.${kind}.listTitle`)}
                />
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            </div>
        );
    }

    if (!product) {
        return (
            <div className="grid gap-6">
                <PageHeader
                    backHref={productPath(kind)}
                    backLabel={t(`productKinds.${kind}.backLink`)}
                    title={t('products.detail.loading')}
                />
                <SkeletonCards label={t('products.detail.loading')} />
            </div>
        );
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref={productPath(kind)}
                backLabel={t(`productKinds.${kind}.backLink`)}
                meta={<span className="font-mono">/{product.slug}</span>}
                title={product.name}
                badge={
                    <StatusPill tone={publishedTone(product.isPublished)}>
                        {product.isPublished ? t('products.detail.view.published') : t('products.detail.view.draft')}
                    </StatusPill>
                }
                actions={
                    <PageActions
                        actions={
                            editing
                                ? [
                                      {
                                          key: 'cancel-edit',
                                          label: t('products.detail.form.cancel'),
                                          icon: X,
                                          inline: true,
                                          onClick: () => setEditing(false),
                                      },
                                  ]
                                : [
                                      {
                                          key: 'delete',
                                          label: t('products.detail.deleteButton'),
                                          icon: Trash2,
                                          tone: 'danger',
                                          inline: true,
                                          loading: busy === 'delete-product',
                                          onClick: () => void deleteProduct(),
                                      },
                                      {
                                          key: 'edit',
                                          label: t('products.detail.editButton'),
                                          icon: Pencil,
                                          tone: 'primary',
                                          onClick: () => startEditing(product),
                                      },
                                  ]
                        }
                    />
                }
            />

            {editing ? (
                <form className="grid gap-5" onSubmit={saveInfo}>
                    <ProductFormFields categories={categories} form={form} slugIsPublished={product.isPublished} />

                    <div className="flex flex-wrap justify-end gap-2">
                        <Button onClick={() => setEditing(false)} type="button" variant="ghost">
                            {t('products.detail.form.cancel')}
                        </Button>
                        <Button loading={busy === 'save-info'} type="submit">
                            {t('products.detail.form.save')}
                        </Button>
                    </div>
                </form>
            ) : (
                <SectionCard title={t('products.detail.infoSection')}>
                    <DescriptionList
                        items={[
                            ...(product.kind === 'COIN_SHOP'
                                ? [
                                      {
                                          label: t('products.detail.view.coinPrice'),
                                          value: t('products.list.coinsValue', { coins: product.coinPrice ?? 0 }),
                                          numeric: true,
                                      },
                                      {
                                          label: t('products.detail.view.coinLimit'),
                                          value: product.coinRedeemLimitPerUser ?? t('products.detail.view.noLimit'),
                                          numeric: true,
                                      },
                                  ]
                                : []),
                            {
                                label:
                                    product.kind === 'COIN_SHOP'
                                        ? t('products.new.originPrice.referencePrice')
                                        : t('products.detail.view.basePrice'),
                                value: `${minorToAmount(product.sourceAmountMinor)} CNY`,
                                numeric: true,
                            },
                            ...(product.weightGrams
                                ? [
                                      {
                                          label: t('products.new.shippingStock.weight'),
                                          value: `${product.weightGrams} g`,
                                          numeric: true,
                                      },
                                  ]
                                : []),
                            ...(product.kind === 'BOX'
                                ? [
                                      {
                                          label: t('products.box.period'),
                                          value: periodLabel(product, t('products.box.noPeriod')),
                                      },
                                  ]
                                : []),
                            { label: t('products.detail.view.stock'), value: product.stock, numeric: true },
                            ...(product.kind === 'STORE'
                                ? [
                                      {
                                          label: t('products.detail.view.categories'),
                                          wide: true,
                                          value:
                                              product.categories.length === 0 && product.subcategories.length === 0 ? (
                                                  <span className="font-normal text-muted dark:text-night-muted">
                                                      {t('products.detail.view.noCategories')}
                                                  </span>
                                              ) : (
                                                  <span className="flex flex-wrap gap-1.5">
                                                      {[...product.categories, ...product.subcategories].map(
                                                          (entry) => (
                                                              <StatusPill hideDot key={entry.id} tone="info">
                                                                  {entry.name}
                                                              </StatusPill>
                                                          ),
                                                      )}
                                                  </span>
                                              ),
                                      },
                                  ]
                                : []),
                            {
                                label: t('products.detail.view.description'),
                                wide: true,
                                value: (
                                    <span className="block leading-relaxed font-normal whitespace-pre-wrap">
                                        {product.description}
                                    </span>
                                ),
                            },
                        ]}
                    />
                </SectionCard>
            )}

            {!editing && (
                <>
                    {product.kind === 'BOX' ? (
                        <BoxContentsManager onChanged={load} product={product} />
                    ) : (
                        <ProductVariantsManager onChanged={load} productId={product.id} variants={product.variants} />
                    )}
                    <ProductMediaManager media={product.media} onChanged={load} productId={product.id} />
                    {/* Na BR a vitrine é a publicação do próprio produto. */}
                    {!isBr && product.kind === 'STORE' && <ProductStorefrontSection product={product} />}
                    {/* A box se declara pelo que vem dentro: cada produto tem o seu vínculo. */}
                    {product.kind !== 'BOX' && <ProductVitrineSection productId={product.id} />}
                </>
            )}
        </div>
    );
}
