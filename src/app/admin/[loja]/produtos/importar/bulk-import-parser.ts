import type { AdminCategory, ProductSalesChannel } from '@/types/api';
import { slugify } from '../../categorias/slugify';
import {
    assertWholesaleCategoryRules,
    inWholesaleOnlyCategory,
    resolveCategories,
    resolveChinaExclusive,
    resolveInvoiceFields,
    resolveSalesChannel,
    toAmountMinor,
    toInt,
    toNonEmptyString,
    toNullableAmountMinor,
    toNullableMarginBp,
    toNullableSku,
    toOptionalInt,
    type InvoiceFields,
} from '../product-bulk-shared';

export interface BulkImportVariantInput {
    externalId: string;
    label: string;
    amountAdjustmentMinor: string;
    isAvailable: boolean;
}

/** Corpo aceito por `POST /products` — mesmo formato de `toProductPayload`. */
export interface BulkImportProductBody extends InvoiceFields {
    name: string;
    slug: string;
    description: string;
    sourceAmountMinor: string;
    /** Custo unitário em fen, só no painel. */
    costAmountMinor?: string | null;
    /** Código do produto; `undefined` = não mexe, `null` apaga. */
    sku?: string | null;
    /** Piso de margem do atacado em pontos-base; `null` = padrão. */
    minMarginBp?: number | null;
    stock: number;
    /** Selo "Exclusivo da China" no card da loja. */
    isChinaExclusive: boolean;
    weightGrams?: number;
    lengthMm?: number;
    widthMm?: number;
    heightMm?: number;
    /** Varejo (padrão), só atacado (caixa master, só lojista vê) ou os dois. */
    salesChannel?: ProductSalesChannel;
    /** Em fen: da caixa no só atacado, da unidade nos dois canais. */
    wholesaleAmountMinor?: string | null;
    wholesaleMinQuantity?: number | null;
    unitsPerPackage?: number | null;
    categoryIds?: string[];
    subcategoryIds?: string[];
    /** Idioma das cartas (selo no card); ausente = sem idioma. */
    language?: ProductLanguage;
    variants?: BulkImportVariantInput[];
}

/** Mesma lista do formulário do produto (`ProductFormFields`) e do backend. */
export const PRODUCT_LANGUAGES = ['ZH', 'ZH_HANT', 'JA', 'EN', 'KO', 'PT', 'MULTI'] as const;
export type ProductLanguage = (typeof PRODUCT_LANGUAGES)[number];

function resolveLanguage(raw: unknown): { language?: ProductLanguage } {
    if (raw === undefined || raw === null || raw === '') return {};
    const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
    if (!(PRODUCT_LANGUAGES as readonly string[]).includes(code))
        throw new Error(`Campo "language" precisa ser um de: ${PRODUCT_LANGUAGES.join(', ')}.`);
    return { language: code as ProductLanguage };
}

export interface BulkImportPayload {
    product: BulkImportProductBody;
    /** Publicar depois de criado e de as fotos subirem. Ausente = rascunho. */
    publish: boolean;
    /**
     * Fotos na ordem da galeria: URL https (baixada pelo backend em
     * `POST /products/:id/media/from-url`) ou arquivo da pasta importada
     * (enviado pelo navegador, como na galeria do produto).
     */
    images?: BulkImportImage[];
}

export type BulkImportImage = { kind: 'url'; url: string } | { kind: 'file'; file: File; path: string };

/** Arquivos da pasta escolhida, pelo caminho relativo à pasta (ex.: `slug/1-vitrine.png`). */
export type BulkImportLocalFiles = ReadonlyMap<string, File>;

/** Só imagem entra pela pasta: PDF ou vídeo citado por engano não vira mídia do produto. */
export const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|avif)$/i;
const MAX_IMAGES = 10;

export type BulkImportRowResult = { ok: true; payload: BulkImportPayload } | { ok: false; error: string };

