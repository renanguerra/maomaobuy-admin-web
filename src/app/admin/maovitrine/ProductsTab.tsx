'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { CopyButton } from '@/components/admin/CopyButton/CopyButton';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { CurrencyInput } from '@/components/ui/CurrencyInput/CurrencyInput';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { ImageUploadField } from '../vitrine/ImageUploadField';
import { GalleryField, type GalleryItem } from './GalleryField';
import { ImageLinkInput } from './ImageLinkInput';
import {
    estimateUsdCents,
    formatSpecs,
    parseSpecs,
    VITRINE_CATEGORIES,
    formatCnyCents,
    formatUsdCents,
    type VitrineProduct,
    type VitrineProductsResponse,
} from './maovitrine-types';

export function ProductsTab({ refreshKey = 0 }: { refreshKey?: number }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [result, setResult] = useState<VitrineProductsResponse>();
    const [error, setError] = useState<string>();
    const [editing, setEditing] = useState<{ product?: VitrineProduct } | null>(null);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        api<VitrineProductsResponse>('/vitrine/products')
            .then(setResult)
            .catch(() => setError(t('maoVitrine.loadError')));
    }, [version, refreshKey, t]);

    return (
        <SectionCard
            action={<Button onClick={() => setEditing({})}>{t('maoVitrine.products.new')}</Button>}
            description={
                result?.usdToCnyRate
                    ? t('maoVitrine.products.descriptionWithRate', { rate: result.usdToCnyRate })
                    : t('maoVitrine.products.description')
            }
            title={t('maoVitrine.tabs.products')}
        >
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
            {result?.data.length === 0 && (
                <p className="text-sm text-muted dark:text-night-muted">{t('maoVitrine.products.empty')}</p>
            )}
            <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                {result?.data.map((product) => (
                    <li
                        className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-lg border border-line p-3 dark:border-night-line"
                        key={product.id}
                    >
                        {product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img alt="" className="aspect-square w-full rounded object-cover" src={product.imageUrl} />
                        ) : (
                            <span className="aspect-square w-full rounded bg-surface dark:bg-night-surface" />
                        )}
                        <div className="grid min-w-0 content-start gap-1.5 text-sm">
                            <strong className="line-clamp-2 font-semibold">{product.title}</strong>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {VITRINE_CATEGORIES.find((c) => c.value === product.category)?.label ??
                                    t('maoVitrine.products.noCategory')}
                                {' · '}
                                {t('maoVitrine.products.photoCount', { count: 1 + product.gallery.length })}
                            </span>
                            <span className="tabular-nums">
                                {product.priceUsdCents !== null && (
                                    <span className="mr-2 font-semibold">{formatUsdCents(product.priceUsdCents)}</span>
                                )}
                                <span className="text-muted dark:text-night-muted">
                                    {formatCnyCents(product.priceCnyCents)}
                                </span>
                            </span>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {t('maoVitrine.products.signupCount', { count: product.signupCount })}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <StatusPill tone={product.isActive ? 'success' : 'neutral'}>
                                    {t(product.isActive ? 'maoVitrine.products.active' : 'maoVitrine.products.inactive')}
                                </StatusPill>
                                {product.url ? (
                                    <>
                                        <CopyButton label={t('maoVitrine.products.copyLink')} text={product.url} />
                                        <a
                                            aria-label={t('maoVitrine.products.open')}
                                            className="inline-flex items-center text-primary dark:text-night-accent"
                                            href={product.url}
                                            rel="noopener noreferrer"
                                            target="_blank"
                                            title={t('maoVitrine.products.open')}
                                        >
                                            <ExternalLink aria-hidden className="h-4 w-4" />
                                        </a>
                                    </>
                                ) : (
                                    <code className="truncate text-xs">/p/{product.slug}</code>
                                )}
                                <Button onClick={() => setEditing({ product })} size="small" variant="secondary">
                                    {t('maoVitrine.edit')}
                                </Button>
                            </div>
                        </div>
                    </li>
                ))}
            </ul>

            {editing && (
                <ProductDialog
                    onClose={() => setEditing(null)}
                    onSaved={() => {
                        setEditing(null);
                        setVersion((value) => value + 1);
                        notify({ tone: 'success', title: t('maoVitrine.products.saved') });
                    }}
                    product={editing.product}
                    usdToCnyRate={result?.usdToCnyRate ?? null}
                />
            )}
        </SectionCard>
    );
}

