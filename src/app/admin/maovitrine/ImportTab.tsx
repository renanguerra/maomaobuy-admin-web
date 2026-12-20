'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, Download, FileJson, Loader2, XCircle } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { importImageFromUrl } from './ImageLinkInput';
import { formatBrlCents, VITRINE_CATEGORIES, type VitrineProduct } from './maovitrine-types';
import { IMPORT_TEMPLATE, parseVitrineImport, type VitrineImportRow } from './vitrine-import';

/** Produtos importados ao mesmo tempo (cada um baixa as próprias fotos). */
const CONCURRENCY = 3;

type RowState =
    | { status: 'pending' }
    | { status: 'running'; step: string }
    | { status: 'done'; warning?: string }
    | { status: 'failed'; message: string };

/**
 * Lote por JSON, como na MaoMaoBuy, mas sem pasta: as fotos vêm por link.
 * Cada produto baixa as fotos (uma que falhe é pulada; nenhuma = erro) e só
 * então é criado.
 */
export function ImportTab({ onImported }: { onImported: () => void }) {
    const { t } = useTranslation();
    const fileRef = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const [rows, setRows] = useState<VitrineImportRow[]>([]);
    const [parseError, setParseError] = useState<string>();
    const [states, setStates] = useState<Record<number, RowState>>({});
    const [running, setRunning] = useState(false);

    const valid = rows.filter((row) => row.errors.length === 0);
    const finished = Object.values(states).filter((s) => s.status === 'done' || s.status === 'failed').length;

    function validate(source = text) {
        const result = parseVitrineImport(source);
        setRows(result.rows);
        setParseError(result.error);
        setStates({});
    }

    async function onFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        const content = await file.text();
        setText(content);
        validate(content);
        event.target.value = '';
    }

    function downloadTemplate() {
        const blob = new Blob([JSON.stringify(IMPORT_TEMPLATE, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'maovitrine-modelo.json';
        link.click();
        URL.revokeObjectURL(url);
    }

    async function importRow(row: VitrineImportRow) {
        const set = (state: RowState) => setStates((current) => ({ ...current, [row.index]: state }));
        const keys: string[] = [];
        let skipped = 0;
        for (const [i, url] of row.images.entries()) {
            set({ status: 'running', step: t('maoVitrine.import.downloading', { n: i + 1, total: row.images.length }) });
            try {
                keys.push((await importImageFromUrl(url)).key);
            } catch {
                skipped += 1;
            }
        }
        if (keys.length === 0) return set({ status: 'failed', message: t('maoVitrine.import.noImage') });
        set({ status: 'running', step: t('maoVitrine.import.saving') });
        try {
            const created = await api<VitrineProduct>('/vitrine/products', {
                method: 'POST',
                body: JSON.stringify({
                    title: row.title,
                    priceBrlCents: row.priceBrlCents,
                    ...row.declaration,
                    imageKey: keys[0],
                    galleryKeys: keys.slice(1),
                    category: row.category,
                    description: row.description,
                    specs: row.specs,
                }),
            });
            if (!row.isActive)
                await api(`/vitrine/products/${created.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ isActive: false }),
                });
            // O que o JSON trazia e não voltou salvo aparece na linha.
            const sent = declarationFields(row.declaration);
            const saved = declarationFields({
                declaredNamePt: created.declaration.namePt,
                declaredNameZh: created.declaration.nameZh,
                hsCode: created.declaration.hsCode,
                weightGrams: created.declaration.weightGrams,
                hasBattery: created.declaration.hasBattery,
                skuAttributes: created.declaration.skuAttributes,
            });
            const lost = sent.filter((field) => !saved.includes(field));
            const warnings = [
                skipped ? t('maoVitrine.import.skipped', { count: skipped }) : null,
                lost.length > 0
                    ? t('maoVitrine.import.declarationLost', { fields: lost.join(', ') })
                    : sent.length > 0 && created.threeCq.status === 'INCOMPLETE'
                      ? t('maoVitrine.import.declarationIncomplete', { fields: created.threeCq.missing.join(', ') })
                      : created.threeCq.status === 'FAILED'
                        ? t('maoVitrine.bulkEdit.syncFailed', { error: created.threeCq.error ?? '' })
                        : null,
            ].filter(Boolean);
            set({ status: 'done', warning: warnings.length > 0 ? warnings.join(' · ') : undefined });
        } catch (err) {
            set({ status: 'failed', message: err instanceof Error ? err.message : t('maoVitrine.saveError') });
        }
    }

    async function run() {
        setRunning(true);
        setStates(Object.fromEntries(valid.map((row) => [row.index, { status: 'pending' } as RowState])));
        const queue = [...valid];
        await Promise.all(
            Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
                for (let row = queue.shift(); row; row = queue.shift()) await importRow(row);
            }),
        );
        setRunning(false);
        onImported();
    }

    return (
        <SectionCard
            action={
                <Button onClick={downloadTemplate} type="button" variant="secondary">
                    <Download aria-hidden className="h-4 w-4" />
                    {t('maoVitrine.import.template')}
                </Button>
            }
            description={t('maoVitrine.import.description')}
            title={t('maoVitrine.tabs.import')}
        >
            <div className="grid gap-3">
                <Textarea
                    className="font-mono text-xs"
                    hint={t('maoVitrine.import.hint')}
                    label={t('maoVitrine.import.json')}
                    onChange={(e) => setText(e.target.value)}
                    placeholder='[{ "title": "…", "priceBrl": 35.9, "category": "plush", "images": ["https://…"] }]'
                    rows={10}
                    value={text}
                />
                <input accept="application/json,.json" className="sr-only" onChange={onFile} ref={fileRef} type="file" />
                <div className="flex flex-wrap gap-2">
                    <Button disabled={running} onClick={() => fileRef.current?.click()} type="button" variant="secondary">
                        <FileJson aria-hidden className="h-4 w-4" />
                        {t('maoVitrine.import.openFile')}
                    </Button>
                    <Button disabled={running || !text.trim()} onClick={() => validate()} type="button" variant="secondary">
                        {t('maoVitrine.import.validate')}
                    </Button>
                    <Button disabled={running || valid.length === 0} loading={running} onClick={() => void run()} type="button">
                        {t('maoVitrine.import.run', { count: valid.length })}
                    </Button>
                </div>
                {parseError && (
                    <Alert tone="danger">
                        <p>{parseError}</p>
                    </Alert>
                )}
                {rows.length > 0 && (
                    <p className="text-sm text-muted dark:text-night-muted">
                        {t('maoVitrine.import.summary', {
                            total: rows.length,
                            valid: valid.length,
                            invalid: rows.length - valid.length,
                        })}
                        {Object.keys(states).length > 0 &&
                            ` · ${t('maoVitrine.import.progress', { done: finished, total: Object.keys(states).length })}`}
                    </p>
                )}
                {rows.length > 0 && (
                    <ul className="m-0 grid list-none gap-2 p-0">
                        {rows.map((row) => (
                            <ImportRowItem key={row.index} row={row} state={states[row.index]} />
                        ))}
                    </ul>
                )}
            </div>
        </SectionCard>
    );
}

function ImportRowItem({ row, state }: { row: VitrineImportRow; state?: RowState }) {
    const { t } = useTranslation();
    const category = VITRINE_CATEGORIES.find((c) => c.value === row.category)?.label;
    return (
        <li className="grid gap-1 rounded-lg border border-line px-3 py-2 text-sm dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs tabular-nums text-muted">#{row.index + 1}</span>
                <strong className="min-w-0 flex-1 truncate font-semibold">{row.title || '—'}</strong>
                {row.priceBrlCents > 0 && <span className="tabular-nums">{formatBrlCents(row.priceBrlCents)}</span>}
                <span className="text-xs text-muted">
                    {category ?? t('maoVitrine.products.noCategory')} ·{' '}
                    {t('maoVitrine.products.photoCount', { count: row.images.length })}
                    {!row.isActive && ` · ${t('maoVitrine.products.inactive')}`}
                </span>
                <RowStatus row={row} state={state} />
            </div>
            {row.errors.length === 0 && (
                <p className="m-0 text-xs text-muted dark:text-night-muted">
                    {declarationFields(row.declaration).length > 0
                        ? t('maoVitrine.import.declarationRead', {
                              fields: declarationSummary(row.declaration),
                          })
                        : t('maoVitrine.import.declarationNone')}
                </p>
            )}
            {row.errors.length > 0 && <p className="text-xs text-red-600">{row.errors.join(' · ')}</p>}
            {state?.status === 'failed' && <p className="text-xs text-red-600">{state.message}</p>}
            {state?.status === 'done' && state.warning && <p className="text-xs text-amber-600">{state.warning}</p>}
        </li>
    );
}

function RowStatus({ row, state }: { row: VitrineImportRow; state?: RowState }) {
    const { t } = useTranslation();
    if (row.errors.length > 0) return <StatusPill tone="danger">{t('maoVitrine.import.invalid')}</StatusPill>;
    if (!state) return <StatusPill tone="neutral">{t('maoVitrine.import.ready')}</StatusPill>;
    if (state.status === 'pending') return <StatusPill tone="neutral">{t('maoVitrine.import.waiting')}</StatusPill>;
    if (state.status === 'running')
        return (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
                <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
                {state.step}
            </span>
        );
    if (state.status === 'done')
        return (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700">
                <CheckCircle2 aria-hidden className="h-4 w-4" />
                {t('maoVitrine.import.done')}
            </span>
        );
    return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
            <XCircle aria-hidden className="h-4 w-4" />
            {t('maoVitrine.import.failed')}
        </span>
    );
}

/** Campos da declaração preenchidos, pelos nomes do JSON. */
function declarationFields(declaration: VitrineImportRow['declaration']): string[] {
    return [
        declaration.declaredNamePt ? 'declaredNamePt' : null,
        declaration.declaredNameZh ? 'declaredNameZh' : null,
        declaration.hsCode ? 'hsCode' : null,
        declaration.weightGrams ? 'weightGrams' : null,
        declaration.hasBattery ? 'hasBattery' : null,
        declaration.skuAttributes.length > 0 ? 'skuAttributes' : null,
    ].filter((field): field is string => field !== null);
}

function declarationSummary(declaration: VitrineImportRow['declaration']): string {
    return [
        declaration.declaredNamePt,
        declaration.declaredNameZh,
        declaration.hsCode && `NCM ${declaration.hsCode}`,
        declaration.weightGrams && `${declaration.weightGrams} g`,
        declaration.hasBattery && 'bateria',
        declaration.skuAttributes.map((attribute) => `${attribute.name}: ${attribute.value}`).join(', '),
    ]
        .filter(Boolean)
        .join(' · ');
}
