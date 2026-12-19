'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, Download, FileJson, Loader2, XCircle } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { forgetVitrineOptions } from '@/components/admin/ThreeCq/VitrinePicker';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { VITRINE_CATEGORIES, type VitrineProduct, type VitrineProductsResponse } from './maovitrine-types';
import { exportVitrineRow, parseVitrineBulkEdit, type VitrineBulkEditRow } from './vitrine-bulk-edit';

/** Produtos salvos ao mesmo tempo (cada um pode chamar a 3CQ). */
const CONCURRENCY = 3;

type RowState =
    | { status: 'pending' }
    | { status: 'running' }
    | { status: 'done'; warning?: string }
    | { status: 'failed'; message: string };

function downloadJson(filename: string, data: unknown) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

/**
 * Editar em lote, como na MaoMaoBuy: exporta um filtro em JSON, a equipe
 * edita e envia de volta; cada produto vira um PATCH só com o que mudou.
 */
export function BulkEditTab({ onSaved }: { onSaved: () => void }) {
    const { t } = useTranslation();
    const fileRef = useRef<HTMLInputElement>(null);
    const [products, setProducts] = useState<VitrineProduct[]>([]);
    const [loadError, setLoadError] = useState<string>();
    const [status, setStatus] = useState('');
    const [category, setCategory] = useState('');
    const [exportEmpty, setExportEmpty] = useState(false);
    const [text, setText] = useState('');
    const [rows, setRows] = useState<VitrineBulkEditRow[]>([]);
    const [parseError, setParseError] = useState<string>();
    const [states, setStates] = useState<Record<number, RowState>>({});
    const [running, setRunning] = useState(false);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        api<VitrineProductsResponse>('/vitrine/products')
            .then((result) => setProducts(result.data))
            .catch(() => setLoadError(t('maoVitrine.loadError')));
    }, [version, t]);

    const byId = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
    const invalid = rows.filter((row) => row.errors.length > 0);
    const unchanged = rows.filter((row) => row.errors.length === 0 && Object.keys(row.body).length === 0);
    const valid = rows.filter((row) => row.errors.length === 0 && Object.keys(row.body).length > 0);
    const finished = Object.values(states).filter((s) => s.status === 'done' || s.status === 'failed').length;
    const failedRows = rows.filter((row) => states[row.index]?.status === 'failed');

    function exportFiltered() {
        const selected = products.filter(
            (product) =>
                (!status || (status === 'active') === product.isActive) &&
                (!category || (category === 'none' ? !product.category : product.category === category)),
        );
        setExportEmpty(selected.length === 0);
        if (selected.length === 0) return;
        downloadJson(`maovitrine-${new Date().toISOString().slice(0, 10)}.json`, selected.map(exportVitrineRow));
    }

    function validate(source = text) {
        const result = parseVitrineBulkEdit(source, byId);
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

    async function saveRow(row: VitrineBulkEditRow) {
        const set = (state: RowState) => setStates((current) => ({ ...current, [row.index]: state }));
        set({ status: 'running' });
        try {
            const saved = await api<VitrineProduct>(`/vitrine/products/${row.id}`, {
                method: 'PATCH',
                body: JSON.stringify(row.body),
            });
            set({
                status: 'done',
                warning:
                    saved.threeCq.status === 'FAILED'
                        ? t('maoVitrine.bulkEdit.syncFailed', { error: saved.threeCq.error ?? '' })
                        : undefined,
            });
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
                for (let row = queue.shift(); row; row = queue.shift()) await saveRow(row);
            }),
        );
        setRunning(false);
        forgetVitrineOptions();
        setVersion((value) => value + 1);
        onSaved();
    }

    return (
        <div className="grid gap-6">
            <SectionCard description={t('maoVitrine.bulkEdit.description')} title={t('maoVitrine.bulkEdit.exportTitle')}>
                {loadError && (
                    <Alert tone="danger">
                        <p>{loadError}</p>
                    </Alert>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                    <Select
                        label={t('maoVitrine.bulkEdit.status')}
                        onChange={(event) => setStatus(event.target.value)}
                        options={[
                            { value: 'active', label: t('maoVitrine.products.active') },
                            { value: 'inactive', label: t('maoVitrine.products.inactive') },
                        ]}
                        placeholderOption={t('maoVitrine.bulkEdit.statusAll')}
                        value={status}
                    />
                    <Select
                        label={t('maoVitrine.bulkEdit.category')}
                        onChange={(event) => setCategory(event.target.value)}
                        options={[
                            ...VITRINE_CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
                            { value: 'none', label: t('maoVitrine.products.noCategory') },
                        ]}
                        placeholderOption={t('maoVitrine.bulkEdit.categoryAll')}
                        value={category}
                    />
                    <div className="flex items-end">
                        <Button disabled={products.length === 0} onClick={exportFiltered} type="button" variant="secondary">
                            <Download aria-hidden className="h-4 w-4" />
                            {t('maoVitrine.bulkEdit.exportButton')}
                        </Button>
                    </div>
                </div>
                {exportEmpty && <p className="text-sm text-muted dark:text-night-muted">{t('maoVitrine.bulkEdit.exportEmpty')}</p>}
            </SectionCard>

            <SectionCard title={t('maoVitrine.bulkEdit.importTitle')}>
                <div className="grid gap-3">
                    <Textarea
                        className="font-mono text-xs"
                        hint={t('maoVitrine.bulkEdit.hint')}
                        label={t('maoVitrine.bulkEdit.json')}
                        onChange={(e) => setText(e.target.value)}
                        rows={10}
                        value={text}
                    />
                    <input accept="application/json,.json" className="sr-only" onChange={onFile} ref={fileRef} type="file" />
                    <div className="flex flex-wrap gap-2">
                        <Button disabled={running} onClick={() => fileRef.current?.click()} type="button" variant="secondary">
                            <FileJson aria-hidden className="h-4 w-4" />
                            {t('maoVitrine.bulkEdit.openFile')}
                        </Button>
                        <Button disabled={running || !text.trim()} onClick={() => validate()} type="button" variant="secondary">
                            {t('maoVitrine.bulkEdit.validate')}
                        </Button>
                        <Button disabled={running || valid.length === 0} loading={running} onClick={() => void run()} type="button">
                            {t('maoVitrine.bulkEdit.run', { count: valid.length })}
                        </Button>
                        {failedRows.length > 0 && !running && (
                            <Button
                                onClick={() => downloadJson('maovitrine-com-falha.json', failedRows.map((row) => row.raw))}
                                type="button"
                                variant="ghost"
                            >
                                <Download aria-hidden className="h-4 w-4" />
                                {t('maoVitrine.bulkEdit.downloadFailed')}
                            </Button>
                        )}
                    </div>
                    {parseError && (
                        <Alert tone="danger">
                            <p>{parseError}</p>
                        </Alert>
                    )}
                    {rows.length > 0 && (
                        <p className="text-sm text-muted dark:text-night-muted">
                            {t('maoVitrine.bulkEdit.summary', {
                                total: rows.length,
                                valid: valid.length,
                                invalid: invalid.length,
                                unchanged: unchanged.length,
                            })}
                            {Object.keys(states).length > 0 &&
                                ` · ${t('maoVitrine.bulkEdit.progress', { done: finished, total: Object.keys(states).length })}`}
                        </p>
                    )}
                    {rows.length > 0 && (
                        <ul className="m-0 grid list-none gap-2 p-0">
                            {rows.map((row) => (
                                <BulkRowItem key={row.index} row={row} state={states[row.index]} />
                            ))}
                        </ul>
                    )}
                </div>
            </SectionCard>
        </div>
    );
}

function BulkRowItem({ row, state }: { row: VitrineBulkEditRow; state?: RowState }) {
    const { t } = useTranslation();
    const fields = Object.keys(row.body);
    return (
        <li className="grid gap-1 rounded-lg border border-line px-3 py-2 text-sm dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs tabular-nums text-muted">#{row.index + 1}</span>
                <strong className="min-w-0 flex-1 truncate font-semibold">{row.label}</strong>
                {fields.length > 0 && row.errors.length === 0 && (
                    <span className="text-xs text-muted">{t('maoVitrine.bulkEdit.changes', { fields: fields.join(', ') })}</span>
                )}
                <RowStatus row={row} state={state} />
            </div>
            {row.errors.length > 0 && <p className="text-xs text-red-600">{row.errors.join(' · ')}</p>}
            {state?.status === 'failed' && <p className="text-xs text-red-600">{state.message}</p>}
            {state?.status === 'done' && state.warning && <p className="text-xs text-amber-600">{state.warning}</p>}
        </li>
    );
}

function RowStatus({ row, state }: { row: VitrineBulkEditRow; state?: RowState }) {
    const { t } = useTranslation();
    if (row.errors.length > 0) return <StatusPill tone="danger">{t('maoVitrine.bulkEdit.invalid')}</StatusPill>;
    if (Object.keys(row.body).length === 0)
        return <StatusPill tone="neutral">{t('maoVitrine.bulkEdit.unchanged')}</StatusPill>;
    if (!state) return <StatusPill tone="neutral">{t('maoVitrine.bulkEdit.ready')}</StatusPill>;
    if (state.status === 'pending') return <StatusPill tone="neutral">{t('maoVitrine.bulkEdit.waiting')}</StatusPill>;
    if (state.status === 'running')
        return (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
                <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
                {t('maoVitrine.bulkEdit.saving')}
            </span>
        );
    if (state.status === 'done')
        return (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700">
                <CheckCircle2 aria-hidden className="h-4 w-4" />
                {t('maoVitrine.bulkEdit.done')}
            </span>
        );
    return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
            <XCircle aria-hidden className="h-4 w-4" />
            {t('maoVitrine.bulkEdit.failed')}
        </span>
    );
}
