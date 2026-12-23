'use client';

import { useCallback, useState } from 'react';
import type { AdminProduct, ProductKind, ProductSalesChannel } from '@/types/api';
import { slugify } from '../categorias/slugify';

/** Prazo sugerido ao marcar "sob demanda" — o mesmo padrão do backend. */
export const DEFAULT_ON_DEMAND_LEAD_DAYS = 4;

/** Sinal e limite sugeridos ao ligar o sinal numa pré-venda. */
export const DEFAULT_DEPOSIT_PERCENT = 50;
export const DEFAULT_DEPOSIT_UNIT_LIMIT = 2;

export interface ProductFormValues {
    /** Fixo: vem da tela (criação) ou do produto (edição). */
    kind: ProductKind;
    name: string;
    slug: string;
    description: string;
    sourceAmountMinor: string;
    /** Custo unitário em fen; "0" = ainda não cadastrado. */
    costAmountMinor: string;
    /** Código do produto (B2B); vazio = sem código. */
    sku: string;
    /** Margem mínima do atacado em %, como o input entrega; vazio = padrão. */
    minMarginPercent: string;
    stock: string;
    isPublished: boolean;
    isChinaExclusive: boolean;
    /** Idioma do produto (`ZH`, `JA`...); vazio = não informado. */
    language: string;
    /** `SEALED` ou `LOOSE`; vazio = não informado. */
    condition: string;
    /** O que vem na caixa, em uma linha. */
    contents: string;
    /** Commercial invoice e declaração aduaneira; vazio = não informado. */
    customsNameEn: string;
    customsNameZh: string;
    hsCode: string;
    customsBrand: string;
    customsMaterial: string;
    customsPurpose: string;
    /** `YES`, `NO` ou vazio (não informado), como o `<select>` entrega. */
    customsElectricMagnetic: '' | 'YES' | 'NO';
    isPreSale: boolean;
    /** `YYYY-MM-DD`, como o `<input type="date">` entrega e o backend espera. */
    releaseDate: string;
    /** Sinal da pré-venda em % inteiro; vazio = paga tudo na reserva. */
    depositPercent: string;
    /** Limite por cliente; vazio = sem limite. */
    maxUnitsPerCustomer: string;
    isOnDemand: boolean;
    /** Dias até o armazém; string porque vem de um `<input type="number">`. */
    onDemandLeadDays: string;
    /** Coin Shop. Strings porque vêm de inputs; vazio = sem valor. */
    coinPrice: string;
    coinRedeemLimitPerUser: string;
    /** `YYYY-MM-DDTHH:mm`, como o `<input type="datetime-local">` entrega. */
    coinAvailableFrom: string;
    coinAvailableUntil: string;
    /** Janela de venda da box, em horário de Brasília (o do cliente). */
    boxAvailableFrom: string;
    boxAvailableUntil: string;
    /** Peso embalado em gramas — obrigatório no "Leve junto". */
    weightGrams: string;
    /** Só na loja. Termos em string porque vêm de inputs; vazio = sem valor. */
    salesChannel: ProductSalesChannel;
    wholesaleAmountMinor: string;
    wholesaleMinQuantity: string;
    /** F5: até 3 faixas; quantidade em string (input), preço em fen. */
    wholesaleTiers: WholesaleTierForm[];
    /** F5: vender de N em N; vazio = 1. */
    wholesaleQuantityStep: string;
    unitsPerPackage: string;
    categoryIds: string[];
    subcategoryIds: string[];
}

/** Uma faixa de preço por quantidade no formulário (F5). */
export interface WholesaleTierForm {
    minQuantity: string;
    amountMinor: string;
}

/** Até quantas faixas além do preço de atacado (o backend confere o mesmo). */
export const MAX_WHOLESALE_TIERS = 3;

function tiersPayload(tiers: readonly WholesaleTierForm[]): { minQuantity: number; amountMinor: string }[] | null {
    const complete = tiers
        .filter((tier) => Number(tier.minQuantity) > 0 && tier.amountMinor !== '0' && tier.amountMinor !== '')
        .map((tier) => ({ minQuantity: Number(tier.minQuantity), amountMinor: tier.amountMinor }));
    return complete.length ? complete : null;
}

