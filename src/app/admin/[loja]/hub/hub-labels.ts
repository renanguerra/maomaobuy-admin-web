import type { useTranslation } from '@/i18n/LanguageProvider';
import type { HubDate, HubEventPayload, HubFieldChange, HubKind, HubProductPayload, HubRecord } from '@/types/hub';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A data não tem título próprio: a API manda o tipo, e a ficha diz de quê. */
export function hubItemTitle(
    t: Translate,
    item: { kind: HubKind; title: string; product: { title: string } | null },
): string {
    if (item.kind !== 'EVENT') return item.title;
    const type = t(`hub.options.type.${item.title as HubEventPayload['type']}`);
    return item.product ? `${type}: ${item.product.title}` : type;
}

/** `2027-03-15` → `15/03/2027`; `2027-03` → `03/2027`. Sem `Date`: o fuso voltaria um dia. */
export function hubDay(value: string | null): string {
    return value ? value.slice(0, 10).split('-').reverse().join('/') : '';
}

export function hubDateLabel(t: Translate, date: HubDate): string {
    if (!date.localDate) return t('hub.options.precision.UNKNOWN');
    return [hubDay(date.localDate), hubDay(date.endLocalDate)].filter(Boolean).join(' a ');
}

export function hubCny(amountMinor: number): string {
    return `¥${(amountMinor / 100).toFixed(2)}`;
}

/** Valor de um campo na comparação, em palavras. */
export function hubChangeValue(t: Translate, change: HubFieldChange, side: 'from' | 'to'): string {
    const value = change[side];
    if (value === null || value === undefined || value === '') return t('hub.record.none');
    switch (change.field) {
        case 'date':
            return hubDateLabel(t, value as HubDate);
        case 'msrp': {
            const msrp = value as NonNullable<HubProductPayload['msrp']>;
            return `${hubCny(msrp.amountMinor)} / ${t(`hub.options.unit.${msrp.unit}`)}`;
        }
        case 'image':
            return t('hub.record.hasImage');
        case 'collectionId':
        case 'commerceProductId':
            return t('hub.options.yes');
        case 'regionExclusive':
            return t(value ? 'hub.options.yes' : 'hub.options.no');
        case 'franchise':
        case 'category':
        case 'market':
        case 'language':
        case 'type':
        case 'certainty':
        case 'lifecycle':
            // O campo e o valor vêm juntos da API: a chave existe no dicionário.
            return t(`hub.options.${change.field}.${value as string}` as Parameters<Translate>[0]);
    }
    if (Array.isArray(value))
        return (
            value
                .map((item: unknown) =>
                    typeof item === 'string'
                        ? item
                        : Object.values(item as Record<string, unknown>)
                              .filter((part) => part && typeof part !== 'object')
                              .join(' '),
                )
                .join('; ') || t('hub.record.none')
        );
    if (typeof value === 'object')
        return (
            Object.values(value as Record<string, { excerpt?: string }>)
                .map((item) => item.excerpt)
                .filter(Boolean)
                .join('; ') || t('hub.record.none')
        );
    return String(value);
}

export function hubTitleOf({ payload }: HubRecord): string {
    if ('displayNamePt' in payload) return payload.displayNamePt;
    if ('headline' in payload) return payload.headline;
    return 'title' in payload ? payload.title : payload.type;
}
