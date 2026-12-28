'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileJson, FolderOpen, Upload, XCircle } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { publishedTone, StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminCategory, AdminProduct, Page } from '@/types/api';
import { money } from '@/types/api';
import { FOLDER_INPUT_PROPS, readBulkFolder, type BulkLocalFiles } from '../bulk-folder';
import { MAX_PRODUCT_MEDIA, replaceProductCover } from '../product-cover';
import { ProductMediaUploadError, uploadProductMediaFile } from '../upload-product-media';
import { parseBulkEditDocument, type BulkEditProductBody, type BulkEditRow } from './bulk-product-editor-parser';

const EXPORT_PAGE_LIMIT = 100;
const STATUS_OPTIONS = ['published', 'draft'] as const;

/** Produtos com a capa sendo trocada ao mesmo tempo (cada um são quatro chamadas; o painel tem limite por minuto). */
const COVER_CONCURRENCY = 2;

type RowOutcome =
    | { status: 'pending' }
    | { status: 'success'; steps: string[]; coverSent?: boolean }
    /** `coverSent`: a foto nova já está (ou pode estar) na galeria; reenviar o item a duplicaria. */
    | { status: 'partial'; steps: string[]; message: string; coverSent?: boolean }
    | { status: 'error'; message: string };

function downloadJson(filename: string, data: unknown) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

/** O item já mandou a capa: fica fora de um novo "Aplicar" e do arquivo de falhas. */
function coverAlreadySent(outcome: RowOutcome | undefined): boolean {
    return outcome !== undefined && 'coverSent' in outcome && outcome.coverSent === true;
}

/** Miniatura do arquivo local; a URL temporária é liberada ao desmontar. */
function CoverThumbnail({ file }: { file: File }) {
    const imageRef = useRef<HTMLImageElement>(null);
    useEffect(() => {
        const url = URL.createObjectURL(file);
        if (imageRef.current) imageRef.current.src = url;
        return () => URL.revokeObjectURL(url);
    }, [file]);
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            alt=""
            className="h-12 w-12 shrink-0 rounded border border-line object-cover dark:border-night-line"
            ref={imageRef}
        />
    );
}

function exportRow(product: AdminProduct) {
    const categories = product.categories.map((category) => {
        const subcategorySlugs = product.subcategories
            .filter((subcategory) => subcategory.categoryId === category.id)
            .map((subcategory) => subcategory.slug);
        return subcategorySlugs.length > 0 ? { slug: category.slug, subcategories: subcategorySlugs } : category.slug;
    });

    return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        sourceAmountMinor: product.sourceAmountMinor,
        costAmountMinor: product.costAmountMinor,
        sku: product.sku ?? null,
        minMarginBp: product.minMarginBp ?? null,
        stock: product.stock,
        weightGrams: product.weightGrams ?? undefined,
        lengthMm: product.lengthMm ?? undefined,
        widthMm: product.widthMm ?? undefined,
        heightMm: product.heightMm ?? undefined,
        customsNameEn: product.customsNameEn ?? null,
        customsNameZh: product.customsNameZh ?? null,
        hsCode: product.hsCode ?? null,
        customsBrand: product.customsBrand ?? null,
        customsMaterial: product.customsMaterial ?? null,
        customsPurpose: product.customsPurpose ?? null,
        customsElectricMagnetic: product.customsElectricMagnetic ?? null,
        isPublished: product.isPublished,
        isChinaExclusive: product.isChinaExclusive,
        isPreSale: product.isPreSale,
        releaseDate: product.releaseDate ?? undefined,
        depositBasisPoints: product.depositBasisPoints ?? null,
        maxUnitsPerCustomer: product.maxUnitsPerCustomer ?? null,
        isOnDemand: product.isOnDemand,
        onDemandLeadDays: product.onDemandLeadDays ?? undefined,
        salesChannel: product.salesChannel,
        wholesaleAmountMinor: product.wholesaleAmountMinor ?? undefined,
        wholesaleMinQuantity: product.wholesaleMinQuantity ?? undefined,
        unitsPerPackage: product.unitsPerPackage ?? undefined,
        categories,
        vitrineProductId: product.vitrineProductId ?? null,
        variants: product.variants.map((variant) => ({
            externalId: variant.externalId,
            label: variant.label,
            amountAdjustmentMinor: variant.amountAdjustmentMinor,
            isAvailable: variant.isAvailable,
        })),
    };
}

