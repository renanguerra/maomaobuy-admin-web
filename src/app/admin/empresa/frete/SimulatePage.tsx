'use client';

import { useMemo } from 'react';
import { Alert } from '@/components/admin/Alert';
import { CarrierSimulator } from '@/components/admin/CarrierShipments';
import { FreightTabs } from '@/components/admin/FreightTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { useTranslation } from '@/i18n/LanguageProvider';
import { ShippingTableSimulator } from './ShippingTableSimulator';
import { useShippingTable } from './ShippingTablePage';

/**
 * Simular (30/11/2026): a tabela de frete e, quando a Westlink está
 * configurada, a cotação da própria API — antes ficava na tela da Westlink.
 */
export function SimulatePage() {
    const { t } = useTranslation();
    const { table, error } = useShippingTable();
    const modalityNames = useMemo(
        () => new Map((table?.modalities ?? []).map((modality) => [modality.id, modality.name])),
        [table],
    );
    return (
        <div className="grid gap-6">
            <FreightTabs />
            <PageHeader description={t('shippingTable.simulatePage.description')} title={t('freightTabs.simulate')} />
            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {!table && !error && <SkeletonCards label={t('freightTabs.simulate')} />}
            {table && <ShippingTableSimulator modalityNames={modalityNames} />}
            {table && (table.apiConfigured.WESTLINK || table.apiConfigured['3CQ']) && <CarrierSimulator />}
        </div>
    );
}
