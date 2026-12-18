'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CopyPlus, Plus, Send, Trash2 } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { orderStatusTone, StatusPill } from '@/components/admin/StatusPill';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { CurrencyInput } from '@/components/ui/CurrencyInput';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { storeHref } from '@/services/admin/store-paths';
import { cny, formatDate, orderStatusLabel } from '@/types/api';
import {
    B2B_QUANTITY_MAX,
    itemLabel,
    percent,
    toLocalInput,
    validQuantity,
    VERSION_TONE,
    type ProductVariants,
    type Quote,
    type QuoteDetail,
    type QuoteKind,
    type QuoteMode,
    type QuoteVersion,
    type VersionOrder,
} from '../quote-types';

type Act = (path: string, method: 'POST' | 'PUT', body?: unknown, success?: string) => Promise<boolean>;

/**
 * Propostas (fase 2): uma por modo. Rascunho editável; enviar confere tudo no
 * servidor e congela. Mudar depois = versão nova.
 */
export function ProposalsSection({
    detail,
    busy,
    act,
    replace,
}: {
    detail: QuoteDetail;
    busy: boolean;
    act: Act;
    replace: (next: QuoteDetail) => void;
}) {
    const { t } = useTranslation();
    // Uma proposta por modo: só oferece o modo que ainda não tem proposta.
    const freeModes = (['IN_STOCK', 'SOURCED'] as const).filter(
        (value) => !detail.quotes.some((quote) => quote.mode === value),
    );
    const [picked, setPicked] = useState<QuoteMode>('IN_STOCK');
    const mode = freeModes.includes(picked as (typeof freeModes)[number]) ? picked : freeModes[0];
    const active = detail.status !== 'CLOSED' && detail.status !== 'ACCEPTED';

    return (
        <SectionCard
            title={t('b2bQuotes.desk.proposals')}
            description={t('b2bQuotes.desk.proposalsHint')}
            action={
                active && mode ? (
                    <span className="flex flex-wrap items-end gap-2">
                        <Select
                            label={t('b2bQuotes.desk.mode')}
                            onChange={(event) => setPicked(event.target.value as QuoteMode)}
                            options={freeModes.map((value) => ({
                                value,
                                label: t(`b2bQuotes.mode.${value}`),
                            }))}
                            value={mode}
                        />
                        <Button
                            disabled={busy}
                            leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                            onClick={() => void act(`/b2b/quote-requests/${detail.id}/quotes`, 'POST', { mode })}
                            size="small"
                        >
                            {t('b2bQuotes.desk.newProposal')}
                        </Button>
                    </span>
                ) : undefined
            }
        >
            {detail.quotes.length === 0 ? (
                <p className="m-0 text-sm text-muted">{t('b2bQuotes.desk.noProposals')}</p>
            ) : (
                <div className="grid gap-6">
                    {detail.quotes.map((quote) => (
                        <QuoteBlock
                            active={active}
                            act={act}
                            replace={replace}
                            busy={busy}
                            detail={detail}
                            key={quote.id}
                            quote={quote}
                        />
                    ))}
                </div>
            )}
        </SectionCard>
    );
}

function QuoteBlock({
    quote,
    detail,
    busy,
    active,
    act,
    replace,
}: {
    replace: (next: QuoteDetail) => void;
    quote: Quote;
    detail: QuoteDetail;
    busy: boolean;
    active: boolean;
    act: Act;
}) {
    const { t } = useTranslation();
    const latest = quote.versions[0];
    const hasDraft = quote.versions.some((version) => version.status === 'DRAFT');
    // Os problemas do envio ficam aqui, fora do editor: salvar troca os itens
    // e o editor volta a nascer com a margem recalculada pelo servidor.
    const [problems, setProblems] = useState<string[]>([]);
    return (
        <div className="rounded-xl border border-line p-4 dark:border-night-line">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <strong>{t(`b2bQuotes.mode.${quote.mode}`)}</strong>
                {active && !hasDraft && latest && (
                    <Button
                        disabled={busy}
                        leadingIcon={<CopyPlus className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => void act(`/b2b/quotes/${quote.id}/versions`, 'POST')}
                        size="small"
                        variant="secondary"
                    >
                        {t('b2bQuotes.desk.newVersion')}
                    </Button>
                )}
            </div>
            <div className="grid gap-4">
                {quote.versions.map((version) =>
                    version.status === 'DRAFT' && active ? (
                        <DraftEditor
                            act={act}
                            replace={replace}
                            busy={busy}
                            detail={detail}
                            key={draftKey(version)}
                            problems={problems}
                            quote={quote}
                            setProblems={setProblems}
                            version={version}
                        />
                    ) : (
                        <SentVersion key={version.id} version={version} />
                    ),
                )}
            </div>
        </div>
    );
}

