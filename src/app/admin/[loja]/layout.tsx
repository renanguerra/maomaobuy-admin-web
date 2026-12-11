import type { ReactNode } from 'react';
import { StoreGate } from '@/components/admin/StoreContext';

/** Telas de loja: `/admin/<slug>/...` (fase 1 do multiloja). */
export default function StoreLayout({ children }: { children: ReactNode }) {
    return <StoreGate>{children}</StoreGate>;
}
