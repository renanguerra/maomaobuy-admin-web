'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/admin/Alert';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { HUB_SOURCE_TYPES, type HubSource, type HubSourceType } from '@/types/hub';

const EMPTY = { host: '', name: '', type: 'OFFICIAL' as HubSourceType, accessNote: '' };

/** Quem é oficial. Salvar um site que já está na lista corrige o cadastro dele. */
export function HubSourcesDialog({ canEdit, onClose }: { canEdit: boolean; onClose: () => void }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const [sources, setSources] = useState<HubSource[]>();
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let active = true;
        api<HubSource[]>('/hub/sources')
            .then((loaded) => active && setSources(loaded))
            .catch(() => active && setError(t('hub.loadError')));
        return () => {
            active = false;
        };
    }, [version, t]);

    async function run(action: () => Promise<unknown>) {
        setBusy(true);
        setError(undefined);
        try {
            await action();
            setVersion((value) => value + 1);
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
            return false;
        } finally {
            setBusy(false);
        }
    }

    async function save(event: FormEvent) {
        event.preventDefault();
        if (await run(() => api('/hub/sources', { method: 'PUT', body: JSON.stringify(form) }))) {
            setForm(EMPTY);
            notify({ tone: 'success', title: t('hub.sources.saved') });
        }
    }

    async function remove(source: HubSource) {
        const confirmed = await confirm({
            title: t('hub.sources.removeTitle'),
            description: t('hub.sources.removeBody'),
            confirmLabel: t('hub.sources.remove'),
            tone: 'danger',
        });
        if (confirmed) await run(() => api(`/hub/sources/${source.id}`, { method: 'DELETE' }));
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={t('hub.sources.description')}
            onClose={onClose}
            open
            size="large"
            title={t('hub.sources.title')}
        >
            <div className="grid gap-5">
                {sources?.length === 0 && (
                    <p className="m-0 text-sm text-muted dark:text-night-muted">{t('hub.sources.empty')}</p>
                )}
                <ul className="m-0 list-none divide-y divide-line p-0 dark:divide-night-line">
                    {sources?.map((source) => (
                        <li className="flex flex-wrap items-center justify-between gap-3 py-2.5" key={source.id}>
                            <span className="min-w-0 text-sm">
                                <span className="block font-semibold break-words">{source.name}</span>
                                <span className="block text-xs break-all text-muted dark:text-night-muted">
                                    {source.host}
                                    {source.accessNote && ` · ${source.accessNote}`}
                                </span>
                            </span>
                            <span className="flex items-center gap-2">
                                <StatusPill
                                    tone={
                                        source.type === 'OFFICIAL' || source.type === 'MANUFACTURER'
                                            ? 'success'
                                            : 'neutral'
                                    }
                                >
                                    {t(`hub.sources.types.${source.type}`)}
                                </StatusPill>
                                {canEdit && (
                                    <Button
                                        disabled={busy}
                                        onClick={() => void remove(source)}
                                        size="small"
                                        variant="ghost"
                                    >
                                        {t('hub.sources.remove')}
                                    </Button>
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
                {canEdit && (
                    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
                        <Input
                            hint={t('hub.sources.hostHint')}
                            label={t('hub.sources.host')}
                            onChange={(event) => setForm({ ...form, host: event.target.value })}
                            required
                            value={form.host}
                        />
                        <Input
                            label={t('hub.sources.name')}
                            maxLength={160}
                            onChange={(event) => setForm({ ...form, name: event.target.value })}
                            required
                            value={form.name}
                        />
                        <Select
                            label={t('hub.sources.type')}
                            onChange={(event) => setForm({ ...form, type: event.target.value as HubSourceType })}
                            options={HUB_SOURCE_TYPES.map((value) => ({
                                value,
                                label: t(`hub.sources.types.${value}`),
                            }))}
                            value={form.type}
                        />
                        <Input
                            label={t('hub.sources.note')}
                            maxLength={500}
                            onChange={(event) => setForm({ ...form, accessNote: event.target.value })}
                            value={form.accessNote}
                        />
                        <div className="sm:col-span-2">
                            <Button loading={busy} type="submit">
                                {t('hub.sources.save')}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </Modal>
    );
}
