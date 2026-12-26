/**
 * Cadastros da empresa (fase 5, A10b): empresas vendedoras, lojas e a
 * identidade dos e-mails de cada loja. Contratos do app admin em
 * `maomaobuy-backend/docs/b2b-multiloja/fase-5.md` §4 e §5; as formas abaixo
 * seguem as respostas reais (`apps/admin/src/sellers`, `apps/admin/src/stores`).
 */

/** `stores.id` da MaoMaoBuy Brasil (`STORE_BR_ID` no backend). */
export const BR_STORE_ID = 10;

// ---------------------------------------------------------------------------
// Empresas vendedoras (`/sellers`)
// ---------------------------------------------------------------------------

export interface AdminSeller {
    id: string;
    legalName: string;
    tradeName: string | null;
    countryCode: string;
    registration: string | null;
    address: string | null;
    email: string;
    /** Lojas ligadas (slug); com alguma, a API recusa excluir (409 `seller_in_use`). */
    stores: string[];
    createdAt: string;
    updatedAt: string;
}

export interface SellerInput {
    legalName: string;
    tradeName: string | null;
    countryCode: string;
    registration: string | null;
    address: string | null;
    email: string;
}

// ---------------------------------------------------------------------------
// Lojas (`/stores`, `/stores/:slug`)
// ---------------------------------------------------------------------------

/** Recursos que a loja liga ou desliga (`STORE_FEATURES`). */
export const STORE_FEATURES = [
    'b2b',
    'wholesale',
    'wallet',
    'coins',
    'coinShop',
    'productRequests',
    'influencers',
    'brTaxRules',
    'hub',
] as const;
export type StoreFeature = (typeof STORE_FEATURES)[number];

/** Idiomas que a plataforma sabe servir (`STORE_LOCALES`). */
export const STORE_LOCALES = ['pt-BR', 'en'] as const;
export type StoreLocale = (typeof STORE_LOCALES)[number];

/** Moedas que uma loja pode vender (`STORE_CURRENCY_LABELS`). */
export const STORE_CURRENCIES = ['BRL', 'USD'] as const;
export type StoreCurrency = (typeof STORE_CURRENCIES)[number];

export interface AdminStoreDetail {
    id: number;
    code: string;
    slug: string;
    name: string;
    realm: number;
    brandColor: string;
    isActive: boolean;
    isBr: boolean;
    defaultLocale: string;
    locales: string[];
    defaultCurrency: string;
    currencies: string[];
    /** Margem sobre o yuan convertido, em pontos-base (1500 = 15%). */
    priceMarginBp: number;
    countries: string[];
    features: Record<StoreFeature, boolean>;
    seller: {
        id: string;
        legalName: string;
        tradeName: string | null;
        countryCode: string;
        email: string;
    } | null;
    emailFrom: string | null;
    emailReplyTo: string | null;
    /** Tema de e-mail salvo e válido (o mesmo critério do envio). */
    emailThemeSaved: boolean;
    sites: Array<{ code: string; kind: 'RETAIL' | 'B2B'; origin: string | null; isActive: boolean }>;
    updatedAt: string;
}

export interface StoreUpdateWarning {
    code: 'country_with_active_addresses';
    country: string;
    activeAddresses: number;
    message: string;
}

export interface AdminStoreUpdateResponse {
    store: AdminStoreDetail;
    warnings: StoreUpdateWarning[];
}

/** Corpo do `PATCH /stores/:slug`: só vai o que mudou. */
export interface StoreUpdateBody {
    name?: string;
    brandColor?: string;
    locales?: string[];
    defaultLocale?: string;
    currencies?: string[];
    defaultCurrency?: string;
    priceMarginBp?: number;
    countries?: string[];
    sellerId?: string | null;
    emailFrom?: string | null;
    emailReplyTo?: string | null;
    features?: Partial<Record<StoreFeature, boolean>>;
    isActive?: boolean;
}

/** Na BR a API só aceita estes campos (o resto é 400). */
export const BR_EDITABLE_FIELDS: ReadonlySet<keyof StoreUpdateBody> = new Set([
    'name',
    'brandColor',
    'emailFrom',
    'emailReplyTo',
]);
/** Recursos que a BR liga pelo painel; a API recusa os outros. */
export const BR_EDITABLE_FEATURES: ReadonlySet<StoreFeature> = new Set(['hub'] as const);

// ---------------------------------------------------------------------------
// Identidade dos e-mails (`/stores/:slug/email-theme`, A9)
// ---------------------------------------------------------------------------

export const EMAIL_LOCALES = ['pt-BR', 'en'] as const;
export type EmailLocale = (typeof EMAIL_LOCALES)[number];
export type LocalizedText = Partial<Record<EmailLocale, string>>;

