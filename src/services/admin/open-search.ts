/** Evento que abre a busca geral (Ctrl+K) de fora da moldura, como o campo grande do Início. */
export const OPEN_SEARCH_EVENT = 'mm-admin:open-search';

export function openSearch() {
    window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}
