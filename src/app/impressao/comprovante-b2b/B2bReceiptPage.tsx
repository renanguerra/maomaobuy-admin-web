'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, LoaderCircle, Printer } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { InvoiceSheet } from '@/components/admin/CommercialInvoice/InvoiceSheet';
import {
    receiptDocument,
    receiptNumber,
    type B2bOrderReceipts,
} from '@/components/admin/CommercialInvoice/payment-receipt';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { ADMIN_STORE_HEADER, api } from '@/services/api';
import { storeHref } from '@/services/admin/store-paths';

/**
 * Comprovante em PDF de um pagamento B2B (sinal, saldo, tudo ou frete), na
 * folha do invoice padrão. `?pedido=<id>&loja=<slug>[&pagamento=<id>]`: sem
 * `pagamento`, todos os do pedido, um por página. Salvar em PDF pela
 * impressão do navegador.
 */
export function B2bReceiptPage() {
    const { t } = useTranslation();
    const params = useSearchParams();
    const orderId = params.get('pedido') ?? '';
    const store = params.get('loja') ?? '';
    const paymentId = params.get('pagamento');
    const [loaded, setLoaded] = useState<{ key: string; data: B2bOrderReceipts }>();
    const [failed, setFailed] = useState<string>();
    const key = `${store}/${orderId}`;

    useEffect(() => {
        if (!orderId) return;
        let active = true;
        // A folha fica fora de `/admin/<loja>`: a loja vai no cabeçalho.
        api<B2bOrderReceipts>(`/b2b/orders/${orderId}/receipts`, {
            headers: store ? { [ADMIN_STORE_HEADER]: store } : undefined,
        })
            .then((data) => {
                if (active) setLoaded({ key, data });
            })
            .catch(() => {
                if (active) setFailed(key);
            });
        return () => {
            active = false;
        };
    }, [key, orderId, store]);

    const data = loaded?.key === key ? loaded.data : undefined;
    const receipts = (data?.receipts ?? []).filter((receipt) => !paymentId || receipt.id === paymentId);

    useEffect(() => {
        if (!data) return;
        document.title =
            receipts.length === 1
                ? `Payment Receipt ${receiptNumber(receipts[0])}`
                : `Payment Receipts ${data.order.quoteCode}`;
    }, [data, receipts]);

    return (
        <div className="min-h-screen bg-warm-200 text-warm-950 print:bg-white">
            <header className="sticky top-0 z-10 border-b border-warm-300 bg-warm-50/95 backdrop-blur print:hidden">
                <div className="mx-auto flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <ButtonLink
                        href={storeHref(store || null, orderId ? `/admin/pedidos/${orderId}` : '/admin/pedidos')}
                        leadingIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                        size="small"
                        variant="ghost"
                    >
                        {t('orders.detail.b2b.receipts.back')}
                    </ButtonLink>
                    <Button
                        disabled={receipts.length === 0}
                        leadingIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => window.print()}
                        size="small"
                    >
                        {t('orders.detail.b2b.receipts.print')}
                    </Button>
                </div>
            </header>
            <main className="mx-auto grid w-full max-w-[210mm] gap-6 px-4 py-6 print:max-w-none print:gap-0 print:p-0">
                {!orderId && (
                    <Alert tone="warning" title={t('orders.detail.b2b.receipts.title')}>
                        <p>{t('orders.detail.b2b.receipts.missingOrder')}</p>
                    </Alert>
                )}
                {failed === key && (
                    <Alert tone="danger" title={t('common.errors.loadTitle')}>
                        <p>{t('orders.detail.b2b.receipts.loadError')}</p>
                    </Alert>
                )}
                {orderId && !data && failed !== key && (
                    <p className="flex items-center gap-3 py-16 text-sm font-semibold text-warm-600" aria-busy="true">
                        <LoaderCircle className="h-5 w-5 animate-spin text-brand-700" aria-hidden="true" />
                        {t('orders.detail.b2b.receipts.loading')}
                    </p>
                )}
                {data && receipts.length === 0 && (
                    <Alert tone="warning" title={t('orders.detail.b2b.receipts.title')}>
                        <p>{t('orders.detail.b2b.receipts.empty')}</p>
                    </Alert>
                )}
                {data &&
                    receipts.map((receipt) => (
                        <div className="break-after-page" key={receipt.id}>
                            <InvoiceSheet doc={receiptDocument(data, receipt)} />
                        </div>
                    ))}
            </main>
        </div>
    );
}