function SentVersion({ version }: { version: QuoteVersion }) {
    const { t } = useTranslation();
    return (
        <details className="rounded-lg bg-canvas p-3 text-sm dark:bg-night-raised" open={version.status !== 'REPLACED'}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <strong>v{version.number}</strong>
                <StatusPill tone={VERSION_TONE[version.status]}>
                    {t(`b2bQuotes.versionStatus.${version.status}`)}
                </StatusPill>
                <span className="text-muted">{t(`b2bQuotes.kind.${version.kind}`)}</span>
                <span className="mm-data ml-auto font-semibold">{cny(version.totalMinor)}</span>
            </summary>
            <p className="m-0 mt-2 text-xs text-muted">{t('b2bQuotes.draft.readOnly')}</p>
            <table className="mt-2 w-full text-left text-sm">
                <tbody>
                    {version.items.map((item) => (
                        <tr className="border-t border-line dark:border-night-line" key={item.id}>
                            <td className="py-1.5 pr-2">{itemLabel(item)}</td>
                            <td className="mm-data py-1.5 pr-2 text-right">× {item.quantity}</td>
                            <td className="mm-data py-1.5 pr-2 text-right">{cny(item.unitPriceMinor)}</td>
                            <td className="mm-data py-1.5 text-right text-muted">
                                {percent(item.marginBp)} / {percent(item.floorBp)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="m-0 mt-2 text-xs text-muted">
                {version.validUntil && `${t('b2bQuotes.draft.validUntil')} ${formatDate(version.validUntil)} · `}
                {version.depositMinor && `${t('b2bQuotes.draft.deposit')} ${cny(version.depositMinor)} · `}
                {version.sentAt && formatDate(version.sentAt)}
            </p>
            {version.decisionReason && (
                <p className="m-0 mt-1 text-sm">
                    <strong>{t('b2bQuotes.draft.decision')}:</strong> {version.decisionReason}
                </p>
            )}
            {version.order && <VersionOrderLine order={version.order} />}
        </details>
    );
}

/** Fase 3: o pedido que o aceite criou, com o próximo pagamento. */
function VersionOrderLine({ order }: { order: VersionOrder }) {
    const { t } = useTranslation();
    const { current } = useAdminStore();
    const next = order.nextPayment;
    return (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 dark:border-night-line dark:bg-night-surface">
            <strong className="text-sm">{t('b2bQuotes.desk.order')}</strong>
            <StatusPill tone={orderStatusTone(order.status)}>{orderStatusLabel(order.status)}</StatusPill>
            <span className="text-sm text-muted dark:text-night-muted">
                {next
                    ? t('b2bQuotes.desk.orderNext', {
                          what: t(`b2bQuotes.receivables.purpose.${next.purpose}`),
                          amount: cny(next.amountMinor),
                          date: formatDate(next.dueAt),
                      })
                    : t('b2bQuotes.desk.orderNothingDue')}
            </span>
            <Link
                className="ml-auto text-sm font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                href={storeHref(current?.slug ?? null, `/admin/pedidos/${order.id}`)}
            >
                {t('b2bQuotes.desk.orderOpen')}
            </Link>
        </div>
    );
}

interface LineState {
    requestItemId: string | null;
    productId: string | null;
    /** Variação escolhida (fase 4); `''` = nenhuma. */
    variantId: string;
    description: string | null;
    label: string;
    quantity: string;
    unitPriceMinor: string;
    unitCostMinor: string;
    offerId: string;
    marginBp: number | null;
    floorBp: number;
}

function toLines(version: QuoteVersion): LineState[] {
    return version.items.map((item) => ({
        requestItemId: item.requestItemId,
        productId: item.productId,
        variantId: item.variant?.id ?? '',
        description: item.description,
        // Rótulo sem a variação: ela aparece no seletor da linha.
        label: itemLabel({ ...item, variant: null }),
        quantity: String(item.quantity),
        unitPriceMinor: item.unitPriceMinor,
        unitCostMinor: item.unitCostMinor ?? '0',
        offerId: item.offerId ?? '',
        marginBp: item.marginBp,
        floorBp: item.floorBp,
    }));
}

/**
 * O editor guarda o que se digita; a margem e a mínima de cada linha vêm do
 * servidor. Salvar troca os itens (ids novos), e a chave nova faz o editor
 * recomeçar com os números recalculados.
 */
const draftKey = (version: QuoteVersion) =>
    `${version.id}:${version.items.map((item) => `${item.id}/${item.marginBp ?? ''}`).join(',')}`;

/** Preço inteiro em fen, maior que zero (a API recusa zero). */
const POSITIVE_MINOR = /^[1-9]\d*$/;

function DraftEditor({
    version,
    quote,
    detail,
    busy,
    act,
    replace,
    problems,
    setProblems,
}: {
    replace: (next: QuoteDetail) => void;
    version: QuoteVersion;
    quote: Quote;
    detail: QuoteDetail;
    busy: boolean;
    act: Act;
    problems: string[];
    setProblems: (problems: string[]) => void;
}) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [kind, setKind] = useState<QuoteKind>(version.kind);
    const [validUntil, setValidUntil] = useState(toLocalInput(version.validUntil));
    const [deposit, setDeposit] = useState(version.depositMinor ?? '0');
    const [depositDays, setDepositDays] = useState(version.depositDueDays ? String(version.depositDueDays) : '');
    const [balanceDays, setBalanceDays] = useState(version.balanceDueDays ? String(version.balanceDueDays) : '');
    const [freight, setFreight] = useState(version.freightEstimateMinor ?? '0');
    const [terms, setTerms] = useState(version.terms ?? '');
    const [lines, setLines] = useState<LineState[]>(toLines(version));
    const [sending, setSending] = useState(false);
    /** Linhas que a API recusaria: barram salvar e enviar. */
    const [lineErrors, setLineErrors] = useState<string[]>([]);

    /** Quantidade acima do teto do DTO desliga salvar e enviar. */
    const overLimit = lines.some((line) => Number(line.quantity) > B2B_QUANTITY_MAX);
    const total = lines.reduce(
        (sum, line) => sum + BigInt(line.unitPriceMinor || '0') * BigInt(line.quantity || '0'),
        BigInt(0),
    );
    const variantsOf = new Map((detail.productVariants ?? []).map((entry) => [entry.productId, entry]));
    const offersFor = (line: LineState) =>
        detail.offers.filter(
            (offer) =>
                (line.requestItemId && offer.requestItemId === line.requestItemId) ||
                (line.productId && offer.productId === line.productId),
        );

    function bringRequestedItems() {
        const existing = new Set(lines.map((line) => line.requestItemId));
        const added = detail.items
            .filter((item) => !existing.has(item.id))
            .map<LineState>((item) => ({
                requestItemId: item.id,
                productId: item.productId,
                variantId: '',
                description: item.productId ? null : item.description,
                label: itemLabel(item),
                quantity: String(item.quantity),
                unitPriceMinor: '0',
                unitCostMinor: '0',
                offerId: '',
                marginBp: null,
                floorBp: 0,
            }));
        setLines((current) => [...current, ...added]);
    }

    const firm = kind === 'FIRM';
    const body = () => ({
        kind,
        validUntil: validUntil ? new Date(validUntil).toISOString() : null,
        // Estimativa não tem sinal nem prazos: os campos ficam escondidos e não vão.
        depositMinor: firm && deposit !== '0' ? deposit : null,
        depositDueDays: firm && depositDays ? Number(depositDays) : null,
        balanceDueDays: firm && deposit !== '0' && balanceDays ? Number(balanceDays) : null,
        freightEstimateMinor: freight !== '0' ? freight : null,
        terms: terms.trim() || null,
        items: lines.map((line) => ({
            requestItemId: line.requestItemId ?? undefined,
            productId: line.productId ?? undefined,
            variantId: line.productId && line.variantId ? line.variantId : null,
            description: line.productId ? undefined : (line.description ?? line.label),
            quantity: Number(line.quantity),
            unitPriceMinor: line.unitPriceMinor,
            unitCostMinor: line.unitCostMinor !== '0' ? line.unitCostMinor : null,
            offerId: line.offerId || undefined,
        })),
    });

    /**
     * A API recusa linha sem preço ou sem quantidade até no rascunho (e a
     * mensagem de validação dela é genérica): confere aqui antes.
     */
    function lineProblems(): string[] {
        return lines.flatMap((line) => [
            ...(POSITIVE_MINOR.test(line.unitPriceMinor) ? [] : [t('b2bQuotes.draft.linePrice', { line: line.label })]),
            ...(validQuantity(line.quantity) ? [] : [t('b2bQuotes.draft.lineQuantity', { line: line.label })]),
        ]);
    }

    async function save() {
        const invalid = lineProblems();
        setLineErrors(invalid);
        setProblems([]);
        if (invalid.length) return;
        await act(`/b2b/quote-versions/${version.id}`, 'PUT', body(), t('b2bQuotes.saved'));
    }

    async function send() {
        const invalid = lineProblems();
        setLineErrors(invalid);
        setProblems([]);
        if (invalid.length) return;
        setSending(true);
        let saved: QuoteDetail | undefined;
        try {
            // Salva o que está na tela e envia; o 400 do envio traz todos os problemas.
            saved = await api<QuoteDetail>(`/b2b/quote-versions/${version.id}`, {
                method: 'PUT',
                body: JSON.stringify(body()),
            });
            const sent = await api<QuoteDetail>(`/b2b/quote-versions/${version.id}/send`, { method: 'POST' });
            replace(sent);
            setProblems([]);
            notify({ tone: 'success', title: t('b2bQuotes.sent') });
        } catch (caught) {
            // O rascunho foi salvo: mostra a margem recalculada junto dos problemas.
            if (saved) replace(saved);
            const list =
                caught instanceof ApiError &&
                typeof caught.body === 'object' &&
                caught.body !== null &&
                'problems' in caught.body &&
                Array.isArray(caught.body.problems)
                    ? (caught.body.problems as string[])
                    : null;
            if (list) setProblems(list);
            else
                notify({
                    tone: 'danger',
                    title: caught instanceof ApiError ? caught.message : t('b2bQuotes.loadError'),
                });
        } finally {
            setSending(false);
        }
    }

    const update = (index: number, patch: Partial<LineState>) =>
        setLines((current) => current.map((line, position) => (position === index ? { ...line, ...patch } : line)));

    return (
        <div className="grid gap-4 rounded-lg border border-dashed border-line p-4 dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
                <strong>v{version.number}</strong>
                <StatusPill tone="neutral">{t('b2bQuotes.versionStatus.DRAFT')}</StatusPill>
                <span className="text-sm text-muted">{t(`b2bQuotes.mode.${quote.mode}`)}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                <Select
                    label={t('b2bQuotes.draft.kind')}
                    onChange={(event) => setKind(event.target.value as QuoteKind)}
                    options={(['FIRM', 'ESTIMATE'] as const).map((value) => ({
                        value,
                        label: t(`b2bQuotes.kind.${value}`),
                    }))}
                    value={kind}
                />
                <Input
                    label={t('b2bQuotes.draft.validUntil')}
                    onChange={(event) => setValidUntil(event.target.value)}
                    type="datetime-local"
                    value={validUntil}
                />
                {kind === 'FIRM' && (
                    <>
                        <CurrencyInput
                            currency="CNY"
                            hint={t('b2bQuotes.draft.depositHint')}
                            label={t('b2bQuotes.draft.deposit')}
                            minor={deposit}
                            onMinorChange={setDeposit}
                        />
                        <Input
                            label={
                                deposit !== '0' ? t('b2bQuotes.draft.depositDays') : t('b2bQuotes.draft.paymentDays')
                            }
                            max={60}
                            min={1}
                            onChange={(event) => setDepositDays(event.target.value)}
                            type="number"
                            value={depositDays}
                        />
                        {deposit !== '0' && (
                            <Input
                                label={t('b2bQuotes.draft.balanceDays')}
                                max={180}
                                min={1}
                                onChange={(event) => setBalanceDays(event.target.value)}
                                type="number"
                                value={balanceDays}
                            />
                        )}
                    </>
                )}
                <CurrencyInput
                    currency="CNY"
                    hint={t('b2bQuotes.draft.freightHint')}
                    label={t('b2bQuotes.draft.freight')}
                    minor={freight}
                    onMinorChange={setFreight}
                />
            </div>

            <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                    <strong className="text-sm">{t('b2bQuotes.draft.lines')}</strong>
                    <Button onClick={bringRequestedItems} size="small" variant="ghost">
                        {t('b2bQuotes.draft.addLines')}
                    </Button>
                </div>
                <div className="grid gap-3">
                    {lines.map((line, index) => {
                        const offers = offersFor(line);
                        const variants = line.productId ? variantsOf.get(line.productId) : undefined;
                        return (
                            <div
                                className="grid gap-3 rounded-lg bg-canvas p-3 sm:grid-cols-[minmax(0,2fr)_5rem_minmax(0,1fr)_minmax(0,1fr)_auto] dark:bg-night-raised"
                                key={`${line.requestItemId ?? line.productId ?? 'livre'}-${index}`}
                            >
                                <div className="min-w-0">
                                    <span className="block text-sm font-semibold">{line.label}</span>
                                    {variants && (
                                        <VariantSelect
                                            entry={variants}
                                            onChange={(variantId) => update(index, { variantId })}
                                            value={line.variantId}
                                        />
                                    )}
                                    {offers.length > 0 && (
                                        <Select
                                            label={t('b2bQuotes.draft.offer')}
                                            onChange={(event) => update(index, { offerId: event.target.value })}
                                            options={[
                                                { value: '', label: t('b2bQuotes.draft.noOffer') },
                                                ...offers.map((offer) => ({
                                                    value: offer.id,
                                                    label: `${offer.supplier.name} · ${cny(offer.unitPriceMinor)}${offer.expired ? ` (${t('b2bQuotes.desk.expired')})` : ''}`,
                                                })),
                                            ]}
                                            value={line.offerId}
                                        />
                                    )}
                                    <span className="mt-1 block text-xs text-muted">
                                        {t('b2bQuotes.draft.margin')} {percent(line.marginBp)} ·{' '}
                                        {t('b2bQuotes.draft.floor')} {percent(line.floorBp)}
                                    </span>
                                </div>
                                <Input
                                    error={
                                        Number(line.quantity) > B2B_QUANTITY_MAX
                                            ? t('b2bQuotes.offer.quantityMax')
                                            : undefined
                                    }
                                    label={t('b2bQuotes.desk.quantity')}
                                    max={B2B_QUANTITY_MAX}
                                    min={1}
                                    onChange={(event) => update(index, { quantity: event.target.value })}
                                    type="number"
                                    value={line.quantity}
                                />
                                <CurrencyInput
                                    currency="CNY"
                                    label={t('b2bQuotes.draft.unitPrice')}
                                    minor={line.unitPriceMinor}
                                    onMinorChange={(minor) => update(index, { unitPriceMinor: minor })}
                                />
                                <CurrencyInput
                                    currency="CNY"
                                    hint={t('b2bQuotes.draft.unitCostHint')}
                                    label={t('b2bQuotes.draft.unitCost')}
                                    minor={line.unitCostMinor}
                                    onMinorChange={(minor) => update(index, { unitCostMinor: minor })}
                                />
                                <Button
                                    aria-label={t('b2bQuotes.draft.removeLine')}
                                    className="self-end"
                                    iconOnly
                                    onClick={() =>
                                        setLines((current) => current.filter((_, position) => position !== index))
                                    }
                                    size="small"
                                    variant="ghost"
                                >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            </div>
                        );
                    })}
                </div>
                <p className="mm-data m-0 mt-3 text-right font-semibold">
                    {t('b2bQuotes.draft.total')}: {cny(total.toString())}
                </p>
            </div>

            <Textarea
                label={t('b2bQuotes.draft.terms')}
                maxLength={4000}
                onChange={(event) => setTerms(event.target.value)}
                rows={2}
                value={terms}
            />

            {lineErrors.length > 0 && (
                <Alert tone="danger" title={t('b2bQuotes.draft.fixLines')}>
                    <ul className="m-0 pl-4">
                        {lineErrors.map((problem) => (
                            <li key={problem}>{problem}</li>
                        ))}
                    </ul>
                </Alert>
            )}

            {problems.length > 0 && (
                <Alert tone="danger" title={t('b2bQuotes.draft.problems')}>
                    <ul className="m-0 pl-4">
                        {problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                        ))}
                    </ul>
                </Alert>
            )}

            <div className="flex flex-wrap justify-end gap-2">
                <Button disabled={busy || sending || overLimit} onClick={() => void save()} variant="secondary">
                    {t('b2bQuotes.draft.save')}
                </Button>
                <Button
                    disabled={busy || sending || overLimit || lines.length === 0}
                    leadingIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => void send()}
                >
                    {t('b2bQuotes.draft.send')}
                </Button>
            </div>
        </div>
    );
}

