'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, ImageUp, Monitor, Plus, Save, Send, Smartphone, Trash2, TriangleAlert } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { SkeletonCards } from '@/components/admin/Skeleton';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError, uploadToPresignedUrl } from '@/services/api';
import {
    contrastRatio,
    EMAIL_CONTRAST_MIN,
    EMAIL_CONTRAST_PAIRS,
    EMAIL_FONT_STACKS,
    EMAIL_PREVIEW_KINDS,
    EMAIL_SOCIAL_NETWORKS,
    EMAIL_THEME_COLOR_KEYS,
    isHexColor,
    NEUTRAL_EMAIL_COLORS,
    type EmailFontStack,
    type EmailLocale,
    type EmailLogoUpload,
    type EmailPreviewKind,
    type EmailSocialNetwork,
    type EmailTheme,
    type EmailThemeColors,
    type EmailThemeLogo,
    type LocalizedText,
    type StoreEmailPreview,
    type StoreEmailThemeResponse,
} from '@/types/company';
import { apiProblems, ColorField, SuperadminOnly } from '../../../company-shared';
import { StoreTabs } from '../../StoreTabs';

/**
 * Identidade dos e-mails de uma loja (fase 5, A9; `fase-5.md` §4 "Tema" e §5).
 * Formulário do tema ao lado da prévia montada pela API com o rascunho
 * (`POST /stores/:slug/email-preview`), em PT e EN, no tamanho de celular e
 * de computador. Salvar pede TOTP e vale no próximo envio da loja (até 5
 * minutos). Na BR o e-mail sai pelos templates do Resend: publicar exige
 * `emails:build` + `emails:push`.
 */
export function EmailThemePage() {
    const { slug } = useParams<{ slug: string }>();
    return (
        <SuperadminOnly>
            <EmailThemeEditor slug={slug} />
        </SuperadminOnly>
    );
}

interface Draft {
    brandName: string;
    logo: EmailThemeLogo | null;
    logoOnLight: EmailThemeLogo | null;
    colors: EmailThemeColors;
    fontStack: EmailFontStack;
    buttonRadius: string;
    cardRadius: string;
    footerText: Record<EmailLocale, string>;
    signature: Record<EmailLocale, string>;
    social: Array<{ network: EmailSocialNetwork; url: string }>;
    supportUrl: string;
    /** O painel não edita; vai de volta como veio (a BR tem um rodapé de texto próprio). */
    footerTextPlain: LocalizedText | null;
}

const MAX_SOCIAL = 6;

function draftOf(theme: EmailTheme | null): Draft {
    return {
        brandName: theme?.brandName ?? '',
        logo: theme?.logo ?? null,
        logoOnLight: theme?.logoOnLight ?? null,
        colors: { ...NEUTRAL_EMAIL_COLORS, ...theme?.colors },
        fontStack: theme?.fontStack ?? 'arial',
        buttonRadius: String(theme?.buttonRadius ?? 10),
        cardRadius: String(theme?.cardRadius ?? 20),
        footerText: { 'pt-BR': theme?.footerText?.['pt-BR'] ?? '', en: theme?.footerText?.en ?? '' },
        signature: { 'pt-BR': theme?.signature?.['pt-BR'] ?? '', en: theme?.signature?.en ?? '' },
        social: theme?.social ? [...theme.social] : [],
        supportUrl: theme?.supportUrl ?? '',
        footerTextPlain: theme?.footerTextPlain ?? null,
    };
}

function localizedOrNull(text: Record<EmailLocale, string>): LocalizedText | null {
    const out: LocalizedText = {};
    if (text['pt-BR'].trim()) out['pt-BR'] = text['pt-BR'].trim();
    if (text.en.trim()) out.en = text.en.trim();
    return Object.keys(out).length > 0 ? out : null;
}

const radius = (value: string) => (value.trim() === '' ? Number.NaN : Number(value));

