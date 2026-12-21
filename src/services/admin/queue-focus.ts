'use client';

import { useMemo, useSyncExternalStore } from 'react';

/**
 * Modo foco das filas: quem começa a trabalhar uma fila (cotar, despachar,
 * revisar…) abre um item atrás do outro sem voltar à lista. Só guardamos o
 * filtro da fila; a ordem vem do servidor a cada ficha, então o que já foi
 * resolvido sai sozinho. Vive na aba (sessionStorage) e some ao sair.
 */
export type FocusKind = 'pacotes' | 'pedidos';

export interface FocusQueue {
    kind: FocusKind;
    /** Status da fila, como a listagem os manda (`status=A,B`). */
    statuses: string[];
    label: string;
    /** Lista de onde veio (com a loja), para "Voltar à fila". */
    listHref: string;
}

const KEY = 'mm-admin-queue-focus';
const listeners = new Set<() => void>();

function read(): string | null {
    try {
        return window.sessionStorage.getItem(KEY);
    } catch {
        return null;
    }
}

function emit() {
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function parse(raw: string | null): FocusQueue | null {
    if (!raw) return null;
    try {
        const value = JSON.parse(raw) as Partial<FocusQueue>;
        const kindOk = value.kind === 'pacotes' || value.kind === 'pedidos';
        if (!kindOk || !Array.isArray(value.statuses) || typeof value.label !== 'string') return null;
        if (typeof value.listHref !== 'string' || !value.listHref.startsWith('/admin')) return null;
        return {
            kind: value.kind as FocusKind,
            statuses: value.statuses.filter((status): status is string => typeof status === 'string'),
            label: value.label,
            listHref: value.listHref,
        };
    } catch {
        return null;
    }
}

export function startFocusQueue(queue: FocusQueue) {
    try {
        window.sessionStorage.setItem(KEY, JSON.stringify(queue));
    } catch {
        // Sem armazenamento, o modo foco só não persiste entre telas.
    }
    emit();
}

export function stopFocusQueue() {
    try {
        window.sessionStorage.removeItem(KEY);
    } catch {
        // Nada a limpar.
    }
    emit();
}

export function useFocusQueue(): FocusQueue | null {
    const raw = useSyncExternalStore(subscribe, read, () => null);
    return useMemo(() => parse(raw), [raw]);
}
