import { notifyTotpEnrollmentRequired } from '@/services/totp-enrollment-required';
import type { PresignedUpload } from '@/types/api';
import { currentStoreSlug } from '@/services/admin/store-paths';

/** Loja do contexto para a API admin (`AdminStoreContextGuard`). */
export const ADMIN_STORE_HEADER = 'x-admin-store';

export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
        readonly body?: unknown,
    ) {
        super(message);
    }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
    // Loja do endereço da página (fase 1, A10a). Tela da empresa não manda.
    const store = currentStoreSlug();
    const response = await fetch(`/api${path}`, {
        ...init,
        credentials: 'include',
        cache: 'no-store',
        headers: {
            ...(init?.body ? { 'content-type': 'application/json' } : {}),
            ...(store ? { [ADMIN_STORE_HEADER]: store } : {}),
            ...init?.headers,
        },
    });
    if (response.status === 204) return undefined as T;
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
        const message =
            typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
                ? body.message
                : 'Não foi possível concluir a solicitação.';
        // Autenticador zerado no meio da sessão: a sessão em memória ainda
        // dizia "cadastrado". O 428 é o backend corrigindo isso.
        if (response.status === 428) notifyTotpEnrollmentRequired();
        throw new ApiError(response.status, message, body);
    }
    return body as T;
}

/**
 * Grava um arquivo na URL pré-assinada com um PUT direto — o R2 não
 * implementa o POST pré-assinado do S3 (responde 501 mesmo com CORS
 * liberado para POST). Devolve a `Response` crua para cada chamador decidir
 * a mensagem de erro (traduzida, com o nome do arquivo etc.).
 */
export async function uploadToPresignedUrl(presigned: PresignedUpload, file: File): Promise<Response> {
    return fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: { 'content-type': file.type },
        body: file,
    });
}