const EMPTY: ProductFormValues = {
    kind: 'STORE',
    name: '',
    slug: '',
    description: '',
    sourceAmountMinor: '0',
    costAmountMinor: '0',
    sku: '',
    minMarginPercent: '',
    stock: '0',
    isPublished: false,
    isChinaExclusive: false,
    language: '',
    condition: '',
    contents: '',
    customsNameEn: '',
    customsNameZh: '',
    hsCode: '',
    customsBrand: '',
    customsMaterial: '',
    customsPurpose: '',
    customsElectricMagnetic: '',
    isPreSale: false,
    releaseDate: '',
    depositPercent: '',
    maxUnitsPerCustomer: '',
    isOnDemand: false,
    onDemandLeadDays: String(DEFAULT_ON_DEMAND_LEAD_DAYS),
    coinPrice: '',
    coinRedeemLimitPerUser: '',
    coinAvailableFrom: '',
    coinAvailableUntil: '',
    boxAvailableFrom: '',
    boxAvailableUntil: '',
    weightGrams: '',
    salesChannel: 'RETAIL_ONLY',
    wholesaleAmountMinor: '0',
    wholesaleMinQuantity: '',
    wholesaleTiers: [],
    wholesaleQuantityStep: '',
    unitsPerPackage: '',
    categoryIds: [],
    subcategoryIds: [],
};

function fromProduct(product: AdminProduct): ProductFormValues {
    return {
        kind: product.kind,
        name: product.name,
        slug: product.slug,
        description: product.description,
        sourceAmountMinor: product.sourceAmountMinor,
        costAmountMinor: product.costAmountMinor ?? '0',
        sku: product.sku ?? '',
        minMarginPercent:
            product.minMarginBp === null || product.minMarginBp === undefined ? '' : String(product.minMarginBp / 100),
        stock: String(product.stock),
        isPublished: product.isPublished,
        isChinaExclusive: product.isChinaExclusive ?? false,
        language: product.language ?? '',
        condition: product.condition ?? '',
        contents: product.contents ?? '',
        customsNameEn: product.customsNameEn ?? '',
        customsNameZh: product.customsNameZh ?? '',
        hsCode: product.hsCode ?? '',
        customsBrand: product.customsBrand ?? '',
        customsMaterial: product.customsMaterial ?? '',
        customsPurpose: product.customsPurpose ?? '',
        customsElectricMagnetic:
            product.customsElectricMagnetic === true ? 'YES' : product.customsElectricMagnetic === false ? 'NO' : '',
        isPreSale: product.isPreSale,
        releaseDate: product.releaseDate ?? '',
        depositPercent: product.depositBasisPoints ? String(product.depositBasisPoints / 100) : '',
        maxUnitsPerCustomer: product.maxUnitsPerCustomer ? String(product.maxUnitsPerCustomer) : '',
        isOnDemand: product.isOnDemand,
        onDemandLeadDays: String(product.onDemandLeadDays ?? DEFAULT_ON_DEMAND_LEAD_DAYS),
        coinPrice: product.coinPrice ? String(product.coinPrice) : '',
        coinRedeemLimitPerUser: product.coinRedeemLimitPerUser ? String(product.coinRedeemLimitPerUser) : '',
        coinAvailableFrom: toLocalInput(product.coinAvailableFrom),
        coinAvailableUntil: toLocalInput(product.coinAvailableUntil),
        boxAvailableFrom: toBrasiliaInput(product.boxAvailableFrom),
        boxAvailableUntil: toBrasiliaInput(product.boxAvailableUntil),
        weightGrams: product.weightGrams ? String(product.weightGrams) : '',
        salesChannel: product.salesChannel ?? 'RETAIL_ONLY',
        wholesaleAmountMinor: product.wholesaleAmountMinor ?? '0',
        wholesaleMinQuantity: product.wholesaleMinQuantity ? String(product.wholesaleMinQuantity) : '',
        wholesaleTiers: (product.wholesalePriceTiers ?? []).map((tier) => ({
            minQuantity: String(tier.minQuantity),
            amountMinor: tier.amountMinor,
        })),
        wholesaleQuantityStep:
            product.wholesaleQuantityStep && product.wholesaleQuantityStep > 1
                ? String(product.wholesaleQuantityStep)
                : '',
        unitsPerPackage: product.unitsPerPackage ? String(product.unitsPerPackage) : '',
        categoryIds: product.categories.map((category) => category.id),
        subcategoryIds: product.subcategories.map((subcategory) => subcategory.id),
    };
}

/**
 * Estado compartilhado entre criar e editar produto — os dois formulários têm
 * exatamente os mesmos campos, e duplicá-los já custou divergência entre as
 * duas telas no passado.
 */
