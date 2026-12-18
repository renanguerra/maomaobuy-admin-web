'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, uploadToPresignedUrl } from '@/services/api';
import { ImageLinkInput } from './ImageLinkInput';
import type { PresignedUpload } from '@/types/api';

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const GALLERY_MAX = 8;

export interface GalleryItem {
    key: string;
    /** Prévia: URL pública já salva ou `blob:` do arquivo recém-enviado. */
    preview: string | null;
}

/** Fotos extras do produto: envia na hora da escolha, vale só depois de salvar. */
export function GalleryField({
    items,
    onChange,
    onError,
    onBusyChange,
}: {
    items: GalleryItem[];
    onChange: (items: GalleryItem[]) => void;
    onError: (message: string) => void;
    onBusyChange: (busy: boolean) => void;
}) {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);

    async function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []).slice(0, GALLERY_MAX - items.length);
        if (files.length === 0) return;
        setUploading(true);
        onBusyChange(true);
        const added: GalleryItem[] = [];
        try {
            for (const file of files) {
                if (!IMAGE_MIME_TYPES.includes(file.type)) throw new Error(t('storefront.image.unsupported'));
                if (file.size > IMAGE_MAX_BYTES) throw new Error(t('storefront.image.tooLarge'));
                const presigned = await api<PresignedUpload>('/vitrine/products/image/upload-url', {
                    method: 'POST',
                    body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size }),
                });
                const response = await uploadToPresignedUrl(presigned, file);
                if (!response.ok) throw new Error(t('storefront.image.uploadFailed'));
                added.push({ key: presigned.key, preview: URL.createObjectURL(file) });
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : t('storefront.image.uploadFailed'));
        } finally {
            if (added.length) onChange([...items, ...added]);
            setUploading(false);
            onBusyChange(false);
            if (inputRef.current) inputRef.current.value = '';
        }
    }

    return (
        <div className="grid gap-2">
            <span className="text-sm font-semibold text-ink dark:text-night-text">{t('maoVitrine.products.gallery')}</span>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {items.map((item, i) => (
                    <li
                        className="relative size-20 overflow-hidden rounded-lg border border-line dark:border-night-line"
                        key={item.key}
                    >
                        {item.preview && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img alt="" className="size-full object-cover" src={item.preview} />
                        )}
                        <button
                            aria-label={t('maoVitrine.products.removePhoto', { n: i + 1 })}
                            className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                            onClick={() => onChange(items.filter((other) => other.key !== item.key))}
                            type="button"
                        >
                            <X aria-hidden className="h-3.5 w-3.5" />
                        </button>
                    </li>
                ))}
            </ul>
            <input
                accept={IMAGE_MIME_TYPES.join(',')}
                className="sr-only"
                multiple
                onChange={handleChange}
                ref={inputRef}
                type="file"
            />
            <div className="flex flex-wrap items-center gap-3">
                <Button
                    disabled={items.length >= GALLERY_MAX}
                    loading={uploading}
                    onClick={() => inputRef.current?.click()}
                    type="button"
                    variant="secondary"
                >
                    {t('maoVitrine.products.addPhotos')}
                </Button>
                <span className="text-xs text-muted dark:text-night-muted">
                    {t('maoVitrine.products.galleryHint', { count: items.length, max: GALLERY_MAX })}
                </span>
            </div>
            <ImageLinkInput
                disabled={items.length >= GALLERY_MAX}
                onBusyChange={onBusyChange}
                onError={onError}
                onImported={(image) => onChange([...items, { key: image.key, preview: image.url }])}
            />
        </div>
    );
}
