'use client';

import { useState } from 'react';
import { Link2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';

export interface ImportedImage {
    key: string;
    url: string | null;
}

/** Baixa a foto de um link pelo backend. Vale só depois de salvar o produto. */
export function importImageFromUrl(url: string) {
    return api<ImportedImage>('/vitrine/products/image/from-url', {
        method: 'POST',
        body: JSON.stringify({ url: url.trim() }),
    });
}

/** Campo "cole o link da foto" + botão. */
export function ImageLinkInput({
    onImported,
    onError,
    onBusyChange,
    disabled,
}: {
    onImported: (image: ImportedImage) => void;
    onError: (message: string) => void;
    onBusyChange: (busy: boolean) => void;
    disabled?: boolean;
}) {
    const { t } = useTranslation();
    const [value, setValue] = useState('');
    const [loading, setLoading] = useState(false);

    async function submit() {
        if (!value.trim()) return;
        setLoading(true);
        onBusyChange(true);
        try {
            onImported(await importImageFromUrl(value));
            setValue('');
        } catch (err) {
            onError(err instanceof Error ? err.message : t('maoVitrine.products.linkFailed'));
        } finally {
            setLoading(false);
            onBusyChange(false);
        }
    }

    return (
        <div className="flex min-w-0 items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3 dark:border-night-line dark:bg-night-surface">
                <Link2 aria-hidden className="h-4 w-4 shrink-0 text-muted" />
                <input
                    aria-label={t('maoVitrine.products.linkLabel')}
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
                    disabled={disabled || loading}
                    onChange={(e) => setValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            void submit();
                        }
                    }}
                    placeholder="https://…/foto.jpg"
                    type="url"
                    value={value}
                />
            </div>
            <Button
                disabled={disabled || !value.trim()}
                loading={loading}
                onClick={() => void submit()}
                size="small"
                type="button"
                variant="secondary"
            >
                {t('maoVitrine.products.useLink')}
            </Button>
        </div>
    );
}
