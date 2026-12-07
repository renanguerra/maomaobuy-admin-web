'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/admin/PageHeader';
import { PageTabs } from '@/components/admin/PageTabs/PageTabs';
import { useTranslation } from '@/i18n/LanguageProvider';
import { BulkEditTab } from './BulkEditTab';
import { ImportTab } from './ImportTab';
import { ProductsTab } from './ProductsTab';
import { SignupsTab } from './SignupsTab';

type Tab = 'products' | 'import' | 'bulkEdit' | 'signups';

/**
 * maoVitrine: a loja à parte (YiwuToyMarket) que só abre por link, usada nos
 * formulários das integrações. Produtos e quem tentou se cadastrar.
 */
export function MaoVitrinePage() {
    const { t } = useTranslation();
    const [tab, setTab] = useState<Tab>('products');
    const [imported, setImported] = useState(0);
    return (
        <div className="grid gap-6">
            <PageHeader description={t('maoVitrine.description')} title={t('maoVitrine.title')} />
            <PageTabs
                label={t('maoVitrine.title')}
                onChange={setTab}
                tabs={[
                    {
                        key: 'products',
                        label: t('maoVitrine.tabs.products'),
                        content: <ProductsTab refreshKey={imported} />,
                    },
                    {
                        key: 'import',
                        label: t('maoVitrine.tabs.import'),
                        content: <ImportTab onImported={() => setImported((n) => n + 1)} />,
                    },
                    {
                        key: 'bulkEdit',
                        label: t('maoVitrine.tabs.bulkEdit'),
                        content: <BulkEditTab onSaved={() => setImported((n) => n + 1)} />,
                    },
                    { key: 'signups', label: t('maoVitrine.tabs.signups'), content: <SignupsTab /> },
                ]}
                value={tab}
            />
        </div>
    );
}
