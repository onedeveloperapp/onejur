# Onejuri · Medidas de F0

As medidas que decidem o desenho, cada uma com a decisão que tomou (`docs/PLANO.md`, seção 13.1). As duas primeiras foram tomadas antes de F0 começar.

## Tomadas em 2026-12-08, antes de F0

- **LISTEN pelo pooler de sessão do Supabase funciona.** Desta máquina até o projeto antigo (us-east-1), pela porta 5432 do pooler: a escuta recebeu os 5 avisos de 5, de 315 a 467 ms entre o aviso e a chegada, com 154 a 157 ms de ida e volta de um `select 1`. Com o banco em São Paulo e o trabalhador em Campinas, a distância cai; a medida se repete do VPS contra o projeto novo na F0.
- **TypeScript 7 nativo confere os tipos do tamanho do ONE em 35 s.** O `tsc` 7.0.2 rodou sobre o `apps/web` do ONE antigo (8.365 arquivos, 1,07 milhão de linhas com as dependências) em 35,1 s (leitura 8,4 s, conferência 25,4 s), com 3,2 GB; no CI antigo, o TypeScript 5.8 levava 13 min 41 s. Deu 5 erros, todos de tipos mais rigorosos: `Uint8Array<ArrayBufferLike>` onde se pede `BufferSource` ou `BlobPart` (3) e importação de CSS sem declaração (2, TS2882). O pacote do 7 traz só o binário `tsc`, sem a API em JavaScript: o Next 16 e o typescript-eslint ficam no TypeScript 6.0.3, e a conferência de tipos (local e no CI) roda no 7.

## Tomadas em 2026-12-09, contra o projeto Free em São Paulo

Desta máquina, pela internet de casa (a ida e volta de um `select 1` varia de 22 a 43 ms na mediana, com p95 perto de 300 ms). Os scripts ficam em `scripts/medidas/` e se repetem em F9 contra a homologação.

- **Medida 1, o algoritmo do token (parcial).** As chaves públicas do projeto (`/auth/v1/.well-known/jwks.json`) são ES256 (EC), e as chaves de API são do tipo novo (`sb_publishable_`, `sb_secret_`). Decisão: o interceptador confere o token localmente, com `jose`, contra essas chaves. Falta conferir um token de verdade quando houver uma entrada com sessão.
- **Medida 3, o `LISTEN` pelo pooler em modo sessão (parcial).** Em duas rodadas de 20 avisos, todos chegaram. A mediana do aviso à chegada ficou entre 47 e 139 ms, e o máximo entre 226 ms e 1,8 s (uma ponta na primeira rodada). O `application_name` dado na conexão não passa pelo pooler (0 de 2 conexões no `pg_stat_activity`), mas um `set application_name` logo depois de conectar aparece (1 de 1). Decisão: o trabalhador acorda pelo `LISTEN` no modo sessão, e cada processo diz o seu nome com `set application_name` depois de conectar. Falta a mesma medida a partir do contêiner do VPS de Campinas.
- **Medida 9, a transação por requisição pelo pooler em modo transação (parcial).** Com `prepare: false`, pool de 5, 30 transações sozinhas e 10 ao mesmo tempo, em três formas:
  - cada ajuste numa instrução própria (as claims e os prazos, `set local role`, a leitura), cinco idas e voltas: mediana de 124 a 310 ms;
  - o papel, as claims e os prazos num só `select set_config(...)`, quatro idas e voltas: 115 a 256 ms;
  - esse ajuste e a primeira leitura num pipeline dentro da transação, três idas e voltas: 84 a 88 ms, p95 perto de 110 ms, e as dez ao mesmo tempo terminando em 174 a 217 ms.

  Decisão: o módulo `db` abre a transação, manda num pipeline o ajuste (o papel, as claims, `statement_timeout` e `lock_timeout` por `set_config`), `api.my_viewer()` e as leituras da página, e fecha. São três idas e voltas por página, que a partir de `gru1`, ao lado do banco, devem custar poucos milissegundos. O pool começa com 5 conexões por instância e é revisto em F9, com a medida feita de lá.

## Tomadas em 2026-12-09, com uma sessão de verdade e na CI

`scripts/medidas/sessao.mjs` cria uma conta inventada já confirmada pela API de administração (sem e-mail), entra com ela, mede, sai, bane e apaga a conta. Ele não imprime token, senha nem chave.