/** O tema como a API espera (`validateEmailTheme`); a validação de verdade é dela. */
function themeOf(draft: Draft): Record<string, unknown> {
    return {
        brandName: draft.brandName.trim() || null,
        logo: draft.logo,
        logoOnLight: draft.logoOnLight,
        colors: draft.colors,
        fontStack: draft.fontStack,
        buttonRadius: radius(draft.buttonRadius),
        cardRadius: radius(draft.cardRadius),
        footerText: localizedOrNull(draft.footerText),
        footerTextPlain: draft.footerTextPlain,
        social: draft.social.map((entry) => ({ network: entry.network, url: entry.url.trim() })),
        supportUrl: draft.supportUrl.trim() || null,
        signature: localizedOrNull(draft.signature),
    };
}

function EmailThemeEditor({ slug }: { slug: string }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [loaded, setLoaded] = useState<StoreEmailThemeResponse>();
    const [draft, setDraft] = useState<Draft>();
    const [error, setError] = useState<string>();
    const [problems, setProblems] = useState<string[]>([]);
    const [confirming, setConfirming] = useState(false);

    useEffect(() => {
        api<StoreEmailThemeResponse>(`/stores/${slug}/email-theme`)
            .then((response) => {
                setLoaded(response);
                setDraft(draftOf(response.theme));
            })
            .catch((err) =>
                setError(
                    err instanceof ApiError && err.status === 404
                        ? t('company.stores.notFound', { slug })
                        : err instanceof ApiError
                          ? err.message
                          : t('company.emailTheme.loadError'),
                ),
            );
    }, [slug, t]);

    const theme = useMemo(() => (draft ? themeOf(draft) : null), [draft]);
    const savedJson = useMemo(() => (loaded ? JSON.stringify(themeOf(draftOf(loaded.theme))) : ''), [loaded]);
    const dirty = theme !== null && (loaded?.theme === null || JSON.stringify(theme) !== savedJson);

    if (error)
        return (
            <div className="grid gap-6">
                <PageHeader backHref="/admin/empresa/lojas" backLabel={t('company.stores.back')} title={slug} />
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            </div>
        );
    if (!loaded || !draft || !theme) return <SkeletonCards label={t('company.emailTheme.title')} />;

    const isBr = loaded.delivery === 'RESEND_TEMPLATES';
    const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
        setDraft((current) => (current ? { ...current, [key]: value } : current));

    async function save(totpCode: string) {
        try {
            const response = await api<StoreEmailThemeResponse>(`/stores/${slug}/email-theme`, {
                method: 'PUT',
                body: JSON.stringify({ theme, totpCode }),
            });
            setLoaded(response);
            setDraft(draftOf(response.theme));
            setProblems([]);
            setConfirming(false);
            notify({
                tone: 'success',
                title: t('company.emailTheme.saved'),
                description: isBr ? t('company.emailTheme.brPublish') : t('company.stores.within5min'),
            });
        } catch (err) {
            // Tema inválido (400 com `problems`): a lista aparece na página,
            // ao lado de cada assunto. O TOTP só é conferido depois do tema.
            const list = err instanceof ApiError ? apiProblems(err.body) : [];
            if (list.length > 0) {
                setProblems(list);
                setConfirming(false);
                return;
            }
            throw err;
        }
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                backHref="/admin/empresa/lojas"
                backLabel={t('company.stores.back')}
                title={t('company.emailTheme.titleOf', { name: loaded.store.name })}
                description={t('company.emailTheme.description')}
            />
            <StoreTabs slug={loaded.store.slug} />

            {isBr ? (
                <Alert tone="warning" title={t('company.emailTheme.brTitle')}>
                    <p>{t('company.emailTheme.brPublish')}</p>
                </Alert>
            ) : (
                <Alert tone="info" title={t('company.stores.within5minTitle')}>
                    <p>{t('company.emailTheme.liveBody')}</p>
                </Alert>
            )}
            {loaded.theme === null && (
                <Alert tone="warning" title={t('company.emailTheme.noThemeTitle')}>
                    <p>{t('company.emailTheme.noThemeBody')}</p>
                </Alert>
            )}
            {problems.length > 0 && (
                <Alert tone="danger" title={t('company.emailTheme.problemsTitle')}>
                    <ul className="m-0 grid gap-1 pl-5">
                        {problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                        ))}
                    </ul>
                </Alert>
            )}

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-6">
                    <SectionCard title={t('company.emailTheme.brand')}>
                        <div className="grid gap-4">
                            <Input
                                hint={t('company.emailTheme.brandNameHint', { name: loaded.store.name })}
                                label={t('company.emailTheme.brandName')}
                                maxLength={60}
                                onChange={(event) => set('brandName', event.target.value)}
                                value={draft.brandName}
                            />
                            <LogoField
                                label={t('company.emailTheme.logo')}
                                hint={t('company.emailTheme.logoHint')}
                                slug={slug}
                                variant="logo"
                                value={draft.logo}
                                background={draft.colors.header}
                                onChange={(logo) => set('logo', logo)}
                            />
                            <LogoField
                                label={t('company.emailTheme.logoOnLight')}
                                hint={t('company.emailTheme.logoOnLightHint')}
                                slug={slug}
                                variant="logoOnLight"
                                value={draft.logoOnLight}
                                background={draft.colors.footer}
                                optional
                                onChange={(logo) => set('logoOnLight', logo)}
                            />
                        </div>
                    </SectionCard>

                    <SectionCard
                        title={t('company.emailTheme.colors')}
                        description={t('company.emailTheme.colorsHint')}
                    >
                        <ContrastReport colors={draft.colors} />
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            {EMAIL_THEME_COLOR_KEYS.map((key) => (
                                <ColorField
                                    hint={t(`company.emailTheme.colorHints.${key}`)}
                                    key={key}
                                    label={t(`company.emailTheme.colorNames.${key}`)}
                                    onChange={(value) => set('colors', { ...draft.colors, [key]: value.toLowerCase() })}
                                    value={draft.colors[key]}
                                />
                            ))}
                        </div>
                    </SectionCard>

                    <SectionCard title={t('company.emailTheme.typography')}>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Select
                                fieldClassName="sm:col-span-3"
                                hint={t('company.emailTheme.fontHint')}
                                label={t('company.emailTheme.font')}
                                onChange={(event) => set('fontStack', event.target.value as EmailFontStack)}
                                options={(Object.keys(EMAIL_FONT_STACKS) as EmailFontStack[]).map((key) => ({
                                    value: key,
                                    label: t(`company.emailTheme.fontNames.${key}`),
                                }))}
                                value={draft.fontStack}
                            />
                            <Input
                                hint={t('company.emailTheme.radiusHint')}
                                inputMode="numeric"
                                label={t('company.emailTheme.buttonRadius')}
                                max={24}
                                min={0}
                                onChange={(event) => set('buttonRadius', event.target.value)}
                                suffix="px"
                                type="number"
                                value={draft.buttonRadius}
                            />
                            <Input
                                hint={t('company.emailTheme.radiusHint')}
                                inputMode="numeric"
                                label={t('company.emailTheme.cardRadius')}
                                max={24}
                                min={0}
                                onChange={(event) => set('cardRadius', event.target.value)}
                                suffix="px"
                                type="number"
                                value={draft.cardRadius}
                            />
                        </div>
                    </SectionCard>

                    <SectionCard title={t('company.emailTheme.texts')} description={t('company.emailTheme.textsHint')}>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {(['pt-BR', 'en'] as const).map((locale) => (
                                <Textarea
                                    hint={t('company.emailTheme.footerHint', {
                                        count: 300 - draft.footerText[locale].length,
                                    })}
                                    key={`footer-${locale}`}
                                    label={t('company.emailTheme.footerText', {
                                        locale: t(`company.emailTheme.localeNames.${locale}`),
                                    })}
                                    maxLength={300}
                                    onChange={(event) =>
                                        set('footerText', { ...draft.footerText, [locale]: event.target.value })
                                    }
                                    rows={3}
                                    value={draft.footerText[locale]}
                                />
                            ))}
                            {(['pt-BR', 'en'] as const).map((locale) => (
                                <Input
                                    hint={t('company.emailTheme.signatureHint')}
                                    key={`signature-${locale}`}
                                    label={t('company.emailTheme.signature', {
                                        locale: t(`company.emailTheme.localeNames.${locale}`),
                                    })}
                                    maxLength={80}
                                    onChange={(event) =>
                                        set('signature', { ...draft.signature, [locale]: event.target.value })
                                    }
                                    value={draft.signature[locale]}
                                />
                            ))}
                        </div>
                        {draft.footerTextPlain && (
                            <p className="mt-3 mb-0 text-xs text-muted dark:text-night-muted">
                                {t('company.emailTheme.footerPlainKept')}
                            </p>
                        )}
                    </SectionCard>

                    <SectionCard title={t('company.emailTheme.links')}>
                        <div className="grid gap-4">
                            <Input
                                hint={t('company.emailTheme.supportUrlHint')}
                                label={t('company.emailTheme.supportUrl')}
                                maxLength={500}
                                onChange={(event) => set('supportUrl', event.target.value)}
                                placeholder="https://"
                                type="url"
                                value={draft.supportUrl}
                            />
                            <SocialLinks value={draft.social} onChange={(social) => set('social', social)} />
                        </div>
                    </SectionCard>
                </div>

                <div className="grid min-w-0 gap-4 xl:sticky xl:top-4">
                    <PreviewPanel slug={slug} theme={theme} isBr={isBr} hasSavedTheme={loaded.theme !== null} />
                </div>
            </div>

            <div className="sticky bottom-3 z-20 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-lg backdrop-blur dark:border-night-line dark:bg-night-raised/95">
                <div className="flex flex-wrap items-center justify-end gap-3">
                    <p className="m-0 min-w-0 flex-1 text-sm text-muted dark:text-night-muted" role="status">
                        {!draft.logo
                            ? t('company.emailTheme.needLogo')
                            : dirty
                              ? t('company.stores.unsaved')
                              : t('company.stores.noChanges')}
                    </p>
                    <Button
                        disabled={!dirty}
                        onClick={() => {
                            setDraft(draftOf(loaded.theme));
                            setProblems([]);
                        }}
                        variant="ghost"
                    >
                        {t('company.stores.discard')}
                    </Button>
                    <Button disabled={!dirty || !draft.logo} onClick={() => setConfirming(true)}>
                        <Save className="h-4 w-4" aria-hidden="true" />
                        {t('common.actions.save')}
                    </Button>
                </div>
            </div>

            <ActionDialog
                open={confirming}
                title={t('company.emailTheme.confirmTitle', { name: loaded.store.name })}
                description={isBr ? t('company.emailTheme.brPublish') : t('company.emailTheme.confirmDescription')}
                confirmLabel={t('common.actions.save')}
                onCancel={() => setConfirming(false)}
                onConfirm={async ({ totpCode }) => save(totpCode)}
            />
        </div>
    );
}

