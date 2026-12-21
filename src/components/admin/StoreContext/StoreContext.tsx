'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/services/api';
import { LAST_STORE_COOKIE, parseAdminPath } from '@/services/admin/store-paths';

/** `GET /stores/mine` (fase 1, A10a). */
export interface AdminStore {
    id: number;
    slug: string;
    name: string;
    brandColor: string;
    features: Record<string, boolean>;
    role: string;
    /**
     * Falso em loja ainda desligada (site fora do ar): o painel já abre para o
     * cadastro antes de ligar. Ausente (backend antigo) = ativa.
     */
    isActive?: boolean;
}

/** Loja desligada (`isActive: false` em `GET /stores/mine`). */
export function isInactiveStore(store: Pick<AdminStore, 'isActive'> | null | undefined): boolean {
    return store?.isActive === false;
}

interface StoreContextValue {
    stores: AdminStore[] | null;
    /** Loja do endereço; nula em tela da empresa ou loja sem acesso. */
    current: AdminStore | null;
    /** Slug do endereço, mesmo sem acesso (para a mensagem). */
    slug: string | null;
    /** Caminho sem a loja (`/admin/pedidos/1`), para comparar com o menu. */
    logicalPath: string;
    /** Última loja aberta nesta aba (para o "Voltar" das telas da empresa). */
    lastStore: AdminStore | null;
    failed: boolean;
}

const StoreContext = createContext<StoreContextValue>({
    stores: null,
    current: null,
    slug: null,
    logicalPath: '/admin',
    lastStore: null,
    failed: false,
});

export function StoreProvider({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const [stores, setStores] = useState<AdminStore[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        api<AdminStore[]>('/stores/mine').then(setStores, () => setFailed(true));
    }, []);

    const { store: slug, path: logicalPath } = parseAdminPath(pathname);
    const current = useMemo(() => stores?.find((store) => store.slug === slug) ?? null, [stores, slug]);
    // Ajuste de estado durante a renderização (padrão do React): sem efeito extra.
    const [lastStore, setLastStore] = useState<AdminStore | null>(null);
    if (current && current !== lastStore) setLastStore(current);

    // Última loja aberta: é para onde vão os links antigos sem página de origem.
    useEffect(() => {
        if (current) document.cookie = `${LAST_STORE_COOKIE}=${current.slug}; path=/; samesite=lax; max-age=31536000`;
    }, [current]);

    return (
        <StoreContext.Provider value={{ stores, current, slug, logicalPath, lastStore, failed }}>
            {children}
        </StoreContext.Provider>
    );
}

export function useAdminStore() {
    return useContext(StoreContext);
}

/** Loja brasileira (`stores.id` 10 no backend, `STORE_BR_ID`). */
export const BR_STORE_ID = 10;

/**
 * A loja do endereço é a BR? Fora de loja (telas da empresa) vale como BR.
 * Saldo, crédito manual, cupom e pedido montado pela equipe só existem na BR
 * (fase 5): a API recusa nas outras lojas, o painel só não oferece.
 */
export function useIsBrStore(): boolean {
    const { current } = useAdminStore();
    return current ? current.id === BR_STORE_ID : true;
}

/** Recurso da loja atual; fora de loja (telas da empresa) tudo vale. */
export function useStoreFeature(feature: string): boolean {
    const { current } = useAdminStore();
    return current ? current.features[feature] === true : true;
}
