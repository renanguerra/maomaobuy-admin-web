import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBulkFolder } from '../src/app/admin/[loja]/produtos/bulk-folder.ts';
import { parseBulkEditDocument } from '../src/app/admin/[loja]/produtos/editar-em-lote/bulk-product-editor-parser.ts';
import { parseBulkImportDocument } from '../src/app/admin/[loja]/produtos/importar/bulk-import-parser.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const cover = new File(['x'], '1-capa.webp', { type: 'image/webp' });
const files = new Map([
    ['box-151/1-capa.webp', cover],
    ['box-151/leia.pdf', new File(['x'], 'leia.pdf')],
]);
const only = { id: ID, slug: 'box-151', name: 'Box 151', coverImage: 'box-151/1-capa.webp' };
const full = { ...only, description: 'Texto', sourceAmountMinor: '1000', stock: 3 };
const parse = (items, folder) => parseBulkEditDocument(JSON.stringify(items), [], folder);
const inFolder = (path) => {
    const file = new File(['[]'], path.split('/').at(-1));
    Object.defineProperty(file, 'webkitRelativePath', { value: `lote/${path}` });
    return file;
};

test('item só com id, slug, name e coverImage é "só capa": não gera corpo de PATCH', () => {
    const [row] = parse([only], files);
    assert.equal(row.label, 'Box 151');
    assert.equal(row.result.ok, true);
    assert.equal(row.result.id, ID);
    assert.equal(row.result.edit, undefined);
    assert.equal(row.result.cover.file, cover);
});

test('slug e name são opcionais no "só capa"', () => {
    const [row] = parse([{ id: ID, coverImage: 'box-151/1-capa.webp' }], files);
    assert.equal(row.result.ok, true);
    assert.equal(row.label, 'Item 1');
});

test('coverImage relativo à subpasta do slug também é achado', () => {
    for (const item of [only, full]) {
        const [row] = parse([{ ...item, coverImage: './1-capa.webp' }], files);
        assert.equal(row.result.cover.path, 'box-151/1-capa.webp');
    }
});

test('coverImage com outro campo editável segue o fluxo completo, com as mesmas exigências', () => {
    const [ok] = parse([full], files);
    assert.equal(ok.result.edit.stock, 3);
    assert.equal(ok.result.cover.file, cover);

    const [incomplete] = parse([{ ...only, stock: 3 }], files);
    assert.equal(incomplete.result.ok, false);
    assert.match(incomplete.result.error, /description/);
});

test('sem coverImage nada muda, com ou sem pasta', () => {
    const { coverImage, ...plain } = full;
    assert.ok(coverImage);
    for (const folder of [undefined, files]) {
        const [row] = parse([plain], folder);
        assert.equal(row.result.edit.name, 'Box 151');
        assert.equal(row.result.cover, undefined);
    }
    assert.equal(parse([{ ...only, coverImage: null }], files)[0].result.ok, false);
});

test('capa com problema falha só no próprio item e o original fica para reexportar', () => {
    const cases = [
        ['box-151/2-capa.webp', files, 'notFound'],
        ['box-151/leia.pdf', files, 'notImage'],
        ['box-151/1-capa.gif', files, 'notImage'],
        ['', files, 'invalid'],
        [7, files, 'invalid'],
        ['box-151/1-capa.webp', undefined, 'noFolder'],
    ];
    for (const [coverImage, folder, reason] of cases) {
        const bad = { ...only, coverImage };
        const { coverImage: _unused, ...plain } = { ...full, id: OTHER_ID };
        assert.ok(_unused);
        const [first, second] = parse([bad, plain], folder);
        assert.equal(first.result.coverError, reason, String(coverImage));
        assert.deepEqual(first.raw, bad);
        assert.equal(second.result.ok, true);
    }
});

test('produto repetido no arquivo é recusado, mesmo no "só capa"', () => {
    const [first, second] = parse([only, only], files);
    assert.equal(first.result.ok, true);
    assert.match(second.result.error, /repetido/);
});

test('pasta: prefere produtos.json, ignora ocultos e avisa quando não há como escolher', () => {
    const names = ['outro.json', 'produtos.json', '.DS_Store', 'box-151/1-capa.webp', 'box-151/dados.json'];
    const folder = readBulkFolder(names.map(inFolder));
    assert.equal(folder.json.name, 'produtos.json');
    assert.deepEqual([...folder.files.keys()], ['outro.json', 'box-151/1-capa.webp', 'box-151/dados.json']);
    assert.deepEqual(folder.info, { name: 'lote', json: 'produtos.json', images: 1 });
    assert.equal(readBulkFolder([inFolder('a/b.json')]).reason, 'folderNoJson');
    assert.equal(readBulkFolder(['a.json', 'b.json'].map(inFolder)).reason, 'folderManyJson');
});

test('importação continua lendo as imagens da pasta', () => {
    const { id, coverImage, ...product } = full;
    assert.ok(id && coverImage);
    const read = (item) => parseBulkImportDocument(JSON.stringify([item]), [], files)[0].result;
    for (const item of [product, { ...product, images: ['1-capa.webp'] }])
        assert.deepEqual(
            read(item).payload.images.map((image) => [image.kind, image.path, image.file]),
            [['file', 'box-151/1-capa.webp', cover]],
        );
    assert.match(read({ ...product, images: ['nao-existe.png'] }).error, /não está na pasta/);
});