export interface BulkImportRow {
    index: number;
    /** Item original do arquivo, sem transformação — usado para reexportar os itens com falha para correção. */
    raw: unknown;
    label: string;
    result: BulkImportRowResult;
}

function resolveVariants(raw: unknown): BulkImportVariantInput[] | undefined {
    if (raw === undefined || raw === null) return undefined;
    if (!Array.isArray(raw)) throw new Error('Campo "variants" precisa ser uma lista.');

    const externalIds = new Set<string>();
    const variants = raw.map((item, index): BulkImportVariantInput => {
        if (typeof item !== 'object' || item === null) throw new Error(`Variação #${index + 1} inválida.`);
        const record = item as Record<string, unknown>;
        const externalId = toNonEmptyString(record.externalId, `variants[${index}].externalId`, 160);
        if (externalIds.has(externalId)) throw new Error(`Identificador de variação duplicado: "${externalId}".`);
        externalIds.add(externalId);
        return {
            externalId,
            label: toNonEmptyString(record.label, `variants[${index}].label`, 200),
            amountAdjustmentMinor: toAmountMinor(
                record.amountAdjustmentMinor ?? '0',
                `variants[${index}].amountAdjustmentMinor`,
            ),
            isAvailable: record.isAvailable === undefined ? true : Boolean(record.isAvailable),
        };
    });
    return variants.length > 0 ? variants : undefined;
}

