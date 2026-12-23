'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeftRight, CreditCard, Globe2, Percent, QrCode, Repeat, UserMinus, UserPlus } from 'lucide-react';
import { ActionDialog } from '@/components/admin/ActionDialog';
import { Alert } from '@/components/admin/Alert';
import { PageHeader } from '@/components/admin/PageHeader';
import { SectionCard } from '@/components/admin/SectionCard';
import { StatusPill, type StatusTone } from '@/components/admin/StatusPill';
import { useAdminStore } from '@/components/admin/StoreContext';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api, ApiError } from '@/services/api';
import { useAdminAccountAuth } from '@/services/auth/admin-account-auth';
import { FEE_PROVIDERS, ProviderFeesCard } from './ProviderFeesCard';
import {
    PAYMENT_METHOD_ACCESS_MODES,
    cny,
    brl,
    formatDate,
    type AdminPaymentMethod,
    type PaymentFxMode,
    type PaymentMethodAccessMode,
} from '@/types/api';
import { BR_STORE_ID, STORE_CURRENCIES } from '@/types/company';

const MODE_TONES: Record<PaymentMethodAccessMode, StatusTone> = {
    ENABLED: 'success',
    DISABLED: 'neutral',
    ONLY_LISTED: 'info',
    EXCEPT_LISTED: 'warning',
};

/**
 * A chave de cada meio de pagamento da recarga. Serve para soltar o cartão
 * aos poucos — primeiro para a equipe, depois para alguns clientes, depois
 * para todos — e para tirar um meio do ar, ou de um cliente, sem deploy.
 *
 * A lista de clientes muda de sentido com o modo: em "só para alguns" são os
 * liberados, em "todos menos alguns" os bloqueados. Nos outros modos ela
 * continua guardada para a próxima troca, sem efeito.
 *
 * Cada meio também diz qual provedor cobra. Trocar é do SUPERADMIN, com TOTP,
 * entre os provedores que o deploy ligou; a lista de piloto manda alguns
 * clientes para outro provedor antes de virar para todos. No Pix de um provedor
 * que trava o câmbio, o SUPERADMIN escolhe entre cobrar em reais ou travado.
 *
 * As rotas leem a loja do endereço (`x-admin-store`, fase 5). Fora da BR o
 * meio vale para todos ou para ninguém (sem lista nem piloto), e entram o
 * roteamento (países, moedas, parcelas) e as taxas por parcela do provedor do
 * cartão, com TOTP. Na BR nada muda.
 */
