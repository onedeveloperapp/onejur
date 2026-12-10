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

- **Medida 5, o Realtime no projeto Free (fechada).** `scripts/medidas/realtime.mjs`, com duas pessoas inventadas em dois escritórios inventados e o trabalhador do VPS dobrando as marcas. A pessoa de A entrou no canal privado `firm:<A>` (`SUBSCRIBED`). A de B, tentando entrar no canal de A, foi recusada pela regra de `realtime.messages` ("Unauthorized: You do not have permissions to read from this Channel topic") e não recebeu nada. Cinco escritas no escritório A chegaram ao canal de A em 368 ms na mediana (375 no máximo), da escrita à chegada: o `NOTIFY`, a espera de 300 ms da dobra, o `realtime.send` e a entrega. Decisões: as marcas são empurradas pelo canal privado de cada escritório, com a regra que usa `private.firm()`. O navegador leva só o cliente do Realtime (`@supabase/realtime-js`), com o token que o servidor entrega a cada renderização. Sem socket, a tela pergunta as marcas por `GET /api/marcas`: uma vez por minuto com o socket, três sem ele e nenhuma com a aba escondida.

## Tomadas em 2026-12-09, para os arquivos do escritório

- **Medida 18 (nova), o Storage com a chave secreta nova** (`scripts/medidas/storage.mjs`, num balde privado que a medida cria e apaga no projeto Free). A chave secreta vai só no cabeçalho `apikey`, sem `Authorization`, em toda chamada: criar o balde, assinar o envio, ler a ficha, ler os bytes, assinar a leitura e apagar. A URL de envio (`POST /object/upload/sign/{balde}/{caminho}`, resposta `{url, token}`, relativa a `/storage/v1`) aceita um `PUT` sem chave nenhuma e não sobrescreve: um segundo `PUT` responde `KeyAlreadyExists`. O limite de tamanho do balde vale no envio (`EntityTooLarge`). A ficha (`GET /object/info/...`) traz `size` e `content_type` sem baixar o arquivo. A leitura assinada (`POST /object/sign/...` com `expiresIn`, resposta `{signedURL}`) abre sem chave. Os erros vêm como HTTP 400, com o estado de verdade em `statusCode` (`"404"`, `"409"`, `"413"`) e um `code` (`NoSuchKey`, `KeyAlreadyExists`, `EntityTooLarge`); apagar o que não existe responde `[]`. Decisões: o adaptador fala a API REST com a chave em `apikey` e lê o `code`, nunca só o estado HTTP; o navegador manda os bytes direto à URL assinada, sem chave e sem biblioteca do Supabase; uma URL vazada não troca um arquivo guardado; o limite do balde é o maior dos propósitos, e o de cada propósito é conferido na medição.
- **A credencial do trabalhador (decisão de 2026-12-09, depois da medida 18).** O plano tirava a chave secreta do trabalhador (medida 4) e, ao mesmo tempo, pedia que ele lesse e removesse arquivos e assinasse leituras para o `render`. A credencial de menor alcance que faz isso é a chave S3 do Storage: a documentação do Supabase diz que ela dá acesso a todos os baldes, passa por cima do RLS e não alcança mais nada (nem as contas, nem o banco). Decisões: o app assina os envios e as leituras pela API REST com a chave secreta, porque só o envio assinado dela nunca sobrescreve um arquivo; o trabalhador lê, mede e remove pelo protocolo S3 (`HeadObject`, `GetObject`, `DeleteObject`, assinados por SigV4, conferida contra os exemplos publicados pela AWS) com a chave S3, e nunca recebe a chave secreta. Um `HEAD` responde 404 sem corpo tanto para o arquivo que falta quanto para o balde que não existe, então o leitor pergunta o código a um `GET` de um byte antes de dizer que o arquivo falta. A chave S3 só se cria no painel do projeto: as respostas do S3 do Supabase entram no teste de contrato quando ela existir.
- **O caminho de ponta a ponta** (`scripts/medidas/arquivos.mjs`, duas pessoas e dois escritórios inventados, com o trabalhador do VPS). Primeira volta, em 2026-12-09, sem a chave S3 no trabalhador: a reserva pelo login do app com as claims, a URL assinada, o `PUT` sem chave (200) e o `finish` passaram, o outro escritório não lê a linha, e a medição morreu como devia (`storage_refused`, sem nova tentativa). A faxina apaga os escritórios dentro de uma remoção (`app.erasure`), porque a trilha só cresce. Segunda volta, em 2026-12-10, com a chave S3 no trabalhador: o PDF reservado, enviado (200) e medido em 744 ms com o hash certo; o outro escritório lê 0 linhas; o download devolve os mesmos bytes; a página renomeada para `.pdf` é rejeitada (`type_not_allowed`) e os bytes dela saem do balde em 143 ms. As respostas do S3 do Supabase ao que falta (`scripts/medidas/s3-respostas.mjs`, que não escreve nada) mostraram que um `GET` num balde que não existe responde `NoSuchKey`, como um arquivo que falta, e não `NoSuchBucket`: o leitor S3 passou a confirmar o balde por `HeadBucket` (200 ou 404, uma vez por leitor) antes de dizer que um arquivo falta, e as respostas gravadas entraram no teste de contrato de `@onejuri/storage`. Decisão: o caminho dos arquivos está pronto para a tela de envio, que espera o kit (D2).

