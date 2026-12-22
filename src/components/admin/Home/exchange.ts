'use client';

import { useEffect, useState } from 'react';
import { api } from '@/services/api';

/** `GET /exchange-rates/brl` do app admin: a mesma cotação da vitrine do site. */
export interface CurrentBrlRate {
    sourceCurrency: 'CNY';
    targetCurrency: 'BRL';
    /** Comercial: o yuan sem nenhuma taxa. */
    rate: string;
    /** VET: reais por yuan com câmbio, spread, remessa, IOF e taxa do Pix. É o que o cliente paga. */
    effectiveRate: string;
    provider: string;
    obtainedAt: string;
    expiresAt: string;
}

export function useCurrentBrlRate() {
    const [rate, setRate] = useState<CurrentBrlRate>();
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        api<CurrentBrlRate>('/exchange-rates/brl').then(setRate, () => setFailed(true));
    }, []);
    return { rate, failed };
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const CNY = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'CNY' });

/** Centavos de yuan → reais pelo VET, já formatado. */
export function approxBrl(yuanMinor: string | number, effectiveRate: string): string {
    return BRL.format((Number(yuanMinor) / 100) * Number(effectiveRate));
}

const RATE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4 });

/** Cotação com 4 casas (R$ 0,8104): duas casas esconderiam a diferença entre dias. */
export function formatRate(value: number): string {
    return RATE.format(value);
}

export function formatBrl(value: number): string {
    return BRL.format(value);
}

export function formatCny(value: number): string {
    return CNY.format(value);
}

/** "260,5" ou "260.50" → 260.5; vazio ou inválido → nulo. */
export function parseAmount(text: string): number | null {
    const normalized = text.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    if (!normalized) return null;
    const value = Number(normalized);
    return Number.isFinite(value) && value >= 0 ? value : null;
}
