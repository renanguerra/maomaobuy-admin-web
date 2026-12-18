'use client';

import { RouteTabs } from '@/components/admin/RouteTabs';
import { useTranslation } from '@/i18n/LanguageProvider';

/** Cadastro | Identidade dos e-mails de uma loja (telas da empresa). */
export function StoreTabs({ slug }: { slug: string }) {
    const { t } = useTranslation();
    return (
        <RouteTabs
            label={t('company.stores.tabsLabel')}
            tabs={[
                { href: `/admin/empresa/lojas/${slug}`, label: t('company.stores.tabSettings') },
                { href: `/admin/empresa/lojas/${slug}/emails`, label: t('company.stores.tabEmails') },
            ]}
        />
    );
}
