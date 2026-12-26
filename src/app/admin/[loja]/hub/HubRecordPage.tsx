'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import { canWrite } from '@/components/admin/AdminSidebar/roles';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { NotFoundInStore, useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api, ApiError } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import type { HubPayload, HubRecord } from '@/types/hub';
import { HubForm } from './HubForm';
import { HubPublishDialog } from './HubPublishDialog';
import { hubChangeValue, hubDay, hubItemTitle, hubTitleOf } from './hub-labels';

/** Revisão de um item: o que a fonte disse, o que muda no site e a decisão. */
export function HubRecordPage() {
    const { t } = useTranslation();
    const { id } = useParams<{ id: string }>();
    const [record, setRecord] = useState<HubRecord>();
    const [error, setError] = useState<{ missing: boolean }>();
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let active = true;
        api<HubRecord>(`/hub/records/${id}`)
            .then((loaded) => active && setRecord(loaded))
            .catch((err) => active && setError({ missing: err instanceof ApiError && err.status === 404 }));
        return () => {
            active = false;
        };
    }, [id, version]);

    if (error?.missing) return <NotFoundInStore listLabel={t('hub.back')} listPath="/admin/hub" />;
    if (error)
        return (
            <Alert tone="danger">
                <p>{t('hub.loadError')}</p>
            </Alert>
        );
    if (!record) return null;
    // Conteúdo novo (salvo, publicado) recomeça o formulário a partir dele.
    return (
        <HubRecordView
            key={`${record.hash}:${record.draft?.version ?? ''}:${record.publishedVersion ?? ''}`}
            onChanged={(next) => (next ? setRecord(next) : setVersion((value) => value + 1))}
            record={record}
        />
    );
}

type Decision = 'publish' | 'reject' | 'withdraw' | null;

