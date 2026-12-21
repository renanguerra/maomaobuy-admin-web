import { formatMinor, type DocumentLine, type InvoiceDocument } from './commercial-invoice';

/**
 * Comprovante de pagamento B2B (invoice padrão, 19/12/2026): sinal, saldo,
 * pagamento total ou frete de um pedido de cotação, no mesmo layout do
 * commercial invoice (`InvoiceDocument` + `InvoiceSheet`). Bilíngue em
 * inglês e português: quem paga é o lojista no Brasil. Valores em fen,
 * como texto.
 *
 * O portal B2B tem cópia disto (`maomaobuy-b2b/src/components/documents/`):
 * mudou aqui, muda lá.
 */

export type B2bReceiptKind = 'DEPOSIT' | 'BALANCE' | 'FULL' | 'FREIGHT';

/** `GET /b2b/orders/:id/receipts`. */
export interface B2bOrderReceipts {
    order: {
        id: string;
        quoteCode: string;
        totalAmountMinor: string;
        depositAmountMinor: string | null;
        balanceDueMinor: string;
        createdAt: string;
    };
    customer: {
        name: string;
        email: string;
        company: {
            legalName: string;
            tradeName: string | null;
            cnpj: string;
            stateRegistration: string | null;
            address: string;
            postalCode: string;
            phone: string;
            contactName: string;
        } | null;
    };
    store: { name: string };
    seller: {
        legalName: string;
        tradeName: string | null;
        registration: string | null;
        address: string | null;
        email: string;
        countryCode: string;
    } | null;
    receipts: Array<{
        id: string;
        kind: B2bReceiptKind;
        amountMinor: string;
        currency: string;
        paidAt: string;
        packageCode: string | null;
    }>;
}

export type B2bReceipt = B2bOrderReceipts['receipts'][number];

const KIND_LABEL: Record<B2bReceiptKind, [string, string]> = {
    DEPOSIT: ['Deposit', 'Sinal'],
    BALANCE: ['Balance', 'Saldo'],
    FULL: ['Full payment', 'Pagamento total'],
    FREIGHT: ['Freight', 'Frete'],
};

function label(english: string, portuguese: string) {
    return `${english} (${portuguese})`;
}

/** `2026-12-19`, no dia de São Paulo. */
export function receiptDay(value: string | Date): string {
    return new Intl.DateTimeFormat('en-CA', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        timeZone: 'America/Sao_Paulo',
    }).format(new Date(value));
}

/** Nº do comprovante: o começo do lançamento da carteira, que é único. */
export function receiptNumber(receipt: Pick<B2bReceipt, 'id'>): string {
    return `REC-${receipt.id.replace(/-/g, '').slice(0, 10).toUpperCase()}`;
}

function cnpj(value: string): string {
    const digits = value.replace(/\D/g, '');
    return digits.length === 14
        ? `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
        : value;
}

function present(lines: Array<DocumentLine | false | null>): DocumentLine[] {
    return lines.filter((line): line is DocumentLine => Boolean(line && line.value));
}

export function receiptDocument(data: B2bOrderReceipts, receipt: B2bReceipt): InvoiceDocument {
    const [english, portuguese] = KIND_LABEL[receipt.kind];
    const { order, customer, seller } = data;
    const company = customer.company;
    const description =
        receipt.kind === 'FREIGHT'
            ? `Freight for shipment ${receipt.packageCode ?? ''} — order ${order.quoteCode} / Frete do pacote ${receipt.packageCode ?? ''} — pedido ${order.quoteCode}`
            : `${english} — order ${order.quoteCode} / ${portuguese} — pedido ${order.quoteCode}`;
    const paidOn = receiptDay(receipt.paidAt);

    return {
        title: 'Payment Receipt',
        subtitle: 'Comprovante de pagamento',
        currency: receipt.currency,
        meta: [
            { label: label('Receipt No.', 'Nº'), value: receiptNumber(receipt) },
            { label: label('Paid on', 'Pago em'), value: paidOn },
            { label: label('Order', 'Pedido'), value: order.quoteCode },
        ],
        parties: [
            {
                title: label('Received by', 'Recebedor'),
                lines: present([
                    { label: label('Company', 'Empresa'), value: seller?.legalName ?? data.store.name },
                    seller?.tradeName ? { label: label('Trade name', 'Nome fantasia'), value: seller.tradeName } : null,
                    seller?.registration
                        ? { label: label('Registration', 'Registro'), value: seller.registration }
                        : null,
                    seller?.address ? { label: label('Address', 'Endereço'), value: seller.address } : null,
                    seller?.email ? { label: 'Email', value: seller.email } : null,
                ]),
            },
            {
                title: label('Paid by', 'Pagador'),
                lines: present([
                    { label: label('Company', 'Empresa'), value: company?.legalName ?? customer.name },
                    company?.tradeName
                        ? { label: label('Trade name', 'Nome fantasia'), value: company.tradeName }
                        : null,
                    company ? { label: 'CNPJ', value: cnpj(company.cnpj) } : null,
                    company?.stateRegistration ? { label: 'IE', value: company.stateRegistration } : null,
                    company ? { label: label('Address', 'Endereço'), value: company.address } : null,
                    company ? { label: label('Postal code', 'CEP'), value: company.postalCode } : null,
                    { label: label('Contact', 'Contato'), value: company?.contactName ?? customer.name },
                    company ? { label: label('Tel', 'Telefone'), value: company.phone } : null,
                    { label: 'Email', value: customer.email },
                ]),
            },
        ],
        details: present([
            { label: label('Payment', 'Pagamento'), value: `${english} / ${portuguese}` },
            { label: label('Method', 'Meio'), value: 'MaoMaoBuy wallet / Carteira MaoMaoBuy' },
            receipt.packageCode ? { label: label('Shipment', 'Pacote'), value: receipt.packageCode } : null,
            receipt.kind !== 'FREIGHT'
                ? {
                      label: label('Order total', 'Total do pedido'),
                      value: formatMinor(order.totalAmountMinor, receipt.currency),
                  }
                : null,
            receipt.kind !== 'FREIGHT' && order.depositAmountMinor
                ? {
                      label: label('Agreed deposit', 'Sinal combinado'),
                      value: formatMinor(order.depositAmountMinor, receipt.currency),
                  }
                : null,
            receipt.kind !== 'FREIGHT'
                ? {
                      label: label('Balance due today', 'Saldo em aberto hoje'),
                      value: formatMinor(order.balanceDueMinor, receipt.currency),
                  }
                : null,
        ]),
        columns: [
            { key: 'description', label: label('Description', 'Descrição'), width: 46 },
            { key: 'quantity', label: label('QTY', 'Qtd.'), width: 8, align: 'right' },
            { key: 'unitValue', label: label('Amount', 'Valor'), width: 16, align: 'right' },
            { key: 'total', label: label('Total', 'Total'), width: 16, align: 'right' },
        ],
        rows: [
            [
                { kind: 'text', value: description },
                { kind: 'number', value: 1 },
                { kind: 'money', minor: receipt.amountMinor },
                { kind: 'money', minor: receipt.amountMinor },
            ],
        ],
        extras: [],
        total: { label: label('Amount paid', 'Valor pago'), minor: receipt.amountMinor },
        notes: [
            `Amount debited from the payer's MaoMaoBuy wallet on ${paidOn}. / Valor debitado da carteira MaoMaoBuy do pagador em ${paidOn}.`,
        ],
        signatures: [],
        landscape: false,
    };
}
