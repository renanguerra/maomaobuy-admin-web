import { useEffect, useState } from 'react';
import { useTranslation } from '@/i18n/LanguageProvider';
import { api } from '@/services/api';
import type { ActionDialogField } from '@/components/admin/ActionDialog';
import type { SelectOption } from '@/components/ui/Select';
import type { AdminPackage } from '@/types/api';
import type { DispatchLine, DispatchOptions } from '@/types/shipping-table';

/**
 * Linhas completas para cotar e despachar (`GET /shipping-table/dispatch-options`).
 * Só busca com `enabled`. Falhou, mudar `enabled` tenta de novo.
 */
export function useDispatchLines(enabled: boolean) {
    const [lines, setLines] = useState<DispatchLine[]>();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!enabled) return;
        let current = true;
        api<DispatchOptions>('/shipping-table/dispatch-options')
            .then((loaded) => {
                if (!current) return;
                setLines(loaded.lines);
                setFailed(false);
            })
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, [enabled]);

    return { lines, failed };
}

/** "Econômico · Westlink · entrega Correios": o que escolher a linha define. */
export function lineSummary(line: DispatchLine, deliveredBy: (carrier: string) => string): string {
    return [line.modalityName, line.carrierName, deliveredBy(line.deliveryCarrier)].join(' · ');
}

/**
 * Opções do seletor de linha (30/11/2026): agrupadas pela modalidade, com a
 * transportadora no rótulo. Só linhas ativas do país do pacote; a linha que
 * o pacote já usa continua na lista mesmo desativada.
 */
export function lineOptions(
    lines: readonly DispatchLine[],
    pkg: Pick<AdminPackage, 'freightRateLineId' | 'destination'>,
    inactiveLabel: (label: string) => string,
): SelectOption[] {
    const country = pkg.destination?.countryCode || 'BR';
    return lines
        .filter((line) => line.id === pkg.freightRateLineId || (line.isActive && line.destinationCountry === country))
        .map((line) => {
            const label = `${line.code} · ${line.name} · ${line.carrierName}`;
            return {
                value: line.id,
                label: line.isActive ? label : inactiveLabel(label),
                group: line.modalityName,
            };
        });
}

/**
 * Campos de linha para `ActionDialog` e para a cotação. Escolher a linha é
 * escolher modalidade, transportadora e quem entrega: não há campo para cada.
 */
export function useDispatchFields(enabled: boolean) {
    const { t } = useTranslation();
    const { lines, failed } = useDispatchLines(enabled);

    function lineField(
        pkg: AdminPackage,
        {
            optional = false,
            preferredLineId,
            hint,
        }: { optional?: boolean; preferredLineId?: string; hint?: string } = {},
    ): ActionDialogField {
        const options = lineOptions(lines ?? [], pkg, (label) =>
            t('packages.detail.dialogs.shipment.rateLineInactive', { label }),
        );
        return {
            name: 'freightRateLineId',
            kind: 'select',
            label: t('packages.detail.dialogs.shipment.rateLine'),
            hint: failed
                ? t('packages.detail.dialogs.shipment.rateLineError')
                : lines && options.length === 0
                  ? t('packages.detail.dialogs.shipment.rateLineEmpty')
                  : (hint ?? t('packages.detail.dialogs.shipment.rateLineHint')),
            placeholder:
                !lines && !failed ? t('common.loading') : t('packages.detail.dialogs.shipment.rateLinePlaceholder'),
            defaultValue: preferredLineId ?? pkg.freightRateLineId ?? '',
            optional,
            wide: true,
            options,
        };
    }

    /** Linha da cotação pela API da Westlink: o código do canal na transportadora com essa API. */
    function westlinkLineId(channelCode: string | undefined): string | undefined {
        if (!channelCode) return undefined;
        return lines?.find((line) => line.integration === 'WESTLINK' && line.code === channelCode)?.id;
    }

    return { lines, failed, lineField, westlinkLineId };
}
