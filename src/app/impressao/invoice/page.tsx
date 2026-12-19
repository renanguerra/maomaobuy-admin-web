import { Suspense } from 'react';
import { InvoicePrintPage } from './InvoicePrintPage';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <InvoicePrintPage />
        </Suspense>
    );
}
