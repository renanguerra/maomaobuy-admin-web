'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/admin/PageHeader';
import { PageTabs } from '@/components/admin/PageTabs';
import { useTranslation } from '@/i18n/LanguageProvider';
import { FeedbacksTab } from '../FeedbacksTab';
import { ReviewsTab } from '../ReviewsTab';

/**
 * O que os clientes dizem: avaliações de quem recebeu ("Quem já recebeu", na
 * home) e posts de unboxing do Instagram (fora da home desde 01/12/2026).
 */
export function StorefrontFeedbacksPage() {
    const { t } = useTranslation();
    const [tab, setTab] = useState<'reviews' | 'instagram'>('reviews');
    return (
        <div className="grid gap-6">
            <PageHeader description={t('storefront.feedbacksDescription')} title={t('storefront.tabs.feedbacks')} />
            <PageTabs
                label={t('storefront.tabs.feedbacks')}
                onChange={setTab}
                tabs={[
                    { key: 'reviews', label: t('storefront.reviews.title'), content: <ReviewsTab /> },
                    { key: 'instagram', label: t('storefront.feedbacks.title'), content: <FeedbacksTab /> },
                ]}
                value={tab}
            />
        </div>
    );
}