/** Os três pares que a API confere (AA, 4,5:1), recalculados a cada cor. */
function ContrastReport({ colors }: { colors: EmailThemeColors }) {
    const { t } = useTranslation();
    return (
        <ul className="m-0 grid list-none gap-2 p-0" aria-live="polite">
            {EMAIL_CONTRAST_PAIRS.map(([text, background]) => {
                const valid = isHexColor(colors[text]) && isHexColor(colors[background]);
                const ratio = valid ? contrastRatio(colors[text], colors[background]) : 0;
                const ok = valid && ratio >= EMAIL_CONTRAST_MIN;
                return (
                    <li
                        className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                            ok
                                ? 'border-line dark:border-night-line'
                                : 'border-origin-300 bg-origin-50 dark:border-night-coral/40 dark:bg-night-coral-surface'
                        }`}
                        key={`${text}-${background}`}
                    >
                        <span
                            aria-hidden="true"
                            className="inline-flex h-8 min-w-14 items-center justify-center rounded-md border border-line px-2 font-semibold dark:border-night-line"
                            style={valid ? { background: colors[background], color: colors[text] } : undefined}
                        >
                            Aa
                        </span>
                        <span className="min-w-0 flex-1 text-ink dark:text-night-text">
                            {t('company.emailTheme.contrastPair', {
                                text: t(`company.emailTheme.colorNames.${text}`),
                                background: t(`company.emailTheme.colorNames.${background}`),
                            })}
                        </span>
                        <span
                            className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                                ok ? 'text-brand-700 dark:text-night-accent' : 'text-origin-700 dark:text-night-coral'
                            }`}
                        >
                            {ok ? (
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            ) : (
                                <TriangleAlert className="h-4 w-4" aria-hidden="true" />
                            )}
                            {valid ? `${ratio.toFixed(2).replace('.', ',')}:1` : '—'}
                            <span className="sr-only">
                                {ok ? t('company.emailTheme.contrastOk') : t('company.emailTheme.contrastLow')}
                            </span>
                        </span>
                    </li>
                );
            })}
            {EMAIL_CONTRAST_PAIRS.some(
                ([text, background]) =>
                    !isHexColor(colors[text]) ||
                    !isHexColor(colors[background]) ||
                    contrastRatio(colors[text], colors[background]) < EMAIL_CONTRAST_MIN,
            ) && (
                <li className="text-xs text-origin-700 dark:text-night-coral">
                    {t('company.emailTheme.contrastRule')}
                </li>
            )}
        </ul>
    );
}

