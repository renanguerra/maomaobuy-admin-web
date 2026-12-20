import {
    formatSkuAttributes,
    formatSpecs,
    readSkuAttributesJson,
    VITRINE_CATEGORIES,
    type SkuAttribute,
    type VitrineProduct,
} from './maovitrine-types';

/**
 * Edição em lote da maoVitrine, como `/admin/produtos/editar-em-lote`: o
 * painel exporta um JSON com `id`, a equipe edita e reenvia. Campo ausente
 * não muda; só o que mudou de verdade vai no PATCH (a 3CQ só é chamada
 * quando a declaração muda). Fotos ficam de fora.
 */
export interface VitrineBulkEditBody {
    title?: string;
    priceBrlCents?: number;
    declaredNamePt?: string | null;
    declaredNameZh?: string | null;
    hsCode?: string | null;
    weightGrams?: number | null;
    hasBattery?: boolean;
    skuAttributes?: SkuAttribute[];
    category?: string | null;
    description?: string | null;
    specs?: { label: string; value: string }[];
    isActive?: boolean;
}

export interface VitrineBulkEditRow {
    index: number;
    /** Item original do arquivo, para baixar os que falharam. */
    raw: unknown;
    id: string;
    label: string;
    body: VitrineBulkEditBody;
    errors: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORY_SLUGS = new Set<string>(VITRINE_CATEGORIES.map((c) => c.value));

/** Linha do JSON exportado: os mesmos nomes do "Importar em lote", mais o `id`. */
export function exportVitrineRow(product: VitrineProduct) {
    return {
        id: product.id,
        title: product.title,
        priceBrl: product.priceBrlCents / 100,
        declaredNamePt: product.declaration.namePt,
        declaredNameZh: product.declaration.nameZh,
        hsCode: product.declaration.hsCode,
        weightGrams: product.declaration.weightGrams,
        hasBattery: product.declaration.hasBattery,
        skuAttributes: Object.fromEntries(
            product.declaration.skuAttributes.map((attribute) => [attribute.name, attribute.value]),
        ),
        category: product.category,
        description: product.description,
        specs: Object.fromEntries(product.specs.map((spec) => [spec.label, spec.value])),
        isActive: product.isActive,
    };
}

function has(raw: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(raw, key);
}

function nullableText(raw: Record<string, unknown>, key: string, max: number, errors: string[]): string | null {
    const value = raw[key];
    if (value === null || value === '') return null;
    if (typeof value !== 'string') {
        errors.push(`${key} precisa ser texto ou null`);
        return null;
    }
    const trimmed = value.trim();
    if (trimmed.length > max) errors.push(`${key} com até ${max} caracteres`);
    return trimmed || null;
}

function readSpecs(raw: unknown, errors: string[]): { label: string; value: string }[] {
    if (raw === null) return [];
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

/** Lê o arquivo e monta o PATCH de cada produto contra o que está salvo. */
export function parseVitrineBulkEdit(
    text: string,
    current: ReadonlyMap<string, VitrineProduct>,
): { rows: VitrineBulkEditRow[]; error?: string } {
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

    const seen = new Set<string>();
    const rows = list.map((item, index): VitrineBulkEditRow => {
        const errors: string[] = [];
        const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const id = typeof raw.id === 'string' ? raw.id.trim() : '';
        const product = current.get(id);
        if (!UUID.test(id)) errors.push('id obrigatório (o do JSON exportado)');
        else if (seen.has(id)) errors.push('id repetido no arquivo');
        else if (!product) errors.push('id não encontrado na vitrine');
        seen.add(id);

        const body: VitrineBulkEditBody = {};
        if (has(raw, 'title')) {
            const title = typeof raw.title === 'string' ? raw.title.trim() : '';
            if (title.length < 2 || title.length > 200) errors.push('title com 2 a 200 caracteres');
            else if (title !== product?.title) body.title = title;
        }
        if (has(raw, 'priceBrl') || has(raw, 'priceBrlCents')) {
            const cents = has(raw, 'priceBrlCents')
                ? Number(raw.priceBrlCents)
                : Math.round(
                      (typeof raw.priceBrl === 'string' ? Number(raw.priceBrl.replace(',', '.')) : Number(raw.priceBrl)) *
                          100,
                  );
            if (!Number.isInteger(cents) || cents <= 0) errors.push('priceBrl (reais) maior que zero');
            else if (cents !== product?.priceBrlCents) body.priceBrlCents = cents;
        }
        if (has(raw, 'declaredNamePt')) {
            const value = nullableText(raw, 'declaredNamePt', 200, errors);
            if (value !== (product?.declaration.namePt ?? null)) body.declaredNamePt = value;
        }
        if (has(raw, 'declaredNameZh')) {
            const value = nullableText(raw, 'declaredNameZh', 200, errors);
            if (value !== (product?.declaration.nameZh ?? null)) body.declaredNameZh = value;
        }
        if (has(raw, 'hsCode')) {
            const value =
                raw.hsCode === null || raw.hsCode === '' ? null : String(raw.hsCode).replace(/\D/g, '') || null;
            if (value && !/^\d{6,8}$/.test(value)) errors.push('hsCode (NCM) com 6 a 8 dígitos');
            else if (value !== (product?.declaration.hsCode ?? null)) body.hsCode = value;
        }
        if (has(raw, 'weightGrams')) {
            const value = raw.weightGrams === null || raw.weightGrams === '' ? null : Number(raw.weightGrams);
            if (value !== null && !(Number.isInteger(value) && value > 0 && value <= 30_000))
                errors.push('weightGrams inteiro entre 1 e 30000');
            else if (value !== (product?.declaration.weightGrams ?? null)) body.weightGrams = value;
        }
        if (has(raw, 'hasBattery')) {
            if (typeof raw.hasBattery !== 'boolean') errors.push('hasBattery precisa ser true ou false');
            else if (raw.hasBattery !== product?.declaration.hasBattery) body.hasBattery = raw.hasBattery;
        }
        if (has(raw, 'skuAttributes')) {
            const attributes = readSkuAttributesJson(raw.skuAttributes, errors);
            // Produto antigo sem atributos volta com {} e segue igual; quem
            // já tem não pode zerar (a 3CQ exige ao menos um).
            if (attributes.length === 0) {
                if ((product?.declaration.skuAttributes.length ?? 0) > 0)
                    errors.push('skuAttributes não pode ficar vazio: pelo menos um, ex.: { "Color": "Red" }');
            } else if (formatSkuAttributes(attributes) !== formatSkuAttributes(product?.declaration.skuAttributes ?? []))
                body.skuAttributes = attributes;
        }
        if (has(raw, 'category')) {
            const value = raw.category === null || raw.category === '' ? null : raw.category;
            if (value !== null && !(typeof value === 'string' && CATEGORY_SLUGS.has(value)))
                errors.push(`categoria desconhecida: ${String(value)}`);
            else if (value !== (product?.category ?? null)) body.category = value as string | null;
        }
        if (has(raw, 'description')) {
            const value = nullableText(raw, 'description', 5000, errors);
            if (value !== (product?.description ?? null)) body.description = value;
        }
        if (has(raw, 'specs')) {
            const specs = readSpecs(raw.specs, errors);
            if (formatSpecs(specs) !== formatSpecs(product?.specs ?? [])) body.specs = specs;
        }
        if (has(raw, 'isActive')) {
            if (typeof raw.isActive !== 'boolean') errors.push('isActive precisa ser true ou false');
            else if (raw.isActive !== product?.isActive) body.isActive = raw.isActive;
        }
        return {
            index,
            raw: item,
            id,
            label: product?.title ?? (typeof raw.title === 'string' ? raw.title : id || `#${index + 1}`),
            body,
            errors,
        };
    });
    return { rows };
}
