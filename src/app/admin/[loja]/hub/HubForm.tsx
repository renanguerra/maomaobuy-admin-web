'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import {
    HUB_CATEGORIES,
    HUB_EVENT_TYPES,
    HUB_FEATURED_CARDS_MAX,
    HUB_FRANCHISES,
    HUB_LANGUAGES,
    HUB_LIFECYCLES,
    HUB_MARKETS,
    HUB_PRECISIONS,
    HUB_UNITS,
    type HubArticlePayload,
    type HubDate,
    type HubEventPayload,
    type HubKind,
    type HubPayload,
    type HubProductPayload,
    type HubRadarPayload,
} from '@/types/hub';
import { EvidenceField, HubPicker, orNull, RowsField } from './hub-form-parts';
import { HubImageField } from './HubImageField';

const NO_DATE: HubDate = { precision: 'UNKNOWN', localDate: null, endLocalDate: null, instantUtc: null };

/** Ponto de partida de um cadastro à mão. */
export function emptyPayload(kind: HubKind): HubPayload {
    const post = { summary: '', productId: null, correctionNote: null, image: null, sources: [] };
    switch (kind) {
        case 'PRODUCT':
            return {
                originalName: '',
                displayNamePt: '',
                aliases: [],
                officialCode: null,
                manufacturer: null,
                franchise: 'POKEMON',
                collection: null,
                collectionId: null,
                category: 'BOOSTER_BOX',
                market: 'CN',
                language: 'ZH',
                regionExclusive: null,
                summaryPt: null,
                contents: [],
                variants: [],
                msrp: null,
                commerceProductId: null,
                image: null,
                featuredCards: [],
                sources: [],
                evidence: {},
            };
        case 'EVENT':
            return {
                productId: '',
                type: 'RELEASE',
                date: NO_DATE,
                certainty: 'UNKNOWN',
                lifecycle: 'SCHEDULED',
                venue: null,
                notePt: null,
                sources: [],
                evidence: {},
            };
        case 'RADAR':
            return { headline: '', ...post };
        case 'ARTICLE':
            return { title: '', body: '', ...post };
    }
}

interface HubFormProps {
    kind: HubKind;
    value: HubPayload;
    onChange: (value: HubPayload) => void;
    /** Ficha ligada; numa embalagem, a coleção dela. */
    productTitle?: string;
    images?: Record<string, string>;
    /** Registro já criado: a data não troca de ficha. */
    existing?: boolean;
    disabled?: boolean;
}

export function HubForm({ kind, value, onChange, productTitle, images = {}, existing, disabled }: HubFormProps) {
    const { t } = useTranslation();
    return (
        <fieldset className="m-0 grid min-w-0 gap-5 border-0 p-0" disabled={disabled}>
            {kind === 'PRODUCT' && (
                <ProductFields
                    collectionTitle={productTitle}
                    images={images}
                    onChange={onChange}
                    value={value as HubProductPayload}
                />
            )}
            {kind === 'EVENT' && (
                <EventFields
                    existing={existing}
                    onChange={onChange}
                    productTitle={productTitle}
                    value={value as HubEventPayload}
                />
            )}
            {(kind === 'RADAR' || kind === 'ARTICLE') && (
                <PostFields
                    images={images}
                    kind={kind}
                    onChange={onChange}
                    productTitle={productTitle}
                    value={value as HubRadarPayload | HubArticlePayload}
                />
            )}
            <RowsField
                addLabel={t('hub.record.addSource')}
                empty={{
                    url: '',
                    publisher: '',
                    titleOriginal: null,
                    publishedAt: null,
                    checkedAt: new Date().toISOString().slice(0, 10),
                }}
                fields={[
                    { key: 'url', label: t('hub.fields.url'), type: 'url', required: true },
                    { key: 'publisher', label: t('hub.fields.publisher'), required: true },
                    { key: 'titleOriginal', label: t('hub.fields.titleOriginal') },
                    { key: 'publishedAt', label: t('hub.fields.publishedAt') },
                    { key: 'checkedAt', label: t('hub.fields.checkedAt'), required: true },
                ]}
                label={t('hub.fields.sources')}
                onChange={(sources) => onChange({ ...value, sources })}
                rows={value.sources}
            />
        </fieldset>
    );
}

