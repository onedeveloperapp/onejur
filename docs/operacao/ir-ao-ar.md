# Ir ao ar: a homologação, a produção e a lista de ir ou não ir

Para quem prepara a ida ao ar do OneJur (F9 do [plano](../PLANO.md), seção 8.1). O código de F9 já está no repositório; este roteiro diz o que cada conta precisa ter, em que ordem, e como conferir. Nenhum valor de segredo aparece aqui: só os nomes.

## O que já está pronto no código

- **A entrega** (`.github/workflows/pipeline.yml`, job `entregar`): migra a homologação (`scripts/db/migrate-hosted.mjs homologacao`), constrói o app uma vez pela CLI da Vercel, publica na homologação, entrega o trabalhador da homologação, roda as cinco jornadas lá, migra a produção (só acrescenta) e publica o mesmo build e o trabalhador na produção. Sem os segredos, o job avisa e não faz nada.
- **As cópias** (`ops.dump`, `ops.files_sync`, `ops.erasure_log`, `ops.restore_drill`, no serviço `copias` do VPS) e a tela `/admin/copias`. As agendas ficam desligadas até o serviço `copias` subir no ambiente.
- **Os alertas**:
  - o trabalhador confere a cada 10 minutos: fila atrasada, trabalho periódico parado, trabalho falhando, processo em silêncio, DJEN atrasado e gasto de IA acima do normal;
  - o serviço `copias` lê as métricas do banco a cada 10 minutos: swap, memória, conexões e espera no pooler;
  - a vigia da Vercel (`/api/vigia`, a cada 10 minutos) avisa o trabalhador em silêncio e o banco que não responde;
  - todos mandam e-mail ao operador, no máximo um por condição a cada hora.
- **A saúde no início do console** (`/admin`).
- **Os e-mails do login** em pt-BR: `infra/supabase/templates/`, aplicados por `node scripts/supabase-auth.mjs --apply --project <ref>`.
- **As jornadas**: `npm run test:e2e`, contra `E2E_BASE_URL`. A medição de tempo das telas fica em `npm run test:tempo` e a carga sintética em `scripts/medidas/carga.mjs`.
- **A avaliação da IA**: `npm run avaliar`, ou o job manual `avaliar`.
- **"Levar a carteira inteira"** em Configurações › Escritório.

## Contas, na ordem

1. **Supabase Pro** (dono): uma organização Pro com dois projetos em São Paulo, a produção no tamanho Small e a homologação no Micro. Em cada um:
   - as chaves novas (publicável e secreta);
   - o login de app pelo pooler;
   - o login do trabalhador (`scripts/db/papel-login.mjs`);
   - o login `postgres` só para o `copias`.
   O primeiro `entregar` cria o esquema pelas migrações. Depois, em cada projeto, rode `node scripts/supabase-auth.mjs --apply --project <ref>` com `SUPABASE_ACCESS_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM` e `APP_ORIGIN` daquele ambiente, que grava os modelos, o SMTP do Resend, o endereço do site e os retornos permitidos.
2. **Domínio e Resend** (D11): o domínio, o DNS, o subdomínio do remetente verificado no Resend. `EMAIL_FROM` no formato `OneJur <login@dominio>`.
3. **Vercel Pro** (dono): o projeto em `gru1`, sem ligação com o GitHub do lado da Vercel.
   - O Skew Protection ligado.
   - Um ambiente próprio `staging`, atrás da proteção da Vercel, com o desvio para automação: o segredo vira `VERCEL_AUTOMATION_BYPASS_SECRET` no GitHub.
   - O `vercel.json` do app já agenda a vigia a cada 10 minutos. A Vercel manda o `CRON_SECRET` sozinha quando ele existe no ambiente.
4. **O balde das cópias** (D46): um balde S3 em São Paulo que não seja da Cloudflare. Ele leva duas chaves de escrita e leitura para o `copias` e uma chave só de leitura para o console. As duas chaves `age`:
   - a de desastre, com o dono e fora de qualquer máquina;
   - a do ensaio, cuja metade privada fica só no `copias.env`.
5. **O VPS**: `node scripts/vps/preparar.mjs --env staging` e `--env prod`, com os passos `onejur`, `copias` e `navegador`, depois de preencher os arquivos de segredos de cada serviço. O `receber.sh` recusa a entrega quando um arquivo tem um nome que o serviço não pode ter.

## Enquanto o Vercel Pro não vem: o Hobby (2026-12-15)

O usuário escolheu começar no Hobby, sabendo que a Vercel trata como comercial o projeto de um desenvolvedor pago, até o
Pro. O que existe:

- **O projeto** `onejur` do time ONE, em `gru1`, Node 24, a raiz em `apps/web` com os arquivos de fora da raiz, e o
  comando de instalação `cd ../.. && npm ci --include=dev --ignore-scripts`, nas configurações do projeto e em nenhum
  `vercel.json` (uma instalação só de `apps/web` não acha o
  esbuild e o fflate da raiz e roda o husky sem ele).
