'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import { HUB_KINDS, type HubKind, type HubPayload, type HubRecord } from '@/types/hub';
import { emptyPayload, HubForm } from './HubForm';

/** Cadastro à mão: uma ficha, data, nota curta ou notícia, sempre como rascunho. */
export function HubCreatePage() {
    const { t } = useTranslation();
    const router = useRouter();
    const { current } = useAdminStore();
    const [kind, setKind] = useState<HubKind>('PRODUCT');
    const [payload, setPayload] = useState<HubPayload>(() => emptyPayload('PRODUCT'));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const slug = current?.slug ?? null;

    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
            const created = await api<HubRecord>('/hub/records', {
                method: 'POST',
                body: JSON.stringify({ kind, payload }),
            });
            router.push(storeHref(slug, `/admin/hub/${created.id}`));
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
            setBusy(false);
        }
    }

    return (
        <form className="grid gap-6" onSubmit={(event) => void submit(event)}>
            <PageHeader
                actions={
                    <Button loading={busy} type="submit">
                        {t('hub.record.save')}
                    </Button>
                }
                backHref={storeHref(slug, '/admin/hub')}
                backLabel={t('hub.back')}
                title={t('hub.record.newTitle')}
            />
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
            <SectionCard>
                <div className="grid gap-5">
                    <Select
                        label={t('hub.record.kind')}
                        onChange={(event) => {
                            const next = event.target.value as HubKind;
                            setKind(next);
                            setPayload(emptyPayload(next));
                        }}
                        options={HUB_KINDS.map((value) => ({ value, label: t(`hub.kinds.${value}`) }))}
                        value={kind}
                    />
                    <HubForm key={kind} kind={kind} onChange={setPayload} value={payload} />
                </div>
            </SectionCard>
        </form>
    );
}
