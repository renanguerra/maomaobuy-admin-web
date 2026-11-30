'use client';

import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Field } from '@/components/ui/Field';

export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
    /** Opções seguidas com o mesmo grupo saem juntas num `<optgroup>`. */
    group?: string;
}

function renderOption(option: SelectOption) {
    return (
        <option disabled={option.disabled} key={option.value} value={option.value}>
            {option.label}
        </option>
    );
}

/** Agrupa opções seguidas do mesmo `group`; as sem grupo ficam soltas. */
function renderOptions(options: readonly SelectOption[]) {
    const nodes: ReactNode[] = [];
    let index = 0;
    while (index < options.length) {
        const group = options[index].group;
        if (!group) {
            nodes.push(renderOption(options[index]));
            index += 1;
            continue;
        }
        const members: SelectOption[] = [];
        while (index < options.length && options[index].group === group) {
            members.push(options[index]);
            index += 1;
        }
        nodes.push(
            <optgroup key={`group:${group}:${index}`} label={group}>
                {members.map(renderOption)}
            </optgroup>,
        );
    }
    return nodes;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
    label: ReactNode;
    options: readonly SelectOption[];
    /** Primeira opção neutra (ex.: "Todos os status"). */
    placeholderOption?: string;
    hint?: ReactNode;
    error?: string;
    hideLabel?: boolean;
    fieldClassName?: string;
}

export function Select({
    id,
    label,
    options,
    placeholderOption,
    hint,
    error,
    hideLabel,
    className = '',
    fieldClassName = '',
    required,
    ...props
}: SelectProps) {
    const generatedId = useId();
    const selectId = id ?? generatedId;

    return (
        <Field
            className={fieldClassName}
            error={error}
            hideLabel={hideLabel}
            hint={hint}
            htmlFor={selectId}
            label={label}
            required={required}
        >
            <select
                className={['mm-field mm-select', className].filter(Boolean).join(' ')}
                id={selectId}
                required={required}
                aria-describedby={hint || error ? `${selectId}-support` : undefined}
                aria-invalid={error ? true : undefined}
                {...props}
            >
                {placeholderOption !== undefined && <option value="">{placeholderOption}</option>}
                {renderOptions(options)}
            </select>
        </Field>
    );
}
