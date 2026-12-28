'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { LocalizedField } from '@/components/admin/LocalizedField';
import { SectionCard } from '@/components/admin/SectionCard';
import { publishedTone, StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminProduct } from '@/types/api';
import type {
    LocalizedText,
    ProductDetailItem,
    ProductDetailKey,
    ProductListing,
    ProductOrigin,
    StoreTextLocale,
} from '@/types/collection-curation';

const PRODUCT_KEYS: readonly ProductDetailKey[] = [
    'material',
    'care',
    'dimensions',
    'weight',
    'width',
    'height',
    'length',
    'diameter',
];
const VARIANT_KEYS: readonly ProductDetailKey[] = [
    'bust',
    'waist',
    'hips',
    'shoulder',
    'sleeve',
    'length',
    'width',
    'height',
    'diameter',
    'dimensions',
    'weight',
];

interface Draft {
    origin: ProductOrigin | '';
    curatorNote: LocalizedText | null;
    attributes: ProductDetailItem[];
    variants: Record<string, ProductDetailItem[]>;
}

const draftOf = (listing: ProductListing): Draft => ({
    origin: listing.origin ?? '',
    curatorNote: listing.curatorNote ?? null,
    attributes: listing.details?.attributes ?? [],
    variants: listing.details?.variants ?? {},
});

/** Tira idioma e linha em branco: a API recusa texto vazio. */
const filled = (items: ProductDetailItem[]) =>
    items.flatMap(({ key, value }) => {
        const texts = Object.entries(value).filter(([, text]) => text.trim());
        return texts.length ? [{ key, value: Object.fromEntries(texts) }] : [];
    });

/**
 * A peça na loja do endereço, quando não é a BR: publicação, origem, nota de
 * curadoria e ficha técnica. Preço e estoque continuam nas seções do produto.
 */