- **Os endereços:** `dev.onejur.com.br`, o domínio da prévia, sobre o projeto Free de desenvolvimento com os dublês
  (`WHATSAPP_SIMULATOR`, `SIGNATURES_SIMULATOR`, `BILLING_FAKE`, `SITE_INDEX=off`); `onejur.com.br` na produção, com o
  site, sobre o mesmo banco até F9; `www` redireciona para `onejur.com.br`. Os dublês servem só um escritório com os
  simuladores ligados pelo operador no dossiê dele; um escritório real chega aos fornecedores e aos tribunais reais
  também no dev ([2026-12-16](../decisoes/2026-12-16-simuladores-pelo-operador.md)). Os escritórios que existiam em
  2026-12-16 ficaram com os simuladores ligados: o do piloto é desligado no console antes de testar.
- **O deploy:** pela CLI da Vercel, de uma cópia `git archive` de um commit já enviado, enquanto o GitHub Actions está
  bloqueado. Nessa cópia saem os `crons` do `apps/web/vercel.json`, porque o Hobby recusa um a cada 10 minutos: a
  vigia (`/api/vigia`) não roda, e os alertas do trabalhador e do `copias` seguem.
- **O domínio do dev não anda sozinho:** depois de um deploy pela CLI com `--environment=preview`, aponte o domínio para
  ele com `vercel alias set <endereço da prévia> dev.onejur.com.br` (ou `POST /v2/deployments/<id>/aliases`). A produção
  (`--prod`) passa a servir `onejur.com.br` sem esse passo.
- **A proteção de deploy da Vercel está desligada** (escolha do usuário, 2026-12-15): `dev.onejur.com.br` e as prévias
  `*.vercel.app` abrem sem o login da Vercel, e o dev responde `x-robots-tag: noindex` e um `robots.txt` que recusa tudo
  (`SITE_INDEX=off`). A área logada continua pedindo a entrada no OneJur.
- **O endereço do trabalhador de desenvolvimento** é `APP_ORIGIN=https://dev.onejur.com.br` desde 2026-12-15
  (`node scripts/vps/preparar.mjs --steps origem`, a partir de uma cópia limpa do `origin/main`). Um link que o
  trabalhador manda (o do cliente, os e-mails, a agenda) abre o app publicado, e não a cópia local de uma caminhada; a
  extensão que o dev serve chama `https://dev.onejur.com.br`.

**Do usuário:**

1. Feito em 2026-12-15: os registros de DNS de `onejur.com.br`, `www` e `dev` na Cloudflare, com o proxy da
   Cloudflare ligado; os três respondem em HTTPS, e `www` redireciona (308) para `onejur.com.br`.
2. No Supabase do desenvolvimento, em Authentication, URL Configuration: a Site URL `https://dev.onejur.com.br`, e nas
   Redirect URLs `https://dev.onejur.com.br/**`, `https://onejur.com.br/**`, `http://localhost:3201/**` e
   `http://localhost:3200/**`. Sem as duas de `localhost`, o link de cadastro, de recuperação ou de troca de e-mail de
   uma caminhada local cai em `dev.onejur.com.br`. Feito em 2026-12-15, as quatro conferidas pelo retorno do
   `/auth/v1/verify` com um código que não existe, que não envia e-mail. O app monta o
   retorno do login pela origem do próprio pedido (`requestOrigin`, em `identidade/auth.ts`), sempre para
   `/entrar/retorno`.
3. Confirmar o segundo fator da Vercel quando a CLI pedir.

Quando o Pro vier: os `crons` voltam com o `vercel.json` como está, o deploy volta ao job `entregar`, e esta seção
sai.

## Os segredos, por lugar (só os nomes)

**GitHub (repositório):**
- da entrega: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `STAGING_DATABASE_URL`, `PRODUCTION_DATABASE_URL`, `VPS_DEPLOY_KEY`, `VPS_KNOWN_HOSTS`, `VERCEL_AUTOMATION_BYPASS_SECRET` e a variável `STAGING_URL`;
- da avaliação: `ANTHROPIC_API_KEY`;
- do desenvolvimento: `DEV_DATABASE_URL`, `VPS_DEV_DEPLOY_KEY`.

