import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { StoreProvider } from '@/components/admin/StoreContext';

export default function AdminLayout({ children }: { children: ReactNode }) {
    return (
        <AuthGuard>
            <ConfirmProvider>
                <StoreProvider>
                    <AdminShell>{children}</AdminShell>
                </StoreProvider>
            </ConfirmProvider>
        </AuthGuard>
    );
}
