import type { Worksheet } from 'exceljs';
import type { InvoiceFieldKey } from './invoice-fields';

/**
 * Commercial invoice padrão (19/12/2026): um layout só, para o pacote do
 * site e para a compra B2B. Os campos que entram vêm de `invoice-fields.ts`
 * (o conjunto padrão da loja, ajustável na hora de gerar). O mesmo
 * `InvoiceDocument` sai em .xlsx (aqui) e em PDF (`InvoiceSheet`, pela
 * impressão do navegador); o comprovante de pagamento B2B usa o mesmo
 * documento e a mesma folha. A tela é o `CommercialInvoiceDialog`.
 */

export interface InvoiceParty {
    company: string;
    address: string;
    postalCode: string;
    attention: string;
    phone: string;
}

export interface InvoiceConsignee extends InvoiceParty {
    email: string;
    /** CPF ou CNPJ, já com o rótulo decidido em `taxIdLabel`. */
    taxId: string;
    taxIdLabel: string;
    stateRegistration: string;
    city: string;
}

export interface InvoiceItem {
    chineseName: string;
    description: string;
    brand: string;
    model: string;
    /** Foto do produto; vazio = célula em branco, como no modelo da Miyu. */
    photoUrl: string;
    electricMagnetic: string;
    hsCode: string;
    purpose: string;
    material: string;
    quantity: number;
    unitValueCents: number;
}

export interface CommercialInvoice {
    invoiceNumber: string;
    date: string;
    waybillNumber: string;
    shipper: InvoiceParty;
    consignee: InvoiceConsignee;
    items: InvoiceItem[];
    numberOfUnits: number;
    shippingWay: string;
    /** País de destino em inglês, como "Brazil". */
    destinationCountry: string;
    terms: string;
    freightCents: number;
    reasonForExport: string;
}

/** Exportador padrão, como está no invoice da Starlink. */
export const DEFAULT_SHIPPER: InvoiceParty = {
    company: 'Qingdao Starlink Technologies Co., Ltd',
    address: '2 / F, East Office Building, No. 45 Beijing Road, Qianwan Free Trade Port Area, Qingdao, China',
    postalCode: '',
    attention: '',
    phone: '',
};

/**
 * Nossa empresa em Hong Kong, como no cadastro de cliente da Miyu Express
 * (08/12/2026): o exportador que o conjunto da Miyu sugere. Hong Kong não tem CEP.
 */
export const HIMAO_SHIPPER: InvoiceParty = {
    company: 'HiMao Limited (海貓貓有限公司)',
    address:
        "Room 909, Prosperity Millennia Plaza, 663 King's Road, Quarry Bay, Hong Kong (香港鰂魚涌英皇道663號泓富產業千禧廣場909室)",
    postalCode: '',
    attention: 'Renan Barbosa Guerra',
    phone: '+86 13347209427',
};

export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function invoiceFileName(packageCode: string): string {
    return `commercial-invoice-${packageCode}.xlsx`;
}

/** Soma em BigInt: valor de dinheiro não se soma em `number`. */
export function invoiceItemsTotalCents(items: Pick<InvoiceItem, 'quantity' | 'unitValueCents'>[]): bigint {
    return items.reduce(
        (total, item) => total + BigInt(item.quantity) * BigInt(Math.round(item.unitValueCents)),
        BigInt(0),
    );
}

// ---------------------------------------------------------------------------
// Documento: o que vai no papel, já com os campos escolhidos.

export interface DocumentLine {
    label: string;
    value: string;
}

export type DocumentCell =
    | { kind: 'text'; value: string }
    | { kind: 'number'; value: number }
    | { kind: 'photo'; url: string }
    /** Valor na menor unidade da moeda, como texto (centavos de dólar, fen). */
    | { kind: 'money'; minor: string };

export interface DocumentColumn {
    key: string;
    label: string;
    /** Largura da coluna na planilha. */
    width: number;
    align?: 'left' | 'center' | 'right';
}

