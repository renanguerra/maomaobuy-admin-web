'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import {
    brl,
    type DeclarationGroupInput,
    type ThreeCqComposition,
    type VitrineDeclarationSummary,
} from '@/types/carrier';
import { loadVitrineOptions } from './VitrinePicker';

/**
 * As linhas do pedido na 3CQ (08/12/2026): a padrão (cada produto pelo
 * produto da maoVitrine dele) ou a montada à mão, para dividir unidades ou
 * juntar produtos num kit. Gravada no pacote; vale para a cotação do
 * imposto e para criar o envio.
 */
export function DeclarationComposition({
    packageId,
    composition,
    onChanged,
    readOnly = false,
}: {
    packageId: string;
    composition: ThreeCqComposition;
    onChanged: () => void;
    readOnly?: boolean;
}) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [editing, setEditing] = useState(false);
    const [resetting, setResetting] = useState(false);

    async function reset() {
        setResetting(true);
        try {
            const result = await api<{ notice: string | null }>(`/packages/${packageId}/declaration-composition`, {
                method: 'PUT',
                body: JSON.stringify({ groups: null }),
            });
            notify(
                result.notice
                    ? { tone: 'warning', title: t('threeCq.composition.resetDone'), description: result.notice }
                    : { tone: 'success', title: t('threeCq.composition.resetDone') },
            );
            onChanged();
        } catch (err) {
            notify({ tone: 'danger', title: err instanceof ApiError ? err.message : t('common.errors.generic') });
        } finally {
            setResetting(false);
        }
    }

    return (
        <section className="grid gap-2 rounded-lg border border-line p-3 dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                    {t('threeCq.composition.title')}
                </h3>
                <StatusPill tone={composition.custom ? 'info' : 'neutral'}>
                    {t(composition.custom ? 'threeCq.composition.custom' : 'threeCq.composition.standard')}
                </StatusPill>
                {!readOnly && (
                    <span className="ml-auto flex flex-wrap gap-2">
                        {composition.custom && (
                            <Button
                                disabled={resetting}
                                loading={resetting}
                                onClick={() => void reset()}
                                size="small"
                                type="button"
                                variant="ghost"
                            >
                                {t('threeCq.composition.reset')}
                            </Button>
                        )}
                        <Button
                            disabled={composition.units.length === 0}
                            onClick={() => setEditing(true)}
                            size="small"
                            type="button"
                            variant="secondary"
                        >
                            {t('threeCq.composition.edit')}
                        </Button>
                    </span>
                )}
            </div>
            <p className="m-0 text-xs text-muted dark:text-night-muted">{t('threeCq.composition.description')}</p>
            {composition.problem ? (
                <Alert tone="danger">
                    <p>{composition.problem}</p>
                </Alert>
            ) : (
                <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
                    {composition.lines.map((line, index) => (
                        <li className="grid gap-0.5" key={`${line.vitrineProductId ?? 'none'}-${index}`}>
                            <span className="flex flex-wrap items-baseline gap-x-2">
                                <strong className="tabular-nums">{line.quantity}×</strong>
                                <span className="font-semibold">
                                    {line.vitrineTitle ?? (line.synced ? line.title : t('threeCq.composition.noVitrine'))}
                                </span>
                                {line.priceBrlCents !== null && (
                                    <span className="tabular-nums text-muted dark:text-night-muted">
                                        {brl(line.priceBrlCents)}
                                    </span>
                                )}
                                {!line.synced && (
                                    <StatusPill tone="warning">{t('threeCq.composition.notSynced')}</StatusPill>
                                )}
                            </span>
                            <span className="text-xs text-muted dark:text-night-muted">
                                {t('threeCq.composition.covers', {
                                    items: line.members
                                        .map((member) =>
                                            member.quantity > 1 ? `${member.label} ×${member.quantity}` : member.label,
                                        )
                                        .join(' + '),
                                })}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            {editing && (
                <CompositionEditor
                    composition={composition}
                    onClose={() => setEditing(false)}
                    onSaved={(notice) => {
                        setEditing(false);
                        notify(
                            notice
                                ? { tone: 'warning', title: t('threeCq.composition.saved'), description: notice }
                                : { tone: 'success', title: t('threeCq.composition.saved') },
                        );
                        onChanged();
                    }}
                    packageId={packageId}
                />
            )}
        </section>
    );
}

interface DraftGroup {
    key: number;
    vitrineProductId: string;
    quantity: string;
    members: Record<string, string>;
}

/** Começa do que está gravado, ou da composição padrão de agora. */
function initialGroups(composition: ThreeCqComposition): DraftGroup[] {
    const source: { vitrineProductId: string | null; quantity: number; members: { unitKey: string; quantity: number }[] }[] =
        composition.groups ?? composition.lines;
    return source.map((group, index) => ({
        key: index,
        vitrineProductId: group.vitrineProductId ?? '',
        quantity: String(group.quantity),
        members: Object.fromEntries(group.members.map((member) => [member.unitKey, String(member.quantity)])),
    }));
}

const count = (value: string | undefined) => {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
};

function CompositionEditor({
    packageId,
    composition,
    onClose,
    onSaved,
}: {
    packageId: string;
    composition: ThreeCqComposition;
    onClose: () => void;
    onSaved: (notice: string | null) => void;
}) {
    const { t } = useTranslation();
    const [groups, setGroups] = useState<DraftGroup[]>(() => initialGroups(composition));
    const [options, setOptions] = useState<VitrineDeclarationSummary[]>();
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string>();

    useEffect(() => {
        loadVitrineOptions()
            .then(setOptions)
            .catch((err: unknown) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [t]);

    const used = useMemo(() => {
        const totals = new Map<string, number>();
        for (const group of groups)
            for (const [unitKey, value] of Object.entries(group.members))
                totals.set(unitKey, (totals.get(unitKey) ?? 0) + count(value));
        return totals;
    }, [groups]);

    const missing = composition.units.filter((unit) => (used.get(unit.unitKey) ?? 0) < unit.quantity);
    const over = composition.units.filter((unit) => (used.get(unit.unitKey) ?? 0) > unit.quantity);
    const noVitrine = groups.some((group) => !group.vitrineProductId);
    const noMembers = groups.some((group) => Object.values(group.members).every((value) => count(value) === 0));
    const badQuantity = groups.some((group) => count(group.quantity) === 0);
    const problems = [
        missing.length > 0
            ? t('threeCq.composition.left', {
                  items: missing
                      .map((unit) => `${unit.label} ×${unit.quantity - (used.get(unit.unitKey) ?? 0)}`)
                      .join(', '),
              })
            : null,
        over.length > 0
            ? t('threeCq.composition.over', {
                  items: over.map((unit) => `${unit.label} ×${(used.get(unit.unitKey) ?? 0) - unit.quantity}`).join(', '),
              })
            : null,
        noVitrine ? t('threeCq.composition.needVitrine') : null,
        noMembers ? t('threeCq.composition.needMembers') : null,
    ].filter((problem): problem is string => problem !== null);

    function update(key: number, change: (group: DraftGroup) => DraftGroup) {
        setGroups((current) => current.map((group) => (group.key === key ? change(group) : group)));
    }

    function addGroup() {
        setGroups((current) => [
            ...current,
            {
                key: Math.max(-1, ...current.map((group) => group.key)) + 1,
                vitrineProductId: '',
                quantity: '1',
                members: {},
            },
        ]);
    }

    async function save() {
        const payload: DeclarationGroupInput[] = groups.map((group) => ({
            vitrineProductId: group.vitrineProductId,
            quantity: count(group.quantity),
            members: Object.entries(group.members)
                .map(([unitKey, value]) => ({ unitKey, quantity: count(value) }))
                .filter((member) => member.quantity > 0),
        }));
        setSaving(true);
        setError(undefined);
        try {
            const result = await api<{ notice: string | null }>(`/packages/${packageId}/declaration-composition`, {
                method: 'PUT',
                body: JSON.stringify({ groups: payload }),
            });
            onSaved(result.notice);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.actions.cancel')}
            description={t('threeCq.composition.editorDescription')}
            footer={
                <>
                    <Button disabled={saving} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        disabled={saving || groups.length === 0 || problems.length > 0 || badQuantity}
                        loading={saving}
                        onClick={() => void save()}
                        type="button"
                    >
                        {t('threeCq.composition.save')}
                    </Button>
                </>
            }
            onClose={onClose}
            open
            size="large"
            title={t('threeCq.composition.editorTitle')}
        >
            <div className="grid gap-3">
                {groups.map((group, index) => (
                    <fieldset className="grid gap-2 rounded-lg border border-line p-3 dark:border-night-line" key={group.key}>
                        <legend className="px-1 text-xs font-semibold text-muted dark:text-night-muted">
                            {t('threeCq.composition.line', { n: index + 1 })}
                        </legend>
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-end">
                            <Select
                                label={t('threeCq.composition.vitrine')}
                                onChange={(event) =>
                                    update(group.key, (current) => ({ ...current, vitrineProductId: event.target.value }))
                                }
                                options={(options ?? []).map((option) => ({
                                    value: option.id,
                                    label: `${option.title} · ${brl(option.priceBrlCents)}${option.synced ? '' : ` (${t('vitrinePicker.notSyncedShort')})`}`,
                                }))}
                                placeholderOption={options ? t('threeCq.composition.vitrinePlaceholder') : t('vitrinePicker.loading')}
                                value={group.vitrineProductId}
                            />
                            <Input
                                inputMode="numeric"
                                label={t('threeCq.composition.quantity')}
                                min={1}
                                onChange={(event) =>
                                    update(group.key, (current) => ({ ...current, quantity: event.target.value }))
                                }
                                type="number"
                                value={group.quantity}
                            />
                            <Button
                                aria-label={t('threeCq.composition.removeLine')}
                                onClick={() => setGroups((current) => current.filter((row) => row.key !== group.key))}
                                size="small"
                                title={t('threeCq.composition.removeLine')}
                                type="button"
                                variant="ghost"
                            >
                                <Trash2 aria-hidden className="h-4 w-4" />
                            </Button>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {composition.units.map((unit) => {
                                const mine = count(group.members[unit.unitKey]);
                                const left = unit.quantity - (used.get(unit.unitKey) ?? 0);
                                return (
                                    <Input
                                        inputMode="numeric"
                                        key={unit.unitKey}
                                        label={t('threeCq.composition.unitsFromItem', {
                                            label: unit.label,
                                            left: Math.max(0, left),
                                            total: unit.quantity,
                                        })}
                                        max={mine + Math.max(0, left)}
                                        min={0}
                                        onChange={(event) =>
                                            update(group.key, (current) => ({
                                                ...current,
                                                members: { ...current.members, [unit.unitKey]: event.target.value },
                                            }))
                                        }
                                        type="number"
                                        value={group.members[unit.unitKey] ?? '0'}
                                    />
                                );
                            })}
                        </div>
                    </fieldset>
                ))}
                {composition.units.length === 0 && (
                    <p className="m-0 text-sm text-muted dark:text-night-muted">{t('threeCq.composition.empty')}</p>
                )}
                <div>
                    <Button onClick={addGroup} size="small" type="button" variant="secondary">
                        <Plus aria-hidden className="h-4 w-4" />
                        {t('threeCq.composition.addLine')}
                    </Button>
                </div>
                {problems.length > 0 && (
                    <Alert tone="warning">
                        <ul className="m-0 grid gap-1 pl-4">
                            {problems.map((problem) => (
                                <li key={problem}>{problem}</li>
                            ))}
                        </ul>
                    </Alert>
                )}
                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
            </div>
        </Modal>
    );
}
