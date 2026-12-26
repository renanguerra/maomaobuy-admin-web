/** Colunas da planilha que são do item; as outras viram informação da fonte (`product.*`, `release.*`). */
const ITEM_COLUMNS = new Set([
    'sourceUrl',
    'sourcePublisher',
    'capturedAt',
    'sourcePublishedAt',
    'market',
    'language',
    'originalTitle',
    'summaryPt',
]);
const EVIDENCE_SUFFIX = '.evidence';

/** CSV com aspas, vírgula ou ponto e vírgula (o Excel em português usa o segundo). */
export function parseCsv(text: string): string[][] {
    const input = text.replace(/^\uFEFF/, '');
    const firstLine = input.split(/\r?\n/, 1)[0];
    const separator = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < input.length; i += 1) {
        const char = input[i];
        if (quoted) {
            if (char === '"' && input[i + 1] === '"') {
                cell += '"';
                i += 1;
            } else if (char === '"') quoted = false;
            else cell += char;
        } else if (char === '"' && cell === '') quoted = true;
        else if (char === separator || char === '\n') {
            row.push(cell.replace(/\r$/, ''));
            cell = '';
            if (char === '\n') {
                rows.push(row);
                row = [];
            }
        } else cell += char;
    }
    if (cell || row.length > 0) rows.push([...row, cell]);
    return rows.filter((cells) => cells.some((value) => value.trim()));
}

/** Uma linha por novidade, no mesmo formato do JSON. Nulo sem cabeçalho ou sem linha. */
export function hubFileFromCsv(text: string, runKey: string): object | null {
    const [header, ...rows] = parseCsv(text);
    if (!header || rows.length === 0) return null;
    const columns = header.map((name) => name.trim());
    return {
        schemaVersion: 1,
        runKey,
        observations: rows.map((cells) => {
            const values = new Map(columns.map((name, index) => [name, cells[index]?.trim() ?? '']));
            const item: Record<string, unknown> = {};
            const claims: { field: string; value: string; evidence?: string }[] = [];
            for (const [name, value] of values) {
                if (!name || !value || name.endsWith(EVIDENCE_SUFFIX)) continue;
                if (ITEM_COLUMNS.has(name)) item[name] = value;
                else {
                    const evidence = values.get(`${name}${EVIDENCE_SUFFIX}`);
                    claims.push({ field: name, value, ...(evidence ? { evidence } : {}) });
                }
            }
            return { ...item, claims };
        }),
    };
}
