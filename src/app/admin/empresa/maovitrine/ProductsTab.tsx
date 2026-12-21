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
import { forgetVitrineOptions } from '@/components/admin/ThreeCq/VitrinePicker';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { ImageUploadField } from '@/app/admin/[loja]/vitrine/ImageUploadField';
import { GalleryField, type GalleryItem } from './GalleryField';
import { ImageLinkInput } from './ImageLinkInput';
import {
    estimateCnyCents,
    estimateUsdCents,
    formatBrlCents,
    formatSkuAttributes,
    formatSpecs,
    parseSkuAttributes,
    parseSpecs,
    skuAttributesProblem,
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
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [bulkBusy, setBulkBusy] = useState<string>();

    function toggle(id: string) {
        setSelected((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    async function bulkSetActive(action: 'activate' | 'deactivate') {
        const ids = [...selected];
        setBulkBusy(action);
        try {
            const result = await api<{ affected: number }>(`/vitrine/products/bulk/${action}`, {
                method: 'POST',
                body: JSON.stringify({ ids }),
            });
            notify({
                tone: 'success',
                title: t(
                    action === 'activate' ? 'maoVitrine.products.bulkActivated' : 'maoVitrine.products.bulkDeactivated',
                    {
                        count: result.affected,
                    },
                ),
            });
            setSelected(new Set());
            forgetVitrineOptions();
            setVersion((value) => value + 1);
        } catch (err) {
            notify({ tone: 'danger', title: err instanceof Error ? err.message : t('maoVitrine.products.bulkError') });
        } finally {
            setBulkBusy(undefined);
        }
    }

    /** Um por vez: cada um é uma ida à 3CQ, na China. */
    async function bulkSync() {
        const chosen = (result?.data ?? []).filter((product) => selected.has(product.id));
        const failed: string[] = [];
        for (const [index, product] of chosen.entries()) {
            setBulkBusy(t('maoVitrine.products.bulkSyncProgress', { done: index, total: chosen.length }));
            try {
                const saved = await api<VitrineProduct>(`/vitrine/products/${product.id}/sync-3cq`, { method: 'POST' });
                if (saved.threeCq.status === 'FAILED') failed.push(product.title);
            } catch {
                failed.push(product.title);
            }
        }
        setBulkBusy(undefined);
        notify({
            tone: failed.length === 0 ? 'success' : failed.length === chosen.length ? 'danger' : 'warning',
            title: t('maoVitrine.products.bulkSyncDone', { ok: chosen.length - failed.length, total: chosen.length }),
            description:
                failed.length > 0
                    ? t('maoVitrine.products.bulkSyncFailed', { count: failed.length, titles: failed.join(', ') })
                    : undefined,
        });
        setSelected(new Set());
        forgetVitrineOptions();
        setVersion((value) => value + 1);
    }

    useEffect(() => {
        api<VitrineProductsResponse>('/vitrine/products')
            .then(setResult)
            .catch(() => setError(t('maoVitrine.loadError')));
    }, [version, refreshKey, t]);

    return (
        <SectionCard
            action={<Button onClick={() => setEditing({})}>{t('maoVitrine.products.new')}</Button>}
            description={t('maoVitrine.products.description')}
            title={t('maoVitrine.tabs.products')}
        >
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
            {(result?.data.length ?? 0) > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Checkbox
                        checked={result!.data.length > 0 && result!.data.every((product) => selected.has(product.id))}
                        label={t('maoVitrine.products.selectAll')}
                        onChange={() =>
                            setSelected((current) =>
                                result!.data.every((product) => current.has(product.id))
                                    ? new Set()
                                    : new Set(result!.data.map((product) => product.id)),
                            )
                        }
                    />
                    {selected.size > 0 && (
                        <>
                            <span className="text-muted dark:text-night-muted">
                                {t('maoVitrine.products.selectedCount', { count: selected.size })}
                            </span>
                            <Button
                                disabled={Boolean(bulkBusy)}
                                loading={bulkBusy === 'activate'}
                                onClick={() => void bulkSetActive('activate')}
                                size="small"
                                variant="secondary"
                            >
                                {t('maoVitrine.products.bulkActivate')}
                            </Button>
                            <Button
                                disabled={Boolean(bulkBusy)}
                                loading={bulkBusy === 'deactivate'}
                                onClick={() => void bulkSetActive('deactivate')}
                                size="small"
                                variant="secondary"
                            >
                                {t('maoVitrine.products.bulkDeactivate')}
                            </Button>
                            <Button
                                disabled={Boolean(bulkBusy)}
                                onClick={() => void bulkSync()}
                                size="small"
                                variant="secondary"
                            >
                                {t('maoVitrine.products.bulkSync')}
                            </Button>
                            <Button
                                disabled={Boolean(bulkBusy)}
                                onClick={() => setSelected(new Set())}
                                size="small"
                                variant="ghost"
                            >
                                {t('maoVitrine.products.clearSelection')}
                            </Button>
                            {bulkBusy && bulkBusy !== 'activate' && bulkBusy !== 'deactivate' && (
                                <span className="text-xs text-muted dark:text-night-muted">{bulkBusy}</span>
                            )}
                        </>
                    )}
                </div>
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
                            <div className="flex items-start gap-2">
                                <Checkbox
                                    checked={selected.has(product.id)}
                                    label={
                                        <span className="sr-only">
                                            {t('maoVitrine.products.select', { title: product.title })}
                                        </span>
                                    }
                                    onChange={() => toggle(product.id)}
                                />
                                <strong className="line-clamp-2 min-w-0 flex-1 font-semibold">{product.title}</strong>
                            </div>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {VITRINE_CATEGORIES.find((c) => c.value === product.category)?.label ??
                                    t('maoVitrine.products.noCategory')}
                                {' · '}
                                {t('maoVitrine.products.photoCount', { count: 1 + product.gallery.length })}
                            </span>
                            <span className="tabular-nums">
                                <span className="mr-2 font-semibold">{formatBrlCents(product.priceBrlCents)}</span>
                                <span className="text-muted dark:text-night-muted">
                                    {product.priceUsdCents !== null && `${formatUsdCents(product.priceUsdCents)} · `}
                                    {formatCnyCents(product.priceCnyCents)}
                                </span>
                            </span>
                            <span className="flex flex-wrap items-center gap-1.5 text-xs">
                                <ThreeCqStatus product={product} />
                                {product.linkedProductCount > 0 && (
                                    <span className="text-muted dark:text-night-muted">
                                        {t('maoVitrine.products.linkedCount', { count: product.linkedProductCount })}
                                    </span>
                                )}
                            </span>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {t('maoVitrine.products.signupCount', { count: product.signupCount })}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <StatusPill tone={product.isActive ? 'success' : 'neutral'}>
                                    {t(
                                        product.isActive
                                            ? 'maoVitrine.products.active'
                                            : 'maoVitrine.products.inactive',
                                    )}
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
                    cnyToBrlRate={result?.cnyToBrlRate ?? null}
                    onSaved={(saved) => {
                        forgetVitrineOptions();
                        setEditing(null);
                        setVersion((value) => value + 1);
                        notify(
                            saved.threeCq.status === 'FAILED'
                                ? {
                                      tone: 'warning',
                                      title: t('maoVitrine.products.savedSyncFailed'),
                                      description: saved.threeCq.error ?? undefined,
                                  }
                                : saved.reservedPackageCount
                                  ? {
                                        tone: 'warning',
                                        title: t('maoVitrine.products.saved'),
                                        description: t('maoVitrine.products.reservedPackages', {
                                            count: saved.reservedPackageCount,
                                        }),
                                    }
                                  : { tone: 'success', title: t('maoVitrine.products.saved') },
                        );
                    }}
                    product={editing.product}
                    usdToCnyRate={result?.usdToCnyRate ?? null}
                />
            )}
        </SectionCard>
    );
}

/** Estado da declaração na 3CQ, em um selo. */
function ThreeCqStatus({ product }: { product: VitrineProduct }) {
    const { t } = useTranslation();
    const { status, missing } = product.threeCq;
    const tone =
        status === 'SYNCED' ? 'success' : status === 'FAILED' ? 'danger' : status === 'PENDING' ? 'warning' : 'neutral';
    return (
        <span
            title={
                status === 'INCOMPLETE'
                    ? t('maoVitrine.declaration.missing', { fields: missing.join(', ') })
                    : undefined
            }
        >
            <StatusPill tone={tone}>{t(`maoVitrine.declaration.status.${status}`)}</StatusPill>
        </span>
    );
}

function ProductDialog({
    product,
    usdToCnyRate,
    cnyToBrlRate,
    onClose,
    onSaved,
}: {
    product?: VitrineProduct;
    usdToCnyRate: string | null;
    cnyToBrlRate: string | null;
    onClose: () => void;
    onSaved: (saved: VitrineProduct) => void;
}) {
    const { t } = useTranslation();
    const [imageKey, setImageKey] = useState<string | null>(product?.imageKey ?? null);
    /** Prévia da foto principal; muda quando a foto vem por link (remonta o campo). */
    const [mainPreview, setMainPreview] = useState<string | null>(product?.imageUrl ?? null);
    const [priceMinor, setPriceMinor] = useState(product ? String(product.priceBrlCents) : '');
    const [hasBattery, setHasBattery] = useState(product?.declaration.hasBattery ?? false);
    const [current, setCurrent] = useState(product);
    const [gallery, setGallery] = useState<GalleryItem[]>(
        product?.gallery.map((item) => ({ key: item.key, preview: item.url })) ?? [],
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const cnyPreview = estimateCnyCents(Number(priceMinor || 0), cnyToBrlRate);
    const usdPreview = cnyPreview === null ? null : estimateUsdCents(cnyPreview, usdToCnyRate);

    async function syncNow() {
        if (!current) return;
        setBusy(true);
        setError(undefined);
        try {
            setCurrent(await api<VitrineProduct>(`/vitrine/products/${current.id}/sync-3cq`, { method: 'POST' }));
            forgetVitrineOptions();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('maoVitrine.saveError'));
        } finally {
            setBusy(false);
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!imageKey) return setError(t('maoVitrine.products.photoRequired'));
        const priceBrlCents = Number(priceMinor || 0);
        if (priceBrlCents <= 0) return setError(t('maoVitrine.products.priceRequired'));
        const data = new FormData(event.currentTarget);
        const text = (name: string) => String(data.get(name) ?? '').trim() || null;
        const weight = Number(String(data.get('weightGrams') ?? '').trim() || 0);
        const skuAttributes = parseSkuAttributes(String(data.get('skuAttributes') ?? ''));
        // Obrigatório no produto novo; o antigo sem atributos pode seguir sem,
        // mas quem já tem não pode zerar (a 3CQ exige ao menos um).
        if (skuAttributes.length === 0 && (!product || product.declaration.skuAttributes.length > 0))
            return setError(t('maoVitrine.declaration.skuAttributesRequired'));
        const chinese = skuAttributes.find((attribute) => /\p{Script=Han}/u.test(attribute.name));
        if (chinese) return setError(t('maoVitrine.declaration.skuAttributesChinese', { name: chinese.name }));
        const attributeProblem = skuAttributesProblem(skuAttributes);
        if (attributeProblem) return setError(attributeProblem);
        setBusy(true);
        setError(undefined);
        try {
            const body = {
                title: String(data.get('title') ?? '').trim(),
                priceBrlCents,
                declaredNamePt: text('declaredNamePt'),
                declaredNameZh: text('declaredNameZh'),
                hsCode: text('hsCode')?.replace(/\D/g, '') || null,
                weightGrams: weight > 0 ? Math.round(weight) : null,
                hasBattery,
                ...(skuAttributes.length > 0 ? { skuAttributes } : {}),
                category: String(data.get('category') ?? '') || null,
                description: String(data.get('description') ?? '').trim() || null,
                specs: parseSpecs(String(data.get('specs') ?? '')),
                galleryKeys: gallery.map((item) => item.key),
                ...(imageKey !== product?.imageKey ? { imageKey } : {}),
                ...(product ? { isActive: data.get('isActive') === 'on' } : {}),
            };
            const saved = await api<VitrineProduct>(product ? `/vitrine/products/${product.id}` : '/vitrine/products', {
                method: product ? 'PATCH' : 'POST',
                body: JSON.stringify(body),
            });
            onSaved(saved);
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
                    currency="BRL"
                    hint={
                        cnyPreview !== null
                            ? t('maoVitrine.products.sitePreview', {
                                  amount: [
                                      usdPreview !== null ? formatUsdCents(usdPreview) : null,
                                      formatCnyCents(cnyPreview),
                                  ]
                                      .filter(Boolean)
                                      .join(' · '),
                              })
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
                    <GalleryField items={gallery} onBusyChange={setBusy} onChange={setGallery} onError={setError} />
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
                <fieldset className="grid gap-3 rounded-lg border border-line p-3 sm:col-span-2 sm:grid-cols-2 dark:border-night-line">
                    <legend className="px-1 text-sm font-semibold">{t('maoVitrine.declaration.title')}</legend>
                    <p className="m-0 text-xs text-muted sm:col-span-2 dark:text-night-muted">
                        {t('maoVitrine.declaration.description')}
                    </p>
                    <Input
                        defaultValue={product?.declaration.namePt ?? ''}
                        fieldClassName="sm:col-span-2"
                        hint={t('maoVitrine.declaration.namePtHint')}
                        label={t('maoVitrine.declaration.namePt')}
                        maxLength={200}
                        name="declaredNamePt"
                        placeholder="Miniaturas de animais em plástico e cartas de jogo de papel"
                    />
                    <Input
                        defaultValue={product?.declaration.nameZh ?? ''}
                        hint={t('maoVitrine.declaration.nameZhHint')}
                        label={t('maoVitrine.declaration.nameZh')}
                        maxLength={200}
                        name="declaredNameZh"
                        placeholder="塑料人物模型及纸质游戏卡"
                    />
                    <Input
                        defaultValue={product?.declaration.hsCode ?? ''}
                        hint={t('maoVitrine.declaration.hsCodeHint')}
                        inputMode="numeric"
                        label={t('maoVitrine.declaration.hsCode')}
                        maxLength={10}
                        name="hsCode"
                        placeholder="95044000"
                    />
                    <Input
                        defaultValue={product?.declaration.weightGrams ?? ''}
                        hint={t('maoVitrine.declaration.weightHint')}
                        inputMode="numeric"
                        label={t('maoVitrine.declaration.weight')}
                        max={30000}
                        min={1}
                        name="weightGrams"
                        type="number"
                    />
                    <Textarea
                        defaultValue={product ? formatSkuAttributes(product.declaration.skuAttributes) : ''}
                        fieldClassName="sm:col-span-2"
                        hint={t('maoVitrine.declaration.skuAttributesHint')}
                        label={t('maoVitrine.declaration.skuAttributes')}
                        name="skuAttributes"
                        placeholder={'Color: Red\nSize: 30 cm'}
                        required={!product || product.declaration.skuAttributes.length > 0}
                        rows={3}
                    />
                    <Checkbox
                        checked={hasBattery}
                        label={t('maoVitrine.declaration.battery')}
                        onChange={(event) => setHasBattery(event.target.checked)}
                    />
                    {current && (
                        <div className="flex flex-wrap items-center gap-2 text-sm sm:col-span-2">
                            <ThreeCqStatus product={current} />
                            {current.threeCq.productCode && (
                                <code className="text-xs">{current.threeCq.productCode}</code>
                            )}
                            {current.threeCq.status !== 'INCOMPLETE' && current.threeCq.status !== 'NOT_CONFIGURED' && (
                                <Button
                                    disabled={busy}
                                    onClick={() => void syncNow()}
                                    size="small"
                                    type="button"
                                    variant="secondary"
                                >
                                    {t('maoVitrine.declaration.sync')}
                                </Button>
                            )}
                            {current.threeCq.error && (
                                <Alert className="w-full" tone="warning">
                                    <p>{current.threeCq.error}</p>
                                </Alert>
                            )}
                        </div>
                    )}
                </fieldset>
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