function HubRecordView({
    record,
    onChanged,
}: {
    record: HubRecord;
    /** Sem o registro novo, a tela busca de novo. */
    onChanged: (next?: HubRecord) => void;
}) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const { current } = useAdminStore();
    const { admin } = useAdminAccountAuth();
    const canEdit = canWrite(admin?.role, 'hub');
    const canDecide = admin?.role === 'SUPERADMIN';
    const [payload, setPayload] = useState<HubPayload>(record.payload);
    const [reason, setReason] = useState('');
    const [decision, setDecision] = useState<Decision>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const dirty = JSON.stringify(payload) !== JSON.stringify(record.payload);
    const { draft } = record;

    async function save(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
            const next = await api<HubRecord>(`/hub/records/${record.id}/draft`, {
                method: 'PUT',
                body: JSON.stringify({ payload, expectedHash: record.hash, changeReason: reason }),
            });
            notify({ tone: 'success', title: t('hub.record.saved') });
            onChanged(next);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
        }
        setBusy(false);
    }

    const title = hubItemTitle(t, { ...record, title: hubTitleOf(record) });

    return (
        <div className="grid gap-6">
            <PageHeader
                actions={
                    canDecide && (
                        <>
                            {record.publishedVersion !== null && (
                                <Button onClick={() => setDecision('withdraw')} variant="dangerGhost">
                                    {t('hub.record.withdraw')}
                                </Button>
                            )}
                            {draft && (
                                <>
                                    <Button disabled={dirty} onClick={() => setDecision('reject')} variant="secondary">
                                        {t('hub.record.reject')}
                                    </Button>
                                    <Button
                                        disabled={dirty || record.problems.length > 0}
                                        onClick={() => setDecision('publish')}
                                    >
                                        {t('hub.record.publish')}
                                    </Button>
                                </>
                            )}
                        </>
                    )
                }
                backHref={storeHref(current?.slug ?? null, '/admin/hub')}
                backLabel={t('hub.back')}
                badge={
                    <StatusPill tone={draft ? 'warning' : record.publishedVersion !== null ? 'success' : 'neutral'}>
                        {draft
                            ? t('hub.draft', { version: draft.version })
                            : record.publishedVersion !== null
                              ? t('hub.published', { version: record.publishedVersion })
                              : t(record.withdrawnAt ? 'hub.withdrawn' : 'hub.noDraft')}
                    </StatusPill>
                }
                meta={t(`hub.kinds.${record.kind}`)}
                title={title}
            />
            {dirty && draft && (
                <Alert tone="info">
                    <p>{t('hub.record.saveFirst')}</p>
                </Alert>
            )}
            {draft && record.problems.length > 0 && (
                <Alert title={t('hub.record.problemsTitle')} tone="warning">
                    {record.problems.map((problem) => (
                        <p key={problem}>{problem}</p>
                    ))}
                </Alert>
            )}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
                <form className="min-w-0" onSubmit={(event) => void save(event)}>
                    <SectionCard title={t('hub.record.content')}>
                        <div className="grid gap-5">
                            <HubForm
                                disabled={!canEdit}
                                existing
                                images={record.images}
                                kind={record.kind}
                                onChange={setPayload}
                                productTitle={record.product?.title}
                                value={payload}
                            />
                            {error && (
                                <Alert tone="danger">
                                    <p>{error}</p>
                                </Alert>
                            )}
                            {canEdit && (
                                <div className="flex flex-wrap items-end gap-3">
                                    <Input
                                        fieldClassName="min-w-0 flex-1"
                                        label={t('hub.record.changeReason')}
                                        maxLength={300}
                                        onChange={(event) => setReason(event.target.value)}
                                        value={reason}
                                    />
                                    <Button disabled={!dirty && draft !== null} loading={busy} type="submit">
                                        {t('hub.record.save')}
                                    </Button>
                                </div>
                            )}
                        </div>
                    </SectionCard>
                </form>
                <div className="grid min-w-0 gap-6">
                    {record.changes.length > 0 && (
                        <SectionCard title={t('hub.record.changesTitle')}>
                            <dl className="m-0 grid gap-3 text-sm">
                                {record.changes.map((change) => (
                                    <div key={change.field}>
                                        <dt className="font-semibold">
                                            {t(`hub.fields.${change.field}` as Parameters<typeof t>[0])}
                                        </dt>
                                        <dd className="m-0 break-words text-muted dark:text-night-muted">
                                            {t('hub.record.changesFrom')}: {hubChangeValue(t, change, 'from')}
                                        </dd>
                                        <dd className="m-0 break-words">
                                            {t('hub.record.changesTo')}: {hubChangeValue(t, change, 'to')}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </SectionCard>
                    )}
                    <SectionCard title={t('hub.record.sourcesTitle')}>
                        <ul className="m-0 grid list-none gap-3 p-0 text-sm">
                            {record.payload.sources.map((source) => (
                                <li key={source.url}>
                                    <span className="font-semibold">{source.publisher}</span>{' '}
                                    <span className="text-muted dark:text-night-muted">
                                        {t(
                                            `hub.sources.types.${
                                                record.sourceTypes.find((item) => item.url === source.url)?.type ??
                                                'COMMUNITY'
                                            }`,
                                        )}
                                    </span>
                                    <a
                                        className="block break-all text-primary dark:text-night-accent"
                                        href={source.url}
                                        rel="noopener noreferrer nofollow"
                                        target="_blank"
                                    >
                                        {t('hub.record.openSource')}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </SectionCard>
                    {record.observations.length > 0 && (
                        <SectionCard title={t('hub.record.originTitle')}>
                            <ul className="m-0 grid list-none gap-4 p-0 text-sm">
                                {record.observations.map((item) => (
                                    <li key={item.id}>
                                        <p className="m-0 font-semibold break-words" lang="zh">
                                            {item.payload.originalTitle}
                                        </p>
                                        <p className="m-0 text-xs text-muted dark:text-night-muted">
                                            {t('hub.record.capturedAt', { date: hubDay(item.capturedAt) })}
                                        </p>
                                        <ul className="m-0 mt-1 list-disc pl-4 text-xs break-words">
                                            {item.payload.claims
                                                ?.filter((claim) => claim.evidence)
                                                .map((claim) => (
                                                    <li key={claim.field}>
                                                        <span lang="zh">{claim.evidence}</span> ({claim.value})
                                                    </li>
                                                ))}
                                        </ul>
                                    </li>
                                ))}
                            </ul>
                        </SectionCard>
                    )}
                    <SectionCard title={t('hub.record.historyTitle')}>
                        <ol className="m-0 grid list-none gap-3 p-0 text-sm">
                            {record.revisions.map((item) => (
                                <li key={item.version}>
                                    <span className="font-semibold">
                                        {t('hub.record.version', { version: item.version })}
                                    </span>{' '}
                                    <span className="text-muted dark:text-night-muted">
                                        {t(`hub.record.statuses.${item.status}`)}
                                        {item.decidedAt && ` · ${new Date(item.decidedAt).toLocaleDateString('pt-BR')}`}
                                    </span>
                                    {(item.decisionReason ?? item.changeReason) && (
                                        <span className="block break-words text-muted dark:text-night-muted">
                                            {item.decisionReason ?? item.changeReason}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </SectionCard>
                </div>
            </div>
            {decision === 'publish' && (
                <HubPublishDialog
                    items={[{ recordId: record.id, hash: record.hash }]}
                    onClose={() => setDecision(null)}
                    onDone={() => {
                        setDecision(null);
                        onChanged();
                    }}
                />
            )}
            {(decision === 'reject' || decision === 'withdraw') && (
                <ReasonDialog
                    kind={decision}
                    onClose={() => setDecision(null)}
                    onDone={() => {
                        setDecision(null);
                        onChanged();
                    }}
                    record={record}
                />
            )}
        </div>
    );
}

function ReasonDialog({
    kind,
    record,
    onClose,
    onDone,
}: {
    kind: 'reject' | 'withdraw';
    record: HubRecord;
    onClose: () => void;
    onDone: () => void;
}) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [idempotencyKey] = useState(() => crypto.randomUUID());
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();

    async function submit() {
        setBusy(true);
        setError(undefined);
        try {
            await api(`/hub/records/${record.id}/${kind}`, {
                method: 'POST',
                body: JSON.stringify(kind === 'reject' ? { hash: record.hash, reason } : { idempotencyKey, reason }),
            });
            notify({
                tone: 'success',
                title: t(kind === 'reject' ? 'hub.record.rejectedToast' : 'hub.record.withdrawnToast'),
            });
            onDone();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
            setBusy(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.actions.cancel')}
            description={kind === 'withdraw' ? t('hub.record.withdrawBody') : undefined}
            footer={
                <>
                    <Button onClick={onClose} variant="secondary">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        disabled={reason.trim().length < 3}
                        loading={busy}
                        onClick={() => void submit()}
                        variant="danger"
                    >
                        {t(kind === 'reject' ? 'hub.record.reject' : 'hub.record.withdraw')}
                    </Button>
                </>
            }
            onClose={onClose}
            open
            title={t(kind === 'reject' ? 'hub.record.rejectTitle' : 'hub.record.withdrawTitle')}
        >
            <div className="grid gap-4">
                <Textarea
                    label={t('hub.record.reason')}
                    maxLength={500}
                    onChange={(event) => setReason(event.target.value)}
                    required
                    rows={3}
                    value={reason}
                />
                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
            </div>
        </Modal>
    );
}
