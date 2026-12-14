import { redirect } from 'next/navigation';

/** A página Sale virou Destaques em 12/12/2026; o endereço antigo leva para a da mesma loja. */
export default async function SaleRoute({ params }: { params: Promise<{ loja: string }> }) {
    const { loja } = await params;
    redirect(`/admin/${encodeURIComponent(loja)}/destaques`);
}
