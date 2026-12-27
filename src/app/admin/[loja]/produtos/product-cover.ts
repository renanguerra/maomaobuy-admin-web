import type { AdminProductMedia } from '@/types/api';

/** Teto de `PUT /products/:id/media/order`; acima dele a galeria não pode mais ser reordenada. */
export const MAX_PRODUCT_MEDIA = 200;

/** Teto do `sortOrder` aceito ao registrar a mídia. */
const MAX_SORT_ORDER = 10_000;

type CoverMedia = Pick<AdminProductMedia, 'id' | 'type' | 'sortOrder'>;

/** Chamadas à API, recebidas de fora para a troca poder ser testada sem rede. */
export interface CoverSwapCalls {
    /** Mídias atuais do produto, na ordem da galeria. */
    loadMedia: () => Promise<readonly CoverMedia[]>;
    upload: (file: File, sortOrder: number) => Promise<Pick<CoverMedia, 'id'>>;
    reorder: (mediaIds: string[]) => Promise<unknown>;
}

export type CoverSwapResult =
    | { status: 'done' }
    /** Nada subiu: dá para reenviar. */
    | { status: 'failed'; error: unknown }
    | { status: 'galleryFull' }
    /** A foto nova está na galeria, mas não em primeiro. */
    | { status: 'reorderFailed'; error: unknown }
    /** A resposta do envio se perdeu e a foto pode estar na galeria. */
    | { status: 'uncertain'; error: unknown };

/** Capa nova em primeiro, capa anterior no fim, o resto na ordem em que estava. */
export function buildCoverOrder(currentIds: readonly string[], newCoverId: string, previousCoverId?: string): string[] {
    const middle = currentIds.filter((id) => id !== newCoverId && id !== previousCoverId);
    const hasPrevious =
        previousCoverId !== undefined && previousCoverId !== newCoverId && currentIds.includes(previousCoverId);
    return [newCoverId, ...middle, ...(hasPrevious ? [previousCoverId] : [])];
}

/** Erro sem resposta (rede) ou 5xx: o servidor pode ter gravado mesmo assim. */
function mayHaveBeenSaved(error: unknown): boolean {
    if (error instanceof TypeError) return true;
    const status = (error as { status?: unknown } | undefined)?.status;
    return typeof status === 'number' && status >= 500;
}

/**
 * Troca a capa sem apagar nada. A foto nova entra no fim da galeria e só então
 * vai para o começo: se a reordenação falhar, a loja segue com a capa antiga.
 */
export async function replaceProductCover(file: File, calls: CoverSwapCalls): Promise<CoverSwapResult> {
    let before: readonly CoverMedia[];
    try {
        before = await calls.loadMedia();
    } catch (error) {
        return { status: 'failed', error };
    }
    if (before.length >= MAX_PRODUCT_MEDIA) return { status: 'galleryFull' };

    // A loja usa a primeira IMAGEM como capa; vídeo ou PDF à frente não conta.
    const previousCoverId = before.find((media) => media.type === 'IMAGE')?.id;
    const lastSortOrder = before.reduce((last, media) => Math.max(last, media.sortOrder), -1);

    let newCoverId: string;
    try {
        newCoverId = (await calls.upload(file, Math.min(lastSortOrder + 1, MAX_SORT_ORDER))).id;
    } catch (error) {
        if (!mayHaveBeenSaved(error)) return { status: 'failed', error };
        const after = await calls.loadMedia().catch(() => undefined);
        const known = new Set(before.map((media) => media.id));
        return after?.every((media) => known.has(media.id))
            ? { status: 'failed', error }
            : { status: 'uncertain', error };
    }

    let currentIds = [...before.map((media) => media.id), newCoverId];
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            // A galeria pode ter mudado no meio: a segunda tentativa relê a lista.
            if (attempt > 0) currentIds = (await calls.loadMedia()).map((media) => media.id);
            const order = buildCoverOrder(currentIds, newCoverId, previousCoverId);
            const alreadyOrdered =
                order.length === currentIds.length && order.every((id, index) => id === currentIds[index]);
            if (!alreadyOrdered) await calls.reorder(order);
            return { status: 'done' };
        } catch (error) {
            lastError = error;
        }
    }
    return { status: 'reorderFailed', error: lastError };
}
