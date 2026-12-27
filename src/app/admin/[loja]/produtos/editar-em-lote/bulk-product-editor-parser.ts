import type { AdminCategory } from '@/types/api';
import { slugify } from '../../categorias/slugify';
import { findLocalFile, normalizePath, type BulkLocalFiles } from '../bulk-folder';
import {
    assertWholesaleCategoryRules,
    inWholesaleOnlyCategory,
    resolveCategories,
    resolveChinaExclusive,
    resolveInvoiceFields,
    resolveSalesChannel,
    type SalesChannelFields,
    toAmountMinor,
    toInt,
    toNonEmptyString,
    toNullableAmountMinor,
    toNullableMarginBp,
    toNullableSku,
    toOptionalInt,
    type InvoiceFields,
} from '../product-bulk-shared';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BulkEditVariantInput {
    externalId: string;
    /** `true` remove a variação existente — os demais campos são ignorados. */
    remove?: boolean;
    label?: string;
    amountAdjustmentMinor?: string;
    isAvailable?: boolean;
}

/** Corpo aceito por `PATCH /products/:id` — mesmo formato de `toProductPayload`, mais o `id` do produto a editar. */
export interface BulkEditProductBody extends Partial<SalesChannelFields>, InvoiceFields {
    id: string;
    name: string;
    slug: string;
    description: string;
    sourceAmountMinor: string;
    /** `undefined` = não mexe; `null` apaga o custo. */
    costAmountMinor?: string | null;
    /** Código do produto; `undefined` = não mexe, `null` apaga. */
    sku?: string | null;
    /** Piso de margem do atacado em pontos-base; `null` = padrão. */
    minMarginBp?: number | null;
    stock: number;
    weightGrams?: number;
    lengthMm?: number;
    widthMm?: number;
    heightMm?: number;
    isPublished: boolean;
    /** `undefined` = arquivo não trouxe o campo, o valor gravado não muda. */
    isChinaExclusive?: boolean;
    isPreSale: boolean;
    releaseDate?: string;
    /** `undefined` = arquivo não trouxe o campo, o valor gravado não muda. */
    isOnDemand?: boolean;
    onDemandLeadDays?: number;
    categoryIds?: string[];
    subcategoryIds?: string[];
    /** `undefined` = arquivo não trouxe o campo, variações existentes não são tocadas. */
    variants?: BulkEditVariantInput[];
    /** Produto da maoVitrine (declaração da 3CQ); `undefined` = não mexe, `null` tira. */
    vitrineProductId?: string | null;
}

/** Capa nova, achada na pasta escolhida. */
export interface BulkEditCover {
    file: File;
    path: string;
}

/** Problema com `coverImage`; a tela traduz pela chave `products.bulkEditor.coverErrors`. */
export type BulkEditCoverErrorReason = 'invalid' | 'noFolder' | 'notImage' | 'notFound';

export type BulkEditRowResult =
    /** `edit` ausente = "só capa": o produto não recebe PATCH. */
    | { ok: true; id: string; edit?: BulkEditProductBody; cover?: BulkEditCover }
    | { ok: false; error: string }
    | { ok: false; coverError: BulkEditCoverErrorReason; path: string };

export interface BulkEditRow {
    index: number;
    /** Item original do arquivo — reexportado para os itens com falha corrigirem e reenviarem. */
    raw: unknown;
    label: string;
    result: BulkEditRowResult;
}