/**
 * Editor em lote de produtos: exporta um filtro para JSON e aceita o mesmo
 * arquivo de volta, editado, para aplicar via `PATCH /products/:id` — o mesmo
 * corpo que o formulário de edição já envia (`toProductPayload`). Variações
 * usam suas próprias rotas (criar/editar/remover), então cada uma é
 * comparada contra o produto retornado pelo PATCH para só mexer no que
 * mudou.
 *
 * Também aceita uma pasta, como a importação: `coverImage` cita um arquivo
 * dela para virar a capa. Item só com `id`, `slug`, `name` e `coverImage` não
 * recebe PATCH. As capas são a última etapa e nenhuma mídia é apagada.
 */
export function ProductsBulkEditorPage() {
    const { t } = useTranslation();

    const [categories, setCategories] = useState<AdminCategory[]>([]);
    const [categoriesState, setCategoriesState] = useState<'loading' | 'ready' | 'error'>('loading');

    const [exportStatus, setExportStatus] = useState('');
    const [exportCategory, setExportCategory] = useState('');
    const [exportSubcategory, setExportSubcategory] = useState('');
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState<string>();

    const [jsonText, setJsonText] = useState('');
    const [rows, setRows] = useState<BulkEditRow[]>();
    const [parseError, setParseError] = useState<string>();
    const [outcomes, setOutcomes] = useState<Record<number, RowOutcome>>({});
    const [applying, setApplying] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const folderInputRef = useRef<HTMLInputElement>(null);
    const [localFiles, setLocalFiles] = useState<BulkLocalFiles>();
    const [folderInfo, setFolderInfo] = useState<{ name: string; json: string; images: number }>();

    useEffect(() => {
        api<AdminCategory[]>('/categories')
            .then((loaded) => {
                setCategories(loaded);
                setCategoriesState('ready');
            })
            .catch(() => setCategoriesState('error'));
    }, []);

    const exportSubcategoryOptions = useMemo(
        () => categories.find((category) => category.id === exportCategory)?.subcategories ?? [],
        [categories, exportCategory],
    );

    async function handleExport() {
        setExporting(true);
        setExportError(undefined);
        try {
            const collected: AdminProduct[] = [];
            let page = 1;
            for (;;) {
                const query = new URLSearchParams({
                    page: String(page),
                    limit: String(EXPORT_PAGE_LIMIT),
                    kind: 'STORE',
                });
                if (exportStatus) query.set('status', exportStatus);
                if (exportCategory) query.set('categoryId', exportCategory);
                if (exportSubcategory) query.set('subcategoryId', exportSubcategory);
                const result = await api<Page<AdminProduct>>(`/products?${query.toString()}`);
                collected.push(...result.data);
                if (result.data.length === 0 || collected.length >= result.total) break;
                page += 1;
            }
            downloadJson(`produtos-${new Date().toISOString().slice(0, 10)}.json`, collected.map(exportRow));
        } catch (err) {
            setExportError(err instanceof ApiError ? err.message : t('products.bulkEditor.exportSection.error'));
        } finally {
            setExporting(false);
        }
    }

    function handleParse(text = jsonText, files = localFiles) {
        setOutcomes({});
        try {
            const parsed = parseBulkEditDocument(text, categories, files);
            setRows(parsed);
            setParseError(undefined);
        } catch (err) {
            setRows(undefined);
            const key = err instanceof Error ? err.message : '';
            setParseError(
                key === 'invalidJson' || key === 'notArray'
                    ? t(`products.bulkEditor.${key}`)
                    : t('products.bulkEditor.invalidJson'),
            );
        }
    }

    function handleFile(file: File) {
        setLocalFiles(undefined);
        setFolderInfo(undefined);
        const reader = new FileReader();
        reader.onload = () => setJsonText(String(reader.result ?? ''));
        reader.onerror = () => setParseError(t('products.bulkEditor.fileReadError'));
        reader.readAsText(file);
    }

    async function handleFolder(fileList: FileList) {
        const all = Array.from(fileList);
        if (all.length === 0) return;
        const folder = readBulkFolder(all);
        if (!folder.ok) {
            setParseError(t(`products.bulkImport.${folder.reason}`));
            return;
        }
        try {
            const text = await folder.json.text();
            setJsonText(text);
            setLocalFiles(folder.files);
            setFolderInfo(folder.info);
            if (categoriesState === 'ready') handleParse(text, folder.files);
        } catch {
            setParseError(t('products.bulkEditor.fileReadError'));
        }
    }

    function errorReason(err: unknown): string {
        if (err instanceof ProductMediaUploadError) return t(`products.media.${err.reason}`, { name: err.fileName });
        return err instanceof ApiError ? err.message : t('common.errors.generic');
    }

    /** Troca a capa e devolve o resultado final do item, somado às etapas já feitas. */
    async function applyCover(productId: string, file: File, steps: string[]): Promise<RowOutcome> {
        const result = await replaceProductCover(file, {
            loadMedia: async () => (await api<AdminProduct>(`/products/${productId}`)).media,
            upload: (cover, sortOrder) => uploadProductMediaFile(productId, cover, sortOrder),
            reorder: (mediaIds) =>
                api(`/products/${productId}/media/order`, { method: 'PUT', body: JSON.stringify({ mediaIds }) }),
        });
        switch (result.status) {
            case 'done':
                return { status: 'success', steps: [...steps, t('products.bulkEditor.steps.cover')], coverSent: true };
            case 'reorderFailed':
            case 'uncertain':
                return {
                    status: 'partial',
                    steps,
                    message: t(`products.bulkEditor.coverResult.${result.status}`, {
                        reason: errorReason(result.error),
                    }),
                    coverSent: true,
                };
            default: {
                const message =
                    result.status === 'galleryFull'
                        ? t('products.bulkEditor.coverResult.galleryFull', { max: MAX_PRODUCT_MEDIA })
                        : t('products.bulkEditor.coverResult.failed', { reason: errorReason(result.error) });
                return steps.length > 0 ? { status: 'partial', steps, message } : { status: 'error', message };
            }
        }
    }

    async function applyRowEdit(
        edit: BulkEditProductBody,
    ): Promise<{ steps: string[]; failedMessage?: string; vitrineChange?: string | null }> {
        let current: AdminProduct;
        try {
            current = await api<AdminProduct>(`/products/${edit.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    name: edit.name,
                    slug: edit.slug,
                    description: edit.description,
                    sourceAmountMinor: edit.sourceAmountMinor,
                    costAmountMinor: edit.costAmountMinor,
                    sku: edit.sku,
                    minMarginBp: edit.minMarginBp,
                    stock: edit.stock,
                    weightGrams: edit.weightGrams,
                    lengthMm: edit.lengthMm,
                    widthMm: edit.widthMm,
                    heightMm: edit.heightMm,
                    customsNameEn: edit.customsNameEn,
                    customsNameZh: edit.customsNameZh,
                    hsCode: edit.hsCode,
                    customsBrand: edit.customsBrand,
                    customsMaterial: edit.customsMaterial,
                    customsPurpose: edit.customsPurpose,
                    customsElectricMagnetic: edit.customsElectricMagnetic,
                    isPublished: edit.isPublished,
                    isChinaExclusive: edit.isChinaExclusive,
                    isPreSale: edit.isPreSale,
                    releaseDate: edit.releaseDate,
                    depositBasisPoints: edit.depositBasisPoints,
                    maxUnitsPerCustomer: edit.maxUnitsPerCustomer,
                    isOnDemand: edit.isOnDemand,
                    onDemandLeadDays: edit.isOnDemand ? edit.onDemandLeadDays : undefined,
                    salesChannel: edit.salesChannel,
                    wholesaleAmountMinor: edit.wholesaleAmountMinor,
                    wholesaleMinQuantity: edit.wholesaleMinQuantity,
                    unitsPerPackage: edit.unitsPerPackage,
                    categoryIds: edit.categoryIds ?? [],
                    subcategoryIds: edit.subcategoryIds ?? [],
                }),
            });
        } catch (err) {
            return { steps: [], failedMessage: err instanceof ApiError ? err.message : t('common.errors.generic') };
        }

        const steps = [t('products.bulkEditor.steps.fields')];
        // O produto da maoVitrine vai depois, agrupado (uma chamada por vitrine).
        const vitrineChange =
            edit.vitrineProductId !== undefined && edit.vitrineProductId !== (current.vitrineProductId ?? null)
                ? edit.vitrineProductId
                : undefined;
        if (!edit.variants) return { steps, vitrineChange };

        const currentByExternalId = new Map(current.variants.map((variant) => [variant.externalId, variant]));

        for (const variantEdit of edit.variants) {
            const existing = currentByExternalId.get(variantEdit.externalId);
            try {
                if (variantEdit.remove) {
                    if (!existing) continue;
                    await api(`/products/${edit.id}/variants/${existing.id}`, { method: 'DELETE' });
                    steps.push(t('products.bulkEditor.steps.variantRemoved', { externalId: variantEdit.externalId }));
                    continue;
                }
                if (!existing) {
                    await api(`/products/${edit.id}/variants`, {
                        method: 'POST',
                        body: JSON.stringify({
                            externalId: variantEdit.externalId,
                            label: variantEdit.label,
                            amountAdjustmentMinor: variantEdit.amountAdjustmentMinor,
                            isAvailable: variantEdit.isAvailable,
                        }),
                    });
                    steps.push(t('products.bulkEditor.steps.variantCreated', { externalId: variantEdit.externalId }));
                    continue;
                }
                const changed =
                    existing.label !== variantEdit.label ||
                    existing.amountAdjustmentMinor !== variantEdit.amountAdjustmentMinor ||
                    existing.isAvailable !== variantEdit.isAvailable;
                if (!changed) continue;
                await api(`/products/${edit.id}/variants/${existing.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                        label: variantEdit.label,
                        amountAdjustmentMinor: variantEdit.amountAdjustmentMinor,
                        isAvailable: variantEdit.isAvailable,
                    }),
                });
                steps.push(t('products.bulkEditor.steps.variantUpdated', { externalId: variantEdit.externalId }));
            } catch (err) {
                return {
                    steps,
                    failedMessage: err instanceof ApiError ? err.message : t('common.errors.generic'),
                };
            }
        }

        return { steps, vitrineChange };
    }

    /** Produto da maoVitrine em lote: uma chamada por vitrine escolhida. Atualiza `results` no lugar. */
    async function applyVitrineChanges(
        changes: Map<number, { id: string; vitrineProductId: string | null }>,
        results: Map<number, RowOutcome>,
    ) {
        const groups = new Map<string, { indexes: number[]; ids: string[] }>();
        for (const [index, change] of changes) {
            const key = change.vitrineProductId ?? '';
            const group = groups.get(key) ?? { indexes: [], ids: [] };
            group.indexes.push(index);
            group.ids.push(change.id);
            groups.set(key, group);
        }
        for (const [key, group] of groups) {
            for (let start = 0; start < group.ids.length; start += 200) {
                const ids = group.ids.slice(start, start + 200);
                const indexes = group.indexes.slice(start, start + 200);
                let failure: string | undefined;
                try {
                    await api('/products/bulk/vitrine', {
                        method: 'POST',
                        body: JSON.stringify({ ids, vitrineProductId: key || null }),
                    });
                } catch (err) {
                    failure = err instanceof ApiError ? err.message : t('common.errors.generic');
                }
                for (const index of indexes) {
                    const outcome = results.get(index);
                    if (outcome?.status !== 'success') continue;
                    results.set(
                        index,
                        failure
                            ? { status: 'partial', steps: outcome.steps, message: failure }
                            : { ...outcome, steps: [...outcome.steps, t('products.bulkEditor.steps.vitrine')] },
                    );
                }
            }
        }
    }

    async function handleApply() {
        if (!rows) return;
        const targets = rows.flatMap((row) =>
            row.result.ok && !coverAlreadySent(outcomes[row.index]) ? [{ index: row.index, ...row.result }] : [],
        );
        const show = (index: number, outcome: RowOutcome) =>
            setOutcomes((current) => ({ ...current, [index]: outcome }));
        setApplying(true);
        setOutcomes((current) => ({
            ...current,
            ...Object.fromEntries(targets.map((target) => [target.index, { status: 'pending' as const }])),
        }));

        // Quem ainda espera a vitrine ou a capa continua "Aplicando" até o fim.
        const results = new Map<number, RowOutcome>();
        const vitrineChanges = new Map<number, { id: string; vitrineProductId: string | null }>();
        for (const { index, edit, cover } of targets) {
            if (!edit) {
                results.set(index, { status: 'success', steps: [] });
                continue;
            }
            const { steps, failedMessage, vitrineChange } = await applyRowEdit(edit);
            if (vitrineChange !== undefined && failedMessage === undefined)
                vitrineChanges.set(index, { id: edit.id, vitrineProductId: vitrineChange });
            const outcome: RowOutcome =
                failedMessage !== undefined
                    ? steps.length > 0
                        ? { status: 'partial', steps, message: failedMessage }
                        : { status: 'error', message: failedMessage }
                    : { status: 'success', steps };
            results.set(index, outcome);
            if (outcome.status !== 'success' || (!cover && !vitrineChanges.has(index))) show(index, outcome);
        }
        if (vitrineChanges.size > 0) await applyVitrineChanges(vitrineChanges, results);

        // A capa vem por último e só em item sem falha: assim o que vai para o
        // arquivo de falhas pode ser reenviado sem subir a mesma foto de novo.
        const queue: { index: number; id: string; file: File; steps: string[] }[] = [];
        for (const { index, id, cover } of targets) {
            const outcome = results.get(index);
            if (!outcome) continue;
            if (cover && outcome.status === 'success')
                queue.push({ index, id, file: cover.file, steps: outcome.steps });
            else if (cover && outcome.status === 'partial')
                show(index, {
                    ...outcome,
                    message: `${outcome.message} ${t('products.bulkEditor.coverResult.skipped')}`,
                });
            else show(index, outcome);
        }
        const worker = async () => {
            for (let next = queue.shift(); next; next = queue.shift())
                show(next.index, await applyCover(next.id, next.file, next.steps));
        };
        await Promise.all(Array.from({ length: Math.min(COVER_CONCURRENCY, queue.length) }, worker));

        setApplying(false);
    }

    function downloadFailedItems() {
        if (!rows) return;
        const failedRaw = rows
            .filter(
                (row) =>
                    !row.result.ok ||
                    outcomes[row.index]?.status === 'error' ||
                    (outcomes[row.index]?.status === 'partial' && !coverAlreadySent(outcomes[row.index])),
            )
            .map((row) => row.raw);
        downloadJson('produtos-com-falha.json', failedRaw);
    }

    const validCount =
        rows?.filter((row) => row.result.ok && (applying || !coverAlreadySent(outcomes[row.index]))).length ?? 0;
    const summary = useMemo(() => {
        const values = Object.values(outcomes);
        if (values.length === 0) return undefined;
        const pendingCount = values.filter((item) => item.status === 'pending').length;
        if (pendingCount > 0) return undefined;
        const success = values.filter((item) => item.status === 'success').length;
        const failed = values.filter((item) => item.status === 'error' || item.status === 'partial').length;
        return { success, failed, total: rows?.length ?? values.length };
    }, [outcomes, rows]);

    const hasFailures =
        Object.values(outcomes).some(
            (item) => item.status === 'error' || (item.status === 'partial' && !coverAlreadySent(item)),
        ) ||
        (rows?.some((row) => !row.result.ok) ?? false);

    const columns: DataTableColumn<BulkEditRow>[] = [
        {
            key: 'item',
            header: t('products.bulkEditor.columns.item'),
            cell: (row) => (
                <span className="flex items-center gap-3">
                    {row.result.ok && row.result.cover && <CoverThumbnail file={row.result.cover.file} />}
                    <span className="font-semibold text-ink dark:text-night-text">{row.label}</span>
                </span>
            ),
        },
        {
            key: 'price',
            header: t('products.bulkEditor.columns.price'),
            numeric: true,
            hideBelow: 'md',
            cell: (row) =>
                row.result.ok && row.result.edit ? money(row.result.edit.sourceAmountMinor, 'CNY') : t('common.dash'),
        },
        {
            key: 'stock',
            header: t('products.bulkEditor.columns.stock'),
            numeric: true,
            hideBelow: 'lg',
            cell: (row) => (row.result.ok && row.result.edit ? row.result.edit.stock : t('common.dash')),
        },
        {
            key: 'published',
            header: t('products.bulkEditor.columns.published'),
            hideBelow: 'lg',
            cell: (row) =>
                row.result.ok && row.result.edit ? (
                    <StatusPill tone={publishedTone(row.result.edit.isPublished)}>
                        {row.result.edit.isPublished
                            ? t('products.list.statusPublished')
                            : t('products.list.statusDraft')}
                    </StatusPill>
                ) : (
                    t('common.dash')
                ),
        },
        {
            key: 'status',
            header: t('products.bulkEditor.columns.status'),
            cell: (row) => {
                const outcome = outcomes[row.index];
                if (!row.result.ok)
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="danger">{t('products.bulkEditor.failedStatus')}</StatusPill>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {'coverError' in row.result
                                    ? t(`products.bulkEditor.coverErrors.${row.result.coverError}`, {
                                          path: row.result.path,
                                      })
                                    : row.result.error}
                            </span>
                        </span>
                    );
                if (!outcome)
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="neutral">{t('products.bulkEditor.validRow')}</StatusPill>
                            {row.result.cover && (
                                <span className="text-xs text-muted dark:text-night-muted">
                                    {t(
                                        row.result.edit
                                            ? 'products.bulkEditor.coverNote'
                                            : 'products.bulkEditor.coverOnlyNote',
                                    )}
                                </span>
                            )}
                        </span>
                    );
                if (outcome.status === 'pending')
                    return <StatusPill tone="info">{t('products.bulkEditor.pendingStatus')}</StatusPill>;
                if (outcome.status === 'success')
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="success">{t('products.bulkEditor.appliedStatus')}</StatusPill>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {outcome.steps.join(' · ')}
                            </span>
                        </span>
                    );
                if (outcome.status === 'partial')
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="warning">{t('products.bulkEditor.partialStatus')}</StatusPill>
                            {outcome.steps.length > 0 && (
                                <span className="text-xs text-muted dark:text-night-muted">
                                    {outcome.steps.join(' · ')}
                                </span>
                            )}
                            <span className="text-xs text-muted dark:text-night-muted">{outcome.message}</span>
                        </span>
                    );
                return (
                    <span className="grid gap-1">
                        <StatusPill tone="danger">{t('products.bulkEditor.failedStatus')}</StatusPill>
                        <span className="text-xs text-muted dark:text-night-muted">{outcome.message}</span>
                    </span>
                );
            },
        },
    ];

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref="/admin/produtos"
                backLabel={t('products.bulkEditor.backLink')}
                description={t('products.bulkEditor.description')}
                title={t('products.bulkEditor.title')}
            />

            <SectionCard title={t('products.bulkEditor.exportSection.title')}>
                <div className="grid gap-4">
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Select
                            label={t('products.bulkEditor.exportSection.statusLabel')}
                            onChange={(event) => setExportStatus(event.target.value)}
                            placeholderOption={t('products.bulkEditor.exportSection.statusAll')}
                            value={exportStatus}
                            options={STATUS_OPTIONS.map((value) => ({
                                value,
                                label:
                                    value === 'published'
                                        ? t('products.list.statusPublished')
                                        : t('products.list.statusDraft'),
                            }))}
                        />
                        <Select
                            label={t('products.list.categoryLabel')}
                            onChange={(event) => {
                                setExportCategory(event.target.value);
                                setExportSubcategory('');
                            }}
                            placeholderOption={t('products.list.categoryAll')}
                            value={exportCategory}
                            options={categories.map((category) => ({ value: category.id, label: category.name }))}
                        />
                        <Select
                            disabled={exportSubcategoryOptions.length === 0}
                            label={t('products.list.subcategoryLabel')}
                            onChange={(event) => setExportSubcategory(event.target.value)}
                            placeholderOption={t('products.list.categoryAll')}
                            value={exportSubcategory}
                            options={exportSubcategoryOptions.map((subcategory) => ({
                                value: subcategory.id,
                                label: subcategory.name,
                            }))}
                        />
                    </div>

                    {exportError && (
                        <Alert tone="danger">
                            <p>{exportError}</p>
                        </Alert>
                    )}

                    <div>
                        <Button
                            leadingIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                            loading={exporting}
                            onClick={handleExport}
                            type="button"
                        >
                            {exporting
                                ? t('products.bulkEditor.exportSection.exportingButton')
                                : t('products.bulkEditor.exportSection.exportButton')}
                        </Button>
                    </div>
                </div>
            </SectionCard>

            <Alert title={t('products.bulkEditor.schemaHelp.title')}>
                <p>{t('products.bulkEditor.schemaHelp.description')}</p>
            </Alert>

            <SectionCard
                title={t('products.bulkEditor.textareaLabel')}
                action={
                    <>
                        <input
                            accept="application/json"
                            className="sr-only"
                            onChange={(event) => {
                                const file = event.target.files?.[0];
                                if (file) handleFile(file);
                                event.target.value = '';
                            }}
                            ref={fileInputRef}
                            type="file"
                        />
                        <input
                            {...FOLDER_INPUT_PROPS}
                            className="sr-only"
                            multiple
                            onChange={(event) => {
                                const files = event.target.files;
                                if (files) void handleFolder(files);
                                event.target.value = '';
                            }}
                            ref={folderInputRef}
                            type="file"
                        />
                        <Button
                            disabled={applying}
                            leadingIcon={<FolderOpen className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => folderInputRef.current?.click()}
                            size="small"
                            type="button"
                            variant="secondary"
                        >
                            {t('products.bulkImport.uploadFolderButton')}
                        </Button>
                        <Button
                            leadingIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => fileInputRef.current?.click()}
                            size="small"
                            type="button"
                            variant="secondary"
                        >
                            {t('products.bulkEditor.uploadButton')}
                        </Button>
                    </>
                }
            >
                <div className="grid gap-4">
                    <Textarea
                        className="min-h-64 font-mono text-xs"
                        hideLabel
                        label={t('products.bulkEditor.textareaLabel')}
                        onChange={(event) => setJsonText(event.target.value)}
                        placeholder={t('products.bulkEditor.textareaPlaceholder')}
                        rows={14}
                        value={jsonText}
                    />

                    {folderInfo && (
                        <p className="text-sm text-muted dark:text-night-muted">
                            {t('products.bulkImport.folderLoaded', folderInfo)}
                        </p>
                    )}

                    {categoriesState === 'error' && (
                        <Alert tone="danger">
                            <p>{t('products.bulkEditor.categoriesLoadError')}</p>
                        </Alert>
                    )}

                    {parseError && (
                        <Alert tone="danger">
                            <p>{parseError}</p>
                        </Alert>
                    )}

                    <div className="flex justify-end">
                        <Button
                            disabled={jsonText.trim().length === 0 || categoriesState !== 'ready' || applying}
                            leadingIcon={<FileJson className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => handleParse()}
                            type="button"
                        >
                            {t('products.bulkEditor.parseButton')}
                        </Button>
                    </div>
                </div>
            </SectionCard>

            {rows && (
                <SectionCard
                    flush
                    title={t('products.bulkEditor.previewTitle')}
                    action={
                        <>
                            {hasFailures && (
                                <Button
                                    leadingIcon={<XCircle className="h-4 w-4" aria-hidden="true" />}
                                    onClick={downloadFailedItems}
                                    size="small"
                                    type="button"
                                    variant="ghost"
                                >
                                    {t('products.bulkEditor.downloadFailedButton')}
                                </Button>
                            )}
                            <Button
                                disabled={validCount === 0}
                                leadingIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                                loading={applying}
                                onClick={handleApply}
                                size="small"
                                type="button"
                            >
                                {applying
                                    ? t('products.bulkEditor.applyingButton')
                                    : t('products.bulkEditor.applyButton', { count: validCount })}
                            </Button>
                        </>
                    }
                >
                    {summary && (
                        <div className="border-b border-line p-4 dark:border-night-line">
                            <Alert tone={summary.failed > 0 ? 'warning' : 'success'}>
                                <p>
                                    {t('products.bulkEditor.summary', {
                                        success: summary.success,
                                        failed: summary.failed,
                                        total: summary.total,
                                    })}
                                </p>
                            </Alert>
                        </div>
                    )}
                    <DataTable
                        caption={t('products.bulkEditor.previewCaption')}
                        columns={columns}
                        loadingLabel=""
                        minWidth="56rem"
                        rowKey={(row) => String(row.index)}
                        rows={rows}
                        empty={
                            <Alert tone="warning">
                                <p>{t('products.bulkEditor.noValidRows')}</p>
                            </Alert>
                        }
                    />
                </SectionCard>
            )}
        </div>
    );
}
