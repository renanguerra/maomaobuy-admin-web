'use client';

import { useEffect, useState } from 'react';
import { LogIn } from 'lucide-react';
import { StatusPill } from '@/components/admin/StatusPill';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { formatDate } from '@/types/api';
import type { CarrierPortalStatus } from '@/types/carrier';

const PATH = '/carrier-shipments/anjun-portal';

/**
 * Sessão do portal da Anjun (02/01/2027): mostra se está online e até quando,
 * ou pede login. A equipe recebe o código por SMS e digita aqui; usuário e
 * senha ficam no backend. Não usa `<form>`: aparece dentro do formulário de
 * frete, e Enter no código não pode salvar o frete.
 */
export function AnjunPortalSession({ onOnline, refreshKey }: { onOnline?: () => void; refreshKey?: string }) {
    const { t } = useTranslation();
    const [status, setStatus] = useState<CarrierPortalStatus>();
    const [phone, setPhone] = useState<string | null>();
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    // `undefined` = ainda não pediu o código.
    const waitingCode = phone !== undefined;

    // Relê ao voltar para a aba e quando a cotação muda: a sessão pode cair.
    useEffect(() => {
        let current = true;
        const load = () =>
            api<CarrierPortalStatus>(PATH)
                .then((loaded) => current && setStatus(loaded))
                .catch(() => undefined);
        void load();
        window.addEventListener('focus', load);
        return () => {
            current = false;
            window.removeEventListener('focus', load);
        };
    }, [refreshKey]);

    async function run(action: () => Promise<void>) {
        setBusy(true);
        setError(undefined);
        try {
            await action();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : t('common.errors.generic'));
        } finally {
            setBusy(false);
        }
    }

    const requestCode = () =>
        run(async () => {
            const sent = await api<{ phone: string | null }>(`${PATH}/code`, { method: 'POST' });
            setCode('');
            setPhone(sent.phone);
        });

    const confirmCode = () =>
        run(async () => {
            const opened = await api<CarrierPortalStatus>(`${PATH}/session`, {
                method: 'POST',
                body: JSON.stringify({ code: code.trim() }),
            });
            setStatus(opened);
            setPhone(undefined);
            setCode('');
            onOnline?.();
        });

    if (!status) return null;
    const until = formatDate(status.expiresAt);

    return (
        <section className="grid gap-2 rounded-lg border border-line p-3 dark:border-night-line">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                        {t('carrier.anjunPortal.title')}
                    </h3>
                    <StatusPill tone={status.online ? 'success' : 'warning'}>
                        {t(
                            status.online
                                ? 'carrier.anjunPortal.online'
                                : status.configured
                                  ? 'carrier.anjunPortal.offline'
                                  : 'carrier.anjunPortal.notConfigured',
                        )}
                    </StatusPill>
                </div>
                {status.configured && !status.online && !waitingCode && (
                    <Button
                        leadingIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
                        loading={busy}
                        onClick={requestCode}
                        size="small"
                        type="button"
                        variant="secondary"
                    >
                        {t('carrier.anjunPortal.requestCode')}
                    </Button>
                )}
            </div>
            <p className="m-0 text-xs text-muted dark:text-night-muted">
                {status.online
                    ? t('carrier.anjunPortal.onlineHint', { until })
                    : t(
                          status.configured
                              ? 'carrier.anjunPortal.offlineHint'
                              : 'carrier.anjunPortal.notConfiguredHint',
                      )}
            </p>
            {!status.online && waitingCode && (
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
                    <Input
                        autoComplete="one-time-code"
                        className="font-mono tracking-[0.3em]"
                        inputMode="numeric"
                        label={
                            phone ? t('carrier.anjunPortal.codeSentTo', { phone }) : t('carrier.anjunPortal.codeSent')
                        }
                        maxLength={8}
                        onChange={(event) => setCode(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key !== 'Enter') return;
                            event.preventDefault();
                            if (code.trim().length >= 4 && !busy) void confirmCode();
                        }}
                        value={code}
                    />
                    <Button disabled={code.trim().length < 4} loading={busy} onClick={confirmCode} type="button">
                        {t('carrier.anjunPortal.confirm')}
                    </Button>
                    <Button disabled={busy} onClick={requestCode} type="button" variant="ghost">
                        {t('carrier.anjunPortal.resend')}
                    </Button>
                </div>
            )}
            {error && (
                <p className="m-0 text-sm text-origin-700 dark:text-night-coral" role="alert">
                    {error}
                </p>
            )}
        </section>
    );
}
