import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBulkEditDocument } from '../src/app/admin/[loja]/produtos/editar-em-lote/bulk-product-editor-parser.ts';
import { parseBulkImportDocument } from '../src/app/admin/[loja]/produtos/importar/bulk-import-parser.ts';

const base = { name: 'Box', slug: 'box', description: 'Texto', sourceAmountMinor: '1000', stock: 3 };
const parsers = {
    importação: (extra) => {
        const [{ result }] = parseBulkImportDocument(JSON.stringify([{ ...base, ...extra }]), []);
        return result.ok ? result.payload.product : result;
    },
    edição: (extra) => {
        const item = { ...base, id: '11111111-1111-4111-8111-111111111111', ...extra };
        const [{ result }] = parseBulkEditDocument(JSON.stringify([item]), []);
        return result.ok ? result.edit : result;
    },
};

for (const [name, parse] of Object.entries(parsers)) {
    test(`${name}: lê pré-venda, sinal e limite`, () => {
        const product = parse({
            isPreSale: true,
            releaseDate: '2027-01-15',
            depositBasisPoints: 5000,
            maxUnitsPerCustomer: 2,
        });
        assert.equal(product.isPreSale, true);
        assert.equal(product.releaseDate, '2027-01-15');
        assert.equal(product.depositBasisPoints, 5000);
        assert.equal(product.maxUnitsPerCustomer, 2);
    });

    test(`${name}: sem os campos é pronta entrega e não mexe no sinal`, () => {
        const product = parse({});
        assert.equal(product.isPreSale, false);
        assert.equal(product.releaseDate, undefined);
        assert.equal(product.depositBasisPoints, undefined);
        assert.equal(product.maxUnitsPerCustomer, undefined);
        assert.equal(parse({ depositBasisPoints: null }).depositBasisPoints, null);
    });

    for (const [problem, extra] of [
        ['pré-venda sem data', { isPreSale: true }],
        ['data que não existe', { isPreSale: true, releaseDate: '2027-02-30' }],
        ['isPreSale em texto', { isPreSale: 'false' }],
        ['data sem isPreSale', { releaseDate: '2027-01-15' }],
        ['sinal sem pré-venda', { depositBasisPoints: 5000 }],
        ['sinal fora da faixa', { isPreSale: true, releaseDate: '2027-01-15', depositBasisPoints: 50 }],
        ['limite fora da faixa', { maxUnitsPerCustomer: 100 }],
    ])
        test(`${name}: recusa ${problem}`, () => assert.equal(parse(extra).ok, false));
}
