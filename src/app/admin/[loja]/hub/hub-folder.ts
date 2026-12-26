import { api, uploadToPresignedUrl } from '@/services/api';
import type { PresignedUpload } from '@/types/api';

/** Fotos da pasta escolhida, pelo caminho dentro dela (`fotos/caixa.webp`). */
export type HubFolderFiles = ReadonlyMap<string, File>;

const UPLOADS_AT_ONCE = 4;

/** O .json da raiz e as fotos. Nulo quando não há exatamente um .json na raiz. */
export function readHubFolder(files: File[]): { json: File; photos: HubFolderFiles } | null {
    const byPath = new Map(files.map((file) => [file.webkitRelativePath.split('/').slice(1).join('/'), file]));
    const roots = [...byPath].filter(([path]) => /^[^/.][^/]*\.json$/i.test(path));
    if (roots.length !== 1) return null;
    return { json: roots[0][1], photos: byPath };
}

/** Envia as fotos que faltam e guarda a chave de cada uma em `keys`. Falha não perde as já enviadas. */
export async function uploadHubPhotos(
    paths: string[],
    photos: HubFolderFiles,
    keys: Map<string, string>,
    failed: (path: string) => string,
): Promise<void> {
    const queue = [...new Set(paths)].filter((path) => !keys.has(path));
    async function next(): Promise<void> {
        const path = queue.shift();
        if (!path) return;
        const file = photos.get(path);
        if (!file) throw new Error(failed(path));
        const presigned = await api<PresignedUpload>('/hub/images/upload-url', {
            method: 'POST',
            body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size }),
        });
        const response = await uploadToPresignedUrl(presigned, file);
        if (!response.ok) throw new Error(failed(path));
        const { key } = await api<{ key: string }>('/hub/images', {
            method: 'POST',
            body: JSON.stringify({ key: presigned.key }),
        });
        keys.set(path, key);
        return next();
    }
    await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, next));
}

/** O arquivo com a chave de cada foto já enviada. */
export function withPhotoKeys(file: unknown, keys: ReadonlyMap<string, string>): unknown {
    const { observations, ...rest } = file as { observations?: unknown };
    if (!Array.isArray(observations)) return file;
    return {
        ...rest,
        observations: observations.map((item: { image?: { file?: string } }) => {
            const key = item.image?.file && keys.get(item.image.file);
            return key ? { ...item, image: { ...item.image, key } } : item;
        }),
    };
}