export function useProductForm(product?: AdminProduct, kind: ProductKind = 'STORE') {
    const [values, setValues] = useState<ProductFormValues>(product ? fromProduct(product) : { ...EMPTY, kind });
    // Enquanto o admin não editar o slug, ele acompanha o nome. Em produto já
    // existente o slug nunca é derivado sozinho: mudá-lo quebra links publicados.
    const [slugTouched, setSlugTouched] = useState(Boolean(product));

    const patch = useCallback((next: Partial<ProductFormValues>) => {
        setValues((current) => ({ ...current, ...next }));
    }, []);

    const setName = useCallback(
        (name: string) => {
            setValues((current) => ({ ...current, name, slug: slugTouched ? current.slug : slugify(name) }));
        },
        [slugTouched],
    );

    const setSlug = useCallback((slug: string) => {
        setSlugTouched(true);
        setValues((current) => ({ ...current, slug: slugify(slug) }));
    }, []);

    const toggleCategory = useCallback((id: string) => {
        setValues((current) => ({
            ...current,
            categoryIds: current.categoryIds.includes(id)
                ? current.categoryIds.filter((value) => value !== id)
                : [...current.categoryIds, id],
        }));
    }, []);

    const toggleSubcategory = useCallback((id: string) => {
        setValues((current) => ({
            ...current,
            subcategoryIds: current.subcategoryIds.includes(id)
                ? current.subcategoryIds.filter((value) => value !== id)
                : [...current.subcategoryIds, id],
        }));
    }, []);

    const reset = useCallback((next: AdminProduct) => {
        setValues(fromProduct(next));
        setSlugTouched(true);
    }, []);

    return { values, patch, setName, setSlug, toggleCategory, toggleSubcategory, reset };
}

export type ProductForm = ReturnType<typeof useProductForm>;

/** "15" ou "15,5" → 1500 / 1550; vazio → nulo (padrão da configuração). */
/** Margem mínima em % com até duas casas, de 0 a 99,99 (o backend aceita 0–9999 pontos-base). */
const MARGIN_PERCENT = /^\d{1,2}([.,]\d{1,2})?$/;

/**
 * Margem mínima digitada que não é número válido. Vazio é válido (usa o
 * padrão da configuração); o resto não pode virar "padrão" em silêncio.
 */
export function invalidMinMargin(values: Pick<ProductFormValues, 'minMarginPercent' | 'salesChannel'>): boolean {
    const text = values.minMarginPercent.trim();
    return values.salesChannel !== 'RETAIL_ONLY' && text !== '' && !MARGIN_PERCENT.test(text);
}

export function percentToBasisPoints(percent: string): number | null {
    const normalized = percent.trim().replace(',', '.');
    if (!normalized) return null;
    const value = Math.round(Number(normalized) * 100);
    return Number.isFinite(value) ? value : null;
}

/**
 * Corpo aceito pelo backend em `POST /products` e `PATCH /products/:id`. O
 * tipo não vai aqui: só a criação o manda, e ele não muda depois.
 */
