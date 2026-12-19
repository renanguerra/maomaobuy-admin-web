'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Flame, Handshake, Paperclip, Undo2, UserRoundCog, XCircle } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import { api, ApiError } from '@/services/api';
import { formatDate } from '@/types/api';
import { itemLabel, REQUEST_TONE, toLocalInput, type QuoteDetail, type RequestItem } from '../quote-types';
import { OffersSection } from './OffersSection';
import { ProposalsSection } from './ProposalsSection';

type Dialog = 'transfer' | 'close' | 'urgency' | null;

/**
 * Mesa da cotação (fase 2): tudo de uma cotação numa tela só — itens
 * pedidos, ofertas dos fornecedores, propostas e a linha do tempo.
 */
export function QuoteDeskPage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const { id } = useParams<{ id: string }>();
    const { current } = useAdminStore();
    const { admin } = useAdminAccountAuth();
    const slug = current?.slug ?? null;

    const [detail, setDetail] = useState<QuoteDetail>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState<Dialog>(null);

    const load = useCallback(() => {
        api<QuoteDetail>(`/b2b/quote-requests/${id}`)
            .then((value) => {
                setDetail(value);
                setError(undefined);
            })
            .catch((caught) => setError(caught instanceof ApiError ? caught.message : t('b2bQuotes.loadError')));
    }, [id, t]);

    useEffect(() => {
        load();
    }, [load]);

    /** Toda ação da mesa devolve a cotação atualizada. */
    const act = useCallback(
        async (path: string, method: 'POST' | 'PUT', body?: unknown, success?: string) => {
            setBusy(true);
            try {
                const next = await api<QuoteDetail>(path, {
                    method,
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
                setDetail(next);
                if (success) notify({ tone: 'success', title: success });
                return true;
            } catch (caught) {
                notify({
                    tone: 'danger',
                    title: caught instanceof ApiError ? caught.message : t('b2bQuotes.loadError'),
                });
                // 409: alguém mexeu antes (assumiu, enviou, encerrou). Mostra o estado de agora.
                if (caught instanceof ApiError && caught.status === 409) load();
                return false;
            } finally {
                setBusy(false);
            }
        },
        [load, notify, t],
    );

    if (error)
        return (
            <Alert tone="danger" title={t('common.errors.loadTitle')}>
                <p>{error}</p>
            </Alert>
        );
    if (!detail) return <p className="text-muted">{t('common.loading')}</p>;

    const base = `/b2b/quote-requests/${detail.id}`;
    const open = detail.status !== 'CLOSED' && detail.status !== 'ACCEPTED';
    const mine = detail.assignee?.id === admin?.id;

    return (
        <div className="grid gap-6">
            <Link
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted no-underline hover:text-ink"
                href={storeHref(slug, '/admin/b2b')}
            >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t('b2bQuotes.desk.back')}
            </Link>

            <PageHeader
                title={
                    <span className="flex flex-wrap items-center gap-3">
                        <span className="mm-data">{detail.code}</span>
                        <StatusPill tone={REQUEST_TONE[detail.status]}>
                            {t(`b2bQuotes.status.${detail.status}`)}
                        </StatusPill>
                        {detail.urgent && (
                            <StatusPill tone="danger">
                                <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {t('b2bQuotes.urgent')}
                            </StatusPill>
                        )}
                    </span>
                }
                description={`${detail.customer.name} · ${detail.customer.email}`}
                actions={
                    open ? (
                        <span className="flex flex-wrap gap-2">
                            {!detail.assignee && (
                                <Button
                                    disabled={busy}
                                    leadingIcon={<Handshake className="h-4 w-4" aria-hidden="true" />}
                                    onClick={() => void act(`${base}/claim`, 'POST', undefined, t('b2bQuotes.claimed'))}
                                >
                                    {t('b2bQuotes.claim')}
                                </Button>
                            )}
                            {mine && (
                                <Button
                                    disabled={busy}
                                    leadingIcon={<Undo2 className="h-4 w-4" aria-hidden="true" />}
                                    onClick={() => void act(`${base}/release`, 'POST')}
                                    variant="secondary"
                                >
                                    {t('b2bQuotes.release')}
                                </Button>
                            )}
                            <Button
                                disabled={busy}
                                leadingIcon={<UserRoundCog className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => setDialog('transfer')}
                                variant="secondary"
                            >
                                {t('b2bQuotes.transfer')}
                            </Button>
                            <Button disabled={busy} onClick={() => setDialog('urgency')} variant="ghost">
                                {detail.urgent ? t('b2bQuotes.unmarkUrgent') : t('b2bQuotes.markUrgent')}
                            </Button>
                            <Button
                                disabled={busy}
                                leadingIcon={<XCircle className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => setDialog('close')}
                                variant="ghost"
                            >
                                {t('b2bQuotes.close')}
                            </Button>
                        </span>
                    ) : undefined
                }
            />

            {detail.closedReason && (
                <Alert tone="info" title={t('b2bQuotes.desk.closedReason')}>
                    <p>{detail.closedReason}</p>
                </Alert>
            )}

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                <div className="grid content-start gap-6">
                    <SectionCard title={t('b2bQuotes.desk.requested')}>
                        <dl className="m-0 mb-4 grid grid-cols-2 gap-3 text-sm">
                            <div>
                                <dt className="text-muted">{t('b2bQuotes.desk.assignee')}</dt>
                                <dd className="m-0 font-semibold">{detail.assignee?.name ?? t('b2bQuotes.nobody')}</dd>
                            </div>
                            <div>
                                <dt className="text-muted">{t('b2bQuotes.desk.created')}</dt>
                                <dd className="m-0">{formatDate(detail.createdAt)}</dd>
                            </div>
                            <div>
                                <dt className="text-muted">{t('b2bQuotes.desk.lastActivity')}</dt>
                                <dd className="m-0">{formatDate(detail.lastActivityAt)}</dd>
                            </div>
                            <div>
                                <dt className="text-muted">{t('b2bQuotes.desk.desiredBy')}</dt>
                                <dd className="m-0">{detail.desiredBy ?? '—'}</dd>
                            </div>
                        </dl>
                        {detail.note && (
                            <p className="mb-4 rounded-lg bg-canvas p-3 text-sm dark:bg-night-raised">
                                <strong className="block text-xs text-muted">{t('b2bQuotes.desk.customerNote')}</strong>
                                {detail.note}
                            </p>
                        )}
                        <ul className="m-0 grid list-none gap-2 p-0">
                            {detail.items.map((item) => (
                                <li
                                    className="flex items-start justify-between gap-3 border-b border-line pb-2 text-sm last:border-0 dark:border-night-line"
                                    key={item.id}
                                >
                                    <span className="min-w-0">
                                        <span className="block font-semibold">{itemLabel(item)}</span>
                                        {!item.productId && (
                                            <span className="block text-xs text-muted">
                                                {t('b2bQuotes.desk.freeLine')}
                                            </span>
                                        )}
                                        {item.attachment && <RequestAttachment attachment={item.attachment} />}
                                    </span>
                                    <span className="mm-data shrink-0">× {item.quantity}</span>
                                </li>
                            ))}
                        </ul>
                    </SectionCard>

                    {open && <NextStepForm detail={detail} busy={busy} onSave={act} />}

                    <OffersSection detail={detail} busy={busy} onSaved={load} />
                </div>

                <div className="grid content-start gap-6">
                    <ProposalsSection detail={detail} busy={busy} act={act} replace={setDetail} />
                    <Timeline detail={detail} busy={busy} open={open} act={act} />
                </div>
            </div>

            <TransferDialog
                busy={busy}
                onClose={() => setDialog(null)}
                onConfirm={async (adminUserId) => {
                    if (await act(`${base}/transfer`, 'POST', { adminUserId }, t('b2bQuotes.saved'))) setDialog(null);
                }}
                open={dialog === 'transfer'}
            />
            <ReasonDialog
                busy={busy}
                label={t('b2bQuotes.closeReason')}
                onClose={() => setDialog(null)}
                onConfirm={async (reason) => {
                    if (await act(`${base}/close`, 'POST', { reason })) setDialog(null);
                }}
                open={dialog === 'close'}
                title={t('b2bQuotes.close')}
            />
            <ReasonDialog
                busy={busy}
                label={t('b2bQuotes.urgencyReason')}
                onClose={() => setDialog(null)}
                onConfirm={async (reason) => {
                    if (await act(`${base}/urgency`, 'PUT', { urgent: !detail.urgent, reason })) setDialog(null);
                }}
                open={dialog === 'urgency'}
                title={detail.urgent ? t('b2bQuotes.unmarkUrgent') : t('b2bQuotes.markUrgent')}
            />
        </div>
    );
}

