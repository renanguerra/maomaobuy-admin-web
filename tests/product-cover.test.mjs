import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildCoverOrder,
    MAX_PRODUCT_MEDIA,
    replaceProductCover,
} from '../src/app/admin/[loja]/produtos/product-cover.ts';

const file = new File(['x'], '1-capa.webp', { type: 'image/webp' });
const media = (id, sortOrder, type = 'IMAGE') => ({ id, sortOrder, type });
const httpError = (status) => Object.assign(new Error(`HTTP ${status}`), { status });

/** Galeria de mentira com as mesmas regras do backend: lista incompleta dá 409. */
function gallery(initial, { reorderErrors = [], uploadError, savedAnyway = false, onUpload } = {}) {
    const state = { items: [...initial], uploads: [], orders: [] };
    const calls = {
        loadMedia: async () => [...state.items],
        upload: async (_file, sortOrder) => {
            state.uploads.push(sortOrder);
            if (!uploadError || savedAnyway) state.items.push(media('nova', sortOrder));
            if (uploadError) throw uploadError;
            onUpload?.(state);
            return { id: 'nova' };
        },
        reorder: async (ids) => {
            state.orders.push(ids);
            const error = reorderErrors.shift();
            if (error) throw error;
            const current = new Map(state.items.map((item) => [item.id, item]));
            if (ids.length !== current.size || ids.some((id) => !current.has(id))) throw httpError(409);
            state.items = ids.map((id, index) => ({ ...current.get(id), sortOrder: index }));
        },
    };
    return { state, calls, ids: () => state.items.map((item) => item.id) };
}

test('ordem nova: capa nova, demais na mesma ordem, capa anterior no fim', () => {
    assert.deepEqual(buildCoverOrder(['a', 'b', 'c', 'n'], 'n', 'a'), ['n', 'b', 'c', 'a']);
    assert.deepEqual(buildCoverOrder(['a', 'n'], 'n', 'a'), ['n', 'a']);
    assert.deepEqual(buildCoverOrder(['n'], 'n'), ['n']);
    // Capa anterior removida por outra pessoa no meio do caminho.
    assert.deepEqual(buildCoverOrder(['b', 'n'], 'n', 'a'), ['n', 'b']);
    // Refazer em cima do resultado não muda nada.
    assert.deepEqual(buildCoverOrder(['n', 'b', 'c', 'a'], 'n', 'a'), ['n', 'b', 'c', 'a']);
});

test('sobe no fim da galeria e depois passa para o começo', async () => {
    const g = gallery([media('a', 0), media('b', 4), media('c', 9)]);
    assert.deepEqual(await replaceProductCover(file, g.calls), { status: 'done' });
    assert.deepEqual(g.state.uploads, [10]);
    assert.deepEqual(g.ids(), ['nova', 'b', 'c', 'a']);
});

test('vídeo na frente não é a capa: quem vai para o fim é a primeira imagem', async () => {
    const g = gallery([media('v', 0, 'VIDEO'), media('a', 1), media('b', 2)]);
    await replaceProductCover(file, g.calls);
    assert.deepEqual(g.ids(), ['nova', 'v', 'b', 'a']);
});

test('galeria vazia não precisa de reordenação', async () => {
    const g = gallery([]);
    assert.deepEqual(await replaceProductCover(file, g.calls), { status: 'done' });
    assert.deepEqual(g.state.orders, []);
});

test('galeria no limite é recusada antes de subir', async () => {
    const g = gallery(Array.from({ length: MAX_PRODUCT_MEDIA }, (_, index) => media(`m${index}`, index)));
    assert.deepEqual(await replaceProductCover(file, g.calls), { status: 'galleryFull' });
    assert.deepEqual(g.state.uploads, []);
});

test('galeria mudou no meio: relê a lista e tenta de novo, sem subir outra vez', async () => {
    const g = gallery([media('a', 0), media('b', 1)], { onUpload: (state) => state.items.push(media('c', 3)) });
    assert.deepEqual(await replaceProductCover(file, g.calls), { status: 'done' });
    assert.equal(g.state.uploads.length, 1);
    assert.deepEqual(g.ids(), ['nova', 'b', 'c', 'a']);
});

test('reordenação que falha duas vezes vira resultado parcial, com a capa antiga na frente', async () => {
    const g = gallery([media('a', 0), media('b', 1)], { reorderErrors: [httpError(500), httpError(429)] });
    const result = await replaceProductCover(file, g.calls);
    assert.equal(result.status, 'reorderFailed');
    assert.equal(result.error.status, 429);
    assert.equal(g.state.uploads.length, 1);
    assert.deepEqual(g.ids(), ['a', 'b', 'nova']);
});

test('envio recusado é falha simples; resposta perdida só é falha se a foto não entrou', async () => {
    const run = async (options) => (await replaceProductCover(file, gallery([media('a', 0)], options).calls)).status;
    assert.equal(await run({ uploadError: httpError(400) }), 'failed');
    assert.equal(await run({ uploadError: httpError(502) }), 'failed');
    assert.equal(await run({ uploadError: httpError(502), savedAnyway: true }), 'uncertain');
    assert.equal(await run({ uploadError: new TypeError('fetch'), savedAnyway: true }), 'uncertain');
});