export interface InvoiceDocument {
    title: string;
    /** Subtítulo (o título em chinês, no invoice bilíngue). */
    subtitle: string | null;
    currency: string;
    meta: DocumentLine[];
    parties: Array<{ title: string; lines: DocumentLine[] }>;
    details: DocumentLine[];
    columns: DocumentColumn[];
    rows: DocumentCell[][];
    /** Linhas antes do total (frete, sinal…); entram na fórmula do total só se `adds`. */
    extras: Array<{ label: string; minor: string; adds: boolean }>;
    total: { label: string; minor: string };
    /** Textos do rodapé (motivo, declaração). */
    notes: string[];
    signatures: DocumentLine[];
    /** Página em paisagem (muitas colunas). */
    landscape: boolean;
}

/** `label('Date', '日期')` → "Date (日期)" no bilíngue, "Date" no resto. */
function labeler(bilingual: boolean) {
    return (english: string, chinese: string) => (bilingual ? `${english} (${chinese})` : english);
}

function lineTotal(item: Pick<InvoiceItem, 'quantity' | 'unitValueCents'>): string {
    return (BigInt(item.quantity) * BigInt(Math.round(item.unitValueCents))).toString();
}

/**
 * Monta o invoice com os campos marcados. Campo marcado sem valor sai em
 * branco (o despachante vê que falta); desmarcado, não sai.
 */