function ProductFields({
    value,
    onChange,
    collectionTitle,
    images,
}: {
    value: HubProductPayload;
    collectionTitle?: string;
    images: Record<string, string>;
    onChange: (value: HubProductPayload) => void;
}) {
    const { t } = useTranslation();
    const set = (patch: Partial<HubProductPayload>) => onChange({ ...value, ...patch });
    const [price, setPrice] = useState(() => (value.msrp ? (value.msrp.amountMinor / 100).toFixed(2) : ''));
    const [aliases, setAliases] = useState(() => value.aliases.join(', '));

    function changePrice(text: string) {
        setPrice(text);
        const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.trim());
        const amountMinor = match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : 0;
        if (amountMinor > 0) set({ msrp: { amountMinor, currency: 'CNY', unit: value.msrp?.unit ?? 'BOX' } });
        else set({ msrp: null, evidence: { ...value.evidence, msrp: undefined } });
    }

    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2">
                <Input
                    label={t('hub.fields.displayNamePt')}
                    maxLength={200}
                    onChange={(event) => set({ displayNamePt: event.target.value })}
                    required
                    value={value.displayNamePt}
                />
                <Input
                    label={t('hub.fields.originalName')}
                    maxLength={200}
                    onChange={(event) => set({ originalName: event.target.value })}
                    required
                    value={value.originalName}
                />
                <Input
                    label={t('hub.fields.manufacturer')}
                    maxLength={120}
                    onChange={(event) => set({ manufacturer: orNull(event.target.value) })}
                    value={value.manufacturer ?? ''}
                />
                <Input
                    label={t('hub.fields.officialCode')}
                    maxLength={60}
                    onChange={(event) => set({ officialCode: orNull(event.target.value) })}
                    value={value.officialCode ?? ''}
                />
                <Select
                    label={t('hub.fields.franchise')}
                    onChange={(event) => set({ franchise: event.target.value as HubProductPayload['franchise'] })}
                    options={HUB_FRANCHISES.map((item) => ({ value: item, label: t(`hub.options.franchise.${item}`) }))}
                    value={value.franchise}
                />
                <Select
                    label={t('hub.fields.category')}
                    onChange={(event) => {
                        const category = event.target.value as HubProductPayload['category'];
                        // Coleção não fica dentro de outra.
                        set({ category, ...(category === 'COLLECTION' ? { collectionId: null } : {}) });
                    }}
                    options={HUB_CATEGORIES.map((item) => ({ value: item, label: t(`hub.options.category.${item}`) }))}
                    value={value.category}
                />
                <Select
                    label={t('hub.fields.market')}
                    onChange={(event) => set({ market: event.target.value as HubProductPayload['market'] })}
                    options={HUB_MARKETS.map((item) => ({ value: item, label: t(`hub.options.market.${item}`) }))}
                    value={value.market}
                />
                <Select
                    label={t('hub.fields.language')}
                    onChange={(event) => set({ language: event.target.value as HubProductPayload['language'] })}
                    options={HUB_LANGUAGES.map((item) => ({ value: item, label: t(`hub.options.language.${item}`) }))}
                    value={value.language}
                />
                <Input
                    hint={t('hub.fields.aliasesHint')}
                    label={t('hub.fields.aliases')}
                    onChange={(event) => {
                        setAliases(event.target.value);
                        set({
                            aliases: event.target.value
                                .split(/[,，]/)
                                .map((item) => item.trim())
                                .filter(Boolean),
                        });
                    }}
                    value={aliases}
                />
            </div>
            {value.category !== 'COLLECTION' && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <HubPicker
                        kind="collection"
                        onChange={(collectionId) => set({ collectionId })}
                        title={collectionTitle}
                        value={value.collectionId ?? null}
                    />
                    {!value.collectionId && (
                        <Input
                            hint={t('hub.fields.collectionHint')}
                            label={t('hub.fields.collection')}
                            maxLength={160}
                            onChange={(event) => set({ collection: orNull(event.target.value) })}
                            value={value.collection ?? ''}
                        />
                    )}
                </div>
            )}
            <HubImageField
                images={images}
                label={t('hub.fields.image')}
                onChange={(image) => set({ image })}
                value={value.image}
            />
            <Textarea
                hint={t('hub.fields.summaryPtHint')}
                label={t('hub.fields.summaryPt')}
                maxLength={5000}
                rows={8}
                onChange={(event) => set({ summaryPt: orNull(event.target.value) })}
                value={value.summaryPt ?? ''}
            />
            <div className="grid gap-4 sm:grid-cols-2">
                <Input
                    inputMode="decimal"
                    label={t('hub.fields.msrp')}
                    onChange={(event) => changePrice(event.target.value)}
                    value={price}
                />
                {value.msrp && (
                    <Select
                        label={t('hub.fields.msrpUnit')}
                        onChange={(event) =>
                            set({
                                msrp: { ...value.msrp!, unit: event.target.value as (typeof HUB_UNITS)[number] },
                            })
                        }
                        options={HUB_UNITS.map((item) => ({ value: item, label: t(`hub.options.unit.${item}`) }))}
                        value={value.msrp.unit}
                    />
                )}
            </div>
            {value.msrp && (
                <EvidenceField
                    onChange={(msrp) => set({ evidence: { ...value.evidence, msrp } })}
                    sources={value.sources}
                    value={value.evidence.msrp}
                />
            )}
            <Select
                label={t('hub.fields.regionExclusive')}
                onChange={(event) =>
                    set({ regionExclusive: event.target.value === '' ? null : event.target.value === 'yes' })
                }
                options={[
                    { value: 'yes', label: t('hub.options.yes') },
                    { value: 'no', label: t('hub.options.no') },
                ]}
                placeholderOption={t('hub.options.unknown')}
                value={value.regionExclusive === null ? '' : value.regionExclusive ? 'yes' : 'no'}
            />
            {value.regionExclusive && (
                <EvidenceField
                    onChange={(regionExclusive) => set({ evidence: { ...value.evidence, regionExclusive } })}
                    sources={value.sources}
                    value={value.evidence.regionExclusive}
                />
            )}
            <RowsField
                addLabel={t('hub.record.addItem')}
                empty={{ name: '', quantity: null, unit: null }}
                fields={[
                    { key: 'name', label: t('hub.fields.name'), required: true },
                    { key: 'quantity', label: t('hub.fields.quantity'), type: 'number' },
                    { key: 'unit', label: t('hub.fields.unit') },
                ]}
                label={t('hub.fields.contents')}
                onChange={(contents) => set({ contents })}
                rows={value.contents}
            />
            {value.contents.length > 0 && (
                <EvidenceField
                    onChange={(contents) => set({ evidence: { ...value.evidence, contents } })}
                    sources={value.sources}
                    value={value.evidence.contents}
                />
            )}
            <RowsField
                addLabel={t('hub.record.addItem')}
                empty={{ name: '', originalName: null, officialCode: null, notes: null }}
                fields={[
                    { key: 'name', label: t('hub.fields.name'), required: true },
                    { key: 'originalName', label: t('hub.fields.originalName') },
                    { key: 'officialCode', label: t('hub.fields.officialCode') },
                    { key: 'notes', label: t('hub.fields.notes') },
                ]}
                label={t('hub.fields.variants')}
                onChange={(variants) => set({ variants })}
                rows={value.variants}
            />
            <RowsField
                addLabel={t('hub.record.addCard')}
                empty={{ name: '', originalName: null, number: null, rarity: null, reason: '', image: null }}
                fields={[
                    { key: 'name', label: t('hub.fields.name'), required: true },
                    { key: 'originalName', label: t('hub.fields.originalName') },
                    { key: 'number', label: t('hub.fields.cardNumber') },
                    { key: 'rarity', label: t('hub.fields.cardRarity') },
                    { key: 'reason', label: t('hub.fields.cardReason'), required: true },
                ]}
                hint={t('hub.fields.featuredCardsHint')}
                label={t('hub.fields.featuredCards')}
                max={HUB_FEATURED_CARDS_MAX}
                onChange={(featuredCards) => set({ featuredCards })}
                renderExtra={(card, update) => (
                    <HubImageField
                        images={images}
                        label={t('hub.fields.cardImage')}
                        onChange={(image) => update({ ...card, image })}
                        value={card.image}
                    />
                )}
                rows={value.featuredCards ?? []}
            />
            {(value.featuredCards ?? []).length > 0 && (
                <EvidenceField
                    onChange={(featuredCards) => set({ evidence: { ...value.evidence, featuredCards } })}
                    sources={value.sources}
                    value={value.evidence.featuredCards}
                />
            )}
            <HubPicker
                kind="store"
                onChange={(commerceProductId) => set({ commerceProductId })}
                value={value.commerceProductId}
            />
        </>
    );
}

