import { Suspense } from 'react';
import { B2bReceiptPage } from './B2bReceiptPage';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <B2bReceiptPage />
        </Suspense>
    );
}
