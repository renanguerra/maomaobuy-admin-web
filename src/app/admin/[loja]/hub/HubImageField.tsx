'use client';

import { useState } from 'react';
import { Alert } from '@/components/admin/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import { HUB_IMAGE_RIGHTS, type HubImage } from '@/types/hub';
import { ImageUploadField } from '../vitrine/ImageUploadField';
import { orNull } from './hub-form-parts';

interface HubImageFieldProps {
    label: string;
    value: HubImage | null | undefined;
    /** Endereço das imagens já salvas, pela chave. */
    images: Record<string, string>;
    onChange: (value: HubImage | null) => void;
}

/** Foto nossa ou de uso autorizado. A imagem do site da fonte não pode ser usada. */
export function HubImageField({ label, value, images, onChange }: HubImageFieldProps) {
    const { t } = useTranslation();
    const [sent, setSent] = useState<{ key: string; url: string }>();
    const [error, setError] = useState<string>();
    const url = value ? (sent?.key === value.key ? sent.url : (images[value.key] ?? null)) : null;

    async function confirm(uploadedKey: string) {
        setError(undefined);
        try {
            const image = await api<{ key: string; url: string }>('/hub/images', {
                method: 'POST',
                body: JSON.stringify({ key: uploadedKey }),
            });
            setSent(image);
            onChange({ key: image.key, rights: value?.rights ?? 'OWN', credit: value?.credit ?? null });
        } catch (err) {
            setError(err instanceof Error ? err.message : t('hub.actionError'));
        }
    }

    return (
        <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <ImageUploadField
                contain
                currentUrl={url}
                hint={t('hub.record.imageHint')}
                key={value?.key ?? 'vazia'}
                label={label}
                onError={setError}
                onUploaded={(key) => void confirm(key)}
                uploadPath="/hub/images/upload-url"
            />
            <div className="grid content-start gap-3">
                {error && (
                    <Alert tone="danger">
                        <p>{error}</p>
                    </Alert>
                )}
                {value && (
                    <>
                        <Select
                            label={t('hub.fields.imageRights')}
                            onChange={(event) =>
                                onChange({ ...value, rights: event.target.value as HubImage['rights'] })
                            }
                            options={HUB_IMAGE_RIGHTS.map((item) => ({
                                value: item,
                                label: t(`hub.options.imageRights.${item}`),
                            }))}
                            value={value.rights}
                        />
                        <Input
                            hint={t('hub.fields.imageCreditHint')}
                            label={t('hub.fields.imageCredit')}
                            maxLength={160}
                            onChange={(event) => onChange({ ...value, credit: orNull(event.target.value) })}
                            required={value.rights === 'AUTHORIZED'}
                            value={value.credit ?? ''}
                        />
                        <div>
                            <Button onClick={() => onChange(null)} size="small" type="button" variant="ghost">
                                {t('hub.record.removeImage')}
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
