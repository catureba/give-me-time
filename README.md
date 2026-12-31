# Give Me Time

Organizador pessoal de tarefas: caixa de notas, agenda e encaixe de tarefas flexíveis nos intervalos livres, pessoas e círculos sociais, sincronização com o Google Agenda e acesso para IA por MCP.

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

## Pessoas e círculos

Em **Pessoas** ficam nome, foto de perfil (recortada em 1000x1000), outras fotos (escolhendo, colando ou arrastando; reduzidas para até 1600 px em WebP), e-mails, telefones, aniversário, cidade, anotações, círculos (com os lugares onde se encontram) e relações. Os aniversários aparecem na agenda direto do cadastro, sem virar tarefa. Quem nasceu em 29/02 aparece em 28/02 nos anos comuns.

Pela IA dá para organizar em lote: importar uma lista (com prévia e aviso de duplicados), colocar várias pessoas num círculo, ver quem está sem círculo, responder pares que provavelmente se conhecem e juntar cadastros repetidos. Estar no mesmo círculo só gera a sugestão; a relação é gravada quando você confirma.

Na tela **Pessoas**, o botão **Conectar** abre o jogo: "Se conhecem?" pergunta um par por vez e "Quem é daqui?" coloca várias pessoas num círculo. A meta é de 10 respostas por dia, e cada uma vale 2 XP.

Toda conexão de IA nova já vem com acesso a essas informações. Para tirar, desmarque **Acessar pessoas e círculos** na conexão dela, em **Conectar IA**.

## Google Agenda

Usa o mesmo cliente OAuth do login:

1. Ative a **Google Calendar API** no Google Cloud Console.
2. Adicione o URI de redirecionamento `https://seu-dominio/api/google/callback` (local: `http://localhost:3000/api/google/callback`).
3. Publique a tela de consentimento. Em "Teste", o Google encerra o acesso a cada 7 dias.
4. No app, abra **Google Agenda**, conecte e escolha a agenda e o sentido: Google → app, app → Google ou os dois.

O servidor sincroniza a cada 5 minutos e há o botão **Sincronizar agora**. Limites:

- A primeira leitura traz eventos de hoje em diante; o envio inclui tarefas de até 30 dias atrás.
- Tarefas sem data não são enviadas.
- Evento que passa da meia-noite aparece no app cortado às 24:00; o horário no Google só muda se você mudar o horário no app.
- Repetições que o app não representa são ignoradas e listadas na tela.
- Se o mesmo item mudar nos dois lados, vence a mudança mais recente.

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

## Calendário e organização

- **Datas:** com horário, dia inteiro, vários dias ou sem data.
- **Repetição:** diária, semanal (dias escolhidos), mensal (dias do mês ou "2ª terça") e anual, com intervalo e fim em uma data ou após N vezes. Cada dia pode ser editado ou excluído sozinho, "este e os próximos" ou todos.
- **Visões:** dia, semana, mês, programação, caixa (notas), quadro, tabela e lixeira.
- **Organização:** projetos, etiquetas, cores, fixar, lista de verificação, subtarefas, dependências, busca e arquivo.

Ainda não há: lembrete com o app fechado, convidados, evento com horário que passa da meia-noite, fuso por evento, campos personalizados e páginas aninhadas.

## Dieta

Aba com diário por refeição, peso diário, metas (calculadora, histórico e aderência), evolução, receitas e cadastro de alimentos. O app não conhece nutrição: guarda os valores por 100 g/ml que forem informados e faz as contas. Pelo MCP, a IA busca o alimento, usa o cadastro existente ou cria um novo, e registra o consumo (`buscar_alimentos`, `registrar_consumo`, `salvar_receita`, `resumo_do_dia`, `historico_dieta`, `ver_metas`, `calcular_metas`, `definir_metas`, `excluir_mudanca_de_meta`, `registrar_peso`, `historico_peso`).

## CI/CD e troca sem downtime

1. Todo push e PR roda testes, tipos, lint, build e um teste do container (`.github/workflows/ci.yml`).
2. Na `main`, se tudo passar, o GitHub Actions avança a branch `production`. O Dokploy publica essa branch.
3. O Swarm sobe o container novo ao lado do antigo (`start-first`) e só troca quando `/api/health` responde. Se falhar, mantém o antigo (`rollback`).

No Dokploy: branch `production` com Autodeploy, volume `give-me-time-data` em `/app/apps/web/data` e, em Swarm Settings, `Update Config` com `Order: start-first` e `FailureAction: rollback`.

Como as duas versões dividem o banco durante a troca, uma migração não pode remover nem renomear o que a versão anterior usa.

## Conectar uma IA (MCP)

O endereço é `https://seu-dominio/api/mcp`. A IA conectada lista, busca, cria, edita, inicia, conclui, arquiva e exclui tarefas, vê e anexa imagens, consulta agenda, histórico e progresso, cuida da dieta e da sincronização com o Google Agenda. Também cadastra, relaciona e consulta pessoas, círculos e aniversariantes. Ela não gerencia tokens nem conexões. A IA abre uma página do app, você entra com Google e clica em **Permitir**. O passo a passo para Claude, ChatGPT e Claude Code está em **Conectar IA**, dentro do app, onde também dá para revogar cada conexão.

Só são aceitos como retorno o claude.ai, o claude.com, o chatgpt.com e programas no próprio computador (`localhost`). Para programas sem navegador existe o token manual.

## Ainda não feito

E-mail, importação de contatos, conquistas, metas semanais, prévia rica de links e arrastar em telas de toque.
