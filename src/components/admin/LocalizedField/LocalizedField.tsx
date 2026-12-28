'use client';

import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { LocalizedText, StoreTextLocale } from '@/types/collection-curation';

interface LocalizedFieldProps {
    label: string;
    locales: readonly StoreTextLocale[];
    value: LocalizedText | null;
    onChange: (value: LocalizedText) => void;
    maxLength: number;
    multiline?: boolean;
    disabled?: boolean;
}

/** Um campo por idioma da loja. Vazio num idioma, o site não mostra o texto nele. */
export function LocalizedField({
    label,
    locales,
    value,
    onChange,
    maxLength,
    multiline = false,
    disabled,
}: LocalizedFieldProps) {
    const { t } = useTranslation();
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            {locales.map((locale) => {
                const props = {
                    label: `${label} · ${t(`curation.locales.${locale}`)}`,
                    lang: locale,
                    maxLength,
                    disabled,
                    value: value?.[locale] ?? '',
                    onChange: (event: { target: { value: string } }) =>
                        onChange({ ...value, [locale]: event.target.value }),
                };
                return multiline ? <Textarea key={locale} rows={3} {...props} /> : <Input key={locale} {...props} />;
            })}
        </div>
    );
}
