'use client';

import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { useAdminStore } from './StoreContext';

/**
 * Pedido ou pacote que a API não acha na loja do endereço (fase 5): de outra
 * loja (link antigo, troca de loja no detalhe) ou inexistente. A API responde
 * 404 nos dois casos, sem dizer qual; a tela também não diz.
 */
export function NotFoundInStore({ listPath, listLabel }: { listPath: string; listLabel: string }) {
    const { t } = useTranslation();
    const { current } = useAdminStore();
    const href = storeHref(current?.slug ?? null, listPath);
    return (
        <div className="grid gap-6">
            <PageHeader backHref={href} backLabel={listLabel} title={t('stores.notFoundTitle')} />
            <Alert tone="info" title={t('stores.notFoundTitle')}>
                <p>{t('stores.notFoundBody', { store: current?.name ?? '' })}</p>
                <ButtonLink className="mt-3" href={href} size="small" variant="secondary">
                    {listLabel}
                </ButtonLink>
            </Alert>
        </div>
    );
}
