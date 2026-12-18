'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Globe2, Lock, Save, ToggleRight } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import {
    BR_EDITABLE_FIELDS,
    STORE_CURRENCIES,
    STORE_FEATURES,
    STORE_LOCALES,
    type AdminSeller,
    type AdminStoreDetail,
    type AdminStoreUpdateResponse,
    type StoreFeature,
    type StoreUpdateBody,
    type StoreUpdateWarning,
} from '@/types/company';
import { ColorField, countryLabel, invalidCountries, parseCountryList, SuperadminOnly } from '../../company-shared';
import { StoreTabs } from '../StoreTabs';

/**
 * Cadastro de uma loja (fase 5, A10b; `fase-5.md` §5). Antes era SQL.
 * SUPERADMIN, salvar pede TOTP. Na BR só nome, cor e remetente mudam (a API
 * recusa o resto); fora da BR a loja só liga com empresa vendedora e com a
 * identidade dos e-mails salva. O registro de lojas da API é em memória:
 * a mudança vale em até 5 minutos nos outros processos.
 */
export function StoreSettingsPage() {
    const { slug } = useParams<{ slug: string }>();
    return (
        <SuperadminOnly>
            <StoreSettings slug={slug} />
        </SuperadminOnly>
    );
}

interface Draft {
    name: string;
    brandColor: string;
    emailFrom: string;
    emailReplyTo: string;
    locales: string[];
    defaultLocale: string;
    currencies: string[];
    defaultCurrency: string;
    /** Margem em %, como a pessoa digita ("15,5"). */
    margin: string;
    countries: string;
    sellerId: string;
    features: Record<StoreFeature, boolean>;
    isActive: boolean;
}

const PERCENT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function draftOf(store: AdminStoreDetail): Draft {
    return {
        name: store.name,
        brandColor: store.brandColor,
        emailFrom: store.emailFrom ?? '',
        emailReplyTo: store.emailReplyTo ?? '',
        locales: [...store.locales],
        defaultLocale: store.defaultLocale,
        currencies: [...store.currencies],
        defaultCurrency: store.defaultCurrency,
        margin: PERCENT.format(store.priceMarginBp / 100),
        countries: store.countries.join(', '),
        sellerId: store.seller?.id ?? '',
        features: { ...store.features },
        isActive: store.isActive,
    };
}

/** "15,5" → 1550; texto inválido → NaN. */
function marginBp(text: string): number {
    const value = Number(text.trim().replace(/\./g, '').replace(',', '.'));
    return text.trim() === '' || !Number.isFinite(value) ? Number.NaN : Math.round(value * 100);
}

const sameList = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((item) => b.includes(item));

/** Só o que mudou vai no `PATCH` (a BR recusa campo fora da lista dela). */
function changesOf(store: AdminStoreDetail, draft: Draft): StoreUpdateBody {
    const body: StoreUpdateBody = {};
    if (draft.name.trim() !== store.name) body.name = draft.name.trim();
    if (draft.brandColor.toLowerCase() !== store.brandColor) body.brandColor = draft.brandColor.toLowerCase();
    const from = draft.emailFrom.trim() || null;
    if (from !== store.emailFrom) body.emailFrom = from;
    const replyTo = draft.emailReplyTo.trim() || null;
    if (replyTo !== store.emailReplyTo) body.emailReplyTo = replyTo;
    if (store.isBr) return body;

    if (!sameList(draft.locales, store.locales)) body.locales = draft.locales;
    if (draft.defaultLocale !== store.defaultLocale) body.defaultLocale = draft.defaultLocale;
    if (!sameList(draft.currencies, store.currencies)) body.currencies = draft.currencies;
    if (draft.defaultCurrency !== store.defaultCurrency) body.defaultCurrency = draft.defaultCurrency;
    const bp = marginBp(draft.margin);
    if (bp !== store.priceMarginBp) body.priceMarginBp = bp;
    const countries = parseCountryList(draft.countries);
    if (!sameList(countries, store.countries)) body.countries = countries;
    const sellerId = draft.sellerId || null;
    if (sellerId !== (store.seller?.id ?? null)) body.sellerId = sellerId;
    const features = Object.fromEntries(
        STORE_FEATURES.filter((key) => draft.features[key] !== store.features[key]).map((key) => [
            key,
            draft.features[key],
        ]),
    );
    if (Object.keys(features).length > 0) body.features = features;
    if (draft.isActive !== store.isActive) body.isActive = draft.isActive;
    return body;
}