## Tomadas em 2026-12-09, para o custo de escrita das marcas

- **Medida 8, o custo de escrita das marcas** (`scripts/medidas/marcas-escrita.mjs`, no Postgres 17 embutido desta
  máquina, comparando uma tabela com os gatilhos das marcas e outra igual sem eles; os números comparam as duas, nunca
  o projeto hospedado). Primeira volta: a escrita de uma linha custava +0,9 ms no p50 e +3 a 4 ms no p95; a importação
  de 5.000 linhas de 5.000 casos, 249 ms contra 71; 8 e 16 escritores ao mesmo tempo perdiam de 40% a 50% dos commits
  por segundo, e 16 escritores de um escritório só, com o trabalhador dobrando, caíam a 695 por segundo. O gatilho
  rodava duas instruções dinâmicas por escrita, e cada uma é planejada de novo: juntas numa só (o registro e o
  escritório que fica sujo saem da mesma tabela de transição), a linha passou a custar +0,2 a 0,4 ms no p95, a
  importação 2,4 a 2,8 vezes, e os escritores perdem de 20% a 48% (a base sem gatilhos varia muito nesta máquina).
  Decisões: uma instrução dinâmica por escrita; a dobra continua apagando a marca de sujo primeiro, como o plano
  desenhou, porque apagá-la por último deixaria sem aviso a escrita que chegasse no meio, e a espera que isso causa
  só aparece com muitos escritores do mesmo escritório ao mesmo tempo, muito acima do ritmo de um escritório; o
  orçamento em `budgets.json` (`marks`) é a sobrecarga: no máximo 1 ms no p95 de uma linha, 3,5 vezes numa
  importação e metade dos commits por segundo. A medida roda de novo quando o gatilho ou a dobra mudarem.

## Tomadas em 2026-12-09, os tipos e a memória de uma worktree

- **Medida 6, o TypeScript 7 nativo com o código novo (fechada).** O `tsc` 7.0.2 (`typescript-native`) confere o
  `apps/web` do Onejuri (997 arquivos, 262 mil linhas com as dependências) em 1,2 s com 136 MB, e os pacotes dos
  adaptadores em 0,4 s com 44 MB; o TypeScript 6.0.3 confere o mesmo `apps/web` em 10,0 s com 318 MB, sem erro.
  Decisão: o `npm run typecheck` e a CI ficam com o 7.0.2, por `-p` em cada projeto; o 6.0.3 fica só para o
  `typescript-eslint`, que roda sem programa de tipos. O ganho cresce com o código: no tamanho do ONE antigo, 35 s
  contra os 13 min 41 s do 5.8. Volta a ser medida quando o Next ou o TypeScript mudarem de versão maior.
- **Medida 14, a memória de uma worktree nesta máquina (fechada).** `scripts/medidas/memoria-worktree.mjs`, dentro
  do runner do Postgres embutido: sobe o `next dev`, compila `/`, `/entrar`, `/sessao` e `/inicio`, roda o `tsc`
  ao lado e lê a cada amostra, pelo `Win32_Process`, os processos da worktree (os filhos dela e os `postgres` da sua
  pasta de dados). Duas rodadas, com as outras sessões abertas: o Postgres ocioso 147 a 149 MB; o `next dev` com as
  rotas compiladas 421 a 558 MB; o `tsc` 133 MB pela própria conta (ele acaba entre duas amostras). Uma worktree em
  uso pede, então, de 0,7 a 0,85 GB. A máquina tem 16 GB e estava com 0,7 a 1,3 GB livres antes da medida, e a
  memória livre chegou a 272 a 294 MB durante ela. Decisão (a resposta da U6 é do usuário): com a memória de hoje,
  cabe uma worktree subindo o `next dev` e os testes por vez; outras sessões podem editar e rodar a conferência do
  que tocam (o `tsc` e o lint são pequenos), mas não subir um segundo `next dev` nem um segundo Postgres ao mesmo
  tempo. Três sessões em F0 e F1, como a U6 recomenda, cabem nessa regra; quatro ou cinco de F3 em diante pedem
  memória livre de pelo menos 3 GB, ou a mesma regra de um `next dev` por vez.

## Tomadas em 2026-12-09, os minutos da CI

- **Medida 11, o `next build` e o pgTAP no runner de 2 núcleos (fechada).** Nas seis rodadas de `main` de 2026-12-09
  com o app, o trabalhador e os 13 arquivos de pgTAP: o job `checar` levou de 31 a 39 s, o `build` (o `next build`)
  de 39 a 44 s e o `banco` (migrações, 267 asserções, o migrador e a fila sob reservas, os gerados, a costura e o
  pacote do trabalhador) de 47 a 55 s; os três correm lado a lado, e o push inteiro fica pronto em cerca de 1 min 15 s.
  O GitHub fatura cada job arredondado para o minuto de cima: 3 minutos por push, contra os 19 do orçamento, e os
  2.000 minutos do mês dão cerca de 650 pushes. Decisão: os três jobs ficam como estão, sem dividir; a medida volta
  quando um job passar de 3 minutos, e o job `dev` soma os seus quando tiver os segredos.
