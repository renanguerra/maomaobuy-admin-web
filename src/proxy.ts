import { NextResponse, type NextRequest } from 'next/server';
import {
    isLegacyStorePath,
    isReservedSegment,
    LAST_STORE_COOKIE,
    movedCompanyPath,
    parseAdminPath,
} from '@/services/admin/store-paths';

/**
 * Cabeçalhos de segurança do painel, no mesmo espírito do `proxy.ts` do site.
 * Antes o painel não mandava nenhum: dava para abri-lo dentro de um iframe de
 * outro site e induzir um admin logado a clicar em "aprovar" ou "cancelar".
 *
 * Só diretivas que não quebram nada hoje. Ficam de fora, de propósito:
 * - `upgrade-insecure-requests` e HSTS: o painel roda em HTTP na rede local
 *   (ver `deploy/admin-lan` no backend), e os dois forçariam HTTPS;
 * - `script-src`: o tema é aplicado por um script inline no `layout.tsx`.
 */
const ENFORCED_CSP = ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join(
    '; ',
);

/** O painel não usa nenhuma dessas capacidades — desligar reduz superfície. */
const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()';

const SLUG = /^[a-z][a-z0-9-]{1,19}$/;

/**
 * Loja para um link antigo (`/admin/pedidos/1`, sem loja). Primeiro a loja da
 * página de onde se clicou (o `Referer` é `same-origin`), depois a última loja
 * aberta (cookie), por fim a BR. Assim, um link antigo clicado dentro da
 * MaoBloom continua na MaoBloom, mesmo com outra aba aberta na BR.
 */
function storeForLegacyLink(request: NextRequest): string {
    const referer = request.headers.get('referer');
    if (referer) {
        try {
            const url = new URL(referer);
            if (url.origin === request.nextUrl.origin) {
                const { store } = parseAdminPath(url.pathname);
                if (store && SLUG.test(store)) return store;
            }
        } catch {
            // Referer inválido: segue para o cookie.
        }
    }
    const last = request.cookies.get(LAST_STORE_COOKIE)?.value;
    if (last && SLUG.test(last) && !isReservedSegment(last)) return last;
    return 'br';
}

function withSecurityHeaders(response: NextResponse): NextResponse {
    response.headers.set('Content-Security-Policy', ENFORCED_CSP);
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    // Os endereços do painel carregam ids de cliente e de pedido; nada disso
    // precisa sair para outro site. `same-origin`, e não `no-referrer`: o
    // proxy `/api` confere a origem pelo `Referer` nos GET (que não levam
    // `Origin`), e sem ele recusava até o `/admin-auth/me` do login.
    response.headers.set('Referrer-Policy', 'same-origin');
    response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
    // Painel interno: nada de busca, nem com o domínio público. A meta
    // `robots` do layout só vale para HTML; o cabeçalho cobre o resto.
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');

    return response;
}

export function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;
    // Tela que foi para a empresa (19/12/2026): favorito e link antigo.
    const moved = movedCompanyPath(pathname);
    if (moved) {
        const url = request.nextUrl.clone();
        url.pathname = moved;
        return withSecurityHeaders(NextResponse.redirect(url, 308));
    }
    // Tela de loja no endereço antigo (fase 1 do multiloja): vai para a loja.
    if (isLegacyStorePath(pathname)) {
        const url = request.nextUrl.clone();
        url.pathname = `/admin/${storeForLegacyLink(request)}${pathname.slice('/admin'.length)}`.replace(/\/$/, '');
        return withSecurityHeaders(NextResponse.redirect(url, 307));
    }
    return withSecurityHeaders(NextResponse.next());
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
};
