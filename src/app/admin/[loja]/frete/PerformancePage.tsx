'use client';

import { FreightTabs } from '@/components/admin/FreightTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { useTranslation } from '@/i18n/LanguageProvider';
import { ShippingPerformanceSection } from './ShippingPerformanceSection';

export function PerformancePage() {
    const { t } = useTranslation();
    return (
        <div className="grid gap-6">
            <FreightTabs />
            <PageHeader description={t('shippingTable.performance.hint')} title={t('freightTabs.performance')} />
            <ShippingPerformanceSection />
        </div>
    );
}