function resolveEditVariants(raw: unknown): BulkEditVariantInput[] | undefined {
    if (raw === undefined || raw === null) return undefined;
    if (!Array.isArray(raw)) throw new Error('Campo "variants" precisa ser uma lista.');

    const externalIds = new Set<string>();
    const variants = raw.map((item, index): BulkEditVariantInput => {
        if (typeof item !== 'object' || item === null) throw new Error(`Variação #${index + 1} inválida.`);
        const record = item as Record<string, unknown>;
        const externalId = toNonEmptyString(record.externalId, `variants[${index}].externalId`, 160);
        if (externalIds.has(externalId)) throw new Error(`Identificador de variação duplicado: "${externalId}".`);
        externalIds.add(externalId);

        if (record.remove === true) return { externalId, remove: true };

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

class CoverImageError extends Error {
    readonly reason: BulkEditCoverErrorReason;
    readonly path: string;

    constructor(reason: BulkEditCoverErrorReason, path: string) {
        super(reason);
        this.reason = reason;
        this.path = path;
    }
}

/** Formatos que o backend aceita como foto; GIF ele recusa. */
const COVER_EXTENSIONS = /\.(png|jpe?g|webp|avif)$/i;

/** Campos que só identificam a linha: com eles e `coverImage`, o item é "só capa". */
const COVER_ONLY_FIELDS = new Set(['id', 'slug', 'name', 'coverImage']);

function resolveCover(raw: unknown, slug: string | undefined, localFiles?: BulkLocalFiles): BulkEditCover {
    if (typeof raw !== 'string' || !raw.trim()) throw new CoverImageError('invalid', String(raw));
    const path = normalizePath(raw);
    if (!localFiles) throw new CoverImageError('noFolder', path);
    if (!COVER_EXTENSIONS.test(path)) throw new CoverImageError('notImage', path);
    const found = findLocalFile(localFiles, path, slug);
    if (!found) throw new CoverImageError('notFound', path);
    return found;
}

function parseItem(
    raw: unknown,
    categories: readonly AdminCategory[],
    localFiles?: BulkLocalFiles,
): Extract<BulkEditRowResult, { ok: true }> {
    if (typeof raw !== 'object' || raw === null) throw new Error('Cada produto precisa ser um objeto JSON.');
    const record = raw as Record<string, unknown>;

    if (typeof record.id !== 'string' || !UUID_PATTERN.test(record.id.trim()))
        throw new Error('Campo "id" precisa ser o UUID do produto (veja o arquivo exportado).');
    const id = record.id.trim();

    const hasCover = record.coverImage !== undefined && record.coverImage !== null;
    if (hasCover && Object.keys(record).every((field) => COVER_ONLY_FIELDS.has(field))) {
        const slug = typeof record.slug === 'string' && record.slug.trim() ? record.slug.trim() : undefined;
        return { ok: true, id, cover: resolveCover(record.coverImage, slug, localFiles) };
    }

    const edit = parseEditBody(id, record, categories);
    return {
        ok: true,
        id,
        edit,
        cover: hasCover ? resolveCover(record.coverImage, edit.slug, localFiles) : undefined,
    };
}

function parseEditBody(
    id: string,
    record: Record<string, unknown>,
    categories: readonly AdminCategory[],
): BulkEditProductBody {
    const { name, isChinaExclusive } = resolveChinaExclusive(
        toNonEmptyString(record.name, 'name', 300),
        record.isChinaExclusive,
    );
    if (!name) throw new Error('Campo "name" ficou vazio depois de tirar o prefixo "EXCLUSIVO".');
    const slugSource = typeof record.slug === 'string' && record.slug.trim() ? record.slug : name;
    const slug = slugify(slugSource);
    if (!slug) throw new Error('Não foi possível gerar um slug válido — informe "slug" ou "name".');

    const description = toNonEmptyString(record.description, 'description', 20_000);

    const isPreSale = Boolean(record.isPreSale);
    let releaseDate: string | undefined;
    if (isPreSale) {
        if (typeof record.releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.releaseDate))
            throw new Error('Campo "releaseDate" (formato YYYY-MM-DD) é obrigatório quando "isPreSale" é true.');
        releaseDate = record.releaseDate;
    }

    const isOnDemand = record.isOnDemand === undefined ? undefined : Boolean(record.isOnDemand);
    if (isPreSale && isOnDemand)
        throw new Error('Campos "isPreSale" e "isOnDemand" não podem ser true ao mesmo tempo.');
    const onDemandLeadDays = isOnDemand ? toOptionalInt(record.onDemandLeadDays, 'onDemandLeadDays', 1) : undefined;
    if (onDemandLeadDays !== undefined && onDemandLeadDays > 60)
        throw new Error('Campo "onDemandLeadDays" precisa ficar entre 1 e 60.');

    // Sem canal no arquivo, o canal e os termos gravados não mudam.
    const channel = record.salesChannel === undefined ? undefined : resolveSalesChannel(record, 'RETAIL_ONLY');
    const taxonomy = resolveCategories(record.categories, categories);
    const weightGrams = toOptionalInt(record.weightGrams, 'weightGrams', 1);
    if (inWholesaleOnlyCategory(taxonomy.categoryIds, categories))
        assertWholesaleCategoryRules(channel?.salesChannel, weightGrams);

    return {
        id,
        name,
        slug,
        description,
        sourceAmountMinor: toAmountMinor(record.sourceAmountMinor, 'sourceAmountMinor'),
        costAmountMinor: toNullableAmountMinor(record.costAmountMinor, 'costAmountMinor'),
        sku: toNullableSku(record.sku),
        minMarginBp: toNullableMarginBp(record.minMarginBp),
        stock: toInt(record.stock, 'stock', 0),
        weightGrams,
        lengthMm: toOptionalInt(record.lengthMm, 'lengthMm', 1),
        widthMm: toOptionalInt(record.widthMm, 'widthMm', 1),
        heightMm: toOptionalInt(record.heightMm, 'heightMm', 1),
        ...resolveInvoiceFields(record),
        isPublished: Boolean(record.isPublished),
        isChinaExclusive,
        isPreSale,
        releaseDate,
        isOnDemand,
        onDemandLeadDays,
        ...channel,
        ...taxonomy,
        variants: resolveEditVariants(record.variants),
        vitrineProductId: resolveVitrineProductId(record.vitrineProductId),
    };
}

function resolveVitrineProductId(raw: unknown): string | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === null || raw === '') return null;
    if (typeof raw !== 'string' || !UUID_PATTERN.test(raw.trim()))
        throw new Error('Campo "vitrineProductId" precisa ser o id do produto da maoVitrine (ou null).');
    return raw.trim();
}