export const EMAIL_THEME_COLOR_KEYS = [
    'primary',
    'primaryText',
    'header',
    'accent',
    'ink',
    'body',
    'muted',
    'line',
    'canvas',
    'surface',
    'soft',
    'footer',
    'danger',
] as const;
export type EmailThemeColorKey = (typeof EMAIL_THEME_COLOR_KEYS)[number];
export type EmailThemeColors = Record<EmailThemeColorKey, string>;

/** Pilhas de fonte seguras para e-mail (`EMAIL_FONT_STACKS`): a chave é o que se grava. */
export const EMAIL_FONT_STACKS = {
    arial: "Arial,'Helvetica Neue',sans-serif",
    georgia: "Georgia,'Times New Roman',serif",
    verdana: 'Verdana,Geneva,sans-serif',
    trebuchet: "'Trebuchet MS',Helvetica,sans-serif",
    tahoma: 'Tahoma,Geneva,sans-serif',
} as const;
export type EmailFontStack = keyof typeof EMAIL_FONT_STACKS;

export const EMAIL_SOCIAL_NETWORKS = ['instagram', 'tiktok', 'youtube', 'x', 'site'] as const;
export type EmailSocialNetwork = (typeof EMAIL_SOCIAL_NETWORKS)[number];

export interface EmailThemeLogo {
    url: string;
    width: number;
    height: number;
    alt: string;
}

export interface EmailTheme {
    brandName: string | null;
    logo: EmailThemeLogo;
    logoOnLight: EmailThemeLogo | null;
    colors: EmailThemeColors;
    fontStack: EmailFontStack;
    buttonRadius: number;
    cardRadius: number;
    footerText: LocalizedText | null;
    /** Rodapé do texto puro (a BR tem uma frase mais curta); o painel não edita, só preserva. */
    footerTextPlain: LocalizedText | null;
    social: Array<{ network: EmailSocialNetwork; url: string }>;
    supportUrl: string | null;
    signature: LocalizedText | null;
}

export interface StoreEmailThemeResponse {
    store: { id: number; slug: string; name: string };
    theme: EmailTheme | null;
    from: string | null;
    replyTo: string | null;
    /** BR: templates publicados no Resend (`emails:build` + `emails:push`); outras: montado na hora. */
    delivery: 'RESEND_TEMPLATES' | 'LIVE';
    /** Onde o logo enviado pelo painel mora; nulo sem armazenamento configurado. */
    logoPrefix: string | null;
}

export interface EmailLogoUpload {
    key: string;
    uploadUrl: string;
    expiresAt: string;
    /** O endereço a gravar em `theme.logo.url` depois do PUT. */
    url: string;
    maxBytes: number;
}

export interface StoreEmailPreview {
    kind: string;
    locale: EmailLocale;
    subject: string;
    html: string;
    text: string;
}

/** E-mails oferecidos na prévia: os que o cliente mais vê. */
export const EMAIL_PREVIEW_KINDS = [
    'payment_confirmed',
    'order_approved',
    'order_cancelled',
    'freight_quote_ready',
    'freight_paid',
    'package_dispatched',
    'package_delivered',
    'account_activation',
    'password_reset',
] as const;
export type EmailPreviewKind = (typeof EMAIL_PREVIEW_KINDS)[number];

/**
 * Cores neutras que a API usa quando o tema não informa (`NEUTRAL_EMAIL_COLORS`):
 * o e-mail de outra loja não pode parecer da MaoMaoBuy.
 */
export const NEUTRAL_EMAIL_COLORS: EmailThemeColors = {
    primary: '#1f5fbf',
    primaryText: '#ffffff',
    header: '#1d2433',
    accent: '#8fb3ea',
    ink: '#1b1f27',
    body: '#363d4a',
    muted: '#5f6673',
    line: '#dde1e8',
    canvas: '#f1f3f6',
    surface: '#ffffff',
    soft: '#f6f7f9',
    footer: '#f8f9fb',
    danger: '#b3261e',
};

/** Pares conferidos com contraste AA (`EMAIL_CONTRAST_PAIRS`): texto × fundo. */
export const EMAIL_CONTRAST_PAIRS: ReadonlyArray<[EmailThemeColorKey, EmailThemeColorKey]> = [
    ['primaryText', 'primary'],
    ['ink', 'surface'],
    ['body', 'surface'],
];

/** Mínimo AA para texto normal. */
export const EMAIL_CONTRAST_MIN = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: string): boolean {
    return HEX.test(value);
}

function channel(value: number): number {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
    const n = Number.parseInt(hex.slice(1), 16);
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/**
 * Razão de contraste WCAG entre duas cores `#rrggbb`, a mesma conta de
 * `contrastRatio` em `libs/services/src/notifications/email-theme.ts`. O
 * aviso ao vivo e a recusa do servidor batem.
 */
export function contrastRatio(a: string, b: string): number {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}
