import { redirect } from 'next/navigation';

/** A página Sale virou Destaques em 12/12/2026; o endereço antigo leva para lá. */
export default function SaleRoute() {
    redirect('/admin/destaques');
}
