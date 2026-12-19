/**
 * Campos do commercial invoice padrão (19/12/2026). Há um layout só; cada
 * campo abaixo pode entrar ou não. A base é o antigo modelo DETAILED (a
 * planilha de exportação de 2026); os campos que só existiam nos modelos da
 * Starlink, da ABC Leo e da Miyu entraram aqui, para nenhum se perder
 * (decisão do dono). `origin` diz de qual modelo cada um veio.
 *
 * Sempre entram, sem caixa: título, descrição em inglês, quantidade, valor
 * unitário, total da linha e total do invoice.
 *
 * As chaves são gravadas no backend (`PUT /invoice-settings`): não renomear.
 */

export type InvoiceFieldGroup = 'document' | 'shipper' | 'consignee' | 'shipment' | 'item' | 'closing';

/** Modelo antigo de onde o campo veio. */
export type InvoiceFieldOrigin = 'DETAILED' | 'SIMPLE' | 'ABC_LEO' | 'MIYU';

export const INVOICE_FIELDS = [
    { key: 'bilingual', group: 'document', origin: 'DETAILED' },
    { key: 'invoiceNumber', group: 'document', origin: 'DETAILED' },
    { key: 'date', group: 'document', origin: 'DETAILED' },
    { key: 'waybill', group: 'document', origin: 'DETAILED' },
    { key: 'shipper.company', group: 'shipper', origin: 'DETAILED' },
    { key: 'shipper.address', group: 'shipper', origin: 'DETAILED' },
    { key: 'shipper.postalCode', group: 'shipper', origin: 'DETAILED' },
    { key: 'shipper.attention', group: 'shipper', origin: 'DETAILED' },
    { key: 'shipper.phone', group: 'shipper', origin: 'DETAILED' },
    { key: 'consignee.company', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.attention', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.address', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.city', group: 'consignee', origin: 'MIYU' },
    { key: 'consignee.postalCode', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.phone', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.email', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.taxId', group: 'consignee', origin: 'DETAILED' },
    { key: 'consignee.stateRegistration', group: 'consignee', origin: 'DETAILED' },
    { key: 'originCountry', group: 'shipment', origin: 'DETAILED' },
    { key: 'exportCountry', group: 'shipment', origin: 'ABC_LEO' },
    { key: 'destinationCountry', group: 'shipment', origin: 'ABC_LEO' },
    { key: 'shippingWay', group: 'shipment', origin: 'SIMPLE' },
    { key: 'terms', group: 'shipment', origin: 'DETAILED' },
    { key: 'numberOfUnits', group: 'shipment', origin: 'DETAILED' },
    { key: 'item.lineNumber', group: 'item', origin: 'SIMPLE' },
    { key: 'item.chineseName', group: 'item', origin: 'DETAILED' },
    { key: 'item.photo', group: 'item', origin: 'MIYU' },
    { key: 'item.model', group: 'item', origin: 'MIYU' },
    { key: 'item.brand', group: 'item', origin: 'DETAILED' },
    { key: 'item.electricMagnetic', group: 'item', origin: 'DETAILED' },
    { key: 'item.hsCode', group: 'item', origin: 'DETAILED' },
    { key: 'item.material', group: 'item', origin: 'DETAILED' },
    { key: 'item.purpose', group: 'item', origin: 'DETAILED' },
    { key: 'item.unit', group: 'item', origin: 'SIMPLE' },
    { key: 'freight', group: 'closing', origin: 'DETAILED' },
    { key: 'reasonForExport', group: 'closing', origin: 'DETAILED' },
    { key: 'declaration', group: 'closing', origin: 'DETAILED' },
    { key: 'signature', group: 'closing', origin: 'DETAILED' },
    { key: 'buyerSignature', group: 'closing', origin: 'SIMPLE' },
    { key: 'stamp', group: 'closing', origin: 'ABC_LEO' },
] as const satisfies ReadonlyArray<{ key: string; group: InvoiceFieldGroup; origin: InvoiceFieldOrigin }>;

export type InvoiceFieldKey = (typeof INVOICE_FIELDS)[number]['key'];

export const INVOICE_FIELD_GROUPS: InvoiceFieldGroup[] = [
    'document',
    'shipper',
    'consignee',
    'shipment',
    'item',
    'closing',
];

const KNOWN = new Set<string>(INVOICE_FIELDS.map((field) => field.key));

/**
 * Conjuntos de cada despachante: saem com as mesmas informações que o
 * modelo antigo dele levava. `COMPLETE` marca tudo.
 */
export type InvoicePreset = 'DETAILED' | 'SIMPLE' | 'ABC_LEO' | 'MIYU' | 'COMPLETE';

export const INVOICE_PRESETS: InvoicePreset[] = ['DETAILED', 'SIMPLE', 'ABC_LEO', 'MIYU', 'COMPLETE'];

const SHIPPER_ALL: InvoiceFieldKey[] = [
    'shipper.company',
    'shipper.address',
    'shipper.postalCode',
    'shipper.attention',
    'shipper.phone',
];

const PRESET_FIELDS: Record<Exclude<InvoicePreset, 'COMPLETE'>, InvoiceFieldKey[]> = {
    DETAILED: [
        'bilingual',
        'invoiceNumber',
        'date',
        'waybill',
        ...SHIPPER_ALL,
        'consignee.company',
        'consignee.attention',
        'consignee.address',
        'consignee.postalCode',
        'consignee.phone',
        'consignee.email',
        'consignee.taxId',
        'consignee.stateRegistration',
        'originCountry',
        'terms',
        'numberOfUnits',
        'item.chineseName',
        'item.brand',
        'item.electricMagnetic',
        'item.hsCode',
        'item.material',
        'item.purpose',
        'freight',
        'reasonForExport',
        'declaration',
        'signature',
    ],
    // Starlink: só em inglês, exportador com empresa e endereço, frete como linha.
    SIMPLE: [
        'invoiceNumber',
        'date',
        'waybill',
        'shipper.company',
        'shipper.address',
        'consignee.company',
        'consignee.attention',
        'consignee.address',
        'consignee.postalCode',
        'consignee.phone',
        'consignee.email',
        'consignee.taxId',
        'consignee.stateRegistration',
        'shippingWay',
        'terms',
        'item.lineNumber',
        'item.hsCode',
        'item.material',
        'item.purpose',
        'item.unit',
        'freight',
        'reasonForExport',
        'declaration',
        'signature',
        'buyerSignature',
    ],
    // ABC Leo: bilíngue, países de origem/exportação/destino, caixas, sem frete.
    ABC_LEO: [
        'bilingual',
        'invoiceNumber',
        'date',
        'waybill',
        ...SHIPPER_ALL,
        'consignee.company',
        'consignee.attention',
        'consignee.address',
        'consignee.postalCode',
        'consignee.phone',
        'consignee.email',
        'consignee.taxId',
        'consignee.stateRegistration',
        'originCountry',
        'exportCountry',
        'destinationCountry',
        'numberOfUnits',
        'item.hsCode',
        'item.material',
        'item.purpose',
        'item.unit',
        'signature',
        'stamp',
    ],
    // Miyu Express: bilíngue, cidade, foto e modelo, frete pago; sem nº de invoice nem e-mail.
    MIYU: [
        'bilingual',
        'date',
        'waybill',
        ...SHIPPER_ALL,
        'consignee.company',
        'consignee.attention',
        'consignee.address',
        'consignee.city',
        'consignee.postalCode',
        'consignee.phone',
        'consignee.taxId',
        'consignee.stateRegistration',
        'originCountry',
        'destinationCountry',
        'item.chineseName',
        'item.photo',
        'item.model',
        'item.brand',
        'item.hsCode',
        'item.material',
        'item.purpose',
        'freight',
        'declaration',
        'signature',
    ],
};

export function presetFields(preset: InvoicePreset): Set<InvoiceFieldKey> {
    if (preset === 'COMPLETE') return new Set(INVOICE_FIELDS.map((field) => field.key));
    return new Set(PRESET_FIELDS[preset]);
}

/** O conjunto bate exatamente com algum despachante? Senão, é personalizado. */
export function matchingPreset(fields: ReadonlySet<InvoiceFieldKey>): InvoicePreset | null {
    return (
        INVOICE_PRESETS.find((preset) => {
            const expected = presetFields(preset);
            return expected.size === fields.size && [...expected].every((key) => fields.has(key));
        }) ?? null
    );
}

/** Lê o que o backend guardou; chave que o painel não conhece é ignorada. */
export function storedFields(stored: { fields: string[] } | null): Set<InvoiceFieldKey> {
    if (!stored) return presetFields('DETAILED');
    const fields = stored.fields.filter((key): key is InvoiceFieldKey => KNOWN.has(key));
    return fields.length ? new Set(fields) : presetFields('DETAILED');
}

/** Ordem do catálogo, para gravar sempre igual. */
export function orderedFields(fields: ReadonlySet<InvoiceFieldKey>): InvoiceFieldKey[] {
    return INVOICE_FIELDS.map((field) => field.key).filter((key) => fields.has(key));
}

export function isPreset(value: string | null | undefined): value is InvoicePreset {
    return INVOICE_PRESETS.includes(value as InvoicePreset);
}