function ProductDialog({
    product,
    usdToCnyRate,
    onClose,
    onSaved,
}: {
    product?: VitrineProduct;
    usdToCnyRate: string | null;
    onClose: () => void;
    onSaved: () => void;
}) {
    const { t } = useTranslation();
    const [imageKey, setImageKey] = useState<string | null>(product?.imageKey ?? null);
    /** Prévia da foto principal; muda quando a foto vem por link (remonta o campo). */
    const [mainPreview, setMainPreview] = useState<string | null>(product?.imageUrl ?? null);
    const [priceMinor, setPriceMinor] = useState(product ? String(product.priceCnyCents) : '');
    const [gallery, setGallery] = useState<GalleryItem[]>(
        product?.gallery.map((item) => ({ key: item.key, preview: item.url })) ?? [],
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const usdPreview = estimateUsdCents(Number(priceMinor || 0), usdToCnyRate);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!imageKey) return setError(t('maoVitrine.products.photoRequired'));
        const priceCnyCents = Number(priceMinor || 0);
        if (priceCnyCents <= 0) return setError(t('maoVitrine.products.priceRequired'));
        const data = new FormData(event.currentTarget);
        setBusy(true);
        setError(undefined);
        try {
            const body = {
                title: String(data.get('title') ?? '').trim(),
                priceCnyCents,
                category: String(data.get('category') ?? '') || null,
                description: String(data.get('description') ?? '').trim() || null,
                specs: parseSpecs(String(data.get('specs') ?? '')),
                galleryKeys: gallery.map((item) => item.key),
                ...(imageKey !== product?.imageKey ? { imageKey } : {}),
                ...(product ? { isActive: data.get('isActive') === 'on' } : {}),
            };
            await api(product ? `/vitrine/products/${product.id}` : '/vitrine/products', {
                method: product ? 'PATCH' : 'POST',
                body: JSON.stringify(body),
            });
            onSaved();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('maoVitrine.saveError'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            footer={
                <>
                    <Button disabled={busy} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button form="maovitrine-product-form" loading={busy} type="submit">
                        {t('common.actions.save')}
                    </Button>
                </>
            }
            onClose={onClose}
            open
            size="large"
            title={product ? t('maoVitrine.products.editTitle') : t('maoVitrine.products.new')}
        >
            <form className="grid gap-4 sm:grid-cols-2" id="maovitrine-product-form" onSubmit={handleSubmit}>
                <div className="grid gap-2 sm:row-span-3">
                    <ImageUploadField
                        currentUrl={mainPreview}
                        key={mainPreview ?? 'empty'}
                        hint={t('maoVitrine.products.photoHint')}
                        label={t('maoVitrine.products.photo')}
                        onBusyChange={setBusy}
                        onError={setError}
                        onUploaded={setImageKey}
                        uploadPath="/vitrine/products/image/upload-url"
                    />
                    <ImageLinkInput
                        onBusyChange={setBusy}
                        onError={setError}
                        onImported={(image) => {
                            setImageKey(image.key);
                            setMainPreview(image.url);
                        }}
                    />
                </div>
                <Input
                    defaultValue={product?.title ?? ''}
                    hint={t('maoVitrine.products.titleHint')}
                    label={t('maoVitrine.products.titleLabel')}
                    maxLength={200}
                    minLength={2}
                    name="title"
                    placeholder="Bamboo Cutting Board Set, 3 pcs"
                    required
                />
                <CurrencyInput
                    currency="CNY"
                    hint={
                        usdPreview !== null
                            ? t('maoVitrine.products.usdPreview', { amount: formatUsdCents(usdPreview) })
                            : t('maoVitrine.products.priceHint')
                    }
                    label={t('maoVitrine.products.price')}
                    minor={priceMinor}
                    onMinorChange={setPriceMinor}
                    required
                />
                <Select
                    defaultValue={product?.category ?? ''}
                    label={t('maoVitrine.products.category')}
                    name="category"
                    options={VITRINE_CATEGORIES}
                    placeholderOption={t('maoVitrine.products.noCategory')}
                />
                <div className="sm:col-span-2">
                    <GalleryField
                        items={gallery}
                        onBusyChange={setBusy}
                        onChange={setGallery}
                        onError={setError}
                    />
                </div>
                <Textarea
                    defaultValue={product?.description ?? ''}
                    fieldClassName="sm:col-span-2"
                    hint={t('maoVitrine.products.descriptionHint')}
                    label={t('maoVitrine.products.descriptionLabel')}
                    maxLength={5000}
                    name="description"
                    rows={5}
                />
                <Textarea
                    defaultValue={product ? formatSpecs(product.specs) : ''}
                    fieldClassName="sm:col-span-2"
                    hint={t('maoVitrine.products.specsHint')}
                    label={t('maoVitrine.products.specs')}
                    name="specs"
                    placeholder={'Material: ABS plastic\nRecommended age: 3 years+\nPackage: Color gift box'}
                    rows={5}
                />
                {product && (
                    <Checkbox
                        defaultChecked={product.isActive}
                        label={t('maoVitrine.products.activeLabel')}
                        name="isActive"
                    />
                )}
                {error && (
                    <Alert className="sm:col-span-2" tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
            </form>
        </Modal>
    );
}
