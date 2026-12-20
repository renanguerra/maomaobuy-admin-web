/** Espelho das respostas de `apps/admin/src/vitrine` no backend. */
export interface VitrineProduct {
    id: string;
    slug: string;
    /** Link completo; nulo quando `VITRINE_PUBLIC_URL` não está no backend. */
    url: string | null;
    title: string;
    /** Preço fixo em reais: o valor declarado à 3CQ. */
    priceBrlCents: number;
    /** Yuan e dólar que o site mostra hoje. */
    priceCnyCents: number;
    priceUsdCents: number | null;
    declaration: {
        namePt: string | null;
        nameZh: string | null;
        hsCode: string | null;
        weightGrams: number | null;
        hasBattery: boolean;
        /** Atributos do SKU na 3CQ; vazio só em produto antigo. */
        skuAttributes: SkuAttribute[];
    };
    threeCq: {
        status: 'SYNCED' | 'PENDING' | 'INCOMPLETE' | 'FAILED' | 'NOT_CONFIGURED';
        productCode: string | null;
        syncedAt: string | null;
        error: string | null;
        missing: string[];
    };
    /** Quantos produtos da MaoMaoBuy apontam para este. */
    linkedProductCount: number;
    /** Pacotes cotados com reserva na 3CQ deste SKU (só ao salvar). */
    reservedPackageCount: number | null;
    imageKey: string;
    imageUrl: string | null;
    category: string | null;
    description: string | null;
    specs: { label: string; value: string }[];
    gallery: { key: string; url: string | null }[];
    isActive: boolean;
    signupCount: number;
    createdAt: string;
}

export interface VitrineProductsResponse {
    data: VitrineProduct[];
    /** Quantos yuan vale um dólar agora. */
    usdToCnyRate: string | null;
    /** Quantos reais vale um yuan agora. */
    cnyToBrlRate: string | null;
}

export interface VitrineSignup {
    id: string;
    name: string;
    email: string;
    ip: string | null;
    userAgent: string | null;
    product: { id: string; title: string } | null;
    createdAt: string;
}

/** Mesma lista de `VITRINE_CATEGORIES` no backend; o nome aparece em inglês, como no site. */
export const VITRINE_CATEGORIES = [
    { value: 'building-blocks', label: 'Building Blocks' },
    { value: 'plush', label: 'Plush Toys' },
    { value: 'rc-vehicles', label: 'RC & Vehicles' },
    { value: 'dolls-figures', label: 'Dolls & Action Figures' },
    { value: 'puzzles-games', label: 'Puzzles & Board Games' },
    { value: 'educational', label: 'Educational & STEM' },
    { value: 'outdoor-sports', label: 'Outdoor & Sports' },
    { value: 'baby-toddler', label: 'Baby & Toddler' },
    { value: 'party-novelty', label: 'Party & Novelty' },
    { value: 'collectibles', label: 'Collectibles & Blind Boxes' },
] as const;

/** Atributo do SKU na 3CQ (ex.: Color: Red). Mesmos limites do backend. */
export interface SkuAttribute {
    name: string;
    value: string;
}

export const MAX_SKU_ATTRIBUTES = 5;
const HAN = /\p{Script=Han}/u;

/** Um atributo por linha, "Nome: valor". Linha sem ":" é ignorada. */
export function parseSkuAttributes(text: string): SkuAttribute[] {
    return text
        .split('\n')
        .map((line) => {
            const at = line.indexOf(':');
            return at < 0 ? null : { name: line.slice(0, at).trim(), value: line.slice(at + 1).trim() };
        })
        .filter((attribute): attribute is SkuAttribute => Boolean(attribute?.name && attribute.value));
}

export const formatSkuAttributes = (attributes: SkuAttribute[]) =>
    attributes.map((attribute) => `${attribute.name}: ${attribute.value}`).join('\n');

/**
 * Por que a 3CQ recusaria estes atributos (mesma regra do backend), ou null.
 * Lista vazia não é conferida aqui: quem chama decide se é obrigatória.
 */
export function skuAttributesProblem(attributes: SkuAttribute[]): string | null {
    if (attributes.length > MAX_SKU_ATTRIBUTES) return `no máximo ${MAX_SKU_ATTRIBUTES} atributos do SKU`;
    const names = new Set<string>();
    for (const { name, value } of attributes) {
        if (name.length > 50) return `nome do atributo "${name}" com até 50 caracteres`;
        if (value.length > 100) return `valor do atributo "${name}" com até 100 caracteres`;
        if (HAN.test(name)) return `nome do atributo "${name}" sem chinês (use inglês, ex.: Color)`;
        const key = name.toLowerCase();
        if (names.has(key)) return `atributo "${name}" repetido`;
        names.add(key);
    }
    return null;
}

/** Aceita `{ "Color": "Red" }` ou `[{ "name": "Color", "value": "Red" }]` (JSON de lote). */
export function readSkuAttributesJson(raw: unknown, errors: string[]): SkuAttribute[] {
    if (raw === undefined || raw === null) return [];
    if (typeof raw !== 'object') {
        errors.push('skuAttributes precisa ser objeto ou lista');
        return [];
    }
    const pairs: [unknown, unknown][] = Array.isArray(raw)
        ? raw.map((item) => [item?.name, item?.value])
        : Object.entries(raw as Record<string, unknown>);
    const attributes = pairs
        .filter(([name, value]) => typeof name === 'string' && (typeof value === 'string' || typeof value === 'number'))
        .map(([name, value]) => ({ name: String(name).trim(), value: String(value).trim() }))
        .filter((attribute) => attribute.name && attribute.value);
    if (attributes.length < pairs.length) errors.push('cada atributo do SKU precisa de nome e valor');
    const problem = skuAttributesProblem(attributes);
    if (problem) errors.push(problem);
    return attributes;
}

/** Uma especificação por linha, "Rótulo: valor". Linha sem ":" é ignorada. */
export function parseSpecs(text: string): { label: string; value: string }[] {
    return text
        .split('\n')
        .map((line) => {
            const at = line.indexOf(':');
            return at < 0 ? null : { label: line.slice(0, at).trim(), value: line.slice(at + 1).trim() };
        })
        .filter((spec): spec is { label: string; value: string } => Boolean(spec?.label && spec.value))
        .map((spec) => ({ label: spec.label.slice(0, 60), value: spec.value.slice(0, 300) }))
        .slice(0, 20);
}

export const formatSpecs = (specs: { label: string; value: string }[]) =>
    specs.map((spec) => `${spec.label}: ${spec.value}`).join('\n');

const cny = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatCnyCents = (cents: number) => `¥${cny.format(cents / 100)}`;
export const formatUsdCents = (cents: number) => usd.format(cents / 100);

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatBrlCents = (cents: number) => brl.format(cents / 100);

/** Mesma conta do backend (`vitrineCnyCents`): yuan = reais ÷ cotação. */
export function estimateCnyCents(brlCents: number, rate: string | null): number | null {
    const value = rate === null ? NaN : Number(rate);
    if (!Number.isFinite(value) || value <= 0 || brlCents <= 0) return null;
    return Math.max(1, Math.round(brlCents / value));
}

/** Mesma conta do backend (`vitrineUsdCents`), para a prévia no formulário. */
export function estimateUsdCents(cnyCents: number, rate: string | null): number | null {
    const value = rate === null ? NaN : Number(rate);
    if (!Number.isFinite(value) || value <= 0 || cnyCents <= 0) return null;
    return Math.round(cnyCents / value);
}
