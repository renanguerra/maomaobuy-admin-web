'use client';

import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { startFocusQueue, type FocusKind } from '@/services/admin/queue-focus';
import { storeHref } from '@/services/admin/store-paths';

/** "Trabalhar esta fila": abre o primeiro item e liga o modo foco. */
export function StartQueueButton({
    kind,
    statuses,
    label,
    firstId,
    listHref,
}: {
    kind: FocusKind;
    statuses: readonly string[];
    label: string;
    firstId: string | undefined;
    /** Endereço da lista com o filtro atual (sem a loja). */
    listHref: string;
}) {
    const { t } = useTranslation();
    const router = useRouter();
    const { current } = useAdminStore();
    if (!firstId || statuses.length === 0) return null;
    return (
        <Button
            leadingIcon={<Play className="h-4 w-4" aria-hidden="true" />}
            onClick={() => {
                startFocusQueue({ kind, statuses: [...statuses], label, listHref });
                router.push(storeHref(current?.slug ?? null, `/admin/${kind}/${firstId}`));
            }}
        >
            {t('queueFocus.start')}
        </Button>
    );
}
