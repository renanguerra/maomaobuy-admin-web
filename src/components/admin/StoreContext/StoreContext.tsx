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
    /**
     * Última loja aberta (nesta aba ou, depois de recarregar, a do cookie; sem
     * nenhuma, a primeira): "Voltar" da Empresa e menu de Frete e Fornecedores.
     */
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
    const [openedStore, setOpenedStore] = useState<AdminStore | null>(null);
    if (current && current !== openedStore) setOpenedStore(current);
    // Recarregar em Frete ou Fornecedores (telas da empresa com o menu da loja)
    // não perde a loja: vale a do cookie e, sem ele, a primeira. `stores` só
    // existe no navegador, então ler o cookie aqui não diverge do servidor.
    const lastStore = useMemo(() => {
        if (openedStore) return openedStore;
        if (!stores?.length) return null;
        const saved = document.cookie.match(new RegExp(`(?:^|; )${LAST_STORE_COOKIE}=([^;]*)`))?.[1];
        return stores.find((store) => store.slug === saved) ?? stores[0];
    }, [openedStore, stores]);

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

/**
 * Loja do menu: a do endereço ou, em Frete e Fornecedores (empresa com o menu
 * da loja), a última aberta. `isBr` segue essa loja, para o menu da MaoBloom
 * não ganhar itens só da BR ao abrir uma tela compartilhada.
 */
export function useMenuStore(): { store: AdminStore | null; isBr: boolean } {
    const { current, lastStore } = useAdminStore();
    const store = current ?? lastStore;
    return { store, isBr: store ? store.id === BR_STORE_ID : true };
}
