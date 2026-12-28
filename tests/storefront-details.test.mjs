import assert from 'node:assert/strict';
import test from 'node:test';
import { detailsPayload } from '../src/app/admin/[loja]/produtos/[id]/storefront-details.ts';

const item = (key, value) => ({ key, value });

test('medida de variação excluída não vai para a API', () => {
    const waist = [item('waist', { 'pt-BR': '70 cm' })];
    assert.deepEqual(detailsPayload({ attributes: [], variants: { p: waist, antiga: waist } }, ['p', 'm']), {
        attributes: [],
        variants: { p: waist },
    });
});

test('idioma e linha em branco saem', () => {
    const attributes = [item('material', { 'pt-BR': 'Seda', en: ' ' }), item('care', { 'pt-BR': '' })];
    assert.deepEqual(detailsPayload({ attributes, variants: {} }, []).attributes, [
        item('material', { 'pt-BR': 'Seda' }),
    ]);
});
