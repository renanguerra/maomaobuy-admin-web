/**
 * Leitura da pasta de um lote, comum à importação e à edição em lote: o .json
 * da raiz traz os produtos e cada subpasta, com o slug do produto, as imagens.
 */

/** Arquivos da pasta escolhida, pelo caminho relativo à pasta (ex.: `slug/1-vitrine.png`). */
export type BulkLocalFiles = ReadonlyMap<string, File>;

/** Só imagem entra pela pasta: PDF ou vídeo citado por engano não vira mídia do produto. */
export const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|avif)$/i;

/** Atributos de escolha de pasta; o React não os tipa. */
export const FOLDER_INPUT_PROPS = { webkitdirectory: '', directory: '' } as Record<string, string>;

export type BulkFolderResult =
    | { ok: true; json: File; files: BulkLocalFiles; info: { name: string; json: string; images: number } }
    | { ok: false; reason: 'folderNoJson' | 'folderManyJson' };

/** Separa o .json da raiz (de preferência `produtos.json`) dos outros arquivos da pasta. */
export function readBulkFolder(all: readonly File[]): BulkFolderResult {
    const relative = (file: File) => file.webkitRelativePath.split('/').slice(1).join('/');
    const jsons = all.filter((file) => /^[^/]+\.json$/i.test(relative(file)));
    const json =
        jsons.find((file) => file.name.toLowerCase() === 'produtos.json') ??
        (jsons.length === 1 ? jsons[0] : undefined);
    if (!json) return { ok: false, reason: jsons.length === 0 ? 'folderNoJson' : 'folderManyJson' };

    const files = new Map<string, File>();
    for (const file of all) if (file !== json && !file.name.startsWith('.')) files.set(relative(file), file);
    return {
        ok: true,
        json,
        files,
        info: {
            name: all[0].webkitRelativePath.split('/')[0] ?? '',
            json: json.name,
            images: [...files.keys()].filter((path) => IMAGE_EXTENSIONS.test(path)).length,
        },
    };
}

export function normalizePath(path: string): string {
    return path.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

/** Acha o arquivo citado no JSON: caminho relativo à pasta ou à subpasta do produto. */
export function findLocalFile(
    files: BulkLocalFiles,
    path: string,
    slug: string | undefined,
): { file: File; path: string } | undefined {
    for (const candidate of slug ? [path, `${slug}/${path}`] : [path]) {
        const file = files.get(candidate);
        if (file) return { file, path: candidate };
    }
    return undefined;
}