/** Lê largura e altura de um PNG escolhido, para preencher o tamanho do logo. */
function imageSize(file: File): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            resolve({ width: image.naturalWidth, height: image.naturalHeight });
            URL.revokeObjectURL(url);
        };
        image.onerror = () => {
            reject(new Error('image'));
            URL.revokeObjectURL(url);
        };
        image.src = url;
    });
}

/**
 * Logo: PNG enviado pela URL pré-assinada da API (`logo-upload-url`). Só
 * vale depois de salvar o tema; a API confere no bucket que é PNG de até 1 MB.
 * Largura de exibição 80–600 px, altura proporcional, texto alternativo
 * obrigatório.
 */
function LogoField({
    label,
    hint,
    slug,
    variant,
    value,
    background,
    optional = false,
    onChange,
}: {
    label: string;
    hint: string;
    slug: string;
    variant: 'logo' | 'logoOnLight';
    value: EmailThemeLogo | null;
    background: string;
    optional?: boolean;
    onChange: (logo: EmailThemeLogo | null) => void;
}) {
    const { t } = useTranslation();
    const input = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string>();

    async function pick(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setError(undefined);
        if (file.type !== 'image/png') {
            setError(t('company.emailTheme.logoPngOnly'));
            return;
        }
        setUploading(true);
        try {
            const size = await imageSize(file);
            const presigned = await api<EmailLogoUpload>(`/stores/${slug}/email-theme/logo-upload-url`, {
                method: 'POST',
                body: JSON.stringify({ variant, contentType: 'image/png' }),
            });
            if (file.size > presigned.maxBytes) {
                setError(t('company.emailTheme.logoTooBig', { max: Math.round(presigned.maxBytes / 1024) }));
                return;
            }
            const response = await uploadToPresignedUrl(presigned, file);
            if (!response.ok) throw new Error(t('company.emailTheme.logoUploadError'));
            // Tamanho de exibição: o do arquivo, dentro de 80–600 px de largura
            // (logo de cabeçalho costuma ficar perto de 200 px).
            const width = Math.min(600, Math.max(80, Math.min(size.width, 240)));
            const height = Math.max(1, Math.min(600, Math.round((size.height * width) / Math.max(1, size.width))));
            onChange({ url: presigned.url, width, height, alt: value?.alt ?? '' });
        } catch (err) {
            setError(err instanceof Error ? err.message : t('company.emailTheme.logoUploadError'));
        } finally {
            setUploading(false);
        }
    }

    const setField = (field: 'width' | 'height' | 'alt', text: string) => {
        if (!value) return;
        onChange({ ...value, [field]: field === 'alt' ? text : Number(text) });
    };

    return (
        <fieldset className="m-0 grid gap-3 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-ink dark:text-night-text">{label}</legend>
            <div className="flex flex-wrap items-center gap-3">
                <div
                    className="flex h-20 w-full max-w-60 items-center justify-center overflow-hidden rounded-lg border border-line p-2 dark:border-night-line"
                    style={{ background: isHexColor(background) ? background : undefined }}
                >
                    {value ? (
                        // eslint-disable-next-line @next/next/no-img-element -- logo do bucket público, sem otimização
                        <img alt={value.alt} className="max-h-full max-w-full object-contain" src={value.url} />
                    ) : (
                        <span className="text-xs text-muted dark:text-night-muted">
                            {t('company.emailTheme.noLogo')}
                        </span>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    <input
                        accept="image/png"
                        className="sr-only"
                        onChange={(event) => void pick(event)}
                        ref={input}
                        tabIndex={-1}
                        type="file"
                        aria-label={label}
                    />
                    <Button loading={uploading} onClick={() => input.current?.click()} size="small" variant="secondary">
                        <ImageUp className="h-4 w-4" aria-hidden="true" />
                        {value ? t('company.emailTheme.replaceLogo') : t('company.emailTheme.uploadLogo')}
                    </Button>
                    {optional && value && (
                        <Button onClick={() => onChange(null)} size="small" variant="dangerGhost">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            {t('company.emailTheme.removeLogo')}
                        </Button>
                    )}
                </div>
            </div>
            <p className="m-0 text-xs text-muted dark:text-night-muted">{hint}</p>
            {error && <p className="m-0 text-sm text-origin-700 dark:text-night-coral">{error}</p>}
            {value && (
                <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                        fieldClassName="sm:col-span-2"
                        label={t('company.emailTheme.logoAlt')}
                        maxLength={80}
                        onChange={(event) => setField('alt', event.target.value)}
                        required
                        value={value.alt}
                    />
                    <Input
                        inputMode="numeric"
                        label={t('company.emailTheme.logoWidth')}
                        max={600}
                        min={80}
                        onChange={(event) => setField('width', event.target.value)}
                        suffix="px"
                        type="number"
                        value={String(value.width)}
                    />
                    <Input
                        inputMode="numeric"
                        label={t('company.emailTheme.logoHeight')}
                        max={600}
                        min={1}
                        onChange={(event) => setField('height', event.target.value)}
                        suffix="px"
                        type="number"
                        value={String(value.height)}
                    />
                </div>
            )}
        </fieldset>
    );
}

function SocialLinks({
    value,
    onChange,
}: {
    value: Array<{ network: EmailSocialNetwork; url: string }>;
    onChange: (next: Array<{ network: EmailSocialNetwork; url: string }>) => void;
}) {
    const { t } = useTranslation();
    const options = EMAIL_SOCIAL_NETWORKS.map((network) => ({
        value: network,
        label: t(`company.emailTheme.socialNames.${network}`),
    }));
    return (
        <fieldset className="m-0 grid gap-3 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-ink dark:text-night-text">
                {t('company.emailTheme.social')}
            </legend>
            {value.length === 0 && (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('company.emailTheme.socialEmpty')}</p>
            )}
            {value.map((entry, index) => (
                <div className="flex flex-wrap items-end gap-2" key={index}>
                    <Select
                        fieldClassName="w-36"
                        label={t('company.emailTheme.socialNetwork')}
                        hideLabel={index > 0}
                        onChange={(event) =>
                            onChange(
                                value.map((item, i) =>
                                    i === index ? { ...item, network: event.target.value as EmailSocialNetwork } : item,
                                ),
                            )
                        }
                        options={options}
                        value={entry.network}
                    />
                    <Input
                        fieldClassName="min-w-0 flex-1"
                        label={t('company.emailTheme.socialUrl')}
                        hideLabel={index > 0}
                        onChange={(event) =>
                            onChange(
                                value.map((item, i) => (i === index ? { ...item, url: event.target.value } : item)),
                            )
                        }
                        placeholder="https://"
                        type="url"
                        value={entry.url}
                    />
                    <Button
                        aria-label={t('company.emailTheme.socialRemove')}
                        onClick={() => onChange(value.filter((_, i) => i !== index))}
                        size="medium"
                        variant="dangerGhost"
                    >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                </div>
            ))}
            <div>
                <Button
                    disabled={value.length >= MAX_SOCIAL}
                    onClick={() => onChange([...value, { network: 'instagram', url: '' }])}
                    size="small"
                    variant="secondary"
                >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t('company.emailTheme.socialAdd', { max: MAX_SOCIAL })}
                </Button>
            </div>
        </fieldset>
    );
}

