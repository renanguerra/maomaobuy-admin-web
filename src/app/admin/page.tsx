import { redirect } from 'next/navigation';

// O `proxy.ts` já manda `/admin` para a última loja aberta; isto é só a rede
// de segurança quando o proxy não roda (build estático, teste).
export default function AdminRoot() {
    redirect('/admin/br');
}