type Act = (path: string, method: 'POST' | 'PUT', body?: unknown, success?: string) => Promise<boolean>;

function NextStepForm({ detail, busy, onSave }: { detail: QuoteDetail; busy: boolean; onSave: Act }) {
    const { t } = useTranslation();
    const [text, setText] = useState(detail.nextStep ?? '');
    // A API guarda em UTC; o campo mostra no fuso de quem usa (antes andava 3 h a cada salvar).
    const [dueAt, setDueAt] = useState(toLocalInput(detail.nextStepDueAt));

    function submit(event: FormEvent) {
        event.preventDefault();
        void onSave(
            `/b2b/quote-requests/${detail.id}/next-step`,
            'PUT',
            { text: text.trim() || null, dueAt: dueAt ? new Date(dueAt).toISOString() : null },
            t('b2bQuotes.saved'),
        );
    }

    return (
        <SectionCard title={t('b2bQuotes.desk.nextStep')}>
            <form className="grid gap-3" onSubmit={submit}>
                <Input
                    label={t('b2bQuotes.desk.nextStep')}
                    maxLength={300}
                    onChange={(event) => setText(event.target.value)}
                    placeholder={t('b2bQuotes.desk.nextStepPlaceholder')}
                    value={text}
                />
                <Input
                    label={t('b2bQuotes.desk.nextStepDue')}
                    onChange={(event) => setDueAt(event.target.value)}
                    type="datetime-local"
                    value={dueAt}
                />
                <Button disabled={busy} type="submit" variant="secondary">
                    {t('b2bQuotes.desk.saveNextStep')}
                </Button>
            </form>
        </SectionCard>
    );
}

