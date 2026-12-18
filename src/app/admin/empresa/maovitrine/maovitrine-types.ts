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
