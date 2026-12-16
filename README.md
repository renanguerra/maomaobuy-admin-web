# Painel MaoMaoBuy (maomaobuy-web-admin)

Painel da equipe, em Next.js 16. Fala só com a **API admin** do backend
(`maomaobuy-backend/apps/admin`), sempre pelo próprio servidor: o navegador
chama `/api/*` aqui, e o route handler repassa para `/v1/*` da API com o
bearer de servidor e a sessão do admin.

```text
navegador ──► painel /api/* ──► API admin /v1/*
              cookie admin_session_token (httpOnly)
                                Authorization: Bearer ADMIN_AUTH_TOKEN
                                x-admin-session-token, x-admin-store
```

Convenções do painel: [`CLAUDE.md`](CLAUDE.md) e [`AGENTS.md`](AGENTS.md).
B2B e multiloja: [`docs/b2b-multiloja.md`](docs/b2b-multiloja.md).

## Rodar local

1. API admin do backend no ar em `http://localhost:3002` (ver o README do
   backend), com **banco local**.
2. `cp .env.example .env.local` e preencha `ADMIN_AUTH_TOKEN` com o mesmo valor
   do `.env.admin.dev` do backend.
3. `npm ci && npm run dev` → `http://localhost:3003`.

Não aponte o painel local para uma API ligada ao banco de produção para
testar.

## Variáveis

Todas estão comentadas em [`.env.example`](.env.example):

| Variável              | Obrigatória                          | Para quê                                                              |
| --------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| `ADMIN_API_URL`       | não (padrão `http://localhost:3002`) | Endereço da API admin visto pelo servidor do painel                   |
| `APP_ORIGIN`          | sim em produção                      | Origem exata do painel; a checagem de origem do proxy compara com ela |
| `ADMIN_AUTH_TOKEN`    | sim                                  | Bearer de servidor, igual ao da API admin                             |
| `ADMIN_COOKIE_SECURE` | não                                  | `false` só na rede local em HTTP; ausente na nuvem                    |

Nenhuma variável `NEXT_PUBLIC_*`: nada de configuração vai para o navegador.

## Segurança

- Toda chamada a `/api/*` passa pela checagem de origem
  (`src/server/same-origin.ts`) e exige o cookie de sessão; login e logout
  também conferem a origem.
- `src/proxy.ts` manda CSP (`frame-ancestors 'none'`), `X-Frame-Options`,
  `nosniff`, `Referrer-Policy`, `Permissions-Policy` e `X-Robots-Tag`; o
  layout tem `robots: noindex` e `public/robots.txt` bloqueia tudo.
- HSTS e `upgrade-insecure-requests` ficam de fora enquanto existir a
  instalação da rede local em HTTP: na nuvem, ligue HSTS na borda.
- As páginas conferem o login no navegador (`AuthGuard`); os dados só saem com
  sessão válida na API.

## Build e checagens

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Onde roda

- **Hoje:** Docker num notebook da rede local, junto com a API admin —
  `maomaobuy-backend/deploy/admin-lan/`. Imagem `standalone` deste
  `Dockerfile`; segredos só em runtime.
- **Nuvem:** riscos, variáveis e checklist em
  `maomaobuy-backend/docs/deploy-painel-nuvem.md`. Resumo: controle de acesso
  na borda antes de abrir, API admin sem domínio público (rede privada),
  `APP_ORIGIN` com o domínio, `ADMIN_AUTH_TOKEN` novo e `ADMIN_COOKIE_SECURE`
  ausente.
