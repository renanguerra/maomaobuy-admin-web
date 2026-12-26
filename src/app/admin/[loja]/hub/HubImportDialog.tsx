'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { FolderOpen } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { StatusPill, type StatusTone } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import type { HubImportAction, HubImportResult } from '@/types/hub';
import { hubFileFromCsv } from './hub-csv';
import { readHubFolder, uploadHubPhotos, withPhotoKeys, type HubFolderFiles } from './hub-folder';
import { hubChangeValue, hubItemTitle } from './hub-labels';

/** Atributo de escolha de pasta; o React não o tipa. */
const FOLDER_INPUT_PROPS = { webkitdirectory: '' } as Record<string, string>;

const TONES: Record<HubImportAction, StatusTone> = {
    CREATE: 'success',
    UPDATE: 'info',
    NO_CHANGE: 'neutral',
    ALREADY_IMPORTED: 'neutral',
    NEEDS_DECISION: 'warning',
    SKIPPED: 'neutral',
    REJECTED: 'danger',
};

/** Prévia primeiro; gravar só cria rascunhos. */
export function HubImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (replayed: boolean) => void }) {
    const { t } = useTranslation();
    const [text, setText] = useState('');
    const [result, setResult] = useState<HubImportResult>();
    /** Índice da linha → `NEW`, `SKIP` ou o id da ficha. */
    const [decisions, setDecisions] = useState<Record<number, string>>({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const [photos, setPhotos] = useState<HubFolderFiles>(new Map());
    const folderInput = useRef<HTMLInputElement>(null);
    /** Foto → chave já enviada: tentar de novo não reenvia. */
    const photoKeys = useRef(new Map<string, string>());

    function reset(files: HubFolderFiles) {
        setPhotos(files);
        photoKeys.current.clear();
        setResult(undefined);
        setDecisions({});
        setError(undefined);
    }

    async function readFolder(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (files.length === 0) return;
        const folder = readHubFolder(files);
        reset(folder?.photos ?? new Map());
        if (folder) setText(await folder.json.text());
        else setError(t('hub.importDialog.invalidFolder'));
    }

    async function readFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        const content = await file.text();
        reset(new Map());
        if (!file.name.toLowerCase().endsWith('.csv')) return setText(content);
        // O nome do arquivo é a chave: enviar o mesmo de novo não duplica.
        const converted = hubFileFromCsv(content, file.name.slice(0, 120));
        if (converted) setText(JSON.stringify(converted, null, 2));
        else setError(t('hub.importDialog.invalidCsv'));
    }

    async function send(path: string, choices: Record<number, string>) {
        let file: unknown;
        try {
            file = JSON.parse(text);
        } catch {
            setError(t('hub.importDialog.invalidJson'));
            return;
        }
        setBusy(true);
        setError(undefined);
        try {
            if (result && path === '/hub/imports') {
                await uploadHubPhotos(
                    result.rows.flatMap((row) => row.imageFile ?? []),
                    photos,
                    photoKeys.current,
                    (name) => t('hub.importDialog.photoFailed', { name }),
                );
                file = withPhotoKeys(file, photoKeys.current);
            }
            const loaded = await api<HubImportResult>(path, {
                method: 'POST',
                body: JSON.stringify({
                    file,
                    decisions: Object.entries(choices)
                        .filter(([, choice]) => choice)
                        .map(([index, choice]) =>
                            choice === 'NEW' || choice === 'SKIP'
                                ? { index: Number(index), action: choice }
                                : { index: Number(index), action: 'USE', recordId: choice },
                        ),
                }),
            });
            if (loaded.committed) onDone(loaded.replayed);
            else setResult(loaded);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
        } finally {
            setBusy(false);
        }
    }

    const missing = (name: string | null) => name !== null && !photos.has(name);
    const pending = result?.rows.some((row) => row.action === 'NEEDS_DECISION' || missing(row.imageFile));

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={t('hub.importDialog.description')}
            footer={
                <>
                    <Button
                        disabled={!text.trim()}
                        loading={busy && !result}
                        onClick={() => void send('/hub/imports/preview', decisions)}
                        variant={result ? 'secondary' : 'primary'}
                    >
                        {t('hub.importDialog.preview')}
                    </Button>
                    {result && (
                        <Button disabled={pending} loading={busy} onClick={() => void send('/hub/imports', decisions)}>
                            {t('hub.importDialog.commit')}
                        </Button>
                    )}
                </>
            }
            onClose={onClose}
            open
            size="large"
            title={t('hub.importDialog.title')}
        >
            <div className="grid gap-4">
                <Input
                    accept=".json,.csv,application/json,text/csv"
                    label={t('hub.importDialog.file')}
                    onChange={(event) => void readFile(event)}
                    type="file"
                />
                <div className="flex flex-wrap items-center gap-3">
                    <input
                        {...FOLDER_INPUT_PROPS}
                        aria-label={t('hub.importDialog.folder')}
                        className="sr-only"
                        multiple
                        onChange={(event) => void readFolder(event)}
                        ref={folderInput}
                        tabIndex={-1}
                        type="file"
                    />
                    <Button
                        leadingIcon={<FolderOpen aria-hidden="true" className="h-4 w-4" />}
                        onClick={() => folderInput.current?.click()}
                        type="button"
                        variant="secondary"
                    >
                        {t('hub.importDialog.folder')}
                    </Button>
                    <span className="text-xs text-muted dark:text-night-muted">{t('hub.importDialog.folderHint')}</span>
                </div>
                <Textarea
                    className="font-mono text-xs"
                    label={t('hub.importDialog.text')}
                    onChange={(event) => {
                        setText(event.target.value);
                        setResult(undefined);
                        setDecisions({});
                    }}
                    rows={result ? 4 : 10}
                    spellCheck={false}
                    value={text}
                />
                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
                <ul className="m-0 list-none divide-y divide-line p-0 dark:divide-night-line">
                    {result?.rows.map((row) => (
                        <li className="grid gap-2 py-3 text-sm" key={row.index}>
                            <div className="flex items-start justify-between gap-3">
                                <span className="min-w-0 font-semibold break-words">
                                    {row.title ?? `#${row.index + 1}`}
                                </span>
                                <StatusPill tone={TONES[row.action]}>
                                    {t(`hub.importDialog.actions.${row.action}`)}
                                </StatusPill>
                            </div>
                            {row.changes.map((change) => (
                                <div className="text-xs text-muted dark:text-night-muted" key={change.recordId}>
                                    <span className="font-semibold">
                                        {t(`hub.kinds.${change.kind}`)}: {hubItemTitle(t, { ...change, product: null })}
                                    </span>
                                    {change.fields
                                        .filter((field) => field.field !== 'evidence')
                                        .map((field) => (
                                            <span className="block" key={field.field}>
                                                {t(`hub.fields.${field.field}` as Parameters<typeof t>[0])}:{' '}
                                                {hubChangeValue(t, field, 'from')} → {hubChangeValue(t, field, 'to')}
                                            </span>
                                        ))}
                                </div>
                            ))}
                            {row.imageFile && (
                                <p
                                    className={`m-0 text-xs ${
                                        missing(row.imageFile)
                                            ? 'font-semibold text-danger dark:text-night-danger'
                                            : 'text-muted dark:text-night-muted'
                                    }`}
                                >
                                    {t(
                                        missing(row.imageFile)
                                            ? 'hub.importDialog.photoMissing'
                                            : 'hub.importDialog.photo',
                                        { name: row.imageFile },
                                    )}
                                </p>
                            )}
                            {[...row.problems, ...row.warnings].map((message) => (
                                <p className="m-0 text-xs text-muted dark:text-night-muted" key={message}>
                                    {message}
                                </p>
                            ))}
                            {(row.candidates.length > 0 || decisions[row.index]) && (
                                <Select
                                    label={t('hub.importDialog.decide')}
                                    onChange={(event) => {
                                        const next = { ...decisions, [row.index]: event.target.value };
                                        setDecisions(next);
                                        void send('/hub/imports/preview', next);
                                    }}
                                    options={[
                                        ...row.candidates.map((candidate) => ({
                                            value: candidate.recordId,
                                            label: t('hub.importDialog.decideUse', { title: candidate.title }),
                                        })),
                                        // A prévia já resolvida não repete as fichas parecidas.
                                        ...(decisions[row.index] &&
                                        !['NEW', 'SKIP'].includes(decisions[row.index]) &&
                                        row.candidates.length === 0
                                            ? [
                                                  {
                                                      value: decisions[row.index],
                                                      label: t('hub.importDialog.decideUse', {
                                                          title:
                                                              row.changes.find((change) => change.kind === 'PRODUCT')
                                                                  ?.title ?? '',
                                                      }),
                                                  },
                                              ]
                                            : []),
                                        { value: 'NEW', label: t('hub.importDialog.decideNew') },
                                        { value: 'SKIP', label: t('hub.importDialog.decideSkip') },
                                    ]}
                                    placeholderOption={t('hub.importDialog.choose')}
                                    value={decisions[row.index] ?? ''}
                                />
                            )}
                        </li>
                    ))}
                </ul>
            </div>
        </Modal>
    );
}
