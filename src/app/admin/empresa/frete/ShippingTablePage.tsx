'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { EmptyState } from '@/components/admin/EmptyState';
import { FreightTabs } from '@/components/admin/FreightTabs';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import { kilograms } from '@/types/carrier';
import {
    canWriteShippingTable,
    yuan,
    type ShippingModality,
    type ShippingRateLine,
    type ShippingTable,
} from '@/types/shipping-table';
import { ApiCheckDialog } from './ApiCheckDialog';
import { LearnedRateDialog } from './LearnedRateDialog';
import { ModalityDialog } from './ModalityDialog';
import { usePricingSummary } from './PricingEditor';
import { RateLineDialog, type RateLinePreset } from './RateLineDialog';

type Editing =
    | { type: 'modality'; modality: ShippingModality | null }
    | { type: 'line'; line: ShippingRateLine | null; preset?: RateLinePreset }
    | { type: 'api'; line: ShippingRateLine }
    | { type: 'learned'; line: ShippingRateLine };

/** Carrega a tabela de frete; as abas Simular e Transportadoras usam também. */
export function useShippingTable() {
    const { t } = useTranslation();
    const [table, setTable] = useState<ShippingTable>();
    const [error, setError] = useState<string>();
    const load = useCallback(() => {
        api<ShippingTable>('/shipping-table')
            .then((loaded) => {
                setTable(loaded);
                setError(undefined);
            })
            .catch((err) => setError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [t]);
    useEffect(() => {
        load();
    }, [load]);
    return { table, error, load };
}

/**
 * Modalidades e linhas (30/11/2026): cada modalidade com as linhas dela
 * dentro. Toda linha tem transportadora e modalidade; escolher a linha no
 * pacote é escolher as duas. O site mostra, por modalidade ativa, a linha
 * ativa mais barata que aceita o volume, com a margem de frete.
 */
export function ShippingTablePage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const { admin } = useAdminAccountAuth();
    const canWrite = canWriteShippingTable(admin?.role);
    const { table, error, load } = useShippingTable();
    // Vindo de Transportadoras ("Cadastrar" numa linha da conta): abre o formulário já preenchido.
    const [editing, setEditing] = useState<Editing | undefined>(() => {
        if (typeof window === 'undefined') return undefined;
        const params = new URLSearchParams(window.location.search);
        const code = params.get('westlink');
        if (!code) return undefined;
        return {
            type: 'line',
            line: null,
            preset: { integration: 'WESTLINK', code, originalName: params.get('nome') ?? undefined },
        };
    });

    useEffect(() => {
        if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    }, []);

    const incomplete = useMemo(() => (table?.lines ?? []).filter((line) => line.needsCompletion), [table]);

    function saved() {
        setEditing(undefined);
        notify({ tone: 'success', title: t('shippingTable.page.saved') });
        load();
    }

    const markup = table ? `${(table.markupBasisPoints / 100).toLocaleString('pt-BR')}%` : '';
    const rowProps = { canWrite, onEdit: (edit: Editing) => setEditing(edit) };

    return (
        <div className="grid gap-6">
            <FreightTabs />
            <PageHeader
                description={t('shippingTable.page.description', { markup })}
                title={t('shippingTable.page.title')}
                actions={
                    canWrite && table ? (
                        <div className="flex flex-wrap gap-2">
                            <Button
                                leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => setEditing({ type: 'modality', modality: null })}
                                size="small"
                                variant="secondary"
                            >
                                {t('shippingTable.page.newModality')}
                            </Button>
                            <Button
                                disabled={table.modalities.length === 0 || table.carriers.length === 0}
                                leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => setEditing({ type: 'line', line: null })}
                                size="small"
                            >
                                {t('shippingTable.page.newLine')}
                            </Button>
                        </div>
                    ) : undefined
                }
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}
            {!canWrite && table && (
                <Alert tone="info" title={t('shippingTable.page.title')}>
                    <p>{t('shippingTable.page.readOnly')}</p>
                </Alert>
            )}
            {table && table.carriers.length === 0 && (
                <Alert tone="warning" title={t('shippingTable.page.noCarriersTitle')}>
                    <p>{t('shippingTable.page.noCarriers')}</p>
                </Alert>
            )}
            {!table && !error && <SkeletonCards label={t('shippingTable.page.title')} />}

            {table && incomplete.length > 0 && (
                <SectionCard
                    description={t('shippingTable.lines.incompleteHint')}
                    flush
                    icon={<AlertTriangle aria-hidden="true" />}
                    title={t('shippingTable.lines.incompleteTitle', { count: incomplete.length })}
                >
                    <ul className="m-0 list-none p-0">
                        {incomplete.map((line) => (
                            <LineRow key={line.id} line={line} {...rowProps} />
                        ))}
                    </ul>
                </SectionCard>
            )}

            {table && table.modalities.length === 0 && <EmptyState title={t('shippingTable.modalities.empty')} />}

            {table?.modalities.map((modality) => {
                const lines = table.lines.filter((line) => line.modalityId === modality.id && !line.needsCompletion);
                return (
                    <SectionCard
                        action={
                            canWrite ? (
                                <span className="inline-flex flex-wrap gap-1">
                                    <Button
                                        disabled={table.carriers.length === 0}
                                        leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                                        onClick={() =>
                                            setEditing({
                                                type: 'line',
                                                line: null,
                                                preset: { modalityId: modality.id },
                                            })
                                        }
                                        size="small"
                                        variant="ghost"
                                    >
                                        {t('shippingTable.modalities.addLine')}
                                    </Button>
                                    <Button
                                        onClick={() => setEditing({ type: 'modality', modality })}
                                        size="small"
                                        variant="ghost"
                                    >
                                        {t('shippingTable.page.edit')}
                                    </Button>
                                </span>
                            ) : undefined
                        }
                        description={
                            <span className="flex flex-wrap items-center gap-2">
                                <span className="mm-data text-xs">{modality.code}</span>
                                <StatusPill tone={modality.isActive ? 'success' : 'neutral'}>
                                    {modality.isActive
                                        ? t('shippingTable.status.active')
                                        : t('shippingTable.status.inactive')}
                                </StatusPill>
                                <span
                                    className={
                                        modality.activeLineCount === 0
                                            ? 'font-semibold text-amber-700 dark:text-night-warning'
                                            : undefined
                                    }
                                >
                                    {modality.activeLineCount === 0
                                        ? t('shippingTable.modalities.noLines')
                                        : t('shippingTable.modalities.lines', {
                                              active: modality.activeLineCount,
                                              total: modality.lineCount,
                                          })}
                                </span>
                                {modality.description && <span>{modality.description}</span>}
                            </span>
                        }
                        flush
                        key={modality.id}
                        title={modality.name}
                    >
                        {lines.length === 0 ? (
                            <p className="m-0 px-4 py-3 text-sm text-muted dark:text-night-muted">
                                {t('shippingTable.modalities.empty')}
                            </p>
                        ) : (
                            <ul className="m-0 list-none p-0">
                                {lines.map((line) => (
                                    <LineRow key={line.id} line={line} {...rowProps} />
                                ))}
                            </ul>
                        )}
                    </SectionCard>
                );
            })}

            {table && editing?.type === 'modality' && (
                <ModalityDialog
                    modality={editing.modality}
                    nextPosition={(table.modalities[table.modalities.length - 1]?.position ?? 0) + 1}
                    onClose={() => setEditing(undefined)}
                    onSaved={saved}
                />
            )}
            {table && editing?.type === 'line' && (
                <RateLineDialog
                    line={editing.line}
                    onClose={() => setEditing(undefined)}
                    onSaved={saved}
                    preset={editing.preset}
                    table={table}
                />
            )}
            {table && editing?.type === 'api' && (
                <ApiCheckDialog
                    configured={editing.line.integration ? table.apiConfigured[editing.line.integration] : false}
                    line={editing.line}
                    onChanged={() => load()}
                    onClose={() => setEditing(undefined)}
                />
            )}
            {editing?.type === 'learned' && (
                <LearnedRateDialog
                    canWrite={canWrite}
                    line={editing.line}
                    onChanged={() => load()}
                    onClose={() => setEditing(undefined)}
                />
            )}
        </div>
    );
}

