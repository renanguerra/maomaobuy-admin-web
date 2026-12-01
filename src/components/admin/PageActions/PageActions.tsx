'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LanguageProvider';

export interface PageAction {
    key: string;
    label: string;
    icon?: LucideIcon;
    /** `primary` é o próximo passo; `danger` encerra ou desfaz algo. */
    tone?: 'primary' | 'default' | 'danger';
    /** Fica à vista. Sem isto a ação vai para "Mais ações" (`primary` sempre aparece). */
    inline?: boolean;
    onClick?: () => void;
    href?: string;
    newTab?: boolean;
    loading?: boolean;
    disabled?: boolean;
    /** Por que está desabilitada. */
    hint?: string;
}

export interface PageActionsProps {
    /** Aceita `false`/`undefined` para o chamador escrever `condição && ação`. */
    actions: (PageAction | false | null | undefined)[];
}

/**
 * Área padrão de ações de uma tela: fica no cabeçalho, à direita, com o próximo
 * passo em destaque. O que é usado de vez em quando vai para "Mais ações", e o
 * que encerra ou desfaz fica no fim do menu, separado.
 */
export function PageActions({ actions }: PageActionsProps) {
    const { t } = useTranslation();
    const available = actions.filter((action): action is PageAction => Boolean(action));
    const primary = available.filter((action) => action.tone === 'primary');
    const inline = available.filter((action) => action.tone !== 'primary' && action.inline);
    const rest = available.filter((action) => action.tone !== 'primary' && !action.inline);
    // Um menu de um item só esconde sem ganhar espaço.
    const menu = rest.length > 1 ? rest : [];
    const visible = rest.length > 1 ? inline : [...inline, ...rest];

    if (available.length === 0) return null;

    return (
        <>
            {menu.length > 0 && <ActionMenu actions={menu} label={t('common.actions.moreActions')} />}
            {visible.map((action) => (
                <ActionButton action={action} key={action.key} />
            ))}
            {primary.map((action) => (
                <ActionButton action={action} key={action.key} />
            ))}
        </>
    );
}

function ActionButton({ action }: { action: PageAction }) {
    const Icon = action.icon;
    const variant = action.tone === 'primary' ? 'primary' : action.tone === 'danger' ? 'dangerGhost' : 'secondary';
    const icon = Icon && <Icon className="h-4 w-4" aria-hidden="true" />;
    // No celular o próximo passo abre a linha e ocupa a largura toda.
    const className = action.tone === 'primary' ? 'max-sm:order-first max-sm:w-full' : '';

    if (action.href) {
        return (
            <ButtonLink
                className={className}
                href={action.href}
                leadingIcon={icon}
                size="small"
                variant={variant}
                {...(action.newTab ? { target: '_blank', rel: 'noopener' } : {})}
            >
                {action.label}
            </ButtonLink>
        );
    }

    return (
        <Button
            className={className}
            disabled={action.disabled}
            leadingIcon={icon}
            loading={action.loading}
            onClick={action.onClick}
            size="small"
            title={action.hint}
            variant={variant}
        >
            {action.label}
        </Button>
    );
}

const ITEM_CLASSES =
    'flex w-full cursor-pointer items-center gap-2.5 rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-sm font-semibold no-underline transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-400 disabled:cursor-not-allowed disabled:opacity-50';
const ITEM_TONES = {
    default: 'text-ink hover:bg-warm-200 dark:text-night-text dark:hover:bg-night-brand',
    danger: 'text-origin-700 hover:bg-origin-50 dark:text-night-coral dark:hover:bg-night-coral-surface',
};

/** Distância mínima entre o menu e a borda da janela. */
const VIEWPORT_GAP = 8;

