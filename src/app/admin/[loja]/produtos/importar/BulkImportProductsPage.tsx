'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Download, FileJson, FolderOpen, Upload, XCircle } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminCategory, AdminProduct } from '@/types/api';
import { money } from '@/types/api';
import { uploadProductMediaFile } from '../upload-product-media';
import {
    IMAGE_EXTENSIONS,
    parseBulkImportDocument,
    type BulkImportLocalFiles,
    type BulkImportRow,
} from './bulk-import-parser';

/** Produtos importados ao mesmo tempo. */
const IMPORT_CONCURRENCY = 3;

/** Atributos de escolha de pasta; o React não os tipa. */
const FOLDER_INPUT_PROPS = { webkitdirectory: '', directory: '' } as Record<string, string>;

const TEMPLATE = [
    {
        name: 'Camiseta MaoMao',
        slug: 'camiseta-maomao',
        description: 'Descrição completa do produto.',
        sourceAmountMinor: '12990',
        costAmountMinor: '8500',
        stock: 25,
        isChinaExclusive: false,
        weightGrams: 1200,
        lengthMm: 250,
        widthMm: 180,
        heightMm: 120,
        customsNameEn: 'T-shirt',
        customsNameZh: 'T恤',
        hsCode: '6109100000',
        customsBrand: 'MaoMaoBuy',
        customsMaterial: 'Cotton',
        customsPurpose: 'Clothing',
        customsElectricMagnetic: false,
        categories: [{ slug: 'roupas', subcategories: ['camisetas'] }],
        isPublished: true,
        variants: [
            { externalId: 'azul-p', label: 'Azul, P', amountAdjustmentMinor: '0', isAvailable: true },
            { externalId: 'azul-m', label: 'Azul, M', amountAdjustmentMinor: '0', isAvailable: true },
        ],
        images: ['https://cdn.exemplo.com/produto/foto-1.jpg', 'https://cdn.exemplo.com/produto/foto-2.jpg'],
    },
    {
        name: 'Chaveiro MaoMao',
        description: 'Descrição curta também vale.',
        sourceAmountMinor: '5000',
        costAmountMinor: '2800',
        stock: 10,
    },
    {
        name: 'Caixa Master Coleção Exemplo (20 boosters)',
        description: 'Caixa master fechada, só para contas PJ.',
        sourceAmountMinor: '120000',
        costAmountMinor: '90000',
        stock: 12,
        weightGrams: 3400,
        lengthMm: 400,
        widthMm: 300,
        heightMm: 250,
        salesChannel: 'WHOLESALE_ONLY',
        wholesaleAmountMinor: '100000',
        unitsPerPackage: 20,
        categories: [{ slug: 'booster-box', subcategories: ['pokemon'] }],
        language: 'JA',
    },
];

type Outcome =
    | { status: 'pending' }
    | { status: 'success'; productId: string; imagesTotal: number; imagesImported: number; publishFailed?: boolean }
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

/**
 * Importação em massa via JSON. Cada item passa pelas mesmas validações do
 * formulário de novo produto (mesmo `POST /products`); a única diferença é
 * que categorias/subcategorias são referenciadas por slug, não por UUID, já
 * que ninguém escreve um JSON à mão sabendo o ID de uma categoria.
 *
 * Produtos são criados como rascunho; os marcados com `isPublished` no
 * arquivo só são publicados depois que as fotos sobem, para não aparecerem
 * sem foto na loja durante a importação.
 *
 * Também aceita uma pasta: o .json da raiz traz os produtos e cada subpasta
 * com o slug do produto traz as fotos dele, em ordem de nome (o formato dos
 * lotes gerados em `Products/`). `images` no JSON pode citar esses arquivos.
 */