/**
 * Variação da linha (fase 4). Com estoque por variação a escolha é
 * obrigatória para enviar (o envio da API lista o problema) e o saldo de cada
 * uma aparece; no produto com saldo no produto, a variação é opcional.
 */
function VariantSelect({
    entry,
    value,
    onChange,
}: {
    entry: ProductVariants;
    value: string;
    onChange: (variantId: string) => void;
}) {
    const { t } = useTranslation();
    const perVariant = entry.stockTracking === 'VARIANT';
    const known = value === '' || entry.variants.some((variant) => variant.id === value);
    return (
        <Select
            hint={perVariant ? t('b2bQuotes.draft.variantRequired') : undefined}
            label={t('b2bQuotes.draft.variant')}
            onChange={(event) => onChange(event.target.value)}
            options={[
                {
                    value: '',
                    label: perVariant ? t('b2bQuotes.draft.pickVariant') : t('b2bQuotes.draft.noVariant'),
                },
                ...entry.variants.map((variant) => ({
                    value: variant.id,
                    label: [
                        variant.sku ? `${variant.sku} · ${variant.label}` : variant.label,
                        perVariant && variant.stock !== null
                            ? t('b2bQuotes.draft.variantStock', { count: String(variant.stock) })
                            : null,
                        variant.isAvailable ? null : t('b2bQuotes.draft.variantUnavailable'),
                    ]
                        .filter(Boolean)
                        .join(' · '),
                })),
                // Variação que saiu do catálogo depois de salva: continua visível até trocar.
                ...(known ? [] : [{ value, label: t('b2bQuotes.draft.variantGone') }]),
            ]}
            value={value}
        />
    );
}
