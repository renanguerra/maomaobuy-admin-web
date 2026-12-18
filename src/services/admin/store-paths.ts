/**
 * Loja no endereço do painel (fase 1 do multiloja, A10a). Telas de loja ficam
 * em `/admin/<slug>/<tela>`; telas da empresa em `/admin/<tela>`, sem loja.
 * Docs: `docs/b2b-multiloja.md` e, no backend, `docs/b2b-multiloja/fase-1.md`.
 *
 * Código antigo (e links de e-mail) ainda usa `/admin/<tela>` para telas de
 * loja; o `proxy.ts` redireciona para a loja da página de onde se veio.
 * Código novo monta o caminho com `storeHref`.
 */

/** Primeira parte do caminho das telas de loja (pastas em `app/admin/[loja]`). */
export const STORE_SEGMENTS = [
    'avisos',
    'b2b',
    'boxes',
    'categorias',
    'coin-shop',
    'configuracoes',
    'cupons',
    'destaques',
    'emails',
    'financeiro',
    'frete',
    'influencers',
    'leve-junto',
    'lojistas',
    'lucro',
    'meios-de-pagamento',
    'pacotes',
    'pedidos',
    'pedidos-de-produto',
    'produtos',
    'recargas',
    'sale',
    'sem-pacote',
    'servicos-adicionais',
    'usuarios',
    'vitrine',
] as const;

/** Telas da empresa: sem loja no endereço nem no cabeçalho. */
export const COMPANY_SEGMENTS = [
    'admins',
    'embalagens',
    // Cadastros da empresa (fase 5, A10b): vendedoras e lojas.
    'empresa',
    'fornecedores',
    'maovitrine',
    'transportadoras',
] as const;

const STORE_SET = new Set<string>(STORE_SEGMENTS);
const COMPANY_SET = new Set<string>(COMPANY_SEGMENTS);

/** Slug de loja não pode coincidir com nome de tela. */
export function isReservedSegment(segment: string): boolean {
    return STORE_SET.has(segment) || COMPANY_SET.has(segment);
}

export interface AdminPath {
    /** Slug da loja do endereço; nulo em tela da empresa ou fora do painel. */
    store: string | null;
    /** Caminho sem a loja, no formato antigo (`/admin/pedidos/123`). */
    path: string;
}

export function parseAdminPath(pathname: string): AdminPath {
    const parts = pathname.split('/');
    // ['', 'admin', '<seg>', ...]
    if (parts[1] !== 'admin' || !parts[2] || isReservedSegment(parts[2])) return { store: null, path: pathname };
    const rest = parts.slice(3).join('/');
    return { store: parts[2], path: rest ? `/admin/${rest}` : '/admin' };
}

/** Caminho antigo de tela de loja (`/admin/pedidos`) é de loja? */
export function isLegacyStorePath(pathname: string): boolean {
    const parts = pathname.split('/');
    return parts[1] === 'admin' && (parts.length === 2 || parts[2] === '' || STORE_SET.has(parts[2]));
}

/**
 * Leva um caminho do formato antigo para a loja. Tela da empresa e caminho
 * fora do painel ficam como estão.
 */
export function storeHref(slug: string | null, href: string): string {
    if (!slug || !href.startsWith('/admin')) return href;
    const [pathPart, query = ''] = href.split(/(?=[?#])/);
    if (!isLegacyStorePath(pathPart)) return href;
    const rest = pathPart.slice('/admin'.length);
    return `/admin/${slug}${rest}${query}`;
}

/** Loja do endereço atual do navegador (para o cabeçalho da API). */
export function currentStoreSlug(): string | null {
    if (typeof window === 'undefined') return null;
    return parseAdminPath(window.location.pathname).store;
}

export const LAST_STORE_COOKIE = 'admin_store';