/**
 * Lê o JSON exportado (e editado à mão) pelo admin. Cada produto precisa
 * trazer o `id` do arquivo exportado — o resto dos campos é o mesmo corpo que
 * `PATCH /products/:id` já aceita. Variações omitidas do arquivo não são
 * tocadas; para remover uma existente, o item precisa vir com
 * `{ "externalId": "...", "remove": true }`. Erros ficam por item, igual à
 * importação: um produto inválido não impede os demais.
 *
 * `coverImage` cita um arquivo da pasta escolhida (`localFiles`) para virar a
 * capa. Item só com `id`, `slug`, `name` e `coverImage` troca apenas a capa.
 */
export function parseBulkEditDocument(
    text: string,
    categories: readonly AdminCategory[],
    localFiles?: BulkLocalFiles,
): BulkEditRow[] {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('invalidJson');
    }
    if (!Array.isArray(data)) throw new Error('notArray');

    const seenIds = new Set<string>();

    return data.map((raw, index) => {
        const fallbackLabel = `Item ${index + 1}`;
        const rawName =
            typeof raw === 'object' && raw !== null && typeof (raw as Record<string, unknown>).name === 'string'
                ? ((raw as Record<string, unknown>).name as string)
                : undefined;
        try {
            const result = parseItem(raw, categories, localFiles);
            if (seenIds.has(result.id)) throw new Error(`Produto "${result.id}" repetido dentro do próprio arquivo.`);
            seenIds.add(result.id);
            return { index, raw, label: result.edit?.name || rawName || fallbackLabel, result };
        } catch (err) {
            if (err instanceof CoverImageError)
                return {
                    index,
                    raw,
                    label: rawName ?? fallbackLabel,
                    result: { ok: false, coverError: err.reason, path: err.path },
                };
            return {
                index,
                raw,
                label: rawName ?? fallbackLabel,
                result: { ok: false, error: err instanceof Error ? err.message : 'Erro desconhecido.' },
            };
        }
    });
}