- **Medida 1, o token e a conferência local (fechada).** O token é ES256, a chave é achada pelo `kid` nas chaves públicas do projeto, a vida é de 60 minutos, e as claims trazem `aal` e `session_id`. A assinatura conferida localmente pela WebCrypto do Node leva 160 µs, sem rede, e um conteúdo mudado é recusado. Decisão: o interceptador confere o token assim, contra as chaves públicas guardadas como configuração, e só vai ao servidor de login no vencimento.
- **Medida 2, a sessão encerrada ou banida (fechada).** Com a sessão viva, `api.my_viewer()` respondeu `no_firm` (a conta inventada não tem escritório). Depois da saída, com o mesmo token ainda válido, respondeu `session_ended`. Numa sessão nova voltou a `no_firm`, e depois de um banimento, com o mesmo token, `session_ended`. As funções definidoras do `postgres` leem `auth.sessions` e `auth.users` no Supabase. Decisão: a conferência da sessão fica em `my_viewer`, e a volta (token de 10 minutos) não é necessária.
- **Medida 11, o pgTAP no runner da CI (parcial).** No runner de 2 núcleos, o banco modelo sai em 0,2 s, as duas cópias em 282 ms e as 47 asserções em 0,3 s. O job `banco` inteiro leva 30 s e o `checar` 19 s. O hash do modelo é o mesmo desta máquina, então as somas batem aqui e na CI. Falta o `next build`, quando o app existir.

## Tomadas em 2026-12-09, do VPS de Campinas

- **Medida 3, o `LISTEN` a partir do contêiner do trabalhador (fechada).** Com o trabalhador de desenvolvimento rodando no VPS (`/opt/onejuri/dev`, imagem `node:24.14.1-alpine`) contra o projeto Free em São Paulo, `scripts/medidas/despertar.mjs` enfileirou dez trabalhos daqui. Pelo relógio do próprio banco, do `now()` do enfileiramento ao `started_at` da execução, a espera foi de 34 ms na mediana e 91 ms no p95, todos reservados. Decisão: o despertar pelo `LISTEN` no modo sessão fica; a volta (uma pergunta a cada 2 s) não é necessária.
- **Medida 4, o papel de login do trabalhador (fechada).** `scripts/db/papel-login.mjs` criou `worker_login` no projeto Free: login, `inherit`, sem `BYPASSRLS`, dono de nada, membro de `app_worker`, com a senha enviada só como verificador SCRAM-SHA-256 calculado aqui. Pelo pooler, nos dois modos, ele entra como `worker_login`, toma a trava consultiva e chama `worker.next_due`. Depois de girar a senha, o pooler recusou a primeira tentativa (28P01) e aceitou a segunda, cinco segundos depois. Decisão: o trabalhador entra pelo próprio papel, nunca pelo `postgres` nem pela chave secreta. O `pg_dump` com o `postgres` fica só no serviço `copias`.

## Tomadas em 2026-12-09, com o app

- **Medida 13, o papel de login do app (fechada).** `scripts/db/papel-login.mjs --role app_login --member authenticated,operator,app_server --noinherit` criou o papel no projeto Free, com a senha só como verificador SCRAM, e gravou `APP_DATABASE_URL` direto no `apps/web/.env.local`. Pelo pooler em modo transação, o `app_login` não tem uso de nenhum esquema do Onejuri sem papel, e `set_config('role', 'authenticated', true)` funciona. O Supabase aceitou dar `authenticated` a um papel novo. Decisão: o app entra pelo próprio papel, nunca pelo `postgres`; sem o papel dito na transação, ele não lê nada.
- **O caminho de uma requisição de ponta a ponta** (`scripts/medidas/caminho.mjs`, contra um `next start` local e o projeto Free). Sem sessão, `/inicio` responde 307 para `/entrar`. Com a sessão no cookie do `@supabase/ssr`, responde 200, e `my_viewer` lê pelo `app_login` com as claims conferidas. Seis pedidos daqui deram 305 ms na mediana e 1,36 s no primeiro, que busca as chaves públicas e abre a conexão. A medida de `gru1`, ao lado do banco, fica para F9.
- **Medida 7, o JavaScript de cada rota (parcial: o site e as páginas leves).** `scripts/orcamento-js.mjs` pede a um `next start` o HTML de cada rota e soma, em gzip, os scripts que ela carrega na primeira visita. Toda página da App Router do Next 16 com o React 19 começa perto de 177 kB: o React DOM são 70 kB, o cliente do Next 45 kB e o resto cerca de 60. A entrada ainda trazia a biblioteca do Supabase (68 kB, 242 kB no total). Decisões:
  - os orçamentos do plano (115, 150 e 170 kB) ficavam abaixo do piso do próprio framework e foram rebaseados em `budgets.json`: o site 185 kB, as páginas leves 190 kB e a casca logada 230 kB, com uma catraca de 5 kB sobre o tamanho gravado;
  - a entrada virou uma ação de servidor, e o navegador não leva mais biblioteca do Supabase para entrar (174,9 kB).

  Se o site precisar ficar abaixo do piso, a escolha é de F8: servir as páginas públicas como HTML estático fora da App Router. A casca logada é medida quando o kit existir.
