'use client';

import { Alert } from '@/components/admin/Alert';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAdminStore } from './StoreContext';

/**
 * Tela de loja cujo dado ainda não tem loja no backend (E1 do estudo de
 * navegação, 19/12/2026): Custos e lucro, Reembolsos, Avisos do site e
 * E-mails enviados. Até o backend filtrar pela loja do contexto, a tela avisa
 * que mostra (e altera) o de todas as lojas. Com uma loja só, não há o que
 * avisar.
 */
export function AllStoresNotice({ editable = false }: { editable?: boolean }) {
    const { t } = useTranslation();
    const { stores, current } = useAdminStore();
    if (!current || !stores || stores.length < 2) return null;
    return (
        <Alert className="mb-4" tone="warning" title={t('stores.allStoresTitle')}>
            <p className="m-0">
                {t(editable ? 'stores.allStoresEditable' : 'stores.allStoresReadOnly', { store: current.name })}
            </p>
        </Alert>
    );
}
