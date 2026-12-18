'use client';

import type { ReactNode } from 'react';
import { Alert } from '@/components/admin/Alert';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';

/** Nome do país em português ("US" → "Estados Unidos"); código desconhecido volta cru. */
export function countryLabel(code: string, locale = 'pt-BR'): string {
    try {
        return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
    } catch {
        return code;
    }
}

/** "us, ca  br" → ["US", "CA", "BR"], sem repetir. */
export function parseCountryList(text: string): string[] {
    return [
        ...new Set(
            text
                .split(/[\s,;]+/)
                .map((item) => item.trim().toUpperCase())
                .filter(Boolean),
        ),
    ];
}

export function invalidCountries(codes: readonly string[]): string[] {
    return codes.filter((code) => !/^[A-Z]{2}$/.test(code));
}

/**
 * Os cadastros da empresa são do SUPERADMIN (a API responde 403 aos outros).
 * A tela some do menu dos outros papéis; quem chegar pelo endereço vê o aviso.
 */
export function SuperadminOnly({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const { admin } = useAdminAccountAuth();
    if (!admin) return null;
    if (admin.role !== 'SUPERADMIN')
        return (
            <Alert tone="warning" title={t('company.onlySuperadminTitle')}>
                <p>{t('company.onlySuperadmin')}</p>
            </Alert>
        );
    return <>{children}</>;
}

/** Erro da API com `problems[]` (tema inválido) ou só a mensagem. */
export function apiProblems(body: unknown): string[] {
    if (typeof body !== 'object' || body === null || !('problems' in body)) return [];
    const problems = (body as { problems: unknown }).problems;
    return Array.isArray(problems) ? problems.filter((item): item is string => typeof item === 'string') : [];
}

/** Código do erro (`seller_in_use`, `store_seller_required`…) no corpo do 409. */
export function apiErrorCode(body: unknown): string | null {
    if (typeof body !== 'object' || body === null || !('error' in body)) return null;
    const code = (body as { error: unknown }).error;
    return typeof code === 'string' ? code : null;
}

/** Cor `#rrggbb`: seletor nativo e o texto lado a lado. */
export function ColorField({
    label,
    hint,
    value,
    onChange,
    disabled,
}: {
    label: string;
    hint?: ReactNode;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
}) {
    const valid = /^#[0-9a-f]{6}$/i.test(value);
    return (
        <div className="flex items-start gap-2">
            <input
                aria-label={label}
                className="mt-7 h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-surface p-1 disabled:cursor-not-allowed dark:border-night-line dark:bg-night-raised"
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                type="color"
                value={valid ? value.toLowerCase() : '#000000'}
            />
            <Input
                disabled={disabled}
                error={valid ? undefined : '#rrggbb'}
                fieldClassName="min-w-0 flex-1"
                hint={hint}
                label={label}
                maxLength={7}
                onChange={(event) => onChange(event.target.value.trim())}
                spellCheck={false}
                value={value}
            />
        </div>
    );
}