function normalizePath(path: string): string {
    return path.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

/**
 * `images` aceita URL https ou caminho de arquivo da pasta (relativo à pasta
 * ou à subpasta do produto). Sem `images` e com pasta, usa as imagens da
 * subpasta com o nome do slug, em ordem de nome (1-vitrine, 2-capa...).
 */
function resolveImages(raw: unknown, slug: string, localFiles?: BulkImportLocalFiles): BulkImportImage[] | undefined {
    if (raw === undefined || raw === null) {
        if (!localFiles) return undefined;
        const prefix = `${slug}/`;
        const found = [...localFiles.entries()]
            .filter(
                ([path]) =>
                    path.startsWith(prefix) && !path.slice(prefix.length).includes('/') && IMAGE_EXTENSIONS.test(path),
            )
            .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
        if (found.length > MAX_IMAGES)
            throw new Error(`A pasta "${slug}" tem ${found.length} imagens; o máximo é ${MAX_IMAGES}.`);
        return found.length > 0 ? found.map(([path, file]) => ({ kind: 'file', file, path })) : undefined;
    }
    if (!Array.isArray(raw)) throw new Error('Campo "images" precisa ser uma lista de URLs ou de arquivos da pasta.');
    if (raw.length > MAX_IMAGES) throw new Error(`No máximo ${MAX_IMAGES} imagens por produto.`);

    const images = raw.map((item, index): BulkImportImage => {
        if (typeof item !== 'string' || item.trim().length === 0)
            throw new Error(`Campo "images[${index}]" precisa ser uma URL ou o nome de um arquivo.`);
        const value = item.trim();
        if (/^https:\/\//.test(value)) {
            if (value.length > 2048) throw new Error(`Campo "images[${index}]" excede 2048 caracteres.`);
            return { kind: 'url', url: value };
        }
        if (!localFiles)
            throw new Error(
                `Campo "images[${index}]" precisa começar com https:// — para usar arquivos, importe a pasta.`,
            );
        const path = normalizePath(value);
        if (!IMAGE_EXTENSIONS.test(path)) throw new Error(`Imagem "${value}" precisa ser PNG, JPG, WebP, GIF ou AVIF.`);
        for (const candidate of [path, `${slug}/${path}`]) {
            const file = localFiles.get(candidate);
            if (file) return { kind: 'file', file, path: candidate };
        }
        throw new Error(`Imagem "${value}" não está na pasta.`);
    });
    return images.length > 0 ? images : undefined;
}

function parseItem(
    raw: unknown,
    categories: readonly AdminCategory[],
    localFiles?: BulkImportLocalFiles,
): BulkImportPayload {
    if (typeof raw !== 'object' || raw === null) throw new Error('Cada produto precisa ser um objeto JSON.');
    const record = raw as Record<string, unknown>;

    const { name, isChinaExclusive } = resolveChinaExclusive(
        toNonEmptyString(record.name, 'name', 300),
        record.isChinaExclusive,
    );
    if (!name) throw new Error('Campo "name" ficou vazio depois de tirar o prefixo "EXCLUSIVO".');
    const slugSource = typeof record.slug === 'string' && record.slug.trim() ? record.slug : name;
    const slug = slugify(slugSource);
    if (!slug) throw new Error('Não foi possível gerar um slug válido — informe "slug" ou "name".');

    const description = toNonEmptyString(record.description, 'description', 20_000);
    if (record.isPublished !== undefined && typeof record.isPublished !== 'boolean')
        throw new Error('Campo "isPublished" precisa ser true ou false.');

    const taxonomy = resolveCategories(record.categories, categories);
    const wholesaleCategory = inWholesaleOnlyCategory(taxonomy.categoryIds, categories);
    // Sem canal no arquivo, item da Caixa Master não pode nascer no varejo.
    const channel = resolveSalesChannel(record, wholesaleCategory ? 'WHOLESALE_ONLY' : 'RETAIL_ONLY');
    const weightGrams = toOptionalInt(record.weightGrams, 'weightGrams', 1);
    if (wholesaleCategory) assertWholesaleCategoryRules(channel.salesChannel, weightGrams);

    return {
        product: {
            name,
            slug,
            description,
            sourceAmountMinor: toAmountMinor(record.sourceAmountMinor, 'sourceAmountMinor'),
            costAmountMinor: toNullableAmountMinor(record.costAmountMinor, 'costAmountMinor'),
            sku: toNullableSku(record.sku),
            minMarginBp: toNullableMarginBp(record.minMarginBp),
            stock: toInt(record.stock, 'stock', 0),
            isChinaExclusive: isChinaExclusive ?? false,
            weightGrams,
            lengthMm: toOptionalInt(record.lengthMm, 'lengthMm', 1),
            widthMm: toOptionalInt(record.widthMm, 'widthMm', 1),
            heightMm: toOptionalInt(record.heightMm, 'heightMm', 1),
            ...resolveInvoiceFields(record),
            ...channel,
            ...taxonomy,
            ...resolveLanguage(record.language),
            variants: resolveVariants(record.variants),
        },
        images: resolveImages(record.images, slug, localFiles),
        publish: record.isPublished === true,
    };
}

/**
 * Lê o JSON colado/enviado pelo admin e valida cada item contra as mesmas
 * regras do backend, resolvendo slugs de categoria/subcategoria para os IDs
 * que `POST /products` espera. Erros ficam por item — um produto inválido não
 * impede a importação dos demais.
 */
export function parseBulkImportDocument(
    text: string,
    categories: readonly AdminCategory[],
    localFiles?: BulkImportLocalFiles,
): BulkImportRow[] {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('invalidJson');
    }
    if (!Array.isArray(data)) throw new Error('notArray');

    const seenSlugs = new Set<string>();

    return data.map((raw, index) => {
        const fallbackLabel = `Item ${index + 1}`;
        const rawName =
            typeof raw === 'object' && raw !== null && typeof (raw as Record<string, unknown>).name === 'string'
                ? ((raw as Record<string, unknown>).name as string)
                : undefined;
        try {
            const payload = parseItem(raw, categories, localFiles);
            if (seenSlugs.has(payload.product.slug))
                throw new Error(`Slug "${payload.product.slug}" repetido dentro do próprio arquivo.`);
            seenSlugs.add(payload.product.slug);
            return { index, raw, label: payload.product.name || fallbackLabel, result: { ok: true, payload } };
        } catch (err) {
            return {
                index,
                raw,
                label: rawName ?? fallbackLabel,
                result: { ok: false, error: err instanceof Error ? err.message : 'Erro desconhecido.' },
            };
        }
    });
}
