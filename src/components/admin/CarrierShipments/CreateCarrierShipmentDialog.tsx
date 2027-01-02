'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/admin/Alert';
import { DeclarationComposition } from '@/components/admin/ThreeCq/DeclarationComposition';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { ThreeCqLinkSummary } from '@/components/admin/ThreeCq/ThreeCqLink';
import { VitrineDeclaration, VitrinePicker } from '@/components/admin/ThreeCq/VitrinePicker';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { cny, type AdminPackage } from '@/types/api';
import {
    brl,
    carrierName,
    usd,
    type CarrierChannel,
    type CarrierChannels,
    type CarrierConsignee,
    type CarrierDraft,
    type CarrierDraftItem,
    type CarrierRefresh,
    type ThreeCqDraft,
} from '@/types/carrier';
import { CarrierChannelBadges, CarrierChannelDetails } from './CarrierChannelDetails';

const FORM_ID = 'create-carrier-shipment-form';
/** A Westlink recusa nome em inglês mais curto (30/11/2026). */
const ENGLISH_NAME_MIN_LENGTH = 25;

interface CreateCarrierShipmentDialogProps {
    packageId: string;
    /** Linha escolhida na cotação, se houve; senão a preferida (BR025). */
    initialChannelCode?: string;
    onClose: () => void;
    onCreated: (result: CarrierRefresh) => void;
    /** Documento trocado no diálogo: a página do pacote mostra o novo. */
    onPackageChanged?: (updated: AdminPackage) => void;
}

interface ItemForm {
    englishName: string;
    chineseName: string;
    hsCode: string;
    unitNetWeightGrams: string;
    /** Em dólares, como o admin digita ("12.50"). */
    unitDeclaredUsd: string;
    /** Em reais (3CQ): o preço de venda, que é o valor declarado. */
    unitDeclaredBrl: string;
    /** LTSD e Anjun: bateria instalada no produto (só na linha com bateria). */
    hasBattery: boolean;
}

/**
 * Cria o envio na transportadora (Westlink ou 3CQ, pela linha escolhida).
 * Tudo vem preenchido do pacote: o admin confere a linha, a caixa, o
 * destinatário e completa a declaração aduaneira. Na Westlink o valor é em
 * dólar; na 3CQ é o preço de venda em reais, com NCM de 8 dígitos e bairro
 * obrigatório. Montado só enquanto aberto.
 */
