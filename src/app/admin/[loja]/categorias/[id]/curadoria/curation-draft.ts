import type {
    CollectionCuration,
    CollectionStatus,
    CurationPiece,
    CurationProduct,
    LocalizedText,
} from '@/types/collection-curation';

/** A abertura da página comporta até três (mesmo limite da API). */
export const MAX_LEADS = 3;
export const MIN_LOOK_PIECES = 2;
export const MAX_LOOK_PIECES = 4;

export interface LookDraft {
    key: string;
    title: LocalizedText;
    note: LocalizedText | null;
    isPublished: boolean;
    products: CurationProduct[];
}

export interface CurationDraft {
    status: CollectionStatus;
    intro: LocalizedText | null;
    pieces: CurationPiece[];
    looks: LookDraft[];
}

export function draftOf(curation: CollectionCuration): CurationDraft {
    return {
        status: curation.status,
        intro: curation.intro,
        pieces: curation.pieces,
        looks: curation.looks.map(({ id, ...look }) => ({ key: id, ...look })),
    };
}

/** Troca a peça de lugar; fora dos limites, a lista volta igual. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
    const next = [...list];
    if (to < 0 || to >= list.length) return next;
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}

/** O que impede de salvar, como chave de tradução; nulo se pode. */
export function draftProblem(draft: CurationDraft): 'lookTitle' | 'lookPieces' | null {
    for (const look of draft.looks) {
        if (!Object.values(look.title).some((text) => text.trim())) return 'lookTitle';
        if (look.products.length < MIN_LOOK_PIECES) return 'lookPieces';
    }
    return null;
}

/** Composição publicada que o site vai esconder por falta de peça à venda. */
export function lookHidden(look: Pick<LookDraft, 'isPublished' | 'products'>): boolean {
    return look.isPublished && look.products.filter((p) => p.isPublished && p.inStock).length < MIN_LOOK_PIECES;
}

/**
 * Corpo do `PUT`. Salvar fixa a ordem que está na tela, inclusive das peças
 * que ainda não tinham posição.
 */
export function payloadOf(draft: CurationDraft, version: number) {
    return {
        version,
        status: draft.status,
        intro: draft.intro,
        pieces: draft.pieces.map(({ productId, role, note }) => ({ productId, role, note })),
        looks: draft.looks.map(({ title, note, isPublished, products }) => ({
            title,
            note,
            isPublished,
            productIds: products.map((product) => product.productId),
        })),
    };
}
