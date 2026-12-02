'use client';

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { formatDate } from '@/types/api';
import { brl, type ThreeCqProductLink, type ThreeCqProductLookup } from '@/types/carrier';

/** Aviso de marca: da lista proibida da 3CQ (perigo) ou só recomendação. */
function BrandNote({ brand }: { brand: { brand: string; listed: boolean } | null }) {
    const { t } = useTranslation();
    if (!brand) return null;
    return (
        <p
            className={`m-0 text-xs ${brand.listed ? 'text-origin-700 dark:text-night-coral' : 'text-amber-800 dark:text-night-warning'}`}
        >
            {brand.listed
                ? t('threeCq.link.brandListed', { brand: brand.brand })
                : t('threeCq.link.brandWarning', { brand: brand.brand })}
        </p>
    );
}

/**
 * O que vai na declaração: a cópia do SKU vinculado na 3CQ. Só leitura —
 * mudar é na plataforma da 3CQ.
 */
export function ThreeCqLinkSummary({ link }: { link: ThreeCqProductLink }) {
    const { t } = useTranslation();
    const rows: [string, string][] = [
        [t('threeCq.link.fields.titlePt'), link.title],
        [t('threeCq.link.fields.englishName'), link.foreignName],
        [t('threeCq.link.fields.chineseName'), link.chineseName],
        [t('threeCq.link.fields.ncm'), link.hsCode ?? '—'],
        [t('threeCq.link.fields.price'), link.priceBrlCents === null ? '—' : brl(link.priceBrlCents)],
    ];
    return (
        <div className="grid gap-2">
            <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                {rows.map(([label, value]) => (
                    <div className="contents" key={label}>
                        <dt className="text-muted dark:text-night-muted">{label}</dt>
                        <dd className="m-0 break-words text-ink dark:text-night-text">{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="m-0 min-w-0 text-sm">
                <span className="text-muted dark:text-night-muted">{t('threeCq.link.fields.saleUrl')}: </span>
                {link.saleUrl ? (
                    <a
                        className="break-all text-ink underline dark:text-night-text"
                        href={link.saleUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                    >
                        {link.saleUrl}
                    </a>
                ) : (
                    <span className="text-origin-700 dark:text-night-coral">{t('threeCq.link.saleUrlMissing')}</span>
                )}
            </p>
            <p className="m-0 text-xs text-muted dark:text-night-muted">
                <span className="mm-data">
                    {link.productCode}
                    {link.skuCode ? ` · ${link.skuCode}` : ''}
                </span>
                {' · '}
                {t('threeCq.link.fields.checkedAt', { date: formatDate(link.checkedAt) })}
            </p>
            {link.missingAt && (
                <p className="m-0 text-xs text-origin-700 dark:text-night-coral">{t('threeCq.link.missing')}</p>
            )}
            <BrandNote brand={link.brand} />
        </div>
    );
}

/**
 * Busca o produto da 3CQ pelo código, mostra o que ele declara e vincula ao
 * nosso produto (ou a uma variação). O backend recusa o cadastro que a 3CQ
 * recusaria.
 */
export function ThreeCqLinkForm({
    storeProductId,
    variantExternalId,
    initialCode = '',
    initialSaleUrl = '',
    onLinked,
    onCancel,
}: {
    storeProductId: string;
    /** `null` = todas as variações. */
    variantExternalId: string | null;
    initialCode?: string;
    initialSaleUrl?: string;
    onLinked: (link: ThreeCqProductLink) => void;
    onCancel?: () => void;
}) {
    const { t } = useTranslation();
    const [code, setCode] = useState(initialCode);
    const [found, setFound] = useState<ThreeCqProductLookup>();
    const [skuId, setSkuId] = useState('');
    const [saleUrl, setSaleUrl] = useState(initialSaleUrl);
    const [busy, setBusy] = useState<'lookup' | 'link'>();
    const [error, setError] = useState<string>();

    async function lookup() {
        if (!code.trim()) return;
        setBusy('lookup');
        setError(undefined);
        setFound(undefined);
        try {
            const product = await api<ThreeCqProductLookup>(
                `/three-cq/products/lookup?code=${encodeURIComponent(code.trim())}`,
            );
            setFound(product);
            setSkuId((current) =>
                product.skus.length === 1
                    ? product.skus[0].skuId
                    : product.skus.some((sku) => sku.skuId === current)
                      ? current
                      : '',
            );
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setBusy(undefined);
        }
    }

    async function link() {
        if (!found) return;
        setBusy('link');
        setError(undefined);
        try {
            const saved = await api<ThreeCqProductLink>(`/products/${storeProductId}/three-cq-links`, {
                method: 'PUT',
                body: JSON.stringify({
                    productCode: found.productCode,
                    skuId: skuId || null,
                    variantExternalId,
                    saleUrl: saleUrl.trim(),
                }),
            });
            onLinked(saved);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setBusy(undefined);
        }
    }

    // Trocar um vínculo existente já abre com o produto buscado (só falta
    // ajustar o link ou o SKU). Falhou, o botão Buscar mostra o motivo.
    useEffect(() => {
        const initial = initialCode.trim();
        if (!initial) return;
        let alive = true;
        api<ThreeCqProductLookup>(`/three-cq/products/lookup?code=${encodeURIComponent(initial)}`)
            .then((product) => {
                if (!alive) return;
                setFound(product);
                if (product.skus.length === 1) setSkuId(product.skus[0].skuId);
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [initialCode]);

    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-end gap-2">
                <Input
                    fieldClassName="min-w-0 flex-1"
                    hint={t('threeCq.link.codeHint')}
                    label={t('threeCq.link.code')}
                    maxLength={100}
                    onChange={(event) => setCode(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            void lookup();
                        }
                    }}
                    value={code}
                />
                <Button
                    disabled={!code.trim()}
                    loading={busy === 'lookup'}
                    onClick={() => void lookup()}
                    type="button"
                    variant="secondary"
                >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    {t('threeCq.link.lookup')}
                </Button>
                {onCancel && (
                    <Button onClick={onCancel} type="button" variant="ghost">
                        {t('common.actions.cancel')}
                    </Button>
                )}
            </div>

            {found && (
                <div className="grid gap-3 rounded-lg border border-line p-3 dark:border-night-line">
                    <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                        {(
                            [
                                [t('threeCq.link.fields.titlePt'), found.title],
                                [t('threeCq.link.fields.englishName'), found.foreignName],
                                [t('threeCq.link.fields.chineseName'), found.chineseName],
                                [t('threeCq.link.fields.ncm'), found.hsCode],
                            ] as const
                        ).map(([label, value]) => (
                            <div className="contents" key={label}>
                                <dt className="text-muted dark:text-night-muted">{label}</dt>
                                <dd className="m-0 break-words text-ink dark:text-night-text">{value ?? '—'}</dd>
                            </div>
                        ))}
                    </dl>
                    {found.skus.length > 1 ? (
                        <Select
                            label={t('threeCq.link.skuPick')}
                            onChange={(event) => setSkuId(event.target.value)}
                            options={[
                                { value: '', label: '—' },
                                ...found.skus.map((sku) => ({
                                    value: sku.skuId,
                                    label: `${sku.skuCode ?? sku.skuId} · ${sku.priceBrlCents === null ? '—' : brl(sku.priceBrlCents)}`,
                                })),
                            ]}
                            value={skuId}
                        />
                    ) : (
                        found.skus[0] && (
                            <p className="m-0 text-sm text-ink dark:text-night-text">
                                {t('threeCq.link.fields.price')}:{' '}
                                <strong>
                                    {found.skus[0].priceBrlCents === null ? '—' : brl(found.skus[0].priceBrlCents)}
                                </strong>
                                <span className="mm-data ml-2 text-xs text-muted dark:text-night-muted">
                                    {found.skus[0].skuCode}
                                </span>
                            </p>
                        )
                    )}
                    <Input
                        hint={t('threeCq.link.saleUrlHint')}
                        inputMode="url"
                        label={t('threeCq.link.saleUrl')}
                        maxLength={2000}
                        onChange={(event) => setSaleUrl(event.target.value)}
                        placeholder="https://"
                        required
                        type="url"
                        value={saleUrl}
                    />
                    <BrandNote brand={found.brand} />
                    {found.problem && (
                        <p className="m-0 text-xs text-origin-700 dark:text-night-coral">
                            {t('threeCq.link.problem', { problem: found.problem })}
                        </p>
                    )}
                    <div>
                        <Button
                            disabled={Boolean(found.problem) || !skuId || !saleUrl.trim()}
                            loading={busy === 'link'}
                            onClick={() => void link()}
                            type="button"
                        >
                            {t('threeCq.link.link')}
                        </Button>
                    </div>
                </div>
            )}

            {error && (
                <Alert tone="danger">
                    <p>{error}</p>
                </Alert>
            )}
        </div>
    );
}
