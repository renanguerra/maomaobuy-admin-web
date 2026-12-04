'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/admin/Alert';
import { SectionCard } from '@/components/admin/SectionCard';
import { VitrineDeclaration, VitrinePicker } from '@/components/admin/ThreeCq/VitrinePicker';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import type { ThreeCqProductLink, VitrineDeclarationSummary } from '@/types/carrier';

/**
 * Produto da maoVitrine que declara este na 3CQ (05/12/2026). O preço do
 * produto continua sendo o real; nome, NCM, valor declarado e link de venda
 * vêm da vitrine, que espelha tudo na 3CQ.
 */
export function ProductVitrineSection({ productId }: { productId: string }) {
    const { t } = useTranslation();
    const { notify } = useToast();
    const [vitrine, setVitrine] = useState<VitrineDeclarationSummary | null>();
    const [legacy, setLegacy] = useState<ThreeCqProductLink[]>([]);
    const [editing, setEditing] = useState(false);
    const [loadError, setLoadError] = useState<string>();

    const load = useCallback(() => {
        Promise.all([
            api<VitrineDeclarationSummary | null>(`/products/${productId}/vitrine`),
            api<ThreeCqProductLink[]>(`/products/${productId}/three-cq-links`).catch(() => []),
        ])
            .then(([current, links]) => {
                setVitrine(current);
                setLegacy(links);
                setLoadError(undefined);
            })
            .catch((err) => setLoadError(err instanceof ApiError ? err.message : t('common.errors.generic')));
    }, [productId, t]);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <SectionCard description={t('vitrinePicker.sectionDescription')} title={t('vitrinePicker.sectionTitle')}>
            {loadError && (
                <Alert tone="danger">
                    <p>{loadError}</p>
                </Alert>
            )}
            {vitrine !== undefined && (
                <div className="grid gap-3">
                    {vitrine && !editing ? (
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                            <VitrineDeclaration vitrine={vitrine} />
                            <div className="flex items-start">
                                <Button onClick={() => setEditing(true)} size="small" type="button" variant="secondary">
                                    {t('threeCq.link.relink')}
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <VitrinePicker
                            current={vitrine}
                            onCancel={vitrine ? () => setEditing(false) : undefined}
                            onSaved={(saved) => {
                                setVitrine(saved);
                                setEditing(false);
                                notify({
                                    tone: 'success',
                                    title: t(saved ? 'vitrinePicker.saved' : 'vitrinePicker.removed'),
                                });
                            }}
                            storeProductId={productId}
                        />
                    )}
                    {!vitrine && legacy.length > 0 && (
                        <p className="m-0 text-xs text-muted dark:text-night-muted">
                            {t('vitrinePicker.legacy', { code: legacy.map((link) => link.productCode).join(', ') })}
                        </p>
                    )}
                </div>
            )}
        </SectionCard>
    );
}