function Timeline({ detail, busy, open, act }: { detail: QuoteDetail; busy: boolean; open: boolean; act: Act }) {
    const { t } = useTranslation();
    const [kind, setKind] = useState<'note' | 'message'>('note');
    const [text, setText] = useState('');

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!text.trim()) return;
        const ok = await act(
            `/b2b/quote-requests/${detail.id}/${kind === 'note' ? 'notes' : 'messages'}`,
            'POST',
            { text },
            t('b2bQuotes.saved'),
        );
        if (ok) setText('');
    }

    return (
        <SectionCard title={t('b2bQuotes.desk.timeline')}>
            {open && (
                <form className="mb-5 grid gap-3" onSubmit={(event) => void submit(event)}>
                    <Select
                        label={t('b2bQuotes.desk.timeline')}
                        onChange={(event) => setKind(event.target.value as 'note' | 'message')}
                        options={[
                            { value: 'note', label: t('b2bQuotes.desk.note') },
                            { value: 'message', label: t('b2bQuotes.desk.message') },
                        ]}
                        value={kind}
                    />
                    <Textarea
                        label={kind === 'note' ? t('b2bQuotes.desk.note') : t('b2bQuotes.desk.message')}
                        maxLength={4000}
                        onChange={(event) => setText(event.target.value)}
                        placeholder={
                            kind === 'note'
                                ? t('b2bQuotes.desk.notePlaceholder')
                                : t('b2bQuotes.desk.messagePlaceholder')
                        }
                        rows={3}
                        value={text}
                    />
                    <Button disabled={busy || !text.trim()} type="submit">
                        {kind === 'note' ? t('b2bQuotes.desk.addNote') : t('b2bQuotes.desk.sendMessage')}
                    </Button>
                </form>
            )}
            <ol className="m-0 grid list-none gap-3 p-0">
                {[...detail.events].reverse().map((event, index) => (
                    <li className="border-l-2 border-line pl-3 text-sm dark:border-night-line" key={index}>
                        <span className="block font-semibold">
                            {t(`b2bQuotes.events.${event.type}` as 'b2bQuotes.events.NOTE')}
                        </span>
                        <span className="block text-xs text-muted">{formatDate(event.createdAt)}</span>
                        {event.body && <p className="m-0 mt-1 whitespace-pre-line">{event.body}</p>}
                    </li>
                ))}
            </ol>
        </SectionCard>
    );
}

