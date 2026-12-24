/** Respostas do painel da vitrine (`/home/*` no app admin). */

export interface StorefrontImage {
    key: string;
    url: string | null;
    alt: string;
}

export interface StorefrontProductRef {
    id: string;
    name: string;
    slug: string;
    isPublished: boolean;
    inStock: boolean;
    imageUrl: string | null;
}

export type FeedbackStatus = 'LIVE' | 'AWAITING_AUTHORIZATION' | 'HIDDEN';

export interface FeedbackPost {
    id: string;
    image: StorefrontImage;
    instagramHandle: string;
    postUrl: string;
    product: StorefrontProductRef | null;
    authorizedAt: string | null;
    authorizationNote: string | null;
    isVisible: boolean;
    status: FeedbackStatus;
}

export interface CategoryShortcut {
    id: string;
    name: string;
    slug: string;
    image: StorefrontImage | null;
    productCount: number;
}

export type CustomerReviewStatus = 'PENDING' | 'PUBLISHED' | 'HIDDEN';

/** Avaliação de quem recebeu (`/customer-reviews`). */
export interface CustomerReview {
    id: string;
    source: 'SITE' | 'WHATSAPP' | 'INSTAGRAM';
    status: CustomerReviewStatus;
    /** Nota, texto e nome: nulos quando o cadastro é só a imagem. */
    rating: number | null;
    body: string | null;
    displayName: string | null;
    /** "Fortaleza, CE", do envio vinculado. Ausente em API antiga. */
    city?: string | null;
    /** `AAAA-MM-DD`. */
    receivedOn: string;
    image: { key: string; url: string | null };
    package: { id: string; packageCode: string } | null;
    authorizedAt: string | null;
    authorizationNote: string | null;
    createdAt: string;
}

export type StorefrontImageTarget = 'FEEDBACK' | 'CATEGORY' | 'REVIEW';