function StoreSettings({ slug }: { slug: string }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [store, setStore] = useState<AdminStoreDetail>();
    const [sellers, setSellers] = useState<AdminSeller[]>([]);
    const [draft, setDraft] = useState<Draft>();
    const [error, setError] = useState<string>();
    const [warnings, setWarnings] = useState<StoreUpdateWarning[]>([]);
    const [confirming, setConfirming] = useState(false);

    useEffect(() => {
        Promise.all([api<AdminStoreDetail>(`/stores/${slug}`), api<AdminSeller[]>('/sellers').catch(() => [])])
            .then(([loaded, list]) => {
                setStore(loaded);
                setDraft(draftOf(loaded));
                setSellers(list);
            })
            .catch((err) =>
                setError(
                    err instanceof ApiError && err.status === 404
                        ? t('company.stores.notFound', { slug })
                        : err instanceof ApiError
                          ? err.message
                          : t('company.stores.loadError'),
                ),
            );
    }, [slug, t]);

    const changes = useMemo(() => (store && draft ? changesOf(store, draft) : {}), [store, draft]);
    const problems = useMemo(() => (store && draft ? problemsOf(store, draft, t) : []), [store, draft, t]);
    const dirty = Object.keys(changes).length > 0;

    if (error)
        return (
            <div className="grid gap-6">
                <PageHeader backHref="/admin/empresa/lojas" backLabel={t('company.stores.back')} title={slug} />
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            </div>
        );
    if (!store || !draft) return <SkeletonCards label={t('company.stores.title')} />;

    const locked = (field: keyof StoreUpdateBody) => store.isBr && !BR_EDITABLE_FIELDS.has(field);
    const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
        setDraft((current) => (current ? { ...current, [key]: value } : current));
    const removedCountries = store.countries.filter((code) => !parseCountryList(draft.countries).includes(code));

    async function save(totpCode: string) {
        const response = await api<AdminStoreUpdateResponse>(`/stores/${slug}`, {
            method: 'PATCH',
            body: JSON.stringify({ ...changes, totpCode }),
        });
        setStore(response.store);
        setDraft(draftOf(response.store));
        setWarnings(response.warnings);
        setConfirming(false);
        notify({ tone: 'success', title: t('company.stores.saved'), description: t('company.stores.within5min') });
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref="/admin/empresa/lojas"
                backLabel={t('company.stores.back')}
                title={store.name}
                description={t('company.stores.detailDescription')}
                badge={
                    <StatusPill tone={store.isActive ? 'success' : 'neutral'}>
                        {store.isActive ? t('company.stores.active') : t('company.stores.inactive')}
                    </StatusPill>
                }
                meta={`${store.slug} · ${store.code}`}
            />
            <StoreTabs slug={store.slug} />

            <Alert tone="info" title={t('company.stores.within5minTitle')}>
                <p>{t('company.stores.within5min')}</p>
            </Alert>
            {store.isBr && (
                <Alert tone="warning" title={t('company.stores.brTitle')}>
                    <p>{t('company.stores.brBody')}</p>
                </Alert>
            )}
            {warnings.map((warning) => (
                <Alert
                    key={warning.country}
                    tone="warning"
                    title={t('company.stores.countryWarningTitle', {
                        country: `${countryLabel(warning.country)} (${warning.country})`,
                        count: warning.activeAddresses,
                    })}
                >
                    <p>{warning.message}</p>
                </Alert>
            ))}

            <SectionCard title={t('company.stores.identity')} icon={<ToggleRight className="h-4 w-4" />}>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                        label={t('company.stores.name')}
                        maxLength={80}
                        minLength={2}
                        onChange={(event) => set('name', event.target.value)}
                        value={draft.name}
                    />
                    <ColorField
                        label={t('company.stores.brandColor')}
                        hint={t('company.stores.brandColorHint')}
                        value={draft.brandColor}
                        onChange={(value) => set('brandColor', value)}
                    />
                    <Input
                        hint={t('company.stores.emailFromHint')}
                        label={t('company.stores.emailFrom')}
                        maxLength={200}
                        onChange={(event) => set('emailFrom', event.target.value)}
                        placeholder="MaoBloom <ola@maobloom.com>"
                        value={draft.emailFrom}
                    />
                    <Input
                        hint={t('company.stores.emailReplyToHint')}
                        label={t('company.stores.emailReplyTo')}
                        maxLength={200}
                        onChange={(event) => set('emailReplyTo', event.target.value)}
                        type="email"
                        value={draft.emailReplyTo}
                    />
                </div>
                <p className="mt-3 mb-0 text-xs text-muted dark:text-night-muted">
                    {t('company.stores.brandHint')}{' '}
                    <Link
                        className="text-primary no-underline hover:underline dark:text-night-accent"
                        href={`/admin/empresa/lojas/${store.slug}/emails`}
                    >
                        {t('company.stores.tabEmails')}
                    </Link>
                </p>
            </SectionCard>

            <SectionCard
                title={t('company.stores.selling')}
                icon={<Globe2 className="h-4 w-4" />}
                action={store.isBr ? <ReadOnlyPill /> : undefined}
            >
                <div className="grid gap-5">
                    <ChoiceGroup
                        label={t('company.stores.locales')}
                        hint={t('company.stores.localesHint')}
                        options={STORE_LOCALES.map((value) => ({
                            value,
                            label: t(`company.stores.localeNames.${value}`),
                        }))}
                        selected={draft.locales}
                        disabled={locked('locales')}
                        onChange={(next) => set('locales', next)}
                    />
                    <Select
                        disabled={locked('defaultLocale')}
                        label={t('company.stores.defaultLocale')}
                        onChange={(event) => set('defaultLocale', event.target.value)}
                        options={STORE_LOCALES.map((value) => ({
                            value,
                            label: t(`company.stores.localeNames.${value}`),
                            disabled: !draft.locales.includes(value),
                        }))}
                        value={draft.defaultLocale}
                    />
                    <ChoiceGroup
                        label={t('company.stores.currencies')}
                        hint={t('company.stores.currenciesHint')}
                        options={STORE_CURRENCIES.map((value) => ({ value, label: value }))}
                        selected={draft.currencies}
                        disabled={locked('currencies')}
                        onChange={(next) => set('currencies', next)}
                    />
                    <Select
                        disabled={locked('defaultCurrency')}
                        label={t('company.stores.defaultCurrency')}
                        onChange={(event) => set('defaultCurrency', event.target.value)}
                        options={STORE_CURRENCIES.map((value) => ({
                            value,
                            label: value,
                            disabled: !draft.currencies.includes(value),
                        }))}
                        value={draft.defaultCurrency}
                    />
                    <Input
                        disabled={locked('priceMarginBp')}
                        hint={t('company.stores.marginHint')}
                        inputMode="decimal"
                        label={t('company.stores.margin')}
                        onChange={(event) => set('margin', event.target.value)}
                        suffix="%"
                        value={draft.margin}
                    />
                    <div className="grid gap-2">
                        <Input
                            disabled={locked('countries')}
                            hint={t('company.stores.countriesHint')}
                            label={t('company.stores.countries')}
                            onChange={(event) => set('countries', event.target.value)}
                            value={draft.countries}
                        />
                        <p className="m-0 text-xs text-muted dark:text-night-muted">
                            {parseCountryList(draft.countries)
                                .map((code) => `${countryLabel(code)} (${code})`)
                                .join(' · ')}
                        </p>
                        {removedCountries.length > 0 && (
                            <p className="m-0 text-xs text-amber-800 dark:text-amber-300">
                                {t('company.stores.countriesRemoved', { list: removedCountries.join(', ') })}
                            </p>
                        )}
                    </div>
                </div>
            </SectionCard>

            <SectionCard
                title={t('company.stores.sellerTitle')}
                description={t('company.stores.sellerDescription')}
                action={store.isBr ? <ReadOnlyPill /> : undefined}
            >
                {store.isBr ? (
                    <p className="m-0 text-sm text-muted dark:text-night-muted">{t('company.stores.sellerBr')}</p>
                ) : (
                    <div className="grid gap-2">
                        <Select
                            label={t('company.stores.seller')}
                            onChange={(event) => set('sellerId', event.target.value)}
                            options={[
                                { value: '', label: t('company.stores.sellerNone') },
                                ...sellers.map((seller) => ({
                                    value: seller.id,
                                    label: `${seller.legalName} (${seller.countryCode})`,
                                })),
                                // Vendedora atual excluída da lista (soft delete) continua visível.
                                ...(store.seller && !sellers.some((seller) => seller.id === store.seller?.id)
                                    ? [{ value: store.seller.id, label: store.seller.legalName }]
                                    : []),
                            ]}
                            value={draft.sellerId}
                        />
                        <Link
                            className="text-sm text-primary no-underline hover:underline dark:text-night-accent"
                            href="/admin/empresa/vendedoras"
                        >
                            {t('company.stores.manageSellers')}
                        </Link>
                    </div>
                )}
            </SectionCard>

            <SectionCard
                title={t('company.stores.featuresTitle')}
                description={t('company.stores.featuresDescription')}
                action={store.isBr ? <ReadOnlyPill /> : undefined}
            >
                <div className="grid gap-4">
                    <Checkbox
                        boxed
                        checked={draft.isActive}
                        description={t('company.stores.isActiveHint')}
                        disabled={locked('isActive')}
                        label={t('company.stores.isActive')}
                        onChange={(event) => set('isActive', event.target.checked)}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                        {STORE_FEATURES.map((feature) => (
                            <Checkbox
                                boxed
                                checked={draft.features[feature] === true}
                                description={t(`company.stores.featureHints.${feature}`)}
                                disabled={locked('features')}
                                key={feature}
                                label={t(`company.stores.featureNames.${feature}`)}
                                onChange={(event) =>
                                    set('features', { ...draft.features, [feature]: event.target.checked })
                                }
                            />
                        ))}
                    </div>
                    {!store.isBr && (
                        <ul className="m-0 grid gap-1 pl-5 text-xs text-muted dark:text-night-muted">
                            <li>
                                {store.emailThemeSaved
                                    ? t('company.stores.themeOk')
                                    : t('company.stores.themeRequiredHint')}
                            </li>
                            <li>{t('company.stores.sellerRequiredHint')}</li>
                        </ul>
                    )}
                </div>
            </SectionCard>

            {store.sites.length > 0 && (
                <SectionCard title={t('company.stores.sites')} description={t('company.stores.sitesHint')} dense>
                    <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
                        {store.sites.map((site) => (
                            <li className="flex flex-wrap items-center gap-2" key={site.code}>
                                <StatusPill tone={site.isActive ? 'success' : 'neutral'}>{site.kind}</StatusPill>
                                <span className="break-all text-ink dark:text-night-text">
                                    {site.origin ?? site.code}
                                </span>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            {problems.length > 1 && (
                <Alert tone="danger" title={t('company.stores.problemsTitle')}>
                    <ul className="m-0 grid gap-1 pl-5">
                        {problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                        ))}
                    </ul>
                </Alert>
            )}

            <div className="sticky bottom-3 z-20 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-lg backdrop-blur dark:border-night-line dark:bg-night-raised/95">
                <div className="flex flex-wrap items-center justify-end gap-3">
                    {problems.length > 0 ? (
                        <p className="m-0 min-w-0 flex-1 text-sm text-origin-700 dark:text-night-coral" role="status">
                            {problems[0]}
                            {problems.length > 1 ? ` (+${problems.length - 1})` : ''}
                        </p>
                    ) : (
                        <p className="m-0 min-w-0 flex-1 text-sm text-muted dark:text-night-muted" role="status">
                            {dirty ? t('company.stores.unsaved') : t('company.stores.noChanges')}
                        </p>
                    )}
                    <Button disabled={!dirty} onClick={() => setDraft(draftOf(store))} type="button" variant="ghost">
                        {t('company.stores.discard')}
                    </Button>
                    <Button disabled={!dirty || problems.length > 0} onClick={() => setConfirming(true)}>
                        <Save className="h-4 w-4" aria-hidden="true" />
                        {t('common.actions.save')}
                    </Button>
                </div>
            </div>

            <ActionDialog
                open={confirming}
                title={t('company.stores.confirmTitle', { name: store.name })}
                description={t('company.stores.confirmDescription', {
                    fields: Object.keys(changes)
                        .map((field) => t(`company.stores.fieldNames.${field as keyof StoreUpdateBody}`))
                        .join(', '),
                })}
                confirmLabel={t('common.actions.save')}
                onCancel={() => setConfirming(false)}
                onConfirm={async ({ totpCode }) => {
                    try {
                        await save(totpCode);
                    } catch (err) {
                        // 409 `store_seller_required` / `store_email_theme_required`
                        // e 400 (BR, moeda padrão fora da lista): a mensagem da
                        // API já explica; o diálogo mostra.
                        throw err instanceof ApiError ? err : new Error(t('company.stores.saveError'));
                    }
                }}
            />
        </div>
    );
}

/**
 * O que a API vai recusar, conferido antes de pedir o código: idioma e moeda
 * padrão fora da lista, país inválido, margem inválida e, fora da BR, ligar a
 * loja sem empresa vendedora ou sem a identidade dos e-mails salva.
 */
function problemsOf(store: AdminStoreDetail, draft: Draft, t: ReturnType<typeof useTranslation>['t']): string[] {
    const problems: string[] = [];
    if (draft.name.trim().length < 2) problems.push(t('company.stores.problems.name'));
    if (!/^#[0-9a-f]{6}$/i.test(draft.brandColor)) problems.push(t('company.stores.problems.color'));
    if (store.isBr) return problems;
    if (draft.locales.length === 0) problems.push(t('company.stores.problems.noLocale'));
    else if (!draft.locales.includes(draft.defaultLocale)) problems.push(t('company.stores.problems.defaultLocale'));
    if (draft.currencies.length === 0) problems.push(t('company.stores.problems.noCurrency'));
    else if (!draft.currencies.includes(draft.defaultCurrency))
        problems.push(t('company.stores.problems.defaultCurrency'));
    const bp = marginBp(draft.margin);
    if (!Number.isInteger(bp) || bp < 0 || bp > 100_000) problems.push(t('company.stores.problems.margin'));
    const countries = parseCountryList(draft.countries);
    const invalid = invalidCountries(countries);
    if (countries.length === 0) problems.push(t('company.stores.problems.noCountry'));
    if (invalid.length > 0) problems.push(t('company.stores.problems.country', { list: invalid.join(', ') }));
    if (draft.isActive && !draft.sellerId)
        problems.push(
            store.isActive ? t('company.stores.problems.sellerActive') : t('company.stores.problems.sellerToActivate'),
        );
    const turningOn =
        draft.isActive &&
        (!store.isActive || STORE_FEATURES.some((key) => draft.features[key] && !store.features[key]));
    if (turningOn && !store.emailThemeSaved) problems.push(t('company.stores.problems.theme'));
    return problems;
}

function ReadOnlyPill() {
    const { t } = useTranslation();
    return (
        <StatusPill tone="neutral">
            <Lock className="mr-1 inline h-3 w-3" aria-hidden="true" />
            {t('company.stores.readOnly')}
        </StatusPill>
    );
}

function ChoiceGroup({
    label,
    hint,
    options,
    selected,
    disabled,
    onChange,
}: {
    label: string;
    hint?: ReactNode;
    options: Array<{ value: string; label: string }>;
    selected: string[];
    disabled?: boolean;
    onChange: (next: string[]) => void;
}) {
    return (
        <fieldset className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-ink dark:text-night-text">{label}</legend>
            <div className="flex flex-wrap gap-2">
                {options.map((option) => (
                    <Checkbox
                        boxed
                        checked={selected.includes(option.value)}
                        disabled={disabled}
                        key={option.value}
                        label={option.label}
                        onChange={(event) =>
                            onChange(
                                event.target.checked
                                    ? [...selected, option.value]
                                    : selected.filter((value) => value !== option.value),
                            )
                        }
                    />
                ))}
            </div>
            {hint && <p className="m-0 text-xs text-muted dark:text-night-muted">{hint}</p>}
        </fieldset>
    );
}