function TransferDialog({
    open,
    busy,
    onClose,
    onConfirm,
}: {
    open: boolean;
    busy: boolean;
    onClose: () => void;
    onConfirm: (adminUserId: string) => void;
}) {
    const { t } = useTranslation();
    const [team, setTeam] = useState<{ id: string; name: string }[]>([]);
    const [target, setTarget] = useState('');

    useEffect(() => {
        if (!open) return;
        api<{ id: string; name: string }[]>('/b2b/team').then(
            (rows) => {
                setTeam(rows);
                setTarget((current) => current || rows[0]?.id || '');
            },
            () => undefined,
        );
    }, [open]);

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            footer={
                <span className="flex justify-end gap-2">
                    <Button onClick={onClose} variant="secondary">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button disabled={busy || !target} onClick={() => onConfirm(target)}>
                        {t('b2bQuotes.transfer')}
                    </Button>
                </span>
            }
            onClose={onClose}
            open={open}
            size="small"
            title={t('b2bQuotes.transfer')}
        >
            <Select
                label={t('b2bQuotes.transferTo')}
                onChange={(event) => setTarget(event.target.value)}
                options={team.map((member) => ({ value: member.id, label: member.name }))}
                value={target}
            />
        </Modal>
    );
}

function ReasonDialog({
    open,
    title,
    label,
    busy,
    onClose,
    onConfirm,
}: {
    open: boolean;
    title: string;
    label: string;
    busy: boolean;
    onClose: () => void;
    onConfirm: (reason: string) => void;
}) {
    const { t } = useTranslation();
    const [reason, setReason] = useState('');
    return (
        <Modal
            closeLabel={t('common.closeAria')}
            footer={
                <span className="flex justify-end gap-2">
                    <Button onClick={onClose} variant="secondary">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button disabled={busy || !reason.trim()} onClick={() => onConfirm(reason.trim())}>
                        {title}
                    </Button>
                </span>
            }
            onClose={onClose}
            open={open}
            size="small"
            title={title}
        >
            <Textarea
                label={label}
                maxLength={500}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                value={reason}
            />
        </Modal>
    );
}

/**
 * Anexo da linha livre (F5): foto aparece em miniatura; PDF vira link. A URL
 * é curta (bucket privado): recarregar a mesa gera outra.
 */
function RequestAttachment({ attachment }: { attachment: NonNullable<RequestItem['attachment']> }) {
    const { t } = useTranslation();
    const size = `${Math.max(1, Math.round(attachment.sizeBytes / 1024)).toLocaleString('pt-BR')} KB`;
    if (!attachment.url)
        return <span className="mt-1 block text-xs text-muted">{t('b2bQuotes.desk.attachmentUnavailable')}</span>;
    const isImage = attachment.mimeType?.startsWith('image/') ?? false;
    return (
        <a
            className="mt-2 flex w-fit items-center gap-2 text-xs font-semibold text-primary no-underline hover:underline dark:text-night-accent"
            href={attachment.url}
            rel="noreferrer"
            target="_blank"
        >
            {isImage ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta do bucket privado.
                <img
                    alt={t('b2bQuotes.desk.attachmentPhoto')}
                    className="h-16 w-16 rounded-md border border-line object-cover dark:border-night-line"
                    src={attachment.url}
                />
            ) : (
                <Paperclip aria-hidden className="h-4 w-4" />
            )}
            <span>
                {isImage ? t('b2bQuotes.desk.attachmentPhoto') : t('b2bQuotes.desk.attachmentFile')} · {size}
            </span>
        </a>
    );
}