export function invoiceDocument(invoice: CommercialInvoice, fields: ReadonlySet<InvoiceFieldKey>): InvoiceDocument {
    const has = (key: InvoiceFieldKey) => fields.has(key);
    const bilingual = has('bilingual');
    const label = labeler(bilingual);
    const { shipper, consignee } = invoice;
    const lines = (entries: Array<[InvoiceFieldKey, string, string, string]>): DocumentLine[] =>
        entries
            .filter(([key]) => has(key))
            .map(([, english, chinese, value]) => ({ label: label(english, chinese), value }));

    const meta = lines([
        ['invoiceNumber', 'Invoice No.', '发票号', invoice.invoiceNumber],
        ['date', 'Date', '日期', invoice.date],
        ['waybill', 'Waybill No.', '运单号', invoice.waybillNumber],
    ]);
    const shipperLines = lines([
        ['shipper.company', 'Company', '发件公司', shipper.company],
        ['shipper.attention', 'Attn', '发件人', shipper.attention],
        ['shipper.address', 'Address', '发件地址', shipper.address],
        ['shipper.postalCode', 'Postal code', '邮编', shipper.postalCode],
        ['shipper.phone', 'Tel', '电话', shipper.phone],
    ]);
    const consigneeLines = lines([
        ['consignee.company', 'Company', '收件公司', consignee.company],
        ['consignee.attention', 'Attn', '收件人', consignee.attention],
        ['consignee.address', 'Address', '收件地址', consignee.address],
        ['consignee.city', 'City', '收件城市', consignee.city],
        ['consignee.postalCode', 'Postal code', '邮编', consignee.postalCode],
        ['consignee.phone', 'Tel', '电话', consignee.phone],
        ['consignee.email', 'Email', '邮箱', consignee.email],
        ['consignee.taxId', consignee.taxIdLabel, '税号', consignee.taxId],
        ['consignee.stateRegistration', 'IE', '州税号', consignee.stateRegistration],
    ]);
    const details = lines([
        ['originCountry', 'Country of origin', '原产国', 'China'],
        ['exportCountry', 'Country of export', '出口国', 'China'],
        ['destinationCountry', 'Country of destination', '进口国', invoice.destinationCountry],
        ['shippingWay', 'Shipping way', '运输方式', invoice.shippingWay],
        ['terms', 'Shipment terms', '成交方式', invoice.terms],
        ['numberOfUnits', 'No. of units (cartons)', '总件数', String(invoice.numberOfUnits)],
    ]);

    const columns: DocumentColumn[] = [];
    const cellsOf: Array<(item: InvoiceItem, index: number) => DocumentCell> = [];
    function column(
        key: InvoiceFieldKey | 'description' | 'quantity' | 'unitValue' | 'total',
        title: string,
        width: number,
        cell: (item: InvoiceItem, index: number) => DocumentCell,
        align?: DocumentColumn['align'],
    ) {
        if (key.includes('.') && !has(key as InvoiceFieldKey)) return;
        columns.push({ key: key.replace('item.', ''), label: title, width, align });
        cellsOf.push(cell);
    }
    const text = (value: string): DocumentCell => ({ kind: 'text', value });
    column(
        'item.lineNumber',
        label('Item No.', '序号'),
        7,
        (_, index) => ({ kind: 'number', value: index + 1 }),
        'center',
    );
    column('item.chineseName', label('Product name', '中文品名'), 16, (item) => text(item.chineseName));
    column('description', label('Description of goods', '货物描述'), 30, (item) => text(item.description));
    column('item.photo', label('Photo', '产品图片'), 11, (item) => ({ kind: 'photo', url: item.photoUrl }), 'center');
    column('item.model', label('Model', '型号'), 12, (item) => text(item.model));
    column('item.brand', label('Brand', '品牌'), 13, (item) => text(item.brand));
    column(
        'item.electricMagnetic',
        label('Electric/Magnetic', '是否带电/磁'),
        11,
        (item) => text(item.electricMagnetic),
        'center',
    );
    column('item.hsCode', label('HS code', '海关编码'), 14, (item) => text(item.hsCode));
    column('item.material', label('Material', '材质'), 14, (item) => text(item.material));
    column('item.purpose', label('Use', '用途'), 16, (item) => text(item.purpose));
    column('quantity', label('QTY', '数量'), 8, (item) => ({ kind: 'number', value: item.quantity }), 'right');
    column('item.unit', label('Unit', '单位'), 7, () => text('PCS'), 'center');
    column(
        'unitValue',
        label('Unit value (USD)', '单价'),
        12,
        (item) => ({ kind: 'money', minor: String(Math.round(item.unitValueCents)) }),
        'right',
    );
    column(
        'total',
        label('Total value (USD)', '总价'),
        13,
        (item) => ({ kind: 'money', minor: lineTotal(item) }),
        'right',
    );

    const freight = has('freight') ? BigInt(Math.round(invoice.freightCents)) : BigInt(0);
    const notes: string[] = [];
    if (has('reasonForExport')) notes.push(`${label('Reason for export', '出口原因')}: ${invoice.reasonForExport}`);
    if (has('declaration'))
        notes.push(
            bilingual
                ? 'I declare that the above information is true and correct to the best of my knowledge, and that the goods are of China origin. 本人谨此声明本发票信息真实及正确无误，货物原产地为中国。'
                : 'I declare that the above information is true and correct to the best of my knowledge.',
        );

    const signatures: DocumentLine[] = [];
    if (has('signature'))
        signatures.push({
            label: has('stamp') ? label("Shipper's signature & stamp", '发件人签字、盖章') : label('Signature', '签名'),
            value: '',
        });
    else if (has('stamp')) signatures.push({ label: label('Stamp', '盖章'), value: '' });
    if (has('buyerSignature')) signatures.push({ label: label('Buyer', '买方'), value: '' });
    if (signatures.length && has('date')) signatures.push({ label: label('Date', '日期'), value: invoice.date });

    return {
        title: 'Commercial Invoice',
        subtitle: bilingual ? '商业发票' : null,
        currency: 'USD',
        meta,
        parties: [
            { title: label('Shipper / Exporter', '发货人'), lines: shipperLines },
            { title: label('Consignee', '收货人'), lines: consigneeLines },
        ].filter((party) => party.lines.length > 0),
        details,
        columns,
        rows: invoice.items.map((item, index) => cellsOf.map((cell) => cell(item, index))),
        extras: has('freight')
            ? [{ label: label('Freight (USD)', '申报运费'), minor: freight.toString(), adds: true }]
            : [],
        total: {
            label: label('Total invoice value (USD)', '总价值'),
            minor: (invoiceItemsTotalCents(invoice.items) + freight).toString(),
        },
        notes,
        signatures,
        landscape: columns.length > 7,
    };
}

