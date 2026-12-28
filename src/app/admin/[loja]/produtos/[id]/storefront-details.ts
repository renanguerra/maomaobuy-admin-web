import type { ProductDetailItem } from '@/types/collection-curation';

interface Details {
    attributes: ProductDetailItem[];
    variants: Record<string, ProductDetailItem[]>;
}

/** Tira idioma e linha em branco: a API recusa texto vazio. */
const filled = (items: ProductDetailItem[]) =>
    items.flatMap(({ key, value }) => {
        const texts = Object.entries(value).filter(([, text]) => text.trim());
        return texts.length ? [{ key, value: Object.fromEntries(texts) }] : [];
    });

/**
 * Ficha técnica no formato da API. Medida de variação que o produto não tem
 * mais sai: a API recusa a ficha inteira por causa dela, e a tela não a mostra.
 */
export function detailsPayload({ attributes, variants }: Details, variantIds: readonly string[]): Details {
    return {
        attributes: filled(attributes),
        variants: Object.fromEntries(
            variantIds.map((id) => [id, filled(variants[id] ?? [])] as const).filter(([, items]) => items.length > 0),
        ),
    };
}
