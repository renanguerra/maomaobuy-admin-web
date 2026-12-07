'use client';

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { brl, type VitrineDeclarationSummary } from '@/types/carrier';

/**
 * Lista da vitrine, guardada por um minuto (o painel não recarrega ao trocar
 * de página). Salvar um produto da vitrine limpa (`forgetVitrineOptions`).
 */
const OPTIONS_TTL_MS = 60_000;
let optionsRequest: { at: number; promise: Promise<VitrineDeclarationSummary[]> } | null = null;
export function loadVitrineOptions(): Promise<VitrineDeclarationSummary[]> {
    if (!optionsRequest || Date.now() - optionsRequest.at > OPTIONS_TTL_MS) {
        const promise = api<VitrineDeclarationSummary[]>('/three-cq/vitrine-options').catch((err: unknown) => {
            optionsRequest = null;
            throw err;
        });
        optionsRequest = { at: Date.now(), promise };
    }
    return optionsRequest.promise;
}

/** Chamado ao salvar ou sincronizar um produto da vitrine. */
export function forgetVitrineOptions(): void {
    optionsRequest = null;
}

/** A declaração que o produto da vitrine leva à 3CQ, e se ela já está lá. */
export function VitrineDeclaration({ vitrine }: { vitrine: VitrineDeclarationSummary }) {
    const { t } = useTranslation();
    const tone = vitrine.synced && !vitrine.syncError ? 'success' : vitrine.syncError ? 'danger' : 'warning';
    const status = vitrine.syncError
        ? t('vitrinePicker.statusFailed')
        : vitrine.synced
          ? t('vitrinePicker.statusSynced')
          : vitrine.missing.length > 0
            ? t('vitrinePicker.statusMissing', { fields: vitrine.missing.join(', ') })
            : t('vitrinePicker.statusPending');
    return (
        <div className="grid min-w-0 gap-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
                <strong className="font-semibold">{vitrine.title}</strong>
                {vitrine.url && (
                    <a
                        aria-label={t('vitrinePicker.open')}
                        className="inline-flex items-center text-primary dark:text-night-accent"
                        href={vitrine.url}
                        rel="noopener noreferrer"
                        target="_blank"
                        title={t('vitrinePicker.open')}
                    >
                        <ExternalLink aria-hidden className="h-4 w-4" />
                    </a>
                )}
                <StatusPill tone={tone}>{status}</StatusPill>
            </div>
            <span className="text-xs text-muted dark:text-night-muted">
                {[
                    t('vitrinePicker.declared', { amount: brl(vitrine.priceBrlCents) }),
                    vitrine.hsCode ? `NCM ${vitrine.hsCode}` : null,
                    vitrine.namePt,
                    vitrine.nameZh,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
            {vitrine.syncError && (
                <p className="m-0 text-xs text-origin-700 dark:text-night-coral">{vitrine.syncError}</p>
            )}
            {(!vitrine.synced || vitrine.syncError) && (
                <p className="m-0 text-xs text-muted dark:text-night-muted">{t('vitrinePicker.fixInVitrine')}</p>
            )}
        </div>
    );
}

/**
 * Escolhe o produto da maoVitrine que declara este produto na 3CQ (vários
 * produtos podem usar o mesmo). Grava na hora e vale para os próximos envios.
 */
export function VitrinePicker({
    storeProductId,
    current,
    onSaved,
    onCancel,
}: {
    storeProductId: string;
    current: VitrineDeclarationSummary | null;
    onSaved: (vitrine: VitrineDeclarationSummary | null) => void;
    onCancel?: () => void;
}) {
    const { t } = useTranslation();
    const [options, setOptions] = useState<VitrineDeclarationSummary[]>();
    const [selected, setSelected] = useState(current?.id ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();

    useEffect(() => {
        loadVitrineOptions()
            .then(setOptions)
            .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [t]);

    async function save(vitrineProductId: string | null) {
        setBusy(true);
        setError(undefined);
        try {
            const saved = await api<VitrineDeclarationSummary | null>(`/products/${storeProductId}/vitrine`, {
                method: 'PUT',
                body: JSON.stringify({ vitrineProductId }),
            });
            onSaved(saved);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setBusy(false);
        }
    }

    const chosen = options?.find((option) => option.id === selected) ?? null;
    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap items-end gap-2">
                <Select
                    fieldClassName="min-w-[16rem] flex-1"
                    label={t('vitrinePicker.label')}
                    onChange={(event) => setSelected(event.target.value)}
                    options={(options ?? []).map((option) => ({
                        value: option.id,
                        label: `${option.title} · ${brl(option.priceBrlCents)}${option.synced ? '' : ` (${t('vitrinePicker.notSyncedShort')})`}`,
                    }))}
                    placeholderOption={options ? t('vitrinePicker.placeholder') : t('vitrinePicker.loading')}
                    value={selected}
                />
                <Button
                    disabled={busy || !selected || selected === current?.id}
                    loading={busy}
                    onClick={() => void save(selected)}
                    size="small"
                    type="button"
                >
                    {t('vitrinePicker.use')}
                </Button>
                {current && (
                    <Button disabled={busy} onClick={() => void save(null)} size="small" type="button" variant="ghost">
                        {t('vitrinePicker.remove')}
                    </Button>
                )}
                {onCancel && (
                    <Button disabled={busy} onClick={onCancel} size="small" type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                )}
            </div>
            {chosen && chosen.id !== current?.id && <VitrineDeclaration vitrine={chosen} />}
            {options?.length === 0 && (
                <p className="m-0 text-xs text-muted dark:text-night-muted">{t('vitrinePicker.empty')}</p>
            )}
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
        </div>
    );
}