export function PaymentMethodsPage() {
    const { t } = useTranslation();
    const { notify } = useToast();
    const { current } = useAdminStore();
    const [methods, setMethods] = useState<AdminPaymentMethod[]>();
    const [error, setError] = useState<string>();

    const load = useCallback(() => {
        api<AdminPaymentMethod[]>('/payment-methods')
            .then((fresh) => {
                setMethods(fresh);
                setError(undefined);
            })
            .catch((err) =>
                setError(
                    err instanceof ApiError && err.status === 403
                        ? t('paymentMethods.forbidden')
                        : t('paymentMethods.error'),
                ),
            );
    }, [t]);

    useEffect(() => {
        load();
    }, [load]);

    // Loja fora da BR: pela loja do endereço; sem ela (ainda carregando), pela resposta.
    const storeId = current?.id ?? methods?.[0]?.storeId ?? BR_STORE_ID;
    const foreign = storeId !== BR_STORE_ID;

    /** Toda mudança devolve a lista inteira já atualizada. */
    async function mutate(request: Promise<AdminPaymentMethod[]>) {
        try {
            setMethods(await request);
            notify({ tone: 'success', title: t('paymentMethods.saved') });
        } catch (err) {
            notify({
                tone: 'danger',
                title: t('paymentMethods.saveError'),
                description: err instanceof ApiError ? err.message : undefined,
            });
            throw err;
        }
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                description={foreign ? t('paymentMethods.store.description') : t('paymentMethods.description')}
                title={t('paymentMethods.title')}
            />

            {error && (
                <Alert tone="danger" title={t('common.errors.loadTitle')}>
                    <p>{error}</p>
                </Alert>
            )}

            {!methods && !error && (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('paymentMethods.loading')}</p>
            )}

            {methods?.length === 0 && foreign && (
                <SetupMethodsCard
                    storeName={current?.name ?? ''}
                    onSetup={async (body) => {
                        await mutate(
                            api<AdminPaymentMethod[]>('/payment-methods/setup', {
                                method: 'POST',
                                body: JSON.stringify(body),
                            }),
                        );
                    }}
                />
            )}

            {methods?.map((method) => (
                <MethodCard
                    key={method.method}
                    method={method}
                    foreign={foreign}
                    onRouting={(body) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/routing`, {
                                method: 'PATCH',
                                body: JSON.stringify(body),
                            }),
                        )
                    }
                    onCardFees={(body) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/card-fees/${method.providerName}`, {
                                method: 'PUT',
                                body: JSON.stringify(body),
                            }),
                        )
                    }
                    onMode={(accessMode) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ accessMode }),
                            }),
                        )
                    }
                    onAdd={(email) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/users`, {
                                method: 'POST',
                                body: JSON.stringify({ email }),
                            }),
                        )
                    }
                    onRemove={(userId) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/users/${userId}`, {
                                method: 'DELETE',
                            }),
                        )
                    }
                    onProvider={(body) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/provider`, {
                                method: 'PATCH',
                                body: JSON.stringify(body),
                            }),
                        )
                    }
                    onFxMode={(body) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/fx-mode`, {
                                method: 'PATCH',
                                body: JSON.stringify(body),
                            }),
                        )
                    }
                    onAddPilot={(email) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/pilot-users`, {
                                method: 'POST',
                                body: JSON.stringify({ email }),
                            }),
                        )
                    }
                    onRemovePilot={(userId) =>
                        mutate(
                            api<AdminPaymentMethod[]>(`/payment-methods/${method.method}/pilot-users/${userId}`, {
                                method: 'DELETE',
                            }),
                        )
                    }
                />
            ))}

            {methods && FEE_PROVIDERS.map((provider) => <ProviderFeesCard key={provider} provider={provider} />)}
        </div>
    );
}

interface SetupMethods {
    totpCode: string;
    reason?: string;
    providerName?: string;
}

/**
 * Loja fora da BR sem nenhum meio (`GET /payment-methods` vazio): cria as
 * linhas dos meios que o provedor cobra nas moedas da loja, todas desligadas
 * (`POST /payment-methods/setup`, fase 5, com TOTP e a loja do endereço). O
 * provedor é opcional: com um só provedor de loja configurado, o backend usa
 * ele; com mais de um, recusa pedindo a escolha (a mensagem vem no diálogo).
 */
function SetupMethodsCard({
    storeName,
    onSetup,
}: {
    storeName: string;
    onSetup: (body: SetupMethods) => Promise<void>;
}) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);

    return (
        <SectionCard>
            <div className="flex flex-col items-start gap-3">
                <div>
                    <h2 className="m-0 text-base font-semibold text-ink dark:text-night-text">
                        {t('paymentMethods.setup.title', { store: storeName })}
                    </h2>
                    <p className="mt-1 mb-0 max-w-2xl text-sm text-muted dark:text-night-muted">
                        {t('paymentMethods.setup.description')}
                    </p>
                </div>
                <Button onClick={() => setOpen(true)}>
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    {t('paymentMethods.setup.button')}
                </Button>
            </div>
            <ActionDialog
                open={open}
                title={t('paymentMethods.setup.dialogTitle', { store: storeName })}
                description={t('paymentMethods.setup.dialogDescription')}
                confirmLabel={t('paymentMethods.setup.confirm')}
                fields={[
                    {
                        name: 'providerName',
                        label: t('paymentMethods.setup.providerLabel'),
                        optional: true,
                        hint: t('paymentMethods.setup.providerHint'),
                        maxLength: 50,
                    },
                    {
                        name: 'setupReason',
                        label: t('paymentMethods.setup.reasonLabel'),
                        kind: 'textarea',
                        optional: true,
                        // Motivo, quando vem, tem de 5 a 2000 caracteres (`AdminApprovalDto`).
                        minLength: 5,
                        maxLength: 2000,
                        wide: true,
                    },
                ]}
                onCancel={() => setOpen(false)}
                onConfirm={async (values) => {
                    // Erro do backend (provedor sem credencial, moeda sem
                    // cobrança, código errado) aparece dentro do diálogo.
                    const providerName = values.providerName.trim().toUpperCase();
                    const reason = values.setupReason.trim();
                    await onSetup({
                        totpCode: values.totpCode,
                        ...(reason ? { reason } : {}),
                        ...(providerName ? { providerName } : {}),
                    });
                    setOpen(false);
                }}
            />
        </SectionCard>
    );
}

interface ProviderChange {
    providerName: string;
    pilotProviderName: string | null;
    totpCode: string;
}

interface FxModeChange {
    fxMode: PaymentFxMode;
    totpCode: string;
}

interface RoutingChange {
    countries: string[] | null;
    currencies: string[] | null;
    maxInstallments?: number;
    totpCode: string;
}

interface CardFeesChange {
    fees: Array<{ installments: number; basisPoints: number | null }>;
    totpCode: string;
}

function MethodCard({
    method,
    foreign,
    onRouting,
    onCardFees,
    onMode,
    onAdd,
    onRemove,
    onProvider,
    onFxMode,
    onAddPilot,
    onRemovePilot,
}: {
    method: AdminPaymentMethod;
    /** Loja fora da BR: só ligado/desligado, roteamento e taxas por parcela. */
    foreign: boolean;
    onRouting: (change: RoutingChange) => Promise<void>;
    onCardFees: (change: CardFeesChange) => Promise<void>;
    onMode: (mode: PaymentMethodAccessMode) => Promise<void>;
    onAdd: (email: string) => Promise<void>;
    onRemove: (userId: string) => Promise<void>;
    onProvider: (change: ProviderChange) => Promise<void>;
    onFxMode: (change: FxModeChange) => Promise<void>;
    onAddPilot: (email: string) => Promise<void>;
    onRemovePilot: (userId: string) => Promise<void>;
}) {
    const { t } = useTranslation();
    const [busy, setBusy] = useState(false);

    const fee = [
        method.feeBasisPoints > 0
            ? `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(method.feeBasisPoints / 100)}%`
            : null,
        // Fora da BR a resposta não diz a moeda da parte fixa: só o percentual.
        !foreign && Number(method.feeFixedMinor) > 0 ? brl(method.feeFixedMinor) : null,
    ]
        .filter(Boolean)
        .join(' + ');

    const listActive = method.accessMode === 'ONLY_LISTED' || method.accessMode === 'EXCEPT_LISTED';
    const listTitle =
        method.accessMode === 'ONLY_LISTED'
            ? t('paymentMethods.listTitleOnly')
            : method.accessMode === 'EXCEPT_LISTED'
              ? t('paymentMethods.listTitleExcept')
              : t('paymentMethods.listTitleInactive');

    async function run(action: () => Promise<void>) {
        setBusy(true);
        try {
            await action();
            return true;
        } catch {
            return false;
        } finally {
            setBusy(false);
        }
    }

    const Icon = method.method === 'CARD' ? CreditCard : QrCode;

    return (
        <SectionCard
            icon={<Icon className="h-4 w-4" aria-hidden="true" />}
            title={t(`paymentMethods.names.${method.method}`)}
            action={
                <StatusPill tone={MODE_TONES[method.accessMode]}>
                    {t(`paymentMethods.modes.${method.accessMode}`)}
                </StatusPill>
            }
        >
            <div className="grid gap-5">
                <div className="grid gap-1 text-sm text-muted dark:text-night-muted">
                    <p className="m-0">{fee ? t('paymentMethods.fee', { fee }) : t('paymentMethods.noFee')}</p>
                    {!foreign && (
                        <>
                            <p className="m-0">{t('paymentMethods.max', { max: cny(method.maxCreditAmountMinor) })}</p>
                            {method.method === 'CARD' && <InstallmentFees method={method} />}
                            <p className="m-0">
                                <Link
                                    className="text-primary no-underline hover:underline dark:text-night-accent"
                                    href="/admin/empresa/configuracoes"
                                >
                                    {t('paymentMethods.feeSource')}
                                </Link>
                            </p>
                            {method.method === 'CARD' && <p className="m-0">{t('paymentMethods.cardKeyNote')}</p>}
                        </>
                    )}
                </div>

                <Select
                    label={t('paymentMethods.modeLabel')}
                    value={method.accessMode}
                    disabled={busy}
                    hint={
                        foreign && (method.accessMode === 'ENABLED' || method.accessMode === 'DISABLED')
                            ? t(`paymentMethods.store.modeHints.${method.accessMode}`)
                            : t(`paymentMethods.modeHints.${method.accessMode}`)
                    }
                    options={PAYMENT_METHOD_ACCESS_MODES.filter(
                        // Fora da BR não há lista: todos ou ninguém.
                        (mode) => !foreign || mode === 'ENABLED' || mode === 'DISABLED',
                    )
                        // Último meio ativo da loja: desligar é recusado no backend.
                        .filter((mode) => !(method.lastActiveMethod && mode === 'DISABLED'))
                        .map((mode) => ({
                            value: mode,
                            label: t(`paymentMethods.modes.${mode}`),
                        }))}
                    onChange={(event) => void run(() => onMode(event.target.value as PaymentMethodAccessMode))}
                />
                {method.lastActiveMethod && (
                    <p className="m-0 -mt-3 text-xs text-muted dark:text-night-subtle">
                        {t('paymentMethods.lastActive')}
                    </p>
                )}

                {foreign && (
                    <>
                        <RoutingSection method={method} busy={busy} onRouting={onRouting} />
                        {method.method === 'CARD' && (
                            <CardFeesSection method={method} busy={busy} onCardFees={onCardFees} />
                        )}
                        {method.providerName && (
                            <ProviderSection method={method} busy={busy} foreign onProvider={onProvider} />
                        )}
                    </>
                )}

                {!foreign && (
                    <UserList
                        active={listActive}
                        busy={busy}
                        title={listTitle}
                        users={method.users}
                        onAdd={(email) => run(() => onAdd(email))}
                        onRemove={(userId) => void run(() => onRemove(userId))}
                    />
                )}

                {/* Backend sem a fase 0 da Airwallex não manda o provedor:
                    a tela continua só com a chave do meio. */}
                {!foreign && method.providerName && (
                    <>
                        <ProviderSection method={method} busy={busy} onProvider={onProvider} />

                        {method.fxMode && <FxModeSection method={method} busy={busy} onFxMode={onFxMode} />}

                        <UserList
                            active={method.pilotProviderName !== null}
                            busy={busy}
                            title={
                                method.pilotProviderName
                                    ? t('paymentMethods.provider.pilotListTitle')
                                    : t('paymentMethods.provider.pilotListInactive')
                            }
                            users={method.pilotUsers}
                            onAdd={(email) => run(() => onAddPilot(email))}
                            onRemove={(userId) => void run(() => onRemovePilot(userId))}
                        />
                    </>
                )}
            </div>
        </SectionCard>
    );
}

/** Nome do provedor para a tela; um nome que a tradução não conhece aparece cru. */
function useProviderLabel() {
    const { t } = useTranslation();
    return (name: string) =>
        name === 'ABACATEPAY' || name === 'AIRWALLEX' || name === 'ANTOM' || name === 'STRIPE'
            ? t(`paymentMethods.providerNames.${name}`)
            : name;
}

/**
 * Quem cobra o meio. O SUPERADMIN troca, com TOTP; os outros papéis só leem.
 * O backend recusa provedor desligado ou sem taxa antes de pedir o código.
 */
function ProviderSection({
    method,
    busy,
    foreign = false,
    onProvider,
}: {
    method: AdminPaymentMethod;
    busy: boolean;
    /** Fora da BR não há piloto: só o provedor do meio. */
    foreign?: boolean;
    onProvider: (change: ProviderChange) => Promise<void>;
}) {
    const { t } = useTranslation();
    const { admin } = useAdminAccountAuth();
    const label = useProviderLabel();
    const [open, setOpen] = useState(false);
    const canChange = admin?.role === 'SUPERADMIN';
    // Só quem cobra este meio nesta loja (20/12/2026); backend antigo: os ligados.
    const choices = method.selectableProviders ?? method.availableProviders;
    const options = [...new Set([...choices, method.providerName])].map((name) => ({
        value: name,
        label: label(name),
    }));

    return (
        <div className="grid gap-2">
            <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                {t('paymentMethods.provider.title')}
            </h3>
            <div className="grid gap-1 text-sm text-muted dark:text-night-muted">
                <p className="m-0">{t('paymentMethods.provider.current', { provider: label(method.providerName) })}</p>
                {!foreign && (
                    <p className="m-0">
                        {method.pilotProviderName
                            ? t('paymentMethods.provider.pilot', { provider: label(method.pilotProviderName) })
                            : t('paymentMethods.provider.noPilot')}
                    </p>
                )}
                {method.selectableProviders && (
                    <p className="m-0">
                        {method.selectableProviders.length > 0
                            ? t('paymentMethods.provider.selectable', {
                                  providers: method.selectableProviders.map(label).join(', '),
                              })
                            : t('paymentMethods.provider.noneSelectable')}
                    </p>
                )}
            </div>
            {method.providerUnavailable && (
                <Alert tone="warning" title={label(method.providerName)}>
                    <p>{t('paymentMethods.provider.unavailable', { provider: label(method.providerName) })}</p>
                </Alert>
            )}
            {method.pilotProviderName && !method.availableProviders.includes(method.pilotProviderName) && (
                <Alert tone="warning" title={label(method.pilotProviderName)}>
                    <p>
                        {t('paymentMethods.provider.pilotUnavailable', {
                            provider: label(method.pilotProviderName),
                        })}
                    </p>
                </Alert>
            )}
            {canChange ? (
                <div>
                    <Button disabled={busy} onClick={() => setOpen(true)} variant="secondary">
                        <Repeat className="h-4 w-4" aria-hidden="true" />
                        {t('paymentMethods.provider.change')}
                    </Button>
                </div>
            ) : (
                <p className="m-0 text-xs text-muted dark:text-night-subtle">
                    {t('paymentMethods.provider.onlySuperadmin')}
                </p>
            )}
            <ActionDialog
                open={open}
                title={t('paymentMethods.provider.dialogTitle', {
                    method: t(`paymentMethods.names.${method.method}`),
                })}
                description={t('paymentMethods.provider.dialogDescription')}
                confirmLabel={t('paymentMethods.provider.confirm')}
                fields={[
                    {
                        name: 'providerName',
                        label: t('paymentMethods.provider.providerLabel'),
                        kind: 'select',
                        defaultValue: method.providerName,
                        options,
                        wide: true,
                    },
                    ...(foreign
                        ? []
                        : [
                              {
                                  name: 'pilotProviderName',
                                  label: t('paymentMethods.provider.pilotLabel'),
                                  kind: 'select' as const,
                                  optional: true,
                                  defaultValue: method.pilotProviderName ?? '',
                                  hint: t('paymentMethods.provider.pilotHint'),
                                  options: [
                                      { value: '', label: t('paymentMethods.provider.noPilotOption') },
                                      ...options,
                                  ],
                                  wide: true,
                              },
                          ]),
                ]}
                onCancel={() => setOpen(false)}
                onConfirm={async (values) => {
                    // O erro do backend (provedor desligado, taxa faltando,
                    // código errado) aparece dentro do diálogo.
                    await onProvider({
                        providerName: values.providerName,
                        pilotProviderName: values.pilotProviderName || null,
                        totpCode: values.totpCode,
                    });
                    setOpen(false);
                }}
            />
        </div>
    );
}

/**
 * Pix em reais ou com câmbio travado. Só tem efeito no provedor que sabe
 * travar; com outro, a tela diz que o modo está guardado e sem efeito. O
 * backend confere provedor e taxas antes de pedir o código.
 */
function FxModeSection({
    method,
    busy,
    onFxMode,
}: {
    method: AdminPaymentMethod;
    busy: boolean;
    onFxMode: (change: FxModeChange) => Promise<void>;
}) {
    const { t } = useTranslation();
    const { admin } = useAdminAccountAuth();
    const label = useProviderLabel();
    const [open, setOpen] = useState(false);
    const current: PaymentFxMode = method.fxMode ?? 'BRL';
    const next: PaymentFxMode = current === 'BRL' ? 'LOCKED' : 'BRL';
    const locking = method.lockedFxProviders ?? [];
    const forAll = locking.includes(method.providerName);
    const forPilot = method.pilotProviderName !== null && locking.includes(method.pilotProviderName);
    const canLock = forAll || forPilot;
    const canChange = admin?.role === 'SUPERADMIN' && (next === 'BRL' || canLock);

    const scope = !canLock
        ? t('paymentMethods.fxMode.noEffect', { provider: label(method.providerName) })
        : forAll && (forPilot || !method.pilotProviderName)
          ? null
          : t('paymentMethods.fxMode.partial', {
                provider: label(forAll ? method.providerName : (method.pilotProviderName ?? '')),
            });

    return (
        <div className="grid gap-2">
            <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                {t('paymentMethods.fxMode.title')}
            </h3>
            <div className="grid gap-1 text-sm text-muted dark:text-night-muted">
                <p className="m-0">{t(`paymentMethods.fxMode.current.${current}`)}</p>
                {scope && <p className="m-0">{scope}</p>}
                {method.lockedFees && (
                    <p className="m-0">
                        {t('paymentMethods.fxMode.lockedFees', {
                            fee: `${PERCENT.format(method.lockedFees.feeBasisPoints / 100)}% + ${cny(method.lockedFees.feeFixedCnyMinor)}`,
                            settlement: `${PERCENT.format(method.lockedFees.settlementBasisPoints / 100)}%`,
                        })}
                    </p>
                )}
            </div>
            {admin?.role === 'SUPERADMIN' ? (
                <div>
                    <Button disabled={busy || !canChange} onClick={() => setOpen(true)} variant="secondary">
                        <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                        {t(`paymentMethods.fxMode.changeTo.${next}`)}
                    </Button>
                </div>
            ) : (
                <p className="m-0 text-xs text-muted dark:text-night-subtle">
                    {t('paymentMethods.fxMode.onlySuperadmin')}
                </p>
            )}
            <ActionDialog
                open={open}
                title={t(`paymentMethods.fxMode.dialogTitle.${next}`)}
                description={t(`paymentMethods.fxMode.dialogDescription.${next}`)}
                confirmLabel={t(`paymentMethods.fxMode.changeTo.${next}`)}
                fields={[]}
                onCancel={() => setOpen(false)}
                onConfirm={async (values) => {
                    await onFxMode({ fxMode: next, totpCode: values.totpCode });
                    setOpen(false);
                }}
            />
        </div>
    );
}

/** Lista de clientes por e-mail: a do meio e a do piloto têm o mesmo jeito. */
function UserList({
    title,
    active,
    busy,
    users,
    onAdd,
    onRemove,
}: {
    title: string;
    active: boolean;
    busy: boolean;
    users: AdminPaymentMethod['users'];
    onAdd: (email: string) => Promise<boolean>;
    onRemove: (userId: string) => void;
}) {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');

    async function add(event: FormEvent) {
        event.preventDefault();
        if (!email.trim()) return;
        if (await onAdd(email.trim())) setEmail('');
    }

    return (
        <div className={`grid gap-3 ${active ? '' : 'opacity-70'}`}>
            <h3 className="m-0 text-sm font-semibold text-ink dark:text-night-text">
                {title} ({users.length})
            </h3>

            <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
                <Input
                    fieldClassName="min-w-0 flex-1"
                    label={t('paymentMethods.emailLabel')}
                    placeholder={t('paymentMethods.emailPlaceholder')}
                    type="email"
                    value={email}
                    disabled={busy}
                    onChange={(event) => setEmail(event.target.value)}
                />
                <Button type="submit" disabled={busy || !email.trim()} loading={busy}>
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    {t('paymentMethods.add')}
                </Button>
            </form>

            {users.length === 0 ? (
                <p className="m-0 text-sm text-muted dark:text-night-muted">{t('paymentMethods.listEmpty')}</p>
            ) : (
                <ul className="m-0 grid list-none gap-0 p-0">
                    {users.map((user) => (
                        <li
                            className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0 dark:border-night-line"
                            key={user.userId}
                        >
                            <span className="min-w-0">
                                <Link
                                    className="block text-sm font-semibold text-primary no-underline hover:underline dark:text-night-accent"
                                    href={`/admin/usuarios/${user.userId}`}
                                >
                                    {user.name || user.email}
                                </Link>
                                <span className="block text-xs text-muted dark:text-night-subtle">
                                    {user.email} · {t('paymentMethods.addedAt', { date: formatDate(user.addedAt) })}
                                </span>
                            </span>
                            <Button
                                size="small"
                                variant="dangerGhost"
                                disabled={busy}
                                onClick={() => onRemove(user.userId)}
                            >
                                <UserMinus className="h-4 w-4" aria-hidden="true" />
                                {t('paymentMethods.remove')}
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

const PERCENT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/** A taxa de cada parcela que o cliente paga no cartão, só para leitura. */
function InstallmentFees({ method }: { method: AdminPaymentMethod }) {
    const { t } = useTranslation();
    if (method.installmentFees.length <= 1) return <p className="m-0">{t('paymentMethods.installmentsOnlyCash')}</p>;
    return (
        <div className="mt-2 grid gap-1.5">
            <p className="m-0 font-semibold text-ink dark:text-night-text">{t('paymentMethods.installmentsTitle')}</p>
            <ul className="m-0 grid list-none grid-cols-3 gap-x-4 gap-y-1 p-0 max-[520px]:grid-cols-2">
                {method.installmentFees.map((fee) => (
                    <li className="flex justify-between gap-2 tabular-nums" key={fee.installmentCount}>
                        <span>{fee.installmentCount}x</span>
                        <span className="text-ink dark:text-night-text">
                            {PERCENT.format(fee.feeBasisPoints / 100)}%
                        </span>
                    </li>
                ))}
            </ul>
            <p className="m-0 text-xs">
                {t('paymentMethods.installmentsHint', { min: brl(method.minInstallmentMinor) })}
            </p>
        </div>
    );
}

/**
 * Onde o meio vale numa loja fora da BR (fase 5, A10b): países e moedas
 * ("todos da loja" = nulo) e, no cartão de provedor que parcela, o teto de
 * parcelas. Edita aqui e confirma com TOTP; a API recusa país ou moeda que a
 * loja não tem e parcela em provedor que não parcela.
 */
function RoutingSection({
    method,
    busy,
    onRouting,
}: {
    method: AdminPaymentMethod;
    busy: boolean;
    onRouting: (change: RoutingChange) => Promise<void>;
}) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const countries = method.countries ?? null;
    const currencies = method.currencies ?? null;
    const card = method.method === 'CARD';
    const [allCountries, setAllCountries] = useState(countries === null);
    const [countriesText, setCountriesText] = useState((countries ?? []).join(', '));
    const [allCurrencies, setAllCurrencies] = useState(currencies === null);
    const [chosenCurrencies, setChosenCurrencies] = useState<string[]>(currencies ?? []);
    const [maxInstallments, setMaxInstallments] = useState(String(method.maxInstallments ?? 1));

    const parsedCountries = [
        ...new Set(
            countriesText
                .split(/[\s,;]+/)
                .map((item) => item.trim().toUpperCase())
                .filter(Boolean),
        ),
    ];
    const installments = Number(maxInstallments);
    const problem =
        !allCountries && parsedCountries.some((code) => !/^[A-Z]{2}$/.test(code))
            ? t('paymentMethods.store.problemCountry')
            : !allCountries && parsedCountries.length === 0
              ? t('paymentMethods.store.problemNoCountry')
              : !allCurrencies && chosenCurrencies.length === 0
                ? t('paymentMethods.store.problemNoCurrency')
                : card && !(Number.isInteger(installments) && installments >= 1 && installments <= 12)
                  ? t('paymentMethods.store.problemInstallments')
                  : null;
    const next = {
        countries: allCountries ? null : parsedCountries,
        currencies: allCurrencies ? null : STORE_CURRENCIES.filter((code) => chosenCurrencies.includes(code)),
        maxInstallments: card ? installments : undefined,
    };
    const same = (a: string[] | null, b: string[] | null) =>
        a === null || b === null ? a === b : a.length === b.length && a.every((item) => b.includes(item));
    const dirty =
        !same(next.countries, countries) ||
        !same(next.currencies, currencies) ||
        (card && installments !== (method.maxInstallments ?? 1));

    return (
        <div className="grid gap-3">
            <h3 className="m-0 flex items-center gap-1.5 text-sm font-semibold text-ink dark:text-night-text">
                <Globe2 className="h-4 w-4" aria-hidden="true" />
                {t('paymentMethods.store.routingTitle')}
            </h3>
            <div className="grid gap-2">
                <Checkbox
                    checked={allCountries}
                    disabled={busy}
                    label={t('paymentMethods.store.allCountries')}
                    onChange={(event) => setAllCountries(event.target.checked)}
                />
                {!allCountries && (
                    <Input
                        disabled={busy}
                        hint={t('paymentMethods.store.countriesHint')}
                        label={t('paymentMethods.store.countries')}
                        onChange={(event) => setCountriesText(event.target.value)}
                        value={countriesText}
                    />
                )}
            </div>
            <fieldset className="m-0 grid gap-2 border-0 p-0">
                <legend className="mb-1 text-sm text-muted dark:text-night-muted">
                    {t('paymentMethods.store.currencies')}
                </legend>
                <Checkbox
                    checked={allCurrencies}
                    disabled={busy}
                    label={t('paymentMethods.store.allCurrencies')}
                    onChange={(event) => setAllCurrencies(event.target.checked)}
                />
                {!allCurrencies && (
                    <div className="flex flex-wrap gap-2">
                        {STORE_CURRENCIES.map((code) => (
                            <Checkbox
                                boxed
                                checked={chosenCurrencies.includes(code)}
                                disabled={busy}
                                key={code}
                                label={code}
                                onChange={(event) =>
                                    setChosenCurrencies((list) =>
                                        event.target.checked ? [...list, code] : list.filter((item) => item !== code),
                                    )
                                }
                            />
                        ))}
                    </div>
                )}
            </fieldset>
            {card && (
                <Input
                    disabled={busy}
                    fieldClassName="max-w-60"
                    hint={t('paymentMethods.store.maxInstallmentsHint')}
                    inputMode="numeric"
                    label={t('paymentMethods.store.maxInstallments')}
                    max={12}
                    min={1}
                    onChange={(event) => setMaxInstallments(event.target.value)}
                    suffix="x"
                    type="number"
                    value={maxInstallments}
                />
            )}
            {problem && <p className="m-0 text-sm text-origin-700 dark:text-night-coral">{problem}</p>}
            <div>
                <Button
                    disabled={busy || !dirty || problem !== null}
                    onClick={() => setOpen(true)}
                    size="small"
                    variant="secondary"
                >
                    {t('paymentMethods.store.saveRouting')}
                </Button>
            </div>
            <ActionDialog
                open={open}
                title={t('paymentMethods.store.routingDialogTitle', {
                    method: t(`paymentMethods.names.${method.method}`),
                })}
                description={t('paymentMethods.store.routingDialogDescription')}
                confirmLabel={t('common.actions.save')}
                onCancel={() => setOpen(false)}
                onConfirm={async ({ totpCode }) => {
                    await onRouting({ ...next, totpCode });
                    setOpen(false);
                }}
            />
        </div>
    );
}

/**
 * Taxa repassada em cada parcela do cartão do provedor da loja (fora da BR),
 * em `settings` por provedor. Vazio tira a parcela (não é oferecida). A API
 * recusa provedor que a BR também usa: aí as taxas mudam em Configurações.
 */
function CardFeesSection({
    method,
    busy,
    onCardFees,
}: {
    method: AdminPaymentMethod;
    busy: boolean;
    onCardFees: (change: CardFeesChange) => Promise<void>;
}) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const rows =
        method.installmentFees.length > 0
            ? method.installmentFees
            : [{ installmentCount: 1, feeBasisPoints: method.feeBasisPoints }];
    const initial = Object.fromEntries(
        rows.map((row) => [row.installmentCount, PERCENT.format(row.feeBasisPoints / 100)]),
    ) as Record<number, string>;
    const [values, setValues] = useState<Record<number, string>>(initial);

    const parsed = rows.map((row) => {
        const text = (values[row.installmentCount] ?? '').trim();
        const number = Number(text.replace(',', '.'));
        return {
            installments: row.installmentCount,
            basisPoints: text === '' ? null : Math.round(number * 100),
            invalid: text !== '' && (!Number.isFinite(number) || number < 0 || number > 99.99),
        };
    });
    const invalid = parsed.some((row) => row.invalid);
    const dirty = parsed.some((row, index) => row.basisPoints !== rows[index].feeBasisPoints);

    return (
        <div className="grid gap-3">
            <h3 className="m-0 flex items-center gap-1.5 text-sm font-semibold text-ink dark:text-night-text">
                <Percent className="h-4 w-4" aria-hidden="true" />
                {t('paymentMethods.store.cardFeesTitle', { provider: method.providerName })}
            </h3>
            <p className="m-0 text-xs text-muted dark:text-night-muted">{t('paymentMethods.store.cardFeesHint')}</p>
            <div className="grid grid-cols-3 gap-3 max-[520px]:grid-cols-2">
                {rows.map((row) => (
                    <Input
                        disabled={busy}
                        inputMode="decimal"
                        key={row.installmentCount}
                        label={t('paymentMethods.store.installmentLabel', { count: row.installmentCount })}
                        onChange={(event) =>
                            setValues((current) => ({ ...current, [row.installmentCount]: event.target.value }))
                        }
                        suffix="%"
                        value={values[row.installmentCount] ?? ''}
                    />
                ))}
            </div>
            {invalid && (
                <p className="m-0 text-sm text-origin-700 dark:text-night-coral">
                    {t('paymentMethods.store.problemFee')}
                </p>
            )}
            <div>
                <Button
                    disabled={busy || !dirty || invalid}
                    onClick={() => setOpen(true)}
                    size="small"
                    variant="secondary"
                >
                    {t('paymentMethods.store.saveCardFees')}
                </Button>
            </div>
            <ActionDialog
                open={open}
                title={t('paymentMethods.store.cardFeesDialogTitle', { provider: method.providerName })}
                description={t('paymentMethods.store.cardFeesDialogDescription')}
                confirmLabel={t('common.actions.save')}
                onCancel={() => setOpen(false)}
                onConfirm={async ({ totpCode }) => {
                    await onCardFees({
                        fees: parsed.map(({ installments, basisPoints }) => ({ installments, basisPoints })),
                        totpCode,
                    });
                    setOpen(false);
                }}
            />
        </div>
    );
}
