import type { ReactNode } from 'react';
import { formatMinor, type DocumentCell, type DocumentLine, type InvoiceDocument } from './commercial-invoice';

/**
 * A folha do invoice padrão em HTML: é o PDF (impressão do navegador, "Salvar
 * como PDF"). Mesmo `InvoiceDocument` da planilha; o comprovante de
 * pagamento B2B usa esta mesma folha. Cores fixas, como nas outras folhas
 * de `/impressao`.
 *
 * O portal B2B tem cópia disto (`maomaobuy-b2b/src/components/documents/`):
 * mudou aqui, muda lá.
 */
export function InvoiceSheet({ doc }: { doc: InvoiceDocument }) {
    return (
        <article
            className={`grid gap-4 rounded-lg border border-warm-300 bg-white p-[10mm] text-[11px] leading-snug text-warm-950 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none ${
                doc.landscape ? 'invoice-landscape' : ''
            }`}
        >
            {doc.landscape && <style>{'@page { size: A4 landscape; margin: 8mm; }'}</style>}
            {!doc.landscape && <style>{'@page { size: A4; margin: 10mm; }'}</style>}
            <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-warm-950 pb-2">
                <h1 className="m-0 leading-tight">
                    <span className="block text-xl font-bold">{doc.title}</span>
                    {doc.subtitle && (
                        <span className="mt-0.5 block text-base font-semibold text-warm-700">{doc.subtitle}</span>
                    )}
                </h1>
                {doc.meta.length > 0 && (
                    <dl className="m-0 grid grid-cols-[auto_auto] gap-x-2 text-right text-[11px] text-warm-700">
                        {doc.meta.map((line) => (
                            <div className="contents" key={line.label}>
                                <dt>{line.label}</dt>
                                <dd className="mm-data m-0 font-bold text-warm-950">{line.value || '—'}</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </header>

            {doc.parties.length > 0 && (
                <div className={`grid gap-4 ${doc.parties.length > 1 ? 'grid-cols-2' : ''}`}>
                    {doc.parties.map((party) => (
                        <Block key={party.title} title={party.title}>
                            <Lines lines={party.lines} />
                        </Block>
                    ))}
                </div>
            )}

            {doc.details.length > 0 && (
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 border-y border-warm-300 py-2 sm:grid-cols-3 print:grid-cols-3">
                    {doc.details.map((line) => (
                        <div key={line.label}>
                            <dt className="text-[10px] text-warm-700">{line.label}</dt>
                            <dd className="m-0 font-semibold">{line.value || '—'}</dd>
                        </div>
                    ))}
                </dl>
            )}

            <table className="w-full border-collapse text-[10.5px]">
                <thead>
                    <tr>
                        {doc.columns.map((column) => (
                            <th
                                className="border border-warm-400 bg-warm-100 px-1.5 py-1 text-center align-middle font-bold"
                                key={column.key}
                                scope="col"
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {doc.rows.map((cells, rowIndex) => (
                        <tr className="break-inside-avoid" key={rowIndex}>
                            {cells.map((cell, index) => (
                                <td
                                    className={`border border-warm-400 px-1.5 py-1 align-middle ${alignClass(doc.columns[index]?.align)}`}
                                    key={doc.columns[index]?.key ?? index}
                                >
                                    <Cell cell={cell} currency={doc.currency} />
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    {doc.extras.map((extra) => (
                        <tr key={extra.label}>
                            <td
                                className="border border-warm-400 px-1.5 py-1 text-right font-semibold"
                                colSpan={Math.max(1, doc.columns.length - 1)}
                            >
                                {extra.label}
                            </td>
                            <td className="mm-data border border-warm-400 px-1.5 py-1 text-right whitespace-nowrap">
                                {formatMinor(extra.minor, doc.currency)}
                            </td>
                        </tr>
                    ))}
                    <tr>
                        <td
                            className="border border-warm-950 px-1.5 py-1.5 text-right font-bold"
                            colSpan={Math.max(1, doc.columns.length - 1)}
                        >
                            {doc.total.label}
                        </td>
                        <td className="mm-data border border-warm-950 px-1.5 py-1.5 text-right text-[12px] font-bold whitespace-nowrap">
                            {formatMinor(doc.total.minor, doc.currency)}
                        </td>
                    </tr>
                </tfoot>
            </table>

            {doc.notes.length > 0 && (
                <div className="grid gap-1 text-[10.5px]">
                    {doc.notes.map((note) => (
                        <p className="m-0" key={note}>
                            {note}
                        </p>
                    ))}
                </div>
            )}

            {doc.signatures.length > 0 && (
                <div
                    className="grid gap-6 pt-6"
                    style={{ gridTemplateColumns: `repeat(${doc.signatures.length}, minmax(0, 1fr))` }}
                >
                    {doc.signatures.map((signature) => (
                        <div className="border-t border-warm-950 pt-1 text-[10.5px]" key={signature.label}>
                            {signature.label}
                            {signature.value && <span className="mm-data ml-1 font-semibold">{signature.value}</span>}
                        </div>
                    ))}
                </div>
            )}
        </article>
    );
}

function alignClass(align: 'left' | 'center' | 'right' | undefined) {
    if (align === 'right') return 'text-right';
    if (align === 'center') return 'text-center';
    return 'text-left';
}

function Cell({ cell, currency }: { cell: DocumentCell; currency: string }) {
    if (cell.kind === 'money')
        return <span className="mm-data whitespace-nowrap">{formatMinor(cell.minor, currency)}</span>;
    if (cell.kind === 'number') return <span className="mm-data">{cell.value}</span>;
    if (cell.kind === 'photo')
        return cell.url ? (
            // Foto do produto; a folha imprime sem otimização de imagem do Next.
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="" className="mx-auto h-12 w-12 object-contain" src={cell.url} />
        ) : null;
    return <span className="whitespace-pre-line">{cell.value}</span>;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="break-inside-avoid-page">
            <h2 className="m-0 mb-1 border-b border-warm-400 pb-1 text-[10.5px] font-bold tracking-[.04em] uppercase">
                {title}
            </h2>
            {children}
        </section>
    );
}

function Lines({ lines }: { lines: DocumentLine[] }) {
    return (
        <dl className="m-0 grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-0.5">
            {lines.map((line) => (
                <div className="contents" key={line.label}>
                    <dt className="text-warm-700">{line.label}</dt>
                    <dd className="m-0 whitespace-pre-line">{line.value || '—'}</dd>
                </div>
            ))}
        </dl>
    );
}