**Vercel, em cada ambiente** (os do app):
- **Banco e Supabase:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`.
- **Endereço e cofres:** `APP_ORIGIN`, `VAULT_KEYS`, `COURT_LOGIN_PUBLIC_KEYS`.
- **E-mail e vigia:** `RESEND_API_KEY`, `EMAIL_FROM`, `ALERT_EMAIL_TO`, `CRON_SECRET`.
- **Formulários e WhatsApp:** `PUBLIC_FORMS_IP_SALT`, `META_APP_SECRET`, `META_VERIFY_TOKEN`.
- **Asaas:** `ASAAS_API_KEY`, `ASAAS_BASE_URL`, `ASAAS_WEBHOOK_TOKEN`.
- **Avisos no navegador:** `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`.
- **Google:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Armazenamento:** `STORAGE_S3_*`.
- **O link de download das cópias no console:** `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET`, `BACKUP_S3_READ_KEY_ID`, `BACKUP_S3_READ_SECRET`.
- **Só na produção:** `NEXT_PUBLIC_SITE_URL`.
- **Só na homologação:** `SITE_INDEX=off`, que tira o ambiente dos buscadores e faz o `robots.txt` recusar tudo.

Nenhum simulador (`WHATSAPP_SIMULATOR`, `CALENDAR_FAKE`, `PSC_FAKE`, `AI_FAKE_PROVIDER`) na produção. Na VPS, o
`infra/prod/compose.yml` põe `DEPLOY_ENV=prod` no trabalhador e no navegador: com ele, o código recusa todo simulador,
seja qual for o interruptor do escritório.

**VPS, em `/opt/onejur/<ambiente>/`:**

| Arquivo | Leva | Nunca leva |
|---|---|---|
| `worker.env` | o login do trabalhador, `SUPABASE_URL`, `STORAGE_S3_*`, `VAULT_KEYS`, as chaves de IA, `APP_ORIGIN`, os pares VAPID, `RESEND_API_KEY`, `EMAIL_FROM`, `ALERT_EMAIL_TO` | `COURT_LOGIN_KEYS`, `SUPABASE_SECRET_KEY`, `DUMP_DATABASE_URL`, `BACKUP_DRILL_IDENTITY` |
| `navegador.env` | `COURT_LOGIN_KEYS` e o que ele copia do `worker.env` | `VAULT_KEYS`, `SUPABASE_SECRET_KEY`, `DUMP_DATABASE_URL`, `BACKUP_DRILL_IDENTITY` |
| `copias.env` | `DUMP_DATABASE_URL` (o `postgres`), `BACKUP_*`, `BACKUP_PUBLIC_KEYS` (duas chaves `age1…`), `BACKUP_DRILL_IDENTITY`, `SUPABASE_SECRET_KEY` (as métricas) e o que copia do `worker.env` | `VAULT_KEYS`, `COURT_LOGIN_KEYS`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` |

## Conferir na homologação, antes da produção

- [ ] As cinco jornadas verdes no `entregar`.
- [ ] Os orçamentos de JavaScript e de viagens no host de verdade.
- [ ] Um ensaio de restauração passado: em `/admin/copias`, "Fazer uma cópia agora", e depois o ensaio, que dá o resultado e o relatório.
- [ ] Um alerta de cada lugar recebido:
  - do trabalhador: pare o serviço `navegador` por 20 minutos;
  - da vigia: pare o `worker` por 20 minutos.
- [ ] Um alerta de falha do app: chame `/api/vigia?ensaio=falha` cinco vezes em 15 minutos, com `Authorization: Bearer <CRON_SECRET>`.
- [ ] Um webhook de fornecedor e uma jornada passando pela proteção da Vercel.
- [ ] Uma entrega que falha de propósito não promove nada.
- [ ] Nada salvo de uma carteira que não pôde ser lida inteira.
- [ ] A avaliação da IA com a chave de produção, sob teto (`avaliar`). Só fica em vigor uma versão unida que passou.

## A lista de ir ou não ir (plano, seção 8.1)

Do dono:
- [ ] Supabase Pro e Vercel Pro.
- [ ] Os textos legais com a empresa (D9), publicados como versão 1.
- [ ] O caminho do WhatsApp do primeiro escritório e a D55.
- [ ] As obrigações de operador de dados (D56).
- [ ] Faixas e preços com a cota de IA, ou cortesia ao primeiro escritório (D7).
- [ ] O webhook do Asaas de produção recebido.
- [ ] O balde e a sua chave (D46).
- [ ] O curador (D23).
- [ ] O primeiro escritório (D54).

Da gestão do projeto:
- [ ] O domínio, o DNS e o remetente.
- [ ] Os e-mails do login saindo do domínio.
- [ ] Duas contas de operador com fator (D4: uma por enquanto).
- [ ] Os calendários forenses do ano corrente e do seguinte dos tribunais do primeiro escritório.
- [ ] Uma leitura real do DJEN pela produção.
- [ ] A assinatura do cliente conferida no fornecedor real.
- [ ] A extensão na Chrome Web Store (D33), se alguém escolher a forma 2.
- [ ] O PSC real, se o tribunal pede o arquivo assinado.
- [ ] Uma sessão com um advogado no sistema do tribunal antes do primeiro protocolo pelo navegador do OneJur ou pela extensão.

## Entrega de emergência

Quando o `entregar` não pode rodar e uma correção não espera, quem entrega:
1. roda `node scripts/db/migrate-hosted.mjs producao` com `PRODUCTION_DATABASE_URL`, nomeando o commit em `GITHUB_SHA`;
2. roda `npx vercel@69.2.0 build --prod` e `deploy --prebuilt --prod` com o token;
3. entrega o trabalhador pelo `receber.sh prod`.

Registre o commit e o motivo no `docs/HISTORICO.md`. Mais de duas entregas de emergência numa semana pedem encurtar a CI antes de qualquer outra coisa.
