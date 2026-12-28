import type { AdminCategory, ProductSalesChannel } from '@/types/api';
import { slugify } from '../categorias/slugify';

export const AMOUNT_PATTERN = /^(0|[1-9]\d{0,17})$/;

/**
 * Validações e resolução de categoria compartilhadas entre a importação em
 * lote (`produtos/importar`, sempre cria) e a edição em lote
 * (`produtos/editar-em-lote`, sempre atualiza um `id` existente) — os dois
 * aceitam o mesmo corpo de produto, só muda o que fazem com ele.
 */
export function toAmountMinor(value: unknown, field: string): string {
    const normalized =
        typeof value === 'number' && Number.isFinite(value) && value >= 0 ? String(Math.trunc(value)) : value;
    if (typeof normalized !== 'string' || !AMOUNT_PATTERN.test(normalized))
        throw new Error(`Campo "${field}" precisa ser um valor inteiro em centavos, ex.: "12990".`);
    return normalized;
}

export function toOptionalAmountMinor(value: unknown, field: string): string | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    return toAmountMinor(value, field);
}

/**
 * Custo do produto nos arquivos em lote: ausente não mexe, `null` apaga,
 * valor em fen grava.
 */
export function toNullableAmountMinor(value: unknown, field: string): string | null | undefined {
    if (value === undefined || value === '') return undefined;
    if (value === null) return null;
    return toAmountMinor(value, field);
}

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9._-]{1,39}$/;

/** Código do produto nos arquivos em lote: ausente não mexe, `null` apaga. */
export function toNullableSku(value: unknown): string | null | undefined {
    if (value === undefined || value === '') return undefined;
    if (value === null) return null;
    const normalized = typeof value === 'string' ? value.trim().toUpperCase() : value;
    if (typeof normalized !== 'string' || !SKU_PATTERN.test(normalized))
        throw new Error('Campo "sku" precisa ter de 2 a 40 caracteres: letras, números, ".", "_" e "-".');
    return normalized;
}

/** Piso de margem em pontos-base (1500 = 15%): ausente não mexe, `null` volta ao padrão. */
export function toNullableMarginBp(value: unknown): number | null | undefined {
    if (value === undefined || value === '') return undefined;
    if (value === null) return null;
    const num = typeof value === 'string' ? Number(value) : value;
    if (typeof num !== 'number' || !Number.isInteger(num) || num < 0 || num > 9999)
        throw new Error('Campo "minMarginBp" precisa ser inteiro de 0 a 9999 (pontos-base: 1500 = 15%).');
    return num;
}

export function toInt(value: unknown, field: string, min: number): number {
    const num = typeof value === 'string' ? Number(value) : value;
    if (typeof num !== 'number' || !Number.isInteger(num) || num < min)
        throw new Error(`Campo "${field}" precisa ser um número inteiro${min > 0 ? ` maior ou igual a ${min}` : ''}.`);
    return num;
}

export function toOptionalInt(value: unknown, field: string, min: number): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    return toInt(value, field, min);
}

export function toNonEmptyString(value: unknown, field: string, maxLength: number): string {
    if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`Campo "${field}" é obrigatório.`);
    const trimmed = value.trim();
    if (trimmed.length > maxLength) throw new Error(`Campo "${field}" excede ${maxLength} caracteres.`);
    return trimmed;
}

/**
 * Campos do commercial invoice e da declaração aduaneira, com o nome da API.
 * Nos arquivos em lote: ausente (ou "") não mexe, `null` apaga, valor grava.
 */
export interface InvoiceFields {
    customsNameEn?: string | null;
    customsNameZh?: string | null;
    hsCode?: string | null;
    customsBrand?: string | null;
    customsMaterial?: string | null;
    customsPurpose?: string | null;
    customsElectricMagnetic?: boolean | null;
}

function toNullableText(value: unknown, field: string, maxLength: number): string | null | undefined {
    if (value === undefined || value === '') return undefined;
    if (value === null) return null;
    if (typeof value !== 'string') throw new Error(`Campo "${field}" precisa ser texto.`);
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    if (trimmed.length > maxLength) throw new Error(`Campo "${field}" excede ${maxLength} caracteres.`);
    return trimmed;
}

export function resolveInvoiceFields(record: Record<string, unknown>): InvoiceFields {
    const hsCode = toNullableText(record.hsCode, 'hsCode', 12);
    if (hsCode && !/^\d{4,12}$/.test(hsCode)) throw new Error('Campo "hsCode" precisa ter só dígitos, de 4 a 12.');
    const electric = record.customsElectricMagnetic;
    if (electric !== undefined && electric !== null && typeof electric !== 'boolean')
        throw new Error('Campo "customsElectricMagnetic" precisa ser true, false ou null.');
    const fields: InvoiceFields = {
        customsNameEn: toNullableText(record.customsNameEn, 'customsNameEn', 64),
        customsNameZh: toNullableText(record.customsNameZh, 'customsNameZh', 100),
        hsCode,
        customsBrand: toNullableText(record.customsBrand, 'customsBrand', 100),
        customsMaterial: toNullableText(record.customsMaterial, 'customsMaterial', 100),
        customsPurpose: toNullableText(record.customsPurpose, 'customsPurpose', 200),
        customsElectricMagnetic: electric as boolean | null | undefined,
    };
    // Sem as chaves ausentes, o PATCH não apaga o que já está gravado.
    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as InvoiceFields;
}