type Device = 'mobile' | 'desktop';
const DEVICE_WIDTH: Record<Device, number> = { mobile: 375, desktop: 680 };

/**
 * Prévia montada pela API com o rascunho (nada é enviado). Espera o tema
 * parar de mudar antes de pedir. O HTML vem do layout de e-mail e é mostrado
 * num iframe sem scripts.
 */
function PreviewPanel({
    slug,
    theme,
    isBr,
    hasSavedTheme,
}: {
    slug: string;
    theme: Record<string, unknown>;
    isBr: boolean;
    hasSavedTheme: boolean;
}) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [kind, setKind] = useState<EmailPreviewKind>('payment_confirmed');
    const [locale, setLocale] = useState<EmailLocale>('pt-BR');
    const [device, setDevice] = useState<Device>('mobile');
    const [preview, setPreview] = useState<StoreEmailPreview>();
    const [problems, setProblems] = useState<string[]>([]);
    const [error, setError] = useState<string>();
    const [loading, setLoading] = useState(false);
    const [sending, setSending] = useState(false);
    const themeJson = JSON.stringify(theme);
    const hasLogo = theme.logo !== null;

    useEffect(() => {
        if (!hasLogo) return;
        let cancelled = false;
        const timer = window.setTimeout(() => {
            setLoading(true);
            api<StoreEmailPreview>(`/stores/${slug}/email-preview`, {
                method: 'POST',
                body: JSON.stringify({ kind, locale, theme: JSON.parse(themeJson) as unknown }),
            })
                .then((result) => {
                    if (cancelled) return;
                    setPreview(result);
                    setProblems([]);
                    setError(undefined);
                })
                .catch((err) => {
                    if (cancelled) return;
                    const list = err instanceof ApiError ? apiProblems(err.body) : [];
                    setProblems(list);
                    setError(
                        list.length > 0
                            ? undefined
                            : err instanceof ApiError
                              ? err.message
                              : t('company.emailTheme.previewError'),
                    );
                })
                .finally(() => {
                    if (!cancelled) setLoading(false);
                });
        }, 600);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [slug, kind, locale, themeJson, hasLogo, t]);

    async function sendTest() {
        setSending(true);
        try {
            await api<{ queued: true }>(`/stores/${slug}/email-test`, {
                method: 'POST',
                body: JSON.stringify({ kind, locale }),
            });
            notify({ tone: 'success', title: t('company.emailTheme.testQueued') });
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('company.emailTheme.testError'),
                description: err instanceof ApiError ? err.message : undefined,
            });
        } finally {
            setSending(false);
        }
    }

    return (
        <SectionCard
            title={t('company.emailTheme.preview')}
            description={t('company.emailTheme.previewHint')}
            action={
                <Button
                    disabled={!hasSavedTheme}
                    loading={sending}
                    onClick={() => void sendTest()}
                    size="small"
                    variant="secondary"
                >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {t('company.emailTheme.sendTest')}
                </Button>
            }
        >
            <div className="grid gap-4">
                <div className="flex flex-wrap items-end gap-3">
                    <Select
                        fieldClassName="min-w-56 flex-1"
                        label={t('company.emailTheme.previewKind')}
                        onChange={(event) => setKind(event.target.value as EmailPreviewKind)}
                        options={EMAIL_PREVIEW_KINDS.map((value) => ({
                            value,
                            label: t(`company.emailTheme.kinds.${value}`),
                        }))}
                        value={kind}
                    />
                    <Segmented
                        label={t('company.emailTheme.previewLocale')}
                        options={[
                            { value: 'pt-BR', label: 'PT' },
                            { value: 'en', label: 'EN' },
                        ]}
                        value={locale}
                        onChange={(value) => setLocale(value as EmailLocale)}
                    />
                    <Segmented
                        label={t('company.emailTheme.previewDevice')}
                        options={[
                            {
                                value: 'mobile',
                                label: t('company.emailTheme.mobile'),
                                icon: <Smartphone className="h-4 w-4" aria-hidden="true" />,
                            },
                            {
                                value: 'desktop',
                                label: t('company.emailTheme.desktop'),
                                icon: <Monitor className="h-4 w-4" aria-hidden="true" />,
                            },
                        ]}
                        value={device}
                        onChange={(value) => setDevice(value as Device)}
                    />
                </div>
                {!hasSavedTheme && (
                    <p className="m-0 text-xs text-muted dark:text-night-muted">
                        {t('company.emailTheme.testNeedsSave')}
                    </p>
                )}
                {hasSavedTheme && (
                    <p className="m-0 text-xs text-muted dark:text-night-muted">
                        {t('company.emailTheme.testUsesSaved')}
                    </p>
                )}
                {isBr && locale === 'en' && (
                    <p className="m-0 text-xs text-amber-800 dark:text-amber-300">{t('company.emailTheme.brOnlyPt')}</p>
                )}
                {!hasLogo && (
                    <Alert tone="info" title={t('company.emailTheme.needLogoTitle')}>
                        <p>{t('company.emailTheme.needLogo')}</p>
                    </Alert>
                )}
                {problems.length > 0 && (
                    <Alert tone="danger" title={t('company.emailTheme.problemsTitle')}>
                        <ul className="m-0 grid gap-1 pl-5">
                            {problems.map((problem) => (
                                <li key={problem}>{problem}</li>
                            ))}
                        </ul>
                    </Alert>
                )}
                {error && (
                    <Alert tone="danger" title={t('company.emailTheme.previewError')}>
                        <p>{error}</p>
                    </Alert>
                )}
                {hasLogo && preview && (
                    <div className={`grid gap-2 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
                        <p className="m-0 text-sm break-words">
                            <span className="text-muted dark:text-night-muted">
                                {t('company.emailTheme.subject')}:{' '}
                            </span>
                            <span className="font-semibold text-ink dark:text-night-text">{preview.subject}</span>
                        </p>
                        <div className="mm-scroll-x overflow-x-auto rounded-lg border border-line bg-warm-100 p-2 dark:border-night-line dark:bg-night-canvas">
                            <iframe
                                className="mx-auto block h-[640px] rounded-md bg-white"
                                sandbox=""
                                srcDoc={preview.html}
                                style={{ width: DEVICE_WIDTH[device] }}
                                title={t('company.emailTheme.previewFrame', { subject: preview.subject })}
                            />
                        </div>
                    </div>
                )}
                {hasLogo && !preview && loading && (
                    <p className="m-0 text-sm text-muted dark:text-night-muted">
                        {t('company.emailTheme.previewLoading')}
                    </p>
                )}
            </div>
        </SectionCard>
    );
}

function Segmented({
    label,
    options,
    value,
    onChange,
}: {
    label: string;
    options: Array<{ value: string; label: string; icon?: ReactNode }>;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="grid gap-1.5">
            <span className="text-sm font-semibold text-ink dark:text-night-text">{label}</span>
            <div
                className="inline-flex rounded-lg border border-line p-0.5 dark:border-night-line"
                role="group"
                aria-label={label}
            >
                {options.map((option) => (
                    <button
                        aria-pressed={option.value === value}
                        className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border-0 px-3 text-sm font-semibold transition ${
                            option.value === value
                                ? 'bg-brand-700 text-white dark:bg-brand-600'
                                : 'bg-transparent text-muted hover:text-ink dark:text-night-muted dark:hover:text-night-text'
                        }`}
                        key={option.value}
                        onClick={() => onChange(option.value)}
                        type="button"
                    >
                        {option.icon}
                        <span className={option.icon ? 'max-sm:sr-only' : ''}>{option.label}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}
