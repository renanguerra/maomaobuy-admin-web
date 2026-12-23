import type { CreatedPaymentLink } from '@/types/api';

export type BillingTarget = { orderId: string } | { packageId: string } | { extraChargeId: string };

// O mesmo formato que o cliente vê no site, qualquer que seja o idioma do painel.
const customerCny = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'CNY' });

/**
 * Mensagem pronta para o WhatsApp. Sempre em português, mesmo com o painel em
 * chinês: quem lê é o cliente.
 */
export function customerMessage(link: CreatedPaymentLink, subject: string): string {
    const until = new Date(link.expiresAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    return [
        `Oi, ${link.customerFirstName}! Aqui está o link para pagar ${subject}: ${customerCny.format(Number(link.amountMinor) / 100)}.`,
        link.url,
        `É só abrir, conferir e pagar no Pix. O link vale até ${until}.`,
    ].join('\n\n');
}
