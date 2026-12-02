'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { ThreeCqLinkForm, ThreeCqLinkSummary } from '@/components/admin/ThreeCq/ThreeCqLink';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { AdminProductVariant } from '@/types/api';
import type { ThreeCqProductLink } from '@/types/carrier';

/**
 * Vínculo do produto com o produto cadastrado à mão na plataforma da 3CQ
 * (02/12/2026). Um vínculo para todas as variações; uma variação pode ter o
 * seu. O envio pela 3CQ declara o SKU vinculado.
 */
export function ThreeCqProductLinks({ productId, variants }: { productId: string; variants: AdminProductVariant[] }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const confirm = useConfirm();
    const [links, setLinks] = useState<ThreeCqProductLink[]>();
    const [loadError, setLoadError] = useState<string>();
    /** Qual vínculo está sendo editado: `''` = o do produto; senão a variação. */
    const [editing, setEditing] = useState<string>();

    const load = useCallback(() => {
        api<ThreeCqProductLink[]>(`/products/${productId}/three-cq-links`)
            .then((loaded) => {
                setLinks(loaded);
                setLoadError(undefined);
            })
            .catch((err) => setLoadError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [productId, t]);

    useEffect(() => {
        load();
    }, [load]);

    async function unlink(variant: string) {
        const confirmed = await confirm({
            title: t('threeCq.link.unlink'),
            description: t('threeCq.link.unlinkConfirm'),
            confirmLabel: t('threeCq.link.unlink'),
            tone: 'danger',
        });
        if (!confirmed) return;
        try {
            await api(
                `/products/${productId}/three-cq-links${variant ? `?variant=${encodeURIComponent(variant)}` : ''}`,
                { method: 'DELETE' },
            );
            notify({ tone: 'success', title: t('threeCq.link.removed') });
            load();
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('common.errors.actionTitle'),
                description: err instanceof ApiError ? err.message : t('common.errors.generic'),
            });
        }
    }

    function saved() {
        setEditing(undefined);
        notify({ tone: 'success', title: t('threeCq.link.saved') });
        load();
    }

    const byVariant = new Map((links ?? []).map((link) => [link.variantExternalId ?? '', link]));
    const rows: { key: string; label: string }[] = [
        { key: '', label: t('threeCq.link.allVariants') },
        // Com uma variação só, ela some — a não ser que tenha vínculo próprio.
        ...variants
            .filter((variant) => variants.length > 1 || byVariant.has(variant.externalId))
            .map((variant) => ({
                key: variant.externalId,
                label: t('threeCq.link.variant', { name: variant.label }),
            })),
    ];

    return (
        <SectionCard
            description={t('threeCq.link.description')}
            icon={<Link2 aria-hidden="true" />}
            title={t('threeCq.link.title')}
        >
            {loadError && (
                <Alert tone="danger">
                    <p>{loadError}</p>
                </Alert>
            )}
            {links && (
                <div className="grid gap-4">
                    {rows.map((row) => {
                        const link = byVariant.get(row.key);
                        // Variação sem vínculo próprio usa o do produto: nem aparece como pendência.
                        if (row.key && !link && editing !== row.key)
                            return (
                                <div
                                    className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm dark:border-night-line"
                                    key={row.key}
                                >
                                    <span className="text-muted dark:text-night-muted">{row.label}</span>
                                    <Button
                                        onClick={() => setEditing(row.key)}
                                        size="small"
                                        type="button"
                                        variant="ghost"
                                    >
                                        {t('threeCq.link.variantOverride')}
                                    </Button>
                                </div>
                            );
                        return (
                            <div
                                className={`grid gap-3 ${row.key ? 'border-t border-line pt-3 dark:border-night-line' : ''}`}
                                key={row.key || 'product'}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <strong className="text-sm text-ink dark:text-night-text">
                                        {row.label}
                                        <span
                                            className={`ml-2 text-xs font-normal ${link ? 'text-jade-700 dark:text-night-text' : 'text-amber-800 dark:text-night-warning'}`}
                                        >
                                            {link ? t('threeCq.link.linked') : t('threeCq.link.notLinked')}
                                        </span>
                                    </strong>
                                    {link && editing !== row.key && (
                                        <span className="flex gap-1">
                                            <Button
                                                onClick={() => setEditing(row.key)}
                                                size="small"
                                                type="button"
                                                variant="ghost"
                                            >
                                                {t('threeCq.link.relink')}
                                            </Button>
                                            <Button
                                                onClick={() => void unlink(row.key)}
                                                size="small"
                                                type="button"
                                                variant="ghost"
                                            >
                                                {t('threeCq.link.unlink')}
                                            </Button>
                                        </span>
                                    )}
                                </div>
                                {link && editing !== row.key ? (
                                    <ThreeCqLinkSummary link={link} />
                                ) : (
                                    <ThreeCqLinkForm
                                        initialCode={link?.productCode ?? ''}
                                        initialSaleUrl={link?.saleUrl ?? ''}
                                        onCancel={link || row.key ? () => setEditing(undefined) : undefined}
                                        onLinked={saved}
                                        storeProductId={productId}
                                        variantExternalId={row.key || null}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </SectionCard>
    );
}