function EventFields({
    value,
    onChange,
    productTitle,
    existing,
}: {
    value: HubEventPayload;
    onChange: (value: HubEventPayload) => void;
    productTitle?: string;
    existing?: boolean;
}) {
    const { t } = useTranslation();
    const set = (patch: Partial<HubEventPayload>) => onChange({ ...value, ...patch });
    const { date } = value;
    const setDate = (patch: Partial<HubDate>) => set({ date: { ...date, ...patch } });

    function changePrecision(precision: HubDate['precision']) {
        const known = precision !== 'UNKNOWN';
        const day = date.localDate;
        set({
            date: {
                precision,
                localDate: !known
                    ? null
                    : precision === 'MONTH'
                      ? (day?.slice(0, 7) ?? null)
                      : day?.length === 10
                        ? day
                        : null,
                endLocalDate: precision === 'WINDOW' ? date.endLocalDate : null,
                instantUtc: null,
            },
            certainty: known ? (value.certainty === 'UNKNOWN' ? 'PROVISIONAL' : value.certainty) : 'UNKNOWN',
        });
    }

    return (
        <>
            <HubPicker
                kind="hub"
                locked={existing}
                onChange={(productId) => set({ productId: productId ?? '' })}
                title={productTitle}
                value={value.productId || null}
            />
            <div className="grid gap-4 sm:grid-cols-2">
                <Select
                    label={t('hub.fields.type')}
                    onChange={(event) => set({ type: event.target.value as HubEventPayload['type'] })}
                    options={HUB_EVENT_TYPES.map((item) => ({ value: item, label: t(`hub.options.type.${item}`) }))}
                    value={value.type}
                />
                <Select
                    label={t('hub.fields.lifecycle')}
                    onChange={(event) => set({ lifecycle: event.target.value as HubEventPayload['lifecycle'] })}
                    options={HUB_LIFECYCLES.map((item) => ({ value: item, label: t(`hub.options.lifecycle.${item}`) }))}
                    value={value.lifecycle}
                />
                <Select
                    label={t('hub.fields.precision')}
                    onChange={(event) => changePrecision(event.target.value as HubDate['precision'])}
                    options={[...HUB_PRECISIONS, ...(date.precision === 'INSTANT' ? (['INSTANT'] as const) : [])].map(
                        (item) => ({ value: item, label: t(`hub.options.precision.${item}`) }),
                    )}
                    value={date.precision}
                />
                {date.precision !== 'UNKNOWN' && (
                    <Select
                        label={t('hub.fields.certainty')}
                        onChange={(event) => set({ certainty: event.target.value as HubEventPayload['certainty'] })}
                        options={(['PROVISIONAL', 'CONFIRMED'] as const).map((item) => ({
                            value: item,
                            label: t(`hub.options.certainty.${item}`),
                        }))}
                        value={value.certainty}
                    />
                )}
                {date.precision !== 'UNKNOWN' && (
                    <Input
                        disabled={date.precision === 'INSTANT'}
                        label={t(date.precision === 'MONTH' ? 'hub.fields.month' : 'hub.fields.localDate')}
                        onChange={(event) => setDate({ localDate: event.target.value || null })}
                        required
                        type={date.precision === 'MONTH' ? 'month' : 'date'}
                        value={date.localDate ?? ''}
                    />
                )}
                {date.precision === 'WINDOW' && (
                    <Input
                        label={t('hub.fields.endLocalDate')}
                        min={date.localDate ?? undefined}
                        onChange={(event) => setDate({ endLocalDate: event.target.value || null })}
                        required
                        type="date"
                        value={date.endLocalDate ?? ''}
                    />
                )}
            </div>
            {(value.certainty === 'CONFIRMED' || value.evidence.date) && (
                <EvidenceField
                    onChange={(evidence) => set({ evidence: { ...value.evidence, date: evidence } })}
                    sources={value.sources}
                    value={value.evidence.date}
                />
            )}
            {value.lifecycle !== 'SCHEDULED' && (
                <EvidenceField
                    onChange={(lifecycle) => set({ evidence: { ...value.evidence, lifecycle } })}
                    sources={value.sources}
                    value={value.evidence.lifecycle}
                />
            )}
            <Input
                label={t('hub.fields.venue')}
                maxLength={200}
                onChange={(event) => set({ venue: orNull(event.target.value) })}
                value={value.venue ?? ''}
            />
            <Textarea
                label={t('hub.fields.notePt')}
                maxLength={1000}
                onChange={(event) => set({ notePt: orNull(event.target.value) })}
                value={value.notePt ?? ''}
            />
        </>
    );
}