// ---------------------------------------------------------------------------
// Dinheiro como texto: ("123456", "USD") → "USD 1,234.56", sem passar por `number`.

export function formatMinor(minor: string, currency: string): string {
    const negative = minor.trim().startsWith('-');
    const digits = minor.replace(/\D/g, '').padStart(3, '0');
    const whole = digits.slice(0, -2).replace(/^0+(?=\d)/, '');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${negative ? '-' : ''}${currency} ${grouped}.${digits.slice(-2)}`;
}

/** Só para a célula da planilha (o Excel guarda número); nunca para somar. */
function sheetNumber(minor: string): number {
    return Number(minor) / 100;
}

// ---------------------------------------------------------------------------
// Planilha (.xlsx), no mesmo layout da folha impressa.

const MONEY_FORMAT = '#,##0.00';
const THIN = { style: 'thin' } as const;
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

function band(sheet: Worksheet, row: number, from: number, to: number, value: string | number, bold = false) {
    if (to > from) sheet.mergeCells(row, from, row, to);
    const cell = sheet.getCell(row, from);
    cell.value = value;
    cell.font = { bold, size: 10 };
    cell.alignment = { vertical: 'middle', wrapText: true };
    for (let column = from; column <= to; column += 1) sheet.getCell(row, column).border = BORDER;
    return cell;
}

export function columnLetter(index: number): string {
    let value = index;
    let letters = '';
    while (value > 0) {
        const rest = (value - 1) % 26;
        letters = String.fromCharCode(65 + rest) + letters;
        value = Math.floor((value - 1) / 26);
    }
    return letters;
}

/** Linhas rótulo/valor, duas por linha da planilha. */
function pairRows(sheet: Worksheet, start: number, entries: DocumentLine[], last: number): number {
    const half = Math.floor(last / 2);
    let row = start;
    for (let index = 0; index < entries.length; index += 2) {
        const left = entries[index];
        const right = entries[index + 1];
        band(sheet, row, 1, 1, left.label, true);
        band(sheet, row, 2, right ? half : last, left.value);
        if (right) {
            band(sheet, row, half + 1, half + 1, right.label, true);
            band(sheet, row, half + 2, last, right.value);
        }
        row += 1;
    }
    return row;
}

/** Colunas de cada bloco de parte: exportador à esquerda, destinatário à direita. */
function partySpan(index: number, count: number, last: number): [number, number] {
    const half = Math.floor(last / 2);
    if (count === 1) return [1, last];
    return index === 0 ? [1, half] : [half + 1, last];
}

function fillSheet(sheet: Worksheet, doc: InvoiceDocument) {
    const widths = doc.columns.map((column) => column.width);
    while (widths.length < 4) widths.push(12);
    const last = widths.length;
    sheet.columns = widths.map((width) => ({ width }));
    let row = 1;

    const title = band(sheet, row, 1, last, doc.subtitle ? `${doc.title}  ${doc.subtitle}` : doc.title, true);
    title.font = { bold: true, size: 16 };
    title.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(row).height = 28;
    row += 1;

    row = pairRows(sheet, row, doc.meta, last);

    if (doc.parties.length) {
        doc.parties.forEach((party, index) => {
            const [from, to] = partySpan(index, doc.parties.length, last);
            band(sheet, row, from, to, party.title, true);
        });
        row += 1;
        const height = Math.max(...doc.parties.map((party) => party.lines.length));
        for (let line = 0; line < height; line += 1) {
            doc.parties.forEach((party, index) => {
                const [from, to] = partySpan(index, doc.parties.length, last);
                const entry = party.lines[line];
                band(sheet, row, from, from, entry?.label ?? '');
                band(sheet, row, from + 1, to, entry?.value ?? '');
            });
            if (doc.parties.some((party) => (party.lines[line]?.value.length ?? 0) > 50)) sheet.getRow(row).height = 42;
            row += 1;
        }
    }

    row = pairRows(sheet, row, doc.details, last);

    doc.columns.forEach((column, index) => {
        const cell = band(sheet, row, index + 1, index + 1, column.label, true);
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    sheet.getRow(row).height = 36;
    row += 1;

    const firstItemRow = row;
    const quantityIndex = doc.columns.findIndex((column) => column.key === 'quantity');
    const unitIndex = doc.columns.findIndex((column) => column.key === 'unitValue');
    const totalIndex = doc.columns.findIndex((column) => column.key === 'total');
    doc.rows.forEach((cells) => {
        cells.forEach((cell, index) => {
            const align = doc.columns[index]?.align;
            const value =
                cell.kind === 'text' || cell.kind === 'number'
                    ? cell.value
                    : cell.kind === 'money'
                      ? sheetNumber(cell.minor)
                      : '';
            const target = band(sheet, row, index + 1, index + 1, value);
            if (align) target.alignment = { horizontal: align, vertical: 'middle', wrapText: true };
            if (cell.kind !== 'money') return;
            target.numFmt = MONEY_FORMAT;
            if (index === totalIndex && quantityIndex >= 0 && unitIndex >= 0)
                target.value = {
                    formula: `${columnLetter(quantityIndex + 1)}${row}*${columnLetter(unitIndex + 1)}${row}`,
                    result: sheetNumber(cell.minor),
                };
        });
        sheet.getRow(row).height = 32;
        row += 1;
    });
    const lastItemRow = row - 1;

    const addedCells: string[] = [];
    doc.extras.forEach((extra) => {
        band(sheet, row, 1, last - 1, extra.label, true).alignment = { horizontal: 'right', vertical: 'middle' };
        band(sheet, row, last, last, sheetNumber(extra.minor)).numFmt = MONEY_FORMAT;
        if (extra.adds) addedCells.push(`${columnLetter(last)}${row}`);
        row += 1;
    });
    band(sheet, row, 1, last - 1, doc.total.label, true).alignment = { horizontal: 'right', vertical: 'middle' };
    const total = band(sheet, row, last, last, sheetNumber(doc.total.minor), true);
    if (totalIndex >= 0 && lastItemRow >= firstItemRow) {
        const letter = columnLetter(totalIndex + 1);
        total.value = {
            formula: [`SUM(${letter}${firstItemRow}:${letter}${lastItemRow})`, ...addedCells].join('+'),
            result: sheetNumber(doc.total.minor),
        };
    }
    total.numFmt = MONEY_FORMAT;
    row += 1;

    doc.notes.forEach((note) => {
        band(sheet, row, 1, last, note);
        sheet.getRow(row).height = note.length > 110 ? 32 : 18;
        row += 1;
    });
    if (doc.signatures.length) {
        const span = Math.max(1, Math.floor(last / doc.signatures.length));
        doc.signatures.forEach((signature, index) => {
            const from = Math.min(index * span + 1, last);
            const to = index === doc.signatures.length - 1 ? last : Math.min(from + span - 1, last);
            band(sheet, row, from, to, `${signature.label}: ${signature.value}`);
        });
        sheet.getRow(row).height = 40;
    }
}

/** Gera o .xlsx. O exceljs só carrega aqui, para não pesar na tela do pacote. */
export async function buildCommercialInvoiceFile(doc: InvoiceDocument): Promise<Blob> {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(doc.title.slice(0, 31), {
        pageSetup: {
            paperSize: 9,
            orientation: doc.landscape ? 'landscape' : 'portrait',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
        },
    });
    fillSheet(sheet, doc);
    const buffer = await workbook.xlsx.writeBuffer();
    return new Blob([buffer], { type: XLSX_MIME_TYPE });
}
