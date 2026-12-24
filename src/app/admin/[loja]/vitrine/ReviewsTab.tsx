'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Star, Trash2 } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { FilterTabs } from '@/components/admin/FilterTabs';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill, type StatusTone } from '@/components/admin/StatusPill';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { refreshPendingCounts } from '@/services/admin/pending-counts';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import { ImageUploadField } from './ImageUploadField';
import type { CustomerReview, CustomerReviewStatus } from './storefront-types';

const STATUSES: readonly CustomerReviewStatus[] = ['PENDING', 'PUBLISHED', 'HIDDEN'];
const TONES: Record<CustomerReviewStatus, StatusTone> = {
    PENDING: 'warning',
    PUBLISHED: 'success',
    HIDDEN: 'neutral',
};

/** `2026-12-05` → `05/12/2026`. Sem `Date`: o fuso voltaria um dia. */
function dayLabel(day: string) {
    return day.split('-').reverse().join('/');
}

/** Hoje no fuso de quem usa o painel, no formato do campo de data. */
function today() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Avaliações da home ("Chegou na mão"): aprovar as que o cliente manda pelo
 * site e cadastrar o que ele mandou por WhatsApp ou Instagram. O que o cliente
 * escreveu no site não se edita, só se publica ou oculta.
 */
