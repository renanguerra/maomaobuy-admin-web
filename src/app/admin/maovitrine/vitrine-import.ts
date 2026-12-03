import { VITRINE_CATEGORIES } from './maovitrine-types';

/**
 * Lote da maoVitrine: um JSON com uma lista de produtos. As fotos vêm por
 * link (o backend baixa); a primeira é a principal.
 */
export interface VitrineImportRow {
    index: number;
    title: string;
    priceCnyCents: number;
    category: string | null;
    description: string | null;
    specs: { label: string; value: string }[];
    images: string[];
    isActive: boolean;
    errors: string[];
}

export const MAX_IMAGES = 9;

export const IMPORT_TEMPLATE = [
    {
        title: 'Giant Panda Plush Toy, 30 cm, Soft Cotton Filling',
        priceCny: 45,
        category: 'plush',
        description: 'Soft and huggable panda plush.\n\nFilled with PP cotton. Machine washable at 30 °C.',
        specs: { Material: 'PP cotton, short plush', 'Recommended age': '3 years+', Size: '30 cm' },
        images: ['https://cdn.exemplo.com/panda-1.jpg', 'https://cdn.exemplo.com/panda-2.jpg'],
    },
    {
        title: '2.4GHz RC Stunt Car, 360° Rotation, Rechargeable',
        priceCny: 89.9,
        category: 'rc-vehicles',
        images: ['https://cdn.exemplo.com/rc-car.jpg'],
        isActive: false,
    },
];

const CATEGORY_SLUGS = new Set<string>(VITRINE_CATEGORIES.map((c) => c.value));

/** Aceita `{ "Material": "ABS" }` ou `[{ "label": "Material", "value": "ABS" }]`. */
function readSpecs(raw: unknown, errors: string[]): { label: string; value: string }[] {
    if (raw === undefined || raw === null) return [];
    const pairs: [unknown, unknown][] = Array.isArray(raw)
        ? raw.map((item) => [item?.label, item?.value])
        : typeof raw === 'object'
          ? Object.entries(raw as Record<string, unknown>)
          : [];
    if (!Array.isArray(raw) && typeof raw !== 'object') errors.push('specs precisa ser objeto ou lista');
    const specs = pairs
        .filter(([label, value]) => typeof label === 'string' && (typeof value === 'string' || typeof value === 'number'))
        .map(([label, value]) => ({ label: String(label).trim().slice(0, 60), value: String(value).trim().slice(0, 300) }))
        .filter((spec) => spec.label && spec.value);
    if (specs.length > 20) errors.push('no máximo 20 especificações');
    return specs.slice(0, 20);
}

function readPrice(raw: Record<string, unknown>, errors: string[]): number {
    if (raw.priceCnyCents !== undefined) {
        const cents = Number(raw.priceCnyCents);
        if (Number.isInteger(cents) && cents > 0) return cents;
        errors.push('priceCnyCents precisa ser inteiro maior que zero');
        return 0;
    }
    const yuan = typeof raw.priceCny === 'string' ? Number(raw.priceCny.replace(',', '.')) : Number(raw.priceCny);
    if (Number.isFinite(yuan) && yuan > 0) return Math.round(yuan * 100);
    errors.push('priceCny (preço em yuan) é obrigatório e maior que zero');
    return 0;
}

export function parseVitrineImport(text: string): { rows: VitrineImportRow[]; error?: string } {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return { rows: [], error: 'O texto não é um JSON válido.' };
    }
    const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { products?: unknown }).products)
          ? (parsed as { products: unknown[] }).products
          : null;
    if (!list) return { rows: [], error: 'O JSON precisa ser uma lista de produtos (ou { "products": [...] }).' };
    if (list.length === 0) return { rows: [], error: 'A lista está vazia.' };
    if (list.length > 500) return { rows: [], error: 'No máximo 500 produtos por lote.' };

    const rows = list.map((item, index): VitrineImportRow => {
        const errors: string[] = [];
        const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const title = typeof raw.title === 'string' ? raw.title.trim() : '';
        if (title.length < 2 || title.length > 200) errors.push('title com 2 a 200 caracteres');
        const priceCnyCents = readPrice(raw, errors);
        let category: string | null = null;
        if (raw.category !== undefined && raw.category !== null && raw.category !== '') {
            if (typeof raw.category === 'string' && CATEGORY_SLUGS.has(raw.category)) category = raw.category;
            else errors.push(`categoria desconhecida: ${String(raw.category)}`);
        }
        const description = typeof raw.description === 'string' ? raw.description.trim() || null : null;
        if (description && description.length > 5000) errors.push('description com até 5.000 caracteres');
        const specs = readSpecs(raw.specs, errors);
        const images = (Array.isArray(raw.images) ? raw.images : typeof raw.image === 'string' ? [raw.image] : [])
            .filter((url): url is string => typeof url === 'string')
            .map((url) => url.trim())
            .filter(Boolean);
        if (images.length === 0) errors.push('pelo menos uma foto em images');
        if (images.length > MAX_IMAGES) errors.push(`no máximo ${MAX_IMAGES} fotos`);
        if (images.some((url) => !/^https:\/\/\S+$/.test(url))) errors.push('todo link de foto precisa começar com https://');
        return {
            index,
            title,
            priceCnyCents,
            category,
            description,
            specs,
            images: images.slice(0, MAX_IMAGES),
            isActive: raw.isActive !== false,
            errors,
        };
    });
    return { rows };
}