const CHINA_PREFIX = /^\s*EXCLUSIVO(?:\s+CHINA)?\s*[-–—:]\s*/i;
const JAPAN_PREFIX = /^\s*EXCLUSIVO\s+JAP[ÃA]O\s*[-–—:]\s*/i;

/**
 * "Exclusivo da China" é campo do produto, não prefixo do nome. Arquivos
 * antigos ainda trazem "EXCLUSIVO - …" / "EXCLUSIVO CHINA - …": o prefixo sai
 * do nome e marca o campo. "EXCLUSIVO JAPÃO - …" só perde o prefixo. Sem
 * prefixo, vale o `isChinaExclusive` do arquivo (`undefined` = não informado).
 */
export function resolveChinaExclusive(
    name: string,
    raw: unknown,
): { name: string; isChinaExclusive: boolean | undefined } {
    if (raw !== undefined && raw !== null && typeof raw !== 'boolean')
        throw new Error('Campo "isChinaExclusive" precisa ser true ou false.');
    const explicit = typeof raw === 'boolean' ? raw : undefined;
    if (CHINA_PREFIX.test(name)) return { name: name.replace(CHINA_PREFIX, ''), isChinaExclusive: explicit ?? true };
    if (JAPAN_PREFIX.test(name)) return { name: name.replace(JAPAN_PREFIX, ''), isChinaExclusive: explicit };
    return { name, isChinaExclusive: explicit };
}

const SALES_CHANNELS: readonly ProductSalesChannel[] = ['RETAIL_ONLY', 'WHOLESALE_ONLY', 'BOTH'];

export interface SalesChannelFields {
    salesChannel: ProductSalesChannel;
    wholesaleAmountMinor: string | null;
    wholesaleMinQuantity: number | null;
    unitsPerPackage: number | null;
}

/**
 * Canal e termos de atacado, com as mesmas regras do backend: só varejo não
 * leva preço de atacado; só atacado é a caixa (sem mínimo); os dois canais
 * exigem o mínimo. `fallback` vale quando o arquivo não traz o canal.
 */
export function resolveSalesChannel(
    record: Record<string, unknown>,
    fallback: ProductSalesChannel,
): SalesChannelFields {
    const raw = record.salesChannel ?? fallback;
    if (typeof raw !== 'string' || !SALES_CHANNELS.includes(raw as ProductSalesChannel))
        throw new Error('Campo "salesChannel" precisa ser RETAIL_ONLY, WHOLESALE_ONLY ou BOTH.');
    const salesChannel = raw as ProductSalesChannel;
    const unitsPerPackage = toOptionalInt(record.unitsPerPackage, 'unitsPerPackage', 1) ?? null;

    if (salesChannel === 'RETAIL_ONLY')
        return { salesChannel, wholesaleAmountMinor: null, wholesaleMinQuantity: null, unitsPerPackage };

    const wholesaleAmountMinor = toOptionalAmountMinor(record.wholesaleAmountMinor, 'wholesaleAmountMinor');
    if (!wholesaleAmountMinor || wholesaleAmountMinor === '0')
        throw new Error('Produto vendido no atacado precisa de "wholesaleAmountMinor" maior que zero.');

    if (salesChannel === 'WHOLESALE_ONLY')
        return { salesChannel, wholesaleAmountMinor, wholesaleMinQuantity: null, unitsPerPackage };

    const wholesaleMinQuantity = toOptionalInt(record.wholesaleMinQuantity, 'wholesaleMinQuantity', 1);
    if (wholesaleMinQuantity === undefined)
        throw new Error('Produto nos dois canais precisa de "wholesaleMinQuantity".');
    return { salesChannel, wholesaleAmountMinor, wholesaleMinQuantity, unitsPerPackage };
}

export function inWholesaleOnlyCategory(
    categoryIds: readonly string[] | undefined,
    categories: readonly AdminCategory[],
): boolean {
    return categories.some((category) => category.wholesaleOnly && categoryIds?.includes(category.id));
}

/**
 * Produto em categoria só de PJ: precisa ser vendido no atacado, e o peso é o
 * que conta para o mínimo do pacote do lojista.
 */
