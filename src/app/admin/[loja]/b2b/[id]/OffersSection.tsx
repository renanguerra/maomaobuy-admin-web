'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { CurrencyInput } from '@/components/ui/CurrencyInput';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { cny, formatDate, type Page } from '@/types/api';
import { B2B_QUANTITY_MAX, itemLabel, validQuantity, type QuoteDetail } from '../quote-types';

/**
 * Ofertas dos fornecedores (D4, D-021): cada resposta do WeChat entra aqui com
 * validade. Oferta nunca é editada; correção é oferta nova.
 */
export function OffersSection({ detail, busy, onSaved }: { detail: QuoteDetail; busy: boolean; onSaved: () => void }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const itemName = (requestItemId: string | null, productId: string | null, description: string | null) => {
        const item = detail.items.find(
            (candidate) => candidate.id === requestItemId || (productId && candidate.productId === productId),
        );
        return item ? itemLabel(item) : (description ?? '—');
    };
    const active = detail.status !== 'CLOSED' && detail.status !== 'ACCEPTED';

    return (
        <SectionCard
            title={t('b2bQuotes.desk.offers')}
            description={t('b2bQuotes.desk.offersHint')}
            action={
                active ? (
                    <Button
                        disabled={busy}
                        leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setOpen(true)}
                        size="small"
                        variant="secondary"
                    >
                        {t('b2bQuotes.desk.addOffer')}
                    </Button>
                ) : undefined
            }
        >
            {detail.offers.length === 0 ? (
                <p className="m-0 text-sm text-muted">{t('b2bQuotes.desk.noOffers')}</p>
            ) : (
                <ul className="m-0 grid list-none gap-2 p-0">
                    {detail.offers.map((offer) => (
                        <li
                            className={`rounded-lg border border-line p-3 text-sm dark:border-night-line ${offer.expired ? 'opacity-60' : ''}`}
                            key={offer.id}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <strong>{offer.supplier.name}</strong>
                                {offer.expired ? (
                                    <StatusPill tone="danger">{t('b2bQuotes.desk.expired')}</StatusPill>
                                ) : (
                                    <span className="text-xs text-muted">
                                        {t('b2bQuotes.desk.validUntil')} {formatDate(offer.validUntil)}
                                    </span>
                                )}
                            </div>
                            <p className="m-0 mt-1">
                                {itemName(offer.requestItemId, offer.productId, offer.description)}
                            </p>
                            <p className="mm-data m-0 mt-1">
                                {cny(offer.unitPriceMinor)} × {offer.quantity}
                                {offer.moq ? ` · MOQ ${offer.moq}` : ''}
                                {offer.leadDays !== null ? ` · ${offer.leadDays} d` : ''}
                            </p>
                            {offer.note && <p className="m-0 mt-1 text-muted">{offer.note}</p>}
                        </li>
                    ))}
                </ul>
            )}
            <OfferDialog detail={detail} onClose={() => setOpen(false)} onSaved={onSaved} open={open} />
        </SectionCard>
    );
}

interface SupplierOption {
    id: string;
    name: string;
}

/** Fornecedores por busca (fase 5, §6): poucos de cada vez, só os ativos. */
const SUPPLIER_LIMIT = 20;

/** Passou do teto do DTO: o campo avisa e o botão desliga. */
const overMax = (value: string) => value !== '' && Number(value) > B2B_QUANTITY_MAX;

