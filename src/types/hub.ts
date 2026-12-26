/** MaoMao Hub (25/12/2026). Espelho de `apps/admin/src/hub` e `libs/services/src/hub` do backend. */
export const HUB_KINDS = ['PRODUCT', 'EVENT', 'RADAR', 'ARTICLE'] as const;
export type HubKind = (typeof HUB_KINDS)[number];
export type HubListState = 'REVIEW' | 'PUBLISHED' | 'WITHDRAWN';

export const HUB_SOURCE_TYPES = ['OFFICIAL', 'MANUFACTURER', 'RETAILER', 'COMMUNITY'] as const;
export type HubSourceType = (typeof HUB_SOURCE_TYPES)[number];
export const HUB_FRANCHISES = ['POKEMON', 'ONE_PIECE', 'YUGIOH', 'DIGIMON', 'MAGIC', 'OTHER'] as const;
export const HUB_CATEGORIES = [
    'COLLECTION',
    'BOOSTER_BOX',
    'BOOSTER_PACK',
    'GIFT_BOX',
    'TIN',
    'SET',
    'ACCESSORY',
    'FIGURE',
    'OTHER',
] as const;
export const HUB_IMAGE_RIGHTS = ['OWN', 'AUTHORIZED'] as const;
export const HUB_FEATURED_CARDS_MAX = 6;
export const HUB_MARKETS = ['CN', 'HK', 'TW', 'JP'] as const;
export const HUB_LANGUAGES = ['ZH', 'ZH_HANT', 'JA', 'EN'] as const;
export const HUB_UNITS = ['BOX', 'PACK', 'SET', 'UNIT'] as const;
export const HUB_EVENT_TYPES = [
    'ANNOUNCEMENT',
    'PREORDER_OPEN',
    'PREORDER_CLOSE',
    'RELEASE',
    'REPRINT',
    'OFFICIAL_EVENT',
] as const;
export const HUB_PRECISIONS = ['DAY', 'MONTH', 'WINDOW', 'UNKNOWN'] as const;
export const HUB_LIFECYCLES = ['SCHEDULED', 'OCCURRED', 'POSTPONED', 'CANCELLED'] as const;

export interface HubSourceRef {
    url: string;
    publisher: string;
    titleOriginal: string | null;
    publishedAt: string | null;
    checkedAt: string;
}

export interface HubEvidence {
    source: string;
    excerpt: string;
}

export interface HubDate {
    precision: (typeof HUB_PRECISIONS)[number] | 'INSTANT';
    localDate: string | null;
    endLocalDate: string | null;
    instantUtc: string | null;
}

export interface HubImage {
    key: string;
    rights: (typeof HUB_IMAGE_RIGHTS)[number];
    credit: string | null;
}

export interface HubFeaturedCard {
    name: string;
    originalName: string | null;
    number: string | null;
    rarity: string | null;
    reason: string;
    image: HubImage | null;
}

interface HubPayloadBase {
    sources: HubSourceRef[];
}

export interface HubProductPayload extends HubPayloadBase {
    originalName: string;
    displayNamePt: string;
    aliases: string[];
    officialCode: string | null;
    manufacturer: string | null;
    franchise: (typeof HUB_FRANCHISES)[number];
    collection: string | null;
    /** Conteúdo salvo antes destes campos existirem vem sem eles. */
    collectionId?: string | null;
    category: (typeof HUB_CATEGORIES)[number];
    market: (typeof HUB_MARKETS)[number];
    language: (typeof HUB_LANGUAGES)[number];
    regionExclusive: boolean | null;
    summaryPt: string | null;
    contents: { name: string; quantity: number | null; unit: string | null }[];
    variants: { name: string; originalName: string | null; officialCode: string | null; notes: string | null }[];
    msrp: { amountMinor: number; currency: 'CNY'; unit: (typeof HUB_UNITS)[number] } | null;
    commerceProductId: string | null;
    image?: HubImage | null;
    featuredCards?: HubFeaturedCard[];
    evidence: Partial<Record<'msrp' | 'regionExclusive' | 'contents' | 'featuredCards', HubEvidence>>;
}

export interface HubEventPayload extends HubPayloadBase {
    productId: string;
    type: (typeof HUB_EVENT_TYPES)[number];
    date: HubDate;
    certainty: 'CONFIRMED' | 'PROVISIONAL' | 'UNKNOWN';
    lifecycle: (typeof HUB_LIFECYCLES)[number];
    venue: string | null;
    notePt: string | null;
    evidence: Partial<Record<'date' | 'lifecycle', HubEvidence>>;
}

export interface HubRadarPayload extends HubPayloadBase {
    headline: string;
    summary: string;
    productId: string | null;
    correctionNote: string | null;
    image?: HubImage | null;
}

export interface HubArticlePayload extends HubPayloadBase {
    title: string;
    summary: string;
    body: string;
    productId: string | null;
    correctionNote: string | null;
    image?: HubImage | null;
}

export type HubPayload = HubProductPayload | HubEventPayload | HubRadarPayload | HubArticlePayload;

export interface HubListItem {
    id: string;
    kind: HubKind;
    slug: string;
    title: string;
    product: { id: string; title: string } | null;
    draft: { version: number; hash: string; problems: string[] } | null;
    publishedVersion: number | null;
    withdrawn: boolean;
    updatedAt: string;
}

export interface HubFieldChange {
    field: string;
    from: unknown;
    to: unknown;
}

export interface HubRecord {
    id: string;
    kind: HubKind;
    slug: string;
    publishedVersion: number | null;
    publishedAt: string | null;
    withdrawnAt: string | null;
    product: { id: string; title: string } | null;
    draft: { version: number; changeReason: string | null } | null;
    payload: HubPayload;
    hash: string;
    changes: HubFieldChange[];
    problems: string[];
    /** Endereço de cada imagem do conteúdo, pela chave. */
    images: Record<string, string>;
    sourceTypes: { url: string; type: HubSourceType }[];
    observations: {
        id: string;
        sourceUrl: string;
        capturedAt: string;
        payload: {
            originalTitle?: string;
            summaryPt?: string | null;
            claims?: { field: string; value: string; evidence: string | null }[];
        };
    }[];
    revisions: {
        version: number;
        status: 'DRAFT' | 'PUBLISHED' | 'REJECTED';
        changeReason: string | null;
        decisionReason: string | null;
        createdAt: string;
        decidedAt: string | null;
    }[];
}

export interface HubSource {
    id: string;
    host: string;
    name: string;
    type: HubSourceType;
    accessNote: string | null;
}

export type HubImportAction =
    'CREATE' | 'UPDATE' | 'NO_CHANGE' | 'ALREADY_IMPORTED' | 'NEEDS_DECISION' | 'SKIPPED' | 'REJECTED';

export interface HubImportRow {
    index: number;
    title: string | null;
    action: HubImportAction;
    problems: string[];
    warnings: string[];
    candidates: { recordId: string; title: string }[];
    /** Foto da pasta que a linha vai usar. */
    imageFile: string | null;
    changes: { recordId: string; kind: HubKind; title: string; isNew: boolean; fields: HubFieldChange[] }[];
}

export interface HubImportResult {
    runKey: string;
    committed: boolean;
    replayed: boolean;
    rows: HubImportRow[];
}