function ActionMenu({ actions, label }: { actions: PageAction[]; label: string }) {
    const [open, setOpen] = useState(false);
    // O menu vive num portal, com posição fixa na janela: um cartão com
    // `overflow-hidden` em volta do botão não o corta mais, de nenhum lado.
    const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const menuId = useId();

    const regular = actions.filter((action) => action.tone !== 'danger');
    const danger = actions.filter((action) => action.tone === 'danger');

    useEffect(() => {
        if (!open) return;
        function handlePointerDown(event: PointerEvent) {
            const target = event.target as Node;
            if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
        }
        // Preso à janela, o menu não acompanharia a rolagem: fecha.
        function handleMove(event: Event) {
            if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
            setOpen(false);
        }
        document.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('scroll', handleMove, true);
        window.addEventListener('resize', handleMove);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('scroll', handleMove, true);
            window.removeEventListener('resize', handleMove);
        };
    }, [open]);

    // Mede o menu de verdade antes de pintar: abre embaixo do botão,
    // alinhado à direita dele; sem espaço à esquerda, alinha à esquerda; sem
    // espaço embaixo, abre em cima. Sempre dentro da janela.
    useLayoutEffect(() => {
        if (!open || !containerRef.current || !menuRef.current) return;
        const button = containerRef.current.getBoundingClientRect();
        const menu = menuRef.current.getBoundingClientRect();
        const maxLeft = window.innerWidth - menu.width - VIEWPORT_GAP;
        const preferred = button.right - menu.width >= VIEWPORT_GAP ? button.right - menu.width : button.left;
        const left = Math.max(VIEWPORT_GAP, Math.min(preferred, maxLeft));
        const below = button.bottom + 6;
        const fitsBelow = below + menu.height <= window.innerHeight - VIEWPORT_GAP;
        const top = fitsBelow ? below : Math.max(VIEWPORT_GAP, button.top - 6 - menu.height);
        setPosition({ top, left });
    }, [open]);

    // O foco vai para o primeiro item só depois de o menu estar visível e no lugar.
    useEffect(() => {
        if (open && position) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    }, [open, position]);

    function toggle() {
        if (!open) setPosition(null);
        setOpen((value) => !value);
    }

    function close() {
        setOpen(false);
        containerRef.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (!open) return;
        if (event.key === 'Escape') {
            event.stopPropagation();
            close();
            return;
        }
        if (event.key === 'Tab') {
            setOpen(false);
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const items = Array.from(
            menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [],
        );
        if (items.length === 0) return;
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next =
            event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? items.length - 1
                  : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next].focus();
    }

    function renderItem(action: PageAction) {
        const Icon = action.icon;
        const className = `${ITEM_CLASSES} ${ITEM_TONES[action.tone === 'danger' ? 'danger' : 'default']}`;
        const content = (
            <>
                {Icon && <Icon className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />}
                {action.label}
            </>
        );

        return action.href ? (
            <Link
                className={className}
                href={action.href}
                key={action.key}
                onClick={() => setOpen(false)}
                role="menuitem"
                {...(action.newTab ? { target: '_blank', rel: 'noopener' } : {})}
            >
                {content}
            </Link>
        ) : (
            <button
                className={className}
                disabled={action.disabled || action.loading}
                key={action.key}
                onClick={() => {
                    // Devolve o foco ao botão antes de abrir o diálogo: ao
                    // fechar, o diálogo restaura o foco num elemento que existe.
                    close();
                    action.onClick?.();
                }}
                role="menuitem"
                title={action.hint}
                type="button"
            >
                {content}
            </button>
        );
    }

    return (
        <div className="relative" onKeyDown={handleKeyDown} ref={containerRef}>
            <Button
                aria-controls={open ? menuId : undefined}
                aria-expanded={open}
                aria-haspopup="menu"
                onClick={toggle}
                size="small"
                type="button"
                variant="secondary"
            >
                {label}
                <ChevronDown className={`h-4 w-4 shrink-0 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </Button>
            {open &&
                createPortal(
                    <div
                        className="fixed z-50 grid w-max max-w-[calc(100vw-1rem)] min-w-52 rounded-xl border border-line bg-surface p-1.5 shadow-lg dark:border-night-line dark:bg-night-raised"
                        id={menuId}
                        ref={menuRef}
                        role="menu"
                        // Os eventos do portal sobem pela árvore do React até o
                        // contêiner: o teclado continua tratado lá.
                        // Primeira medida invisível; a posição certa vem antes de pintar.
                        style={position ?? { top: 0, left: 0, visibility: 'hidden' }}
                    >
                        {regular.map(renderItem)}
                        {regular.length > 0 && danger.length > 0 && (
                            <hr className="mx-1 my-1.5 border-0 border-t border-line dark:border-night-line" />
                        )}
                        {danger.map(renderItem)}
                    </div>,
                    document.body,
                )}
        </div>
    );
}
