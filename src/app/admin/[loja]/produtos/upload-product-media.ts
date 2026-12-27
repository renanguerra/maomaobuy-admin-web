import { api, uploadToPresignedUrl } from '@/services/api';
import type { AdminProductMedia, PresignedUpload } from '@/types/api';
import { mediaTypeFromMimeType } from './media-utils';

/** Motivo da falha, para cada tela escolher a própria mensagem. */
export class ProductMediaUploadError extends Error {
    constructor(
        readonly reason: 'unsupportedType' | 'uploadFailed',
        readonly fileName: string,
    ) {
        super(reason);
    }
}

/**
 * Sobe um arquivo local para a galeria do produto: pede a URL assinada,
 * envia o arquivo direto ao storage e registra a mídia na posição pedida.
 * Usado pela galeria do produto e pela importação e edição em lote com pasta.
 */
export async function uploadProductMediaFile(
    productId: string,
    file: File,
    sortOrder: number,
): Promise<AdminProductMedia> {
    const type = mediaTypeFromMimeType(file.type);
    if (!type) throw new ProductMediaUploadError('unsupportedType', file.name);

    const presigned = await api<PresignedUpload>(`/products/${productId}/media/upload-url`, {
        method: 'POST',
        body: JSON.stringify({ type, mimeType: file.type, sizeBytes: file.size }),
    });
    const uploadResponse = await uploadToPresignedUrl(presigned, file);
    if (!uploadResponse.ok) throw new ProductMediaUploadError('uploadFailed', file.name);

    return api<AdminProductMedia>(`/products/${productId}/media`, {
        method: 'POST',
        body: JSON.stringify({ key: presigned.key, type, mimeType: file.type, sizeBytes: file.size, sortOrder }),
    });
}