function PostFields({
    kind,
    value,
    onChange,
    productTitle,
    images,
}: {
    kind: 'RADAR' | 'ARTICLE';
    images: Record<string, string>;
    value: HubRadarPayload | HubArticlePayload;
    onChange: (value: HubRadarPayload | HubArticlePayload) => void;
    productTitle?: string;
}) {
    const { t } = useTranslation();
    const title = 'headline' in value ? value.headline : value.title;
    return (
        <>
            <Input
                label={t('hub.fields.title')}
                maxLength={160}
                onChange={(event) =>
                    onChange(
                        'headline' in value
                            ? { ...value, headline: event.target.value }
                            : { ...value, title: event.target.value },
                    )
                }
                required
                value={title}
            />
            <Textarea
                label={t('hub.fields.summary')}
                maxLength={kind === 'RADAR' ? 1000 : 400}
                onChange={(event) => onChange({ ...value, summary: event.target.value })}
                required
                value={value.summary}
            />
            {'body' in value && (
                <HubImageField
                    images={images}
                    label={t('hub.fields.cover')}
                    onChange={(image) => onChange({ ...value, image })}
                    value={value.image}
                />
            )}
            {'body' in value && (
                <Textarea
                    hint={t('hub.fields.bodyHint')}
                    label={t('hub.fields.body')}
                    maxLength={20_000}
                    onChange={(event) => onChange({ ...value, body: event.target.value })}
                    required
                    rows={14}
                    value={value.body}
                />
            )}
            <HubPicker
                kind="hub"
                onChange={(productId) => onChange({ ...value, productId })}
                title={productTitle}
                value={value.productId}
            />
            <Textarea
                hint={t('hub.fields.correctionNoteHint')}
                label={t('hub.fields.correctionNote')}
                maxLength={500}
                onChange={(event) => onChange({ ...value, correctionNote: orNull(event.target.value) })}
                rows={2}
                value={value.correctionNote ?? ''}
            />
        </>
    );
}
