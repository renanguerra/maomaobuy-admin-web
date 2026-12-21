'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { api } from '@/services/api';
import type { QueueCounts } from './quote-types';

/**
 * Contagens da fila B2B (`/b2b/queue/counts`), divididas por quem as mostra
 * (fase 5, §6). Uma chamada por carga da fila: trocar de aba, buscar ou
 * paginar não busca de novo, e a chamada em andamento é reaproveitada (o
 * efeito duplo do modo estrito também cai nela). Recarrega só depois de uma
 * ação (`refreshB2bQueueCounts`). Quem mais quiser o número (o menu, por
 * exemplo) usa `useB2bQueueCounts(slug, false)` e lê o que a página trouxe,
 * sem chamada própria.
 */
type CountsState = { store: string | null; counts: QueueCounts | undefined; error: boolean };

const initialState: CountsState = { store: null, counts: undefined, error: false };
let state = initialState;
let inFlight: { store: string; request: Promise<void> } | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
const getSnapshot = () => state;
const getServerSnapshot = () => initialState;

function publish(next: CountsState) {
    state = next;
    for (const listener of listeners) listener();
}

/** Busca as contagens da loja; uma chamada em andamento para a mesma loja é reaproveitada. */
export function refreshB2bQueueCounts(store: string): Promise<void> {
    if (inFlight?.store === store) return inFlight.request;
    // Outra loja: o número da anterior não vale para esta.
    if (state.store !== store) publish({ store, counts: undefined, error: false });
    const request = api<QueueCounts>('/b2b/queue/counts')
        .then((counts) => {
            if (inFlight?.request === request) publish({ store, counts, error: false });
        })
        .catch(() => {
            if (inFlight?.request === request) publish({ ...state, store, error: true });
        })
        .finally(() => {
            if (inFlight?.request === request) inFlight = undefined;
        });
    inFlight = { store, request };
    return request;
}

/**
 * Contagens da fila da loja. `load` (a página da fila) busca uma vez ao
 * montar; os demais só leem.
 */
export function useB2bQueueCounts(store: string | null, load = true) {
    const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    useEffect(() => {
        if (load && store) void refreshB2bQueueCounts(store);
    }, [load, store]);

    const mine = snapshot.store === store;
    return { counts: mine ? snapshot.counts : undefined, error: mine && snapshot.error };
}
