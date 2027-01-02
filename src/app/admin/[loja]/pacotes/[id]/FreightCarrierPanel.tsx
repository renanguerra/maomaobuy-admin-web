'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/admin/Alert';
import { AnjunPortalSession } from '@/components/admin/AnjunPortal/AnjunPortalSession';
import { ThreeCqLinkSummary } from '@/components/admin/ThreeCq/ThreeCqLink';
import { DeclarationComposition } from '@/components/admin/ThreeCq/DeclarationComposition';
import { VitrineDeclaration, VitrinePicker } from '@/components/admin/ThreeCq/VitrinePicker';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { cny } from '@/types/api';
import {
    brl,
    carrierMoney,
    type CarrierDraft,
    type CarrierParcel,
    type CarrierQuote,
    type CarrierQuoteLine,
    type CarrierTaxBasis,
    type CarrierTaxEstimate,
} from '@/types/carrier';
import type { DispatchLine } from '@/types/shipping-table';

type QuoteState =
    | { state: 'idle' }
    | { state: 'loading' }
    | { state: 'done'; line: CarrierQuoteLine | null; warnings: string[] }
    | { state: 'failed'; message: string };

interface FreightCarrierPanelProps {
    packageId: string;
    line: DispatchLine;
    /** Peso e medidas válidos; `null` enquanto o formulário não fecha. */
    parcel: CarrierParcel | null;
    /** Custo de agora (fen), o que vai ser salvo. */
    cost: string;
    /** Custo pela tabela da linha (fen), quando a tabela deu número. */
    tableAmountMinor: string | null;
    /** A API cotou em yuan: o diálogo usa esse custo enquanto ninguém digitou. */
    onApiCost: (amountMinor: string) => void;
    onUseCost: (amountMinor: string) => void;
    /** Motivo que impede salvar (linha recusa, produto sem vínculo), ou `null`. */
    onBlockingChange: (reason: string | null) => void;
    /** Imposto estimado (fen) da linha que cobra junto, para a prévia de quem chama. */
    onTaxEstimate?: (amountMinor: string | null) => void;
    /** Base do imposto escolhida (Anjun); vai no `carrierTaxBasis` ao salvar. */
    taxBasis?: CarrierTaxBasis;
    onTaxBasisChange?: (basis: CarrierTaxBasis) => void;
}

/**
 * Parte do "Definir frete" que fala com a transportadora (03/12/2026): a
 * cotação da API ao lado da tabela e, na linha que cobra o imposto junto
 * (3CQ, Anjun), o resumo frete + imposto = total. Só a 3CQ tem produtos
 * vinculados; a Anjun calcula pelo preço pago, na base que a equipe escolhe, e
 * mostra a sessão do portal dela.
 */