/**
 * Uma linha: código e nome, transportadora (e API), quem entrega, preço,
 * peso e prazo. Em tela estreita os blocos empilham.
 */
function LineRow({
    line,
    canWrite,
    onEdit,
}: {
    line: ShippingRateLine;
    canWrite: boolean;
    onEdit: (edit: Editing) => void;
}) {
    const { t } = useTranslation();
    const summarize = usePricingSummary();
    const learned =
        line.pricing.kind === 'ON_REQUEST'
            ? line.learnedPricing && line.learnedPricing.samples >= line.pricing.minSamples
                ? t('shippingTable.learned.short', {
                      fixed: yuan(line.learnedPricing.fixedMinor),
                      perKg: yuan(line.learnedPricing.perKgMinor),
                      count: line.learnedPricing.samples,
                  })
                : t('shippingTable.learned.shortMissing', {
                      count: line.learnedPricing?.samples ?? 0,
                      needed: line.pricing.minSamples,
                  })
            : null;
    return (
        <li className="grid gap-2 border-b border-line px-4 py-3 text-sm last:border-0 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center dark:border-night-line">
            <div className="min-w-0">
                <p className="m-0">
                    <span className="mm-data font-semibold text-ink dark:text-night-text">{line.code}</span>{' '}
                    <span className="text-ink dark:text-night-text">{line.name}</span>
                </p>
                <span className="mt-1 flex flex-wrap gap-1">
                    {!line.isActive && <StatusPill tone="neutral">{t('shippingTable.status.inactive')}</StatusPill>}
                    {line.isPreferred && <StatusPill tone="success">{t('shippingTable.status.preferred')}</StatusPill>}
                    {line.needsCompletion && (
                        <StatusPill tone="warning">{t('shippingTable.lines.toComplete')}</StatusPill>
                    )}
                    {line.destinationCountry !== 'BR' && (
                        <StatusPill hideDot tone="neutral">
                            {line.destinationCountry}
                        </StatusPill>
                    )}
                </span>
            </div>
            <div className="min-w-0">
                <p className="m-0 flex flex-wrap items-center gap-1.5 text-ink dark:text-night-text">
                    {line.supplierName ?? t('shippingTable.lines.noCarrier')}
                    {line.integration && (
                        <StatusPill hideDot tone="info">
                            {t('shippingTable.lines.api')}
                        </StatusPill>
                    )}
                    {line.taxMode === 'INCLUDED' && (
                        <StatusPill hideDot tone="success">
                            {t('shippingTable.lines.taxIncluded')}
                        </StatusPill>
                    )}
                </p>
                <p className="m-0 text-xs text-muted dark:text-night-muted">
                    {line.deliveryCarrier
                        ? t('shippingTable.lines.deliveredBy', { carrier: line.deliveryCarrier })
                        : t('shippingTable.lines.noDelivery')}
                    {line.needsCompletion && !line.modalityName ? ` · ${t('shippingTable.lines.noModalityShort')}` : ''}
                </p>
            </div>
            <div className="mm-data min-w-0">
                {summarize(line.pricing, line.currency)}
                {line.currency === 'USD' && (
                    <span className="block text-xs text-muted dark:text-night-muted">
                        {t('shippingTable.lines.usdLine', { margin: line.fxMarginBasisPoints / 100 })}
                    </span>
                )}
                {learned && <span className="block text-xs text-muted dark:text-night-muted">{learned}</span>}
            </div>
            <div className="text-xs text-muted dark:text-night-muted">
                <span className="mm-data block">
                    {t('shippingTable.lines.upTo', { weight: kilograms(line.maxWeightGrams) })}
                    {line.volumetricDivisor ? ` · ÷${line.volumetricDivisor}` : ''}
                </span>
                {t('carrier.channel.daysValue', { min: line.daysMin, max: line.daysMax })}
            </div>
            <div className="flex flex-wrap justify-end gap-1">
                <Button onClick={() => onEdit({ type: 'learned', line })} size="small" variant="ghost">
                    {t('shippingTable.learned.open')}
                </Button>
                {/* LTSD e Anjun não cotam pela API: a linha vale pela tabela. */}
                {canWrite && (line.integration === 'WESTLINK' || line.integration === '3CQ') && (
                    <Button onClick={() => onEdit({ type: 'api', line })} size="small" variant="ghost">
                        {t('shippingTable.api.check')}
                    </Button>
                )}
                {canWrite && (
                    <Button
                        onClick={() => onEdit({ type: 'line', line })}
                        size="small"
                        variant={line.needsCompletion ? 'secondary' : 'ghost'}
                    >
                        {line.needsCompletion ? t('shippingTable.lines.complete') : t('shippingTable.page.edit')}
                    </Button>
                )}
            </div>
        </li>
    );
}
