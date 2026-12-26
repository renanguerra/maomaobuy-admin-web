'use client';

import { useState } from 'react';
import { Alert } from '@/components/admin/Alert';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';

interface HubPublishDialogProps {
    items: { recordId: string; hash: string }[];
    onClose: () => void;
    onDone: () => void;
}

/**
 * Aprovar o conteúdo exato que está na tela. A chave nasce com o diálogo:
 * tentar de novo depois de uma queda de rede não publica duas vezes.
 */
export function HubPublishDialog({ items, onClose, onDone }: HubPublishDialogProps) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [idempotencyKey] = useState(() => crypto.randomUUID());
    const [silent, setSilent] = useState(false);
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();

    async function publish() {
        setBusy(true);
        setSent(true);
        setError(undefined);
        try {
            await api('/hub/publications', {
                method: 'POST',
                body: JSON.stringify({ idempotencyKey, items, silent }),
            });
            notify({ tone: 'success', title: t('hub.publishedToast') });
            onDone();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
            setBusy(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.actions.cancel')}
            description={t('hub.publishBody', { count: items.length })}
            footer={
                <>
                    <Button onClick={onClose} variant="secondary">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button loading={busy} onClick={() => void publish()}>
                        {t('hub.publishConfirm')}
                    </Button>
                </>
            }
            onClose={onClose}
            open
            title={t('hub.publishTitle')}
        >
            <div className="grid gap-4">
                {/* Trocar isto depois de enviar mudaria o conteúdo da mesma chave. */}
                <Checkbox
                    checked={silent}
                    disabled={sent}
                    label={t('hub.silent')}
                    onChange={(event) => setSilent(event.target.checked)}
                />
                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
            </div>
        </Modal>
    );
}