function OfferDialog({
    detail,
    open,
    onClose,
    onSaved,
}: {
    detail: QuoteDetail;
    open: boolean;
    onClose: () => void;
    onSaved: () => void;
}) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [supplierSearch, setSupplierSearch] = useState('');
    const [suppliers, setSuppliers] = useState<SupplierOption[]>();
    /** O escolhido fica na lista mesmo que a busca nova não o traga (ou que tenha sido desativado). */
    const [supplier, setSupplier] = useState<SupplierOption>();
    const supplierId = supplier?.id ?? '';
    const [requestItemId, setRequestItemId] = useState(detail.items[0]?.id ?? '');
    const [quantity, setQuantity] = useState('');
    const [moq, setMoq] = useState('');
    const [price, setPrice] = useState('0');
    const [leadDays, setLeadDays] = useState('');
    const [validUntil, setValidUntil] = useState('');
    const [note, setNote] = useState('');
    const [error, setError] = useState<string>();
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        const controller = new AbortController();
        const query = new URLSearchParams({ kind: 'PRODUCT', status: 'ACTIVE', limit: String(SUPPLIER_LIMIT) });
        if (supplierSearch) query.set('search', supplierSearch);
        api<Page<SupplierOption>>(`/suppliers?${query}`, { signal: controller.signal }).then(
            (page) => {
                if (controller.signal.aborted) return;
                setSuppliers(page.data);
                setSupplier((current) => current ?? page.data[0]);
            },
            () => {
                if (!controller.signal.aborted) setSuppliers([]);
            },
        );
        return () => controller.abort();
    }, [open, supplierSearch]);

    const supplierOptions = [
        ...(supplier && !suppliers?.some((candidate) => candidate.id === supplier.id) ? [supplier] : []),
        ...(suppliers ?? []),
    ];

    // Sem quantidade digitada, vale a quantidade pedida na linha escolhida.
    const requested = detail.items.find((candidate) => candidate.id === requestItemId)?.quantity;
    const effectiveQuantity = quantity || (requested ? String(requested) : '');
    const quantitiesOk = validQuantity(effectiveQuantity) && (moq === '' || validQuantity(moq));

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!quantitiesOk) return;
        setSaving(true);
        setError(undefined);
        try {
            await api('/b2b/offers', {
                method: 'POST',
                body: JSON.stringify({
                    supplierId,
                    requestItemId: requestItemId || undefined,
                    quantity: Number(effectiveQuantity),
                    moq: moq ? Number(moq) : undefined,
                    unitPriceMinor: price,
                    leadDays: leadDays ? Number(leadDays) : undefined,
                    validUntil: new Date(validUntil).toISOString(),
                    note: note.trim() || undefined,
                }),
            });
            notify({ tone: 'success', title: t('b2bQuotes.saved') });
            onSaved();
            onClose();
        } catch (caught) {
            setError(caught instanceof ApiError ? caught.message : t('b2bQuotes.loadError'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            footer={
                <span className="flex justify-end gap-2">
                    <Button onClick={onClose} variant="secondary">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        disabled={saving || !supplierId || price === '0' || !validUntil || !quantitiesOk}
                        form="offer-form"
                        type="submit"
                    >
                        {t('b2bQuotes.offer.save')}
                    </Button>
                </span>
            }
            onClose={onClose}
            open={open}
            size="large"
            title={t('b2bQuotes.offer.title')}
        >
            <form className="grid gap-4 sm:grid-cols-2" id="offer-form" onSubmit={(event) => void submit(event)}>
                {error && (
                    <div className="sm:col-span-2">
                        <Alert tone="danger" title={error} />
                    </div>
                )}
                <div className="grid gap-2 sm:col-span-2">
                    <SearchInput
                        label={t('b2bQuotes.offer.supplierSearch')}
                        onChange={setSupplierSearch}
                        placeholder={t('b2bQuotes.offer.supplierSearch')}
                        value={supplierSearch}
                    />
                    {supplierOptions.length === 0 ? (
                        suppliers && (
                            <p className="m-0 text-sm text-muted">
                                {supplierSearch
                                    ? t('b2bQuotes.offer.supplierNoMatch')
                                    : t('b2bQuotes.offer.noSuppliers')}
                            </p>
                        )
                    ) : (
                        <Select
                            hint={t('b2bQuotes.offer.supplierSearchHint')}
                            label={t('b2bQuotes.offer.supplier')}
                            onChange={(event) =>
                                setSupplier(supplierOptions.find((candidate) => candidate.id === event.target.value))
                            }
                            options={supplierOptions.map((candidate) => ({
                                value: candidate.id,
                                label: candidate.name,
                            }))}
                            required
                            value={supplierId}
                        />
                    )}
                </div>
                <Select
                    label={t('b2bQuotes.offer.item')}
                    onChange={(event) => setRequestItemId(event.target.value)}
                    options={detail.items.map((item) => ({
                        value: item.id,
                        label: `${itemLabel(item)} × ${item.quantity}`,
                    }))}
                    value={requestItemId}
                />
                <Input
                    error={overMax(effectiveQuantity) ? t('b2bQuotes.offer.quantityMax') : undefined}
                    label={t('b2bQuotes.offer.quantity')}
                    max={B2B_QUANTITY_MAX}
                    min={1}
                    onChange={(event) => setQuantity(event.target.value)}
                    required
                    step={1}
                    type="number"
                    value={effectiveQuantity}
                />
                <Input
                    error={overMax(moq) ? t('b2bQuotes.offer.quantityMax') : undefined}
                    label={t('b2bQuotes.offer.moq')}
                    max={B2B_QUANTITY_MAX}
                    min={1}
                    onChange={(event) => setMoq(event.target.value)}
                    step={1}
                    type="number"
                    value={moq}
                />
                <CurrencyInput
                    currency="CNY"
                    label={t('b2bQuotes.offer.unitPrice')}
                    minor={price}
                    onMinorChange={setPrice}
                    required
                />
                <Input
                    label={t('b2bQuotes.offer.leadDays')}
                    max={365}
                    min={0}
                    onChange={(event) => setLeadDays(event.target.value)}
                    step={1}
                    type="number"
                    value={leadDays}
                />
                <Input
                    label={t('b2bQuotes.offer.validUntil')}
                    onChange={(event) => setValidUntil(event.target.value)}
                    required
                    type="datetime-local"
                    value={validUntil}
                />
                <div className="sm:col-span-2">
                    <Textarea
                        label={t('b2bQuotes.offer.note')}
                        maxLength={2000}
                        onChange={(event) => setNote(event.target.value)}
                        rows={2}
                        value={note}
                    />
                </div>
            </form>
        </Modal>
    );
}
