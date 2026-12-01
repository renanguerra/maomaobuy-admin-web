'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, LoaderCircle, Printer } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { code128Bars } from '@/services/admin/code128';
import type { AdminPackage } from '@/types/api';
import type { CarrierShipment } from '@/types/carrier';

/**
 * Etiqueta da LTSD (01/12/2026). A LTSD não gera etiqueta: a caixa que vai
 * para o armazém dela leva só o número de rastreio que a API devolveu ("单号
 * 贴到包裹上就行"). A folha é 100 × 150 mm, o tamanho da impressora térmica,
 * com o número em código de barras e por extenso. Nada do cliente: só o
 * número, o nosso código do pacote e o peso.
 */
export function CarrierLabelPage() {
    const { t } = useTranslation();
    const packageId = useSearchParams().get('pacote') ?? '';
    const [loaded, setLoaded] = useState<{ id: string; pkg: AdminPackage; shipment: CarrierShipment | null }>();
    const [failed, setFailed] = useState<string>();

    useEffect(() => {
        if (!packageId) return;
        let active = true;
        Promise.all([
            api<AdminPackage>(`/packages/${packageId}`),
            api<CarrierShipment[]>(`/packages/${packageId}/carrier-shipments`),
        ])
            .then(([pkg, shipments]) => {
                const shipment = shipments.find((entry) => entry.status === 'CREATED' && entry.trackingNumber) ?? null;
                if (active) setLoaded({ id: packageId, pkg, shipment });
            })
            .catch(() => {
                if (active) setFailed(packageId);
            });
        return () => {
            active = false;
        };
    }, [packageId]);

    const data = loaded?.id === packageId ? loaded : undefined;
    const error = failed === packageId;

    useEffect(() => {
        if (data?.shipment) document.title = `Etiqueta ${data.shipment.trackingNumber}`;
    }, [data]);

    return (
        <div className="min-h-screen bg-warm-200 text-warm-950 print:bg-white">
            <style>{'@page { size: 100mm 150mm; margin: 0; }'}</style>
            <header className="sticky top-0 z-10 border-b border-warm-300 bg-warm-50/95 backdrop-blur print:hidden">
                <div className="mx-auto flex w-full max-w-[120mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <ButtonLink
                        href={packageId ? `/admin/pacotes/${packageId}` : '/admin/pacotes'}
                        leadingIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                        size="small"
                        variant="ghost"
                    >
                        {t('carrier.label.back')}
                    </ButtonLink>
                    <Button
                        disabled={!data?.shipment}
                        leadingIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => window.print()}
                        size="small"
                    >
                        {t('carrier.label.print')}
                    </Button>
                </div>
            </header>

            <main className="mx-auto w-full max-w-[120mm] px-4 py-6 print:max-w-none print:p-0">
                {error && (
                    <Alert tone="danger" title={t('common.errors.loadTitle')}>
                        <p>{t('carrier.label.loadError')}</p>
                    </Alert>
                )}
                {packageId && !data && !error && (
                    <p className="flex items-center gap-3 py-16 text-sm font-semibold text-warm-600" aria-busy="true">
                        <LoaderCircle className="h-5 w-5 animate-spin text-brand-700" aria-hidden="true" />
                        {t('carrier.label.loading')}
                    </p>
                )}
                {(!packageId || (data && !data.shipment)) && (
                    <Alert tone="warning" title={t('carrier.label.title')}>
                        <p>{t('carrier.label.noNumber')}</p>
                    </Alert>
                )}
                {data?.shipment?.trackingNumber && (
                    <Label pkg={data.pkg} shipment={data.shipment} trackingNumber={data.shipment.trackingNumber} />
                )}
            </main>
        </div>
    );
}

function Label({
    pkg,
    shipment,
    trackingNumber,
}: {
    pkg: AdminPackage;
    shipment: CarrierShipment;
    trackingNumber: string;
}) {
    const { bars, total } = code128Bars(trackingNumber);

    return (
        <article className="mx-auto flex h-[150mm] w-[100mm] flex-col justify-between bg-white p-[6mm] text-black shadow-sm print:shadow-none">
            <header className="flex items-baseline justify-between border-b-2 border-black pb-2">
                <span className="text-2xl font-black tracking-wide">LTSD</span>
                <span className="mm-data text-sm font-semibold">{shipment.channelCode}</span>
            </header>

            <section className="grid gap-2 text-center">
                <svg
                    aria-label={trackingNumber}
                    className="h-[38mm] w-full"
                    preserveAspectRatio="none"
                    role="img"
                    viewBox={`0 0 ${total} 60`}
                >
                    {bars.map((bar) => (
                        <rect fill="#000" height="60" key={bar.x} width={bar.width} x={bar.x} y="0" />
                    ))}
                </svg>
                <p className="mm-data m-0 text-[22px] leading-tight font-bold break-all">{trackingNumber}</p>
            </section>

            <footer className="grid grid-cols-2 gap-2 border-t-2 border-black pt-2 text-sm">
                <div>
                    <span className="block text-[10px] text-neutral-600 uppercase">Package / 包裹</span>
                    <span className="mm-data font-bold">{pkg.packageCode}</span>
                </div>
                <div className="text-right">
                    <span className="block text-[10px] text-neutral-600 uppercase">Weight / 重量</span>
                    <span className="mm-data font-bold">
                        {pkg.weightGrams ? `${(pkg.weightGrams / 1000).toLocaleString('en-US')} kg` : '—'}
                    </span>
                </div>
            </footer>
        </article>
    );
}