export function toProductPayload(values: ProductFormValues) {
    const isStore = values.kind === 'STORE';
    const isCoinShop = values.kind === 'COIN_SHOP';
    const isBox = values.kind === 'BOX';
    return {
        name: values.name,
        slug: values.slug,
        description: values.description,
        sourceAmountMinor: values.sourceAmountMinor,
        // O campo de valor não fica vazio; zero quer dizer "ainda não sei" e
        // vai como `null`, para o relatório de lucro avisar em vez de somar zero.
        costAmountMinor: values.costAmountMinor !== '0' ? values.costAmountMinor : null,
        // O backend normaliza para maiúsculas e recusa código repetido (409).
        sku: values.sku.trim() || null,
        stock: Number(values.stock),
        isPublished: values.isPublished,
        isChinaExclusive: values.isChinaExclusive,
        language: values.language || null,
        condition: values.condition || null,
        contents: values.contents.trim() || null,
        customsNameEn: values.customsNameEn.trim() || null,
        customsNameZh: values.customsNameZh.trim() || null,
        hsCode: values.hsCode.trim() || null,
        customsBrand: values.customsBrand.trim() || null,
        customsMaterial: values.customsMaterial.trim() || null,
        customsPurpose: values.customsPurpose.trim() || null,
        customsElectricMagnetic: values.customsElectricMagnetic ? values.customsElectricMagnetic === 'YES' : null,
        // Pré-venda e sob demanda são só da loja: Coin Shop e "Leve junto"
        // precisam do item pronto no armazém.
        isPreSale: isStore && values.isPreSale,
        // Fora da pré-venda a data não é enviada em branco: o backend recusa
        // string vazia e apaga a data sozinho quando a pré-venda cai.
        releaseDate: isStore && values.isPreSale ? values.releaseDate : undefined,
        // Sinal: só pré-venda que também vende no varejo.
        depositBasisPoints:
            isStore && values.isPreSale && values.salesChannel !== 'WHOLESALE_ONLY' && values.depositPercent
                ? Math.round(Number(values.depositPercent) * 100)
                : null,
        maxUnitsPerCustomer: isStore && values.maxUnitsPerCustomer ? Number(values.maxUnitsPerCustomer) : null,
        isOnDemand: isStore && values.isOnDemand,
        onDemandLeadDays: isStore && values.isOnDemand ? Number(values.onDemandLeadDays) : undefined,
        // Moedas só na Coin Shop; nos outros tipos `null` (o backend recusa valor).
        coinPrice: isCoinShop && values.coinPrice ? Number(values.coinPrice) : null,
        coinRedeemLimitPerUser:
            isCoinShop && values.coinRedeemLimitPerUser ? Number(values.coinRedeemLimitPerUser) : null,
        coinAvailableFrom: isCoinShop ? fromLocalInput(values.coinAvailableFrom) : null,
        coinAvailableUntil: isCoinShop ? fromLocalInput(values.coinAvailableUntil) : null,
        // Período de venda só na box. Estoque e custo dela vêm da montagem: o
        // backend ignora os que forem daqui.
        boxAvailableFrom: isBox ? fromBrasiliaInput(values.boxAvailableFrom) : null,
        boxAvailableUntil: isBox ? fromBrasiliaInput(values.boxAvailableUntil) : null,
        // Vazio não apaga um peso que veio da importação em lote.
        weightGrams: values.weightGrams ? Number(values.weightGrams) : undefined,
        // Canal só na loja (Coin Shop e "Leve junto" são só varejo). Os
        // termos vão nulos fora do atacado; o backend confere o resto.
        ...(isStore
            ? {
                  salesChannel: values.salesChannel,
                  wholesaleAmountMinor:
                      values.salesChannel !== 'RETAIL_ONLY' && values.wholesaleAmountMinor !== '0'
                          ? values.wholesaleAmountMinor
                          : null,
                  wholesaleMinQuantity:
                      values.salesChannel === 'BOTH' && values.wholesaleMinQuantity
                          ? Number(values.wholesaleMinQuantity)
                          : null,
                  // F5: linha incompleta (sem quantidade ou sem preço) não vai.
                  wholesalePriceTiers:
                      values.salesChannel !== 'RETAIL_ONLY' ? tiersPayload(values.wholesaleTiers) : null,
                  wholesaleQuantityStep:
                      values.salesChannel !== 'RETAIL_ONLY' && Number(values.wholesaleQuantityStep) > 1
                          ? Number(values.wholesaleQuantityStep)
                          : 1,
                  unitsPerPackage: values.unitsPerPackage ? Number(values.unitsPerPackage) : null,
                  // Vazio usa o padrão da configuração; o backend recusa preço
                  // de atacado abaixo do piso, para qualquer papel.
                  minMarginBp: percentToBasisPoints(values.minMarginPercent),
              }
            : {}),
        categoryIds: values.categoryIds,
        subcategoryIds: values.subcategoryIds,
    };
}

/**
 * O período da box é no horário de Brasília, seja qual for o fuso do painel:
 * a equipe trabalha na China e "até 24/12 23h59" é o relógio do cliente. O
 * Brasil não tem horário de verão desde 2019.
 */
const BRASILIA_OFFSET_MS = 3 * 60 * 60_000;

function toBrasiliaInput(value: string | null | undefined): string {
    return value ? new Date(new Date(value).getTime() - BRASILIA_OFFSET_MS).toISOString().slice(0, 16) : '';
}

function fromBrasiliaInput(value: string): string | null {
    return value ? new Date(`${value}:00-03:00`).toISOString() : null;
}

/** ISO do backend → valor de `<input type="datetime-local">`, no fuso do navegador. */
function toLocalInput(value: string | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
}

/** Valor do `datetime-local` (hora local) → ISO com fuso; vazio vira `null`. */
function fromLocalInput(value: string): string | null {
    return value ? new Date(value).toISOString() : null;
}