export function FreightCarrierPanel({
    packageId,
    line,
    parcel,
    cost,
    tableAmountMinor,
    onApiCost,
    onUseCost,
    onBlockingChange,
    onTaxEstimate,
    taxBasis = 'TABLE',
    onTaxBasisChange,
}: FreightCarrierPanelProps) {
    const { t } = useTranslation();
    const withTax = line.taxMode === 'WITH_FREIGHT';
    const isThreeCq = withTax && line.integration === '3CQ';
    const isAnjun = withTax && line.integration === 'ANJUN';
    const [quote, setQuote] = useState<{ key: string; value: QuoteState }>();
    const [draft, setDraft] = useState<CarrierDraft>();
    const [draftError, setDraftError] = useState<string>();
    const [reload, setReload] = useState(0);

    const parcelKey = parcel
        ? [parcel.weightGrams, parcel.lengthMillimeters, parcel.widthMillimeters, parcel.heightMillimeters].join('|')
        : '';
    const requestKey = `${line.id}|${parcelKey}|${reload}`;
    // Só linha com API tem o que cotar aqui (as outras ficam com a tabela).
    const quotable = Boolean(line.integration) && parcel !== null;
    const quoteState: QuoteState = !quotable
        ? { state: 'idle' }
        : quote?.key === requestKey
          ? quote.value
          : { state: 'loading' };

    // Cotação do pacote nesta linha: tabela + API (com o CEP do cliente),
    // recusa pelo documento e, na 3CQ, o imposto pela fórmula.
    useEffect(() => {
        if (!quotable) return;
        let current = true;
        const timer = setTimeout(() => {
            api<CarrierQuote>(`/packages/${packageId}/carrier-quotes`, {
                method: 'POST',
                // Só a linha escolhida: uma chamada à API, não uma por linha.
                body: JSON.stringify({ parcel, cargoType: 'GENERAL', withApi: true, lineId: line.id }),
            })
                .then((result) => {
                    if (!current) return;
                    const found = result.lines.find((candidate) => candidate.lineId === line.id) ?? null;
                    setQuote({
                        key: requestKey,
                        value: { state: 'done', line: found, warnings: result.warnings ?? [] },
                    });
                    // Já em yuan, mesmo quando a API cota em reais (3CQ).
                    if (found?.apiCostAmountMinor) onApiCost(found.apiCostAmountMinor);
                })
                .catch((error: unknown) => {
                    if (!current) return;
                    setQuote({
                        key: requestKey,
                        value: {
                            state: 'failed',
                            message: error instanceof ApiError ? error.message : t('common.errors.generic'),
                        },
                    });
                });
        }, 500);
        return () => {
            current = false;
            clearTimeout(timer);
        };
        // A chave resume linha, peso, medidas e recargas.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestKey, quotable]);

    const loadDraft = useCallback(() => {
        api<CarrierDraft>(`/packages/${packageId}/carrier-shipments/draft`)
            .then((loaded) => {
                setDraft(loaded);
                setDraftError(undefined);
            })
            .catch((error: unknown) =>
                setDraftError(error instanceof ApiError ? error.message : t('common.errors.generic')),
            );
    }, [packageId, t]);

    useEffect(() => {
        if (isThreeCq) loadDraft();
    }, [isThreeCq, loadDraft]);

    const quoted = quoteState.state === 'done' ? quoteState.line : null;
    const threeCq = draft?.threeCq ?? null;
    const composition = threeCq?.composition ?? null;
    // Com as linhas montadas à mão, o vínculo de cada produto não conta.
    const missingSaleUrl = composition?.custom
        ? 0
        : (threeCq?.items ?? []).filter((entry) => entry.link && !entry.link.saleUrl).length;
    const blocking =
        quoted && !quoted.table && quoted.tableRejection
            ? quoted.tableRejection
            : isThreeCq && composition?.problem
              ? composition.problem
              : isThreeCq && threeCq && threeCq.unlinkedCount > 0
              ? t('packages.detail.dialogs.shipment.carrier.blockUnlinked', { count: threeCq.unlinkedCount })
              : isThreeCq && missingSaleUrl > 0
                ? t('packages.detail.dialogs.shipment.carrier.blockSaleUrl', { count: missingSaleUrl })
                : // Sem imposto calculado o backend recusa ao salvar.
                  isAnjun && quoted?.taxEstimate && !quoted.taxEstimate.amountMinor
                  ? quoted.taxEstimate.reason
                  : null;

    useEffect(() => {
        onBlockingChange(blocking);
    }, [blocking, onBlockingChange]);
    // Trocar para uma linha sem painel não pode deixar o Salvar preso.
    useEffect(() => () => onBlockingChange(null), [onBlockingChange]);

    // Margem de hoje, lida da própria cotação (cliente ÷ custo sugerido).
    const markup =
        quoted?.customerAmountMinor && quoted.suggestedCostAmountMinor && Number(quoted.suggestedCostAmountMinor) > 0
            ? Number(quoted.customerAmountMinor) / Number(quoted.suggestedCostAmountMinor)
            : null;
    const customerFreight = markup !== null && Number(cost) > 0 ? Math.ceil(Number(cost) * markup) : null;
    const taxOptions = quoted?.taxEstimate?.options ?? [];
    const tax = taxOptions.find((option) => option.basis === taxBasis) ?? quoted?.taxEstimate ?? null;
    const taxAmount = tax?.amountMinor ?? null;
    useEffect(() => {
        onTaxEstimate?.(taxAmount);
    }, [taxAmount, onTaxEstimate]);
    useEffect(() => () => onTaxEstimate?.(null), [onTaxEstimate]);

    return (
        <div className="grid gap-3 sm:col-span-2">
            {line.integration === 'ANJUN' && (
                <AnjunPortalSession onOnline={() => setReload((value) => value + 1)} refreshKey={quote?.key} />
            )}

            {line.integration && (
                <CostComparison
                    byZone={line.integration === 'ANJUN'}
                    cost={cost}
                    onUseCost={onUseCost}
                    quoteState={quoteState}
                    tableAmountMinor={tableAmountMinor}
                />
            )}

            {isThreeCq && (
                <section className="grid gap-2 rounded-lg border border-line p-3 dark:border-night-line">
                    <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                        {t('packages.detail.dialogs.shipment.carrier.productsTitle')}
                    </h3>
                    {draftError ? (
                        <Alert tone="danger">
                            <p>{draftError}</p>
                        </Alert>
                    ) : !draft ? (
                        <p className="m-0 text-sm text-muted dark:text-night-muted">{t('common.loading')}</p>
                    ) : (
                        <ul className="m-0 grid list-none gap-2 p-0">
                            {draft.items.map((item) => (
                                <ProductRow
                                    byComposition={Boolean(composition?.custom)}
                                    entry={threeCq?.items.find((entry) => entry.lineKey === item.lineKey) ?? null}
                                    item={item}
                                    key={item.lineKey}
                                    onLinked={() => {
                                        loadDraft();
                                        setReload((value) => value + 1);
                                    }}
                                />
                            ))}
                        </ul>
                    )}
                    {composition && (
                        <DeclarationComposition
                            composition={composition}
                            onChanged={() => {
                                loadDraft();
                                setReload((value) => value + 1);
                            }}
                            packageId={packageId}
                        />
                    )}
                    {threeCq && threeCq.warnings.length > 0 && (
                        <Alert tone="warning">
                            <ul className="m-0 grid gap-1 pl-4">
                                {threeCq.warnings.map((warning) => (
                                    <li key={warning}>{warning}</li>
                                ))}
                            </ul>
                        </Alert>
                    )}
                </section>
            )}

            {quoteState.state === 'done' && quoteState.warnings.length > 0 && (
                <Alert tone="warning">
                    {quoteState.warnings.map((warning) => (
                        <p key={warning}>{warning}</p>
                    ))}
                </Alert>
            )}

            {taxOptions.length > 1 && (
                <TaxBasisChoice onChange={onTaxBasisChange} options={taxOptions} value={taxBasis} />
            )}

            {withTax && (
                <Summary
                    byFormula={isAnjun}
                    customerFreight={customerFreight}
                    loading={quoteState.state === 'loading'}
                    tax={tax}
                />
            )}

            {blocking && (
                <Alert tone="danger">
                    <p>{blocking}</p>
                </Alert>
            )}
        </div>
    );
}

/** Tabela e API lado a lado; o custo usado é o do campo abaixo. */
function CostComparison({
    byZone,
    quoteState,
    tableAmountMinor,
    cost,
    onUseCost,
}: {
    /** Anjun: o segundo preço é o do CEP, do portal ou da conta do backend. */
    byZone: boolean;
    quoteState: QuoteState;
    tableAmountMinor: string | null;
    cost: string;
    onUseCost: (amountMinor: string) => void;
}) {
    const { t } = useTranslation();
    const quoted = quoteState.state === 'done' ? quoteState.line : null;
    // Custo pela API em yuan (a 3CQ pode cotar em reais: o backend converte).
    const apiAny = quoted?.apiCostAmountMinor ?? null;
    const diff =
        apiAny && tableAmountMinor && Number(tableAmountMinor) > 0
            ? Math.round(((Number(apiAny) - Number(tableAmountMinor)) / Number(tableAmountMinor)) * 100)
            : null;

    const apiText =
        quoteState.state === 'loading'
            ? t('packages.detail.dialogs.shipment.carrier.apiLoading')
            : quoteState.state === 'failed'
              ? quoteState.message
              : quoted?.api
                ? quoted.api.currency !== 'CNY' && apiAny
                    ? `${cny(apiAny)} (${carrierMoney(quoted.api.amountMinor, quoted.api.currency)})`
                    : carrierMoney(quoted.api.amountMinor, quoted.api.currency)
                : quoted?.apiError
                  ? quoted.apiError
                  : t('packages.detail.dialogs.shipment.carrier.apiNone');

    return (
        <section className="grid gap-2 rounded-lg border border-line p-3 dark:border-night-line">
            <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                {t('packages.detail.dialogs.shipment.carrier.costTitle')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
                <CostOption
                    active={tableAmountMinor !== null && tableAmountMinor === cost}
                    label={t('packages.detail.dialogs.shipment.carrier.table')}
                    note={t('packages.detail.dialogs.shipment.carrier.tableNote')}
                    onUse={tableAmountMinor ? () => onUseCost(tableAmountMinor) : undefined}
                    value={tableAmountMinor ? cny(tableAmountMinor) : t('common.dash')}
                />
                <CostOption
                    active={apiAny !== null && apiAny === cost}
                    label={t(
                        !byZone
                            ? 'packages.detail.dialogs.shipment.carrier.api'
                            : quoted?.api?.live
                              ? 'packages.detail.dialogs.shipment.carrier.zonePortal'
                              : 'packages.detail.dialogs.shipment.carrier.zoneLocal',
                    )}
                    note={
                        diff !== null
                            ? t('packages.detail.dialogs.shipment.carrier.apiDiff', {
                                  diff: `${diff > 0 ? '+' : ''}${diff}%`,
                              })
                            : t('packages.detail.dialogs.shipment.carrier.apiNote')
                    }
                    onUse={apiAny ? () => onUseCost(apiAny) : undefined}
                    tone={quoteState.state === 'failed' || (!quoted?.api && quoted?.apiError) ? 'danger' : undefined}
                    value={apiText}
                />
            </div>
        </section>
    );
}

function CostOption({
    label,
    value,
    note,
    active,
    onUse,
    tone,
}: {
    label: string;
    value: string;
    note: string;
    active: boolean;
    onUse?: () => void;
    tone?: 'danger';
}) {
    const { t } = useTranslation();
    return (
        <div
            className={`grid min-w-0 gap-1 rounded-md border p-2 ${
                active ? 'border-brand-300 dark:border-night-accent/40' : 'border-line dark:border-night-line'
            }`}
        >
            <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-muted dark:text-night-muted">{label}</span>
                {active ? (
                    <span className="text-xs font-semibold text-primary dark:text-night-accent">
                        {t('packages.detail.dialogs.shipment.carrier.inUse')}
                    </span>
                ) : (
                    onUse && (
                        <Button onClick={onUse} size="small" type="button" variant="ghost">
                            {t('packages.detail.dialogs.shipment.carrier.use')}
                        </Button>
                    )
                )}
            </div>
            <span
                className={`mm-data break-words text-sm font-semibold ${
                    tone === 'danger' ? 'text-origin-700 dark:text-night-coral' : 'text-ink dark:text-night-text'
                }`}
            >
                {value}
            </span>
            <span className="text-xs text-muted dark:text-night-muted">{note}</span>
        </div>
    );
}

/** Um item do pacote e o SKU da 3CQ que vai na declaração; sem vínculo, vincula aqui. */
function ProductRow({
    item,
    entry,
    onLinked,
    byComposition = false,
}: {
    item: CarrierDraft['items'][number];
    entry: NonNullable<CarrierDraft['threeCq']>['items'][number] | null;
    onLinked: () => void;
    /** Linhas na 3CQ montadas à mão: o vínculo deste item não vale. */
    byComposition?: boolean;
}) {
    const { t } = useTranslation();
    const [relinking, setRelinking] = useState(false);
    const link = entry?.link ?? null;

    return (
        <li className="grid gap-2 rounded-md border border-line p-2 dark:border-night-line">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-sm text-ink dark:text-night-text">
                    {item.productName}
                    {item.boxName && (
                        <span className="ml-2 text-xs font-normal text-muted dark:text-night-muted">
                            {t('carrier.create.fromBox', { name: item.boxName })}
                        </span>
                    )}
                </strong>
                <span className="text-xs text-muted dark:text-night-muted">
                    {t('carrier.create.quantity', { count: item.quantity })}
                    {!byComposition && link?.priceBrlCents !== null && link?.priceBrlCents !== undefined && (
                        <>
                            {' · '}
                            {t('packages.detail.dialogs.shipment.carrier.declared', {
                                amount: brl(link.priceBrlCents * item.quantity),
                            })}
                        </>
                    )}
                </span>
            </div>
            {byComposition ? (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('threeCq.composition.byLines')}</p>
            ) : link && link.saleUrl && !relinking ? (
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="grid min-w-0 gap-1">
                        <span className="mm-data text-xs text-muted dark:text-night-muted">
                            {link.productCode}
                            {link.skuCode ? ` · SKU ${link.skuCode}` : ''}
                        </span>
                        {entry?.vitrine ? <VitrineDeclaration vitrine={entry.vitrine} /> : <ThreeCqLinkSummary link={link} />}
                    </div>
                    <div className="flex items-start">
                        <Button onClick={() => setRelinking(true)} size="small" type="button" variant="ghost">
                            {t('threeCq.link.relink')}
                        </Button>
                    </div>
                </div>
            ) : entry?.storeProductId ? (
                <div className="grid gap-2">
                    {entry.vitrine && !relinking && <VitrineDeclaration vitrine={entry.vitrine} />}
                    <VitrinePicker
                        current={entry.vitrine}
                        onCancel={link?.saleUrl ? () => setRelinking(false) : undefined}
                        onSaved={() => {
                            setRelinking(false);
                            onLinked();
                        }}
                        storeProductId={entry.storeProductId}
                    />
                </div>
            ) : (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('threeCq.link.notLinked')}</p>
            )}
        </li>
    );
}

/** Bases do imposto da Anjun lado a lado; a escolhida entra no total e é salva. */
function TaxBasisChoice({
    options,
    value,
    onChange,
}: {
    options: NonNullable<CarrierTaxEstimate['options']>;
    value: CarrierTaxBasis;
    onChange?: (basis: CarrierTaxBasis) => void;
}) {
    const { t } = useTranslation();
    return (
        <fieldset className="m-0 grid gap-2 rounded-lg border border-line p-3 dark:border-night-line">
            <legend className="px-1 text-sm font-semibold text-ink dark:text-night-text">
                {t('packages.detail.dialogs.shipment.carrier.basisTitle')}
            </legend>
            {options.map((option) => (
                <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2" key={option.basis}>
                    <input
                        checked={option.basis === value}
                        name="taxBasisChoice"
                        onChange={() => onChange?.(option.basis)}
                        type="radio"
                    />
                    <span className="text-sm text-ink dark:text-night-text">
                        {t(`packages.detail.dialogs.shipment.carrier.basis.${option.basis}`)}
                    </span>
                    <span className="mm-data text-right text-sm font-semibold text-ink dark:text-night-text">
                        {option.amountMinor ? cny(option.amountMinor) : t('common.dash')}
                    </span>
                    <span className="col-start-2 text-xs text-muted dark:text-night-muted">
                        {t(`packages.detail.dialogs.shipment.carrier.basisHint.${option.basis}`)}
                        {option.basis !== 'TABLE' &&
                            ` ${t(`packages.detail.dialogs.shipment.carrier.${option.live ? 'basisLive' : 'basisLocal'}`)}`}
                    </span>
                </label>
            ))}
        </fieldset>
    );
}

/** Frete do cliente + imposto estimado = total, antes de salvar. */
function Summary({
    byFormula,
    customerFreight,
    tax,
    loading,
}: {
    /** Anjun: o valor da fórmula é o cobrado, com a taxa de serviço dela. */
    byFormula: boolean;
    customerFreight: number | null;
    tax: CarrierTaxEstimate | null;
    loading: boolean;
}) {
    const { t } = useTranslation();
    const taxMinor = tax?.amountMinor ?? null;
    const total = customerFreight !== null && taxMinor !== null ? customerFreight + Number(taxMinor) : null;
    const row = (label: string, value: string, detail?: string, strong?: boolean) => (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
            <span className={`text-sm ${strong ? 'font-semibold text-ink dark:text-night-text' : 'text-muted dark:text-night-muted'}`}>
                {label}
            </span>
            <span className={`mm-data text-right text-sm ${strong ? 'font-semibold' : ''} text-ink dark:text-night-text`}>
                {value}
            </span>
            {detail && <span className="col-span-2 text-xs text-muted dark:text-night-muted">{detail}</span>}
        </div>
    );

    return (
        <section className="grid gap-2 rounded-lg border border-line bg-surface p-3 dark:border-night-line dark:bg-night-raised">
            <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                {t('packages.detail.dialogs.shipment.carrier.summaryTitle')}
            </h3>
            {row(
                t('packages.detail.dialogs.shipment.carrier.freight'),
                customerFreight !== null ? cny(customerFreight) : loading ? '…' : t('common.dash'),
                t('packages.detail.dialogs.shipment.carrier.freightNote'),
            )}
            {row(
                t('packages.detail.dialogs.shipment.carrier.tax'),
                taxMinor !== null ? `≈ ${cny(taxMinor)}` : loading ? '…' : t('common.dash'),
                tax && tax.importTaxBrlCents !== null && tax.icmsTaxBrlCents !== null
                    ? t(`packages.detail.dialogs.shipment.carrier.${byFormula ? 'taxDetailAnjun' : 'taxDetail'}`, {
                          fee: brl(tax.serviceFeeBrlCents ?? 0),
                          ii: brl(tax.importTaxBrlCents),
                          icms: brl(tax.icmsTaxBrlCents),
                          cif: brl(tax.cifBrlCents ?? 0),
                          declared: brl(tax.declaredBrlCents ?? 0),
                      })
                    : (tax?.reason ?? undefined),
            )}
            {row(
                t('packages.detail.dialogs.shipment.carrier.total'),
                total !== null ? `≈ ${cny(total)}` : t('common.dash'),
                t(`packages.detail.dialogs.shipment.carrier.${byFormula ? 'totalNoteAnjun' : 'totalNote'}`),
                true,
            )}
        </section>
    );
}
