'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { ArrowDown, ArrowUp, Eye, Plus, Trash2, X } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { EmptyState } from '@/components/admin/EmptyState';
import { LocalizedField } from '@/components/admin/LocalizedField';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { useAdminStore, useIsBrStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api, ApiError } from '@/services/api';
import type { CollectionCuration, CollectionPreview, CollectionStatus } from '@/types/collection-curation';
import {
    draftOf,
    draftProblem,
    lookHidden,
    MAX_LEADS,
    MAX_LOOK_PIECES,
    moved,
    payloadOf,
    type CurationDraft,
    type LookDraft,
} from './curation-draft';

const STATUSES: readonly CollectionStatus[] = ['DRAFT', 'STUDY', 'OPEN'];
const STATUS_TONE = { DRAFT: 'neutral', STUDY: 'info', OPEN: 'success' } as const;

/** Curadoria de uma coleção: estado, abertura, ordem e papel das peças, composições. */
export function CurationPage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const { id } = useParams<{ id: string }>();
    const { slug } = useAdminStore();
    const isBr = useIsBrStore();
    const [saved, setSaved] = useState<CollectionCuration>();
    const [draft, setDraft] = useState<CurationDraft>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState<'save' | 'preview'>();
    const [preview, setPreview] = useState<CollectionPreview>();

    const accept = useCallback((curation: CollectionCuration) => {
        setSaved(curation);
        setDraft(draftOf(curation));
    }, []);

    const load = useCallback(() => {
        api<CollectionCuration>(`/collections/${id}/curation`)
            .then((curation) => {
                accept(curation);
                setError(undefined);
            })
            .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [accept, id, t]);

    useEffect(() => {
        if (!isBr) load();
    }, [isBr, load]);

    const dirty = useMemo(
        () => Boolean(saved && draft && JSON.stringify(draftOf(saved)) !== JSON.stringify(draft)),
        [draft, saved],
    );

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const patch = (change: Partial<CurationDraft>) => setDraft((current) => current && { ...current, ...change });
    const reportError = (err: unknown) =>
        notify({
            tone: 'danger',
            title: t('common.errors.actionTitle'),
            description: err instanceof ApiError ? err.message : t('common.errors.generic'),
        });

    async function save() {
        if (!draft || !saved) return;
        const problem = draftProblem(draft);
        if (problem) {
            notify({ tone: 'warning', title: t(`curation.problems.${problem}`) });
            return;
        }
        // Tirar do ar uma coleção aberta merece confirmação; o resto é edição.
        if (saved.status === 'OPEN' && draft.status !== 'OPEN') {
            const confirmed = await confirm({
                title: t('curation.closeTitle', { name: saved.name }),
                description: t(`curation.closeConfirm.${draft.status}`),
                confirmLabel: t('common.actions.save'),
                tone: 'danger',
            });
            if (!confirmed) return;
        }
        setBusy('save');
        try {
            accept(
                await api<CollectionCuration>(`/collections/${id}/curation`, {
                    method: 'PUT',
                    body: JSON.stringify(payloadOf(draft, saved.version)),
                }),
            );
            notify({ tone: 'success', title: t('curation.saved') });
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    async function createPreview() {
        setBusy('preview');
        try {
            setPreview(await api<CollectionPreview>(`/collections/${id}/curation/preview`, { method: 'POST' }));
        } catch (err) {
            reportError(err);
        } finally {
            setBusy(undefined);
        }
    }

    const back = { backHref: storeHref(slug, '/admin/categorias'), backLabel: t('categories.title') };
    if (isBr || error)
        return (
            <div className="grid gap-6">
                <PageHeader {...back} title={t('curation.title')} />
                <Alert tone={isBr ? 'info' : 'danger'}>
                    <p>{isBr ? t('curation.notInBr') : error}</p>
                </Alert>
            </div>
        );
    if (!saved || !draft)
        return (
            <div className="grid gap-6">
                <PageHeader {...back} title={t('curation.title')} />
                <SkeletonCards label={t('curation.loading')} />
            </div>
        );

    const { locales } = saved;
    const leads = draft.pieces.filter((piece) => piece.role === 'LEAD').length;
    const previewUrl =
        preview?.origin &&
        `${preview.origin}/api/preview?${new URLSearchParams({ collection: preview.slug, token: preview.token })}`;
    const setLook = (key: string, change: Partial<LookDraft>) =>
        patch({ looks: draft.looks.map((look) => (look.key === key ? { ...look, ...change } : look)) });

    return (
        <div className="grid gap-6">
            <PageHeader
                {...back}
                badge={<StatusPill tone={STATUS_TONE[saved.status]}>{t(`curation.status.${saved.status}`)}</StatusPill>}
                description={t('curation.description')}
                meta={<span className="font-mono">/{saved.slug}</span>}
                title={saved.name}
                actions={
                    <Button
                        disabled={dirty || saved.version === 0}
                        leadingIcon={<Eye className="h-4 w-4" aria-hidden="true" />}
                        loading={busy === 'preview'}
                        onClick={createPreview}
                        size="small"
                        title={dirty || saved.version === 0 ? t('curation.preview.saveFirst') : undefined}
                        type="button"
                        variant="secondary"
                    >
                        {t('curation.preview.create')}
                    </Button>
                }
            />

            {preview && (
                <Alert title={t('curation.preview.title')} tone="info">
                    {previewUrl ? (
                        <a
                            className="font-semibold break-all text-primary dark:text-night-accent"
                            href={previewUrl}
                            rel="noreferrer"
                            target="_blank"
                        >
                            {t('curation.preview.open')}
                        </a>
                    ) : (
                        <p>{t('curation.preview.noSite')}</p>
                    )}
                    <p>
                        {t('curation.preview.expires', {
                            date: new Date(preview.expiresAt).toLocaleString('pt-BR', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                                timeZone: 'America/Sao_Paulo',
                            }),
                        })}
                    </p>
                </Alert>
            )}

            <SectionCard title={t('curation.opening.title')}>
                <div className="grid gap-4">
                    <Select
                        fieldClassName="max-w-sm"
                        hint={t(`curation.statusHint.${draft.status}`)}
                        label={t('curation.opening.status')}
                        onChange={(event) => patch({ status: event.target.value as CollectionStatus })}
                        options={STATUSES.map((value) => ({ value, label: t(`curation.status.${value}`) }))}
                        value={draft.status}
                    />
                    <LocalizedField
                        label={t('curation.opening.intro')}
                        locales={locales}
                        maxLength={1200}
                        multiline
                        onChange={(intro) => patch({ intro })}
                        value={draft.intro}
                    />
                </div>
            </SectionCard>

            <SectionCard
                description={t('curation.pieces.description', { max: MAX_LEADS })}
                flush
                title={t('curation.pieces.title')}
            >
                {draft.pieces.length === 0 ? (
                    <EmptyState description={t('curation.pieces.emptyHint')} title={t('curation.pieces.empty')} />
                ) : (
                    <ol className="m-0 grid list-none divide-y divide-line p-0 dark:divide-night-line">
                        {draft.pieces.map((piece, index) => {
                            const setPiece = (change: Partial<typeof piece>) =>
                                patch({
                                    pieces: draft.pieces.map((item) =>
                                        item.productId === piece.productId ? { ...item, ...change } : item,
                                    ),
                                });
                            const lead = piece.role === 'LEAD';
                            return (
                                <li className="grid gap-3 px-5 py-4" key={piece.productId}>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                        <span className="w-6 text-sm text-muted tabular-nums dark:text-night-muted">
                                            {index + 1}
                                        </span>
                                        <a
                                            className="min-w-0 flex-1 text-sm font-semibold text-inherit"
                                            href={storeHref(slug, `/admin/produtos/${piece.productId}`)}
                                        >
                                            {piece.name}
                                        </a>
                                        {!piece.curated && (
                                            <StatusPill hideDot tone="info">
                                                {t('curation.pieces.unplaced')}
                                            </StatusPill>
                                        )}
                                        {!piece.isPublished && (
                                            <StatusPill tone="neutral">{t('curation.pieces.unpublished')}</StatusPill>
                                        )}
                                        {!piece.inStock && (
                                            <StatusPill tone="warning">{t('curation.pieces.soldOut')}</StatusPill>
                                        )}
                                        <Checkbox
                                            checked={lead}
                                            disabled={!lead && leads >= MAX_LEADS}
                                            label={t('curation.pieces.lead')}
                                            onChange={() => setPiece({ role: lead ? 'PIECE' : 'LEAD' })}
                                        />
                                        <span className="flex gap-1">
                                            <Button
                                                aria-label={t('curation.pieces.up', { name: piece.name })}
                                                disabled={index === 0}
                                                iconOnly
                                                onClick={() => patch({ pieces: moved(draft.pieces, index, index - 1) })}
                                                size="small"
                                                type="button"
                                                variant="ghost"
                                            >
                                                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                            </Button>
                                            <Button
                                                aria-label={t('curation.pieces.down', { name: piece.name })}
                                                disabled={index === draft.pieces.length - 1}
                                                iconOnly
                                                onClick={() => patch({ pieces: moved(draft.pieces, index, index + 1) })}
                                                size="small"
                                                type="button"
                                                variant="ghost"
                                            >
                                                <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                            </Button>
                                        </span>
                                    </div>
                                    <details>
                                        <summary className="cursor-pointer text-xs font-semibold text-primary dark:text-night-accent">
                                            {t(
                                                Object.values(piece.note ?? {}).some(Boolean)
                                                    ? 'curation.pieces.editNote'
                                                    : 'curation.pieces.addNote',
                                            )}
                                        </summary>
                                        <div className="mt-3">
                                            <LocalizedField
                                                label={t('curation.pieces.note')}
                                                locales={locales}
                                                maxLength={600}
                                                multiline
                                                onChange={(note) => setPiece({ note })}
                                                value={piece.note}
                                            />
                                        </div>
                                    </details>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </SectionCard>

            <SectionCard
                description={t('curation.looks.description')}
                title={t('curation.looks.title')}
                action={
                    <Button
                        disabled={draft.looks.length >= 12}
                        leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                        onClick={() =>
                            patch({
                                looks: [
                                    ...draft.looks,
                                    {
                                        key: crypto.randomUUID(),
                                        title: {},
                                        note: null,
                                        isPublished: false,
                                        products: [],
                                    },
                                ],
                            })
                        }
                        size="small"
                        type="button"
                        variant="secondary"
                    >
                        {t('curation.looks.add')}
                    </Button>
                }
            >
                {draft.looks.length === 0 ? (
                    <EmptyState title={t('curation.looks.empty')} />
                ) : (
                    <ol className="m-0 grid list-none gap-6 p-0">
                        {draft.looks.map((look, index) => (
                            <li
                                className="grid gap-4 border-b border-line pb-6 last:border-0 last:pb-0 dark:border-night-line"
                                key={look.key}
                            >
                                <LocalizedField
                                    label={t('curation.looks.name')}
                                    locales={locales}
                                    maxLength={120}
                                    onChange={(title) => setLook(look.key, { title })}
                                    value={look.title}
                                />
                                <LocalizedField
                                    label={t('curation.looks.note')}
                                    locales={locales}
                                    maxLength={600}
                                    multiline
                                    onChange={(note) => setLook(look.key, { note })}
                                    value={look.note}
                                />
                                <LookPieces
                                    look={look}
                                    onChange={(products) => setLook(look.key, { products })}
                                    options={draft.pieces}
                                />
                                {lookHidden(look) && (
                                    <Alert tone="warning">
                                        <p>{t('curation.looks.hidden')}</p>
                                    </Alert>
                                )}
                                <div className="flex flex-wrap items-center gap-3">
                                    <Checkbox
                                        checked={look.isPublished}
                                        label={t('curation.looks.published')}
                                        onChange={(event) => setLook(look.key, { isPublished: event.target.checked })}
                                    />
                                    <span className="ml-auto flex gap-1">
                                        <Button
                                            aria-label={t('curation.looks.up', { index: index + 1 })}
                                            disabled={index === 0}
                                            iconOnly
                                            onClick={() => patch({ looks: moved(draft.looks, index, index - 1) })}
                                            size="small"
                                            type="button"
                                            variant="ghost"
                                        >
                                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                        <Button
                                            aria-label={t('curation.looks.down', { index: index + 1 })}
                                            disabled={index === draft.looks.length - 1}
                                            iconOnly
                                            onClick={() => patch({ looks: moved(draft.looks, index, index + 1) })}
                                            size="small"
                                            type="button"
                                            variant="ghost"
                                        >
                                            <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                        <Button
                                            aria-label={t('curation.looks.remove', { index: index + 1 })}
                                            iconOnly
                                            onClick={() =>
                                                patch({ looks: draft.looks.filter((item) => item.key !== look.key) })
                                            }
                                            size="small"
                                            type="button"
                                            variant="dangerGhost"
                                        >
                                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
            </SectionCard>

            <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-line bg-surface px-5 py-3 dark:border-night-line dark:bg-night-surface">
                <p aria-live="polite" className="m-0 mr-auto text-sm text-muted dark:text-night-muted">
                    {t(dirty ? 'curation.unsaved' : 'curation.noChanges')}
                </p>
                <Button disabled={!dirty} onClick={() => setDraft(draftOf(saved))} type="button" variant="ghost">
                    {t('curation.discard')}
                </Button>
                <Button disabled={!dirty && saved.version > 0} loading={busy === 'save'} onClick={save} type="button">
                    {t(draft.status === 'OPEN' ? 'curation.saveLive' : 'common.actions.save')}
                </Button>
            </div>
        </div>
    );
}

/** Peças da composição, escolhidas entre as da coleção. */
function LookPieces({
    look,
    options,
    onChange,
}: {
    look: LookDraft;
    options: CurationDraft['pieces'];
    onChange: (products: LookDraft['products']) => void;
}) {
    const { t } = useTranslation();
    const chosen = new Set(look.products.map((product) => product.productId));
    const available = options.filter((piece) => !chosen.has(piece.productId));
    return (
        <div className="grid gap-3">
            {look.products.length > 0 && (
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {look.products.map((product) => (
                        <li
                            className="flex items-center gap-2 rounded-md border border-line py-1 pr-1 pl-3 text-sm dark:border-night-line"
                            key={product.productId}
                        >
                            {product.name}
                            {!product.isPublished && (
                                <StatusPill tone="neutral">{t('curation.pieces.unpublished')}</StatusPill>
                            )}
                            {!product.inStock && <StatusPill tone="warning">{t('curation.pieces.soldOut')}</StatusPill>}
                            <Button
                                aria-label={t('curation.looks.removePiece', { name: product.name })}
                                iconOnly
                                onClick={() =>
                                    onChange(look.products.filter((item) => item.productId !== product.productId))
                                }
                                size="small"
                                type="button"
                                variant="ghost"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
            {look.products.length < MAX_LOOK_PIECES && (
                <Select
                    fieldClassName="max-w-sm"
                    hint={t('curation.looks.piecesHint', { max: MAX_LOOK_PIECES })}
                    label={t('curation.looks.addPiece')}
                    onChange={(event) => {
                        const piece = available.find((item) => item.productId === event.target.value);
                        if (piece)
                            onChange([
                                ...look.products,
                                {
                                    productId: piece.productId,
                                    name: piece.name,
                                    isPublished: piece.isPublished,
                                    inStock: piece.inStock,
                                },
                            ]);
                    }}
                    options={available.map((piece) => ({ value: piece.productId, label: piece.name }))}
                    placeholderOption={t('curation.looks.choose')}
                    value=""
                />
            )}
        </div>
    );
}
