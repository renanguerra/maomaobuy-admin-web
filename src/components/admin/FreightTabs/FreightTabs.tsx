'use client';

import { RouteTabs } from '@/components/admin/RouteTabs';
import { useTranslation } from '@/i18n/LanguageProvider';

/**
 * Frete é uma tela só no menu, com cinco assuntos, cada um no seu endereço
 * (30/11/2026: Simular e Desempenho deixaram de ser abas dentro da tabela).
 */
export function FreightTabs() {
    const { t } = useTranslation();
    return (
        <RouteTabs
            label={t('freightTabs.label')}
            tabs={[
                { href: '/admin/empresa/frete', label: t('freightTabs.shippingTable') },
                { href: '/admin/empresa/transportadoras', label: t('freightTabs.carriers') },
                { href: '/admin/empresa/frete/simular', label: t('freightTabs.simulate') },
                { href: '/admin/empresa/embalagens', label: t('freightTabs.shippingBoxes') },
                { href: '/admin/empresa/frete/desempenho', label: t('freightTabs.performance') },
            ]}
        />
    );
}