export function ReviewsTab() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const { current } = useAdminStore();
    const [status, setStatus] = useState<CustomerReviewStatus>('PENDING');
    const [reviews, setReviews] = useState<CustomerReview[]>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState<string>();
    const [editing, setEditing] = useState<{ review?: CustomerReview } | null>(null);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let active = true;
        api<CustomerReview[]>(`/customer-reviews?status=${status}`)
            .then((loaded) => {
                if (!active) return;
                setReviews(loaded);
                setError(undefined);
            })
            .catch(() => active && setError(t('storefront.reviews.loadError')));
        return () => {
            active = false;
        };
    }, [status, version, t]);

    function changed(message: string) {
        setVersion((value) => value + 1);
        notify({ tone: 'success', title: message });
        void refreshPendingCounts();
    }

    async function run(review: CustomerReview, action: () => Promise<unknown>, message: string) {
        setBusy(review.id);
        try {
            await action();
            changed(message);
        } catch (err) {
            notify({ tone: 'danger', title: err instanceof Error ? err.message : t('storefront.saveError') });
        } finally {
            setBusy(undefined);
        }
    }

    function setReviewStatus(review: CustomerReview, next: 'PUBLISHED' | 'HIDDEN') {
        return run(
            review,
            () => api(`/customer-reviews/${review.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
            t(next === 'PUBLISHED' ? 'storefront.reviews.publishedToast' : 'storefront.reviews.hiddenToast'),
        );
    }

    async function remove(review: CustomerReview) {
        const confirmed = await confirm({
            title: t('storefront.reviews.removeTitle'),
            description: t('storefront.reviews.removeConfirm', { name: review.displayName }),
            confirmLabel: t('common.actions.delete'),
            tone: 'danger',
        });
        if (!confirmed) return;
        await run(
            review,
            () => api(`/customer-reviews/${review.id}`, { method: 'DELETE' }),
            t('storefront.reviews.removedToast'),
        );
    }

    return (
        <SectionCard
            action={<Button onClick={() => setEditing({})}>{t('storefront.reviews.new')}</Button>}
            description={t('storefront.reviews.description')}
            title={t('storefront.reviews.title')}
        >
            <FilterTabs
                label={t('storefront.reviews.title')}
                onChange={(next) => {
                    setReviews(undefined);
                    setStatus(next);
                }}
                options={STATUSES.map((value) => ({ value, label: t(`storefront.reviews.status.${value}`) }))}
                value={status}
            />
            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
            {reviews?.length === 0 && (
                <p className="text-sm text-muted dark:text-night-muted">{t('storefront.reviews.empty')}</p>
            )}
            <ul className="m-0 mt-4 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
                {reviews?.map((review) => (
                    <li
                        className="flex flex-col overflow-hidden rounded-lg border border-line dark:border-night-line"
                        key={review.id}
                    >
                        {review.image.url && (
                            <a href={review.image.url} rel="noopener noreferrer" target="_blank">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    alt={t('storefront.reviews.photoAlt', { name: review.displayName })}
                                    className="aspect-[4/3] w-full object-cover"
                                    src={review.image.url}
                                />
                            </a>
                        )}
                        <div className="flex flex-1 flex-col gap-2 p-4 text-sm">
                            <div className="flex items-center justify-between gap-2">
                                <Stars rating={review.rating} />
                                <StatusPill tone={TONES[review.status]}>
                                    {t(`storefront.reviews.status.${review.status}`)}
                                </StatusPill>
                            </div>
                            <p className="m-0 break-words whitespace-pre-wrap">{review.body}</p>
                            <p className="m-0 text-xs text-muted dark:text-night-muted">
                                <strong>{review.displayName}</strong> · {dayLabel(review.receivedOn)} ·{' '}
                                {review.package ? (
                                    <Link
                                        className="text-primary dark:text-night-accent"
                                        href={storeHref(current?.slug ?? null, `/admin/pacotes/${review.package.id}`)}
                                    >
                                        {review.package.packageCode}
                                    </Link>
                                ) : (
                                    t(`storefront.reviews.source.${review.source}`)
                                )}
                            </p>
                            {!review.authorizedAt && (
                                <p className="m-0 text-xs text-warning">{t('storefront.reviews.needsAuthorization')}</p>
                            )}
                            <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                                {review.status !== 'PUBLISHED' && review.authorizedAt && (
                                    <Button
                                        loading={busy === review.id}
                                        onClick={() => setReviewStatus(review, 'PUBLISHED')}
                                        size="small"
                                    >
                                        {t('storefront.reviews.publish')}
                                    </Button>
                                )}
                                {review.status !== 'HIDDEN' && (
                                    <Button
                                        disabled={busy === review.id}
                                        onClick={() => setReviewStatus(review, 'HIDDEN')}
                                        size="small"
                                        variant="secondary"
                                    >
                                        {t('storefront.reviews.hide')}
                                    </Button>
                                )}
                                {review.source !== 'SITE' && (
                                    <Button
                                        disabled={busy === review.id}
                                        onClick={() => setEditing({ review })}
                                        size="small"
                                        variant="secondary"
                                    >
                                        {t('storefront.edit')}
                                    </Button>
                                )}
                                <Button
                                    aria-label={t('storefront.reviews.removeAria', { name: review.displayName })}
                                    className="ml-auto"
                                    disabled={busy === review.id}
                                    iconOnly
                                    onClick={() => remove(review)}
                                    size="small"
                                    variant="dangerGhost"
                                >
                                    <Trash2 aria-hidden className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </li>
                ))}
            </ul>

            {editing && (
                <ReviewDialog
                    onClose={() => setEditing(null)}
                    onSaved={(saved) => {
                        setEditing(null);
                        setReviews(undefined);
                        setStatus(saved.status);
                        changed(t('storefront.reviews.saved'));
                    }}
                    review={editing.review}
                />
            )}
        </SectionCard>
    );
}

function Stars({ rating }: { rating: number }) {
    const { t } = useTranslation();
    return (
        <span aria-label={t('storefront.reviews.ratingValue', { rating })} className="flex gap-0.5" role="img">
            {[1, 2, 3, 4, 5].map((value) => (
                <Star
                    aria-hidden
                    className={`h-4 w-4 ${value <= rating ? 'fill-current text-amber-500' : 'text-muted opacity-40'}`}
                    key={value}
                />
            ))}
        </span>
    );
}

/** Cadastro à mão do que o cliente mandou por mensagem. */
function ReviewDialog({
    review,
    onClose,
    onSaved,
}: {
    review?: CustomerReview;
    onClose: () => void;
    onSaved: (saved: CustomerReview) => void;
}) {
    const { t } = useTranslation();
    const [imageKey, setImageKey] = useState<string | null>(review?.image.key ?? null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!imageKey) return setError(t('storefront.reviews.photoRequired'));
        const data = new FormData(event.currentTarget);
        const text = (name: string) => String(data.get(name) ?? '').trim();
        const authorized = data.get('authorized') === 'on';
        setBusy(true);
        setError(undefined);
        try {
            const saved = await api<CustomerReview>(review ? `/customer-reviews/${review.id}` : '/customer-reviews', {
                method: review ? 'PATCH' : 'POST',
                body: JSON.stringify({
                    source: text('source'),
                    imageKey,
                    rating: Number(text('rating')),
                    body: text('body'),
                    displayName: text('displayName'),
                    receivedOn: text('receivedOn'),
                    authorized,
                    authorizationNote: text('authorizationNote') || null,
                    // Chegou a autorização que faltava: publica no mesmo passo.
                    ...(review && authorized && !review.authorizedAt ? { status: 'PUBLISHED' } : {}),
                }),
            });
            onSaved(saved);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('storefront.saveError'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            footer={
                <>
                    <Button disabled={busy} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button form="review-form" loading={busy} type="submit">
                        {t('common.actions.save')}
                    </Button>
                </>
            }
            onClose={onClose}
            open
            size="large"
            title={t(review ? 'storefront.reviews.editTitle' : 'storefront.reviews.new')}
        >
            <form className="grid gap-4 sm:grid-cols-2" id="review-form" onSubmit={handleSubmit}>
                <div className="sm:row-span-4">
                    <ImageUploadField
                        currentUrl={review?.image.url ?? null}
                        hint={t('storefront.reviews.photoHint')}
                        label={t('storefront.reviews.photo')}
                        onBusyChange={setBusy}
                        onError={setError}
                        onUploaded={setImageKey}
                        target="REVIEW"
                    />
                </div>
                <Select
                    defaultValue={review?.source ?? 'WHATSAPP'}
                    label={t('storefront.reviews.sourceLabel')}
                    name="source"
                    options={(['WHATSAPP', 'INSTAGRAM'] as const).map((value) => ({
                        value,
                        label: t(`storefront.reviews.source.${value}`),
                    }))}
                />
                <Input
                    defaultValue={review?.displayName ?? ''}
                    hint={t('storefront.reviews.nameHint')}
                    label={t('storefront.reviews.name')}
                    maxLength={60}
                    minLength={2}
                    name="displayName"
                    required
                />
                <Select
                    defaultValue={review ? String(review.rating) : ''}
                    hint={t('storefront.reviews.ratingHint')}
                    label={t('storefront.reviews.rating')}
                    name="rating"
                    required
                    options={[
                        { value: '', label: t('storefront.reviews.ratingChoose'), disabled: true },
                        ...[5, 4, 3, 2, 1].map((rating) => ({
                            value: String(rating),
                            label: t('storefront.reviews.ratingValue', { rating }),
                        })),
                    ]}
                />
                <Input
                    defaultValue={review?.receivedOn ?? today()}
                    hint={t('storefront.reviews.receivedOnHint')}
                    label={t('storefront.reviews.receivedOn')}
                    max={today()}
                    name="receivedOn"
                    required
                    type="date"
                />
                <Textarea
                    defaultValue={review?.body ?? ''}
                    fieldClassName="sm:col-span-2"
                    hint={t('storefront.reviews.bodyHint')}
                    label={t('storefront.reviews.body')}
                    maxLength={600}
                    minLength={3}
                    name="body"
                    required
                />
                <Checkbox
                    className="sm:col-span-2"
                    defaultChecked={Boolean(review?.authorizedAt)}
                    description={t('storefront.reviews.authorizedHint')}
                    label={t('storefront.reviews.authorized')}
                    name="authorized"
                />
                <Input
                    defaultValue={review?.authorizationNote ?? ''}
                    fieldClassName="sm:col-span-2"
                    hint={t('storefront.reviews.authorizationNoteHint')}
                    label={t('storefront.feedbacks.authorizationNote')}
                    maxLength={300}
                    name="authorizationNote"
                />
                {error && (
                    <Alert className="sm:col-span-2" tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
            </form>
        </Modal>
    );
}
