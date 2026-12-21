'use client';

import { menuEntries, hubEntryOfPath, visibleAreas } from '@/components/admin/AdminSidebar/menu';
import { RouteTabs } from '@/components/admin/RouteTabs';
import { useAdminStore, useIsBrStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';

/**
 * Abas das telas que o menu reúne num item só (Produtos, Vitrine do site,
 * Clientes…). Aparecem na lista de cada tela do grupo, não nas de detalhe, e
 * só com as telas que o papel e a loja alcançam: a mesma regra do menu.
 */
export function HubTabs() {
    const { t } = useTranslation();
    const { admin } = useAdminAccountAuth();
    const { current: store, stores, logicalPath } = useAdminStore();
    const isBr = useIsBrStore();
    const areas = visibleAreas(admin?.role, store?.features ?? null, isBr, stores?.length ?? 0);
    const entry = hubEntryOfPath(menuEntries(areas), logicalPath);
    if (!entry?.hub) return null;

    return (
        <div className="mb-4">
            <RouteTabs
                label={t(`sidebar.hubs.${entry.hub}`)}
                tabs={entry.items.map((item) => ({ href: item.href, label: t(`sidebar.items.${item.key}`) }))}
            />
        </div>
    );
}