export function BulkImportProductsPage() {
    const { t } = useTranslation();
    const [categories, setCategories] = useState<AdminCategory[]>([]);
    const [categoriesState, setCategoriesState] = useState<'loading' | 'ready' | 'error'>('loading');
    const [jsonText, setJsonText] = useState('');
    const [rows, setRows] = useState<BulkImportRow[]>();
    const [parseError, setParseError] = useState<string>();
    const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
    const [importing, setImporting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const folderInputRef = useRef<HTMLInputElement>(null);
    const [localFiles, setLocalFiles] = useState<BulkImportLocalFiles>();
    const [folderInfo, setFolderInfo] = useState<{ name: string; json: string; images: number }>();

    /*
     * A análise resolve slug -> id contra esta lista, então analisar antes de
     * ela chegar acusa "Categoria X não encontrada" em todo item que referencia
     * categoria — erro que aponta para o JSON quando a culpa é do carregamento.
     * Por isso o estado é explícito e o botão de analisar espera por ele.
     */
    useEffect(() => {
        api<AdminCategory[]>('/categories')
            .then((loaded) => {
                setCategories(loaded);
                setCategoriesState('ready');
            })
            .catch(() => setCategoriesState('error'));
    }, []);

    function handleParse(text = jsonText, files = localFiles) {
        setOutcomes({});
        try {
            const parsed = parseBulkImportDocument(text, categories, files);
            setRows(parsed);
            setParseError(undefined);
        } catch (err) {
            setRows(undefined);
            const key = err instanceof Error ? err.message : '';
            setParseError(
                key === 'invalidJson' || key === 'notArray'
                    ? t(`products.bulkImport.${key}`)
                    : t('products.bulkImport.invalidJson'),
            );
        }
    }

    function handleFile(file: File) {
        setLocalFiles(undefined);
        setFolderInfo(undefined);
        const reader = new FileReader();
        reader.onload = () => setJsonText(String(reader.result ?? ''));
        reader.onerror = () => setParseError(t('products.bulkImport.fileReadError'));
        reader.readAsText(file);
    }

    /**
     * Pasta escolhida: o .json da raiz (de preferência `produtos.json`) vira o
     * texto e os outros arquivos ficam disponíveis pelo caminho relativo.
     */
    async function handleFolder(fileList: FileList) {
        const all = Array.from(fileList);
        if (all.length === 0) return;
        const relative = (file: File) => file.webkitRelativePath.split('/').slice(1).join('/');
        const rootName = all[0].webkitRelativePath.split('/')[0] ?? '';
        const jsons = all.filter((file) => /^[^/]+\.json$/i.test(relative(file)));
        const json =
            jsons.find((file) => file.name.toLowerCase() === 'produtos.json') ??
            (jsons.length === 1 ? jsons[0] : undefined);
        if (!json) {
            setParseError(
                t(jsons.length === 0 ? 'products.bulkImport.folderNoJson' : 'products.bulkImport.folderManyJson'),
            );
            return;
        }
        const files = new Map<string, File>();
        for (const file of all) if (file !== json && !file.name.startsWith('.')) files.set(relative(file), file);
        try {
            const text = await json.text();
            setJsonText(text);
            setLocalFiles(files);
            setFolderInfo({
                name: rootName,
                json: json.name,
                images: [...files.keys()].filter((path) => IMAGE_EXTENSIONS.test(path)).length,
            });
            if (categoriesState === 'ready') handleParse(text, files);
        } catch {
            setParseError(t('products.bulkImport.fileReadError'));
        }
    }

    async function importRow(row: BulkImportRow) {
        if (!row.result.ok) return;
        const { product, images = [], publish } = row.result.payload;
        try {
            const created = await api<AdminProduct>('/products', {
                method: 'POST',
                body: JSON.stringify({ ...product, isPublished: false }),
            });
            setOutcomes((current) => ({
                ...current,
                [row.index]: {
                    status: 'success',
                    productId: created.id,
                    imagesTotal: images.length,
                    imagesImported: 0,
                },
            }));

            let imagesImported = 0;
            await Promise.all(
                images.map(async (image, sortOrder) => {
                    try {
                        if (image.kind === 'file') await uploadProductMediaFile(created.id, image.file, sortOrder);
                        else
                            await api(`/products/${created.id}/media/from-url`, {
                                method: 'POST',
                                body: JSON.stringify({ url: image.url, sortOrder }),
                            });
                        imagesImported += 1;
                        const done = imagesImported;
                        setOutcomes((current) => ({
                            ...current,
                            [row.index]: { ...current[row.index], imagesImported: done },
                        }));
                    } catch {
                        // Uma foto quebrada não derruba o produto — ele já foi
                        // criado; o admin sobe a foto manualmente depois.
                    }
                }),
            );

            // Produto que devia ter foto e não ficou com nenhuma não vai à loja
            // vazio: fica como rascunho, com o aviso de publicação falha.
            const missingAllImages = images.length > 0 && imagesImported === 0;
            if (publish && missingAllImages) {
                setOutcomes((current) => ({
                    ...current,
                    [row.index]: { ...current[row.index], publishFailed: true },
                }));
            } else if (publish) {
                try {
                    await api(`/products/${created.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isPublished: true }),
                    });
                } catch {
                    // O produto já existe; fica como rascunho e o admin publica depois.
                    setOutcomes((current) => ({
                        ...current,
                        [row.index]: { ...current[row.index], publishFailed: true },
                    }));
                }
            }
        } catch (err) {
            setOutcomes((current) => ({
                ...current,
                [row.index]: {
                    status: 'error',
                    message: err instanceof ApiError ? err.message : t('common.errors.generic'),
                },
            }));
        }
    }

    async function handleImport() {
        if (!rows) return;
        const pending = rows.filter((row) => row.result.ok);
        setImporting(true);
        setOutcomes(Object.fromEntries(pending.map((row) => [row.index, { status: 'pending' as const }])));

        // Três produtos por vez e as fotos de cada um em paralelo: a ordem da
        // galeria vem do `sortOrder` de cada foto, não da ordem de chegada.
        const queue = [...pending];
        const worker = async () => {
            for (let row = queue.shift(); row; row = queue.shift()) await importRow(row);
        };
        await Promise.all(Array.from({ length: Math.min(IMPORT_CONCURRENCY, queue.length) }, worker));

        setImporting(false);
    }

    const validCount = rows?.filter((row) => row.result.ok).length ?? 0;
    const summary = useMemo(() => {
        const values = Object.values(outcomes);
        if (values.length === 0) return undefined;
        const success = values.filter((item) => item.status === 'success').length;
        const failed = values.filter((item) => item.status === 'error').length;
        if (success + failed < values.length) return undefined;
        return { success, failed, total: rows?.length ?? values.length };
    }, [outcomes, rows]);

    function downloadFailedItems() {
        if (!rows) return;
        const failedRaw = rows
            .filter((row) => !row.result.ok || outcomes[row.index]?.status === 'error')
            .map((row) => row.raw);
        downloadJson('produtos-com-falha.json', failedRaw);
    }

    const columns: DataTableColumn<BulkImportRow>[] = [
        {
            key: 'item',
            header: t('products.bulkImport.columns.item'),
            cell: (row) => <span className="font-semibold text-ink dark:text-night-text">{row.label}</span>,
        },
        {
            key: 'price',
            header: t('products.bulkImport.columns.price'),
            numeric: true,
            hideBelow: 'md',
            cell: (row) =>
                row.result.ok ? money(row.result.payload.product.sourceAmountMinor, 'CNY') : t('common.dash'),
        },
        {
            key: 'stock',
            header: t('products.bulkImport.columns.stock'),
            numeric: true,
            hideBelow: 'lg',
            cell: (row) => (row.result.ok ? row.result.payload.product.stock : t('common.dash')),
        },
        {
            key: 'status',
            header: t('products.bulkImport.columns.status'),
            cell: (row) => {
                const outcome = outcomes[row.index];
                if (!row.result.ok)
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="danger">{t('products.bulkImport.failedStatus')}</StatusPill>
                            <span className="text-xs text-muted dark:text-night-muted">{row.result.error}</span>
                        </span>
                    );
                if (!outcome) {
                    const { publish, product } = row.result.payload;
                    const { images = [] } = row.result.payload;
                    const notes = [
                        t(publish ? 'products.bulkImport.willPublish' : 'products.bulkImport.draftNote'),
                        images.length > 0 ? t('products.bulkImport.imagesNote', { count: images.length }) : null,
                        product.language ? t('products.bulkImport.languageNote', { code: product.language }) : null,
                    ].filter(Boolean);
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="neutral">{t('products.bulkImport.validRow')}</StatusPill>
                            <span className="text-xs text-muted dark:text-night-muted">{notes.join(' · ')}</span>
                        </span>
                    );
                }
                if (outcome.status === 'pending')
                    return <StatusPill tone="info">{t('products.bulkImport.pendingStatus')}</StatusPill>;
                if (outcome.status === 'success')
                    return (
                        <span className="grid gap-1">
                            <StatusPill tone="success">{t('products.bulkImport.importedStatus')}</StatusPill>
                            {outcome.imagesTotal > 0 && (
                                <span className="text-xs text-muted dark:text-night-muted">
                                    {t('products.bulkImport.imagesStatus', {
                                        imported: outcome.imagesImported,
                                        total: outcome.imagesTotal,
                                    })}
                                </span>
                            )}
                            {outcome.publishFailed && (
                                <span className="text-xs text-muted dark:text-night-muted">
                                    {t('products.bulkImport.publishFailedStatus')}
                                </span>
                            )}
                            <Link
                                className="text-xs font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                                href={`/admin/produtos/${outcome.productId}`}
                            >
                                {t('products.bulkImport.viewProductLink')}
                            </Link>
                        </span>
                    );
                return (
                    <span className="grid gap-1">
                        <StatusPill tone="danger">{t('products.bulkImport.failedStatus')}</StatusPill>
                        <span className="text-xs text-muted dark:text-night-muted">{outcome.message}</span>
                    </span>
                );
            },
        },
    ];

    const hasFailures =
        Object.values(outcomes).some((item) => item.status === 'error') ||
        (rows?.some((row) => !row.result.ok) ?? false);

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref="/admin/produtos"
                backLabel={t('products.bulkImport.backLink')}
                description={t('products.bulkImport.description')}
                title={t('products.bulkImport.title')}
            />

            <Alert title={t('products.bulkImport.schemaHelp.title')}>
                <p>{t('products.bulkImport.schemaHelp.description')}</p>
            </Alert>

            <SectionCard
                title={t('products.bulkImport.textareaLabel')}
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
                            {t('products.bulkImport.uploadButton')}
                        </Button>
                        <Button
                            leadingIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => downloadJson('modelo-importacao-produtos.json', TEMPLATE)}
                            size="small"
                            type="button"
                            variant="ghost"
                        >
                            {t('products.bulkImport.downloadTemplateButton')}
                        </Button>
                    </>
                }
            >
                <div className="grid gap-4">
                    <Textarea
                        className="min-h-64 font-mono text-xs"
                        hideLabel
                        label={t('products.bulkImport.textareaLabel')}
                        onChange={(event) => setJsonText(event.target.value)}
                        placeholder={t('products.bulkImport.textareaPlaceholder')}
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
                            <p>{t('products.bulkImport.categoriesLoadError')}</p>
                        </Alert>
                    )}

                    {parseError && (
                        <Alert tone="danger">
                            <p>{parseError}</p>
                        </Alert>
                    )}

                    <div className="flex justify-end">
                        <Button
                            disabled={jsonText.trim().length === 0 || categoriesState !== 'ready'}
                            leadingIcon={<FileJson className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => handleParse()}
                            type="button"
                        >
                            {t('products.bulkImport.parseButton')}
                        </Button>
                    </div>
                </div>
            </SectionCard>

            {rows && (
                <SectionCard
                    flush
                    title={t('products.bulkImport.previewTitle')}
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
                                    {t('products.bulkImport.downloadFailedButton')}
                                </Button>
                            )}
                            <Button
                                disabled={validCount === 0}
                                leadingIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                                loading={importing}
                                onClick={handleImport}
                                size="small"
                                type="button"
                            >
                                {importing
                                    ? t('products.bulkImport.importingButton')
                                    : t('products.bulkImport.importButton', { count: validCount })}
                            </Button>
                        </>
                    }
                >
                    {summary && (
                        <div className="border-b border-line p-4 dark:border-night-line">
                            <Alert tone={summary.failed > 0 ? 'warning' : 'success'}>
                                <p>
                                    {t('products.bulkImport.summary', {
                                        success: summary.success,
                                        failed: summary.failed,
                                        total: summary.total,
                                    })}
                                </p>
                            </Alert>
                        </div>
                    )}
                    <DataTable
                        caption={t('products.bulkImport.previewCaption')}
                        columns={columns}
                        loadingLabel=""
                        minWidth="48rem"
                        rowKey={(row) => String(row.index)}
                        rows={rows}
                        empty={
                            <Alert tone="warning">
                                <p>{t('products.bulkImport.noValidRows')}</p>
                            </Alert>
                        }
                    />
                </SectionCard>
            )}
        </div>
    );
}
