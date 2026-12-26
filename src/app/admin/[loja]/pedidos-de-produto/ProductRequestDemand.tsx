'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { SectionCard } from '@/components/admin/SectionCard';
import { useAdminStore } from '@/components/admin/StoreContext';
import { useTranslation } from '@/i18n/LanguageProvider';
import { storeHref } from '@/services/admin/store-paths';
import { api } from '@/services/api';
import type { AdminProductRequestDemand } from '@/types/api';

/** O que mais pedem no catálogo do Hub, para decidir o que buscar na China. */
export function ProductRequestDemand() {
    const { t } = useTranslation();
    const { current } = useAdminStore();
    const [rows, setRows] = useState<AdminProductRequestDemand[]>([]);

    useEffect(() => {
        // É apoio à fila: se falhar, a lista de encomendas segue sem ele.
        api<AdminProductRequestDemand[]>('/product-requests/demand')
            .then(setRows)
            .catch(() => undefined);
    }, []);

    if (rows.length === 0) return null;
    const columns: DataTableColumn<AdminProductRequestDemand>[] = [
        {
            key: 'title',
            header: t('productRequests.demand.product'),
            cell: (row) => (
                <Link
                    className="font-semibold text-ink no-underline hover:underline dark:text-night-text"
                    href={storeHref(current?.slug ?? null, `/admin/hub/${row.id}`)}
                >
                    {row.title}
                </Link>
            ),
        },
        {
            key: 'customers',
            header: t('productRequests.demand.customers'),
            numeric: true,
            cell: (row) => row.customers,
        },
        { key: 'units', header: t('productRequests.demand.units'), numeric: true, cell: (row) => row.units },
        { key: 'open', header: t('productRequests.demand.open'), numeric: true, cell: (row) => row.open },
    ];
    return (
        <SectionCard
            description={t('productRequests.demand.description')}
            flush
            title={t('productRequests.demand.title')}
        >
            <DataTable
                caption={t('productRequests.demand.title')}
                columns={columns}
                rowKey={(row) => row.id}
                rows={rows}
                empty={null}
                loadingLabel={t('productRequests.loading')}
            />
        </SectionCard>
    );
}
