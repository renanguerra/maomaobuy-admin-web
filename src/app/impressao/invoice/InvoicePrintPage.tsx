'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { InvoiceSheet } from '@/components/admin/CommercialInvoice/InvoiceSheet';
import { takePrintHandoff, type PrintHandoff } from '@/components/admin/CommercialInvoice/print-handoff';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';

/**
 * PDF do commercial invoice: a folha do invoice padrão, montada no diálogo
 * do pacote. Salvar em PDF pela impressão do navegador. Recarregar a aba
 * perde o invoice (ele é lido e apagado ao abrir): gera-se de novo.
 */
export function InvoicePrintPage() {
    const { t } = useTranslation();
    const key = useSearchParams().get('chave') ?? '';
    const [handoff, setHandoff] = useState<PrintHandoff | null | undefined>(undefined);

    useEffect(() => {
        // Lê uma vez só: o invoice tem dados do destinatário e não fica guardado.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setHandoff(key ? takePrintHandoff(key) : null);
    }, [key]);

    useEffect(() => {
        if (handoff) document.title = handoff.fileTitle;
    }, [handoff]);

    return (
        <div className="min-h-screen bg-warm-200 text-warm-950 print:bg-white">
            <header className="sticky top-0 z-10 border-b border-warm-300 bg-warm-50/95 backdrop-blur print:hidden">
                <div className="mx-auto flex w-full max-w-[297mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <ButtonLink
                        href={handoff?.backHref ?? '/admin/pacotes'}
                        leadingIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                        size="small"
                        variant="ghost"
                    >
                        {t('packages.detail.invoice.printBack')}
                    </ButtonLink>
                    <Button
                        disabled={!handoff}
                        leadingIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => window.print()}
                        size="small"
                    >
                        {t('packages.detail.invoice.printButton')}
                    </Button>
                </div>
            </header>
            <main className="mx-auto w-full max-w-[297mm] px-4 py-6 print:max-w-none print:p-0">
                {handoff === null && (
                    <Alert tone="warning" title={t('packages.detail.invoice.title')}>
                        <p>{t('packages.detail.invoice.printMissing')}</p>
                    </Alert>
                )}
                {handoff && <InvoiceSheet doc={handoff.doc} />}
            </main>
        </div>
    );
}
