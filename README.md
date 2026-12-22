# Give Me Time

Organizador pessoal de tarefas: caixa de notas, agenda e encaixe de tarefas flexíveis nos intervalos livres, com acesso para IA por MCP.

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `packages/core` | Regras do domínio: validação, intervalos livres, sugestão, XP e sequência |
| `apps/web` | Next.js: telas, API, banco SQLite (Drizzle), login Google e servidor MCP |

## Rodar

```bash
npm install
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

Abra http://localhost:3000. O banco é criado em `apps/web/data/` no primeiro acesso.

Outros comandos: `npm test`, `npm run typecheck`, `npm run build`. Depois de mudar `schema.ts`, rode `npm run db:generate -w apps/web`.

## Login com Google

1. No Google Cloud Console, crie um cliente OAuth do tipo "Aplicativo da Web".
2. URI de redirecionamento: `http://localhost:3000/api/auth/callback/google`.
3. Preencha as variáveis do Google no `.env.local`, informe seu e-mail em `ALLOWED_EMAILS` e remova `AUTH_DISABLED`.

## Deploy no Dokploy

Crie um serviço **Compose** apontando para este repositório (arquivo `docker-compose.yml`). Na aba **Domains**, ligue o domínio ao serviço `web`, porta `3000`, com HTTPS.

Variáveis na aba **Environment**:

```
AUTH_URL=https://seu-dominio
AUTH_SECRET=            # openssl rand -base64 33
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
ALLOWED_EMAILS=voce@gmail.com
APP_TIMEZONE=America/Sao_Paulo
```

No cliente OAuth do Google, adicione o URI `https://seu-dominio/api/auth/callback/google`.

O banco e as imagens ficam no volume `data`. Faça backup dele.

## Conectar uma IA (MCP)

Em **Conectar IA**, crie um token e rode o comando mostrado (Claude Code). O endpoint é `/api/mcp`, autenticado com `Authorization: Bearer <token>`.

O claude.ai e o ChatGPT na web exigem um endereço público e, em geral, OAuth. Isso ainda não foi implementado.

## Ainda não feito

Tarefas recorrentes, Google Agenda, e-mail, conquistas, metas semanais, prévia rica de links, arrastar em telas de toque e OAuth para o MCP.