export function CreateCarrierShipmentDialog({
    packageId,
    initialChannelCode,
    onClose,
    onCreated,
    onPackageChanged,
}: CreateCarrierShipmentDialogProps) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const [draft, setDraft] = useState<CarrierDraft>();
    const [channels, setChannels] = useState<CarrierChannel[]>([]);
    const [loadError, setLoadError] = useState<string>();
    const [channelCode, setChannelCode] = useState('');
    const [parcel, setParcel] = useState({
        weightGrams: '',
        lengthMillimeters: '',
        widthMillimeters: '',
        heightMillimeters: '',
    });
    const [consignee, setConsignee] = useState<CarrierConsignee>();
    const [items, setItems] = useState<ItemForm[]>([]);
    const [remember, setRemember] = useState(true);
    /** 3CQ: frete declarado no pedido, em reais (texto do campo). */
    const [declaredFreight, setDeclaredFreight] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [switchingDocument, setSwitchingDocument] = useState(false);
    const [error, setError] = useState<string>();
    const errorRef = useRef<HTMLDivElement>(null);

    // O erro da transportadora chega no fim de um formulário comprido: rola até ele.
    useEffect(() => {
        if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [error]);

    useEffect(() => {
        Promise.all([
            api<CarrierDraft>(`/packages/${packageId}/carrier-shipments/draft`),
            api<CarrierChannels>('/carrier-shipments/channels'),
        ])
            .then(([loadedDraft, loadedChannels]) => {
                setDraft(loadedDraft);
                // Linha desligada na tabela de frete não cria envio (o backend recusa).
                // Pacote pago sai pela linha paga: só ela aparece (02/12/2026).
                setChannels(
                    loadedChannels.channels.filter(
                        (channel) =>
                            channel.isActive &&
                            (!loadedDraft.lockedChannelCode || channel.code === loadedDraft.lockedChannelCode),
                    ),
                );
                setChannelCode(
                    loadedDraft.lockedChannelCode ?? initialChannelCode ?? loadedDraft.defaultChannelCode ?? '',
                );
                setParcel({
                    weightGrams: String(loadedDraft.parcel.weightGrams ?? ''),
                    lengthMillimeters: String(loadedDraft.parcel.lengthMillimeters ?? ''),
                    widthMillimeters: String(loadedDraft.parcel.widthMillimeters ?? ''),
                    heightMillimeters: String(loadedDraft.parcel.heightMillimeters ?? ''),
                });
                setConsignee(loadedDraft.consignee);
                const freightCents = loadedDraft.threeCq?.declaredFreightBrlCents;
                setDeclaredFreight(freightCents != null ? (freightCents / 100).toFixed(2) : '');
                setItems(
                    loadedDraft.items.map((item) => ({
                        englishName: item.englishName,
                        chineseName: item.chineseName,
                        hsCode: item.hsCode,
                        unitNetWeightGrams: String(item.unitNetWeightGrams),
                        unitDeclaredUsd: (item.unitDeclaredUsdCents / 100).toFixed(2),
                        unitDeclaredBrl:
                            item.unitDeclaredBrlCents !== null ? (item.unitDeclaredBrlCents / 100).toFixed(2) : '',
                        hasBattery: false,
                    })),
                );
            })
            .catch((err) => setLoadError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [packageId, initialChannelCode, t]);

    const channel = channels.find((candidate) => candidate.code === channelCode);
    const isThreeCq = channel?.integration === '3CQ';
    const isLtsd = channel?.integration === 'LTSD';
    const isAnjun = channel?.integration === 'ANJUN';
    // LTSD e Anjun: NCM de 8 dígitos, link da venda e marca de bateria.
    const strictDeclaration = isLtsd || isAnjun;
    // 3CQ: a declaração é o produto vinculado lá (nomes, NCM, preço do SKU).
    const threeCq = isThreeCq ? (draft?.threeCq ?? null) : null;
    const threeCqByLine = useMemo(
        () => new Map((draft?.threeCq?.items ?? []).map((entry) => [entry.lineKey, entry])),
        [draft],
    );
    const composition = threeCq?.composition ?? null;
    const declaredTotalCents = useMemo(
        () =>
            // 3CQ: o declarado são as linhas da composição (dividir, kit).
            isThreeCq && composition
                ? composition.lines.reduce((total, line) => total + (line.priceBrlCents ?? 0) * line.quantity, 0)
                : items.reduce(
                (total, item, index) =>
                    total +
                    (isThreeCq
                        ? (threeCqByLine.get(draft?.items[index]?.lineKey ?? '')?.link?.priceBrlCents ?? 0)
                        : Math.round(Number(item.unitDeclaredUsd) * 100)) *
                        (draft?.items[index]?.quantity ?? 0),
                0,
            ),
        [items, draft, isThreeCq, threeCqByLine, composition],
    );

    // Backend sem o campo (deploy fora de ordem): o campo nem aparece.
    const freightEditable = isThreeCq && threeCq?.declaredFreightBrlCents !== undefined;
    const defaultFreightCents = threeCq?.declaredFreightBrlCents ?? null;
    const declaredFreightCents = useMemo(() => {
        const value = Number(declaredFreight.replace(',', '.'));
        return declaredFreight.trim() !== '' && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
    }, [declaredFreight]);
    // Só vai no pedido o que foi editado; vazio ou igual = o padrão do backend.
    const freightOverride =
        freightEditable && declaredFreightCents !== null && declaredFreightCents !== defaultFreightCents
            ? declaredFreightCents
            : null;
    // Com reserva viva da cotação: mudar o frete recria o pedido lá.
    const reservedFreightCents = threeCq?.reservedFreightBrlCents ?? null;
    const freightDiffersFromReservation =
        reservedFreightCents !== null && freightOverride !== null && freightOverride !== reservedFreightCents;

    /** Depois de vincular um item: só o bloco da 3CQ muda (vínculos e avisos). */
    async function reloadThreeCq() {
        try {
            const reloaded = await api<CarrierDraft>(`/packages/${packageId}/carrier-shipments/draft`);
            setDraft((current) => (current ? { ...current, threeCq: reloaded.threeCq } : reloaded));
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        }
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!draft || !consignee) return;
        // O minLength do navegador só confere campo editado: nome curto que veio
        // do cadastro passaria, e a recusa da Westlink queima uma tentativa.
        // Mínimo de 25 é regra da Westlink; as outras conferem no backend.
        const short =
            isThreeCq || strictDeclaration
                ? []
                : draft.items.filter((_, index) => items[index].englishName.trim().length < ENGLISH_NAME_MIN_LENGTH);
        if (short.length > 0) {
            setError(
                t('carrier.create.englishNameTooShort', {
                    count: ENGLISH_NAME_MIN_LENGTH,
                    names: short.map((item) => item.productName).join(', '),
                }),
            );
            return;
        }
        // Sem TOTP desde 08/12/2026: a confirmação é o passo que segura o
        // clique sem querer (a criação gera o pedido na transportadora).
        if (submitting) return;
        const confirmed = await confirm({
            title: t('carrier.create.confirmTitle'),
            description: t('carrier.create.confirmDescription', {
                carrier: channel ? carrierName(channel.integration) : '',
                line: channel ? `${channel.code} · ${channel.name}` : channelCode,
            }),
            confirmLabel: t('carrier.create.submit'),
        });
        if (!confirmed) return;
        setSubmitting(true);
        setError(undefined);
        try {
            const result = await api<CarrierRefresh>(`/packages/${packageId}/carrier-shipments`, {
                method: 'POST',
                body: JSON.stringify({
                    channelCode,
                    parcel: {
                        weightGrams: Number(parcel.weightGrams),
                        lengthMillimeters: Number(parcel.lengthMillimeters),
                        widthMillimeters: Number(parcel.widthMillimeters),
                        heightMillimeters: Number(parcel.heightMillimeters),
                    },
                    consignee: {
                        ...consignee,
                        district: consignee.district || null,
                        address2: consignee.address2 || null,
                    },
                    items: draft.items.map((item, index) => {
                        // Na 3CQ o backend declara o produto vinculado; mandamos o mesmo.
                        const link = isThreeCq ? threeCqByLine.get(item.lineKey)?.link : null;
                        return {
                            orderItemId: item.orderItemId,
                            productId: item.boxName ? item.productId : null,
                            quantity: item.quantity,
                            englishName: (link?.foreignName ?? items[index].englishName).trim().slice(0, 64),
                            chineseName: (link?.chineseName ?? items[index].chineseName).trim().slice(0, 100),
                            hsCode: (link ? link.hsCode : items[index].hsCode.trim()) || null,
                            unitNetWeightGrams: Number(items[index].unitNetWeightGrams),
                            unitDeclaredUsdCents: Math.max(1, Math.round(Number(items[index].unitDeclaredUsd) * 100)),
                            unitDeclaredBrlCents: link ? link.priceBrlCents : null,
                            ...(strictDeclaration ? { hasBattery: items[index].hasBattery } : {}),
                        };
                    }),
                    rememberOnProducts: isThreeCq ? false : remember,
                    ...(isThreeCq && freightOverride !== null ? { declaredFreightBrlCents: freightOverride } : {}),
                }),
            });
            onCreated(result);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setSubmitting(false);
        }
    }

    const blocked = draft ? !draft.readyToCreate : false;
    const threeCqMissingSaleUrl =
        isThreeCq && !composition?.custom
            ? (threeCq?.items ?? []).filter((entry) => entry.link && !entry.link.saleUrl).length
            : 0;
    const threeCqUnlinked =
        isThreeCq &&
        ((threeCq?.unlinkedCount ?? 1) > 0 || threeCqMissingSaleUrl > 0 || Boolean(composition?.problem));

    /**
     * Lojista: troca CPF ↔ CNPJ no pacote (o mesmo PUT da página do pacote) e
     * traz de volta nome e documento novos; o resto do formulário fica.
     */
    async function switchDocument(next: 'CPF' | 'CNPJ') {
        setSwitchingDocument(true);
        setError(undefined);
        try {
            const updated = await api<AdminPackage>(`/packages/${packageId}/recipient-document`, {
                method: 'PUT',
                body: JSON.stringify({ document: next }),
            });
            onPackageChanged?.(updated);
            const reloaded = await api<CarrierDraft>(`/packages/${packageId}/carrier-shipments/draft`);
            setDraft((current) => (current ? { ...current, recipientDocument: reloaded.recipientDocument } : reloaded));
            setConsignee((current) =>
                current
                    ? { ...current, name: reloaded.consignee.name, taxId: reloaded.consignee.taxId }
                    : reloaded.consignee,
            );
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setSwitchingDocument(false);
        }
    }

    return (
        <Modal
            closeLabel={t('common.closeAria')}
            description={isLtsd ? t('carrier.create.descriptionLtsd') : t('carrier.create.description')}
            onClose={onClose}
            open
            size="large"
            title={isLtsd ? t('carrier.create.titleLtsd') : t('carrier.create.title')}
            footer={
                <>
                    <Button disabled={submitting} onClick={onClose} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        disabled={!draft || blocked || threeCqUnlinked}
                        form={FORM_ID}
                        loading={submitting}
                        type="submit"
                    >
                        {t('carrier.create.submit')}
                    </Button>
                </>
            }
        >
            {loadError && (
                <Alert tone="danger">
                    <p>{loadError}</p>
                </Alert>
            )}
            {!draft && !loadError && <SkeletonCards label={t('carrier.create.loading')} />}

            {draft && consignee && (
                <form className="grid gap-6" id={FORM_ID} onSubmit={submit}>
                    {blocked && (
                        <Alert tone="warning" title={t('carrier.create.blocked')}>
                            <p>{draft.blockingReason}</p>
                        </Alert>
                    )}

                    <fieldset className="m-0 grid gap-3 border-0 p-0">
                        <legend className="mb-2 text-sm font-semibold text-ink dark:text-night-text">
                            {t('carrier.create.channel')}
                        </legend>
                        <Select
                            hideLabel
                            label={t('carrier.create.channel')}
                            name="channelCode"
                            onChange={(event) => setChannelCode(event.target.value)}
                            options={channels.map((option) => ({
                                value: option.code,
                                label: `${carrierName(option.integration)} · ${option.code} · ${option.name}${option.preferred ? ` (${t('carrier.channel.preferred')})` : ''}`,
                            }))}
                            value={channelCode}
                        />
                        {channel && (
                            <details className="rounded-lg border border-line p-3 dark:border-night-line">
                                <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-semibold text-ink dark:text-night-text">
                                    {t('carrier.quote.details')}
                                    <CarrierChannelBadges channel={channel} />
                                </summary>
                                <div className="mt-3">
                                    <CarrierChannelDetails channel={channel} />
                                </div>
                            </details>
                        )}
                    </fieldset>

                    <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-4">
                        <legend className="mb-2 text-sm font-semibold text-ink dark:text-night-text">
                            {t('carrier.create.parcel')}
                        </legend>
                        {(
                            [
                                ['weightGrams', t('carrier.quote.weight'), 'g'],
                                ['lengthMillimeters', t('carrier.quote.length'), 'mm'],
                                ['widthMillimeters', t('carrier.quote.width'), 'mm'],
                                ['heightMillimeters', t('carrier.quote.height'), 'mm'],
                            ] as const
                        ).map(([name, label, suffix]) => (
                            <Input
                                inputMode="numeric"
                                key={name}
                                label={label}
                                min={1}
                                onChange={(event) =>
                                    setParcel((current) => ({ ...current, [name]: event.target.value }))
                                }
                                required
                                suffix={suffix}
                                type="number"
                                value={parcel[name]}
                            />
                        ))}
                    </fieldset>

                    <ConsigneeFields
                        consignee={consignee}
                        districtRequired={isThreeCq}
                        document={draft.recipientDocument}
                        onChange={setConsignee}
                        onSwitchDocument={(next) => void switchDocument(next)}
                        switchingDocument={switchingDocument}
                    />

                    <fieldset className="m-0 grid gap-3 border-0 p-0">
                        <legend className="mb-1 text-sm font-semibold text-ink dark:text-night-text">
                            {t('carrier.create.declaration')}
                        </legend>
                        <p className="m-0 text-xs leading-relaxed text-muted dark:text-night-muted">
                            {isThreeCq
                                ? t('threeCq.draft.hint')
                                : isLtsd
                                  ? t('carrier.create.declarationHintLtsd')
                                  : isAnjun
                                    ? t('carrier.create.declarationHintAnjun')
                                    : t('carrier.create.declarationHint')}
                        </p>
                        {draft.taxReservation && (
                            <Alert tone={channel?.integration === draft.taxReservation.provider ? 'info' : 'warning'}>
                                <p>
                                    {channel?.integration === draft.taxReservation.provider
                                        ? t(isAnjun ? 'carrier.create.reservationUsedAnjun' : 'carrier.create.reservationUsed', {
                                              number: draft.taxReservation.externalId,
                                              importTax: brlText(draft.taxReservation.importTaxBrl),
                                              icms: brlText(draft.taxReservation.icmsTaxBrl),
                                          })
                                        : t('carrier.create.reservationOther', {
                                              number: draft.taxReservation.externalId,
                                              provider: draft.taxReservation.provider,
                                          })}
                                </p>
                            </Alert>
                        )}
                        {isThreeCq && threeCq && threeCq.unlinkedCount > 0 && (
                            <Alert tone="warning">
                                <p>{t('threeCq.draft.unlinked', { count: threeCq.unlinkedCount })}</p>
                            </Alert>
                        )}
                        {threeCqMissingSaleUrl > 0 && (
                            <Alert tone="warning">
                                <p>{t('threeCq.draft.missingSaleUrl', { count: threeCqMissingSaleUrl })}</p>
                            </Alert>
                        )}
                        {isThreeCq && composition && (
                            <DeclarationComposition
                                composition={composition}
                                onChanged={() => void reloadThreeCq()}
                                packageId={packageId}
                            />
                        )}
                        {isThreeCq && threeCq && threeCq.warnings.length > 0 && (
                            <Alert tone="warning" title={t('threeCq.draft.warnings')}>
                                <ul className="m-0 grid gap-1 pl-4">
                                    {threeCq.warnings.map((warning) => (
                                        <li key={warning}>{warning}</li>
                                    ))}
                                </ul>
                            </Alert>
                        )}
                        {draft.items.map((item, index) =>
                            isThreeCq ? (
                                <ThreeCqDeclarationItem
                                    byComposition={Boolean(composition?.custom)}
                                    entry={threeCqByLine.get(item.lineKey) ?? null}
                                    form={items[index]}
                                    item={item}
                                    key={item.lineKey}
                                    onChange={(next) =>
                                        setItems((current) =>
                                            current.map((entry, position) => (position === index ? next : entry)),
                                        )
                                    }
                                    onLinked={() => void reloadThreeCq()}
                                />
                            ) : (
                                <DeclarationItem
                                    form={items[index]}
                                    maxChineseName={isLtsd ? 65 : 100}
                                    strict={strictDeclaration}
                                    isThreeCq={false}
                                    item={item}
                                    key={item.lineKey}
                                    onChange={(next) =>
                                        setItems((current) =>
                                            current.map((entry, position) => (position === index ? next : entry)),
                                        )
                                    }
                                />
                            ),
                        )}
                        <p className="m-0 text-right text-sm font-semibold text-ink dark:text-night-text">
                            {t('carrier.create.total', {
                                amount: isThreeCq ? brl(declaredTotalCents) : usd(declaredTotalCents),
                            })}
                        </p>
                        {freightEditable && (
                            <div className="grid gap-2">
                                <Input
                                    hint={t('threeCq.draft.freightHint')}
                                    inputMode="decimal"
                                    label={t('threeCq.draft.freightLabel')}
                                    min={0}
                                    onChange={(event) => setDeclaredFreight(event.target.value)}
                                    step="0.01"
                                    suffix="R$"
                                    type="number"
                                    value={declaredFreight}
                                />
                                {freightDiffersFromReservation && reservedFreightCents !== null && (
                                    <Alert tone="warning">
                                        <p>{t('threeCq.draft.freightChanged', { amount: brl(reservedFreightCents) })}</p>
                                    </Alert>
                                )}
                            </div>
                        )}
                        {!isThreeCq && (
                            <Checkbox
                                checked={remember}
                                description={t('carrier.create.rememberHint')}
                                label={t('carrier.create.remember')}
                                onChange={(event) => setRemember(event.target.checked)}
                            />
                        )}
                    </fieldset>

                    {error && (
                        <div ref={errorRef}>
                            <Alert
                                tone="danger"
                                title={isLtsd ? t('carrier.create.errorTitleLtsd') : t('carrier.create.errorTitle')}
                            >
                                <p>{error}</p>
                            </Alert>
                        </div>
                    )}
                </form>
            )}
        </Modal>
    );
}

function ConsigneeFields({
    consignee,
    districtRequired,
    document,
    onChange,
    onSwitchDocument,
    switchingDocument,
}: {
    consignee: CarrierConsignee;
    /** A 3CQ (importação comercial) exige o bairro. */
    districtRequired: boolean;
    document: CarrierDraft['recipientDocument'];
    onChange: (next: CarrierConsignee) => void;
    onSwitchDocument: (next: 'CPF' | 'CNPJ') => void;
    switchingDocument: boolean;
}) {
    const isCnpj = document?.current === 'CNPJ';
    const { t } = useTranslation();
    const set = (name: keyof CarrierConsignee) => (event: { target: { value: string } }) =>
        onChange({ ...consignee, [name]: event.target.value });

    return (
        <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-6">
            <legend className="mb-2 text-sm font-semibold text-ink dark:text-night-text">
                {t('carrier.create.consignee')}
            </legend>
            {document?.switchable && (
                <Select
                    disabled={switchingDocument}
                    fieldClassName="sm:col-span-6"
                    hint={t('carrier.create.documentHint')}
                    label={t('carrier.create.document')}
                    name="recipientDocument"
                    onChange={(event) => onSwitchDocument(event.target.value as 'CPF' | 'CNPJ')}
                    options={[
                        { value: 'CPF', label: t('carrier.create.documentCpf') },
                        { value: 'CNPJ', label: t('carrier.create.documentCnpj') },
                    ]}
                    value={document.current}
                />
            )}
            <Input
                fieldClassName="sm:col-span-3"
                label={t('carrier.create.name')}
                maxLength={64}
                onChange={set('name')}
                required
                value={consignee.name}
            />
            <Input
                fieldClassName="sm:col-span-3"
                label={t('carrier.create.email')}
                maxLength={128}
                onChange={set('email')}
                required
                type="email"
                value={consignee.email}
            />
            <Input
                fieldClassName="sm:col-span-2"
                inputMode="numeric"
                label={t('carrier.create.phone')}
                onChange={set('phone')}
                pattern="\d{8,15}"
                required
                value={consignee.phone}
            />
            <Input
                fieldClassName="sm:col-span-2"
                // CNPJ novo pode ter letras nas 12 primeiras posições.
                inputMode={isCnpj ? 'text' : 'numeric'}
                label={isCnpj ? t('carrier.create.taxIdCnpj') : t('carrier.create.taxId')}
                onChange={set('taxId')}
                pattern={isCnpj ? '[0-9A-Z]{12}\\d{2}' : '\\d{11}'}
                required
                value={consignee.taxId ?? ''}
            />
            <Input
                fieldClassName="sm:col-span-2"
                inputMode="numeric"
                label={t('carrier.create.postalCode')}
                onChange={set('postalCode')}
                pattern="\d{8}"
                required
                value={consignee.postalCode}
            />
            <Input
                fieldClassName="sm:col-span-4"
                label={t('carrier.create.address')}
                maxLength={255}
                onChange={set('address')}
                required
                value={consignee.address}
            />
            <Input
                fieldClassName="sm:col-span-2"
                label={t('carrier.create.address2')}
                maxLength={50}
                onChange={set('address2')}
                value={consignee.address2 ?? ''}
            />
            <Input
                fieldClassName="sm:col-span-2"
                label={t('carrier.create.district')}
                maxLength={32}
                onChange={set('district')}
                required={districtRequired}
                value={consignee.district ?? ''}
            />
            <Input
                fieldClassName="sm:col-span-3"
                label={t('carrier.create.city')}
                maxLength={32}
                onChange={set('city')}
                required
                value={consignee.city}
            />
            <Input
                fieldClassName="sm:col-span-1"
                label={t('carrier.create.state')}
                maxLength={32}
                onChange={set('state')}
                required
                value={consignee.state}
            />
        </fieldset>
    );
}

function DeclarationItem({
    item,
    form,
    strict,
    maxChineseName,
    isThreeCq,
    onChange,
}: {
    item: CarrierDraftItem;
    form: ItemForm;
    /** LTSD e Anjun: NCM de 8 dígitos, link da venda e bateria. */
    strict: boolean;
    maxChineseName: number;
    /** 3CQ: NCM de 6 a 8 dígitos obrigatória e valor em reais. */
    isThreeCq: boolean;
    onChange: (next: ItemForm) => void;
}) {
    const { t } = useTranslation();
    const set = (name: keyof ItemForm) => (event: { target: { value: string } }) =>
        onChange({ ...form, [name]: event.target.value });

    return (
        <div className="grid gap-3 rounded-lg border border-line p-3 dark:border-night-line">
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
                    {t('carrier.create.quantity', { count: item.quantity })} ·{' '}
                    {t('carrier.create.paid', { amount: cny(item.unitPaidAmountMinor) })}
                    {(isThreeCq || strict) && (
                        <>
                            {' · '}
                            <a
                                className="underline underline-offset-2"
                                href={item.saleUrl}
                                rel="noreferrer"
                                target="_blank"
                            >
                                {t('carrier.create.saleLink')}
                            </a>
                        </>
                    )}
                </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-6">
                <Input
                    fieldClassName="sm:col-span-3"
                    hint={
                        isThreeCq
                            ? t('carrier.create.englishNameHintThreeCq')
                            : strict
                              ? undefined
                              : t('carrier.create.englishNameHint', { count: form.englishName.trim().length })
                    }
                    label={t('carrier.create.englishName')}
                    maxLength={64}
                    // A Westlink recusa abaixo de 25 (30/11/2026) e o TOTP já foi gasto.
                    minLength={isThreeCq || strict ? undefined : ENGLISH_NAME_MIN_LENGTH}
                    onChange={set('englishName')}
                    placeholder="Trading cards"
                    required
                    value={form.englishName}
                />
                <Input
                    fieldClassName="sm:col-span-3"
                    label={t('carrier.create.chineseName')}
                    maxLength={maxChineseName}
                    onChange={set('chineseName')}
                    placeholder="卡牌"
                    required
                    value={form.chineseName}
                />
                <Input
                    fieldClassName="sm:col-span-2"
                    hint={isThreeCq ? t('carrier.create.ncmHint') : undefined}
                    inputMode="numeric"
                    label={isThreeCq || strict ? t('carrier.create.ncm') : t('carrier.create.hsCode')}
                    onChange={set('hsCode')}
                    pattern={strict ? '\\d{8}' : isThreeCq ? '\\d{6,8}' : '\\d{4,12}'}
                    required={isThreeCq || strict}
                    value={form.hsCode}
                />
                <Input
                    fieldClassName="sm:col-span-2"
                    inputMode="numeric"
                    label={t('carrier.create.unitWeight')}
                    min={1}
                    onChange={set('unitNetWeightGrams')}
                    required
                    suffix="g"
                    type="number"
                    value={form.unitNetWeightGrams}
                />
                {isThreeCq ? (
                    <Input
                        fieldClassName="sm:col-span-2"
                        inputMode="decimal"
                        label={t('carrier.create.unitValueBrl')}
                        min={0.01}
                        onChange={set('unitDeclaredBrl')}
                        required
                        step={0.01}
                        suffix="BRL"
                        type="number"
                        value={form.unitDeclaredBrl}
                    />
                ) : (
                    <Input
                        fieldClassName="sm:col-span-2"
                        inputMode="decimal"
                        label={t('carrier.create.unitValue')}
                        min={0.01}
                        onChange={set('unitDeclaredUsd')}
                        required
                        step={0.01}
                        suffix="USD"
                        type="number"
                        value={form.unitDeclaredUsd}
                    />
                )}
                {strict && (
                    <div className="flex items-end sm:col-span-6">
                        <Checkbox
                            checked={form.hasBattery}
                            label={t('carrier.create.hasBattery')}
                            onChange={(event) => onChange({ ...form, hasBattery: event.target.checked })}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * Item da declaração na 3CQ: o produto vinculado lá (só leitura) e o peso.
 * Sem vínculo, vincula aqui mesmo — vale para os próximos pacotes.
 */
function ThreeCqDeclarationItem({
    item,
    entry,
    form,
    onChange,
    onLinked,
    byComposition = false,
}: {
    item: CarrierDraftItem;
    entry: ThreeCqDraft['items'][number] | null;
    form: ItemForm;
    onChange: (next: ItemForm) => void;
    onLinked: () => void;
    /** Linhas na 3CQ montadas à mão: o vínculo deste item não vale. */
    byComposition?: boolean;
}) {
    const { t } = useTranslation();
    const [relinking, setRelinking] = useState(false);
    const link = entry?.link ?? null;

    return (
        <div className="grid gap-3 rounded-lg border border-line p-3 dark:border-night-line">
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
                    {entry?.paidBrlCents !== null && entry?.paidBrlCents !== undefined && (
                        <> · {t('threeCq.draft.paid', { amount: brl(entry.paidBrlCents) })}</>
                    )}
                </span>
            </div>
            {byComposition ? (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('threeCq.composition.byLines')}</p>
            ) : link && link.saleUrl && !relinking ? (
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    {entry?.vitrine ? <VitrineDeclaration vitrine={entry.vitrine} /> : <ThreeCqLinkSummary link={link} />}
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
            <Input
                fieldClassName="sm:max-w-[12rem]"
                inputMode="numeric"
                label={t('carrier.create.unitWeight')}
                min={1}
                onChange={(event) => onChange({ ...form, unitNetWeightGrams: event.target.value })}
                required
                suffix="g"
                type="number"
                value={form.unitNetWeightGrams}
            />
        </div>
    );
}

/** "18.00" → "18,00" (o imposto vem em reais, texto decimal). */
function brlText(value: string): string {
    return Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