export function assertWholesaleCategoryRules(
    salesChannel: ProductSalesChannel | undefined,
    weightGrams: number | undefined,
): void {
    if (salesChannel === undefined) throw new Error('Produto em categoria só de PJ precisa de "salesChannel".');
    if (salesChannel === 'RETAIL_ONLY')
        throw new Error('Produto em categoria só de PJ não pode ter "salesChannel" RETAIL_ONLY.');
    if (weightGrams === undefined)
        throw new Error('Produto em categoria só de PJ precisa de "weightGrams": ele conta para o mínimo do pacote.');
}

export function resolveCategories(
    raw: unknown,
    categories: readonly AdminCategory[],
): { categoryIds?: string[]; subcategoryIds?: string[] } {
    if (raw === undefined || raw === null) return {};
    if (!Array.isArray(raw)) throw new Error('Campo "categories" precisa ser uma lista.');
    if (raw.length > 0 && categories.length === 0)
        throw new Error('A lista de categorias não foi carregada — recarregue a página antes de analisar.');

    const categoryIds: string[] = [];
    const subcategoryIds: string[] = [];

    for (const entry of raw) {
        const entrySlug = typeof entry === 'string' ? entry : (entry as { slug?: unknown })?.slug;
        if (typeof entrySlug !== 'string')
            throw new Error('Cada item de "categories" precisa ser um slug ou { slug, subcategories }.');
        const normalized = slugify(entrySlug);
        const category = categories.find((item) => item.slug === normalized);
        if (!category) throw new Error(`Categoria "${entrySlug}" não encontrada.`);
        categoryIds.push(category.id);

        const subs = typeof entry === 'string' ? undefined : (entry as { subcategories?: unknown }).subcategories;
        if (subs === undefined) continue;
        if (!Array.isArray(subs))
            throw new Error(`Campo "categories[].subcategories" de "${entrySlug}" precisa ser uma lista.`);
        for (const subSlug of subs) {
            if (typeof subSlug !== 'string') throw new Error(`Subcategoria inválida em "${entrySlug}".`);
            const subcategory = category.subcategories.find((item) => item.slug === slugify(subSlug));
            if (!subcategory) throw new Error(`Subcategoria "${subSlug}" não encontrada em "${entrySlug}".`);
            subcategoryIds.push(subcategory.id);
        }
    }

    return {
        categoryIds: categoryIds.length > 0 ? Array.from(new Set(categoryIds)) : undefined,
        subcategoryIds: subcategoryIds.length > 0 ? Array.from(new Set(subcategoryIds)) : undefined,
    };
}

/** Pré-venda nos arquivos em lote, com o nome da API. */
export interface PreSaleFields {
    isPreSale: boolean;
    releaseDate?: string;
    /** Sinal em pontos-base (5000 = 50%): ausente não mexe, `null` = paga tudo na reserva. */
    depositBasisPoints?: number | null;
    /** Limite por cliente do varejo: ausente não mexe, `null` = sem limite. */
    maxUnitsPerCustomer?: number | null;
}

function toNullableIntInRange(value: unknown, field: string, min: number, max: number): number | null | undefined {
    if (value === undefined || value === '') return undefined;
    if (value === null) return null;
    const num = toInt(value, field, min);
    if (num > max) throw new Error(`Campo "${field}" precisa ficar entre ${min} e ${max}.`);
    return num;
}

function isCalendarDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Pré-venda errada vira venda de pronta entrega, então nada aqui é adivinhado:
 * `isPreSale` só aceita true ou false, e data ou sinal sem ele são recusados.
 */
export function resolvePreSale(record: Record<string, unknown>): PreSaleFields {
    const raw = record.isPreSale;
    if (raw !== undefined && raw !== null && typeof raw !== 'boolean')
        throw new Error('Campo "isPreSale" precisa ser true ou false.');
    const isPreSale = raw === true;
    const hasReleaseDate = record.releaseDate !== undefined && record.releaseDate !== null && record.releaseDate !== '';
    const depositBasisPoints = toNullableIntInRange(record.depositBasisPoints, 'depositBasisPoints', 1000, 9000);

    if (!isPreSale && hasReleaseDate) throw new Error('Campo "releaseDate" só vale com "isPreSale": true.');
    if (!isPreSale && depositBasisPoints) throw new Error('Campo "depositBasisPoints" só vale com "isPreSale": true.');
    if (depositBasisPoints && record.salesChannel === 'WHOLESALE_ONLY')
        throw new Error('Campo "depositBasisPoints" não vale para produto só de atacado.');
    if (isPreSale && !isCalendarDate(record.releaseDate))
        throw new Error('Campo "releaseDate" (formato YYYY-MM-DD) é obrigatório quando "isPreSale" é true.');

    return {
        isPreSale,
        releaseDate: isPreSale ? (record.releaseDate as string) : undefined,
        depositBasisPoints,
        maxUnitsPerCustomer: toNullableIntInRange(record.maxUnitsPerCustomer, 'maxUnitsPerCustomer', 1, 99),
    };
}
