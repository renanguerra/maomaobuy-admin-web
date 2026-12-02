import { Suspense } from 'react';
import { CarrierLabelPage } from './CarrierLabelPage';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <CarrierLabelPage />
        </Suspense>
    );
}
