import type { InvoiceDocument } from './commercial-invoice';

/**
 * Passa o invoice montado no diálogo para a folha de impressão
 * (`/impressao/invoice`), que abre em outra aba. Vai pelo `localStorage`
 * porque o diálogo tem o que a equipe editou; a folha lê e apaga na hora
 * (dado do destinatário não fica guardado).
 */
const PREFIX = 'maomaobuy.invoice.print.';

export interface PrintHandoff {
    doc: InvoiceDocument;
    /** Vira o nome do arquivo ao salvar em PDF. */
    fileTitle: string;
    /** Volta para a tela de onde veio. */
    backHref: string;
}

export function storePrintHandoff(handoff: PrintHandoff): string {
    const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(handoff));
    return key;
}

/** Lido nesta aba: o efeito roda duas vezes em desenvolvimento. */
const taken = new Map<string, PrintHandoff | null>();

export function takePrintHandoff(key: string): PrintHandoff | null {
    if (taken.has(key)) return taken.get(key) ?? null;
    try {
        const raw = window.localStorage.getItem(`${PREFIX}${key}`);
        window.localStorage.removeItem(`${PREFIX}${key}`);
        const handoff = raw ? (JSON.parse(raw) as PrintHandoff) : null;
        taken.set(key, handoff);
        return handoff;
    } catch {
        return null;
    }
}
