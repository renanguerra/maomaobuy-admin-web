/** Contratos da curadoria: `fase-6-maobloom.md` no backend. */
export type LocalizedText = Record<string, string>;
/** Idiomas que a plataforma sabe servir (`STORE_LOCALES`). */
export type StoreTextLocale = 'pt-BR' | 'en';
export type CollectionStatus = 'DRAFT' | 'STUDY' | 'OPEN';
export type PieceRole = 'LEAD' | 'PIECE';

export interface CurationProduct {
    productId: string;
    name: string;
    isPublished: boolean;
    inStock: boolean;
}

export interface CurationPiece extends CurationProduct {
    role: PieceRole;
    note: LocalizedText | null;
    curated: boolean;
}

export interface CurationLook {
    id: string;
    title: LocalizedText;
    note: LocalizedText | null;
    isPublished: boolean;
    products: CurationProduct[];
}

export interface CollectionCuration {
    categoryId: string;
    locales: StoreTextLocale[];
    slug: string;
    name: string;
    status: CollectionStatus;
    intro: LocalizedText | null;
    version: number;
    pieces: CurationPiece[];
    looks: CurationLook[];
    previewExpiresAt: string | null;
}

export interface CollectionPreview {
    slug: string;
    token: string;
    expiresAt: string;
    origin: string | null;
}

export type ProductOrigin = 'AUTHORIAL' | 'SELECTED';

/** Chaves que a API conhece (`PRODUCT_DETAIL_LABELS` no backend). */
export type ProductDetailKey =
    | 'material'
    | 'care'
    | 'dimensions'
    | 'weight'
    | 'bust'
    | 'waist'
    | 'hips'
    | 'shoulder'
    | 'sleeve'
    | 'length'
    | 'width'
    | 'height'
    | 'diameter';

export interface ProductDetailItem {
    key: ProductDetailKey;
    value: LocalizedText;
}

export interface ProductListing {
    storeId: number;
    isPublished: boolean;
    publishedAt: string | null;
    origin?: ProductOrigin | null;
    details?: { attributes: ProductDetailItem[]; variants: Record<string, ProductDetailItem[]> } | null;
    curatorNote?: LocalizedText | null;
    locales?: StoreTextLocale[];
}
