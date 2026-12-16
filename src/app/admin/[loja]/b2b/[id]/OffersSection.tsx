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
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { cny, formatDate, type Page } from '@/types/api';
import { itemLabel, type QuoteDetail } from '../quote-types';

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
    const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
    const [supplierId, setSupplierId] = useState('');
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
        api<Page<SupplierOption>>('/suppliers?kind=PRODUCT&limit=100').then(
            (page) => {
                setSuppliers(page.data);
                setSupplierId((current) => current || page.data[0]?.id || '');
            },
            () => setSuppliers([]),
        );
    }, [open]);

    // Sem quantidade digitada, vale a quantidade pedida na linha escolhida.
    const requested = detail.items.find((candidate) => candidate.id === requestItemId)?.quantity;
    const effectiveQuantity = quantity || (requested ? String(requested) : '');

    async function submit(event: FormEvent) {
        event.preventDefault();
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
                        disabled={saving || !supplierId || price === '0' || !validUntil || !effectiveQuantity}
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
                {suppliers.length === 0 ? (
                    <p className="m-0 text-sm text-muted sm:col-span-2">{t('b2bQuotes.offer.noSuppliers')}</p>
                ) : (
                    <Select
                        label={t('b2bQuotes.offer.supplier')}
                        onChange={(event) => setSupplierId(event.target.value)}
                        options={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
                        required
                        value={supplierId}
                    />
                )}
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
                    label={t('b2bQuotes.offer.quantity')}
                    min={1}
                    onChange={(event) => setQuantity(event.target.value)}
                    required
                    step={1}
                    type="number"
                    value={effectiveQuantity}
                />
                <Input
                    label={t('b2bQuotes.offer.moq')}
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
