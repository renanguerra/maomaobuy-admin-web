import assert from 'node:assert/strict';
import test from 'node:test';
import {
    draftProblem,
    lookHidden,
    moved,
    payloadOf,
} from '../src/app/admin/[loja]/categorias/[id]/curadoria/curation-draft.ts';

const product = (productId, patch) => ({ productId, name: productId, isPublished: true, inStock: true, ...patch });
const look = (patch) => ({
    key: 'k',
    title: { 'pt-BR': 'Par' },
    note: null,
    isPublished: true,
    products: [product('a'), product('b')],
    ...patch,
});

test('mover troca de lugar e respeita as pontas', () => {
    assert.deepEqual(moved(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
    assert.deepEqual(moved(['a', 'b'], 0, -1), ['a', 'b']);
    assert.deepEqual(moved(['a', 'b'], 1, 2), ['a', 'b']);
});

test('composição sem título ou com uma peça não salva', () => {
    const draft = (looks) => ({ status: 'OPEN', intro: null, pieces: [], looks });
    assert.equal(draftProblem(draft([look()])), null);
    assert.equal(draftProblem(draft([look({ title: { 'pt-BR': ' ' } })])), 'lookTitle');
    assert.equal(draftProblem(draft([look({ products: [product('a')] })])), 'lookPieces');
});

test('avisa quando a composição publicada vai sumir do site', () => {
    assert.equal(lookHidden(look()), false);
    assert.equal(lookHidden(look({ products: [product('a'), product('b', { inStock: false })] })), true);
    assert.equal(lookHidden(look({ isPublished: false, products: [product('a')] })), false);
});

test('o corpo leva a versão, a ordem da tela e só ids', () => {
    const body = payloadOf(
        {
            status: 'OPEN',
            intro: null,
            pieces: [{ ...product('b'), role: 'LEAD', note: null, curated: false }],
            looks: [look()],
        },
        3,
    );
    assert.equal(body.version, 3);
    assert.deepEqual(body.pieces, [{ productId: 'b', role: 'LEAD', note: null }]);
    assert.deepEqual(body.looks[0].productIds, ['a', 'b']);
    assert.equal('key' in body.looks[0], false);
});