export function ProductStorefrontSection({ product }: { product: AdminProduct }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [listing, setListing] = useState<ProductListing>();
    const [draft, setDraft] = useState<Draft>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState<'save' | 'publish'>();
    const path = `/products/${product.id}/listing`;

    const load = useCallback(() => {
        api<ProductListing>(path)
            .then((loaded) => {
                setListing(loaded);
                setDraft(draftOf(loaded));
                setError(undefined);
            })
            .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [path, t]);

    useEffect(() => {
        load();
    }, [load]);

    const reportError = (err: unknown) =>
        notify({
            tone: 'danger',
            title: t('common.errors.actionTitle'),
            description: err instanceof ApiError ? err.message : t('common.errors.generic'),
        });

    async function togglePublished() {
        if (!listing) return;
        setBusy('publish');
        try {
            const next = await api<ProductListing>(path, {
                method: 'PUT',
                body: JSON.stringify({ isPublished: !listing.isPublished }),
            });
            // O rascunho em edição fica como está.
            setListing((current) => ({ ...current, ...next }));
            notify({ tone: 'success', title: t(next.isPublished ? 'storeListing.published' : 'storeListing.hidden') });
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    async function save() {
        if (!draft) return;
        setBusy('save');
        try {
            const next = await api<ProductListing>(`${path}/details`, {
                method: 'PUT',
                body: JSON.stringify({
                    origin: draft.origin || null,
                    curatorNote: draft.curatorNote,
                    details: {
                        attributes: filled(draft.attributes),
                        variants: Object.fromEntries(
                            Object.entries(draft.variants)
                                .map(([id, items]) => [id, filled(items)] as const)
                                .filter(([, items]) => items.length > 0),
                        ),
                    },
                }),
            });
            setListing((current) => ({ ...current, ...next }));
            setDraft(draftOf(next));
            notify({ tone: 'success', title: t('storeListing.saved') });
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    const dirty = Boolean(listing && draft && JSON.stringify(draftOf(listing)) !== JSON.stringify(draft));
    const locales = listing?.locales ?? (['pt-BR'] as const);

    return (
        <SectionCard
            description={t('storeListing.description')}
            title={t('storeListing.title')}
            action={
                listing && (
                    <>
                        <StatusPill tone={publishedTone(listing.isPublished)}>
                            {t(listing.isPublished ? 'storeListing.on' : 'storeListing.off')}
                        </StatusPill>
                        <Button
                            loading={busy === 'publish'}
                            onClick={togglePublished}
                            size="small"
                            type="button"
                            variant="secondary"
                        >
                            {t(listing.isPublished ? 'storeListing.hide' : 'storeListing.publish')}
                        </Button>
                    </>
                )
            }
        >
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
            {draft && (
                <div className="grid gap-6">
                    <Select
                        fieldClassName="max-w-sm"
                        hint={t('storeListing.originHint')}
                        label={t('storeListing.origin')}
                        onChange={(event) => setDraft({ ...draft, origin: event.target.value as Draft['origin'] })}
                        options={(['AUTHORIAL', 'SELECTED'] as const).map((value) => ({
                            value,
                            label: t(`storeListing.origins.${value}`),
                        }))}
                        placeholderOption={t('storeListing.originEmpty')}
                        value={draft.origin}
                    />
                    <LocalizedField
                        label={t('storeListing.note')}
                        locales={locales}
                        maxLength={600}
                        multiline
                        onChange={(curatorNote) => setDraft({ ...draft, curatorNote })}
                        value={draft.curatorNote}
                    />
                    <DetailItems
                        items={draft.attributes}
                        keys={PRODUCT_KEYS}
                        locales={locales}
                        onChange={(attributes) => setDraft({ ...draft, attributes })}
                        title={t('storeListing.details')}
                    />
                    {product.variants.map((variant) => (
                        <DetailItems
                            items={draft.variants[variant.externalId] ?? []}
                            key={variant.id}
                            keys={VARIANT_KEYS}
                            locales={locales}
                            onChange={(items) =>
                                setDraft({ ...draft, variants: { ...draft.variants, [variant.externalId]: items } })
                            }
                            title={t('storeListing.measures', { name: variant.label })}
                        />
                    ))}
                    <div className="flex flex-wrap items-center gap-3">
                        <Button disabled={!dirty} loading={busy === 'save'} onClick={save} type="button">
                            {t('common.actions.save')}
                        </Button>
                        {dirty && (
                            <span className="text-sm text-muted dark:text-night-muted">{t('curation.unsaved')}</span>
                        )}
                    </div>
                </div>
            )}
        </SectionCard>
    );
}

function DetailItems({
    title,
    items,
    keys,
    locales,
    onChange,
}: {
    title: string;
    items: ProductDetailItem[];
    keys: readonly ProductDetailKey[];
    locales: readonly StoreTextLocale[];
    onChange: (items: ProductDetailItem[]) => void;
}) {
    const { t } = useTranslation();
    const free = keys.filter((key) => !items.some((item) => item.key === key));
    return (
        <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
            <legend className="p-0 text-sm font-semibold text-ink dark:text-night-text">{title}</legend>
            {items.map((item) => (
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" key={item.key}>
                    <LocalizedField
                        label={t(`storeListing.keys.${item.key}`)}
                        locales={locales}
                        maxLength={300}
                        onChange={(value) =>
                            onChange(items.map((each) => (each.key === item.key ? { ...each, value } : each)))
                        }
                        value={item.value}
                    />
                    <Button
                        aria-label={t('storeListing.removeItem', { name: t(`storeListing.keys.${item.key}`) })}
                        iconOnly
                        onClick={() => onChange(items.filter((each) => each.key !== item.key))}
                        type="button"
                        variant="ghost"
                    >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                </div>
            ))}
            {free.length > 0 && (
                <Select
                    fieldClassName="mt-2 max-w-sm"
                    hideLabel
                    label={t('storeListing.addItem', { name: title })}
                    onChange={(event) =>
                        event.target.value &&
                        onChange([...items, { key: event.target.value as ProductDetailKey, value: {} }])
                    }
                    options={free.map((key) => ({ value: key, label: t(`storeListing.keys.${key}`) }))}
                    placeholderOption={t('storeListing.add')}
                    value=""
                />
            )}
        </fieldset>
    );
}
