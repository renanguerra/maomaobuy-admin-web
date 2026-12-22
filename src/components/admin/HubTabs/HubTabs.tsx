'use client';

import { allMenuEntries, hubEntryOfPath } from '@/components/admin/AdminSidebar/menu';
import { RouteTabs } from '@/components/admin/RouteTabs';
import { useAdminStore, useIsBrStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';

/**
 * Abas das linhas do menu que reúnem várias telas (Pedidos, Envios, Produtos,
 * Divulgação…). Aparecem na lista de cada tela do grupo, não nas de detalhe,
 * e só com as telas que a loja alcança: a mesma regra do menu.
 */
export function HubTabs() {
    const { t } = useTranslation();
    const { admin } = useAdminAccountAuth();
    const { current, lastStore, stores, logicalPath } = useAdminStore();
    const store = current ?? lastStore;
    const isBr = useIsBrStore();
    const entries = allMenuEntries({
        role: admin?.role,
        features: store?.features ?? null,
        isBr,
        storeCount: stores?.length ?? 0,
    });
    const entry = hubEntryOfPath(entries, logicalPath);
    if (!entry) return null;

    return (
        <div className="mb-4">
            <RouteTabs
                label={t(`sidebar.hubs.${entry.hub}`)}
                tabs={entry.items.map((item) => ({ href: item.href, label: t(`sidebar.items.${item.key}`) }))}
            />
        </div>
    );
}
