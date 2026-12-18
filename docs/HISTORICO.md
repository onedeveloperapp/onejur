# OneJur · Histórico

O registro do que cada parte entregou, da mais antiga para a mais recente. O estado de agora fica em "Where things stand", no `CLAUDE.md`.

## 2026-12-08 · O começo da reconstrução

- **A decisão.** O usuário decidiu refazer o produto do zero, depois da revisão de arquitetura de 2026-12-08 (no repositório antigo, `reports/revisao-arquitetura-2026-12-08/`, fora do git). O produto passa a se chamar OneJur, nome definitivo. Não há piloto, e nenhum dado do ONE antigo passa para o novo. O que estava em aberto nas frentes do ONE é reescrito aqui. Recurso novo só depois que o OneJur estiver no ar.
- **O ONE antigo saiu do ar.** No VPS compartilhado, os dez contêineres do ONE foram parados (os grupos `one-relogio` e `atendimento-one`); os do Orkestree e a borda seguem como estavam. Na Vercel, os três endereços de produção deixaram de apontar para o app e respondem 404. O banco antigo continua no Supabase até ser pausado; o plano recomenda apagá-lo antes de F1, com o sim do dono (D49).
- **A cópia do antigo** ficou na máquina do usuário, fora de qualquer repositório: o backup lógico da madrugada de 2026-12-08 (310 tabelas, 106.364 linhas, sem o cofre) e os 64 arquivos dos escritórios. Ela guarda dados pessoais e nunca entra neste repositório.
- **Este repositório** foi criado com as regras de fim de linha (LF), as skills de telas e de páginas trazidas do ONE e o gerador do espelho do Codex.

## 2026-12-08 · O plano, a paridade e as sementes

- **O plano** (`docs/PLANO.md`) foi escrito por um fluxo de agentes a partir da revisão de arquitetura e dos doze inventários do ONE: 14 fases, de F0 a F13. F0 a F9 vão ao ar primeiro (271 a 436,5 dias de frente); a paridade completa soma 365,75 a 582,25. Com três sessões em paralelo, o conjunto que vai ao ar leva cerca de 154 a 247 dias úteis (seção 7, que diz por que são pisos). Quatro verificadores (paridade, arquitetura, regras, execução) acharam 78 pontos, todos aplicados (`docs/plano/verificacao.md`). Um crítico final achou mais 23 lacunas, também aplicadas (`docs/plano/critica-final.md`), entre elas duas decisões novas do dono: D55, os avisos ao cliente fora das 24 horas quando o escritório usa o WhatsApp Web, e D56, as obrigações de operador de dados.
- **A paridade** (`docs/PARIDADE.md` e `docs/paridade/`): 964 recursos e 241 itens em aberto do ONE, uma linha cada, com a fase de destino, o que muda pelo desenho novo e o que espera o dono.
- **O produto** (`docs/PRODUCT.md`) foi reescrito para o OneJur, com as decisões do dono em ordem de data.
- **As fontes** (`docs/fontes/`): a revisão de 2026-12-08 com os seus anexos, os documentos do desenho e os doze inventários. Antes de entrarem aqui, foram varridas em busca de CPF, e-mail, telefone, número de processo e chaves: nada foi achado.
- **As sementes.** As linhas da plataforma do ONE (instruções e versões de módulo, tipos de peça, referência dos tribunais, calendários, aeroportos, companhias, configurações) foram lidas do projeto antigo para `C:\AppsProjects\_sementes-one-2026-12-08`, fora deste repositório: 33 tabelas e 11.264 linhas, nenhuma de escritório, sem dado pessoal, com um manifesto. Uma segunda leitura deu os mesmos hashes. O projeto antigo tinha 2 versões de instrução e 3 migrações que a cópia das 03:00 UTC não tem.
- **As medidas de F0 já tomadas** (`docs/medidas-f0.md`): o `LISTEN` funciona pelo pooler de sessão do Supabase, e o TypeScript 7 nativo confere os tipos de um app do tamanho do ONE em 35 s.
- **O harness.** O `CLAUDE.md` novo traz as decisões de produto com o nome OneJur, as regras de engenharia do desenho novo e o jeito de as sessões trabalharem. Das regras de `.claude/rules`, `app-ux.md` e `marketing.md` vieram do ONE com uma nota do que F0 muda; `design-tokens.md`, `icons.md` e `web-boundaries.md` foram reescritas para as fatias. Os ganchos e as skills perderam o nome antigo. O Node é o 24, e o `package.json` da raiz tem os comandos do harness. O teste do harness pula a conferência do catálogo até o kit existir, e os caminhos que os ganchos vigiam, ainda os da árvore antiga, mudam em F0.
- **A memória do Claude Code.** As lições desta máquina que ainda valem foram levadas para a memória do projeto novo.

## 2026-12-08 · F0 começa: as ferramentas do banco

- **O Postgres embutido** (`npm run test:db`, `scripts/db/embedded.mjs`): o PostgreSQL 17 sem Docker, com pasta e porta próprias de cada worktree (de 54400 a 54499, pelo caminho da worktree). Ele leva o substituto do Supabase do ONE, com o Realtime que o plano pede (`realtime.messages`, `realtime.topic()`, `realtime.send`). Um banco modelo é migrado uma vez por hash do esquema e copiado para cada trabalhador do pgTAP, e cada arquivo de teste roda numa transação desfeita no fim. A primeira montagem do modelo leva 0,8 s e cada cópia cerca de 0,6 s. Uma rodada inteira com o modelo reaproveitado leva cerca de 6 s nesta máquina, quase tudo para subir e descer o servidor.
- **O migrador** (`scripts/db/migrator.mjs`): aplica as migrações numeradas em ordem e depois os objetos que se reaplicam (funções, gatilhos, políticas e grants, um arquivo por objeto) cujo texto mudou. A soma é tirada do texto sem BOM e com LF. Cada passo roda numa transação, com `lock_timeout` de 3 s e até cinco novas tentativas. As recusas são as do plano: outro ambiente; migração aplicada que mudou ou sumiu; migração que define função, gatilho ou política; número abaixo do maior aplicado sem reserva nem marca; objeto aplicado que sumiu sem `removidos.txt`; e, num banco compartilhado, objeto gravado de um commit que a cópia não tem. Oito testes próprios (`npm run test:db:tools`) cobrem cada recusa, a soma com CRLF e BOM e a espera por uma trava.
- **O alocador** (`npm run db:new`): o estado fica na pasta comum do git, partilhada pelas worktrees desta máquina, sob uma trava exclusiva. Cada número ganha a sua linha em `packages/db/migrations/NUMEROS.md`, juntado por união, com a data de Brasília.
- **A migração 0001**: os esquemas de F0 (`core`, `ops`, `ref`, `docs`, `msg`, `api`, `admin`, `worker`, `private`, `live`) e os papéis sem login (`operator`, `app_server`, `app_worker`). PUBLIC sai dos esquemas e da execução das funções, e cada grant fica escrito em `packages/db/grants/`. O primeiro pgTAP (`tests/ops/fundacao.sql`, 17 asserções) confere tudo isso.
- **Os ganchos** (husky): o pre-commit roda o harness, `check:db` e o Prettier em modo de conferência sobre o código preparado, sem esconder o trabalho de outra sessão. O commit-msg recusa apagar linhas do `HISTORICO.md`, e o pre-push confere as migrações contra `origin/main`.

## 2026-12-08 · O repositório no GitHub

- O usuário criou o repositório privado `onedeveloperapp/onejur`, com esse nome, e deu escrita à conta desta máquina. A pasta local continua `C:\AppsProjects\onejur`, e o produto continua OneJur. O convite foi aceito, os documentos passaram a citar o nome real e os commits locais foram enviados para `main`. Ainda não há CI nem entrega: o fluxo `.github/workflows/pipeline.yml` entra em F0.

## 2026-12-09 · A pasta local e o projeto Free

- O usuário renomeou a pasta local para `C:\AppsProjects\onejur`, o mesmo nome do repositório. A memória do Claude Code deste projeto foi junto (`c--AppsProjects-onejur`).
- O projeto Free do Supabase foi criado de novo em São Paulo (`sa-east-1`), porque o painel só oferecia a área "Américas". A linha de comando aceita a região exata (`npx supabase projects create ... --region sa-east-1`). As variáveis estão em `apps/web/.env.local`: as chaves são do tipo novo (`sb_publishable_`, `sb_secret_`), os tokens são assinados com ES256, e o pooler responde em São Paulo nas portas 6543 (transação) e 5432 (sessão). A confirmação de e-mail ainda está ligada, e o plano quer ela desligada nesse projeto antes das caminhadas. A pasta `supabase/.temp/`, que o CLI cria, ficou fora do git.

## 2026-12-09 · O projeto Free migrado e as primeiras medidas

- **`npm run db:migrate:dev`**: copia `packages/db` e o migrador de `origin/main` para `.cache/migrate-dev/<commit>/` e aplica essa cópia no projeto Free pelo pooler em modo sessão, como "desenvolvimento", com a conferência de ancestralidade. Nunca aplica os arquivos de uma worktree, e não imprime credencial nem em erro. A primeira rodada aplicou a 0001 e os grants dos esquemas a partir de `68c0eb19`. O modo `--plan` recusou rodar, porque o migrador do `main` ainda não tinha a execução de ensaio.
- **O migrador** ganhou a execução de ensaio (`dryRun`): faz todas as conferências e diz o que aplicaria, sem escrever nada, nem as tabelas dele mesmo. A conferência de ancestralidade passou a olhar o commit aplicado, e não o HEAD local. Os testes passaram de 8 para 9.
- **As medidas 1, 3 e 9** (parciais, desta máquina) estão em `docs/medidas-f0.md`, com as decisões: o token é ES256 e será conferido localmente; o trabalhador acorda pelo `LISTEN` no modo sessão (mediana de 47 a 139 ms do aviso à chegada) e diz o seu nome com `set application_name` depois de conectar, porque o nome dado na conexão não passa pelo pooler; e o módulo `db` manda o ajuste da transação e as leituras num pipeline, três idas e voltas por página (mediana de 84 a 88 ms daqui, contra 124 a 310 ms com uma instrução por ajuste).

## 2026-12-09 · O escritório em tudo

- **A migração 0002** cria o núcleo mínimo em que toda tabela de escritório se apoia: `core.profiles`, `core.firms` (só quem é o escritório) e `core.memberships`, com o papel da conta (titular, admin, membro) e a função (sócio, advogado, controladoria, atendimento). Os índices únicos garantem uma pessoa num escritório só e um titular por escritório. A chave composta `(id, org_id)` impede um filho de apontar para a filiação de outro escritório.
- **O escritório de quem lê** é `private.firm()`: a configuração da transação escrita por `api.my_viewer()` ou, sem ela, o escritório da filiação de `auth.uid()`, por um ajudante definidor. É SQL simples e sem `SET`, lido uma vez por consulta como `(select private.firm())`.
- **O segundo fator no banco** (`private.aal_ok()`): quem tem fator verificado só lê dados de escritório numa sessão que o usou (aal2), por uma política restritiva em toda tabela de escritório.
- **`api.my_viewer()`**, a primeira instrução de cada requisição, responde com um código explícito: `no_session`, `session_ended` (sessão apagada, vencida ou pessoa banida, conferida em `auth.sessions` por `private.session_alive()`), `factor_due`, `no_firm` ou `ok`. No `ok`, escreve o escritório na transação.
- **As políticas geradas** (`npm run db:gen`, `scripts/db/gerar.mjs`) saem do catálogo de um banco migrado. Toda tabela dos esquemas de tabelas tem o RLS ligado, e toda tabela de escritório tem `firm_isolation` e `second_factor`. `npm run check:db:gen` falha quando um arquivo gerado falta ou está velho. Os perfis têm uma política escrita à mão: a própria pessoa e os colegas do mesmo escritório.
- **Os testes:** a fixture comum (`tests/_fixture.sql`: pessoas inventadas, dois escritórios, entrar como o servidor entra) é aplicada ao banco modelo. Mais 23 asserções de isolamento entre os escritórios A e B, e 7 invariantes tirados do catálogo: RLS em toda tabela; as duas políticas em toda tabela de escritório; nada para `anon`; nenhuma função executável por PUBLIC; todo definidor com `search_path` vazio; nenhum definidor em `live`. São 47 asserções no total.
- **Um choque de nome achado no projeto Free:** o Supabase já traz um esquema `vault`, com a tabela `secrets`, em todo projeto. O esquema do cofre do plano passou a se chamar `custody`, no plano e nas listas de paridade.

## 2026-12-09 · A CI começa

- **`.github/workflows/pipeline.yml`**, o fluxo único do plano, começa com os dois jobs que já têm o que rodar. O `checar` roda o harness e os ganchos, as regras de `packages/db` e o Prettier no código. O `banco` roda as migrações e o pgTAP no PostgreSQL 17 embutido, os testes do migrador e a conferência das políticas geradas. Um push só de documentos ou do harness não roda nada, um pull request só roda com a etiqueta `ci`, e não há grupo de concorrência, para que todo push do `main` seja conferido. Os outros jobs do plano (`plano`, `build`, `dev`, `entregar`, `avaliar`) entram quando as suas partes existirem.

## 2026-12-09 · A CI verde, a 0002 no projeto Free e as medidas 1, 2 e 11

- A primeira rodada da CI (`48302293882`) passou: `checar` em 19 s, `banco` em 30 s, com o pgTAP inteiro em 0,3 s e o mesmo hash de banco modelo desta máquina.
- `npm run db:migrate:dev -- --plan` listou a 0002 e 22 objetos que se reaplicam, e a aplicação fez exatamente isso no projeto Free, a partir de `df554316`.
- `scripts/medidas/sessao.mjs` fechou as medidas 1 e 2 com uma conta inventada, criada e apagada pela API de administração. O token ES256 é conferido localmente em 160 µs. `api.my_viewer()` recusa a sessão encerrada e a pessoa banida na requisição seguinte, mesmo com o token ainda válido. Os resultados e as decisões estão em `docs/medidas-f0.md`.

## 2026-12-09 · A trilha de auditoria e a configuração como dado

- **A migração 0003** cria `ref.audit_actions` (a lista fechada de ações, cada uma com os tipos de autor que podem registrá-la), `ops.audit_events` (a trilha, só de acréscimo) e `ref.settings` (uma linha por chave, nunca segredo).
- **`private.record_audit`** é a única porta da trilha. O comando chama na própria transação, e o ato e o evento entram juntos. O tipo do autor sai da sessão e nunca é passado: suporte numa visita, pessoa com `auth.uid()`, IA ou cliente quando o trabalhador ou um link por token o declara, sistema no resto. A função recusa ação fora da lista, autor que a ação não permite e pessoa gravando para outro escritório. Um gatilho recusa mudar evento e só deixa apagar dentro de um apagamento (`app.erasure`). Titulares e admins leem a trilha do próprio escritório; um membro não lê nada dela.
- **`private.knobs()`** devolve a configuração inteira num valor, lido uma vez por instrução.
- **Os testes:** mais 17 asserções com dois escritórios e um invariante novo do catálogo (nenhum papel da plataforma escreve na trilha direto), somando 65 asserções.

## 2026-12-09 · A fila única

- **A migração 0004** cria as raias com a concorrência inicial do plano (`ops.lanes`), as fontes, os tipos de trabalho (`ops.job_kinds`: raia, fonte, módulo, reserva, tentativas e espera entre elas, teto por escritório), a fila (`ops.jobs`), as execuções (`ops.job_runs`), as agendas (`ops.schedules`) e a batida de cada processo (`ops.worker_beats`). Dois índices únicos parciais garantem um trabalho esperando e um rodando por tipo e assunto.
- **As funções:**
  - `private.enqueue` é a entrada única. O comando, o webhook ou o trabalhador enfileira na transação do ato. Um segundo enfileiramento do mesmo assunto não cria outra linha, só traz a hora para antes. Com o assunto rodando, vira uma nova linha na espera. O trabalho devido agora acorda o trabalhador por `NOTIFY`, e uma pessoa só enfileira para o próprio escritório.
  - `worker.claim` reserva raia por raia, dentro da concorrência, só os tipos que o build conhece e nunca um assunto que já roda, com `skip locked` e uma trava por raia.
  - `worker.finish` e `worker.fail` fecham a execução: tenta de novo com a espera do tipo, junta quando chegou outro evento, ou marca como morto.
  - `worker.tick` grava a batida, transforma as agendas vencidas em trabalhos (atrasado quer dizer adiado, nunca perdido) e devolve as reservas vencidas.
  - `worker.next_due` diz quando acordar.
- **Os testes:** 27 asserções de pgTAP com dois escritórios. Mais três testes em Node com quatro conexões no papel do trabalhador: cada trabalho vai a um só trabalhador em 20 rodadas, cinco eventos durante uma execução viram exatamente mais uma, e reservas simultâneas nunca passam da concorrência da raia. São 92 asserções de banco e 12 testes de Node.

## 2026-12-09 · O trabalhador

- **A base de TypeScript:** o `typescript` 6.0.3 para o editor e o lint, o TypeScript 7 nativo por alias (`typescript-native`) para `npm run typecheck`, o esbuild 0.28.2, o Vitest 5.1.2 e os tipos do Node 24. O `apps/web` nasce como pacote (`@onejur/web`) e por enquanto tem só o trabalhador.
- **O tempo de execução** (`apps/web/src/infra/worker/runtime.ts`):
  - toma uma trava consultiva por tipo de processo e por banco, e um segundo processo igual não sobe e diz por quê;
  - diz o seu nome por `set_config('application_name')` depois de conectar, porque o pooler não leva o nome da conexão;
  - acorda pelo `NOTIFY` em `jobs`, pela hora do próximo trabalho ou pelo `tick`, e o `tick` devolve essa hora;
  - reserva só os tipos que o build conhece e roda o tratador com prazo dentro da reserva;
  - o efeito no banco que o tratador devolve entra na mesma transação do `worker.finish`;
  - de uma falha guarda o código, nunca a mensagem;
  - quando o banco não responde, espera mais a cada vez e avisa uma vez;
  - ao parar, espera o trabalho em curso.
- **Os tipos de trabalho como dado:** cada domínio declara os seus em `work/kinds.ts` (só dados) e os tratadores em `work/handlers.ts`. O registro confere que todo tipo tem tratador e vice-versa. `npm run db:gen` escreve `ops.job_kinds` e as agendas em `seeds/_gerado/ops.job_kinds.sql`, e `seeds` passou a ser o último tipo de arquivo que se reaplica. O primeiro tipo é `ops.health_probe`, periódico, a cada 10 minutos.
- **A costura** (`npm run test:costura`, seis testes contra o banco embutido, cada conexão no papel do trabalhador): o trabalhador acorda pelo banco em menos de 1 s; ocioso, faz uma instrução por ciclo e nunca reserva; tenta de novo com a espera do tipo; aplica o efeito na transação que fecha o trabalho; recusa um segundo processo igual; e, ao parar, espera o trabalho em curso.
- **A entrada e o pacote:** `apps/web/worker/main.ts` e `worker/build.mjs` geram `dist/worker/main.mjs` com um manifesto dos hashes e do commit. Na CI, o `checar` ganhou os tipos e os testes de unidade, e o `banco` ganhou a costura e o pacote.

## 2026-12-09 · O trabalhador no ar no VPS

- **A preparação do VPS**, feita pelo Claude com a autorização do usuário: a pasta `/opt/onejur` (dono `one`, modo 750), `/opt/onejur/receber.sh` e `/opt/onejur/dev/compose.yml`, cada um conferido pelo hash contra o repositório (`infra/`). Nada da borda nem do Orkestree foi tocado. O serviço não tem rota pública e não entra em rede da borda.
- **O papel de login do trabalhador** (`scripts/db/papel-login.mjs`): `worker_login`, membro de `app_worker`, com a senha enviada ao banco só como verificador SCRAM. As duas variáveis de conexão foram escritas direto em `/opt/onejur/dev/worker.env` (modo 600) pela entrada do ssh, sem passar pela tela.
- **`infra/receber.sh`**, o único comando de entrega: aceita só o pacote do trabalhador (`main.mjs`, `main.mjs.map`, `manifest.json`), recusa qualquer outro arquivo, confere cada hash contra o manifesto, instala em `releases/<commit>`, troca o `COMMIT` do ambiente e recria só o serviço do trabalhador, sob uma trava. Ainda não apaga versões antigas.
- **A primeira entrega:** o trabalhador de `b13d59f0` subiu como `onejur-dev-worker-1` (512 MB, sistema de arquivos só de leitura, usuário 1001). Logo de saída reservou e fechou a sonda de saúde que estava devida, em 49 ms. As medidas 3 (do contêiner: 34 ms na mediana do enfileiramento à reserva) e 4 estão em `docs/medidas-f0.md`.
- **O que falta desse caminho:** a chave de entrega restrita a `receber.sh` e o job `dev` da CI, que precisam de segredos no repositório. Até lá, a entrega é feita daqui, pelo mesmo `receber.sh`.

## 2026-12-09 · As marcas

- **A migração 0005** cria a declaração das marcas (`ops.mark_sources`), o registro (`ops.mark_log`), os escritórios sujos (`ops.dirty_firms`), os contadores por escritório e por caso (`ops.firm_marks`, `ops.case_marks`), a revisão da plataforma (`ops.platform_rev`) e a lista dos instantes que mudam uma tela só com o tempo (`ops.time_sources`). Toda tabela que existe foi declarada: com marca (`core.firms`, `core.memberships`), referência ou isenta com o motivo.
- **Os gatilhos gerados** (`npm run db:gen`, em `triggers/_gerado/`): três por instrução em cada tabela com marca, com as tabelas de transição, e três em cada tabela de referência. `private.mark_rows` grava no registro os pares distintos de escritório, caso e assunto da instrução e marca o escritório como sujo. Só a transação que vira o escritório de limpo para sujo faz `NOTIFY` em `marcas`.
- **A dobra** (`worker.fold_marks`): para cada escritório sujo, numa transação, esquece a marca de sujo, soma o registro aos contadores e avisa o canal privado do Realtime do escritório (`firm:<id>`) com os assuntos que andaram. O trabalhador dobra 300 ms depois do `NOTIFY` e o `tick` dobra como rede.
- **A leitura:** `live.my_marks(case)` devolve as revisões do escritório e do caso (o contador mais o registro ainda não dobrado, que nunca volta), a revisão da plataforma e se o trabalhador está atrasado (`private.worker_late`). A regra do canal (`realtime.messages`) deixa cada pessoa entrar só no canal do seu escritório.
- **Os testes:** mais 17 asserções e três invariantes do catálogo (toda tabela declarada; os três gatilhos de cada tabela com marca; os três de cada referência), somando 113. Mais um teste em Node (um `NOTIFY` por escritório que fica sujo, nenhum enquanto continua sujo) e um da costura (a dobra em menos de um segundo, com o aviso no canal). A costura teve uma instabilidade: um teste conferia antes de o fechamento entrar, e o trabalhador que ficava vivo roubava os trabalhos dos testes seguintes. Agora todo trabalhador e conexão de um teste são encerrados no `afterEach`; seis rodadas seguidas passaram.

## 2026-12-09 · A atenção e o registro do que o OneJur fez

- **A migração 0006** cria o catálogo dos tipos de atenção (`ref.attention_kinds`: grupo, ícone, chave do texto no catálogo do domínio, as funções e o que o tipo pede, como quem gerencia) e `ops.attention`, uma linha por coisa que espera uma pessoa, única por escritório, tipo e assunto. Cria também o catálogo dos atos do OneJur com os minutos que poupam (`ref.work_kinds`), o registro (`ops.work_ledger`) e o resumo do mês (`ops.work_months`). A atenção move a marca `atencao`, e o registro move `ledger`.
- **As funções:** `private.attention_open` e `attention_close` são chamadas pelo comando dono do fato, na sua transação; uma pessoa só abre e fecha no próprio escritório. `private.record_work` e `undo_work` cuidam do registro, e um ato desfeito sai da conta. `api.my_attention()` devolve o que é da pessoa: o que é de todos, o da sua função, o dela, e o que pede quem gerencia só para titular e admin, sempre depois de `shows_from`. `api.my_viewer()` ganhou `waiting`, contado das mesmas linhas da lista, então o número do cabeçalho e a lista não discordam.
- **O migrador** passou a reaplicar todos os grants quando uma função muda, porque recriar uma função (um tipo de retorno novo) leva os grants dela junto. Mais um teste do migrador.
- **Os testes:** mais 15 asserções com dois escritórios, somando 128.

## 2026-12-09 · O app e o caminho de uma requisição

- **Next 16.5.1 com React 19.3.1 e Tailwind 4.3.5** no `apps/web`, com os três layouts raiz do plano: `(site)` (o site, só a página inicial por enquanto), `(link)` (a entrada e a página "sessão não confirmada") e `(app)` (a área logada, com `/inicio`). O build não confere tipos (`typescript.ignoreBuildErrors`), porque eles são do TypeScript 7 no `checar`.
- **O caminho:**
  - `src/proxy.ts`, o interceptador do Next 16, confere o token localmente pelo `getClaims` do `@supabase/ssr` e só renova no vencimento; uma renovação que não responde leva a `/sessao`, nunca à entrada;
  - `src/infra/session.ts` lê as claims conferidas e dá ao navegador a configuração em tempo de execução, nunca em `NEXT_PUBLIC_`;
  - `src/infra/db.ts` é o único módulo que fala com o banco. Ele abre uma transação por requisição e manda num pipeline o ajuste (papel, claims, prazos), `api.my_viewer()` e as leituras da página: três idas e voltas;
  - `src/infra/action.ts` é o `action(schema, handler)`, com a validação por zod, a transação, um código no lugar de frase e as marcas que andaram na resposta.
- **O papel do app** (`app_login`, `NOINHERIT`) foi criado no projeto Free pelo `scripts/db/papel-login.mjs`, que agora aceita vários papéis, `--noinherit` e a gravação direta no `.env.local`. As medidas 13 e a do caminho de ponta a ponta estão em `docs/medidas-f0.md`.
- **O orçamento de JavaScript** (medida 7, `scripts/orcamento-js.mjs` e `budgets.json`, no novo job `build` da CI): o piso do Next 16 com o React 19 é perto de 177 kB por página, então os orçamentos do plano foram rebaseados: o site 185 kB, as páginas leves 190 kB e a casca logada 230 kB, com catraca de 5 kB. A entrada passou a ser uma ação de servidor e deixou de levar a biblioteca do Supabase ao navegador: caiu de 242 kB para 174,9 kB.

## 2026-12-09 · A vida das telas e o caminho do comando

- **O caminho do comando** (`src/infra/db.costura.test.ts`, pelo módulo `db` de verdade): um ato audita, abre a atenção, grava no registro do OneJur e enfileira um trabalho numa transação, e responde com as marcas que andaram. Uma recusa desfaz tudo e nunca escreve para outro escritório. A leitura em pipeline obedece às regras do escritório, e uma sessão encerrada é recusada. São quatro testes, que provam o "pronto quando" de F0 sem pôr dado de demonstração no projeto Free. Os arquivos de costura passaram a rodar um de cada vez, porque dividem um banco.
- **A vida das telas:**
  - `GET /api/marcas` relê as marcas pelo interceptador, que renova a sessão;
  - `src/infra/live/live-marks.tsx` escuta o canal privado do escritório e chama `router.refresh()` só quando um assunto da tela andou, perguntando no ritmo do plano quando não há socket;
  - a página `/kit`, só em desenvolvimento (`KIT_PAGE=on`), mostra as marcas, o que espera e a ilha viva.
- **A medida 5** fechou no projeto Free (`docs/medidas-f0.md`): o canal privado com a regra funciona, outro escritório é recusado, e uma escrita chega à tela em cerca de 370 ms.

## 2026-12-09 · Os tokens, a marca no texto e as regras de cópia

- **`@onejur/design-tokens`**: os valores de hoje do ONE, sem mudança (regra 13), só com a paleta em uso (`common`, `blue`, `marketing`). Os temas verde, laranja e roxo, que ninguém usava, ficaram de fora. O espelho em TypeScript foi gerado de novo: 73 tokens comuns no claro, 62 no escuro e 21 do site.
- **`@onejur/content`**: o `BRAND` com o nome OneJur e `withBrand`, que troca `{brand}` pelo nome nos textos dos catálogos (E16). O catálogo antigo (1 MB num arquivo) não veio: cada domínio terá o seu `messages.pt-BR.json`.
- **As regras do texto** (`src/infra/copy-rules.test.ts`): nenhuma tela fora do console do operador e nenhum catálogo de domínio com travessão, exclamação, emoji, palavra proibida ou o nome do produto escrito errado, e os catálogos citam o produto só por `{brand}`. O `check:db` passou a recusar o nome do produto em qualquer identificador do banco (E16).
- **A ilha viva lê as marcas direto da API de dados** (`/rest/v1/rpc/my_marks`, perfil `live`), com o token da sessão, nunca por uma função do servidor do app, como o plano pede (4.4). Até o esquema `live` ser exposto no projeto (hoje a API responde `PGRST106`), ela usa `GET /api/marcas`. Com o token vencido, pede ao servidor uma nova renderização, que traz um token novo. Expor `live` (e só ele) nas configurações da API de dados do projeto Free é um passo do usuário.

## 2026-12-09 · O canvas da D2 para o dono

- O canvas "OneJur · O kit e as duas telas de referência (D2)" (https://claude.ai/artifact/JGbmYKJWx7MKbF98anAuLE) tem quatro pranchetas: o kit, nos estados que a D2 decide (carregando, lido, falhou, vazio, conferido às, trabalhador atrasado, o OneJur está fazendo); o início, com a moldura, o sino e o que espera a pessoa chegando primeiro; o caso, com o topo que diz o andamento sem segurar a tela e o painel da aba que carrega ao abrir; e a página do cliente no celular, na marca do escritório. Tudo usa os tokens e a fonte de hoje, sem mudança. Uma nota no canvas lista o que a D2 pede ao dono, com a recomendação de aprovar. As telas de F1 esperam esse sim.

## 2026-12-09 · As famílias comuns (0007) e as falhas do app

- **A migração 0007** cria as famílias que todo domínio divide, cada uma escrita só pelas funções privadas dela:
  - `ops.outbound_notices`, o que o OneJur escreveu a alguém: reservado antes de ir, uma vez por tipo, assunto, destinatário e ocorrência. Um envio esquecido em `sending` vira `unconfirmed` no tique do trabalhador (`worker.notices_unconfirm`), nunca um segundo envio;
  - `ops.entity_events`, a linha do tempo de cada assunto, com ids e números, nunca o dado de uma pessoa;
  - `core.access_links`, os links por token de quem não tem conta (criar, abrir e revogar), guardando só o hash do token;
  - `msg.notifications` e `msg.bell_state`, o sino de cada pessoa, com `api.my_bell` e `api.bell_seen`;
  - `ops.alerts`, as falhas contadas por janela de 15 minutos; `ops.read_cache`; `ops.import_batches` e `ops.import_rows`, as importações; `docs.files`, os arquivos do escritório.
- As políticas e os gatilhos de marcas dessas tabelas são gerados (`npm run db:gen`), e `tests/ops/familias.sql` prova cada família com dois escritórios: 21 asserções, 149 no total.
- **As falhas do app** (C21): `src/instrumentation.ts` conta cada rota ou ação que falha em `ops.alerts` pelo papel do servidor (`asServer` em `src/infra/db.ts`), com o código da falha e nunca a mensagem, e a contagem nunca quebra a resposta. O teste de costura `src/infra/alerts.costura.test.ts` prova que duas falhas na mesma janela dão 2 e que o texto do erro não chega ao banco. Falta o trabalhador ler essa taxa e avisar o operador por e-mail, o que espera o adaptador de e-mail.

## 2026-12-09 · O e-mail como adaptador e os alertas ao operador (0008)

- **`@onejur/email`**, o primeiro adaptador da árvore nova, no molde que os outros seguem (`types.ts`, `providers/resend.ts`, `fake.ts`, `contract.test.ts`, 15 testes em `node --experimental-strip-types`). O Resend entra pela API REST, uma chamada, sem o SDK (o plano dizia 6.43.0; a tabela de versões foi corrigida). Cada mensagem leva uma chave que o Resend guarda por 24 horas, de modo que uma segunda tentativa com a mesma mensagem é o mesmo envio. Lido na referência do Resend: `409 invalid_idempotent_request`, quando a chave volta com outra mensagem, e `409 concurrent_idempotent_requests`, enquanto a primeira corre. O resultado é um de quatro, sempre com um código, nunca o texto do fornecedor: enviado, recusado, tentar de novo, já visto.
- **O envio uma vez** (`ops.email_send`, raia `send`): a nota é marcada `sending` antes da chamada; uma nova tentativa do mesmo trabalho manda de novo com a mesma chave (`worker.notice_sending(id, again)`); uma recusa marca a nota como falha; a chave vista com outra mensagem a deixa `unconfirmed`. O que ficou em `sending` além das tentativas, que somam cerca de dez minutos, vira `unconfirmed` depois de meia hora, nunca um segundo envio. Sem a chave do Resend, o trabalhador usa o dublê em memória, e a nota diz `simulated`.
- **Os alertas ao operador:** o tique chama `private.alerts_raise()`, que, numa sonda do índice parcial da 0008 quando nada está aberto, transforma as condições acima do limite de `ref.settings` (`alert_app_failure`, 5 por janela de 15 minutos; `alert_job_dead`, 1) em uma nota aos operadores por condição e hora, com os números no trabalho. Um trabalho que morre conta como alerta (`private.job_retry_or_kill`). O endereço vem de `ALERT_EMAIL_TO`, só no ambiente do trabalhador: nenhum endereço fica no banco. `ops.alert_email`, da lista do plano, não foi preciso.
- **O primeiro catálogo de domínio** (`domains/plataforma/messages.pt-BR.json`, com `{brand}`), lido por `fill` (`src/infra/catalog.ts`), e a moldura dos e-mails, com as cores dos tokens em hex, conferidas contra o espelho (`src/infra/email.test.ts`; a cinza herdada do ONE estava uma unidade fora do token).
- **Provas:** `tests/ops/alertas.sql` (18 asserções: o limite, uma por hora, outra rota, o limite como dado, o trabalho morto, ninguém de escritório lê nem levanta), os dois arquivos de pgTAP ajustados e `email.costura.test.ts` (o trabalhador acorda pelo alerta e escreve uma vez; a nova tentativa sai uma vez; a chave vista; a recusa; ninguém para receber). A CI ganhou `test:adapters` e a checagem de tipos dos adaptadores (`packages/tsconfig.adapters.json`). Em F9, a produção recusa o dublê.

## 2026-12-09 · O lint e as fronteiras da árvore

- **ESLint 10.16.0 sem programa de tipos** (`eslint.config.mjs`; os tipos continuam com o `tsc` nativo), com `typescript-eslint` 8.75.0 sobre o TypeScript 6.0.3, as regras dos hooks do React 7.1.1 e as do Next 16.5.1 no app. Recusa `@mui/*` e os pacotes que pedem chave de licença em todo o repositório (regra 20), e o SDK de um fornecedor dentro do app, que só o alcança pelo adaptador (regra 3).
- **As fronteiras** viraram uma regra do lint (`onejur/fronteiras`, `scripts/eslint/fronteiras.mjs`), com 22 casos em `fronteiras.test.mjs` (`npm run test:lint`):
  - outro domínio só pelo seu `index.ts`, e o `work/` de um domínio só pelo registro do trabalhador;
  - um módulo (`pax`) só pelo registro dos módulos;
  - o módulo `db` só em `queries.ts`, `commands.ts` e `src/infra/`;
  - o provedor de um adaptador só em `src/infra/` e nas entradas do trabalhador;
  - nada de `next` ou React no código do trabalhador, e nada de `postgres` ou `node:` num componente de cliente.
- **O que o lint achou, corrigido:**
  - `/inicio`, `/kit` e `/api/marcas` liam o banco direto; agora leem por `domains/plataforma/queries.ts` (`readMarks`, `readKit`), pela porta `index.ts`;
  - a ilha viva escrevia numa ref durante a renderização; agora o faz num efeito;
  - três `catch` vazios passaram a dizer por quê;
  - um valor inicial que ninguém lia, em `proxy.ts`.
- O lint roda no `checar` da CI e no pre-commit, sobre os arquivos preparados. O orçamento de JavaScript continua igual: 177,3 kB no site, 174,8 kB em `/entrar`.

## 2026-12-09 · Os arquivos do escritório: a reserva e o envio assinado (0009)

- **Medida 18, o Storage com a chave secreta nova** (`scripts/medidas/storage.mjs`, num balde que a medida cria e
  apaga): a chave só em `apikey`; o envio por URL assinada aceita um `PUT` sem chave e nunca sobrescreve; o limite do
  balde vale no envio; os erros vêm como HTTP 400 com o estado no corpo. Duas respostas gravadas depois mudaram o
  desenho: uma chave errada responde `NoSuchBucket` (404), que o adaptador lê como recusa e nunca como arquivo que
  falta, e uma URL assinada vencida responde `InvalidJWT` com `"exp" claim timestamp check failed`.
- **`@onejur/storage`**, o segundo adaptador: a interface de um balde (assinar o envio e a leitura, a ficha, os bytes,
  remover), o Storage do Supabase pela API REST, sem biblioteca, o dublê em memória que também atende as URLs que o
  navegador usa, o leitor S3, e o contrato que cada um cumpre (36 testes). O balde S3 de fora entra em F9 como outro provedor da
  mesma interface (a linha do plano foi ajustada).
- **A credencial de cada lado:** o app assina pela API REST com a chave secreta; o trabalhador lê, mede e remove pelo
  protocolo S3 com a chave S3 do Storage, que só alcança os arquivos, e nunca recebe a chave secreta, que o plano tira
  de perto das tarefas de IA (medida 4). A assinatura SigV4 foi escrita sem SDK e conferida contra os dois exemplos
  publicados pela AWS; o mesmo provedor S3 serve o balde de fora em F9. Um `HEAD` responde 404 sem corpo tanto para o
  arquivo que falta quanto para o balde que não existe, e o leitor pergunta o código a um `GET` de um byte antes de
  dizer que o arquivo falta. A chave S3 só se cria no painel do projeto: até lá, a medida no trabalhador do VPS morre
  com `storage_refused`.
- **`@onejur/documents`**, a detecção pelos primeiros bytes e a medida, levadas do ONE com os seus testes; o `pdf-lib`
  1.17.1 conta as páginas.
- **O banco (0009):** `ref.file_purposes` (o que cada propósito aceita, como dado: `upload`, de uma pessoa, e `issued`,
  da plataforma, ambos até 30 MB), o balde privado `firm-files` com o limite do maior propósito, e `docs.files` com o
  nome, o estado (reservado, guardado, recusado), o prazo da reserva, a medida e o motivo da recusa.
  - `api.file_reserve` confere o escritório, o propósito, o nome, o tipo declarado e o tamanho, nunca numa visita de
    suporte, audita e agenda o vencimento. Um tipo que o navegador não soube dizer não é recusa: os bytes decidem.
  - A reserva dura 125 minutos, mais que as duas horas da URL de envio, para nenhum byte chegar depois de a reserva ser
    esquecida (`file_reservation_minutes`).
  - `api.file_finish` enfileira a medida (`docs.file_measure`, raia `core`); o trabalhador lê primeiro a ficha, recusa
    sem ler o que passa do limite do propósito, mede o resto e o banco decide guardar ou recusar
    (`worker.file_measured`).
  - Os bytes de um arquivo recusado, de uma reserva vencida (`docs.expire_reservation`, que espera a medida em curso) e
    de um arquivo devolvido (`docs.take_back_upload`) saem por `ops.storage_remove`, que só remove o caminho que nenhuma
    linha reservada ou guardada nomeia. Devolver é apagar a linha: o que nomeia um arquivo o segura por chave
    estrangeira com `on delete restrict`, e a recusa da chave é a resposta "em uso".
- **O app:** `domains/documentos` (`startUpload`, que reserva e só depois assina, de modo que uma falha do Storage
  deixa a reserva vencer sozinha; `finishUpload`; `readFileToOpen`) e `GET /api/arquivos/[id]`, que lê a linha pela
  sessão e manda o navegador a uma URL de um minuto, sem cache nem referrer. `src/infra/storage.ts` é o único que lê
  `SUPABASE_SECRET_KEY`; sem ela, o Storage recusa tudo e a medida morre com `storage_refused`, que alerta o operador.
- **Provas:** `tests/docs/arquivos.sql` (44 asserções com dois escritórios) e `arquivos.costura.test.ts` (o envio de
  ponta a ponta com o trabalhador; a página renomeada recusada e removida; o tamanho que passa do propósito; nada
  enviado; a chave recusada). O teste do e-mail esperava ler o aviso logo depois de levantar o alerta, e uma batida do
  trabalhador pode estar com o alerta na mão nesse instante: agora ele espera o aviso.
- **Falta:** a tela de envio vem com o kit, depois do D2; a rede que acha bytes sem registro, deixados por uma queda,
  vem com a moldura de `ops.reconcile`. A CA-055 e a CA-056 ficam abertas até lá.

## 2026-12-09 · Os conciliadores: o que a fila perdeu volta a ela (0010)

A fila nunca é a verdade (regra 6; PLANO 4.5): cada tipo por evento ou por instante guardado nomeia a consulta de
conjunto que pergunta de novo, às linhas do próprio domínio, o que está devido e não tem trabalho, e o enfileira.

- **O catálogo:** `ops.job_kinds` ganha `trigger` (E, I, P) e `reconciler` (um `regprocedure`, que o seed gerado
  escreve e o cast confere). O gerador recusa um tipo por evento ou por instante sem a sua rede, e um periódico com
  uma; o teste do registro e o pgTAP conferem o mesmo.
- **Por evento, de hora em hora:** `ops.reconcile` (periódico, raia `maintenance`) roda primeiro sem chave e enfileira
  um `ops.reconcile` por tipo por evento, com a chave do tipo, para que cada um rode, falhe e fique registrado sozinho
  (`worker.reconcile`). As três redes de agora: a medida que uma pessoa finalizou e a fila perdeu
  (`docs.files.finished_at`, gravado pelo `file_finish`); o e-mail de um aviso ainda reservado, até
  `notice_reconcile_hours` (24); e os bytes sem registro (CA-056): um objeto do balde `firm-files`, no formato de um
  arquivo de escritório, com mais de uma hora e que nenhuma linha nomeia, no máximo mil por hora, removido por
  `ops.storage_remove`, que ainda pergunta ao banco antes de apagar.
- **Por instante, a cada batida:** o `tick` sonda o índice parcial de cada tipo por instante do processo
  (`worker.reconcile_instants`): a reserva vencida e o arquivo devolvível cujo instante passou. O instante de devolver
  agora é guardado (`docs.files.take_back_at`), e o `file_take_back` espera por ele se rodar antes; um arquivo em uso
  perde o instante, para nenhuma rede o trazer de volta. Um arquivo de um propósito que não devolve nada nunca é
  devolvido, qualquer que seja o trabalho que o nomeie (antes, era).
- **Um trabalho morto espera o operador:** a rede só enfileira o assunto que não tem trabalho em estado nenhum. O que
  ela acha conta o alerta `work_reconciled`, e o operador recebe um e-mail, no máximo um por tipo por hora.
- **O aviso guarda os seus números:** `ops.outbound_notices.params` (ids e números, nunca dado de pessoa) e
  `private.notice_reserve(..., p_params)`, para que o e-mail cujo trabalho se perdeu seja escrito de novo só pela
  linha; o renderizador lê o aviso, não o trabalho.
- **Provas:** `tests/ops/conciliadores.sql` (27 asserções, dois escritórios) e um teste de costura em que a medida que
  a fila perdeu volta pela rede e o arquivo é guardado. O teste do despertar lia o registro da execução no instante em
  que o tratador rodava, antes do commit do trabalhador: agora espera o registro.
- **Falta de F0 nesta moldura:** `ops.attention_reconcile` e `ops.partitions`. A CA-056 fica aberta até a tela e a
  caminhada.

## 2026-12-09 · O conferente da atenção (0011) e as tabelas de acréscimo por mês (0012)

Com isto, a moldura de F0 do que roda sozinho fica inteira: as redes da fila (0010), o conferente da atenção e as
partições.

- **O conferente da atenção (0011):** cada tipo de `ref.attention_kinds` nomeia o seu predicado (`predicate`, um
  `regprocedure`), a função que responde, das linhas do próprio domínio, todo assunto que deve estar aberto agora, no
  formato do tipo `ops.attention_due`. `ops.attention_reconcile`, de hora em hora, abre um trabalho por tipo, e cada um
  compara as linhas do tipo com o predicado, para todos os escritórios numa instrução só: abre o que falta, fecha o
  que não espera mais e corrige o que mudou, sem mexer no `since`. As marcas dos escritórios andam, e as telas leem de
  novo. Qualquer correção quer dizer que um comando deixou de abrir ou fechar a sua linha: o operador recebe o alerta
  `attention_reconciled`, com quantas foram abertas, fechadas e corrigidas. Como um tipo nomeia uma função, os tipos de
  atenção passam a ser declarados nos seeds do domínio, que rodam depois das funções. O catálogo segue vazio; o pgTAP
  recusa um tipo sem predicado ou com um predicado de outro formato.
- **As partições (0012):** `ops.audit_events` e `ops.job_runs` foram recriadas particionadas por mês (UTC), com o
  instante na chave primária, as linhas copiadas com os seus ids e as tabelas antigas apagadas; o plano pedia isso
  desde o primeiro dia, e o 0003 e o 0004 tinham criado as duas sem partição. `ref.partitions` diz quais tabelas, quantos
  meses à frente existem (três) e por quanto tempo um mês fica: a trilha, até o dono definir o prazo (D10); as
  execuções, 30 dias. `ops.partitions`, diário, faz os meses à frente e apaga inteiro o mês vencido, com espera de
  trava de 3 s. `ops.access_events` e `analytics.usage_events` nascem particionadas em F1: o pgTAP recusa uma tabela
  particionada fora de `ref.partitions`.
- **O migrador:** recriar uma tabela leva junto os gatilhos, as políticas e as concessões que os arquivos
  reaplicáveis prendem a ela, e esses arquivos só voltavam quando o seu texto mudava. Agora, quando uma migração
  numerada é aplicada, todo gatilho, política e concessão é aplicado de novo (são idempotentes), como as concessões já
  voltavam quando uma função mudava; um teste do migrador recria uma tabela particionada e confere que tudo voltou.
- **Provas:** `tests/ops/conferente.sql` (14 asserções, dois escritórios) e `tests/ops/particoes.sql` (13: o
  catálogo, os meses, a trilha que continua só de acréscimo e lida só pelo próprio escritório, e o tipo diário que faz
  e apaga meses uma vez). 267 asserções em 13 arquivos.

## 2026-12-09 · A conferência do que uma mudança toca, e o custo de escrita das marcas (medida 8)

- **`npm run conferir`** (`scripts/conferir.mjs`): os arquivos mudados desde onde o ramo saiu de `origin/main`,
  com commit ou não, escolhem quais passos da CI rodam, na ordem dos jobs, e a primeira falha para o resto. O lint e o
  prettier só nos arquivos mudados, os testes de unidade só os que importam o que mudou (`vitest related`), o pgTAP e
  a costura quando o banco ou o código do trabalhador mudam, o build e a medida do JavaScript de cada rota quando muda
  o que uma página baixa. Uma mudança no banco conferiu em 90 s, com o modelo do banco refeito; o plano pede menos de
  2 minutos. `npm run conferir -- --plano` só diz os passos; `npm run ci:verify` roda tudo, como os três jobs. Na
  raiz, `dev`, `build` e `start` levam ao app.
- **Medida 8, o custo de escrita das marcas** (`scripts/medidas/marcas-escrita.mjs`, detalhe em `docs/medidas-f0.md`):
  o gatilho rodava duas instruções dinâmicas por escrita, cada uma planejada de novo; numa só, a sobrecarga de uma
  linha caiu de 3 a 4 ms para 0,2 a 0,4 ms no p95, a da importação de 5.000 linhas de 3,5 para cerca de 2,5 vezes, e
  a perda de commits por segundo com 8 e 16 escritores de 40% a 50% para 20% a 48%. O orçamento ficou em
  `budgets.json` (`marks`).

## 2026-12-09 · O registro do que é provisório

- **`docs/temporario.json`** (seção 4.8, item 12.15): oito entradas, cada uma com quem a encerra (o dono, o usuário
  ou uma fase), a decisão do plano quando há, a condição de fim, a data de rever e os caminhos que saem junto: o
  `/inicio` de prova, a casca logada sem moldura e a página do kit só com as marcas (D2), o site de uma linha (F8), a
  paleta provisória (D12), o e-mail em memória sem o Resend (D11), o trabalhador sem a chave S3 do Storage e a entrega
  do trabalhador e das migrações a mão enquanto o job `dev` não tem os segredos.
- **`scripts/check-temporario.mjs`**, em `npm run harness:check` (o pre-commit e a CI): a data vencida é um aviso,
  nunca uma falha, para que a espera do dono não trave uma sessão; falha a entrada malformada, a decisão que a tabela
  do plano não tem e o caminho que não existe mais, porque quem tira o provisório tira a entrada no mesmo commit. Dez
  testes em `scripts/check-temporario.test.mjs`, em `npm run harness:test`. A linha no console do operador vem em F1.
- **`npm run ci:verify`** inteiro, os três jobs da CI nesta máquina, passou em 236 s.

## 2026-12-09 · O contador de viagens por carregador

- **`counted()` no módulo `db`** (`apps/web/src/infra/db.ts`): um `AsyncLocalStorage` conta cada transação que
  `read`, `write` e `asServer` abrem dentro do trabalho embrulhado, e fora dele não conta nada. Cada transação é uma
  ida com tudo encadeado e o seu commit, então as transações são as viagens.
- **O teste** (`apps/web/src/infra/viagens.costura.test.ts`, na costura): abre o `index.ts` de cada domínio, chama
  cada função que ele exporta pelo módulo `db` de verdade contra o Postgres embutido, com uma pessoa inventada num
  escritório inventado, e confere cada uma contra `budgets.json` (`trips`: um carregador 1 transação, uma ação 1, uma
  exceção com o seu número e o porquê). Uma função de uma porta que a tabela do teste não chama falha o teste, e com
  ela uma exceção de função que não existe. Hoje: `readMarks`, `readKit` e `readFileToOpen` com 1; `reserveUpload`,
  `startUpload` e `finishUpload` com 1. Com o orçamento dos carregadores posto em 0, os três falharam, como deviam.

## 2026-12-09 · As decisões do dono, uma por arquivo

- **`docs/decisoes/`**: as 46 decisões da seção 3 do `docs/PRODUCT.md`, uma por arquivo
  (`<data>-<assunto>.md`, com `data`, `titulo` e, quando há, `substitui` ou `substitui_em_parte`), cada uma com o texto
  da linha da tabela sem mudança; o que o resumo antigo do `CLAUDE.md` dizia a mais (os papéis do escritório, o
  passageiro sem conta, a empresa sem sócios advogados, o protocolo assistido, as regras escritas dos tribunais nas
  três formas, a regra do lint dos livros, a publicação por `/admin/modulos`) entrou no arquivo da decisão, marcado
  "Do resumo do `CLAUDE.md`". As referências que perderam a tabela ("seção 6", "abaixo") apontam agora para o
  documento. O índice `docs/decisoes/README.md` é gerado (`npm run decisoes`) e diz o que substituiu cada uma: seis
  substituídas em parte.
- **Os resumos:** a seção 3 do `docs/PRODUCT.md` virou a lista das 46, com a data e o título ligado ao arquivo; a
  seção "Product decisions the code assumes" do `CLAUDE.md` resume o que o código precisa guardar, com os links, e o
  `CLAUDE.md` caiu de 39.669 para cerca de 35.000 caracteres.
- **`scripts/decisoes.mjs --check`**, em `npm run harness:check`: falha o arquivo malformado, a decisão que substitui
  uma que não existe ou uma posterior, o link do `CLAUDE.md`, do `docs/PRODUCT.md`, das regras ou de outra decisão que
  cita uma decisão que não existe, uma decisão que o `docs/PRODUCT.md` deixa fora e o índice desatualizado. Seis
  testes em `scripts/decisoes.test.mjs`; à mão, um link morto no `CLAUDE.md` e uma decisão tirada da pasta falharam.

## 2026-12-09 · As medidas 6 e 14

- **Medida 6 (fechada):** o TypeScript 7.0.2 confere o `apps/web` novo em 1,2 s com 136 MB, contra 10,0 s e 318 MB
  do 6.0.3; o `typecheck` e a CI ficam com o 7.
- **Medida 14 (fechada):** `scripts/medidas/memoria-worktree.mjs` mede uma worktree em uso (o Postgres embutido, o
  `next dev` com as rotas compiladas e o `tsc`): 0,7 a 0,85 GB, com a máquina em 0,7 a 1,3 GB livres. Cabe um
  `next dev` e um Postgres por vez; o detalhe e a regra estão em `docs/medidas-f0.md`, e a U6 é do usuário.

## 2026-12-09 · O job `dev` da CI, à espera dos segredos

- **`.github/workflows/pipeline.yml`, o job `dev`:** num push ao `main` que muda o banco ou o trabalhador
  (`packages/`, `scripts/db/`, `infra/`, `apps/web/worker/`, `apps/web/src/infra/` ou `domains/`, o lockfile), depois
  de `checar` e `banco`, aplica a migração do `main` ao projeto Free e entrega o trabalhador do commit ao VPS por
  `receber.sh`, uma entrega por vez. Sem `DEV_DATABASE_URL`, `VPS_DEV_DEPLOY_KEY` e `VPS_KNOWN_HOSTS`, deixa um aviso
  e não faz nada.
- **`scripts/db/migrate-dev.mjs`** lê a URL de `DEV_DATABASE_URL` quando o ambiente a tem (a CI), com a mesma
  conferência do pooler e sem imprimir o valor; nesta máquina continua lendo o `.env.local`.
- **Do usuário:** a chave de entrega e os três segredos. A tentativa de criar a chave daqui foi recusada pelo modo
  automático, e a seção 3 do plano já dá esse passo ao usuário.

## 2026-12-10 · Os arquivos de ponta a ponta, com a chave S3 no trabalhador

- **A caminhada** (`scripts/medidas/arquivos.mjs`) passou inteira contra o projeto Free, com o trabalhador do VPS:
  reserva, envio, medida em 744 ms com o hash certo, o outro escritório sem a linha, o download com os mesmos bytes, a
  página renomeada para `.pdf` rejeitada e os bytes dela fora do balde em 143 ms.
- **As respostas do S3 do Supabase** ao que falta (`scripts/medidas/s3-respostas.mjs`, que não escreve nada): um `GET`
  num balde que não existe responde `NoSuchKey`, como um arquivo que falta. O leitor S3 de `@onejur/storage` passou a
  confirmar o balde por `HeadBucket` (uma vez por leitor) antes de dizer que um arquivo falta, e as respostas gravadas
  entraram no teste de contrato (37 testes).
- Saiu de `docs/temporario.json` a entrada do trabalhador sem a chave S3.

## 2026-12-10 · O nome é OneJur, e o job dev entrega sozinho

- **O nome.** O usuário corrigiu o nome em 2026-12-10: OneJur, e não Onejuri, que se escrevia desde 2026-12-08. A
  troca foi feita em tudo o que tinha o nome: o `BRAND`, os textos, os documentos (este histórico inclusive), o escopo
  dos pacotes (`@onejur/*`), o plugin do lint (`onejur/fronteiras`), a pasta do alocador de migrações
  (`<git common dir>/onejur`), o `User-Agent` do trabalhador e a chave de idempotência dos avisos. Fica como estava só o
  que já foi aplicado num banco: o arquivo e o texto das migrações 0006 e 0007 e a linha da 0006 em `NUMEROS.md`. O
  teste das regras de texto recusa "Onejur", "ONEJUR", "One Jur" e a grafia antiga, e deixa `onejur` minúsculo, o do
  domínio. Quatro arquivos de `docs/decisoes/` trocaram de nome com ele.
- **No VPS.** A pasta passou a `/opt/onejur`, o projeto do compose a `onejur-dev` (o contêiner `onejur-dev-worker-1`), o
  `receber.sh` e o `compose.yml` do repositório foram instalados com o hash conferido e o comando forçado da chave de
  entrega aponta para `/opt/onejur/receber.sh dev`.
- **O job dev.** Criados a chave de entrega restrita (`restrict,command="/opt/onejur/receber.sh dev"`, no
  `authorized_keys` do usuário `one`, sem cópia nesta máquina) e os segredos `DEV_DATABASE_URL`, `VPS_DEV_DEPLOY_KEY` e
  `VPS_KNOWN_HOSTS` do repositório. O push de `bc58764` foi a primeira entrega da CI: o migrador aplicou 0 migrações e 0
  objetos repetíveis e o trabalhador subiu no commit do push. Saiu de `docs/temporario.json` a entrega a mão.

## 2026-12-10 · As decisões de antes de F1

- O usuário aceitou em 2026-12-10 as recomendações do plano para D1, D2, D3, D4, D5, D6 (o monitor de voo só como
  recurso de faixa), D8, D10 (o mecanismo; os prazos de guarda com o jurídico antes de F9), D41, D43 e D44. Cada uma
  ganhou o seu arquivo em `docs/decisoes/`, a linha na seção 3 do `docs/PRODUCT.md` e a resposta na tabela 14.1 do
  plano; saíram da lista de decisões abertas do produto. Da D4 falta dizer quem são as duas pessoas operadoras.
- Com a D2, o canvas do kit e das telas de referência está aprovado, com o aviso "o OneJur está fazendo" que não segura
  a tela: o kit, a moldura da área logada e a página do kit, o resto de F0, deixam de esperar.

## 2026-12-10 · O VPS refeito do zero, e o que sobrava do ONE apagado

- **As sessões do WhatsApp.** Antes do reset, as duas sessões do OpenWA ligadas a números reais foram desligadas pelo
  logout: a do Orkestree, que o usuário descontinuou (as coisas dele saem sem aviso), e a do ONE antigo, com só o
  OpenWA subido, sem o resto da pilha, e parado de novo. Nenhum celular ficou ligado ao servidor.
- **O VPS, reinstalado pelo usuário** com o Ubuntu 24.04 e a chave do Claude no root, foi preparado por
  `scripts/vps/preparar.mjs`, que leva `infra/vps/preparar.sh` e os arquivos de um commit (nunca os da árvore de
  trabalho) e confere o hash de cada um no servidor:
  - `base`: atualizações, SSH só por chave, o firewall só com o SSH aberto, o Docker do repositório do Docker com as
    peças do modo sem root, o daemon com root desligado, e os controladores de CPU e memória delegados a cada usuário;
  - `projeto onejur`: o usuário `onejur` com o seu próprio Docker sem root (um projeto nunca entra no grupo `docker`,
    que valeria root, e o projeto do usuário que entra no lugar do Orkestree segue o mesmo passo);
  - `onejur dev`: `/opt/onejur/dev`, com `receber.sh` e o `compose.yml` do root, só leitura para `onejur`;
  - `segredos`: o papel `worker_login` com senha nova e o `worker.env` do `onejur`, com a chave S3;
  - `chave-ci`: uma chave de entrega nova presa a `receber.sh dev` no usuário `onejur`, e os segredos
    `VPS_DEV_DEPLOY_KEY` e `VPS_KNOWN_HOSTS` trocados (a chave do servidor mudou com o reset);
  - `entrega`: o trabalhador construído aqui e entregue por `receber.sh`.
- **O que o reset mostrou:** com o Docker sem root, o usuário 1001 do contêiner é um id subordinado e lê o pacote como
  qualquer outro usuário, por isso `receber.sh` deixa a versão legível (a pasta do ambiente, em 750, segura os outros
  usuários do servidor) e passou a trabalhar da própria pasta, de onde quer que seja chamado. O trabalhador subiu com o
  limite de 512 MB e de uma CPU aplicados e fez a sonda de saúde e as partições; o push de `672c889` foi entregue pelo
  job `dev` com o usuário `onejur`.
- **D49, em parte:** as sementes conferidas contra o manifesto (33 tabelas, 11.264 linhas, todos os hashes iguais), o
  projeto Supabase antigo (`One Platform`, us-east-1) apagado pela CLI e a cópia local
  `C:\AppsProjects\_backup-one-2026-12-08` apagada, sem nenhuma junção dentro dela. Faltam o projeto Vercel antigo, o
  app do Inngest e as chaves antigas revogadas na origem.
- **D4:** um operador por enquanto, indicado pelo usuário; o segundo quando ele o indicar.
- **D11 saiu do plano:** o domínio e a busca do nome no INPI são da gestão do projeto, não do desenvolvimento. O código
  lê o domínio como configuração, e o que depende dele (o remetente, os PSC, os sites dos escritórios) espera esse dado.

## 2026-12-10 · O kit e a moldura da área logada (o resto de F0)

- **Os tokens nas três raízes.** `globals.css` lê `common.css` e `blue.css` de `@onejur/design-tokens` e só dá nome aos
  tokens para o Tailwind 4 (`bg-background-paper`, `text-text-primary`, `border-grey-100`, `rounded-xl`), com a paleta
  do próprio Tailwind desligada, para uma tela não cair num cinza ou num azul que a identidade não tem; as tintas de
  fundo (`bg-primary-tint`, `bg-warning-tint`) misturam a cor com o papel, e as palavras ficam nas cores de texto. A
  Urbanist entra por `next/font` em cada layout raiz (`src/ui/font.ts`), servida pelo próprio app, e a escala de
  tamanhos é a do canvas (13, 14, 15, 18, 22, 26, 32 e 40 pixels).
- **O kit em `src/ui/`**, desenhado como no canvas aprovado (D2), em componentes de servidor com ilhas só onde há
  interação: `Button` e `ButtonLink`, `IconButton`, `Badge`, `Chip`, `Avatar`, `Field`, `Card`, `CardTitle`,
  `SectionTitle`, `NumberCard`, `CardFailed` (com `RetryButton`, que lê a página de novo), `EmptyState`, `Notice`,
  `StateLine` ("o OneJur está fazendo", que não segura a tela), `PageHeader` com `InfoHint` (a dica de até 200
  caracteres atrás de um botão de verdade), `AttentionList`, `Skeleton`, `CardSkeleton`, `PageSkeleton`, `LiveLine`
  ("Conferido às" e "Não foi possível conferir desde", com "Tentar de novo"), `Drawer` (o diálogo modal do navegador),
  `NavLink`, `Shell` e `Logo`. As palavras do kit estão no seu catálogo (`src/ui/messages.pt-BR.json`); uma ilha recebe
  do servidor só o texto que mostra. Os ícones são do Phosphor pela entrada de servidor, e os nomes que são dado (o
  ícone de um tipo de atenção) passam por `src/ui/icons-by-name.tsx`, que nenhuma ilha importa. Os outros componentes
  da lista de 4.6 (as tabelas, os gráficos, o mapa, o calendário, o assistente de configuração, as abas) entram com a
  primeira tela que precisar de cada um.
- **A vida da tela numa ilha só.** `LiveMarks` virou `LiveRoot` (`src/infra/live/live-root.tsx`), que segura a área
  logada inteira: segue os tópicos que a moldura mostra (a contagem do sino, os nomes) mais os que cada parte da página
  declara com `LiveTopics`, relê a página quando um deles anda ou quando o atraso do trabalhador muda, e diz à
  `LiveLine` quando a tela foi conferida e, se a conferência falha, desde quando.
- **A moldura** é o layout de `(app)/(casca)`: o menu (só o Início por enquanto: um item entra com a sua página,
  registrado em `docs/temporario.json`), o cabeçalho com o nome do escritório, o sino com quantas coisas esperam a
  pessoa e as iniciais dela, e a linha "o OneJur está atrasado". O nome do escritório e o da pessoa vêm de
  `api.my_frame()`, lida com `my_viewer` e as marcas numa transação (`readFrame`), com o seu teste de dois escritórios.
  Quem não entrou, ou cuja sessão acabou, é mandado para entrar no próprio layout, acima de toda fronteira de
  carregamento, para a resposta ser um redirecionamento de verdade; cada rota tem o seu `loading.tsx` com
  `PageSkeleton`.
- **A gaveta do que espera.** O sino leva a `/espera`; de uma página da área logada, a rota interceptada
  `@gaveta/(.)espera` abre a lista na gaveta por cima da página, lida só nesse momento; o endereço aberto por si mostra
  a página inteira. A lista junta as linhas de atenção (`api.my_attention`) e os avisos do sino (`api.my_bell`), com as
  palavras do catálogo de cada domínio pela `message_key` (`src/infra/messages.ts`, o único arquivo que o lint deixa ler
  o catálogo de um domínio); uma linha sem palavras ainda é listada, em palavras gerais, para a lista nunca discordar
  da contagem. Abrir a lista marca os avisos como vistos (`bellSeen`).
- **A página do kit** (`/kit`, só com `KIT_PAGE=on`) desenha cada parte nos estados do canvas, dentro da moldura, com
  dados inventados e sem sessão. A CI a serve com `KIT_PAGE=on` e mede nela o JavaScript da casca: 201,9 kB, abaixo dos
  230 kB de `budgets.json`; a entrada passou a 178,7 kB com o campo e o botão do kit. O início, a entrada, a página da
  sessão e a página do site foram refeitos com o kit.
- **Os testes:** a regra de texto passou a ler também o kit e as telas dos domínios, e o seu catálogo; o leitor de
  catálogos conhece todo domínio que tem um; as horas e os dias contam no fuso de São Paulo; a lista do que espera diz o
  que venceu, o que vence hoje e amanhã, e só segue o link de um aviso dentro do app; o contador de viagens conta
  `readFrame`, `readWaiting` e `bellSeen`, e deixa de fora as telas de um domínio, que leem o que um leitor lhes deu.
- **A tela viva, provada no projeto de desenvolvimento** depois do push (o job `dev` aplicou `api.my_frame()`), com
  uma pessoa e um escritório inventados, apagados no fim: o `/inicio` sem sessão leva à entrada; depois de entrar, a
  moldura mostra o escritório, as iniciais, o sino ("nada agora") e o "Conferido às"; o sino abre a gaveta por cima do
  início, que a lê só então, e o Escape a fecha de volta ao início; o escritório renomeado por fora da aba apareceu no
  cabeçalho 1 segundo depois, sem recarregar e sem nenhuma consulta de reserva, pelo canal do Realtime depois da dobra
  do trabalhador no VPS. O teste achou um defeito, corrigido: com a gaveta aberta o endereço é `/espera`, e o menu
  perdia a marca da página de baixo; `NavLink` guarda a página sob um endereço que se abre por cima (`over`).

## 2026-12-10 · F1, a porta: o convite, o segundo fator de todos e o operador

A primeira parte de F1 (`docs/PLANO.md` 6), sobre as decisões D3, D4 e D5 aceitas no mesmo dia.

- **O banco (0013).** `core.invitations` guarda os dois convites numa tabela: o do operador para fundar um escritório
  (`found`, sem escritório ainda, D5) e o de quem gerencia para entrar nele (`join`). O link de cada um é uma linha de
  `core.access_links` pelo assunto, guardada só como hash: um para copiar na hora e um em cada e-mail; cancelar o
  convite fecha todos. `ops.operators` substitui a marca de superadministrador. O segundo fator passou a ser de todos
  (D3): `private.aal_ok()` só deixa ler dado de escritório numa sessão AAL2, e `api.my_viewer()` diz `factor_due` (tem
  fator e não o usou) ou `factor_missing` (precisa cadastrar um), além de `operator`. Os comandos `api.found_firm`,
  `api.accept_invitation`, `api.invite`, `api.revoke_invitation` e a leitura `api.my_invitations` conferem a sessão
  viva, o AAL2, o e-mail confirmado igual ao convidado e o escritório; `api.invitation_preview` é lida pelo papel do
  servidor, nunca por `anon`. As funções do operador (`admin.invite_founder`, `admin.revoke_founding`,
  `admin.founding_invitations`) são definidoras que perguntam `private.operator_ok()` (operador, AAL2, sessão viva), e o
  servidor só assume o papel `operator` depois de `my_viewer` dizer operador. A trilha ganhou o ator `operator`. Uma
  conta nova ganha o seu perfil pelo gatilho em `auth.users`.
- **Os testes do banco.** `core/porta.sql` (31 asserções, dois escritórios): o operador em AAL1 recusado, o convite
  lido pelo token só pelo servidor, fundar só com a conta convidada, em AAL2 e sem escritório, o convite substituído
  que deixa de abrir, B sem ver nada do que A enviou. `ops/operador.sql` é gerado do catálogo: toda função de `admin` é
  definidora, pergunta `private.operator_ok()`, só o papel `operator` a executa, e cada uma recusa um operador em AAL1.
  O fixture passou a dar fator a cada pessoa e a entrar em AAL2, como D3 pede.
- **As telas da porta**, no layout leve: `/convite/[token]` (de quem é o convite, quem convida, como quê e o e-mail
  mascarado; criar a conta com nome e senha, o e-mail lido do convite no servidor e nunca digitado; a espera da
  confirmação com reenvio depois de 60 s; a conta errada é dita, com sair), `/entrar/retorno` (o código do link vira a
  sessão; um link que não abriu leva à entrada com uma linha que diz isso), `/fator` (o segundo fator com o emissor
  OneJur: o código para ler, a chave escrita e os seis números; um fator começado e nunca confirmado é tirado antes),
  `/entrar/fator` (o desafio, de volta para onde a pessoa estava), `/comecar` (fundar o escritório do convite do
  operador, com a sua função, ou entrar no escritório que convidou; sem convite, diz que o acesso começa por um),
  `/senha` e `/senha/nova` (a mesma resposta com ou sem conta). A entrada leva ao `next` interno e tem "Esqueci a
  senha". O portão da moldura segue uma regra pura (`gateFor`): fator a usar, ao desafio; fator a cadastrar, ao
  `/fator`; sem escritório, ao `/comecar`; o operador, ao console. O cabeçalho ganhou o menu da pessoa com "Sair".
- **O console do operador** (`/admin`), com moldura própria: convidar um endereço para fundar um escritório, com o
  link para copiar, e a lista dos convites com o estado e cancelar. Quem não é operador recebe 404.
- **O contador de viagens** conta as novas leituras e comandos, e passou a aceitar o que não abre transação (as regras,
  as palavras, as chamadas ao serviço de entrada), exigindo zero.
- Fica para as próximas partes de F1: a equipe (`/equipe`, com os convites para copiar e o teto de assentos), o passo
  a passo, as configurações, a assinatura, o cofre, a visita, as trilhas e a privacidade. A conta de operador do
  usuário nasce quando houver um endereço hospedado para usá-la (a U8 ou F9); até lá o console é provado com um
  operador inventado.
- **A caminhada viva da porta** (2026-12-10, no projeto de desenvolvimento, com pessoas inventadas e apagadas no fim):
  a operadora inventada entra, cadastra o fator e chega ao console; convida um endereço, o link volta para copiar e a
  lista diz "Aberto"; o link aberto na conta dela diz que é de outro e-mail; no celular, a convidada vê o convite com o
  endereço mascarado, cria a conta e, como o projeto não pede confirmação, o servidor a leva direto ao fator; de volta
  ao convite, ele reconhece a conta; depois do fator, `/comecar` traz o nome do escritório, ela funda como titular e a
  moldura nomeia o escritório; `/admin` responde 404 para ela; a lista da operadora diz "Usado"; sair e entrar de novo
  pede o desafio, um código errado é dito em palavras e o certo leva ao início. Nenhum erro de página. O aviso por
  e-mail do convite ficou "skipped", porque o trabalhador ainda não tem o endereço do app (`APP_ORIGIN`).
- **O que a caminhada achou e foi corrigido.** As declarações da sessão não traziam o e-mail, e o convite dizia "conta
  de outro e-mail" à própria convidada logo depois de criar a conta: `currentClaims()` passou a trazer o endereço (o
  banco nunca confia nele; `private.my_email()` lê o confirmado da conta). A ida ao fator depois de criar a conta
  dependia de um efeito no navegador que a página, redesenhada com a sessão nova, desmontava antes: agora o servidor
  redireciona. O seletor de função repetia o rótulo como texto de escolha; agora diz "Escolha". E apagar a conta de
  quem já agiu falhava: `ops.audit_events.actor_id` apontava para o perfil com `on delete set null`, que é uma
  alteração da trilha, e a trilha recusa toda alteração. A migração 0014 tira essa chave (como já era em
  `ops.entity_events`): a linha fica como foi escrita e o id deixa de nomear alguém, porque a D10 guarda a auditoria
  enquanto o escritório é cliente e 5 anos depois. `ops/auditoria.sql` prova que a conta sai e o evento fica.

## 2026-12-10 · F1, a equipe: as pessoas, os papéis, os convites com os assentos e o que o escritório pode

- **O banco (0015).** O esquema `billing` nasce com `billing.plans`, os planos como dado (regra 4), e
  `core.firm_entitlements`, o que cada escritório pode, guardado quando muda (E6): o plano, os limites copiados dele, os
  módulos, até quando e de onde (`founding`, `courtesy`, `subscription`). O único plano por ora é a Cortesia, que todo
  escritório fundado pelo convite do operador recebe (D5; a configuração `founding_plan`), com 10 assentos provisórios
  até os termos comerciais (D7, no registro do provisório). `api.found_firm` grava o que o escritório pode;
  `api.invite` e `api.accept_invitation` contam as pessoas e os convites abertos sob a trava da equipe
  (`private.team_lock`) e recusam `seats_full` acima do teto (`private.seats_max`), no convite e de novo no aceite,
  com a pessoa já dentro. Os atos da equipe: `api.set_member_function` (quem gerencia; um administrador só a própria e
  a dos membros), `api.set_member_role` (só o titular), `api.remove_member` (nunca o titular, nunca a si mesmo; um
  administrador só membros), `api.leave_firm` (o titular passa a titularidade antes) e `api.transfer_ownership` (o
  titular; o anterior fica administrador). Cada um com a trilha, e quem gerencia avisado no sino quando alguém sai ou
  é tirado, sem nome no aviso; o novo titular avisado também. As leituras `api.my_team`, `api.team_invitations` (só
  quem gerencia) e `api.my_seats`.
- **Os testes do banco.** `core/equipe.sql` (42 asserções, dois escritórios): a equipe lida por todo membro e por
  ninguém de B, nada em AAL1, os convites só para quem gerencia, os assentos no convite (o mesmo endereço substitui sem
  contar duas vezes) e no aceite, cada regra de quem pode mudar o quê, quem é avisado e quem não, a transferência com
  um titular só, e a trilha de cada ato. `core/porta.sql` prova que o escritório fundado recebe a Cortesia.
- **A tela `/equipe`**, no menu, para toda pessoa do escritório: as pessoas com o papel e a função, "Você" na própria
  linha, e o "⋯" de cada linha só com os atos que a pessoa pode (`teamActions`, regra pura testada que espelha o
  banco, que continua decidindo); cada ato confirmado num diálogo que diz o que muda, a recusa dita no diálogo. Quem
  gerencia vê os assentos ("4 de 10 lugares em uso, contando os convites abertos · Cortesia"), "Convidar", que abre o
  painel lateral (`/equipe/convidar`, interceptado pela gaveta; o endereço sozinho mostra a página), com o link para
  copiar, e os convites abertos com "Cancelar o convite" no "⋯". Com os assentos cheios, o botão sai e uma linha diz
  como liberar um. O kit ganhou `Dialog`, a pergunta na frente da pessoa.
- A lista não mostra quem tem segundo fator, como a do ONE: com a D3, ninguém entra num escritório sem ele. Ficam para
  depois da ID-019 o fim das custódias, da extensão e da leitura do DJEN de quem sai (o cofre de F1 e F6) e, da
  ID-016, quem decide pelo escritório (um sócio ou, sem sócio, quem gerencia), que entra com a primeira decisão que o
  pede.
- **O CI que deixou a 0015 de fora.** O push 586f962 falhou no `checar` (o teste das regras de texto leu como texto o
  código de `team-parts.tsx` entre dois elementos; corrigido em 183723e, com tudo decidido antes do primeiro
  elemento), e o job dev, pulado com ele, não voltou no push seguinte: comparava o push com o anterior, e 183723e não
  mudava arquivo do banco. A 0015 só chegou ao projeto de desenvolvimento quando a caminhada a pediu. O job passou a
  comparar com a última execução de main que passou (353c43e), e uma mudança no próprio fluxo também o roda. A
  conferência local (`scripts/conferir.mjs`) passou a rodar sempre os testes que leem os arquivos do app (as regras
  de texto e as mensagens), que o `vitest related` nunca acha.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um escritório e duas pessoas inventadas, apagados no fim:
  a titular cadastra o fator, chega a `/equipe` pelo menu e vê "1 de 10 lugares em uso"; "Convidar" abre o painel
  sobre a equipe, o convite volta com o link para copiar, e Escape fecha o painel e volta à equipe, que lista o convite
  aberto e "2 de 10"; a pessoa convidada, num celular, abre o link, cria a conta, cadastra o fator, entra no
  escritório e lê a equipe como membro, sem "Convidar" e só com o próprio "⋯"; a titular muda a função para
  Controladoria e a torna administradora, cada uma confirmada num diálogo; a pessoa sai do escritório e volta a
  `/comecar`; o sino da titular diz "Uma pessoa saiu da equipe.", sem nome, e a equipe volta a um lugar em uso. Nenhum
  erro de página. Uma vez, na primeira volta, a foto da página do membro saiu com o esqueleto de carregamento depois de
  a página já ter desenhado as linhas; nas três voltas seguintes, olhando a página por três segundos, não se repetiu.

## 2026-12-10 · F1, as configurações: a conta de cada pessoa e os dados do escritório

- **O banco (0016).** `core.person_settings` (o WhatsApp de cada pessoa, `55` com DDD e celular, o fuso e as novidades
  por e-mail), `core.bar_registrations` (as inscrições na OAB, da pessoa: uma principal, uma por estado, cada número
  de uma pessoa só) e `core.firm_profile` (onde o escritório está, o e-mail profissional e a inscrição da sociedade, o
  endereço inteiro ou nenhum). Os comandos: `api.set_my_profile`, `api.set_my_whatsapp` (nunca o número de um colega,
  conferido sob a trava da equipe), `api.set_my_news`, `api.add_bar_registration` e `api.remove_bar_registration`,
  `api.rename_firm` e `api.set_firm_office` (quem gerencia), cada recusa com o seu código e cada ato na trilha com os
  campos, nunca os valores; as leituras `my_profile()`, `my_bar_registrations()` e `firm_profile_view()`.
  `private.mark_firm` move a marca do escritório: `firm_profile` marca `configuracao`, um nome novo e as inscrições
  marcam `equipe`. `core/configuracoes.sql`, 50 asserções com dois escritórios.
- **`@onejur/fields`**, os campos do Brasil como regras puras (CPF, CNPJ, telefone, celular, CEP, OAB, os 27 estados)
  e o endereço de um CEP atrás de um adaptador (ViaCEP, perguntado pelo servidor do OneJur; o falso; o teste de
  contrato com respostas gravadas). `ADDRESS_LOOKUP=off` põe o falso no lugar.
- **As telas.** `/settings` com o menu "Sua conta" e "Escritório" (no celular, cada grupo numa linha, os links
  quebrando, a página da pessoa sempre à vista) e "Configurações" no menu principal. Perfil: nome e fuso, e-mail,
  "Mudar a senha" (a senha nova volta ao perfil, que diz que foi salva), o WhatsApp com máscara (o aviso enquanto
  falta), as novidades num interruptor e "Sair do escritório", que saiu do "⋯" da equipe; o titular lê que passa a
  titularidade antes. Segurança: o fator com o dia do cadastro e "Trocar o aparelho", em que o código de hoje vale
  até o novo responder e só então o antigo sai. Atuação profissional: as inscrições, a principal primeiro, incluídas
  no painel lateral (a primeira já como principal) e tiradas no "⋯". Dados do escritório: o nome, o endereço como a
  procuração o escreve, o e-mail e a inscrição da sociedade, com o aviso enquanto não há endereço; "Mudar" abre o
  painel, em que o CEP preenche rua, bairro, cidade e estado, que continuam editáveis; quem não gerencia lê, sem
  "Mudar", e o painel aberto pelo endereço não lhe oferece o formulário.
- **O que a caminhada achou: o formulário apagava o que a pessoa digitou.** Com o React 19, um `<form action>`
  devolve os campos não controlados ao valor de abertura assim que a ação volta, também quando ela volta com uma
  recusa, e um select volta à opção com que abriu: o perfil mostrava "Horário de Brasília" ao lado de "Salvo." com
  Manaus salvo no banco, e todo e-mail recusado (a entrada, o convite) voltava em branco. O kit ganhou `useKeptForm`
  (`ui/kept-form.ts`): envia pelo `onSubmit` dentro de uma transição, que não limpa nada, e mantém o `action` para a
  página cujo script ainda não carregou; o convite se limpa quando o link volta, pronto para o próximo; só o código
  do segundo fator continua limpando para uma nova tentativa. Todos os formulários que levam texto passaram a usá-lo.
  A lição foi para o `product-screen` e o exemplo para `.claude/rules/app-ux.md`.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um escritório, uma titular e um membro inventados,
  apagados no fim, 34 conferências: o menu leva ao Perfil; nome e fuso salvos e mostrados, e salvar de novo diz "Nada
  mudou."; um WhatsApp curto recusado no campo, o bom guardado com o 55; o interruptor desligado fica desligado depois
  de ler de novo; a senha nova volta ao perfil; um código errado não troca o aparelho, o certo deixa um fator só; a
  primeira inscrição entra como principal e a lista mostra "OAB/GO 12.345", uma segunda em GO é recusada no estado,
  "OAB/SP 99.001-A" entra como suplementar e sai pelo "⋯"; o CEP 01001-000 preenche o endereço, e a página mostra o
  endereço, a inscrição da sociedade e o nome novo; o membro, num celular, lê os dados sem "Mudar" e sai do
  escritório pelo perfil; a titular entra de novo com a senha e o aparelho novos. Nenhum erro de página. O CI aplicou
  a 0016 no projeto de desenvolvimento (18a4f13).

## 2026-12-10 · F1, o console dos escritórios: o dossiê, os módulos e o escritório de teste

- **O banco (0017).** `ref.modules` (Direito do Passageiro, Direito Previdenciário e Direito Trabalhista, os três "em
  breve" até o código de cada um existir), `core.firm_modules` (o módulo que o operador deu a um escritório, quem deu e
  quando) e `core.firm_entitlements.test_since`. As leituras do operador: `admin.firms(filtro, busca, página)`, com os
  totais de cada ladrilho e a página de 50 numa leitura, cada palavra da busca no nome, no titular ou no e-mail;
  `admin.firm_account(id)`, a conta, a equipe e os convites abertos; `admin.firm_modules(id)`. Os comandos
  `admin.set_firm_module` e `admin.set_test_firm`, cada um com nota de 8 a 500 caracteres na trilha, um módulo "em
  breve" recusado. `ops/console_escritorios.sql`, 31 asserções.
- **As telas.** O console ganhou o seu menu: Escritórios e Convites para fundar (que saiu de `/admin` para
  `/admin/convites`); `/admin` leva aos escritórios. A lista: cinco ladrilhos que filtram e contam pelas mesmas marcas
  das linhas, a busca e as páginas no endereço, cada linha com a origem, "Teste" e "Parado", o titular, as contagens e
  a última entrada da equipe. O dossiê: a conta com "Marcar como de teste", a equipe, os convites abertos e os módulos
  numa leitura própria, cada módulo dado ou tirado pelo "⋯". O diálogo de confirmação do kit pede a nota quando o ato
  a pede (`MenuAct.note`), e o kit ganhou `TextAreaField`.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador, dois escritórios e as suas pessoas
  inventados, apagados no fim, e o Direito do Passageiro aberto só durante a caminhada, 29 conferências: a titular
  que abre o console recebe 404 e não vê escritório; o operador entra nos escritórios, a busca pelo marcador acha os
  dois, o escritório sem entrada há 40 dias aparece parado, o nome da titular com o marcador acha só o dela; o dossiê
  mostra a cortesia de fundação, a titular primeiro, o convite aberto e os três módulos em breve; uma nota de cinco
  letras não passa do diálogo, a boa marca o teste no banco e na trilha, com a nota; o módulo dado e tirado chega ao
  banco e à trilha; o ladrilho "De teste" lista só o marcado; um endereço que não é escritório e um escritório que não
  existe dão 404; as duas páginas cabem num celular, sem erro de página. Ela achou "1 pessoas" e "1 convites abertos"
  (cada contagem passou a ter o seu singular) e, no celular, o quinto ladrilho sozinho na sua linha ("Todos" ocupa a
  linha inteira, os outros quatro ficam dois a dois). Achou também o escritório inventado da caminhada das
  configurações, que a limpeza daquela vez não apagou: apagado. O CI aplicou a 0017 no projeto de desenvolvimento
  (6decd4f).

## 2026-12-10 · F1, a visita de suporte e a autorização do escritório

- **O banco (0018, 0019).** `core.support_authorizations` (uma aberta por escritório; uma nova fecha a anterior) e
  `ops.support_visits` (presa à sessão AAL2 verificada do operador, uma por vez, com a autorização sob a qual veio).
  `private.visit_enter()`, na primeira linha de `api.my_viewer()`: para a sessão do operador com uma visita viva presa
  a ela, a transação vira somente leitura e as claims passam a ser as da pessoa, então o Postgres recusa toda escrita
  (25006), sem gatilho nem conferência em cada função; `private.session_alive()` confere a visita, o operador e a
  sessão dele. Os comandos `api.grant_support_access(horas, nota)` (quem gerencia a conta ou é sócio, de 1 hora ao
  teto da configuração, 168, nota até 300), `api.end_support_access()`, a leitura `api.support_access()` (se pode
  entrar, quem deixou, até quando e as 10 últimas visitas com a pessoa e o motivo, nunca o operador),
  `admin.open_visit(pessoa, motivo)` (motivo de 8 a 500; nunca a si, a outro operador nem a quem não tem escritório; só
  com autorização em vigor; a pessoa avisada no sino) e `admin.end_visit()`. O fim do acesso e o da visita são
  instantes guardados (0019): `core.support_access_lapse` e `ops.support_visit_lapse` fecham a linha na hora, cada um
  com a sua rede, e o cartão e a lista abertos numa tela se movem pela marca `suporte`. `ops/visita.sql`, 55
  asserções, entre elas a de que toda tabela do catálogo recusa uma inserção numa visita.
- **O servidor e as telas.** `write()` e `operatorWrite()` recusam `in_visit` antes de abrir a transação; o serviço de
  login, que age sobre a conta do operador, recusa numa visita o fator, o aparelho novo e a senha; encerrar a visita
  lê fora dela (`operatorBeyondVisit`), e sair da conta encerra a visita antes. A faixa da visita no topo da casca
  diz a pessoa, o escritório, "Nada é gravado." e a hora do fim, com "Encerrar a visita", que volta ao dossiê; o
  console fica fechado durante a visita. No dossiê, "Entrar como" no "⋯" de cada pessoa, com o motivo, só quando o
  escritório deixou, e o fato "Suporte" diz até quando. Em Configurações, "Acesso do suporte": por quanto tempo e a
  nota, mudar o prazo, encerrar, e as visitas; quem não gerencia lê e não muda. Segurança, numa visita, diz que o
  segundo fator da pessoa não aparece nem muda.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador, um escritório, uma titular e um membro
  inventados, apagados no fim, 39 conferências: a titular abre o acesso por 4 horas com uma nota, e a nota continua no
  campo; o membro, num celular, lê que o suporte pode entrar e não acha como mudar; o dossiê diz até quando e oferece
  "Entrar como", cujo diálogo nomeia a pessoa; a visita leva ao Início da pessoa com a faixa (no celular também), o
  Perfil mostra o nome dela, salvar é recusado em palavras com o que foi digitado mantido e o banco guarda o nome de
  antes; Segurança não mostra fator nem troca de aparelho; o console espera o fim da visita; o membro lê no sino que o
  suporte entrou, com o motivo; a lista das visitas mostra a visita com o motivo e nunca o nome do operador; encerrar
  volta ao dossiê, e a trilha tem a autorização, o começo e o fim; encerrado o acesso, o dossiê não oferece visita; e
  sair da conta no meio de uma visita a encerra. Nenhum erro de página. Ela achou que salvar numa visita dizia "Não foi
  possível salvar.": cada página só listava as próprias recusas. As palavras das recusas que qualquer comando pode
  dar (a visita, a sessão, o escritório, o dado inválido) passaram a vir de uma lista de cada domínio
  (`identityRefusals`, `operatorRefusals`), e a lição foi para o `product-screen`. O CI aplicou a 0018 no projeto de
  desenvolvimento (0ef7cab).

## 2026-12-10 · F1, o pedido de acesso do suporte

- **O banco (0020).** `ops.support_requests` (um aberto por escritório, motivo de 8 a 300, fechado como `granted`,
  `declined` ou `replaced`). `admin.request_support_access(escritório, motivo)`: o operador em AAL2, recusado enquanto
  o escritório já deixa o suporte entrar; um pedido novo substitui o aberto. O trabalho `core.support_request` abre a
  linha de atenção para quem decide pelo escritório e reserva um e-mail para cada um, uma vez por pedido e pessoa, com
  a sua rede e o predicado da conferência de hora em hora. Um tipo de atenção ganhou a página que o responde
  (`ref.attention_kinds.place`), e a necessidade `decides` (titular, admin ou sócio). `api.decline_support_request()`
  responde "agora não"; deixar o suporte entrar responde ao pedido; as duas tiram a linha. `api.support_access()` traz
  o pedido aberto com o motivo, nunca o nome do operador; `admin.firm_account` traz o último e como fechou.
  `ops/pedido_de_acesso.sql`, 44 asserções.
- **As telas.** No dossiê, "Pedir acesso" (ou "Pedir de novo") com o motivo, e o fato "Suporte" diz o pedido esperando
  ou o "agora não" do escritório. Em "O que espera você", a linha "O suporte do OneJur pede para entrar no escritório"
  abre o Acesso do suporte, que diz quando e por quê, com "Agora não" para quem decide; quem não decide lê o pedido e
  quem responde.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador, um escritório, uma titular e um membro
  inventados, apagados no fim, 32 conferências: um motivo de cinco letras não sai do diálogo; o pedido chega ao banco
  e o dossiê diz que espera o escritório; o trabalhador no VPS abriu a linha e reservou um e-mail, só para a titular;
  ela acha o pedido no que espera por ela, a linha abre a página, que diz quando, por quê e o que fazer, sem o nome
  do operador; o membro, num celular, lê o pedido, não responde e não acha nada esperando por ele; "Agora não" fecha o
  pedido, tira a linha e o dossiê diz a resposta; o operador pede de novo e deixar o suporte entrar responde ao
  pedido; a trilha tem os dois pedidos, o "agora não" e a autorização. Nenhum erro de página. Ela achou o membro
  lendo duas vezes que só quem gerencia ou é sócio decide: ficou uma frase. O e-mail ficou reservado e não saiu,
  porque o trabalhador ainda não tem o endereço do app (`APP_ORIGIN`), como o do convite.

## 2026-12-10 · F1, os atos do operador sobre uma pessoa: zerar o segundo fator e bloquear a conta

- **O banco.** `admin.reset_factors(pessoa, motivo)` tira todos os fatores e encerra as sessões da pessoa, então a
  próxima entrada pede um fator novo antes de qualquer página (D3); fica na trilha com os fatores achados e os
  tirados, e no sino da pessoa. `admin.set_blocked(pessoa, sim ou não, motivo)` marca a conta banida no serviço de
  login (cem anos, como o serviço escreve um banimento sem fim) e encerra as sessões na mesma transação, então a
  próxima requisição da pessoa é recusada por `private.session_alive()` e o serviço recusa uma entrada nova;
  desbloquear tira a marca. Os dois em AAL2, com motivo de 8 a 500, nunca na própria conta nem na de outro operador
  (o fator de um operador é o roteiro de emergência, OP-054). Sem migração: o que muda são funções. O projeto
  hospedado aceita que as funções do banco escrevam as tabelas do serviço de login. `ops/atos_sobre_pessoa.sql`, 25
  asserções.
- **A tela.** No dossiê, o "⋯" de cada pessoa que não é operador traz "Entrar como" (quando o escritório deixou),
  "Zerar o segundo fator" (quando ela tem um) e "Bloquear a conta" ou "Desbloquear a conta", cada um com o motivo; a
  conta bloqueada se lê "Conta bloqueada", nunca uma data cem anos à frente.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador, um escritório, uma titular e um membro
  inventados, apagados no fim, 20 conferências, rodada duas vezes: o menu do membro oferece zerar e bloquear e,
  sem a autorização do escritório, nenhuma visita; bloquear marca o banimento no serviço, encerra as sessões, a
  próxima página do membro vai à entrada e uma entrada nova é recusada em palavras; desbloqueado, ele entra com a
  senha e o fator; zerar o fator encerra a sessão, a entrada seguinte pede o fator novo antes do início, e o sino
  diz por quê; a trilha do escritório tem o bloqueio, o desbloqueio e o fator zerado, pelo operador. Nenhum erro de
  página. Quem está bloqueado lê "Não foi possível entrar agora. Tente de novo.", as palavras de uma falha qualquer:
  o serviço de login confere o banimento antes da senha, e dizer "conta bloqueada" contaria a quem digita um
  endereço que ele tem conta (ID-004).

## 2026-12-10 · F1, as contas sem escritório e o papel de operador

- **O banco (0021).** `admin.accounts(filtro, busca, página)` lê, só para o operador em AAL2, as contas que não
  fundaram nem entraram num escritório, paginadas no servidor: criada em, última entrada, confirmada, bloqueada,
  provedor de login, quantos fatores, se é operador, os convites esperando no e-mail dela e se é a própria conta;
  os filtros "Todas", "Com convite esperando", "Nunca entraram" e "Operadores", contados de uma vez sobre a mesma
  busca. Só a conta, nunca conteúdo. `admin.set_operator(pessoa, sim ou não, nota)` dá ou tira o papel: dar grava
  quem deu, quando e a nota em `ops.operators`; tirar marca quem tirou e quando e encerra as visitas abertas daquele
  operador. Recusa a própria conta, quem não existe e quem é de um escritório (o operador não pertence a escritório);
  dentro de uma visita nada se escreve. O primeiro operador segue nascendo por SQL rodado como `postgres`, que é
  também a volta se o conjunto ficasse vazio. `ops/contas_sem_escritorio.sql`, 21 asserções.
- **A tela.** `/admin/contas`, "Contas sem escritório" no menu do console: os quatro filtros como quadros que contam
  e abrem a lista que contam, a busca guardada entre eles, e cada conta numa linha com os fatos dela; o "⋯" de cada
  uma traz tornar operador ou tirar o papel, zerar o segundo fator e bloquear ou desbloquear, cada um com o motivo;
  a do próprio operador diz "Você" e não tem menu, e a de outro operador só tem tirar o papel.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador e três contas inventadas (uma com um
  convite para fundar esperando), apagados no fim, 18 conferências: a busca acha as quatro, os quadros contam um
  convite esperando e um operador e abrem a lista que contam; a linha do operador diz "Você" sem menu; dar o papel
  a uma conta grava quem deu e a nota, e ela, num celular, entra no console com o fator novo, sem a lista passar da
  largura; tirado o papel, a próxima página do console dela é um 404; bloquear pela lista diz "Conta bloqueada"; a
  trilha tem o papel dado, o tirado e o bloqueio, pelo operador. Nenhum erro de página.

## 2026-12-10 · F1, a trilha de entradas e o console das trilhas

- **O banco (0022).** `ops.access_events`, só de acréscimo e particionada por mês desde o primeiro dia, guarda cada
  sessão que o serviço de login abre (a pessoa, a sessão, o endereço, o agente do navegador) e, numa linha própria, o
  momento em que essa sessão passou do segundo fator: o serviço abre a sessão em aal1 e só a sobe depois do código, então
  a linha da entrada sozinha diria sempre aal1 (o ONE antigo dizia). Dois gatilhos em `auth.sessions` (ao abrir e ao
  subir o nível), que o projeto hospedado aceitou como o de `auth.users`; uma falha da gravação nunca derruba uma
  entrada, só conta um alerta do banco, sem dado pessoal. A pessoa fica num id sem chave que apague em cascata: o
  registro de um acesso sobrevive à conta até o mês sair (Marco Civil, art. 15; LGPD, art. 16, I). O mês sai inteiro
  depois de 12 meses (`ref.partitions`), o recomendado em D10 enquanto o jurídico não confirma, antes de F9. Ninguém de
  um escritório lê a tabela: a pessoa lê as suas por `api.my_access_trail(página)`, com as visitas do suporte à própria
  conta e sem o nome do operador (D43); o operador lê todas por `admin.access_events(busca, página)` e a trilha do que
  foi feito por `admin.audit_events(busca, página, escritório)`, cinquenta por página no banco, cada palavra da busca
  precisando aparecer. `ops/trilha_de_entradas.sql`, 24 asserções; `ops/console_de_trilhas.sql`, 18.
- **O endereço e o aparelho de quem entra.** A entrada, o segundo fator e a volta de um link rodam no servidor, numa
  ação, então o serviço de login veria o endereço e o agente deste servidor em toda entrada. O cliente do serviço
  (`infra/session.ts`) passa adiante o endereço que a borda do Vercel escreve (`x-real-ip`, ou o primeiro de
  `x-forwarded-for`) e o agente do navegador; o serviço grava o primeiro endereço de `x-forwarded-for`, o que a
  caminhada confirmou no projeto hospedado.
- **As telas.** Em Segurança, "Atividade recente": cada entrada com o aparelho ("Chrome no Windows", lido do agente por
  uma regra pura com teste), a data, o IP, se passou do código do segundo fator e qual é esta sessão, e cada visita do
  suporte, vinte por página, com o que fazer se uma entrada não é sua. No console, "Trilhas", com duas abas pelo
  endereço: "O que foi feito", com o que cada ação significa, o autor, o escritório e o que o evento guardou, e
  "Entradas"; o dossiê abre a trilha só do seu escritório.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador, um escritório e uma titular inventados,
  apagados no fim com as suas entradas, 19 conferências: a titular entra num computador e cadastra o fator, e num
  celular para no código; o banco tem a entrada, o fator e a entrada do celular, com o agente e o endereço de cada
  navegador, nunca os do servidor; Segurança lista as duas, a mais nova primeiro, com "Esta sessão" no computador e
  "Parou no código do segundo fator" no celular, e cabe num celular; o operador abre pelo dossiê a trilha do escritório,
  com o ato do escritório, depois a de todos, e acha pela busca as duas entradas dela. Nenhum erro de página. Ela achou
  as palavras cortadas no meio num celular ("iPho ne"), porque a linha do e-mail, do aparelho e do IP quebrava em
  qualquer letra: quebra só o que não cabe, e a lição foi para o `product-screen`.

## 2026-12-10 · F1, o roteiro de emergência do operador

- **O banco.** Duas funções em `private` sem permissão para nenhum papel, então só o dono, `postgres`, as roda (o editor
  de SQL do Supabase roda como ele): `private.emergency_operator_factors(e-mail, motivo)` tira os fatores e as sessões
  de um operador trancado fora, só de um operador, porque o fator de qualquer outra pessoa é o ato do operador no
  console; e `private.emergency_first_operator(e-mail, nota)` dá o papel só enquanto nenhum operador opera, nunca a
  uma pessoa de escritório, o primeiro operador e a volta se nenhum sobrar. Cada uma deixa a sua linha na trilha, pelo
  sistema, com o motivo ou a nota e o papel do banco que rodou. Sem migração: funções e as duas ações da trilha.
  `ops/emergencia_do_operador.sql`, 17 asserções, entre elas a de que nenhum papel do app, do trabalhador ou do
  operador executa as duas.
- **O roteiro escrito** em `docs/operacao/emergencia-do-operador.md`: quando usar e quando não, a confirmação da pessoa
  por um canal fora da plataforma, o SQL de cada caso, as recusas, o que a pessoa vê depois e onde conferir a trilha.
- **O console nomeia em quem se agiu.** A linha da trilha de um ato sobre uma pessoa ou um escritório diz o nome dela,
  enquanto existe, no lugar do id (`admin.audit_events`, uma asserção a mais no console das trilhas).
- **O ensaio** no projeto de desenvolvimento, com um operador inventado, apagado no fim, 10 conferências: no console com
  o fator, ele "perde o aparelho"; o roteiro, rodado como `postgres`, tira o fator e a sessão; o caminho do primeiro
  operador recusa porque há um operador; a página aberta do console vai à entrada; com a senha, a plataforma pede um
  aparelho novo e o console abre; a trilha tem a linha do sistema, com o motivo e `postgres`. D4 segue esperando a
  segunda conta de operador, que o dono indica.

## 2026-12-10 · F1, a assinatura do escritório, o console de cobrança e o indicador do plano

- **O fornecedor.** `@onejur/billing`: a assinatura recorrente em reais (mensal ou anual, Pix ou cartão, dinheiro em
  centavos), o Asaas pela API v3 escrita à mão e o dublê em memória, que também faz o lado do fornecedor (pagar,
  vencer, estornar, renovar, apagar, cada um devolvendo o corpo do webhook). O Asaas não documenta chave de
  idempotência, então uma chamada repetida adota o que a primeira fez. Escrito da referência do Asaas, lida em
  2026-12-10; nada rodou ainda no sandbox (ID-A03).
- **O banco (0023).** Quem paga (`billing.billing_profiles`), a assinatura desde o checkout (em checkout, ativa,
  atrasada, cancelada, abandonada, uma em curso por escritório), as cobranças, os eventos do fornecedor uma vez pelo id
  (`billing.webhook_inbox`) e a cortesia do operador (`billing.courtesies`); um plano pode ter preço anual.
  `private.billing_settle` regrava o que o escritório pode a partir da assinatura que ainda segura o plano (com a
  carência de `billing_grace_days`), senão a cortesia, senão o piso, e enfileira o próximo instante em que muda. A rota
  do webhook confere o token em tempo constante, grava o evento e enfileira `billing.event` na mesma transação, e
  responde 503 com o banco fora; o trabalhador aplica os eventos em qualquer ordem e abandona o checkout que ninguém
  pagou depois de `checkout_hours`. O provedor do app é o Asaas com `ASAAS_API_KEY`, ou o dublê onde
  `BILLING_FAKE=1`; sem nenhum, nada começa. `billing/assinatura.sql`, 78 asserções.
- **As telas do escritório.** `/assinatura`, fora das configurações: o plano (o primeiro à venda já escolhido), o
  período quando há os dois, Pix ou cartão e quem paga (o CPF ou CNPJ conferido enquanto se digita), e o pagamento: o
  código Pix com a imagem e o copia e cola, ou a página segura do cartão; o checkout aberto espera no cartão dele, com
  o prazo em que se desfaz sozinho e o jeito de desistir. "Plano e pagamentos" (`/settings/plano`): o plano de agora e
  de onde vem, os limites, a assinatura com o estado, a mudança de plano e o cancelamento com o motivo num menu,
  desfazer o cancelamento, a cobrança atrasada com o jeito de pagar, as cobranças e quem paga, mudado num painel ao
  lado. Com o dublê, o pagamento é simulado ali mesmo, dito como simulado, e as faturas dele, que não levam a lugar
  nenhum, não aparecem. As duas seguem a marca `cobranca`.
- **O console.** `/admin/cobranca`: os planos com o preço por mês e por ano, se estão à venda, os lugares e quantos
  escritórios e assinaturas têm; o plano é escrito ou mudado no formulário ao lado, e um limite novo chega na hora aos
  escritórios do plano. O dossiê ganha a cobrança: a assinatura e a cortesia, dar uma cortesia (um plano por 30, 90 ou
  365 dias, ou sem fim, com o motivo) e encerrá-la; com assinatura em curso, a cortesia não é oferecida e o dossiê diz
  por quê. `admin.billing_plans`, `save_plan`, `give_courtesy` e `end_courtesy`, cada ato na trilha;
  `billing/console.sql`, 38 asserções.
- **O indicador do plano** fecha o menu: "Plano {nome}", que abre "Plano e pagamentos", e, enquanto o escritório não
  compra, "Ver os planos". O nome vem com `api.my_frame`, por chave em `private.plan_name`, porque uma pessoa não lê
  tabela de `billing`; `core/moldura.sql`, 11 asserções.
- **A caminhada ao vivo** no projeto de desenvolvimento, com o dublê no app e o trabalhador de desenvolvimento
  aplicando os eventos, um operador, dois escritórios e três pessoas inventados, apagados no fim com os planos, 63
  conferências: o operador grava dois planos à venda; um advogado lê que só quem gerencia assina e vê o indicador; a
  titular abre um checkout por cartão e desiste, abre outro por Pix, copia o código, deixa a cobrança vencer, paga, e
  a tela muda sozinha para o plano comprado, com o indicador; muda quem paga no painel, muda de plano, cancela e
  desfaz; uma renovação vence como chegaria do fornecedor e a página muda sozinha para o atraso; as duas telas cabem num
  celular; o operador lê a assinatura atrasada no dossiê, dá uma cortesia a outro escritório e a encerra. Nenhum erro
  de página. Ela achou três defeitos, corrigidos: a cobrança do checkout desistido seguia "Em aberto", como se o
  escritório devesse (o `billing_view` diz "Cancelada" a cobrança não paga de uma assinatura que terminou, e o espelho
  guarda o que o fornecedor disse); no atraso, a linha de espera dizia "o plano começa"; e num celular o estado da
  assinatura cobria o título do cartão (a cabeça de um cartão quebra a linha).
- **Falta**, na assinatura: os cupons (D6), a medição de uso com os avisos (ID-054), o aviso de fim de período de um
  plano anual (ID-055), os e-mails de assinatura ativa e cancelada (ID-050) e a rodada no sandbox do Asaas, que espera a
  conta do usuário.

## 2026-12-10 · F1, os cupons da assinatura

- **O banco (0024).** `billing.coupons`: o código (letras maiúsculas, números, `_` e `-`), uma porcentagem de 1 a 99
  ou um valor em centavos, os planos que nomeia (nenhum: todos), as cobranças com desconto (nenhuma: todas), os usos no
  máximo, o último instante, ligado ou não, e o motivo. A assinatura guarda o cupom, o preço do plano
  (`list_cents`) e as cobranças com desconto; `value_cents` é o que o fornecedor cobra. `api.coupon_check` diz a quem
  gerencia o que um cupom dá e o preço com ele de cada plano à venda que cobre; `checkout_begin` trava o cupom, recusa
  o que passou do prazo, foi usado todas as vezes ou não vale para o plano e o período, e abre o checkout com o preço
  com desconto (nunca abaixo de `billing_min_charge_cents`, R$ 5,00, configuração); um checkout desistido devolve o
  uso. Paga a última cobrança com desconto, o trabalhador enfileira `billing.coupon_end`, que leva o preço do plano ao
  fornecedor (`changeValue`, as cobranças pendentes junto) e então à assinatura, com a linha na trilha; mudar de plano
  tira o cupom. O operador escreve os cupons em `admin.save_coupon` e os lê com os usos em `admin.billing_coupons`.
  `billing/cupons.sql`, 44 asserções.
- **As telas.** Em `/assinatura`, o campo do cupom, aplicado pelo botão ou pelo Enter: o que ele dá numa linha, o
  preço com o cupom em cada plano que cobre, "depois, R$ 199,00 por mês" quando o desconto acaba, e "O cupom não vale
  para este plano" nos outros; um código digitado e não aplicado vai com a compra mesmo assim. O cartão do pagamento
  diz o cupom e o preço depois dele. "Plano e pagamentos" diz o cupom, quantas cobranças ainda têm desconto e o preço
  do plano; a mudança de plano avisa que o cupom deixa de valer. Em `/admin/cobranca`, os cupons com o desconto, as
  cobranças, os planos, os usos, o prazo e se está ligado, e o formulário que escreve um novo ou muda o escolhido
  (`?cupom=`), o código fixo; o dossiê nomeia o cupom da assinatura. As contagens do console dizem "1 escritório", "1
  assinatura" e "1 uso" no singular.
- **A caminhada ao vivo** no projeto de desenvolvimento, com o dublê no app e o trabalhador de desenvolvimento
  aplicando os eventos, um operador, um escritório, uma pessoa e um plano inventados, apagados no fim com o cupom, 30
  conferências: o operador lê o cartão vazio, tem 150% recusado ao lado do campo sem perder o que digitou, grava um
  cupom de 10% nas duas primeiras cobranças, o lê na lista e o abre para mudar sem mudar nada; a titular tenta um
  código que não existe, aplica o cupom em letras minúsculas pelo Enter, lê R$ 179,10 por mês (R$ 1.791,00 por ano)
  e "depois, R$ 199,00 por mês", compra por Pix pelo preço com o cupom e paga; "Plano e pagamentos" diz o cupom com
  mais uma cobrança de desconto e o preço do plano, e o dossiê nomeia o cupom; paga a segunda cobrança, chegada como
  chegaria do fornecedor, o preço do plano volta sozinho, com a linha na trilha, e as duas telas deixam de dizer o
  cupom; a lista conta um uso; o console cabe num celular. Nenhum erro de página. Ela achou um defeito, corrigido: as
  contagens do console diziam "1 escritórios" e "1 usos".
- **Falta**, na assinatura: a medição de uso com os avisos (ID-054), o aviso de fim de período de um plano anual
  (ID-055), os e-mails de assinatura ativa e cancelada (ID-050), suspender e reativar uma assinatura (OP-032) e a
  rodada no sandbox do Asaas, que espera a conta do usuário.

## 2026-12-10 · F1, os e-mails da assinatura

- **Os dois e-mails** (ID-050), pelo caminho dos avisos: cada pessoa que gerencia a conta do escritório (a titular e
  os administradores, nunca um membro) recebe um quando o checkout é pago, porque com Pix ninguém do escritório está
  na tela nessa hora, e um quando a assinatura termina, com o motivo: pedido pelo escritório, na hora ou no fim que ele
  marcou; o pagamento atrasado, quando o fornecedor encerra uma assinatura em atraso; ou só o fim, quando o fornecedor
  encerra por outro motivo. Uma renovação não manda nada. `private.billing_mail` reserva um por assinatura, tipo e
  pessoa; o trabalhador lê de novo `worker.billing_mail_facts` e não escreve a quem deixou de gerenciar o escritório.
  O do fim diz o que o escritório tem depois: o período já pago que segue, uma cortesia com o último dia, ou o piso.
  Sem `APP_ORIGIN`, o e-mail sai sem o botão, porque diz por si o que aconteceu. `billing/avisos.sql`, 23 asserções; a
  costura escreve os dois a partir do banco embutido.
- **A conferência ao vivo** no projeto de desenvolvimento, com um escritório, uma titular e um plano inventados,
  apagados no fim: um pagamento e depois o fim pelo fornecedor, chegados como o webhook os guardaria; o trabalhador de
  desenvolvimento os aplicou e mandou os dois e-mails pelo fornecedor em memória, porque a VPS não tem a chave do
  Resend.

## 2026-12-10 · F1, a visão geral do console

- **A visão geral** (OP-004): `/admin` deixou de mandar à lista de escritórios e abre nos números da plataforma,
  "Visão geral" primeira no menu. `admin.platform_numbers()` os conta numa leitura, a cada vez, de propósito, porque o
  operador lê pouco: a receita por mês pelo preço vendido de cada assinatura viva (ativa ou atrasada), a anual dividida
  por 12, e o recebido nos últimos 30 dias, os dois só do Asaas, com as assinaturas no dublê ditas numa linha à parte e
  fora das somas; as assinaturas ativas; os escritórios e os novos em 30 dias; os com entrada de alguém da equipe em 7
  dias, uma visita de suporte não contando; as pessoas, sem os operadores, e as novas; as contas sem escritório, contadas
  como a sua lista as conta; e os convites abertos. Um cartão que conta uma lista a abre. O aviso dos escritórios com o
  pagamento atrasado, quando há algum, leva à lista de escritórios no filtro novo "Pagamento atrasado" (OP-005), com o
  ladrilho e a marca na linha pelas mesmas marcas. Embaixo, um atalho para cada console. `ops/visao_geral.sql`, 16
  asserções, com dois escritórios e a recusa a quem não é operador.
- **A caminhada ao vivo** no projeto de desenvolvimento, com um operador, um escritório com a assinatura atrasada no
  dublê e uma pessoa sem escritório inventados, apagados no fim, 15 conferências: o console abre na visão geral, marcada
  no menu; os escritórios e as contas sem escritório batem com o banco; o aviso diz o atrasado e abre a lista no filtro,
  com o escritório, a marca na linha e o ladrilho contando o mesmo; a linha das simuladas aparece; o cartão das contas
  sem escritório abre a lista que conta o mesmo; as duas páginas cabem num celular; nenhum erro de página.
- **Falta**, no console: os suspensos no aviso, com suspender e reativar (OP-032, que espera o dono), e os leads (D13).

## 2026-12-11 · F1, a exclusão de uma conta

- **A exclusão a pedido** (OP-016; D10: a exclusão por pedido, executada pelo operador): o menu de cada pessoa, no
  dossiê e nas contas sem escritório, abre `/admin/contas/[id]/excluir`. A página diz a conta, o que sai com ela e o
  que fica, e, quando a exclusão é recusada, por quê: a própria conta do operador, a de outro operador, ou a titular de
  um escritório com outras pessoas, que passa a titularidade antes. A confirmação pede o e-mail da conta digitado de
  novo e o motivo; um e-mail errado é dito ao lado do campo, sem perder o motivo. O resultado aparece no lugar e fica
  na tela depois que a página é lida de novo sem a conta.
- **No banco**, `admin.delete_account` e a prévia `admin.account_deletion`, com as recusas. A única pessoa de um
  escritório leva o escritório com ela, a trilha dele incluída. Enquanto ele tem assinatura em curso, a chamada só
  responde qual é, sem apagar nada; o servidor a encerra no fornecedor e chama de novo nomeando-a, então nada é apagado
  enquanto o fornecedor ainda poderia cobrar, e uma recusa dele não apaga nada. Uma pessoa entre outras sai, e o
  escritório guarda o que ela fez e diz na trilha que a conta foi excluída. Os arquivos vão para a fila na mesma
  transação (`ops.storage_remove`, sem escritório), e os bytes saem quando nenhuma linha os nomeia. O registro das
  entradas fica pelo prazo dele. A trilha da plataforma guarda o ato com o motivo, as contagens e o e-mail só como
  hash. `ops/exclusao_de_conta.sql`, 33 asserções, com dois escritórios.
- **A caminhada ao vivo** no projeto de desenvolvimento, com o dublê no app e o trabalhador de desenvolvimento rodando
  a fila, um operador, dois escritórios, uma assinatura simulada, um arquivo de verdade no Storage e uma pessoa sem
  escritório inventados, apagados no fim, 35 conferências, duas vezes:
  - a titular de um escritório com outra pessoa é recusada com o porquê e sem formulário;
  - o membro tem um e-mail errado recusado ao lado do campo, e então sai, com o escritório ficando;
  - a única pessoa de um escritório sai com ele e com a assinatura, e o trabalhador tirou os bytes do Storage;
  - lida de novo, a página diz que a conta não existe mais;
  - a conta sem escritório sai pela lista;
  - a trilha da plataforma tem as três exclusões, sem endereço, e o console das trilhas as lê;
  - a página cabe num celular.

  O projeto hospedado aceitou apagar a conta do login por SQL. A caminhada achou dois defeitos, corrigidos: a página
  não abria, porque o catálogo do servidor recusa um modelo sem o valor que o painel preenche no navegador; e "O
  escritório Escritório Sozinho" repetia a palavra.

- **Fica em aberto**: a D10 guarda a auditoria 5 anos depois que o escritório deixa de ser cliente, mas um escritório
  excluído a pedido leva a trilha com ele, como 0003 decidiu. Se o jurídico quiser a trilha guardada, a mudança é a
  mesma de 0014: o escritório vira um id solto na trilha.

## 2026-12-11 · F1, o cofre dos tokens e as conexões do escritório

- **O cofre** (ID-058; 4.2): `packages/connectors` (`@onejur/connectors`) sela o token de um fornecedor com AES-256-GCM
  e `VAULT_KEYS`, que nunca entra no banco, com o escritório e a conexão como dado autenticado, então um selo levado
  para outra conta não abre. Recusa pelo nome, antes de selar, a senha, o PIN, o código de uso único, a semente, o
  certificado e a chave privada; a mesma regra está no banco (`private.is_credential_name`), num gatilho que recusa o
  nome nos detalhes da conta, e num teste gerado que recusa uma coluna com esse nome em qualquer esquema. Treze testes
  do pacote, com o armazém em memória.
- **No banco** (0025): `core.connections`, a conta com o estado, a validade e os detalhes que não são segredo, e
  `custody.secrets`, os selos, num esquema que nenhum papel alcança, nem o do servidor nem o do trabalhador: só as
  funções de definidor entram. Quem gerencia o escritório começa e desliga uma conta com o segundo fator, e o token sai
  na hora. O servidor sela, lê para um propósito que fica na trilha (`simulador.send`) e relata como foi a chamada; uma
  falha é um código curto, registrado uma vez. A validade é um instante guardado (`core.connection_expire`), e a leitura
  que a encontra também descarta o token. Quando o trabalhador começa com uma versão nova de `VAULT_KEYS`,
  `custody.rekey` sela de novo o que a chave velha selou, um lote por vez; o que só uma chave retirada abria é
  descartado e a conta diz isso, para o escritório ligar de novo. As duas custódias do advogado (ID-059, ID-060) ficam
  marcadas na própria conexão, com o advogado; as portas gerais nunca as leem nem as selam de novo, e o mecanismo delas
  é a próxima peça. `core/conexoes.sql`, 72 asserções, com dois escritórios; a visita conta como recusada a tabela de
  um esquema que nenhum papel alcança.
- **A tela** `/settings/conexoes`, no grupo Escritório: cada conta com o estado em palavras (Ligada, Com falha, Vencida,
  Começando, Desligada) e o que fazer, as que pedem um ato primeiro, e "Desligar" com a pergunta e o que acontece. As
  autorizações dos advogados aparecem para o próprio advogado, os sócios e quem gerencia. Quem não gerencia lê só que
  as contas são de quem gerencia. Sem conta, o estado vazio diz o que vai aparecer ali; os cartões que ligam cada
  fornecedor chegam com os seus domínios (o WhatsApp em F4, as assinaturas em F3, a agenda em F6). A tela segue a marca
  `conexoes`.
- **A jornada** contra o banco embutido (`infra/vault.costura.test.ts`): começar, selar, abrir só para o próprio
  escritório, relatar, vencer pelo trabalhador no instante, selar de novo com a chave 2, descartar quando a chave sai e
  desligar. O contador de viagens leva a leitura e os dois atos.
- **A chave de desenvolvimento**: `node scripts/vps/preparar.mjs --host 187.53.106.93 --steps cofre` faz a chave em
  `apps/web/.env.local` quando não há, e a escreve no `worker.env` do servidor pela entrada do ssh, sem mostrá-la.
- **A caminhada ao vivo** no projeto de desenvolvimento, com o trabalhador de lá dobrando as marcas, um escritório, uma
  titular e um advogado inventados, apagados no fim, 21 conferências: o estado vazio; as contas seladas pelo servidor
  chegando pela marca, sem recarregar, cada uma com o seu estado; nenhum selo na página; desligar uma conta, com o selo
  apagado e o ato na trilha; o advogado lendo só a própria autorização; a página num celular. A caminhada mostrou as
  contas em ordem alfabética, com a vencida antes da que falhou; a ordem passou a pôr primeiro o que pede um ato.

## 2026-12-11 · F1, as duas custódias do advogado

O mecanismo das duas custódias (parity ID-059, ID-060; docs/PLANO.md 4.2 e 4.5), o que o F1 leva delas: selar, abrir
para um uso dito antes, guardar o que deu e encerrar, com o simulador. O resto (declarar o CPF, autorizar no PSC, dar
o login depois de escolher a forma de protocolar, o lote e a extensão) é de F6.

- **No pacote** (`@onejur/connectors`): `Custody`, a porta das duas. A assinatura em nuvem é o token da sessão de
  assinatura que o PSC devolve, selado com `VAULT_KEYS` por no máximo 7 dias; nunca o certificado, a chave ou os fatores.
  O login no tribunal é só login e senha (`checkCourtLogin` recusa qualquer outro campo), selado com a chave pública do
  navegador (`court.ts`: X25519 com uma chave feita para cada selo, HKDF-SHA256 e AES-256-GCM com o lugar como dado
  autenticado), de modo que o app que recebe o login não consegue lê-lo de volta; só o processo do navegador do OneJur,
  com `COURT_LOGIN_KEYS`, abre. O código do tribunal de cada lote é selado ao lote, entregue uma vez e some em dois
  minutos. Cada abertura diz antes para que é; um selo que nada abre encerra a custódia, para o advogado dar de novo. O
  servidor só sela para o advogado por quem age. 24 testes do pacote, com o armazém em memória.
- **No banco** (0026): `core.custody_uses`, cada abertura com o propósito, o pacote ou o lote, os SHA-256 dos arquivos e
  o que deu; `custody.batch_codes`, num esquema que nenhum papel alcança. `api.begin_custody`: um sócio ou advogado,
  para si, com o segundo fator. `worker.custody_store`, pelo servidor, no esquema da custódia e só para o advogado dela.
  `worker.custody_open`, só pelo trabalhador: o teste da autorização uma vez por selo e em até 15 minutos dele, a
  assinatura de um pacote pelos arquivos, o login para um lote nomeado; quem deixou de ser advogado do escritório
  encerra ali. `api.end_custody`, sem pedir o segundo fator, pelo advogado, por um sócio ou por quem gerencia;
  `worker.custody_end`, pela palavra do sistema (o PSC recusou ou mudou de endereço, o certificado sumiu, o tribunal
  recusou, a chave saiu); um gatilho em `core.memberships` encerra as custódias de quem sai ou deixa de ser advogado. O
  advogado é avisado no sino quando outra pessoa ou o sistema encerra, enquanto está no escritório. O código de um lote
  que ninguém usou some no seu instante (`custody.code_expire`). `core/custodias.sql`, 73 asserções, com dois
  escritórios; a suíte inteira, 1022.
- **A tela** `/settings/conexoes`: o cartão das autorizações dos advogados diz o que elas são, mostra cada uma com o
  tribunal ou o provedor e "Encerrar" para quem pode, com a pergunta e o que acontece; uma que o escritório ou o sistema
  encerrou fica na lista do próprio advogado, Encerrada, com o motivo, porque o sino o manda para lá.
- **A jornada** contra o banco embutido (`infra/custody.costura.test.ts`): uma advogada começa as duas, o app sela e não
  abre o login, o trabalhador abre a assinatura para os arquivos que declara, só as chaves do navegador abrem o login
  para um lote, o código é entregue uma vez, o tribunal recusa e o login acaba com o sino, uma sócia encerra a
  assinatura, e a saída do escritório encerra o login dado de novo. O contador de viagens leva os dois atos.
- **O par de chaves de desenvolvimento**: `preparar.mjs --steps cofre` faz, uma vez, o par do login no tribunal; a
  metade privada vai primeiro para `navegador.env` no servidor, que o processo do trabalhador não lê, e a pública para
  `apps/web/.env.local`.
- **A caminhada ao vivo** no projeto de desenvolvimento, com o trabalhador de lá (no commit f1e8aa2) dobrando as marcas,
  uma titular e dois advogados inventados, apagados no fim, 20 conferências: o advogado lê as três autorizações
  seladas pelo servidor, com o que elas são, o provedor ou o tribunal e "Encerrar"; nenhum selo na página; ele encerra a
  assinatura, com a pergunta e o que acontece, e ela sai da lista com o selo; a titular encerra o login do TJGO e ele o
  lê Encerrada, pelo escritório, sem recarregar, com o aviso no sino e o ato na trilha; a recusa do tribunal, pela
  palavra do sistema, chega pela marca com o que fazer; o outro advogado não lê nenhuma; a página cabe no celular. Um
  limite visto, que é da casca de F0 e não desta peça: o número do sino conta o que espera a pessoa, e um aviso novo
  aparece na gaveta sem mudar esse número.

## 2026-12-11 · F1, o passo a passo do escritório e o de cada pessoa

Os passos a passo do núcleo (parity ID-027 a ID-029, ID-031; docs/PLANO.md 4.2 e 4.6), com os passos que o F1 já tem:
Segurança, Você, O escritório, Como trabalha e Equipe. Protocolo (F6), Perfil e Roteiros (depois do executor da IA, F2),
Canais (F4), a marca e o papel timbrado entram nos seus encaixes quando forem feitos.

- **No banco** (0027): `ref.law_areas`, as 12 áreas que o OneJur conhece (a do passageiro só com o módulo);
  `core.firm_areas`, as do escritório, conhecidas ou com o nome dele, tiradas sem apagar, com o teto `areas_max` da
  faixa; `core.firm_operation`, como o escritório trabalha (estados, como chegam os clientes, casos por mês, horário,
  sábados, sistema anterior, se o OneJur cuida do financeiro, se trabalha sozinho, controladoria); `core.firm_signers`,
  quem assina o que o OneJur prepara, só sócio ou advogado com inscrição, escolhido por um sócio ou por quem gerencia, e
  que sai quando a pessoa deixa de advogar; `core.firm_setup`, quando cada passo ficou feito. Cada passo é feito por um
  fato do banco, nunca por um clique: os gatilhos em perfil, operação, áreas, quem assina, convites, pessoas, inscrições
  e WhatsApp recalculam o que falta (`private.setup_refresh`), que vira linha de atenção com o seu lugar
  (`/configurar?passo=`), escondida até o passo a passo ser respondido; o conferente `core.setup_reconcile` refaz uma
  vez por dia. Um módulo dado ao escritório traz a sua área. `my_viewer` diz qual passo a passo abre no lugar do início:
  o do escritório para quem gerencia enquanto nunca foi respondido ou falta o próprio WhatsApp, o da pessoa enquanto
  falta o WhatsApp ou a inscrição de quem advoga. `core/passo_a_passo.sql`, 63 asserções, com dois escritórios; a suíte
  inteira, 1085.
- **A tela** `/configurar`: o `SetupWizard` do kit, com os passos nomeados ao lado do cartão (o seguinte nomeado em cima,
  no celular), o que foi digitado guardado ao ir e voltar, "Continuar" que salva o passo ou diz ao lado do campo o que
  falta, e "Continuar depois" (escondido enquanto falta o WhatsApp). Você: o WhatsApp, a primeira inscrição na OAB de
  quem advoga e "Eu assino o que o OneJur prepara" para quem decide. O escritório: nome, e-mail, endereço pelo CEP e a
  inscrição da sociedade. Como trabalha: as áreas (as do módulo presas, uma do escritório incluída na hora ou pelo
  Continuar), os estados marcados pelas inscrições e pelo endereço, horário, clientes, sistema anterior, financeiro.
  Equipe: sozinho ou com equipe, o convite feito e o link copiado ali, a controladoria e quem assina entre os advogados.
  Quem não gerencia tem o seu: Segurança e Você. O kit ganhou `SetupWizard`, `ToggleChip` e `Switch`.
- **O início**: para quem gerencia, "Deixe o escritório pronto" com o progresso, cada passo que falta levando ao seu
  passo e, no fim, "O OneJur espera o primeiro caso", dito como trabalho do OneJur; a lista ao lado não repete essas
  linhas. Em `/equipe`, quem decide marca ou tira quem assina na linha da pessoa, que mostra "Assina".
- **A caminhada ao vivo** no projeto de desenvolvimento, uma titular, um advogado e uma atendente inventados, apagados no
  fim, 38 conferências: o início abre o passo a passo no passo que falta; o WhatsApp em branco é recusado ao lado do
  campo; o Continuar grava o WhatsApp, a OAB e quem assina; voltar e andar pela lista não perdem nada; o CEP preenche a
  rua; os estados vêm marcados pela OAB e pelo endereço; as áreas, a digitada e a tirada, e a operação gravadas; o
  convite feito no passo com o link para copiar; o Concluir pede a resposta da equipe e abre o início, que diz que o
  OneJur espera o primeiro caso; um endereço tirado depois volta à lista com "3 de 4 prontos" e abre o seu passo; em
  `/equipe` a titular tira o advogado de quem assina; o advogado responde o seu no celular, sem rolar para o lado; a
  atendente tem o número errado recusado. Ela achou dois defeitos, corrigidos antes do fim: os estados ficavam em
  branco quando a OAB e o endereço eram dados nos passos de antes, e quem dava o WhatsApp no último passo voltava a ele
  com "Escreva o número"; a lição geral foi para a skill `product-screen`.

## 2026-12-11 · F2, o executor de IA e o razão de cada execução

O começo de F2 (plano, seção 4.7; paridade IA-001 a IA-009): toda chamada a um modelo passa por um executor só, com as
tarefas e as versões das instruções como dado, cada execução registrada e precificada, a cota por faixa e a pausa por
provedor. Migração 0028.

- **O pacote** `packages/ai` (`@onejur/ai`): a interface `ChatProvider`; a Anthropic pelo `@anthropic-ai/sdk` 1.18.0,
  sem parâmetro de amostragem, com a saída estruturada em `output_config.format`, o esforço da versão em
  `output_config.effort`, as instruções e o conteúdo estável do escritório como dois prefixos marcados para o cache, e
  as respostas longas lidas por transmissão; o dublê que responde pelo esquema, gravado com o modelo `fake`; os erros
  como código curto, nunca a mensagem do provedor; e a execução (`runTask`): a reserva, a versão guardada na memória
  pelo id, a chamada, a conferência das chaves do esquema e o fim. 23 testes de contrato e de execução, sem rede.
- **O banco** (esquema `ai`): `ai.tasks` (51 tarefas, cada uma com as raias em que pode rodar), `ai.prompt_versions`
  (imutável depois de escrita, com esforço e teto de saída obrigatórios, uma em vigor por tarefa e módulo), `ai.runs`
  (sem partição, com o hash da entrada, a raia, o trabalho, o caso, os tokens de cache e o custo; a resposta fica 30
  dias, D10, para uma nova reserva do mesmo conteúdo não pagar de novo), `ai.spend_days` (o gasto de cada escritório
  por dia, tarefa e modelo, gravado no mesmo passo que fecha a execução) e `ai.provider_health`. Duas viagens por
  execução: `worker.ai_reserve` (tarefa, raia, quem pede, versão em vigor, a chave de conteúdo, o provedor fora, a cota
  do mês) e `worker.ai_finish` (registra, precifica pelos preços em `ref.settings`, com cache, contexto longo e mudanças
  datadas, soma no dia e, na recusa da conta, marca o provedor fora, avisa os operadores uma vez e pede a checagem em
  5 minutos). A cota do mês vem dos limites da faixa (`ia_cota_mes_micros`, número do dono pela D7, sem ele não há
  teto); no limite, a recomendação da D7 por padrão: o que uma pessoa espera passa a uma pessoa e o resto espera o mês
  seguinte. `worker.defer` põe um trabalho para esperar sem gastar tentativa; o trabalho que termina com a execução
  aberta a fecha como abandonada. Tipos `ai.provider_check` e `ai.output_retention`. `ai/executor.sql`, 49 asserções,
  com dois escritórios; a suíte inteira, 1134.
- **As sementes**: as 51 tarefas e as instruções em vigor do ONE antigo, lidas de `_sementes-one-2026-12-08`, com o nome
  OneJur, a chave nova do módulo e o esforço que o modelo usava quando a versão não nomeava (o padrão de cada modelo,
  agora escrito). Os preços dos quatro modelos, conferidos na página da Anthropic em 2026-12-11 (o do Gemini, de
  2026-10-22).
- **A costura** (`infra/ai.costura.test.ts`): três viagens na primeira execução e duas depois, com a versão na memória;
  zero chamadas pagas repetidas numa nova reserva do mesmo conteúdo; a recusa da conta adia o trabalho sem gastar
  tentativa, marca o provedor fora e pede a checagem; o contrato de saída das 51 tarefas conferido contra o dublê.
- **Sem a chave da U7**, as tarefas rodam no dublê e nenhuma versão unida é publicada; o Gemini é só um nome até a D26
  (registro do provisório: `ia-no-duble`, `gemini-sem-provedor`). A regra E16 deixou de ler como identificador o texto
  entre cifrões marcados de dado (`$prompt$`, `$note$`, `$schema$`, `$json$`).

## 2026-12-11 · F2, o que o OneJur decide sozinho e as aprovações

Pronto quando (seção 6, F2.2; paridade IA-004, IA-014 a IA-021, IA-023): quem decide pelo escritório escolhe, decisão
por decisão e com o segundo fator, o que o OneJur decide sozinho, e a resposta de uma tarefa que espera uma pessoa fica
numa fila com a linha do que espera. Migração 0029.

- **O banco**: `ai.tasks` ganhou o teto do operador (`ceiling`, com a parte quando `sampled`), se é revisável, as
  funções que aprovam e o trabalho que a decisão enfileira (`on_decided`); `ai.autonomy_decisions` (as 25 decisões por
  etapa, com a tarefa ligada, os modos, o padrão, o módulo e o ato do advogado como dado, e a trava do operador),
  `ai.firm_autonomy` (a escolha do escritório, marca `autonomia`) e `ai.approvals` (uma linha por resposta que espera,
  marca `atencao`). O modo efetivo é o mais restrito entre a trava, o teto e a escolha; a amostra sai de
  `escritório:tarefa:hash da entrada`, de modo que uma nova tentativa e uma resposta reaproveitada caem do mesmo lado.
  `worker.ai_finish` pesa a resposta (`private.ai_wait`): em sombra, ou fora da amostra, ela vale; senão abre a
  aprovação, retira a anterior da mesma tarefa e assunto e abre a atenção `ai.approval_waiting` só para as funções que
  a tarefa nomeia (o tipo de atenção ganhou `for_functions`, guardado pela conferência de hora em hora). Uma resposta
  reaproveitada é uma execução própria, de custo zero, pesada como as outras. `api.decide_approval` (aprovar como veio
  ou corrigida, recusar com motivo, devolver com o que mudar só em tarefa revisável) decide uma vez, fecha a atenção e
  enfileira `on_decided` no mesmo comando; `api.set_autonomy` e `api.firm_autonomy` para o escritório;
  `admin.autonomy_hold` e `admin.ai_task_ceiling` para o operador, com nota e auditoria. A resposta aprovada fica os
  mesmos 30 dias da execução. `ai/autonomia.sql`, 70 asserções, com dois escritórios.
- **O pacote e a costura**: `runTask` devolve `approval` e `shadow`, e o dublê do armazém os simula; a costura confere
  que, no escritório que pôs a conferência de documentos com uma pessoa, a resposta volta esperando, e no outro não.
- **A tela** `/settings/autonomia`: uma leitura, as decisões por etapa e depois as de cada módulo que o escritório tem,
  cada uma com como está, quem escolheu e quando (ou o padrão), a trava da plataforma, o item 3.1 da Recomendação
  001/2024 da OAB atrás do "i" dos atos do advogado e "Como o OneJur faz"; "Mudar" abre a gaveta com os modos que a
  decisão permite e a parte conferida, só para quem decide pelo escritório. A seção da triagem das publicações vem de
  F6, a tela da fila (`/aprovacoes`) de F7 e a do operador (`/admin/ia`) de F2.4.

## 2026-12-11 · F2, o módulo versionado como dado

Pronto quando (seção 6, F2.3; paridade IA-025 a IA-028, IA-030, IA-031): o operador publica uma versão de módulo, e um
caso de teste criado pela fixture a carimba. Migração 0030.

- **O banco**: `ref.modules.version_tasks` (as tarefas que a versão de um módulo fixa; as 14 do passageiro) e
  `ref.module_versions` (rascunho, publicada ou retirada, com a nota, o defeito e quem e quando), uma em rascunho por
  módulo, a publicada imutável pela guarda (`private.module_version_guard`), lida e escrita só pelo operador. O
  manifesto sai de `private.module_snapshot`: para cada tarefa fixada, o id do texto do módulo em vigor, senão o do
  texto geral; os documentos por problema e os modelos de peça entram nessa função com F3 e F5. O carimbo
  (`private.stamp_module_version`, a última publicada no que abre sem versão) é o gatilho que os casos de F3 vão usar;
  hoje um caso de fixture o usa no teste. `worker.ai_reserve` ganhou `p_module_version`: uma tarefa que o módulo fixa,
  num escritório que tem o módulo, lê a versão que a versão do módulo nomeia, pela versão em que o trabalho abriu
  (retirada ou nenhuma, a última publicada); o resto lê o texto geral, e um texto escrito para o módulo só chega por uma
  versão publicada. `admin.draft_module_version`, `publish`, `withdraw` (nunca a última publicada) e `discard`, cada um
  auditado; `admin.module_versions()` para o console. `ai/modulos.sql`, 42 asserções, com dois escritórios.
- **A tela** `/admin/modulos`: a versão em vigor de cada módulo (ou que não há, e o trabalho do módulo lê os textos
  gerais), as tarefas que fixa com a versão de cada uma, o que mudou desde a última publicada, o rascunho com o que
  muda e os atos de publicar e descartar, preparar com nota e retirar com o defeito. O que mudou é uma função pura e
  testada (`manifestChanges`). Quantos casos cada versão leva entra com F3.
- **O rascunho parado** não virou linha de atenção: `ops.attention` é de escritório, e o console diz quem preparou o
  rascunho e quando.

## 2026-12-11 · F2, o custo de IA por escritório e o console de IA

Pronto quando (seção 6, F2.4, a primeira parte; paridade IA-016, IA-017, IA-020, IA-071 a IA-073): o custo de IA de
cada escritório aparece por dia. Migração 0031.

- **O banco**: `ai.provider_health` ganhou `has_key` e `key_seen_at`, que o trabalhador da produção escreve ao começar
  (`worker.ai_provider_keys`, chamado por `announceAiKeys` em `worker/main.ts`, só em produção, com o que tem e nunca
  a chave). Para o operador em AAL2: `admin.ai_spend(dias)` (o custo por dia da plataforma e de cada escritório, por
  tarefa e por modelo, as chamadas sem preço à parte), `admin.firm_ai_month` (o mês de um escritório, para o dossiê,
  com a parte da cota), `admin.ai_console()` (os provedores, as tarefas com teto e versões em vigor, as decisões com a
  trava, a medida de 90 dias e os preços), `admin.set_ai_usd_brl` e `admin.set_ai_price` (cada um com nota de 8 a 500,
  auditado, o preço com a página em que foi lido). `ai/console.sql`, 41 asserções, com dois escritórios.
- **A cota a 80%**: `ia_cota_mes_micros` nos limites de `core.firm_entitlements`, nenhuma por padrão (os números são
  da D7). A linha `ai.quota_high`, para quem administra o escritório, abre no passo que soma o custo da execução que
  passou de 80% (`private.ai_quota_check` em `worker.ai_finish`) e fecha a cada hora, quando o mês vira ou a parte cai
  (`ai.quota_lines`). O predicado da checagem da hora (`private.attention_ai_quota`) abre o que um comando perdeu e
  mantém as abertas para o fechamento, porque toda correção da checagem avisa o operador como defeito: fechar na virada
  do mês pela checagem seria um aviso falso por escritório. A linha não leva a porcentagem, que mudaria a cada execução.
- **A tela** `/admin/ia`: o custo de 30 dias com as barras por dia (uma cor, o dia e o valor ao passar o ponteiro, a
  tabela atrás de "Ver como tabela"), por escritório, por tarefa e por modelo; cada provedor no ar ou fora e se a
  produção tem a chave; as tarefas por área, cada uma com o teto e o ato de mudá-lo, a versão geral e os textos de
  módulo em vigor e a medida; as decisões com o ato de segurar ou liberar; os preços e o câmbio, cada um com o seu
  formulário. No dossiê do escritório, o cartão "IA no mês". As barras são `ui/day-bars.tsx`; o que a tela diz é puro e
  testado (`domains/ia/ai-console.ts`). `/admin/modulos` passou a dizer os dias como `11/12/2026`.
- **Fica para F2.4b**: escrever uma versão nova de um texto, geral ou de módulo, com a recusa do provedor sem chave e
  do esquema que perdeu chaves (IA-029), e a checagem do executor (IA-011). O limite da cota na reserva já é de 0028 (o que uma pessoa espera passa a uma pessoa, o resto aguarda o mês seguinte); os números esperam a D7.

## 2026-12-11 · F2, o texto novo pelo console e a checagem do executor

Pronto quando (seção 6, F2.4, a segunda parte; paridade IA-011, IA-029, IA-073): o operador escreve uma versão nova do
texto de uma tarefa e roda a checagem do executor num escritório. Migração 0032.

- **O texto novo**: `admin.write_prompt_version` põe o texto geral em vigor na hora, o anterior guardado, e o texto de
  um módulo (só de uma tarefa que a versão do módulo fixa) como o texto do módulo, que chega ao trabalho do módulo só
  pela próxima versão publicada dele (o dono, 2026-11-11). Recusa: o esquema que perdeu uma chave exigida por um texto
  em vigor da tarefa, mudou o tipo dela ou abriu uma lista fechada, em qualquer profundidade (`private.schema_lost`,
  com os caminhos no detalhe; a lição de 0294); o provedor de que a produção disse não ter a chave (IA-A02); os
  limites de modelo, esforço e tokens; a nota de 8 a 500. Auditado. `admin.ai_task` lê a tarefa com todas as versões,
  o texto e o esquema (da plataforma, nunca de um escritório) e os modelos com preço.
- **A checagem do executor**: `ai.checks` é a verdade; `admin.ai_check` grava a linha e enfileira `ai.check` sem
  escritório (o operador não enfileira por um), e o handler roda `plataforma.verificacao` no escritório da linha pela
  fila, na raia interativa, com uma frase fixa que leva o id da checagem, para nunca ser o replay da anterior. Uma por
  escritório esperando; a rede da hora enfileira a que ficou sem tarefa e fecha como perdida a que esperou um dia. O
  console lista as últimas dez com o modelo, o custo e o tempo, nunca a resposta. `ai/textos.sql`, 34 asserções, e o
  caso do handler na costura da IA.
- **As telas**: em `/admin/ia`, cada tarefa abre a sua página (`/admin/ia/tarefas/<tarefa>`), com o texto geral e o
  de cada módulo, cada versão com o modelo, o esforço, o limite, a nota, o dia e as execuções, o texto e o esquema
  atrás de "Ver", e o formulário da versão nova aberto no texto geral em vigor; a recusa de um esquema diz quais chaves
  ele perdeu (`schemaLost`, o espelho testado da função do banco). O cartão "Checagem do executor" fica ao lado dos
  provedores, com a escolha do escritório, os de teste primeiro.


## 2026-12-11 · F2, ler um documento para preencher, as regras puras e o provedor Gemini

Pronto quando (seção 6, F2.5; paridade IA-064 a IA-070): uma pessoa manda um documento e o OneJur lê e preenche o
cadastro, cada campo marcado como lido até alguém escrever; as regras da leitura, da publicidade e da resposta da IA
são puras e testadas; a transcrição tem o seu provedor. Migração 0033.

- **A leitura**: `ai.document_reads` guarda o pedido, o estado e o resultado; a chave estrangeira com o arquivo apaga a
  leitura junto, então uma leitura nunca segura um arquivo que a pessoa tirou. `api.read_document` confere a sessão, o
  segundo fator, o tipo, o arquivo enviado e legível e o limite do dia (`document_reads_per_day`, 200, em
  `ref.settings`), devolve a leitura que já existe do mesmo arquivo e tipo, enfileira `ai.document_read` e audita. O
  handler, na raia `ai-interactive`, espera o arquivo medido, recusa a foto acima de 5 MB, anexa os bytes (PDF como
  documento, foto como imagem) e roda a tarefa do tipo; o que volta passa por `readingOf`, que guarda só o que passa nas
  checagens dos campos. Uma resposta que a autonomia segura para uma pessoa fecha a leitura como `reading_held`, porque
  quem espera na tela não é quem aprova. A rede da hora enfileira a leitura sem tarefa e fecha a perdida.
  `ai/leitura.sql`, 37 asserções, e o caso da costura com um CPF que não confere.
- **A ilha**: `ui/read-document.tsx` diminui a foto no navegador, envia pelo endereço assinado, pede a leitura e
  pergunta por `/api/leituras/[id]` até dois minutos; as ações do servidor chegam por propriedade, então a ilha serve a
  qualquer domínio. O primeiro uso é "Dados do escritório": o endereço pelo comprovante, cada campo lido marcado até a
  pessoa escrever nele, o que o documento deixou em branco mantido como estava.
- **`@onejur/rules`**: o número do CNJ (levado do ONE), a leitura (`reading`: os campos de uma pessoa, o recibo do
  protocolo e o custo, o endereço só inteiro), a publicidade (`publicity`: `checkMessage` e `checkTemplate`, a pressão
  para decidir agora também nos modelos) e a resposta (`reply`: `cleanReply`, sem travessão, exclamação nem emoji, com
  o teto). 19 testes.
- **O provedor Gemini** (`@onejur/ai/providers/gemini`), por REST e sem dependência nova: saída estruturada com o
  esquema, os anexos antes do texto, o stream por SSE, o bloqueio e o corte como falhas próprias, o uso com o cache e o
  raciocínio contados; o contrato roda com respostas gravadas. A transcrição e a cronologia já estavam semeadas; o uso
  de ambas é de F3. O Gemini 3.6 Flash não tem preço de áudio à parte, e o áudio entra como entrada.
- **Espera o dono**: a D26, a chave do Gemini (`GEMINI_API_KEY`) no ambiente do trabalhador.


## 2026-12-11 · F2, o passeio do build de produção

Pronto quando (seção 6: uma fase termina com o passeio de um build de produção): o operador e um sócio inventados
andam pelas telas de F2 num build de produção ligado ao banco de desenvolvimento e ao trabalhador do VPS, no
computador e no celular, e o que o passeio achou foi corrigido. 33 conferências passaram ao fim, sem erro nas páginas.

- **O que foi andado**: em `/admin/ia`, o custo de 30 dias, os provedores, as tarefas por área, as decisões com os
  atos, os preços e o câmbio; a checagem do executor pedida pela tela, rodada pelo trabalhador e lida no cartão e no
  custo por escritório; a página de uma tarefa, com a recusa de um esquema que perdeu chaves, sem versão escrita; em
  `/admin/modulos`, a versão preparada e descartada; no dossiê, "IA no mês". Do sócio: `/settings/autonomia`, a escolha
  "Uma pessoa decide" gravada com o segundo fator e lida na lista, a lista no celular sem passar da largura; em "Dados
  do escritório", o comprovante enviado pela ilha até a resposta do dublê, e o preenchimento com cada campo marcado.
- **O trabalhador de desenvolvimento no dublê**: o passo `ia` de `scripts/vps/preparar.mjs` escreve no ambiente do
  trabalhador as chaves de IA de `.env.local`, ou `AI_FAKE_PROVIDER=1` sem elas, e recria só o trabalhador. Até a U7,
  o desenvolvimento roda a IA no dublê, modelo `fake`, sem preço.
- **O que o passeio achou e foi corrigido**: a checagem do executor recusada como de outro escritório (roda agora sem
  quem pediu, porque o operador não é de escritório nenhum); a página da tarefa, que o papel do operador não abria
  (lê o esquema `ai` só por `admin.*`, e `operador.costura.test.ts` chama cada leitura do console com um operador de
  verdade) e que caía num valor de catálogo faltando (`catalog-values.test.ts` acha agora uma frase com valor chamada
  sem ele); "1 tarefas" e as outras contagens de um, no singular; a checagem sem preço, que dizia US$ 0,00 e agora diz
  "sem preço"; o dia de quem escolheu na autonomia, que saía como 2026-12-11 (`shownDay`, em `ui/time.ts`); o estado
  lido do comprovante, sem a marca de lido (`SelectField` ganhou a dica); o gráfico de custo com todo dia em zero, que
  desenhava um quadro vazio e agora some, a frase dizendo por quê; e as chaves que um esquema perdeu, entre aspas.


## 2026-12-11 · F1, o perfil do escritório (0034)

O OneJur escreve sozinho como o escritório fala com os clientes, e o escritório aprova lendo três mensagens de
exemplo (paridade ID-035; o 0272 do ONE).

- **O banco** (`0034_o_perfil_do_escritorio`): `core.firm_personalities` guarda cada versão (no máximo um rascunho e um
  aprovado por escritório; a anterior fica como substituída) e `core.personality_writings` a escrita que o OneJur deve,
  ou a que falhou com o porquê. `private.personality_problem` recusa o perfil com travessão, exclamação, emoji ou
  promessa, as mesmas regras de toda mensagem. `core.firm_profile` ganhou o endereço do site e quando o OneJur o leu.
- **Quem pede**: o próprio OneJur, ao salvar Como trabalha pela primeira vez (`private.personality_first`, dentro de
  `api.save_operation`); a migração deixou a escrita devida aos escritórios que já tinham respondido, e o conferente do
  trabalho a enfileira. Depois, quem gerencia o escritório pede de novo com as suas palavras e, uma vez, o site
  (`api.ask_personality`), e aprova o rascunho que leu (`api.approve_personality`): com o segundo fator, nunca numa
  visita de suporte, com o registro de quem pediu e de quem aprovou.
- **O trabalho**: `core.personality` na raia ai-interactive, pelo executor de F2, tarefa `escritorio.personalidade`. O
  site é lido uma vez por `infra/site-text.ts`: só http e https, nunca um endereço privado, checado na hora de conectar
  e a cada redirecionamento, até três, 600 kB e 8 s. O modelo lê o que o escritório disse; o id do pedido entra só no
  hash. `worker.personality_done` grava o rascunho, apaga a escrita e registra o trabalho do OneJur
  (`core.personality_written`); a resposta sem exemplo falha a escrita com `output_unreadable`.
- **A tela**: o passo Perfil em `/configurar`, depois de Equipe, e o fim do passo a passo passou a ele. Diz o OneJur
  escrevendo enquanto escreve, o perfil e as três mensagens quando o rascunho chega, "Confira: o OneJur pode errar",
  "Aprovar e concluir" no botão que segue, "Pedir uma mudança" com o texto e o site, e o botão vira "Pedir ao OneJur"
  quando há algo escrito. No início, a linha do perfil diz o trabalho do OneJur enquanto ele escreve e só vira tarefa do
  escritório com um rascunho a aprovar ou uma escrita que falhou; `api.setup_view` diz onde o perfil está.
- **Os testes**: `core/perfil.sql`, 56 asserções com dois escritórios; `perfil.costura.test.ts`, o trabalhador com o
  dublê escrevendo o rascunho e falhando a resposta sem exemplo; `@onejur/rules/personality` e `site-text`, 9 testes.
- **O passeio**, na build de 2a21221 contra o banco de desenvolvimento, com um escritório inventado: Como trabalha
  deixa o perfil devido, o passo diz o OneJur escrevendo e o rascunho chega sozinho com os fatos e as três mensagens,
  o início pede a aprovação (com o passo a passo deixado para depois), uma mudança pedida com o site vira a versão 2
  com as palavras da pessoa e o site lido uma vez, aprovar conclui no início com o perfil aprovado, e no celular cabe
  na largura. Sem erro nas páginas; o que foi inventado foi apagado.
- **Fica para depois**: o uso do perfil em cada resposta (`firm_personality_uses`) e o "só atende depois do perfil
  aprovado" (`firm_attendance`) chegam com a conversa, em F4; os textos fixos que seguem o tratamento (ID-A10), com os
  textos ao cliente de F4.

## 2026-12-11 · F1, o roteiro de cada área: o banco e o trabalho (0035)

O OneJur escreve sozinho o roteiro de cada área própria do escritório, a que nenhum módulo atende, e o escritório
confere, corrige e publica (paridade ID-036; o 0273 do ONE). Esta parte é o banco, o trabalho e as regras; o passo
Roteiros em `/configurar` vem na próxima.

- **O banco** (`0035_o_roteiro_de_cada_area`): `core.area_scripts` guarda as versões de cada área (um rascunho por vez;
  publicada não muda nem se apaga, `private.area_script_guard`; retirada com o motivo; a anterior publicada volta a
  valer, como numa versão de módulo) e `core.area_script_writings` a escrita devida ou a que falhou, com o porquê.
  `private.area_script_problem` recusa o roteiro fora do formato (de um a doze tipos de caso, perguntas com duas a oito
  opções de critério conhecido e tipos do próprio roteiro, etapas e tarefas nas fases do ciclo comum, dados sensíveis
  com a guarda de 1 a 30 anos) ou contra as regras de todo texto.
- **Quem pede**: o próprio OneJur, ao aprovar o perfil (o roteiro fala nele) e ao incluir uma área depois
  (`private.area_scripts_first`, dentro de `api.approve_personality` e `api.save_operation`), nunca para a área de um
  módulo; tirar a área desfaz a escrita devida. Depois, quem gerencia o escritório pede de novo com as suas palavras
  (`api.ask_area_script`), corrige o rascunho (`save_area_script`), publica (`publish_area_script`), retira o publicado
  com motivo (`withdraw_area_script`) e copia o publicado para corrigir (`copy_area_script`): com o segundo fator,
  nunca numa visita de suporte, tudo no registro. `api.area_scripts_view` dá ao passo cada área própria com o
  rascunho, o publicado, a escrita e o tratamento do perfil aprovado.
- **O trabalho**: `core.area_script` na raia ai-interactive, pelo executor, tarefa `escritorio.roteiro`. O modelo lê a
  área, o escritório, o perfil, o roteiro anterior e o pedido; os processos do último ano e os documentos entram
  vazios até as publicações (F5) e o envio de documentos. A resposta é guardada só no formato da regra
  (`@onejur/rules/area-script`), o banco confere de novo, e a resposta sem tipo de caso falha com `output_unreadable`.
  O conferente da hora enfileira a escrita sem trabalho, falha como perdida a que esperou uma hora e larga a de uma
  área que deixou de ser própria.
- **O passo a passo**: o passo `roteiros` fica devido enquanto uma área própria não tem roteiro publicado (ou o
  escritório não tem área), e a sua linha (`core.setup_area_scripts`) só aparece com um rascunho a conferir ou uma
  escrita que falhou, nunca enquanto o OneJur escreve.
- **As regras**: `@onejur/rules/area-triage` (a tabela do escritório decide a triagem; a IA só lê a resposta numa
  opção) e `@onejur/rules/area-script` (o formato, os textos fixos da triagem no tratamento do perfil, ID-A10, e as
  conversas de exemplo).
- **Os testes**: `core/roteiros.sql`, 69 asserções com dois escritórios; `roteiro.costura.test.ts`, o trabalhador com o
  dublê escrevendo o rascunho e falhando a resposta sem tipo de caso; 43 testes nas regras.

## 2026-12-11 · F1, o passo Roteiros (0035)

- **A tela**: o passo Roteiros em `/configurar`, depois de Perfil, e o fim do passo a passo passou a ele. Um cartão por
  área própria diz onde o roteiro está: o OneJur escrevendo, para conferir, não deu certo (com "Tentar de novo"), em
  uso desde o dia, ou sem roteiro. O rascunho se lê inteiro (os casos aceitos com documentos e peças, as perguntas com
  para onde vai cada resposta, as etapas, o trabalho fora do processo, honorários, dúvidas, recusa, tribunais, dados
  sensíveis) com as conversas de exemplo no tratamento do perfil, e "Confira: o OneJur pode errar". Cada rascunho tem
  a chave "Publicar este roteiro", e o botão que segue diz "Publicar 2 roteiros e continuar" (ou concluir); uma
  mudança escrita o vira em "Pedir ao OneJur". O roteiro em uso se copia para corrigir ou sai de uso com o motivo,
  cada ato dizendo no cartão o que deu. Antes do perfil aprovado, o passo diz que o OneJur espera por ele; sem área
  própria, que o roteiro vem com o módulo.
- **O início**: a linha dos roteiros diz o trabalho do OneJur enquanto ele escreve ou espera o perfil, e só vira tarefa
  do escritório com um rascunho a conferir, uma escrita que falhou ou uma área sem roteiro em uso;
  `api.setup_view` diz onde os roteiros estão (`scripts_state`).
- **O passeio**, contra o banco de desenvolvimento com o trabalhador no dublê, com um escritório inventado de perfil
  aprovado no "senhor" e duas áreas próprias: os dois rascunhos chegam sozinhos, cada um lido inteiro com a conversa de
  exemplo no tratamento do perfil; desligar uma chave tira o rascunho do botão que segue e religar devolve; o início
  pede para conferir; uma mudança pedida com palavras vira a versão seguinte daquela área com as palavras; publicar
  conclui no início com os roteiros publicados; o roteiro em uso diz desde quando, a cópia vira a versão 2 para
  conferir, e tirar de uso com motivo deixa a área sem roteiro e diz o que deu; no celular cabe na largura. O passeio
  achou duas coisas, corrigidas: o cartão dizia "O roteiro saiu de uso" ainda ao lado de "Em uso desde" até a tela
  se atualizar (agora diz só depois que a versão mudou), e a primeira mensagem de exemplo repetia o ponto final do
  nome do tipo de caso.
- **Fica para depois**: o painel lateral para corrigir o roteiro à mão (`api.save_area_script` já existe), os
  documentos do escritório e os processos do último ano, e os limites de ID-A09.


## 2026-12-11 · F1, o logo e a cor do escritório (0036)

O escritório manda o logo que já usa e o OneJur lê a cor principal dele (paridade ID-032; o 0258 do ONE).

- **O banco** (`0036_a_marca_do_escritorio`): `core.firm_brands` guarda o logo (um arquivo do escritório, do propósito
  `brand`), a cor que o OneJur leu dele, a cor do escritório e de onde ela veio (do logo ou de uma pessoa).
  `ref.file_purposes` ganha o maior tamanho de imagem que um propósito aceita e `docs.files` a largura e a altura
  medidas: o propósito `brand` aceita só PNG de até 2 MB que caiba em 800 por 400, e a medida do trabalhador
  (`worker.file_measured`, agora com a largura e a altura lidas do cabeçalho do PNG) recusa um maior
  (`image_too_large`) ou um cujo tamanho não se lê (`image_unreadable`). `api.set_firm_logo` e `api.set_firm_color`
  são de quem gerencia a conta, com o segundo fator, nunca numa visita, e ficam na trilha; a cor lida entra no
  registro do que o OneJur fez (`core.logo_color_read`). Uma cor escolhida por uma pessoa fica sobre a do logo novo,
  e devolver a escolha ao logo volta à cor lida. O logo em uso é segurado pela chave estrangeira (a devolução de um
  envio responde `in_use`), e o que ele substitui é devolvido na hora, a linha primeiro e os bytes depois. pgTAP
  `core/marca.sql` com dois escritórios.
- **A tela**: o cartão "Logo e cor" em Dados do escritório e no passo "O escritório" de `/configurar`. O navegador
  desenha o logo (PNG, JPG, WebP ou SVG) num PNG que cabe em 800 por 400 e lê a cor pela regra `marca-v1` de
  `@onejur/documents/brand`; o cartão diz "Conferindo o arquivo" enquanto o trabalhador mede e se atualiza sozinho
  quando a medida termina. A cor aparece com o código, com "Lida do logo pelo OneJur, que pode errar" ao lado, e se
  troca no próprio seletor ou volta à do logo; uma cor abaixo de 3:1 no branco é dita clara demais para ícones. Quem
  não gerencia a conta lê e não muda nada. Sem logo, a caixa mostra o nome do escritório, como o cliente o veria.
- **Uma escolha deste corte**: o logo é oferecido no passo, nunca devido. No ONE ele fechava o passo "O escritório";
  aqui o passo fecha com o endereço, como antes, porque um escritório pequeno sem logo seria barrado por algo que o
  cliente não perde (a página dele mostra o nome do escritório).
- **Fica para depois**: a marca no que o cliente vê (ID-034), com a página do link do cliente em F3.
- **O passeio** (2026-12-11, no banco de desenvolvimento, com o trabalhador entregue pelo CI): um escritório inventado
  sem logo mostra o nome na caixa; o logo enviado vira um PNG de 800 por 400 guardado com o tamanho medido pelo
  trabalhador, a cor lida é o azul do logo, uma cor escolhida e devolvida volta à do logo, a cor clara é avisada, o
  logo novo lê o seu vermelho sem tocar na cor escolhida e o antigo é devolvido; o passo "O escritório" tem o grupo,
  e o celular cabe na largura. Corrigido: em Dados do escritório, o que o cartão é foi para trás do "i" (no passo a
  linha fica, porque diz o que o passo muda).


## 2026-12-11 · F1, o uso da faixa (0037)

O escritório vê o que usa do plano e quem gerencia a conta é avisado perto de um teto (paridade ID-054, e a leitura do
escritório que faltava em IA-006; o 0202 do ONE).

- **O banco** (`0037_o_uso_da_faixa`): `billing.usage_days`, uma linha por escritório e dia de Brasília, com as pessoas
  da equipe, os convites abertos para entrar e os lugares que o plano dá, guardada 13 meses. O tipo diário
  `billing.usage_day` mede todos os escritórios numa consulta de conjunto (`worker.usage_day`); uma segunda medida do
  dia reescreve a mesma linha. A primeira das parcelas de `usage_alert_percents` (80 e 100, configuração) abre a
  pendência `billing.ceiling` para quem gerencia e quem decide, pelo mesmo predicado que a checagem de hora em hora lê
  (`private.attention_billing_ceiling`), e um lugar liberado a fecha. O sino de quem gerencia e de quem decide toca
  uma vez por mês em cada parcela, para os lugares e para a IA que o plano inclui (a pendência da IA continua a do
  domínio de IA, `ai.quota_high`); nunca o de um advogado. `api.usage_view` dá o agora a quem é do escritório: os
  lugares ocupados, a parcela da IA do mês e as execuções da IA do mês por tarefa, contadas, sem conteúdo e nunca de
  uma tarefa em sombra. pgTAP `billing/uso.sql` com dois escritórios.
- **A tela**: o cartão "Consumo da faixa" em Plano e pagamentos, para todos do escritório: as pessoas e os convites ao
  lado dos lugares, a IA do mês, cada uma com a sua barra (a cor do plano, e a de aviso a partir de 80%, com "Perto do
  limite" ou "No limite" escrito ao lado, nunca só pela cor; nunca vermelho, porque nada está em risco), e o que a IA
  fez no mês por tarefa. O OneJur nunca para o trabalho num teto: só os lugares da equipe travam os convites, como já
  travavam.
- **Uma escolha deste corte**: a medida diária não entra no registro do que o OneJur fez ("uso medido" no desenho):
  seria uma linha por dia de cada escritório, ruído no lugar onde o escritório lê o que o OneJur fez por ele.
- **Fica para depois**: os casos abertos que não são de teste (F3) e os números no fornecedor (F4), cada um uma coluna
  de `billing.usage_days` e uma barra do cartão, e o que conta como caso ativo (D7).
- **O passeio** (2026-12-11, no banco de desenvolvimento): a medida do dia, enfileirada para um escritório inventado
  com os dois lugares ocupados, abre a pendência e toca o sino do sócio uma vez, nunca o do advogado; o cartão diz
  "No limite" ao lado da barra, a parcela da IA do mês e as execuções por tarefa com a que ficou sem resultado; o
  celular cabe na largura.


## 2026-12-11 · F1, o papel timbrado (0038)

O escritório manda o Word ou o PDF em que já escreve e o OneJur copia o papel, nunca o redesenha (paridade ID-033 e
IA-062; o 0260, 0266 e 0300 do ONE e a decisão do dono de 2026-11-25).

- **O banco** (`0038_o_papel_timbrado`): `core.firm_letterheads`, um por escritório, com o arquivo enviado (propósito
  `letterhead`, Word ou PDF de até 10 MB, devolvido em um dia quando não vira o timbrado), o estado da cópia (copiando,
  pronta ou falhou com o motivo), o papel copiado (propósito `letterhead_paper`, um PDF que só o trabalhador escreve,
  de até 1,5 MB porque vai em cada peça, o limite do ONE) e a medida de cada página, e quem confirmou. `api.set_firm_letterhead`,
  `api.confirm_firm_letterhead` e `api.remove_firm_letterhead` são de quem gerencia a conta, com o segundo fator, nunca
  numa visita, e ficam na trilha; um timbrado novo devolve os arquivos do anterior, espera a própria confirmação, e uma
  cópia atrasada do anterior fica velha e é devolvida. O papel pronto abre a pendência "papel timbrado a confirmar"
  (`core.letterhead_confirm`, para quem gerencia), entra no registro do que o OneJur fez (`core.letterhead_copied`) e
  toca o sino de quem o enviou; uma falha toca o sino com o motivo. A rede de hora em hora reenfileira uma cópia sem
  trabalho e marca como indisponível a que passou de um dia. pgTAP `core/timbrado.sql` com dois escritórios.
- **O trabalhador**: `core.letterhead_convert` na raia `render`, acordado pelo banco, no lugar do conversor do ONE que
  perguntava a cada 5 s (195.186 perguntas para um papel). De um PDF, as duas primeiras páginas sem o texto de um
  documento; de um Word, o corpo esvaziado (`letterheadPagesDocx`) vira PDF pelo LibreOffice e é medido sem chegar
  mais perto da borda que as margens do próprio Word; as fontes que o servidor não tem são ditas. O lugar do papel é
  reservado antes dos bytes, escritos pela chave S3 do trabalhador (`ObjectReader.write`, medido no projeto de
  desenvolvimento), e a medida e o registro do papel vão na última transação do trabalho. Três tentativas e dez
  minutos por cópia, configuração. Costura `identidade/work/timbrado.costura.test.ts`.
- **O VPS**: o LibreOffice roda no Gotenberg 9.13 fixado pelo digest (`office` no `infra/dev/compose.yml`), com as
  fontes métricas na imagem, sem chave, sem porta e sem buscar endereço de fora; o `receber.sh` o liga quando não
  está de pé. **Uma escolha deste corte**: a raia `render` roda no processo `worker` até o Chromium chegar (F3, as
  peças e os papéis do cliente); o processo `render` próprio, com as URLs assinadas e desligado depois de 10 minutos
  parado, vem com ele. O Gotenberg fica ligado com teto de 1 GB, e o LibreOffice só sobe na primeira conversão e
  reinicia a cada 20.
- **A tela**: o cartão "Papel timbrado" em Dados do escritório e no passo "O escritório" de `/configurar`, oferecido e
  nunca devido. Enquanto copia, a linha de estado; pronto, a página de exemplo (`/api/timbrado/exemplo`, um texto
  inventado escrito dentro da medida, na primeira página e na seguinte, desenhado a cada pedido e nunca guardado) no
  próprio cartão e num endereço que abre sozinho (o navegador de um celular pode não desenhar um PDF num quadro), com
  o que o OneJur achou (o texto deixado de fora, as fontes trocadas) e que ele pode errar; "Usar este timbrado"
  confirma em Dados do escritório, e no passo a confirmação é o próprio "Usar o timbrado e continuar", escolhida por um
  interruptor. Uma falha diz o motivo e, para um Word, como mandar em PDF. Quando o escritório não tem logo, a imagem
  do cabeçalho do Word vira o logo pelo caminho do cartão "Logo e cor".
- **Fica para depois**: as peças, os papéis do cliente, os recibos e os extratos desenhados sobre o papel, com a marca
  de verificação acima do rodapé (F3 e F5); a peça baixada em Word no timbrado (D24, F5).
- **Na entrega, o trabalhador caiu e parou, e as duas causas foram corrigidas** (2026-12-11). (1) O `fflate`, que abre
  o Word, importa `createRequire`, o mesmo nome do cabeçalho do pacote, e o pacote não carregava: o cabeçalho ganhou
  um nome só dele, o build agora carrega o pacote que fez e falha quando ele não carrega, e o `receber.sh` confere por
  dez segundos que o trabalhador novo ficou de pé, volta ao anterior quando não ficou, e guarda as dez últimas versões.
  (2) O pooler do Supabase na porta 6543 (Supavisor antes do 2.10, o aviso do próprio `postgres.js`) não responde nem
  separa as respostas de consultas postas em fila numa conexão fora de uma transação: medido em três conexões, 41 de
  60 sem resposta; com uma por vez, 360 de 360. Três trabalhos ao mesmo tempo bastavam para o laço do trabalhador
  parar de vez, sem dizer nada. O app e o trabalhador usam agora `infra/pooler.ts` (`max_pipeline: 1`; as leituras de
  uma página, dentro da transação, seguem numa viagem só) e um limite por consulta (20 s no app, 120 s no trabalhador),
  para que um pooler calado vire falha e nova tentativa.


## 2026-12-11 · F1, os eventos de uso do OneJur (0039)

O operador vê no console o que acontece na plataforma (paridade OP-035 e OP-A09; o 0007 e o 0211 do ONE, que nenhuma
tela lia).

- **O banco** (`0039_os_eventos_de_uso`): o esquema `analytics`, o vocabulário fechado `ref.usage_event_kinds` (oito
  eventos da F1: conta criada, escritório criado, convite aceito, checkout começado e abandonado, assinatura ativa,
  cancelada e encerrada; cada fase acrescenta os seus), `analytics.usage_events` (partida por mês, 13 meses, só
  acréscimo) e `analytics.usage_daily` (o resumo por dia de Brasília). Um evento guarda o tipo, se foi o OneJur ou uma
  pessoa, o módulo, se é teste e a origem, tudo de valores fechados: nunca id, nome, número ou texto (regra 7). É
  escrito pelo comando que faz a coisa, na mesma transação, por `private.usage_event`, que nunca derruba o ato: uma
  falha dele vira alerta do operador. O escritório dito ao evento serve só para saber se é de teste (D44) e não é
  guardado. `analytics.usage_rollup`, uma vez por dia, refaz os três últimos dias. pgTAP `ops/uso_da_plataforma.sql`.
- **A tela**: o cartão "Uso da plataforma em 30 dias" na visão geral do console, uma linha por evento com o total, os
  sete últimos dias, quantos o OneJur fez sozinho e os de teste, à parte e fora da conta, o mais frequente primeiro.
- **Fica para depois**: os eventos das outras fases, cada um com o seu comando, e a leitura deles na página de
  Números do operador.


## 2026-12-11 · F1, corrigir um roteiro à mão, e dois passeios

- **O painel "Corrigir à mão"** (paridade ID-036): no passo Roteiros e na página nova "Roteiros das áreas" das
  configurações, um painel à direita com tudo o que o OneJur escreveu, em sete partes que abrem e fecham (os tipos de
  caso com os documentos e as peças, as perguntas com para onde vai cada resposta, as etapas, o trabalho fora do
  processo, as palavras ao cliente, os tribunais e os dados sensíveis). Um texto em branco é dito no próprio campo antes
  de mandar, e o foco vai a ele; fechar com mudanças pergunta antes; o que foi guardado vale na tela e no painel na
  hora, sem esperar a próxima leitura da página. O painel só carrega quando abre.
- **A página "Roteiros das áreas"** (`/settings/roteiros`, ID-A09): os mesmos cartões do passo a passo, depois dele; quem
  gerencia corrige, pede mudança, publica e tira de uso, e o resto da equipe lê em que pé está cada área.
- **Passeios feitos no projeto de desenvolvimento**, com gente inventada e tudo apagado no fim: o timbrado inteiro (o
  Word copiado pelo LibreOffice do VPS em uma versão nova do trabalhador, o logo tirado do cabeçalho dele, o PDF, o
  arquivo quebrado, a confirmação pelo cartão e pelo passo, o celular), o editor de roteiros e o cartão de uso do
  console. Um navegador sem tela não desenha um PDF num quadro, então a página de exemplo foi conferida à parte.
- **O console** ganhou, na lista da visão geral, os caminhos para Módulos e IA.


## 2026-12-11 · F1, os avisos aos escritórios, as configurações da plataforma e os canais de suporte

- **O banco** (`0040_os_avisos_do_onejur_aos_escritorios`): `msg.announcements` e `msg.announcement_dismissals`. Um aviso
  tem título, texto, nível (informação, atenção ou urgente), um endereço que abre, começo e fim; sai do ar sem ser
  apagado, e cada pessoa o dispensa uma vez. Chegam com quem olha, na primeira transação da casca (`api.my_frame`), e
  uma escrita do operador move `ops.platform_rev`, que a tela aberta percebe na conferência seguinte. A chave nova
  `support` de `ref.settings` guarda os canais do suporte do OneJur. `admin.set_setting` muda as chaves de configuração,
  na trilha com o valor de antes, e recusa as dos preços da IA, que têm página própria. pgTAP
  `msg/avisos_do_onejur.sql`, 27 provas.
- **`/admin/avisos`** (OP-027): escrever, corrigir e tirar do ar, com onde cada aviso está e quantas pessoas o
  dispensaram. O dia e a hora são de Brasília.
- **`/admin/configuracoes`** (OP-025): os números que a plataforma lê como dado, em cinco grupos, cada um com a sua
  faixa, guardado sozinho e dito por quem e quando mudou. O que não está na lista muda por migração, ao lado do código
  que lê. Os canais do suporte (ID-069) ficam ali até `/admin/site`, da F8.
- **Na casca**: a faixa do aviso no alto de todas as páginas, com o x que só aparece fora da visita de suporte, e os
  canais do suporte no menu da pessoa, escondidos enquanto não há nenhum.


## 2026-12-11 · F1, os módulos do escritório, os textos legais e as versões das linhas

- **O banco** (`0041_os_modulos_do_escritorio_os_termos_e_as_versoes_das_linhas`): cada módulo ganhou uma linha do que
  cobre. `ref.consent_kinds` diz quais textos legais existem e quais uma pessoa aceita; `core.consent_terms` guarda
  cada versão, congelada depois de publicada; `core.consent_acceptances` guarda quem aceitou qual versão e onde, uma
  vez, e só muda para ser revogado. `ops.record_versions` guarda como a linha era antes de cada mudança, nos aceites,
  nas assinaturas e nas faturas. pgTAP `core/termos.sql`, 34 provas.
- **`/settings/modulos`** (ID-044): os módulos do escritório com desde quando, os que ele pode contratar e os que vêm.
  Nada se compra ali. Nenhum módulo está pronto ainda, então todo escritório lê "Nenhum módulo contratado".
- **`/admin/termos`** (OP-024, OP-A07): o operador escreve, vê como as pessoas vão ler e só então publica; as versões
  anteriores ficam com quantas pessoas as aceitaram. O código não escreve nenhum texto legal (D9).
- **O aceite** (ID-A01): quem cria a conta aceita os textos em vigor que a página mostrou, e o banco confere quais
  eram. Uma versão nova é pedida na página seguinte (`/aceite`), antes de tudo, nunca numa visita nem ao operador; sem
  texto publicado, nada é pedido e a página do convite não diz nada. `/legal/termos`, `/legal/privacidade` e
  `/legal/cookies` leem o texto em vigor, fora do índice até o site da F8.

## 2026-12-11 · F1, os trabalhos no console e o que se guarda e por quanto tempo

- **O banco** (`0042_a_fila_no_console_e_a_guarda_dos_dados`): `ops.retention_policies` diz, num só lugar, cada classe
  do que se guarda, com o domínio, o prazo, o que acontece no fim, a base e o trabalho que aplica; `ops.retention_runs`
  guarda cada passada e quanto saiu. O prazo das tabelas por mês saiu de `ref.partitions` para lá. O tipo novo
  `ops.retention`, diário, abre um trabalho por classe, e cada um apaga o que venceu pelo dado da hora. Treze classes
  nasceram: a trilha do que foi feito segue sem prazo até D10. pgTAP `ops/console_dos_trabalhos.sql`, 31 provas.
- **`/admin/trabalhos`** (OP-053): se o trabalhador está vivo; o que parou, por tipo e erro, com tentar de novo ou
  descartar com motivo, na trilha; o que está atrasado ou espera outra tentativa; as agendas, com a próxima vez e como
  acabou a última; o que a conferência de hora em hora corrigiu em sete dias; as últimas execuções; as raias; e o que se
  guarda. A chave e o que um trabalho carrega nunca aparecem.
- **Na fila**: um trabalho parado que outra execução fez depois sai sozinho; antes ele ficava na lista para sempre.

## 2026-12-11 · F1, os dados da pessoa e o pedido de exclusão

- **O banco** (`0043_os_dados_da_pessoa_e_o_pedido_de_exclusao`): `core.person_data_requests` guarda o pedido de uma
  pessoa para apagar a conta, um em aberto por vez, com o dia até quando se responde (`person_request_days`, 15). O
  operador é avisado na hora e três dias antes do fim. Um pedido respondido some depois de 5 anos, pela retenção. pgTAP
  `core/dados_da_pessoa.sql`, 46 provas.
- **`/settings/seus-dados` e `/comecar/seus-dados`** (ID-A13, para quem tem escritório e para quem não tem): baixar
  tudo o que se guarda da pessoa, num arquivo, na hora; pedir a exclusão e desistir dela. O titular com mais gente no
  escritório passa a titularidade antes.
- **`/admin/pedidos`** (OP-A18): os pedidos em aberto, o prazo de cada um, e as duas saídas: excluir a conta, que fecha
  o pedido e avisa por e-mail, ou responder sem excluir, com o motivo que a pessoa lê.
- **No console dos trabalhos**: as últimas execuções deram lugar às de 24 horas por tipo e às falhas de 7 dias.
- **No banco de teste**: o modelo só recebe o nome quando está inteiro, então uma execução interrompida não deixa um
  modelo pela metade para a próxima.

## 2026-12-11 · F1, a conta da pessoa, as boas-vindas e quem decide

- **O banco** (`0044_a_foto_da_pessoa_no_escritorio`): a foto é da pessoa naquele escritório
  (`core.memberships.photo_file_id`), um PNG de até 256 pontos; ao sair da equipe, o arquivo é recolhido. Trocar o
  e-mail de entrada fica na trilha, sem os endereços. pgTAP `core/foto_e_email.sql`, 29 provas.
- **O perfil e a segurança** (ID-039, ID-007, ID-010, ID-012, ID-038): nome, foto, e-mail de entrada (confirmado no
  endereço novo e no atual) e senha numa página; até dois aparelhos do segundo fator, nunca tirando o último, e a
  entrada aceita o código de qualquer um. O operador tem a sua em `/admin/conta`.
- **O modo escuro** pelo menu da pessoa, no escritório e no console (o cookie `tema`).
- **As boas-vindas** (ID-013): um aviso no sino e um e-mail, uma vez por pessoa, ao fundar ou entrar num escritório.
- **O sino** (OP-036): o número soma o que espera a pessoa e os avisos novos, e acompanha os avisos que chegam.
- **Quem decide pelo escritório** (ID-016; o dono, 2026-10-30): `private.decides()` é a única regra: um sócio, ou quem
  gerencia onde ninguém é sócio. Vale para quem assina e para o que o OneJur decide sozinho. Antes, quem gerencia
  decidia sempre. O acesso do suporte segue de quem gerencia ou decide. pgTAP `core/quem_decide.sql`, 17 provas.
- **A sessão**: uma renovação que falha por rede não derruba a pessoa.

## 2026-12-11 · F1, o dossiê completo e a suspensão da assinatura

- **O banco** (`0045_a_suspensao_da_assinatura_e_o_dossie_do_escritorio`): o operador suspende a assinatura de um
  escritório e a reativa, com motivo. Suspensa, ela não dá plano: o escritório fica com a cortesia ou com o piso, a
  cobrança no Asaas continua, e quem gerencia lê no sino e na página do plano. pgTAP `billing/suspensao.sql`, 34
  provas.
- **O dossiê** (OP-008, OP-009, ID-063): o que o escritório pagou e as últimas cobranças; as entradas da equipe em 30
  dias, os textos legais aceitos e as visitas do suporte; e o funcionamento, com o que parou primeiro. Cada parte é
  uma leitura que falha sozinha.
- **A lista** (OP-005): o plano, o preço, a próxima data e o recebido em cada linha, e os ladrilhos Cancelamento
  marcado e Suspensos. A visão geral avisa das assinaturas suspensas.
- **O que é provisório** (OP-A20): a visão geral lista o `docs/temporario.json`, com o que passou do dia de rever.
- **Os textos** (SP-044, SP-045, PL-041): um teste falha com uma linha do catálogo que ninguém usa, uma que o banco cita
  e não existe, uma vazia, ou uma dica acima de 200 caracteres. Seis linhas sobravam e saíram.
- **O modo escuro**: o botão cheio, o número do sino e o item escolhido do menu usam o passo do azul que se lê ali.

## 2026-12-11 · F1, os dados do escritório lidos dos documentos dele (0046)

Pronto quando (paridade ID-023; o dono, 2026-11-20: "solicitados em formulário somente na ausência"): o OneJur lê o que
um documento do escritório diz dele, preenche só o que falta e marca até uma pessoa confirmar.

- **O banco**: `core.firm_profile` ganhou o CNPJ, o telefone e `read` (os campos lidos e de onde). A leitura
  `firm_paper` é pedida por quem gerencia a conta e aceita também Word; quando termina, `private.fill_firm_office`
  preenche, na mesma transação, o endereço (só inteiro e só onde não há nenhum), o e-mail, o telefone, a inscrição da
  sociedade e o CNPJ, cada um só onde está vazio, abre a pendência "Conferir os dados do escritório que o OneJur leu"
  (`core.office_confirm`) e fica na trilha com os campos, nunca os valores. O timbrado copiado é lido sozinho, sem
  ninguém pedir. `api.confirm_firm_office` confirma; salvar o formulário também. `core/dados_lidos.sql`, 37 asserções.
- **A leitura**: tarefa nova `escritorio.documento.leitura` (a 52ª, versão 1, em `seeds/ai/versoes_escritorio.sql`).
  `firmPaperReadingOf` confere CEP, e-mail, telefone e CNPJ por regra; de um Word, o texto vai no pedido
  (`@onejur/documents/docx-text`) e o que não está escrito nele fica de fora. A costura do executor lê um Word inventado
  até o dado no escritório.
- **A tela**: os campos do escritório são um componente só (`office-fields.tsx`), em "Dados do escritório" e no passo do
  passo a passo, que agora começa pelo papel timbrado e por "Preencher por um documento"; o que ninguém escreveu segue o
  banco, então uma leitura que termina com o formulário aberto chega nele. A página diz o que foi lido, que pode errar,
  e "Está certo". O checkout parte do CNPJ e do telefone lidos.
- **Fica para F4**: os advogados que os papéis citam e não são da equipe, com os modelos do escritório, que são quem os
  usa.
- **Também**: as caixas da paridade de F0 e F1 já entregues marcadas (119 linhas), e o `docs/PRODUCT.md` com as decisões
  D3, D5, D6, D8 e D43 como aceitas (ID-A15).

O passeio da 0046 no projeto de desenvolvimento (o trabalhador de lá lê com o dublê da IA, então a resposta do modelo
foi entregue pelo passeio): um Word de procuração preencheu o formulário inteiro, cada campo marcado como lido; o
cadastro vazio do escritório foi preenchido e marcado no banco; a página disse o que foi lido, a pendência apareceu na
espera e "Está certo" fechou as duas; com o cadastro vazio de novo, o timbrado em PDF enviado no passo foi copiado e
lido sozinho, e o passo aberto recebeu os dados sem recarregar; o passo coube no celular; nenhum erro nas páginas.

## 2026-12-11 · F1, os documentos do roteiro de uma área (0047)

Pronto quando (paridade ID-036, "até três documentos"; ONE 0273): quem gerencia a conta manda papéis da área e o
OneJur escreve o roteiro de novo lendo-os.

- **O banco**: `core.area_script_papers` (os papéis à espera da escrita de uma área, no máximo três) e o propósito de
  arquivo `area_script` (PDF, foto ou Word, até 10 MB, devolvido em três dias se nada o usar).
  `api.add_area_script_papers` só para quem gerencia, com o segundo fator e nunca numa visita; recusa arquivo de outro
  escritório ou de outro propósito e um quarto papel; pede a escrita (`api.ask_area_script`, as palavras de uma mudança
  já digitadas mantidas) e fica na trilha com quantos, nunca os nomes. O alvo do trabalhador traz os papéis com onde
  estão os bytes; quando o roteiro fica escrito, `private.area_script_papers_gone` os devolve na hora; uma escrita que
  falha os guarda para a próxima tentativa. `core/roteiro_documentos.sql`, 17 asserções.
- **O trabalhador**: um PDF ou uma foto vão anexados, um Word pelas palavras (`docxText`), cada um nomeado em
  `documentos`; um papel ainda em medida espera alguns segundos, um recusado, sumido ou grande demais fica de fora. A
  costura do roteiro escreve com um PDF e um Word e confere o que o modelo recebeu e a devolução.
- **A tela**: no cartão de cada área, para quem gerencia, "Documentos da área" com "Mandar documentos" (até três de uma
  vez; uma foto diminui no navegador); enquanto o OneJur escreve, o cartão diz quais está lendo. O mesmo cartão está no
  passo Roteiros e em "Roteiros das áreas".
- **Falta de ID-036**: só a leitura dos processos do último ano, que vem com as publicações (F5).

O passeio da 0047 no projeto de desenvolvimento, com o trabalhador já no código novo: um escritório inventado com o
perfil aprovado recebeu o primeiro rascunho da área; mandados um Word e um PDF no cartão, o cartão disse "O OneJur está
lendo: procuracao.docx · lista.pdf" e "escrevendo de novo"; a versão 2 chegou, os papéis saíram da área e os arquivos
ficaram para devolver; a trilha teve o envio; o passo coube no celular; nenhum erro nas páginas.

## 2026-12-11 · F1, apagar os dados de teste (0048)

Pronto quando (paridade ID-046, OP-043, OP-A14; D44, aceita em 2026-12-10): num escritório que o operador marcou como de
teste, quem decide por ele apaga o trabalho do escritório para testar de novo.

- **O banco**: `ops.mark_sources.test_data` declara, tabela por tabela, o que é trabalho de teste (hoje só
  `ops.import_batches`; casos, clientes, conversas, publicações, prazos e audiências se declaram na fase que os cria,
  na mesma migração). `api.test_data_view` lê se o escritório é de teste, se quem lê decide e as contagens por tópico;
  `api.clear_test_data` exige o escritório de teste, quem decide, o segundo fator, nada de visita e a palavra "apagar"
  conferida no banco, trava a linha do escritório, apaga as linhas do escritório em cada tabela declarada e fica na
  trilha só com as contagens. `core/dados_de_teste.sql`, 14 asserções, com dois escritórios e a conferência de que toda
  tabela declarada tem a coluna do escritório.
- **A tela**: o cartão "Dados de teste" no fim de "Dados do escritório", só num escritório de teste, na mesma leitura
  da página: o que seria apagado contado por tópico, o que fica, e "Apagar os dados de teste" num diálogo que pede a
  palavra; quem não decide lê o cartão sem o botão.
- **Fica para quando houver**: os bytes dos arquivos de um caso apagado vão pela fila (`ops.storage_remove`) quando os
  casos tiverem arquivos (F3); CA-A15 (nenhuma contagem de módulo num escritório sem ele) fica atendida pelo desenho,
  já que só aparece tópico com registro, e ganha o teste com o módulo em F13.

O passeio da 0048 no projeto de desenvolvimento: num escritório que não é de teste o cartão não aparece; marcado como
de teste e com duas importações, o cartão contou "2 registros de trabalho para apagar: casos e importações"; o
advogado leu o cartão sem o botão; a sócia abriu o diálogo, o botão esperou a palavra, e com "apagar" as importações
saíram, o cartão disse quantas e que não há mais nada; a página coube no celular; nenhum erro nas páginas.

## 2026-12-11 · F1, os itens miúdos de plataforma e site

- **SP-043**: o pgTAP `ops/regras_de_texto.sql` passa as regras de texto (sem travessão, ponto de exclamação, emoji ou
  as palavras proibidas) em toda coluna de texto que o banco semeia nos esquemas `ref`, `msg` e `billing`; nenhum texto
  de hoje as fere. O catálogo e as literais já eram conferidos desde F0.
- **SP-048**: `LOCALES` como lista de um em `@onejur/content`, com `Locale` e `LOCALE`; as três raízes, as datas, os
  números e os catálogos dos domínios leem dali, e os catálogos são um `Record` sobre `Locale`.
- **PL-025**: o que mudou há pouco fica marcado por seis segundos (`ui/fresh.ts`, puro e testado, e `ui/use-fresh.ts`);
  o primeiro uso é o cartão de cada área no passo Roteiros, que o OneJur muda sozinho.
- **ID-A16**, em parte: o orçamento de JavaScript do convite (`/convite` com um token que não abre nada, 179,7 kB de
  190) entra no conferir; o das configurações precisa de sessão e vem com as jornadas no Playwright.
- **ID-030** adiado para F13 com a razão escrita na paridade: sem um módulo que tenha passo a passo, o encaixe não teria
  o que testar.
- **SP-037** fica aberto para o dono: o ONE escrevia o texto em Mulish e os títulos em Urbanist; o F0 seguiu o canvas
  aprovado só com a Urbanist. Os tipos só mudam quando o dono pede.

## 2026-12-11 · F1, o passeio do "Pronto quando"

O passeio de ponta a ponta no projeto de desenvolvimento, com o build de produção, passou nos cinco pontos da seção 6:

1. o operador entrou com o segundo fator e convidou um escritório em `/admin/convites`, e o link voltou para copiar;
2. a sócia abriu o link, criou a conta, registrou o segundo fator, fundou o escritório com o nome do convite e fez o
   passo a passo do núcleo: o papel timbrado copiado pelo OneJur e lido na ficha do escritório, com o passo aberto
   preenchido sem recarregar; as áreas e a operação; o convite do advogado dentro do passo Equipe; o perfil e os dois
   roteiros escritos pelo OneJur (o dublê no trabalhador de desenvolvimento), aprovados e publicados por ela; ela
   assina; o início disse que o OneJur espera o primeiro caso;
3. o advogado abriu o convite no celular, criou a conta com o segundo fator, entrou no escritório e fez o seu passo a
   passo (WhatsApp e OAB); o início coube no celular;
4. o operador deu uma cortesia ao escritório no dossiê;
5. o operador viu o escritório na lista, deu o módulo (posto disponível só durante o passeio e voltado a "em breve" no
   fim, já que nenhum módulo saiu) e, com o suporte autorizado pela sócia, entrou como o advogado: a faixa da visita
   apareceu e salvar o nome foi recusado com "Numa visita de suporte nada é gravado.", o nome igual no banco.

Nenhum erro nas páginas; tudo o que o passeio inventou foi apagado no fim. A assinatura paga fica para quando houver
faixas e preços (D7) e o sandbox do Asaas: o dublê passou nos testes de contrato e na jornada de F1 da cobrança.

Fica de F1, com o seu destino escrito na paridade: ID-030 (F13), ID-036 (os processos do último ano, com F5), ID-043
(a página nasce em F3), ID-055 (o aviso de fim de período, com a D7), ID-A03 (o Asaas de verdade, com o sandbox),
ID-A16 (o orçamento das configurações, com as jornadas no Playwright) e SP-037 (a fonte do texto, pergunta ao dono).

## 2026-12-11 · F3, o caso e as pessoas (0049)

A primeira fatia de F3 põe de pé o caso, as pessoas e a regra que diz com quem o caso está:

- **O banco** (`0049_o_caso_e_as_pessoas`): o esquema `cases` com `cases.cases` (o número por escritório, a área, o
  módulo e a sua versão carimbada pelo gatilho, o roteiro da área em vigor, a origem, o estágio, quem responde, a nota
  do escritório e a marca de teste de um escritório de teste), `cases.parties` (autor e responsável legal),
  `cases.case_state` (o que a regra disse, com a revisão que leu) e `core.people`, a pessoa do escritório com o CPF
  único por escritório e o que o OneJur leu de cada campo. Todos nas marcas, com as políticas e os gatilhos gerados.
- **A regra** `caso-v1` (`@onejur/rules/caso`): dos fatos do caso, com quem ele está (o cliente, o escritório, o
  OneJur, o tribunal, ninguém), por quê, em que passo, desde quando, quando fica parado (7 dias com o cliente, 3 com
  o escritório) e as linhas do topo com o dono de cada vez; em testes de tabela.
- **O trabalho** `cases.state`: o comando só enfileira; o trabalhador lê `worker.case_facts`, roda a regra e grava em
  `worker.case_state_save` só quando a revisão não é mais velha e o conteúdo muda; o conferente enfileira o caso sem
  estado, o de revisão mais nova e o que o tempo mudou.
- **Abrir à mão**, a exceção: `/casos/novo` (gaveta e página) começa pela identidade e pelo comprovante, lidos pela
  ilha de leitura de F2 e marcados "Lido pelo OneJur"; digitar é a contingência. `api.open_case` pega a área do
  escritório (a de um módulo só com o módulo dado), toma a pessoa pelo CPF que o escritório já tem completando só o que
  falta, dá o próximo número, grava o evento na linha do tempo e o registro sem dado da pessoa, e nunca numa visita.
- **A lista** `/casos`, no menu: as visões com as suas contagens, a área, a busca por número, nome ou parte do CPF, uma
  página por vez no servidor, e o vazio que diz que o OneJur espera o primeiro caso. **O caso** `/casos/[id]`: o
  cabeçalho, o topo com as linhas da regra, as pessoas, o resumo e o caminho.
- A ilha de leitura passa a devolver o arquivo que leu a quem a usa (`onRead(result, fileId)`), para marcar cada campo
  pelo documento que o deu.

Testes: pgTAP `cases/caso.sql` (48, com dois escritórios), a costura do trabalho `cases.state` e a regra (16 casos).

O passeio no projeto de desenvolvimento, com o build de produção, passou inteiro: a lista vazia que diz que o OneJur
espera o primeiro caso; o painel sobre a lista, que pergunta a área e começa pela identidade, lida e marcada campo a
campo; o caso aberto com o número 1, quem o abriu respondendo por ele e o estado calculado pelo trabalhador do VPS
chegando ao topo; a lista com a busca por parte do CPF; o mesmo CPF digitado à mão abrindo o caso 2 para a mesma
pessoa, só completando a cidade; e as três telas no celular. Ele achou e corrigiu:

- a marca do que o OneJur leu era validada como um registro de todas as chaves (o `z.record` do Zod 4 sobre um enum é
  exaustivo), e todo caso aberto pela leitura voltava "Confira os campos marcados": agora `z.partialRecord`, e o teste
  da porta manda uma marca só;
- a busca ia no endereço, contra a regra da paridade (CA-081): agora vai por POST, fica num cookie curto só de
  `/casos`, e o endereço leva só `busca=1`;
- a chave das partes para a pessoa era conferida no meio da cascata, e um escritório com casos não podia ser apagado:
  a 0050 a confere no fim da transação, e uma pessoa que ainda é parte de um caso que fica continua recusada.

## F3, o link do cliente (0051), 2026-12-11

O segundo corte de F3: o cliente, que nunca tem conta, chega ao seu caso por um link. O que está:

- **O banco** (`0051_o_link_do_cliente`): `cases.client_link_state`, o estado de cada link de uma parte (quem o fez e
  quando, quando vence, quando e como foi mandado, quando o cliente o abriu pela primeira vez, quando e por que foi
  encerrado: renovado, pelo escritório, caso encerrado ou a parte saiu), um só vivo por parte; `cases.link_visits`, a
  contagem das aberturas, fora das marcas. O token é o de `core.access_links` de F1, do tipo `client`, guardado só
  como SHA-256, e vale `client_link_days` (30, em configuração).
- **Os comandos**: `api.client_link_make` encerra o link vivo da parte como renovado, faz o novo, grava o evento na
  linha do tempo e o registro, e enfileira o estado do caso; `api.client_link_sent` guarda a primeira vez que foi
  mandado (copiado ou pelo WhatsApp); `api.client_link_end_now` encerra. Nenhum numa visita, todos com o segundo fator.
- **A leitura** `api.link_view(token)`, só para o papel do servidor: resolve o token uma vez e devolve, numa leitura, a
  marca do escritório, o primeiro nome da pessoa e os fatos do caso; o link vencido ou encerrado diz isso com o nome do
  escritório, e o que não existe não diz nada. A primeira abertura grava o evento e muda o estado do caso.
- **A regra** `caso-v1` passa a ler o link: aberto e não mandado, a vez é do escritório (`link_to_send`), desde quando
  foi feito; o vencimento entra no próximo momento em que o estado muda.
- **O cartão** "Link do cliente" no caso: fazer o link, mostrar o endereço uma vez, copiar ou abrir o WhatsApp do
  escritório com a mensagem pronta (cada um marca o link como mandado), renovar e encerrar. Até o WhatsApp de F4, o
  escritório manda o link do seu telefone, e o cartão diz que o OneJur o mandará sozinho quando o WhatsApp estiver
  ligado.
- **A página** `/c/[token]`, num layout raiz próprio (`(cliente)`), sem MUI e sem o nome OneJur: o logo do escritório
  por endereço assinado de 10 minutos, a cor só onde lê sobre branco, "Olá" com o primeiro nome, o caso, o que falta de
  você e o que já foi feito, como o canvas D2 aprovado; fora dos buscadores, sem referrer, e o robô de prévia de um
  mensageiro recebe uma página vazia e não conta como visita.

Testes: pgTAP `cases/link.sql` (38, com dois escritórios: o token de um escritório não abre nada do outro, o link
encerrado e o vencido, a contagem, a primeira abertura uma vez só), a regra (19 casos) e a porta dos comandos.

Fica para depois, anotado: o limite de tentativas por endereço nas páginas por token (o token de 192 bits torna a
adivinhação inútil, e o limite entra com a borda); os limites por link de arquivos, dependentes e tentativas de CPF
entram com o corte C, que é onde o link recebe arquivos. O orçamento da página ficou em 174 kB medidos (190 de teto):
o plano dizia 150, abaixo do que o próprio Next com o React manda a qualquer página.

O passeio no projeto de desenvolvimento, com o build de produção, passou inteiro na primeira volta: o logo do
escritório mandado e medido; o caso aberto à mão com o cartão que diz que o cliente ainda não tem o link; o link feito,
o endereço mostrado uma vez, copiado e marcado como mandado, e o caso passando ao cliente; a página aberta num celular
sem sessão, com "Olá, Maria", o logo e o nome do escritório, nunca o OneJur, fora dos buscadores e sem referrer; a
primeira abertura gravada, o caso passando a pedir os documentos; o robô de prévia do WhatsApp sem nada do caso e sem
contar a visita; o cartão com enviado, aberto, as visitas e o vencimento; o link renovado, o anterior dizendo que foi
encerrado; o link encerrado pelo escritório; o vencido; e o endereço que não abre nada.

## F3, os documentos pelo link e a conferência (0052), 2026-12-11

O terceiro corte de F3: o cliente manda os documentos pelo link, o OneJur confere cada um, e o escritório decide o que
ficou para uma pessoa. O que está:

- **O banco** (`0052_os_documentos_do_caso`): `cases.needs`, o que o caso pede a cada pessoa (chave, nome, tipo,
  essencial ou dispensável, estado: devido, enviando, conferindo, para decidir, aceito, recusado com o motivo, não
  tenho), escrito na abertura pelos documentos do tipo de caso do roteiro da área ou, sem tipo, a identidade e o
  comprovante de endereço de cada autor; `docs.case_documents`, cada arquivo mandado, com a fonte, o estado, a sugestão
  do OneJur, o que segurou a decisão (identidade ou conta em nome de outro, conta sem data legível), o que foi lido, a
  corrida da IA, a aprovação e quem decidiu e como. O propósito de arquivo `case_document` (30 MB, PDF e fotos, HEIC
  incluído) e as configurações `link_files_max` (60), `dispensable_days` (7) e `address_proof_months` (3).
- **O link**: `api.link_upload_reserve` reserva o envio de um pedido (recusa o pedido resolvido, o 61º arquivo, o tipo e
  o tamanho fora do propósito), o navegador manda o arquivo direto ao armazenamento, já diminuído quando é foto, e
  `api.link_upload_finish` o entrega à medida e à conferência; `api.link_not_have` diz "não tenho" de um dispensável. A
  página mostra, na ordem, o que falta de você (um botão por pedido, o motivo da recusa sob o que voltou), o que o
  escritório está conferindo e o que já foi feito, e se atualiza sozinha enquanto algo está sendo conferido.
- **A conferência** (`docs.check_document`, no trabalhador): o arquivo recusado pela medida volta ao cliente com o
  motivo em palavras; o que o modelo lê vai à tarefa `caso.documento.conferencia`, e a regra `@onejur/rules/conferencia`
  decide o que fazer da resposta: a conta de mais de três meses é recusada, a conta sem data, a conta e a identidade em
  nome de outro esperam uma pessoa. O nome lido nunca preenche o cadastro; o CPF, o nascimento, a nacionalidade e o
  endereço só preenchem o que está vazio, marcados como lidos do documento. O que a decisão `document_check` manda uma
  pessoa ver espera como aprovação (`docs.check_decided` aplica a decisão), e a foto que o modelo não lê (HEIC, ou
  maior que os 5 MB que ele aceita) espera uma pessoa, nunca recusada pelo limite do modelo.
- **O cartão** "Documentos" no caso: cada pedido por pessoa, na ordem do que pede a pessoa, do trabalho do OneJur, do
  cliente e do resolvido; abrir o arquivo por endereço assinado de 10 minutos; aceitar ou recusar com o motivo que o
  cliente lê, com o segundo fator, decidindo a aprovação junto.
- **A regra** `caso-v1` passa a ler os pedidos: o documento para decidir e a conferência que falhou ficam com o
  escritório, a conferência em curso com o OneJur, o essencial devido com o cliente, e o dispensável espera "não tenho"
  ou os 7 dias desde a primeira abertura do link.

Testes: pgTAP `cases/documentos.sql` (51, com dois escritórios), a regra da conferência (11) e a do caso (29), a porta
dos comandos e a costura do estado.

Fica para depois, anotado: a medida da foto na chegada (CA-038), a normalização para os tribunais (CA-039), os momentos
das provas (CA-043), o envio pelo escritório no cartão, a linha de atenção do documento parado, a escolha do escritório
sobre a conta em nome de outro (CA-044) e a leitura do HEIC, que espera a normalização. A conferência não tem teste da
porta com o armazenamento: o passeio a cobre.

O passeio no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS conferindo com o provedor de
teste (a chave U7 ainda não existe), passou inteiro na quarta volta: o caso aberto à mão pedindo a identidade e o
comprovante da autora; a página no celular com o que falta, o dispensável marcado "Se tiver" e a linha da hora
registrada; a foto da identidade e o PDF da conta chegando, a página dizendo que o escritório confere; cada arquivo
medido e conferido numa corrida registrada da IA, a identidade aceita pelo OneJur e a conta sem data lida deixada ao
escritório; uma foto HEIC esperando uma pessoa; no cartão, a sócia aceitando a foto, recusando a conta com o motivo e
o cliente lendo o motivo sob o pedido e mandando outra; o "Não tenho" de um dispensável; e, com tudo resolvido, a
página dizendo que a procuração vem a seguir e o caso passando ao OneJur. Ele achou e corrigiu:

- a foto HEIC e a foto acima dos 5 MB do modelo eram recusadas ao cliente, a segunda com "de até 30 MB": agora esperam
  uma pessoa, e o cartão diz por quê;
- o pedido cuja conferência falhou dizia "O OneJur está conferindo" enquanto o arquivo pedia uma decisão: agora espera
  o escritório, contado uma vez só nos fatos do caso, e o cartão não diz que o OneJur pode ter errado onde ele não
  decidiu.

## F3, a procuração no papel timbrado e o código que a confere (0053), 2026-12-11

O quarto corte de F3, a primeira metade do pronto 3 ("a procuração sai no papel timbrado e o cliente assina"): o
OneJur emite a procuração sozinho, e qualquer pessoa confere o que ele emitiu. A assinatura vem no corte seguinte. O
que está:

- **O banco** (`0053_os_papeis_do_caso`): `docs.issued_documents`, cada versão do que o OneJur emite, com o código
  público de 12 caracteres, o hash dos bytes e a versão que ela substitui, nunca apagada (retirada com quem e por quê);
  `docs.case_papers`, os papéis que o cliente assina, um por pessoa e tipo (por ora a procuração), emitindo, emitido,
  faltando um dado (com o que falta), não emitido (com o código) ou cancelado, que fica cancelado.
- **O avanço** (`cases.advance`, `worker.case_advance`): quando todos os documentos essenciais do cliente estão
  aceitos, uma procuração para cada autor, escrita uma vez; o pedido que mudou de estado pede o avanço; a procuração
  que esperava um dado é tentada de novo só quando o cadastro já o tem (`private.paper_ready`), e a rede de cada hora
  pega o caso que ficou para trás.
- **A emissão** (`docs.papers_issue`, na raia render): a regra `@onejur/rules/papeis` preenche a procuração geral da
  plataforma com o cadastro (palavras neutras para a pessoa, a cláusula especial só quando o caso diz a ação e contra
  quem) ou diz o que falta (o CPF, o endereço completo, quem assina pelo escritório com o registro na OAB); o texto vai
  ao papel timbrado confirmado do escritório (uma folha A4 em branco até ele ter um), com espaço no pé de cada página
  para o selo, que leva o código, o endereço para conferir e o QR (`@onejur/documents/stamp`); o PDF é guardado pela
  reserva, como o do timbrado, e a versão gravada com o hash. Sem o endereço do app (`APP_ORIGIN`), a procuração não
  sai e o cartão diz por quê.
- **O cartão** "Papéis para assinar" no caso, que aparece quando há papel ou quando os documentos acabaram: o que
  espera o escritório primeiro (o que falta, com o caminho para a Equipe quando falta quem assina; tentar de novo), o
  trabalho do OneJur, e a procuração emitida com o PDF, o código e a linha que pede conferir os dados; cancelar pede o
  motivo.
- **A regra** `caso-v1` lê os papéis: faltando dado ou não emitido, o caso fica com o escritório; emitindo, com o
  OneJur; emitida, o envio para assinar vem a seguir.
- **A página** `/verificar` e `/verificar/[código]`, no layout leve, fora dos buscadores e sem referrer: o escritório
  que emitiu por meio do OneJur, o tipo, a versão, o dia, se foi retirada ou substituída, e a comparação do arquivo
  que a pessoa tem, feita no navegador dela, sem o título nem o conteúdo.
- **O VPS**: o passo `origem` de `scripts/vps/preparar.mjs` dá ao trabalhador de desenvolvimento o `APP_ORIGIN` do
  `.env.local` (o servidor desta máquina, onde rodam os passeios).

Testes: pgTAP `cases/papeis.sql` (37, com dois escritórios), a regra dos papéis (4) e a do caso (33), o código e o selo
(`@onejur/documents`, 40 ao todo), a porta dos comandos.

Fica para depois, anotado: os modelos do escritório para a procuração e o contrato (F5, com a biblioteca), as
declarações de residência e de hipossuficiência, o menor assinando junto, a versão nova de um papel emitido quando o
cadastro muda, a linha de atenção do papel com dado faltando e o registro no
`ops.work_ledger`; a procuração geral é provisória até a revisão do curador (D23).

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS (`f3d-viva.mjs`,
25 de 25; `f3d-equipe.mjs`, 2 de 2; nenhum erro nas páginas): um escritório inventado confirma o timbrado em PDF e abre
um caso à mão com o CPF e sem endereço; aceitos os documentos essenciais, a procuração espera o endereço e quem assina,
e o cartão diz as duas faltas com o caminho para a Equipe; marcada quem assina na Equipe e escrito o endereço,
"Tentar de novo" emite a procuração no timbrado, com a assinatura do cliente, o código e o QR no pé, e o PDF aberto
pelo cartão é o arquivo cujo hash ficou registrado. No celular, o código digitado em minúsculas acha o documento, diz o
escritório e não o nome do cliente, o mesmo arquivo confere e um arquivo mudado não; um código que ninguém emitiu e um
inválido respondem cada um com suas palavras. O passeio achou um defeito, corrigido em 7e8851e: cancelar uma procuração
já emitida deixava o código dizendo que ela continua valendo; agora o cancelamento retira a versão com o mesmo motivo,
o código diz que o escritório a retirou, e o cartão avisa isso antes de cancelar. Cancelada, o avanço do caso não a
escreve de novo, e a emissão, a nova tentativa e o cancelamento estão na trilha.

## F3, a assinatura do cliente (0054), 2026-12-11

A segunda metade do pronto 3: a procuração emitida vai ao cliente para assinar pela conta de assinatura do escritório,
e o caso segue quando ela volta assinada. O que está:

- **O adaptador** `packages/signatures`, trazido como estava (ZapSign, D4Sign, o dublê e o teste de contrato, 37), com
  os nomes do OneJur e as checagens de índice do TypeScript; o provedor só é aberto em `infra/signatures.ts`, pelo
  cofre, para um uso declarado.
- **O banco** (`0054_a_assinatura_do_cliente`): `docs.signature_envelopes`, um envelope por pedido, reservado antes do
  envio, aberto, incerto, falhou, assinado, recusado, vencido ou cancelado, um só vivo por papel, os assinantes só com
  a pessoa, o nome, o endereço de assinar e quando assinou (o contato é lido do cadastro na hora de enviar, nunca
  copiado); `docs.simulated_envelopes`, o simulador da plataforma fora de produção.
- **O envio** (`docs.signature_open`, raia external): o envelope é marcado antes da chamada
  (`worker.signature_attempt`), então nunca sai duas vezes; sem resposta, fica incerto e espera uma pessoa, nunca é
  reenviado sozinho; o limite do provedor espera uma hora; o token recusado diz que a conta precisa ser conectada de
  novo. Quem envia é o OneJur, sozinho pela decisão `send_signature_papers` (o padrão) ou quando uma pessoa pede.
- **A volta** (`docs.signature_sync`): a consulta de cada envelope aberto, a rede de cada 6 horas (uma vez por dia na
  D4Sign); assinado, o arquivo assinado é baixado, medido e guardado com o hash, e o caso avança na mesma transação;
  recusado ou vencido nunca vira assinado nem é mandado de novo sozinho. Cancelar o papel encerra o envelope e avisa o
  provedor (`docs.signature_cancel`).
- **O cartão** dos papéis mostra a assinatura de cada um: falta a conta (com o caminho para Conexões), esperando o
  envio, enviada, assinada (com o hash e o arquivo), recusada, vencida, incerta; mandar, consultar agora e cancelar com
  o motivo.
- **O link do cliente** ganha a seção Para assinar, com o endereço do próprio cliente no provedor, e `/assinar/[token]`
  mostra só as assinaturas; o layout do cliente foi separado em `app/(cliente)/frame.tsx`.
- **Conexões** ganha o cartão Assinatura do cliente: a conta em uso e, fora de produção, conectar o simulador
  (`SIGNATURES_SIMULATOR`), cuja página `/simulador/assinatura/[id]/[n]` assina ou recusa como o provedor faria.
- **A regra** `caso-v1` lê as assinaturas: sem conta ou esperando uma pessoa, o escritório; enviando, o OneJur;
  enviada, o cliente; todas assinadas, a peça vem a seguir; recusada, vencida ou incerta, o escritório.

Testes: pgTAP `cases/assinatura.sql` (54, com dois escritórios), a regra do caso (40), o contrato das assinaturas (37),
a costura das portas.

Fica para depois, anotado: conectar a conta ZapSign ou D4Sign na tela e os webhooks dos dois, a fonte do limite da
D4Sign, o gov.br e o e-Notariado com a conferência de uma pessoa, o menor assinando ao lado de quem o assiste
(CA-051, CA-052), o arquivo assinado como documento do caso.

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS (`f3d3-viva.mjs`, 34 de
34, nenhum erro nas páginas): a procuração emitida sem conta de assinatura deixa o caso com o escritório, e o cartão
diz que falta a conta com o caminho para Conexões; conectado o simulador ali, o OneJur manda sozinho, o envelope não
guarda contato do cliente e o caso espera o cliente. No celular, o link do cliente, só com a marca do escritório, diz
que falta assinar e leva ao endereço do próprio cliente; assinado no simulador, o arquivo volta com o hash, o PDF
aberto pelo cartão é o desse hash, a linha do caso diz que a petição vem a seguir, e o link e `/assinar` dizem que a
assinatura chegou. Com o escritório pedindo que uma pessoa mande, nada sai sozinho; mandado por ela, recusado pelo
cliente, o caso volta ao escritório e nada é mandado de novo sozinho; mandado de novo, é um envelope novo; cancelado com
o motivo, o provedor é avisado e o endereço deixa de assinar. Os envios, a assinatura e o cancelamento estão na
trilha. O passeio achou dois resquícios, corrigidos no mesmo commit: o papel assinado ainda se dizia emitido e pedia
conferir antes de o cliente assinar, e a seção do link continuava "Para assinar" com tudo assinado.

## F3, as pessoas, a página da pessoa e a busca (0055), 2026-12-11

A primeira metade do pronto 4 ("a lista, as pessoas e a busca funcionam"). O que está:

- **O banco** (`0055_as_pessoas`): a etapa do funil guardada na pessoa (`funnel_stage`, `funnel_since`): cliente,
  lead, não qualificado ou contato. Quem tem um caso aberto passa a cliente na abertura (`api.open_case`), os que já
  tinham caso foram marcados na migração, e lead e não qualificado ficam para o atendimento (F4).
- **As leituras**: `api.people_list` e `api.people_counts` (a lista por etapa, a busca por nome, CPF ou telefone, as
  contagens que batem com a lista), `api.person_page` (a pessoa numa leitura: o cadastro com o que foi lido de um
  documento, os casos com quem está cada um, os documentos que mandou e os papéis emitidos com a assinatura) e
  `api.search_everything` (pessoas primeiro, depois casos, até seis de cada).
- **Abrir um caso para a pessoa**: `private.person_take` aceita a pessoa escolhida do cadastro (`id`), sem nada
  digitado de novo e sem mudar o registro; `casos.openCaseFor` pede só a área e uma observação.
- **As telas**: `/pessoas` com os quatro cartões do funil, cada um com a sua parte do total e abrindo a lista do mesmo
  tamanho, a busca que nunca vai no endereço, as iniciais na cor da etapa, o CPF pelo meio e cliente ativo ou
  ex-cliente; `/pessoas/[id]` com os dados (a marca Lido do documento em cada campo lido), os casos, "Abrir um caso
  para esta pessoa", os documentos e os papéis; "Pessoas" no menu; a busca no topo, que pergunta depois de uma pausa,
  descarta a pergunta que uma nova substitui e fica fora das configurações e do passo a passo, com o que foi digitado
  no corpo do pedido (`/api/busca`).

Testes: pgTAP `cases/pessoas.sql` (25, com dois escritórios), a costura das portas.

Fica para depois, anotado: a nova pessoa pelos documentos e o "Adicionar" do topo (CA-095, CA-101), "não quero
receber marketing" (CA-099), exportar e apagar os dados de uma pessoa (CA-098, espera a D10), o bloco "quem o
escritório atende" (CA-094), o estado inadimplente (F10), as conversas na página da pessoa (F4) e a busca pelo número
do processo (F6).

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção (`f3e1-viva.mjs`, 24 de 24, nenhum erro nas
páginas; o passeio da assinatura, de novo, 34 de 34 com a busca no topo): um escritório com um contato vê a lista e não
o vazio; dois casos abertos à mão fazem das duas pessoas clientes, e os cartões dizem dois clientes, 67% do total, e um
contato, 33%; a lista mostra o CPF pelo meio, o WhatsApp escrito como se lê e cliente ativo; o cartão Contatos abre a
lista de um; parte do CPF acha a pessoa sem que o número vá ao endereço. Na página da cliente, desde quando, o CPF, o
caso com quem está e "Abrir um caso para esta pessoa", que pede só a área: o caso aberto é dela e ninguém novo é
cadastrado; o contato vira cliente quando um caso é aberto para ele. A busca do topo mostra pessoas e depois casos,
leva o texto no corpo do pedido e nunca no endereço, acha um caso pelo número, diz quando nada foi achado e não aparece
nas configurações. No celular, a lista e a página da pessoa cabem na tela, e uma pessoa de fora do escritório responde
404. O passeio pediu três ajustes, feitos no mesmo commit: o WhatsApp sem formato, a etapa repetida ao lado da data e o
CPF quebrado em duas linhas no celular.

## F3, a pessoa nova, o Adicionar e o marketing (0056), 2026-12-11

O que está:

- **A pessoa nova** (`api.save_person`, `casos.savePerson`): o mesmo formulário de abrir um caso, que começa pela
  identidade e pelo comprovante lidos pelo OneJur, sem área e sem observação; a pessoa entra como contato, um CPF que
  o escritório já tem responde como essa pessoa e só completa o que falta, e a página dela diz qual dos dois
  aconteceu. Na trilha, só se a pessoa era nova. Em `/pessoas/nova` e no painel ao lado sobre a página aberta.
- **Adicionar** no topo, com "Nova pessoa" e "Abrir um caso à mão", fora das configurações e do passo a passo, como a
  busca; "Nova pessoa" também ao lado do título de `/pessoas`.
- **O marketing** (`0056_a_pessoa_nova_e_o_marketing`, `api.set_person_marketing`): a palavra da pessoa de que não
  quer o marketing do escritório, com quando, como foi dada (por telefone, por mensagem, pessoalmente; pelo link fica
  para o link) e quem registrou, ou de que voltou a querer; a página da pessoa diz que os avisos dos casos continuam.

Testes: pgTAP `cases/pessoas.sql` (37), a costura das portas.

Fica para depois, anotado: "E agora?" com os passos dos módulos que o escritório tem (CA-095, com os módulos em F13),
dizer no link que não quer marketing (CA-099, com o link), e os segmentos que deixam de fora quem recusou (F12).

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção (`f3e2-viva.mjs`, 15 de 15, nenhum erro nas
páginas): o Adicionar do topo abre "Nova pessoa" no painel ao lado, começando pela identidade e pelo comprovante, sem
área e sem observação; preenchida à mão, a pessoa entra como contato, com o WhatsApp como se lê, e a página diz o
passo seguinte; a trilha guarda só que ela era nova. O CPF de uma cliente que o escritório já tem leva à página dela,
que diz que ela já estava no cadastro: o nome digitado não troca o dela, o e-mail que faltava entra, e ninguém novo é
cadastrado. Registrado que ela não quer marketing, por telefone, a página diz desde quando, como e quem registrou, e
que os avisos dos casos continuam; voltar a receber desfaz, e as duas coisas estão na trilha. "Abrir um caso à mão"
abre o próprio painel, as configurações não têm o Adicionar, e "Nova pessoa" cabe no celular.

## F3, a importação da carteira (0057), 2026-12-11

O que está:

- **O pacote `@onejur/import`**: os leitores puros da planilha trazidos do ONE (o arquivo pelo que os bytes dizem, o
  Excel e o texto, os títulos achados sob o título de um relatório, as colunas adivinhadas pelos nomes que os sistemas
  usam, as datas e os nomes como uma planilha escreve) e a leitura geral da carteira, sem o módulo: cada linha como o
  que faria (um caso, uma ação que o escritório já tem, uma linha repetida, uma linha que não dá para ler, com o
  motivo), o que fica de fora de uma linha que entra (um CPF que não confere, um CNPJ, um CPF que a planilha dá a outro
  nome, uma data que não é data, antiga demais ou no futuro) e a área de cada ação. 27 testes em
  `node --experimental-strip-types`.
- **A área pelo tribunal e pela classe** (`@onejur/rules/areas`, `areas-v1`, do ONE): o trabalho na Justiça do
  Trabalho, o previdenciário na federal contra o INSS, família, crime, tributário, imobiliário e empresarial pela
  classe onde correrem, o juizado estadual como consumidor e o procedimento comum como cível; o TJDFT, de três letras,
  passou a contar. Uma linha nunca vai sozinha para a área de um módulo: só onde a pessoa escolhe.
- **Os tribunais como dado** (`ref.courts`, `seeds/ref/courts.sql`): os 27 tribunais de justiça, os 24 do trabalho e os
  6 federais, com o segmento e o código que o número do processo dá e os estados de cada um.
- **A ação de um caso** (`lawsuits.lawsuits`, o começo do esquema de F6): o número único, o tribunal, o tipo, a vara,
  a comarca, a classe e o dia da distribuição; um número é uma ação só no escritório, venha de onde vier.
- **O lote e as linhas** (`0057_a_importacao_da_carteira`, sobre `ops.import_batches` e `ops.import_rows` de F0):
  `api.import_start` (quantas linhas, de qual sistema e arquivo), `api.import_add` (poucas linhas por chamada),
  `api.import_commit` (os casos abertos poucas linhas por chamada: origem importação, no tribunal ou encerrado como a
  planilha diz, para a pessoa do CPF que o escritório tem ou a mesma pessoa sem CPF que o lote já trouxe, na área da
  linha, com a ação; um número que o escritório já tem nunca é aberto de novo; uma linha que não dá para gravar é
  recusada com o código e as outras seguem), `api.import_revert` (sai só o caso em que ninguém mexeu, com a ação e a
  pessoa que veio só com ele; o caso mexido fica e a linha diz por quê), `api.import_discard`, `api.import_lines` e
  `api.import_view` numa leitura. Quem traz é sócio, advogado ou a controladoria, nunca o atendimento nem uma visita de
  suporte, com o segundo fator. Ao terminar ou desfazer, de cada linha fica só o número; um lote que nunca abriu os
  casos é esquecido em 7 dias (`ops.import_expire`, pelo instante guardado), e um lote pela metade espera quem o
  começou (`cases.import_half` em `ops.attention`). Na trilha: começou, abriu, desfez, desistiu, esqueceu.
- **A regra do estado do caso**: a ação já no tribunal fica com o tribunal ("No tribunal"), nunca parada.
- **A tela** `/casos/importar`: a planilha lida no navegador, as colunas que o OneJur reconheceu propostas (abertas só
  quando falta uma obrigatória), a linha dos títulos escolhível, o que cada linha vai fazer, a área lida e a escolha das
  que ele não leu, o que entra encerrado e por quê, o que não entra e o que entra com menos, e só então "Abrir N
  casos"; o envio e a abertura com a conta na tela; o resultado com desfazer; as importações do escritório com
  continuar, desfazer ou descartar; as linhas de um lote em `/casos/importar/[lote]`. Os números que o escritório já
  tem são perguntados por `/api/importar/conhecidos`, com os números no corpo. Entradas em Casos (também no estado
  vazio) e no Adicionar do topo.

Testes: pgTAP `cases/importacao.sql` (44), a regra do estado do caso, os testes do pacote, a costura das portas.

Fica para depois, anotado: o cartão dos processos que o DJEN já mostra (CA-088, lendo as publicações de F6), o
histórico das ações trazidas (CA-089, F6), os prazos do sistema anterior (CA-090, F6) e o reconhecimento sozinho das
colunas do Astrea, que espera o cabeçalho de uma exportação real (CA-091, CA-A04).

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção (`f3f-viva.mjs`, 30 de 30, nenhum erro nas
páginas), com uma planilha inventada de nove linhas sob o título de um relatório (ações de 2099, os CPFs dos
manuais): "Importar a carteira" sai de Casos; a planilha é lida no navegador, os títulos achados na terceira linha e
as colunas reconhecidas propostas, fechadas porque nenhuma obrigatória faltava, e abertas para mudar; a conferência
diz 4 casos, 1 ação que o escritório já tinha, 1 linha repetida e 3 que não entram (o número que não confere, o
número cortado pelo Excel, a Justiça Eleitoral), a área lida pelo tribunal e pela classe (o juizado contra um banco
em Consumidor, o divórcio em Família) e as duas que ele não leu, e "Abrir 4 casos" espera a escolha da área delas;
nada é gravado antes. Abertos, a ação do TJSP entra encerrada, a da Justiça do Trabalho na área escolhida, o cliente
de CPF que não confere sem CPF, cada caso com a anotação de onde veio, e a ação que o escritório tinha não é aberta de
novo; o topo de um caso importado diz "No tribunal". Com alguém mexendo no caso trabalhista, desfazer diz antes o que
sai e o que fica, tira os outros três (e a cliente que veio só com eles) e mantém esse; a página das linhas diz o
motivo de cada uma; a trilha tem o começo, a abertura e o desfazer. Quem é do atendimento lê quem traz a carteira, e a
tela cabe no celular. O passeio pediu um ajuste, feito em cf54476: o resultado dizia "Já estavam no escritório 0"
depois de a conferência dizer 1, porque o lote só guardava as linhas que viravam casos; agora toda linha vai ao lote,
com o motivo da que não entra, e as contas são as mesmas em toda a tela. O cartão das colunas fechado diz que abre, e
a área que falta é dita como dica antes de a pessoa agir.

## F3, a lista com os números do mês e o histórico do caso, 2026-12-11

O que está:

- **As visões numa regra só** (`private.case_view_ok`): a lista (`api.cases_list`) e as contagens (`api.cases_counts`)
  leem a mesma regra, e cada contagem abre uma lista do tamanho que diz. Entra a visão "No tribunal" (o caso com o
  tribunal, como a ação que a importação trouxe) e as três do mês (novos, ajuizados e encerrados no mês, em Brasília),
  que nunca contam o que uma importação trouxe como novo nem a ação que ela trouxe já encerrada como encerrada no mês.
- **Os números do mês** em `/casos`: em andamento, novos, ajuizados e encerrados, cada um contra os mesmos dias do mês
  anterior (o em andamento contra há um mês), cada cartão abrindo a sua lista. Ajuizados conta a ação que o escritório
  protocolou (`lawsuits.lawsuits` de origem `filing`), que F6 escreve.
- **O tipo de caso** como filtro ao lado da área (`api.case_types`, os tipos que os casos do escritório têm), a coluna
  do processo (o número como o tribunal escreve), a busca pelo número do processo (a partir do número e dos dígitos de
  controle, nove dígitos) e 25, 50 ou 100 por página.
- **O processo no Resumo do caso** (`api.case_top` com as ações): o número, o tribunal, a vara e a comarca, a classe e
  o dia da distribuição.
- **O histórico do caso** (`api.case_timeline`, sobre `ops.entity_events`): tudo o que aconteceu no caso, o mais novo
  primeiro, vinte por vez, com quem fez (uma pessoa do escritório, o suporte, o cliente, o OneJur, a IA); só cresce.

Testes: pgTAP `cases/lista.sql` (23), `cases/caso.sql` na assinatura nova, a costura das portas.

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção (`f3g-viva.mjs`, 15 de 15, nenhum erro nas
páginas), com trinta casos inventados, um deles encerrado no mês, e uma ação no tribunal trazida por importação: os
números do mês dizem 30 em andamento, 30 novos, 0 ajuizados e 1 encerrado, cada um contra os mesmos dias de
novembro; "Novos no mês" abre uma lista de 30 (25 por página, 50 quando escolhido) sem a ação importada, e a aba do
mês aparece ao lado das outras; "No tribunal" tem a ação com o número como o tribunal escreve; o tipo de caso filtra a
lista e as contagens; o número do processo acha o caso e não vai no endereço; o Resumo do caso traz o processo, o
tribunal, a vara e a comarca, a classe e o dia da distribuição; o histórico mostra os vinte mais novos com quem fez
cada coisa e os mais antigos por um link; a lista e o caso cabem no celular. O passeio pediu três ajustes, feitos no
mesmo dia: o número do caso numa linha só, a busca com largura própria no celular e o rótulo da busca dizendo que acha
o processo.

## F3, o relato do cliente e a ordem dos fatos (0058), 2026-12-11

O que está:

- **O relato** (`0058_o_relato_do_cliente`, `cases.accounts`): o que o cliente conta que aconteceu, escrito no link
  (`api.link_account_write`) ou num áudio gravado no celular (`api.link_account_reserve` e `link_account_finish`, o
  propósito `account_audio`), ou o que uma pessoa do escritório registra do que o cliente contou, escrito ou em áudio
  (`api.account_write`, `account_audio_reserve`, `account_audio_finish`). Vários relatos por caso, até `accounts_max`.
- **A transcrição** (`cases.account_transcribe`, raia `ai-interactive`, `caso.relato.transcricao`): espera a medida do
  áudio, guarda o texto palavra por palavra e, quando não ouve, diz por quê e espera o escritório.
- **A ordem dos fatos** (`cases.account_order`, `caso.relato.cronologia`, a decisão `chronology`): escrita de todos os
  relatos prontos, com o que ainda falta e as perguntas, a parte contrária e o lugar dos fatos; o OneJur sozinho por
  padrão; quando o escritório quer conferir, espera no cartão "O relato" (aprovar, pedir uma mudança, que a escreve de
  novo com o pedido, ou recusar), também pela aprovação da tarefa (`cases.account_decided`, o `on_decided`).
- **O cliente confere** no link a ordem que já é do caso: "Está certo", ou "Tem algo errado" com o quê, que a escreve de
  novo, até `account_rounds` vezes; passadas, espera o escritório ler o que o cliente disse.
- **A regra do estado do caso** com o relato depois da assinatura (CA-048): sem relato, o cliente conta pelo link;
  transcrevendo ou organizando, é do OneJur; ordem a conferir, recusada ou que falhou, é do escritório; ordem pronta, o
  cliente confere; contestada depois das rodadas, o escritório lê; confirmada, a peça vem a seguir.
- **As telas**: o cartão "O relato" no caso, com cada relato, o áudio para ouvir, o texto, a ordem dos fatos com a linha
  de que o OneJur pode errar e o que ainda falta; no link do cliente, "Conte o que aconteceu" e "Confira a ordem dos
  fatos", na marca do escritório. Os passos novos no histórico do caso.

Testes: pgTAP `cases/relato.sql` (39), a regra do estado do caso em tabela, a costura das portas.

Fica para depois, anotado: as rodadas de perguntas do que falta, respondidas no link e na conversa, com "seguir sem as
respostas" por sócio ou advogado e "relato sem respostas" em `ops.attention` (CA-032), a entrevista uma pergunta por
vez (CA-033), os cinco pontos do caso de área (CA-034, já no texto da instrução), completar o relato pelo topo (CA-035)
e gravar o áudio na própria página. A transcrição usa o Gemini, que espera a chave do dono (D26); até lá, a instrução
de reserva responde no desenvolvimento.

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS, que responde com a IA
de reserva enquanto a chave do dono não vem (`f3h-viva.mjs`, 30 de 30, nenhum erro nas páginas): depois de a cliente
assinar a procuração pelo simulador, o caso espera o relato dela e o cartão "O relato" diz que o escritório pode
registrar o que ela contou; no celular, o link pede que ela conte o que aconteceu, e ela manda por escrito; o OneJur
escreve a ordem dos fatos e o caso passa a esperar que ela confira; o link mostra a ordem na marca do escritório, sem
o nome do OneJur; ela diz que algo está errado e a ordem é escrita de novo na rodada seguinte; depois de contar, o
formulário fica atrás de "Contar mais alguma coisa"; ela confirma e a peça vem a seguir. No caso, o cartão mostra o
relato dela, a ordem com a linha de que o OneJur pode errar e a confirmação; o que uma pessoa do escritório registra
escreve a ordem de novo para a cliente conferir; um áudio mandado pelo escritório é transcrito ou o cartão diz por que
não, com o áudio para ouvir; os passos da ordem estão no histórico do caso. O passeio pediu um ajuste, feito em
2f529fc: o formulário de contar mais fechado depois do primeiro relato.

## F3, o que falta no relato (0059), 2026-12-11

O que está:

- **As perguntas em rodadas** (`private.order_questions`, `cases.answers`): a ordem dos fatos que é do caso e ainda não
  diz algo pergunta ao cliente, uma pergunta por ponto, na rodada dela, até `account_question_rounds` rodadas (3).
- **As respostas**: o cliente responde no link, uma pergunta por vez (`api.link_answer`), ou uma pessoa do escritório
  responde por ele o que ele contou (`api.answer_for_client`), cada resposta com quem a deu; respondida a rodada, a
  ordem é escrita de novo com as respostas, e o que ainda faltar volta a ser perguntado na rodada seguinte.
- **Seguir sem as respostas** (`api.account_go_on`, só sócio ou advogado): o relato que ainda não diz tudo depois das
  rodadas, ou enquanto o cliente não responde, segue como está, guardado com quem e quando; as perguntas abertas saem.
- **Relato sem respostas** em `ops.attention` (`cases.account_unanswered`, para sócio e advogado), aberto e fechado pelo
  fato que diz e conferido de hora em hora.
- **A regra do estado do caso**: com perguntas abertas, o cliente responde; sem respostas depois das rodadas, o
  escritório decide; respondido ou seguido, o cliente confere a ordem.
- **As telas**: no link, "O escritório precisa saber mais", uma pergunta por vez, antes da ordem dos fatos; no cartão "O
  relato", as perguntas com as respostas e quem as deu, "Responder pelo cliente" e "Seguir sem as respostas".

Testes: pgTAP `cases/relato_perguntas.sql` (21), a regra do estado do caso em tabela, a costura das portas.

Fica para depois: perguntar também na conversa do WhatsApp (`cases.account_ask`, F4) e a reescrita da peça quando o
relato muda depois dela (`lawsuits.piece_revise`, F5).

Passeio de 11/12, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS (`f3i-viva.mjs`, 28 de
28, nenhum erro nas páginas). Como a IA de reserva não diz o que falta, o passeio escreve no banco o que o modelo diria
(com quem foi e o que a cliente espera) e a regra das perguntas roda como roda depois do modelo: o caso espera a
cliente responder; o link pergunta uma coisa por vez, antes da ordem dos fatos, e diz quantas faltam ou que é a
última; ela responde a primeira, o cartão mostra a resposta e quem a deu, e uma pessoa do escritório responde a outra
por ela; a ordem é escrita de novo com as respostas. Com uma rodada só e ainda faltando algo, o caso espera um sócio ou
um advogado, a linha de atenção diz isso, o cartão oferece seguir sem as respostas, e seguir fecha a linha e devolve a
ordem para a cliente confirmar. O passeio pediu dois ajustes, feitos no mesmo dia: "Última pergunta." no lugar de uma
conta no singular errada, e o cartão sem dizer que a cliente confirma enquanto espera o escritório decidir.

## F4, o WhatsApp do escritório, a caixa de saída e o simulador (0060), 2026-12-12

O que está:

- **O pacote `@onejur/whatsapp`** trazido do ONE: a API oficial, o OpenWA, a leitura das entregas com a assinatura
  conferida sobre o corpo cru, as regras da janela de 24 horas e dos modelos, e o simulador (57 testes).
- **O número do escritório** (`0060_o_whatsapp_do_escritorio`, `msg.numbers`): um por escritório, ligado por quem
  administra a conta, pela API oficial (com a conexão cujo token o cofre guarda), pelo OpenWA ou pelo simulador, que
  fica onde o fornecedor fica e nunca no ar; desligar corta aqui primeiro e encerra a conexão; as conversas ficam.
- **As conversas e as mensagens** (`msg.conversations`, `msg.messages`, `msg.contacts`): a entrega do fornecedor entra
  por `api.whatsapp_deliver`, depois de a assinatura ser conferida (`receiveDelivery`); a mensagem de uma pessoa abre ou
  segue a conversa dela, a mesma mensagem duas vezes é uma, a situação de uma mensagem enviada só anda para a frente, e
  o eco do celular do escritório fica como do celular, que passa a ter a conversa. Uma entrega de um fornecedor nunca
  toca um número de outro: a do simulador só toca números simulados.
- **SAIR e VOLTAR** (`msg.stops`, `private.stop_word`): a palavra sozinha para o que o OneJur escreve por conta própria
  e a volta retoma; nunca para a resposta de uma pessoa.
- **A caixa de saída**: a pessoa do escritório escreve (`api.message_send`) só dentro das 24 horas depois da última
  mensagem do cliente, decidido no banco; a mensagem é reservada na fila e o trabalhador a manda (`msg.send`, raia
  send), reservada uma vez antes da chamada, de modo que uma tentativa que morreu depois do fornecedor fica sem
  confirmação e nunca sai duas vezes. Escrever tira a conversa do OneJur; "Devolver ao OneJur" a devolve.
- **As telas**: o cartão "WhatsApp do escritório" em Conexões; `/atendimento` com as conversas (todas, com a equipe,
  com o OneJur), a conversa com quem escreveu cada mensagem e onde ela está, a janela e o campo de escrever; Atendimento
  no menu; a página do simulador (`/simulador/whatsapp/[número]`), que faz o papel do celular do cliente.

Testes: pgTAP `msg/whatsapp.sql` (30), os do pacote, a costura das portas.

Fica para depois, em F4: o turno do OneJur na conversa com a IA (o pronto 2), o encaminhamento por área e o caso
aberto pela conversa, os avisos ao cliente com os modelos, as salas da equipe, a reunião, a página Atendente, a ligação
pela API oficial (o Embedded Signup espera o app da Meta, do dono) e o OpenWA.

Passeio de 12/12, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS (`f4a-viva.mjs`, 15 de
15, nenhum erro nas páginas): sem número, o atendimento diz onde ligar; em Conexões, a sócia liga o simulador do
WhatsApp, e o cartão diz que nada sai de verdade e que a API oficial espera a conta da plataforma na Meta; na página do
simulador, no celular, uma cliente inventada escreve; a conversa aparece em `/atendimento`, nova e com o OneJur; a sócia
abre, vê a janela de 24 horas e responde; o trabalhador manda pelo simulador, a mensagem diz "Enviada", a conversa
passa a ser dela e o celular da cliente mostra a resposta; a cliente manda SAIR e a conversa diz que ela pediu para
parar; devolvida, a conversa volta para o OneJur; a lista e a conversa cabem no celular, com o caminho de volta.

## F4, o turno do OneJur na conversa (0061), 2026-12-12

O que está:

- **O turno** (`msg.turn`, raia `ai-interactive`, `0061_o_turno_do_onejur`, `msg.conversation_flow`): a mensagem de uma
  pessoa numa conversa que o OneJur segura chama o turno alguns segundos depois, para ler juntas as mensagens seguidas;
  nunca com uma pessoa do escritório ou o celular na conversa, com o número desligado ou depois de SAIR. Uma chamada de
  IA por turno: com caso, `atendimento.conversa` (a resposta, chamar uma pessoa, a vontade de falar com um advogado);
  contato novo, `atendimento.assunto` (de que assunto ela fala e de que área do escritório).
- **O caso aberto pela conversa** (AT-027, a decisão `open_case_from_chat`): o contato novo cujo assunto é, com certeza,
  de uma área do escritório ganha um caso aberto pela conversa (origem conversa), para a pessoa cadastrada pelo
  WhatsApp, e o link do cliente vai na resposta, contado como enviado pelo WhatsApp; um cumprimento é respondido nas
  palavras da plataforma; o resto vai para a equipe.
- **Quanto o OneJur decide sozinho** (a decisão `reply_client`) e **a conferência pelas regras da OAB** (AT-021,
  AT-022): a resposta da IA sai sozinha só quando o escritório deixa e a regra da publicidade não aponta nada; senão
  espera "Enviar" na conversa, que mostra por quê; mandar essa resposta a aprova, e a conversa continua com o OneJur.
- **A equipe chamada** com o motivo, e as linhas de atenção "conversa esperando uma pessoa" e "resposta do OneJur
  esperando Enviar", fechadas quando uma pessoa responde ou assume a conversa. A visão "Com a equipe" lista essas.

Testes: pgTAP `msg/turno.sql` (27).

Fica para depois, em F4: a triagem pelo roteiro de uma área (AT-029), a indicação de colegas (AT-028), a reunião com
os horários livres, o nome do atendente e as palavras do escritório (AT-025, AT-026), os avisos ao cliente com os
modelos, as salas da equipe e a página Atendente. A IA de verdade espera a chave do dono (U7); no desenvolvimento, a
reserva responde.

Passeio de 12/12, no projeto de desenvolvimento, com o build de produção, o trabalhador do VPS e a IA de reserva, que não
lê área nenhuma (`f4b-viva.mjs`, 12 de 12, nenhum erro nas páginas): a cliente escreve pelo simulador; o turno do
OneJur responde sozinho nas palavras da plataforma que uma pessoa do escritório vai continuar, a resposta sai e o
celular dela mostra, sem o nome do OneJur; a conversa espera a equipe na linha de atenção e na visão "Com a equipe",
dizendo por quê; a sócia assume, o que esperava se resolve, e o OneJur não responde mais à nova mensagem dela. A abertura
do caso pela conversa está no pgTAP, porque a reserva não lê área. O passeio pediu um ajuste, feito no mesmo dia:
abrir a conversa marca como lido o que era novo.

## F4, as notas da equipe e as respostas prontas (0062), 2026-12-12

O que está:

- **A nota interna** (`msg.notes`, `api.note_add`): no campo da conversa, "Nota interna" ao lado de "Responder"; a nota
  fica na conversa, em outra cor, só para a equipe, nunca vai ao cliente, e quem ela cita entre as pessoas do
  escritório é avisado no sino, com o caminho para a conversa.
- **As respostas prontas** (`msg.quick_replies`, `api.quick_reply_save`, `quick_reply_remove`, `quick_replies`): os
  textos que o escritório usa sempre, cada um por um atalho do escritório, guardados em Configurações, Respostas
  prontas (`/settings/mensagens`); na conversa, "/" e o começo do atalho mostram as respostas, e escolher uma põe o
  texto no campo.

Testes: pgTAP `msg/notas.sql` (13), a costura das portas.

Passeio de 12/12 (`f4c-viva.mjs`, 13 de 13, nenhum erro nas páginas): com o simulador ligado e uma cliente escrevendo,
Respostas prontas começa dizendo para que servem, e a sócia guarda "/horario"; na conversa, a nota interna diz que nunca
vai ao cliente, fica na conversa em outra cor com quem a escreveu e não sai; em Responder, "/hor" mostra a resposta
pronta, que entra no campo e sai como resposta.

## F4, as salas da equipe (0063), 2026-12-12

O que está:

- **As salas** (`msg.team_rooms`, `team_room_members`, `team_room_messages`, `0063_as_salas_da_equipe`): conversas da
  equipe fora de um cliente; quem administra o escritório e os sócios criam, mudam o nome, escolhem quem está, arquivam
  com motivo e trazem de volta; só quem está lê e escreve; a sala arquivada guarda as mensagens e não recebe novas; quem
  sai do escritório sai das salas (gatilho em `core.memberships`); o @ avisa no sino quem está na sala; cada pessoa tem
  a sua última leitura e conta o que espera por ela.
- **A tela** `/atendimento/salas` (com `?sala=`), a partir de Atendimento.

Testes: pgTAP `msg/salas.sql` (17), a costura das portas.

Passeio de 12/12 (`f4d-viva.mjs`, 8 de 8, nenhum erro nas páginas): sem salas, a página diz para que servem; a sócia
cria "Prazos da semana" com um advogado e escreve citando-o, que é avisado no sino; no celular, ele vê o que espera por
ele, abre a sala, que fica lida, e responde; a sócia arquiva com o motivo, e a sala guarda as mensagens sem o campo de
escrever.

## F4, os avisos do processo ao cliente (0064), 2026-12-12

Com a D55 aceita (o app da Meta começado já e, até ele, o WhatsApp Web com o risco aceito), o pronto 4 de F4.

O que está:

- **Os avisos dos fatos de F3** (AT-058): o documento recusado, dito na hora com o motivo e de novo depois dos dias da
  configuração se ainda estiver recusado; todos os documentos recebidos, com o que vem pela etapa do caso; e as
  perguntas do relato que faltam, uma vez por rodada. Cada caso calcula o que deve do próprio registro
  (`private.notice_candidates`), a todo autor adulto e a quem responde por um menor, uma vez por pessoa, tipo e
  ocorrência, e um telefone uma vez por família; um menor sem responsável no caso não é avisado.
- **As palavras** vêm do catálogo do atendimento, preenchidas do registro e nunca escritas pela IA, no nome do
  escritório e nunca no da plataforma, cada uma com "Para não receber mais estes avisos, responda SAIR."; SAIR para os
  avisos, e VOLTAR os traz de volta.
- **O trabalho** `msg.client_notice` (raia send), acordado pelos fatos do caso (`private.need_sync`,
  `private.order_questions`) e pelo instante do próximo aviso devido, com o conciliador como rede; o trabalhador escreve
  as palavras, e o banco confere cada aviso de novo e o grava numa transação (`worker.client_notice_write`): a reserva em
  `ops.outbound_notices`, a mensagem do OneJur na conversa da pessoa (aberta quando não há, nunca contada como não
  lida) e o envio pela fila de saída; o aviso fica como a mensagem fica (`worker.message_sent`).
- **Fora das 24 horas** (D55): pelo WhatsApp Web, e pelo simulador, que está no lugar dele, o aviso vai só depois que
  quem administra o escritório aceita o risco em Conexões (`msg.web_risks`, `api.web_risk_accept`, com o registro);
  pela API oficial, espera os modelos que o app da Meta traz. O horário dos avisos no fuso do estado da pessoa e o
  limite do dia por escritório seguram o aviso até a hora (configuração `notices`); num caso de teste, sem esperar.
- **Na tela**: o cartão "Avisos ao cliente" na página do caso, só quando há o que dizer, com o que foi, para quem,
  quando, como está no WhatsApp e o texto, e o que falta ir, quando vai ou o que segura (sem WhatsApp, SAIR, sem número,
  a janela), com o caminho para Conexões; em Conexões, o aceite do risco com o texto inteiro antes, e a retirada.

Testes: pgTAP `msg/avisos_do_processo.sql` (24), as palavras (`notice.test.ts`), a costura das portas.

Fica para depois: os avisos de audiência e de protocolo, com os fatos de F6; o andamento a cada 15 dias, com os
andamentos; o alerta contra o golpe, com a D18 e o financeiro; os modelos aprovados pela Meta, com o app; parar os avisos
pelo link do cliente ou pedindo ao escritório.

Passeio de 12/12, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS (`f4e-viva.mjs`, 12 de
12, nenhum erro nas páginas): com o simulador ligado, Conexões diz que os avisos só vão nas 24 horas até o aceite do
risco; num caso de teste de uma cliente inventada com o documento de identidade recusado, o cartão "Avisos ao cliente"
diz o aviso devido e que ele espera o aceite, com o caminho para Conexões; a sócia lê o risco inteiro e aceita, e
Conexões diz quem aceitou; o trabalhador escreve o aviso e o manda pelo simulador, e o celular da cliente o mostra no
nome do escritório, com o motivo e o SAIR, sem o nome da plataforma; o caso diz que foi, abre o texto no lugar e diz
quando vai o segundo aviso; a cliente responde SAIR, e o caso diz que ela parou os avisos; o aviso é mensagem do
assistente na conversa; a página do caso cabe no celular.

## F4, a regra do nome do escritório, 2026-12-12

Um item em aberto de F4: as frases dizem "escritório" antes do nome ("o assistente virtual do escritório {firm}"), e um
escritório cujo nome começa por "Escritório" lia "do escritório Escritório Prado". A regra única
(`@onejur/rules/firm-name`, `firmInSentence`) tira a palavra que repete a primeira palavra do nome e guarda o nome como
o escritório o escreveu; ela está no `fill` de todos os catálogos, então vale para as telas, as mensagens do WhatsApp,
os avisos e os e-mails. Testes: as regras (2).

## F4, parar os avisos pelo link ou pedindo ao escritório, 2026-12-12

A regra do dono de 2026-11-03 inteira: o cliente para os avisos do processo com SAIR, pelo próprio link ou pedindo ao
escritório. No link, a seção "Avisos pelo WhatsApp" diz se o escritório avisa a pessoa e oferece parar ou voltar a
receber (`api.link_notices`); no cartão "Avisos ao cliente" do caso, quem recebe, quem não tem WhatsApp e quem parou e
como, com "Parar os avisos" e "Voltar a avisar" para quando a pessoa pede ao escritório (`api.notices_stop`, qualquer
pessoa do escritório, com o registro). Parar vale para o WhatsApp da pessoa no escritório inteiro, como o SAIR; voltar
tira toda parada daquele WhatsApp e acorda o caso. Testes: pgTAP `msg/avisos_do_processo.sql` (31), a costura das
portas.

Passeio de 12/12 (`f4f-viva.mjs`, 10 de 10, nenhum erro nas páginas): antes de qualquer aviso, o caso diz quem recebe,
com o caminho para parar; no celular, o link diz que o escritório avisa pelo WhatsApp, e a cliente para os avisos ali,
sem o nome da plataforma; o caso diz que ela parou pelo link; a sócia volta a avisar porque a cliente pediu, e depois
para de novo, registrado como do escritório e por quem; o link diz que os avisos estão parados, com o caminho de volta.
O passeio pediu um ajuste, feito no mesmo dia: o cartão sumia depois de "Voltar a avisar" quando nada tinha ido, e a
pessoa ficava sem resposta; agora ele fica sempre que o caso tem a quem avisar.

## F4, o atendente e os colegas de fora (0065), 2026-12-12

O que está:

- **O nome do atendente** (AT-025; `msg.settings`, `api.attendant_save`): quem administra o escritório ou um sócio dá um
  nome ao assistente virtual ("Clara, assistente virtual do escritório X") ou deixa sem ("o assistente virtual do
  escritório X"); com ou sem nome, ele sempre diz que é o assistente. O cumprimento do turno usa o nome.
- **Os colegas de fora** (AT-028; `msg.colleagues`, `msg.colleague_areas`, `api.colleague_save`, `colleague_remove`):
  nome, OAB, cidade, telefone ou e-mail, e as áreas em que o OneJur os indica, só entre as que o escritório não atende,
  com a palavra do escritório de que o colega sabe que o contato é passado; nunca chamados de "Parceiro"; tirar um da
  lista guarda as indicações.
- **A indicação no turno** (`msg.referrals`, regra `referral-v1` em `@onejur/rules/referral`, trazida do ONE): o turno
  lê, além das áreas do escritório, as que ele não atende e têm colega; quando a pessoa fala de uma delas com certeza, o
  OneJur escolhe o colega da cidade que ela disse, senão o do estado do WhatsApp dela, senão o primeiro da lista, passa
  só o contato e registra a indicação; se o colega saiu da lista no meio, nada sai e uma pessoa continua.
- **A página Atendente** (`/atendimento/atendente`, a partir de Atendimento; AT-057), com o cabeçalho (quem é, em que
  número atende, quantas áreas e colegas) e duas abas no endereço: Perfil (o nome, com a frase de como ele se apresenta)
  e Áreas e colegas (as áreas atendidas, os colegas com as áreas e quantas indicações cada um teve, as últimas cinco
  indicações com o caminho para a conversa). As abas Mensagens, O que faz sozinho e Horários e o celular de teste vêm
  com as fatias delas.

Testes: pgTAP `msg/atendente.sql` (20), `msg/turno.sql` (27), as regras da indicação (7), a costura das portas.

Passeio de 12/12 (`f4g-viva.mjs`, 9 de 9, nenhum erro nas páginas): de Atendimento, a página Atendente diz quem
responde, em que número e quantas áreas e colegas; a sócia dá o nome Clara, e o perfil mostra a frase com que ele se
apresenta; em Áreas e colegas, sem colega, o cartão diz que a pessoa vai à equipe; o formulário só oferece áreas que o
escritório não atende; sem a palavra de que o colega sabe, nada se guarda e o que foi digitado fica; com ela, a colega
entra na lista com a OAB, a cidade, o telefone e a área; um advogado lê a página no celular e não muda nada. A indicação
no turno está no pgTAP, porque a IA de reserva não lê área. O passeio pediu três ajustes, feitos no mesmo dia: a área
de um módulo (Direito do Passageiro) aparecia entre as dos colegas para um escritório sem o módulo, contra a regra do
dono de 2026-12-05, e saiu da página, do formulário e do turno; as contagens no singular; e os botões de cada colega
alinhados.

## F4, as horas de reunião (0066), 2026-12-12

A primeira parte da reunião com o advogado (AT-032), e a aba Horários da página Atendente (AT-057).

- **O esquema `work`**, que o plano reserva para o trabalho das pessoas: as reuniões com clientes agora, as tarefas e a
  Agenda em F7.
- **Como cada advogado reúne** (`work.meeting_settings`, `work.meeting_hours`, `api.meeting_hours_save`,
  `meeting_hours_view`): a duração, o intervalo depois, a forma (chamada no WhatsApp, sala de vídeo pelo link, no
  escritório) e as horas da semana no horário de Brasília; o advogado muda as próprias, e quem administra o escritório ou
  um sócio, as de todos; horários de um dia não se cruzam e cabem uma reunião; sem horários, o assistente não oferece
  reunião com a pessoa.
- **Os horários livres** (`private.meeting_free_slots`): do sistema, nunca da IA; as horas da semana dos próximos 14
  dias, em passos da reunião mais o intervalo, a partir do instante pedido, menos o que está ocupado.
- **A aba Horários**, lida só quando abre, com um cartão por advogado: o resumo, e o editor para quem pode mudar.

Testes: pgTAP `work/horarios.sql` (14), a costura das portas.

Fica para a segunda parte: marcar, remarcar e desmarcar na conversa, o lembrete na véspera, a decisão do advogado depois
e a pausa do caso.

Passeio de 12/12 (`f4h-viva.mjs`, 7 de 7, nenhum erro nas páginas): na aba Horários, um advogado sem horas lê que o
assistente não oferece reunião com ele e não muda as da sócia; dois horários que se cruzam são recusados, com o que foi
digitado guardado; ele salva segunda e quarta com 45 min, e o cartão diz como as horas ficaram; a sócia, no celular,
muda a forma dele para sala de vídeo com o link.

## F4, a reunião com o advogado marcada na conversa (0067), 2026-12-12

A segunda parte de AT-032.

- **As reuniões e a pausa do caso** (`work.client_meetings`, `cases.case_pauses`): uma reunião pedida na conversa fica
  com os horários oferecidos, ou com uma pessoa que combina o horário, depois marcada, feita ou desmarcada; a que trava o
  resto para o caso até ela, e o caso parado não pede nada ao cliente (nem documento, nem resposta), enquanto os outros
  avisos do processo seguem.
- **No turno**, antes da IA, a escolha do cliente entre os horários oferecidos (a linha tocada, o número enquanto a
  oferta é a última mensagem do OneJur, ou o horário nas palavras dele, pela regra `@onejur/rules/meetings`, trazida do
  ONE) marca a reunião, e "Outro horário" passa a uma pessoa; depois, o que a IA marca: pedir a reunião (parando o caso
  ou não) oferece os próximos três horários livres do advogado do caso, senão de quem tem mais casos da área, senão de
  qualquer advogado com horas, ou passa a uma pessoa quando ninguém tem; remarcar oferece novos horários com a marcada
  valendo até a escolha; desmarcar cancela e, se o caso estava parado, chama uma pessoa. Os horários são do sistema, e o
  banco confere cada ato de novo: um horário tomado no meio não se marca e chama uma pessoa.
- **O lembrete** na véspera (`msg.meeting_reminder`) e as palavras depois da decisão (`msg.meeting_word`), só dentro das
  24 horas, porque não são avisos do processo (D55): o lembrete que não pode ir fica registrado como não enviado, e as
  palavras que não podem ir chamam uma pessoa.
- **Depois da reunião**, na página do caso, o cartão "Reunião com o advogado" diz onde cada reunião está e se o caso
  está parado; um sócio ou advogado diz como o caso segue: Seguir (a pausa acaba e o cliente sabe), Marcar outra ou O
  cliente faltou (novos horários, com a pausa levada à nova). Sem decisão até o fim do dia seguinte, a linha de atenção
  "reunião sem decisão" espera o advogado dela. A conversa mostra a reunião que espera ou vem.

Testes: pgTAP `work/reunioes.sql` (21), as regras das reuniões (5), as palavras (`meeting.test.ts`), a costura das
portas.

Fica para depois: "Encerrar com motivo" depois da reunião, com o encerramento do caso; as audiências e a Agenda como
ocupação do advogado (F6 e F7); marcar à mão pela ficha do contato; o modelo do lembrete fora das 24 horas, com o app da
Meta.

Passeio de 12/12 (`f4i-viva.mjs`, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS): a marca
da IA de uma reunião pedida está no pgTAP, porque a IA de reserva não marca nenhuma; no passeio, a oferta fica como o
turno a escreve, parando o caso. A cliente responde "2" no simulador, e o turno marca o segundo horário sem a IA; o
celular mostra "Marcado", com quem, quando e como, e que o escritório diz como o caso segue; a conversa e o caso dizem
que está marcada e que o caso está parado; antes da hora ninguém decide; depois, o advogado escolhe "Seguir com o caso",
a pausa acaba e a cliente recebe que o caso segue de onde parou. O passeio pediu um ajuste, feito no mesmo dia: uma
reunião marcada para menos de um dia depois recebia o lembrete segundos depois da confirmação; agora o lembrete só vale
para uma reunião marcada com mais de um dia.

## F4, a lista de conversas e a ficha do contato, 2026-12-12

- **A lista** (AT-048; `api.conversations_list` com filtro, busca e ordem, `api.conversations_counts`): as visões com
  quantas conversas cada uma tem, sobre todas as do escritório; um filtro por vez (a janela fechando em 4 horas, esperando
  há mais de 2 horas, não lidas, resposta do assistente para enviar, só as minhas, mensagens que não saíram, pediram
  para parar); a busca pelos nomes (o do escritório, o do WhatsApp, o do cadastro), pelo número e pelas palavras das
  mensagens, guardada num cookie curto de `/atendimento` e nunca no endereço, como a busca de Casos; a ordem pelas mais
  recentes ou por quem espera há mais tempo; cada linha diz há quanto tempo o cliente espera e a área do caso mais
  recente dele.
- **A ficha do contato** (AT-051), aberta na conversa: quem é a pessoa, a cidade, o canal, desde quando está no
  cadastro, e os casos dela com a área, a etapa e o advogado responsável; sem cadastro, diz que o assistente cadastra
  quando abre um caso. As tarefas chegam com F11, a etapa do funil com F12 e o estado pelos livros com F10.

Testes: pgTAP `msg/conversas.sql` (12), `msg/whatsapp.sql` (30).

Passeio de 12/12 (`f4j-viva.mjs`, 8 de 8, nenhum erro nas páginas): com duas clientes escrevendo, as visões dizem
quantas conversas têm; cada linha diz há quanto tempo a cliente espera e a área do caso dela; a ordem por quem espera há
mais tempo põe a mais antiga primeiro; a busca por "processo" acha as palavras de uma mensagem, e o endereço não leva a
busca; um filtro de cada vez; a ficha do contato mostra a pessoa, a cidade e o caso com a área, a etapa e a advogada;
a lista cabe no celular. O passeio pediu dois ajustes de palavras, feitos no mesmo dia: "1 nova" no singular e o dia do
cadastro sem a hora.

## F4, a triagem pelo roteiro da área (0068), 2026-12-12

AT-029, o caminho de um escritório sem módulo: quem escreve sobre uma área do escritório que tem roteiro publicado passa
pela triagem do roteiro antes do caso.

- **O estado da triagem** fica na conversa (`msg.conversation_flow.area_intake`): a área e a versão do roteiro, o tipo de
  caso, as respostas, o que foi perguntado por último e quantas respostas não foram entendidas, o nome e a etapa.
- **No turno** (`work/triage.ts`): o assunto lido com certeza numa área com roteiro começa a triagem, com a apresentação
  do assistente; o tipo de caso é perguntado quando a área tem mais de um, e as perguntas do roteiro vão uma a uma,
  numeradas; a resposta é lida pelo número ou pelas palavras da opção e, só quando não, pela IA (`atendimento.triagem`),
  que nunca decide; a tabela do escritório decide (`@onejur/rules/area-triage`): "não atendemos" encerra com a recusa do
  escritório, "uma pessoa decide" chama uma pessoa ao fim, tudo "segue" pede o nome completo e faz a oferta com os
  honorários do roteiro, no tratamento do perfil do escritório; "Quero seguir" abre o caso da área para o nome dado, com o
  tipo de caso e a versão do roteiro, e manda o link do cliente (ou chama uma pessoa, quando o escritório confere a
  abertura); "Tenho dúvidas" chama uma pessoa; "Agora não" encerra; outro assunto no meio, ou duas respostas não
  entendidas, chamam uma pessoa.

Testes: pgTAP `msg/triagem.sql` (7), a máquina da triagem (`triage.test.ts`, 4).

Fica para depois: a dúvida no meio respondida pelas respostas do próprio roteiro (hoje uma pessoa responde).

Passeio de 12/12 (`f4k-viva.mjs`, 5 de 5, nenhum erro nas páginas): a leitura do assunto que começa a triagem está no
pgTAP e no teste de unidade, porque a IA de reserva não lê área; no passeio, a triagem fica começada como o turno a
escreve. A cliente responde pelo número no simulador: o tipo de caso, a pergunta do roteiro, o nome completo e "1" para
seguir; os turnos do trabalhador seguem a tabela do escritório sem a IA, o caso da área abre com o tipo e a versão do
roteiro para o nome dado, e a cliente recebe o link, tudo no nome do escritório. O passeio pediu um ajuste, feito no
mesmo dia: um endereço longo saía do balão da mensagem, no simulador e no atendimento.

## F4, as conversas na página da pessoa, 2026-12-12

O que F3 deixou para F4 na página da pessoa (CA-096): o cartão "Conversas no WhatsApp", com cada conversa da pessoa no
WhatsApp do escritório, a última mensagem e o dia, e o caminho para ela no atendimento (`api.person_page`).

## F4, a aba "O que faz sozinho" da página Atendente, 2026-12-12

A quarta aba de AT-057: as três decisões da conversa (responder ao cliente, abrir o caso pela conversa e mandar o link
do cliente) com o mesmo cartão de "O que o OneJur decide" (`Decision`, agora em `autonomy-parts.tsx`), como está, quem
escolheu e o "Mudar" que abre o painel das Configurações. A aba Mensagens (AT-026) e o celular de teste (AT-038) vêm
depois.

Passeio de 12/12 (`f4l-viva.mjs`, 4 de 4, nenhum erro nas páginas): a aba lista as três decisões da conversa, cada uma
com como está, e "Mudar" abre o mesmo painel das Configurações.

## F4, as palavras do escritório nas mensagens do assistente (0069), 2026-12-12

AT-026, e a aba Mensagens da página Atendente.

- **O catálogo** (`msg.platform_messages`): as mensagens que o assistente escreve como texto livre e que o escritório pode
  escrever com as próprias palavras, por momento (primeiro contato: a apresentação, quando uma pessoa vai continuar, a
  indicação de um colega; caso aberto: o caso aberto, antes do link; dúvidas: quando a pessoa não quer seguir agora),
  com os valores que cada uma leva e o tamanho; o texto da plataforma é o do catálogo de palavras, mostrado como
  exemplo. As da vaga entram com F11 e as do módulo com F13.
- **O texto do escritório** (`msg.firm_messages`, `api.firm_message_save`, `firm_messages_view`): quem administra o
  escritório ou um sócio escreve; cada mudança é uma versão nova, nunca reescrita, e um texto vazio volta ao da
  plataforma; o banco recusa um valor obrigatório faltando (a apresentação sempre diz quem fala), um valor que a
  mensagem não conhece, travessão, exclamação, promessa de resultado e o tamanho errado.
- **No turno**, o texto em vigor do escritório substitui o da plataforma, com os mesmos valores.

Testes: pgTAP `msg/palavras.sql` (12), a costura das portas.

## A costura que parava só na CI, 2026-12-12

Depois de e8cbbda, a costura parava na CI por volta dos 15 s, numa leitura ou num comando qualquer, por 25 s, e passava
nesta máquina. O diagnóstico na própria CI mostrou o processo do banco ativo, na CPU e sem esperar nada, numa consulta
que responde em milissegundos. A causa estava no `scripts/db/embedded.mjs`: o `--then` rodava a suíte com `execSync`,
que bloqueia o laço de eventos do Node, e enquanto isso ninguém lia a saída do servidor, onde vão os erros que os testes
provocam de propósito. No Linux o canal enche nos 64 KB, e o processo do banco que escreve no log seguinte fica parado
ali. A entrada nova da costura (uma recusa a mais) passou do limite. Agora o comando é lançado com `spawn` e esperado,
e o servidor de teste roda sem JIT e sem esperar o disco. O código das palavras do escritório foi tirado e posto de
volta, em partes, para achar o ponto; a migração 0069 ficou no lugar.

Passeio das palavras do escritório, 12/12 (`f4m-viva.mjs`, 8 de 8, nenhum erro nas páginas): a aba Mensagens agrupa as
mensagens por momento, cada uma com o texto da plataforma; "Escrever com as palavras do escritório" abre o texto da
plataforma com os valores entre chaves; um ponto de exclamação é recusado, com o que foi digitado guardado; um texto
válido vira a versão 1, com quem e quando; "Voltar ao texto da plataforma" guarda as versões. O passeio pediu um ajuste,
feito no mesmo dia: as seis caixas de texto abertas de uma vez davam lugar a um botão por mensagem.

## F4, os avisos do navegador (0070), 2026-12-12

AT-054, sem biblioteca: a cifra da RFC 8291 e a identificação VAPID da RFC 8292 sobre o `node:crypto`
(`infra/push/web-push.ts`, conferida contra o exemplo da RFC), levadas do ONE.

- **Os aparelhos** (`core.push_devices`, `api.push_device_save`, `push_device_remove`): em Configurações, Perfil, o
  cartão "Avisos neste aparelho" registra o service worker (`/sw.js`, servido por uma rota, porque o app não tem pasta
  pública), pede a licença do navegador e guarda a inscrição como da pessoa; desliga no mesmo lugar. Sem o par VAPID no
  ambiente, o cartão não aparece.
- **O que avisa**: cada linha nova do sino da pessoa (`private.notify`), como uma citação numa nota ou numa sala, e a
  mensagem de um cliente numa conversa que a pessoa segura (`api.whatsapp_deliver`), só quando ela tem um aparelho
  (`private.push_due`). O service worker não mostra o aviso de uma conversa enquanto o atendimento está na frente da
  pessoa, e o clique abre o lugar do aviso.
- **O envio** é o trabalho `msg.push` (raia send, de melhor esforço): o trabalhador lê o que dizer e para onde
  (`worker.push_target`), com as palavras do catálogo, cifra para cada aparelho e guarda a resposta do serviço
  (`worker.push_settled`): um aparelho que o serviço não conhece mais sai, e um que falha dez vezes seguidas também.
- **O app instalável** (`/manifest.webmanifest`) abre no atendimento.
- **O par VAPID de desenvolvimento**: o passo `aviso` de `scripts/vps/preparar.mjs` o gera em `apps/web/.env.local`
  quando falta e escreve `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` no `worker.env` do VPS, sem nunca
  imprimir as chaves; os pares da homologação e da produção chegam com F9, com o domínio do assunto.

Testes: pgTAP `core/avisos_do_navegador.sql` (11), a cifra (`web-push.test.ts`, 7), a costura das portas.

Passeio de 12/12 (`f4n-viva.mjs`, 5 de 5, nenhum erro nas páginas): no Chromium sem tela do passeio o navegador bloqueia
os avisos, e o cartão diz isso e como liberar; com um aparelho de endereço que nenhum serviço responde no lugar de um
real, uma citação no sino vira o trabalho `msg.push`, e o trabalhador do VPS assina, cifra, tenta e guarda a falha no
aparelho; o service worker responde na raiz e o app instalado abre no atendimento. A inscrição num serviço de avisos de
verdade (Chrome, Firefox, Safari) só se confere num navegador com tela: é o primeiro uso real.

## Os dados de uma pessoa a pedido dela, e o apagamento que chega às conversas (0071), 2026-12-12

CA-098, que F3 deixou esperando a D10, com o alcance às conversas e às saídas dos turnos que F4 pede (D10; o mecanismo
aceito em 2026-12-10, os prazos com o jurídico antes de F9).

- **Exportar** (`api.person_export`, `/pessoas/[id]/dados`): quem decide pelo escritório (quem administra a conta ou um
  sócio, com o segundo fator, nunca numa visita de suporte) baixa um arquivo com o cadastro, os casos, os documentos, o
  relato e as respostas e as conversas da pessoa; registrado na auditoria.
- **Apagar** (`api.person_erase`, `ops.erasures`): recusado enquanto um caso da pessoa está aberto; ficam o nome e o CPF;
  saem o resto do cadastro, os documentos com os arquivos (tirados do armazenamento pelo trabalhador) e o que a IA leu
  deles, o relato com o áudio, as respostas e a ordem dos fatos, a nota do caso; nas conversas, os textos, as mídias, os
  nomes, as notas e o rascunho, guardando as datas e as contagens; e o que a IA respondeu sobre os casos e as conversas
  da pessoa. Registrado só com contagens, no registro dos apagamentos e na auditoria; a página da pessoa diz quando foi.
- **O cartão "Os dados da pessoa"** na página da pessoa, só para quem decide, com "Baixar os dados" e "Apagar os dados"
  (o que fica e o que sai dito antes de confirmar), e a linha de por que não apaga quando há caso aberto.

Testes: pgTAP `cases/apagamento.sql` (14), a costura das portas.

Fica para F9: a linha de cada apagamento no balde de fora e o apagamento refeito depois de uma restauração (4.8), e os
prazos de guarda da D10 com o jurídico. Os papéis assinados (procuração, contrato) ficam, como registro do escritório.

Passeio de 12/12 (`f4o-viva.mjs`, 7 de 7, nenhum erro nas páginas): com o caso aberto, o cartão diz que os dados só se
apagam depois de encerrado, e o arquivo baixado traz o cadastro e as conversas, com um nome que nada diz da pessoa; com
o caso encerrado, a sócia lê o que fica e o que sai e apaga; ficam o nome e o CPF, a conversa guarda a mensagem sem o
texto, e a página diz quando foi; um advogado não vê o cartão. O passeio pediu um ajuste, feito no mesmo dia: o bloco do
marketing saiu da página de uma pessoa apagada.

## F4, o link do cliente mandado pelo OneJur na conversa, 2026-12-12

AT-047: até aqui o link só saía na resposta que abre um caso pela conversa. Agora cada adulto de um caso em formação (e
quem responde por um menor), que nunca teve link do caso, recebe o seu na conversa com o número do escritório, dentro
das 24 horas, com a conversa no OneJur e sem SAIR (`private.links_owed`); a mensagem do cliente acorda o envio
(`api.whatsapp_deliver`), e o conciliador é a rede. O trabalho `msg.client_link` só manda quando o escritório deixa o
OneJur mandar sozinho (a decisão `send_client_link`), com as palavras do escritório antes do endereço quando ele as
escreveu (AT-026), e o banco confere de novo, faz o link da pessoa, guarda como enviado pelo WhatsApp e escreve a
mensagem do OneJur (`worker.client_link_write`).

Testes: pgTAP `msg/link_na_conversa.sql` (9).

Passeio de 12/12 (`f4p-viva.mjs`, no projeto de desenvolvimento, com o build de produção e o trabalhador do VPS): num
caso aberto à mão, a cliente escreve no simulador, e o trabalhador escreve o link na conversa com as palavras do
escritório; o link abre a página da cliente; nunca um segundo link. O passeio pediu um ajuste, feito no mesmo dia: o
cartão do link dizia "quando o WhatsApp do escritório estiver ligado, o OneJur manda o link sozinho" com o WhatsApp já
ligado e o link mandado assim; agora diz "Enviado pelo WhatsApp em" e, com o número ligado, que o OneJur manda o link
sozinho a quem ainda não tem (`api.case_top` diz se o WhatsApp do escritório está ligado).

## F4, os links para assinar na conversa (0072), 2026-12-12

AT-041: quando um envelope de assinatura abre na conta do escritório (`worker.signature_opened`) e quando o cliente
escreve, o trabalho `msg.signature_link` escreve na conversa de cada assinante o endereço dele para assinar ("Já pode
assinar a procuração do seu caso por este link"), dentro das 24 horas, nunca enquanto uma pessoa segura a conversa nem
depois de SAIR (`private.signature_links_owed`); cada envelope é dito uma vez a cada assinante (`msg.signature_tells`),
e o conciliador é a rede.

Testes: pgTAP `msg/assinar_na_conversa.sql` (7), `cases/assinatura.sql` de novo.

Sem passeio vivo dos links para assinar: ele pediria emitir a procuração inteira e abrir o envelope no simulador de
assinatura; o caminho (o envelope aberto, a mensagem escrita uma vez, as recusas) está no pgTAP, e o primeiro uso real
com a conta de assinatura do escritório é o passeio dele.

## F4, os documentos pela conversa (0073), 2026-12-12

AT-012, AT-034 e AT-040, em corrente: o que o caso pede também se manda pelo WhatsApp, um de cada vez.

- **O pedido** (`msg.paper_ask`, `private.papers_owed`): depois que o link do cliente vai pela conversa, o OneJur pede o
  primeiro documento essencial que o caso deve ("Agora me mande o documento de identidade, em foto ou PDF, por aqui
  mesmo"), dizendo de quem é quando é de outra pessoa do caso, e o recusado primeiro, com o motivo; guarda o documento
  pedido na conversa (`msg.conversation_flow.paper_asked`). Só dentro das 24 horas, com a conversa no OneJur, sem SAIR
  e com o caso fora de pausa.
- **O arquivo que chega** (`msg.fetch_media`): o turno não o responde quando há um documento pedido; o trabalhador o
  busca no fornecedor (o do simulador, no caminho em que o simulador guardou os bytes), reserva o arquivo entre os
  envios do cliente, grava os bytes, manda medir (`worker.media_reserve`, `media_stored`); um tipo ou um tamanho que os
  envios não aceitam é recusado, e uma mídia que o fornecedor não tem mais fica dita como perdida.
- **Junto ao caso** (AT-034): o arquivo vira o documento pedido, mandado pelo cliente pelo WhatsApp, e é conferido como
  um mandado pelo link (`docs.check_document`); o OneJur diz o que chegou e pede o próximo, ou diz que era o que
  faltava. Como o OneJur pede um de cada vez, o arquivo responde ao pedido, e a IA não precisa adivinhar que papel é: a
  conferência é que diz se serve.
- **O simulador** manda foto ou PDF, com a mensagem como legenda, como a Meta posta (`inboundMediaDelivery`).

Testes: pgTAP `msg/documentos_na_conversa.sql` (12), as palavras (`papers.test.ts`, 3), os testes vizinhos de novo.

Fica para depois: os documentos dispensáveis numa mensagem só, com "Não tenho" (hoje pelo link), e a conferência dos
dados na conversa (AT-042).

Passeio de 12/12 (`f4r-viva.mjs`, 6 de 6, nenhum erro nas páginas), no projeto de desenvolvimento, com o build de
produção e o trabalhador do VPS: num caso aberto à mão, a cliente escreve; o OneJur manda o link e depois pede o
documento de identidade na conversa; a cliente manda uma foto pelo simulador; o trabalhador a busca, guarda entre os
arquivos do escritório e junta ao caso como o documento pedido, em conferência; o OneJur diz que recebeu e pede o
comprovante de residência; a página do caso mostra o documento.

## F4, a conferência dos dados na conversa (0074), 2026-12-12

AT-042: o OneJur confere com o cliente, pelo WhatsApp, o que leu dos documentos, e pergunta o que nenhum documento traz.

- **Quando começa** (`msg.data_check`, `worker.data_check_target`): quando o documento de identidade é aceito e o caso
  não deve mais nenhum documento essencial, ou quando o OneJur diz na conversa que recebeu o último; nunca duas vezes
  (`core.people.data_checked_at`).
- **Os passos** (`work/data-check.ts`, puros): uma mensagem com o nome, o CPF, a data de nascimento e o endereço lidos,
  e "1. Está tudo certo / 2. Corrigir algo"; a correção do nome, do CPF ou da data é lida e conferida aqui (o CPF pelos
  dígitos, a data no calendário, o nome com sobrenome) e mostrada de novo; a do endereço chama uma pessoa do escritório,
  com o motivo na atenção. Depois, uma de cada vez: a nacionalidade, o estado civil e a profissão, que as peças pedem.
  Uma resposta que não se entende é pedida de novo. Um menor não é perguntado.
- **Um passo de cada vez** (`msg.conversation_flow.chat_step`): enquanto um passo espera, a resposta do cliente vai para
  a conferência, nunca para o turno; o que ele diz entra no cadastro (`worker.data_check_apply`), e só o que o cadastro
  aceita.

Testes: pgTAP `msg/conferencia_dos_dados.sql` (11), os passos (`data-check.test.ts`, 8), os testes vizinhos de novo.

Passeio de 12/12 (`f4s-viva.mjs`, 5 de 5, nenhum erro nas páginas), no projeto de desenvolvimento, com o build de
produção e o trabalhador do VPS: num caso com os documentos aceitos, a cliente escreve; o OneJur mostra o nome, o CPF,
o nascimento e o endereço lidos; ela confirma e responde a nacionalidade, o estado civil e a profissão, um de cada vez;
o cadastro os guarda e fica conferido. O primeiro passeio achou dois defeitos, corrigidos em a923876: a resposta
rápida se perdia, porque a hora que a Meta manda vem em segundos inteiros e parecia anterior ao passo (a resposta é
lida pela hora em que o OneJur a recebeu), e uma resposta do turno começado antes entrou no meio dos passos (o turno
não escreve enquanto a conferência espera). A primeira frase ficou "Joana, confira os dados que li nos seus
documentos".

## F4, os documentos dispensáveis pela conversa, 2026-12-12

CA-037 na conversa: depois dos documentos essenciais, o OneJur pede, um de cada vez, os que o cliente pode não ter, e
diz que "não tenho" responde.

- **A ordem** (`private.papers_owed`): os essenciais primeiro, depois os dispensáveis, cada grupo com o recusado na
  frente. A conferência dos dados (AT-042) começa quando nenhum dos dois é mais devido.
- **O pedido**: "Se você tiver o documento ..., mande também, em foto ou PDF, por aqui mesmo. Se não tiver, responda
  "não tenho"."
- **"Não tenho"** (`private.paper_not_have`, chamado na chegada da mensagem): só para o documento dispensável pedido,
  ainda devido ou recusado, e só para uma resposta que diz isso; o caso segue sem ele, como quando o cliente diz no
  link, com o registro em nome do cliente; o turno não responde; o OneJur diz "Tudo bem, o caso segue sem esse
  documento" e pede o próximo, ou diz que era o que faltava. As mesmas palavras nunca dispensam um essencial: aí o
  turno responde.

Testes: pgTAP `msg/dispensaveis_na_conversa.sql` (9), as palavras (`papers.test.ts`, 4), os testes vizinhos de novo.

Passeio de 12/12 (`f4t-viva.mjs`, 7 de 7, nenhum erro nas páginas): num caso com os essenciais aceitos e um
comprovante de gastos ainda pedido, a cliente escreve; o OneJur manda o link e pede o comprovante, dizendo que "não
tenho" responde; ela responde "Não tenho"; o caso segue sem ele, o OneJur diz que era o que faltava e começa a
conferência dos dados, que termina no "1"; a página do caso mostra o documento.

## F4, o celular de teste do atendente (0075), 2026-12-12

AT-038 (o dono, 2026-12-03: volta simulando só a conversa): quem gerencia o escritório ou um sócio escreve como um
cliente escreveria e lê o que o atendente responderia, com a IA do escritório.

- **A aba** "Celular de teste" da página do Atendente, só para quem gerencia: escrever como um novo contato ou como o
  cliente de um caso aberto escolhido; a resposta vem na própria tela (a tela consulta
  `/api/teste-do-atendente/[id]` enquanto espera, por até dois minutos); debaixo dela, o que o atendente faria numa
  conversa de verdade (abrir um caso da área e mandar o link, indicar um colega, chamar uma pessoa com o motivo, seguir
  o roteiro, tratar da reunião, ou esperar alguém apertar Enviar quando as regras de publicidade marcam a resposta);
  "Começar de novo" abre outra conversa.
- **A mesma decisão do turno** (`decideTurn`, separado do `turn`): o teste lê o escritório como o turno lê
  (`private.turn_firm`, tirado do `worker.turn_target`), com as áreas, os roteiros, os colegas, as palavras do
  escritório e o quanto o OneJur abre caso sozinho; a execução da IA fica registrada e cobrada sobre o teste
  (`attendant_test`) e nunca espera nas aprovações (`private.ai_wait`). As reuniões não entram: o celular simula só a
  conversa.
- **Nada além do teste é escrito** (`msg.attendant_tests`, `api.attendant_test_say`, `worker.attendant_test_done`):
  nenhuma mensagem, nenhum caso, nenhuma indicação, nenhuma aprovação. A conversa de teste é lida só por quem a
  escreveu; cada pessoa guarda as cinco mais novas; uma resposta espera de cada vez; no máximo
  `attendant_tests_per_hour` respostas por hora por escritório (120, como dado).

Testes: pgTAP `msg/celular_de_teste.sql` (16), a suíte inteira de novo (2.596), o que o atendente faria
(`attendant-test.test.ts`, 3), as portas novas na costura.

Passeio de 12/12 (`f4u-viva.mjs`, 9 de 9, nenhum erro nas páginas): a sócia abre o celular de teste; escreve como um
novo contato e lê a resposta, com o que o atendente faria numa conversa de verdade; começa de novo como a cliente de
um caso aberto e lê a resposta a uma cliente; nenhuma mensagem saiu, nenhum caso foi aberto, e as duas execuções da IA
ficaram registradas sobre o teste; um advogado não vê a aba; cabe no celular. O passeio achou que a sexta aba passava
da largura do celular: a fileira de abas passou a rolar de lado, cada aba numa linha só; e o celular ficou com a
largura de um telefone no computador.

## F4, o registro das autorizações (0076), 2026-12-12

D35 e AT-067 (o dono, 2026-12-03; Provimento 205/2021): as transmissões do escritório só vão a clientes, a pessoas de
relacionamento e a quem pediu ou autorizou antes. O registro nasce agora; o envio fica desligado até o parecer sobre
captação e o app da Meta.

- **O registro** (`msg.authorizations`): a resposta da pessoa, com a pergunta exatamente como foi feita (congelada na
  linha), a mensagem que respondeu e a revogação; uma resposta em vigor por WhatsApp em cada escritório, e uma nova
  revoga a anterior. O SAIR revoga a autorização também.
- **A pergunta** vem no fim da conferência dos dados (AT-042), só quando a plataforma a liga (`broadcasts.ask`, em
  `ref.settings`, desligado) e só para quem nunca respondeu e não é menor: "Você quer receber por aqui as novidades e
  os conteúdos do escritório? Você pode parar quando quiser, respondendo SAIR. 1. Quero receber 2. Não quero".
- **A página da pessoa** diz, no bloco Marketing, o que ela respondeu e quando, ou que parou.
- **O envio** (`broadcasts.send`) fica desligado, e nenhum código envia transmissão ainda. O aceite dos formulários do
  site (AT-069) vai ao mesmo registro quando os formulários vierem, em F12.

Testes: pgTAP `msg/conferencia_dos_dados.sql` (18, com o registro e o SAIR), os passos (`data-check.test.ts`, 9), a
suíte inteira de novo.

Passeio de 12/12 (`f4v-viva.mjs`, 5 de 5, nenhum erro nas páginas), com a pergunta ligada só durante o passeio
(`broadcasts` voltou a `{"ask": false, "send": false}` no fim): ao fim da conferência dos dados, a cliente é
perguntada se quer as novidades do escritório e responde "1"; o registro guarda a resposta com a pergunta como foi
feita; a página da pessoa diz que ela autorizou; ela manda SAIR, e a página diz que ela parou.

## F4, a resposta sugerida (0077), 2026-12-12

AT-037: "Sugerir" no campo da conversa pede à IA do escritório a próxima mensagem, a partir da conversa e das notas do
time; a pessoa lê, muda e envia. Nada sai sozinho.

- **O pedido** (`api.conversation_suggest`, `msg.suggestions`): qualquer pessoa do escritório, numa conversa dele,
  fora de visita de suporte e com o segundo fator; um novo pedido troca o anterior da mesma pessoa na mesma conversa; no
  máximo `suggestions_per_hour` por hora por escritório (300, como dado). A sugestão é lida só por quem pediu.
- **O trabalho** (`msg.suggest`, raia interativa): lê o nome do escritório, o primeiro nome de quem escreve, o caso
  aberto mais novo, as últimas vinte mensagens e as últimas dez notas (`worker.suggest_target`), roda a tarefa
  `atendimento.sugestao` (a instrução já vinha do ONE) e passa o texto pelas regras de publicidade.
- **O campo**: com o campo vazio, a sugestão entra nele; com algo escrito, ela espera ao lado, com "Usar a sugestão"
  e "Deixar de lado", e nada digitado se perde; marcada pelas regras de publicidade, o campo diz para conferir antes de
  enviar.

Testes: pgTAP `msg/sugestao.sql` (11), as portas novas na costura.

## F4, a mensagem para depois (0078), 2026-12-12

AT-050, a parte do "Enviar depois" (4.5, linha 105): no campo da conversa, a pessoa deixa a mensagem para "Hoje às
18h" (até as 17h), "Amanhã às 9h" ou outro dia e hora, de um minuto a trinta dias à frente, no horário de Brasília.

- **Guardada** (`msg.scheduled_messages`, `api.message_schedule`): com o autor e o instante; o trabalho
  `msg.send_scheduled` (raia de envio, gatilho I) roda nesse instante, e a rede da hora o põe de volta se faltar.
- **Na hora** (`worker.scheduled_send`): sai como uma mensagem escrita à mão naquele momento (a caixa de saída, o
  `msg.send`, a conversa passando ao autor), ou fica para o autor com o motivo: a janela de 24 horas fechou, o WhatsApp
  do escritório estava desligado, o cliente pediu para parar, ou o autor saiu do escritório. Uma vez só.
- **O que não saiu** abre uma linha de atenção só para o autor (`msg.scheduled_failed`, "Uma mensagem sua para depois
  não saiu"), que a deixa de lado na conversa; a linha fecha.
- **Na conversa**, acima do campo: cada mensagem para depois, com quem a deixou e quando sai, e "Desmarcar" para o
  autor; a que não saiu diz o porquê, com "Deixar de lado". O campo avisa que a mensagem só sai se o cliente tiver
  escrito nas 24 horas antes do horário.

Testes: pgTAP `msg/para_depois.sql` (14), as portas novas na costura.

Passeio de 12/12 (`f4w-viva.mjs`, 9 de 9, nenhum erro nas páginas), para a resposta sugerida e a mensagem para depois:
a cliente escreve; a sócia abre a conversa e pede uma sugestão, que entra no campo vazio; com algo escrito, a sugestão
seguinte espera ao lado e o que foi escrito fica; ela deixa uma mensagem para amanhã às 9h, que aparece acima do campo
com quem a deixou, e a desmarca; uma cuja hora chegou depois das 24 horas não sai, diz o porquê e abre a linha de
atenção dela, que fecha quando ela a deixa de lado; uma cuja hora chegou dentro da janela sai para a cliente.

## F4, as perguntas do relato pela conversa (0079), 2026-12-13

AT-043, a parte das perguntas do que falta no relato, e o que faltava de CA-032 (a pergunta na conversa; 4.5, linha
18): as perguntas de uma rodada vão também pela conversa, uma de cada vez, a quem do caso escreveu nas últimas 24 horas.

- **Quando** (`msg.question`, raia de envio, por evento): quando a rodada é feita, quando o pedido de documentos ou a
  conferência dos dados deixam de segurar a conversa, e quando o cliente que deve respostas escreve; nesse caso, a
  pergunta vem antes do turno (uma coisa de cada vez, AT-045).
- **A pergunta** (`private.questions_owed`, `worker.question_target`, `worker.question_write`): a primeira diz quantas
  são; cada uma vai sozinha e fica como a que o próximo texto responde. Nada é perguntado por cima de um documento
  pedido ou de um passo da conferência, fora das 24 horas, com uma pessoa segurando a conversa ou depois do SAIR.
- **A resposta** (`private.question_said`): o texto seguinte do cliente é a resposta, guardada como a do link, com o
  canal e a mensagem que respondeu (`cases.answers.channel`, `message_id`), e a rodada completa faz a ordem dos fatos
  ser escrita de novo. Um áudio ou uma foto no lugar faz a pergunta voltar pedindo uma mensagem escrita; um turno
  começado antes não escreve por cima.
- **O aviso das perguntas** (`notice.case_questions`) não sai enquanto o cliente pode ser escrito na própria conversa;
  fechada a janela com perguntas abertas, ele sai pelo modelo.
- **No caso**, cada resposta diz se veio pelo link, pela conversa ou pelo escritório.

Falta de AT-043 o que ainda não existe no OneJur: a justiça gratuita (CA-074, F3), a vara cível (F13) e os fatos da
peça (F5).

Testes: pgTAP `msg/perguntas_na_conversa.sql` (15), `questions.test.ts` (5).

Passeio de 13/12 (`f4x-viva.mjs`, 10 de 10, nenhum erro nas páginas): um caso com o relato e a ordem dos fatos prontos
e duas perguntas abertas; a cliente escreve e o OneJur diz que são duas e faz a primeira; um áudio faz a pergunta
voltar pedindo uma mensagem escrita; ela responde as duas, cada uma anotada; nenhuma resposta do turno no meio; a
ordem dos fatos é escrita de novo; no caso, as duas respostas dizem que vieram pela conversa; cabe no celular.

O passeio achou um defeito antigo: a conversa da equipe e o simulador ordenavam as mensagens pela hora do WhatsApp,
que vem em segundos inteiros, e a resposta do cliente aparecia acima da mensagem que ela respondia, escrita no mesmo
segundo. As duas passam a ordenar pela hora em que o OneJur recebeu ou escreveu cada mensagem (a hora mostrada segue a
do WhatsApp). Teste: pgTAP `msg/perguntas_na_conversa.sql` (16).

## F4, "Como está o meu processo?" (sem migração), 2026-12-13

AT-031, a parte que não espera F6: o turno conta como está o caso só ao número que o cliente cadastrou e só com o que
o link dele mostra.

- **O que o link mostra** passa a ser uma função só (`private.link_facts`), lida pelo link e pelo turno: com quem está
  o caso, o que ele pede ao cliente, o que ele assina, o relato, e agora também o advogado responsável enquanto é do
  escritório e os processos do caso, com o tribunal, a comarca, a vara, a classe e o dia da distribuição. O link do
  cliente mostra o advogado e os processos em "Seu caso".
- **A frase de onde está o caso** sai de uma regra pura (`@onejur/rules/cliente-agora`), a mesma no link e no turno.
- **O turno** (`worker.turn_target`, `casesForModel`) recebe, em cada caso, `o_que_o_link_mostra` só quando o número
  da conversa é o cadastrado da pessoa; para outro número, só que o caso existe. Nunca os endereços do link. A
  instrução em vigor (`atendimento.conversa` v7) já dizia o que fazer com esses fatos: responder só com eles, nunca
  prever nem dar prazo, e passar ao advogado o que não está neles.
- **O advogado é avisado**: quando a conversa chama uma pessoa, o advogado de cada caso aberto do cliente recebe uma
  linha no sino ("Joana, do caso 7, espera uma resposta na conversa"), uma vez por espera.
- A audiência e os andamentos entram quando F6 os gravar.

Testes: pgTAP `msg/como_esta_o_processo.sql` (9), `cliente-agora.test.ts` (5), `course.test.ts` (3).

Passeio de 13/12 (`f4y-viva.mjs`, 8 de 8, nenhum erro nas páginas): um caso com a advogada responsável e um processo
de 2099; o link da cliente diz "Advogado responsável: Helena Prado Exemplo" e o processo, com o tribunal, a comarca, a
vara e "Distribuído em 10/02/2099"; cabe no celular; a cliente pergunta pelo WhatsApp do número que cadastrou, o turno
lê o que o link dela mostra e responde; a conversa chama uma pessoa e a advogada acha no sino "Joana, do caso 7,
espera uma resposta na conversa".

## F4, as esperas do cliente (0080), 2026-12-13

AT-052, a parte que guarda (4.2, `msg.waits`): quanto tempo o cliente espera uma resposta e quem respondeu. A leitura
das medianas e do que espera agora é do Hoje (F7).

- **Resposta ou aviso** (`msg.messages.reply`, `private.messages_reply`): o que o escritório escreve na própria
  conversa responde (as palavras do OneJur no turno e nos seus passos, a mensagem de uma pessoa, o celular do
  escritório); o que um trabalho manda sozinho é aviso e não responde ninguém (os avisos do processo, o link e o link de
  assinatura quando vencem, o lembrete da reunião).
- **A espera** (`msg.waits`, gatilhos `messages_waits`, `conversations_waits`, `flow_waits`, `stops_waits`): começa na
  mensagem mais antiga do cliente sem resposta, ou quando o OneJur chama uma pessoa sem nada por responder; uma por
  conversa; do OneJur enquanto ele segura a conversa, da equipe quando uma pessoa ou o celular seguram ou quando o
  OneJur chama alguém. Termina na primeira resposta de quem segura: a de uma pessoa também encerra a do OneJur, a do
  OneJur nunca encerra a da equipe.
- **Descartada, nunca contada**: quando o OneJur leu e preferiu não responder nem chamar ninguém, quando o chamado foi
  devolvido ao OneJur antes de alguém responder, quando o cliente pediu para parar, e quando o OneJur a segurou além
  das 24 horas (`msg.wait_window`, no instante guardado, com a rede da hora).
- **Fora da conta**: os números do simulador e as conversas com o próprio escritório (o WhatsApp de uma pessoa da
  equipe, o número do escritório). O tempo é do escritório, nunca de uma pessoa, e corrido até a D16.

Testes: pgTAP `msg/esperas.sql` (18).

## F4, o que espera a equipe numa regra só (sem migração), 2026-12-13

AT-053: a espera do cliente do lado da equipe vira a linha de atenção "Uma conversa espera uma pessoa do escritório",
aberta e fechada pela própria espera (`private.waits_attention`), para quem segura a conversa ou, sem ninguém, para
quem atende clientes. Os lugares que abriam essa linha à mão deixam de abrir, e a resposta de uma pessoa é que a fecha.

- **"Esperando você"** (era "Com a equipe") lista e conta as conversas com uma linha mostrada agora (`private.team_owes`):
  a espera do lado da equipe, a resposta do OneJur esperando o "Enviar" e a reunião feita sem decisão até o fim do dia
  seguinte. O sino lê as mesmas linhas.
- **"Esperando há"** e o filtro de duas horas leem a espera aberta, desde a hora em que o cliente mandou a mensagem.

Testes: pgTAP `msg/esperas.sql` (22) e `msg/conversas.sql` (12).

## F4, em quanto tempo o cliente foi respondido (sem migração), 2026-12-13

AT-049, a parte das esperas: no fio da conversa, a resposta que encerrou a espera do cliente diz em quanto tempo e de
quem ("O OneJur respondeu em 40 s", "Respondido em 3 min"), lido de `msg.waits`.

A conversa da equipe voltava a ordenar as mensagens na página pela hora do WhatsApp, em segundos inteiros, o que
desfazia a correção de 1838ca5 na tela da equipe (o teste olhou só o banco). O fio passa a vir também com a hora em
que o OneJur recebeu ou escreveu cada mensagem (`received_at`), e a página ordena por ela; a hora mostrada segue a do
WhatsApp.

Teste: pgTAP `msg/esperas.sql` (23).

Passeio de 13/12 (`f4z-viva.mjs`, 11 de 11, nenhum erro nas páginas), para as esperas, "Esperando você" e o tempo de
resposta: a cliente escreve e o OneJur responde, o que encerra a espera dele (fora da conta, no simulador); a sócia
assume a conversa, a cliente escreve de novo, e a conversa aparece em "Esperando você" com a contagem 1, "Esperando
há" e a mesma linha no sino, dela; ela responde, a espera termina, a linha sai do sino e a conversa sai da aba; o fio
diz "O OneJur respondeu em 45 s" e "Respondido em 6 s", na ordem em que as mensagens chegaram; cabe no celular.

## F4, a origem pelo anúncio (0081), 2026-12-13

AT-016, a parte do anúncio (a origem Site chega com o site do escritório, F12):

- **Na conversa** (`msg.conversations.ad_referral`, `ad_at`): o que a referência do anúncio de clique para o WhatsApp
  diz do anúncio (o tipo, o id, o endereço, o título e o id do clique), nada da pessoa; fica o último anúncio.
- **Na tela**: a linha da lista leva a etiqueta "Anúncio", e a ficha do contato diz "Chegou pelo anúncio ... em ...".
- **O caso** que o OneJur abre dessa conversa tem a origem `ads` ("Aberto pelo OneJur na conversa que veio de um
  anúncio"); quem disse quem indicou entra com a indicação, depois.
- As esperas também ficam fora da conta num escritório marcado como de teste.

Testes: pgTAP `msg/origem_do_anuncio.sql` (8).

## F4, o uso das conversas (sem migração), 2026-12-13

AT-017, a parte dos eventos (os limites por faixa esperam a D7): uma conversa nova no WhatsApp de um escritório (a
pessoa escreve primeiro, o celular do escritório escreve primeiro, ou o OneJur a abre com um aviso) vira o evento de
uso `conversa.nova`, e cada chegada por anúncio vira `conversa.anuncio`, escritos pelo comando que faz a coisa, com o
provedor do número como origem e nada da pessoa. As do simulador não contam. O console do operador os mostra entre os
eventos de uso.

Testes: pgTAP `msg/origem_do_anuncio.sql` (11).

Passeio de 13/12 (`f4ad-viva.mjs`, 5 de 5, nenhum erro nas páginas): uma pessoa escreve vindo de um anúncio (a entrega
leva a referência como o webhook da Meta a leva); a referência fica na conversa sem nada da pessoa; a lista mostra a
etiqueta "Anúncio" e a ficha diz "Chegou pelo anúncio "Cobrança indevida no cartão", em 13/12/2026."; cabe no
celular.

## F4, o que o OneJur e a equipe fizeram, no fio (sem migração), 2026-12-13

AT-049, a parte dos eventos: o fio da conversa junta às mensagens e às notas uma linha para cada coisa feita nela,
com quem e quando, escrita pelo comando que a faz em `ops.entity_events`: o caso aberto pelo OneJur, a pessoa
chamada com o porquê (pelo turno, pela conferência dos dados ou por uma reunião que não pôde ser oferecida), quem
assumiu (também ao escrever) e quem devolveu, o link e o link para assinar mandados, o documento juntado ao caso e a
indicação de um colega. Os 50 mais recentes; faltam a retomada, a pausa e o caminho, que chegam com as suas partes, e as
80 mensagens por vez.

Testes: pgTAP `msg/eventos_da_conversa.sql` (6).

Passeio de 13/12 (`f4ev-viva.mjs`, 6 de 6, nenhum erro nas páginas): a cliente escreve; o fio diz "O OneJur chamou uma
pessoa do escritório: ...", "Helena Prado Exemplo assumiu a conversa" e "... devolveu a conversa ao OneJur", cada uma
com a hora, depois da mensagem dela; cabe no celular.

## F4, os filtros da lista por área e por quem segura (sem migração), 2026-12-13

AT-048: a lista de conversas filtra por área (uma conversa cuja pessoa tem um caso da área; só as áreas do próprio
escritório, lidas na mesma consulta das contagens) e por quem segura (o OneJur, eu, o celular do escritório ou uma
pessoa da equipe), além do filtro de uma vez, da busca e da ordem; as contagens das vistas continuam sobre todas as
conversas. Falta o `?modulo=`, que chega com o módulo (F13).

Testes: pgTAP `msg/conversas.sql` (15).

Passeio de 13/12 (`f4fl-viva.mjs`, 6 de 6, nenhum erro nas páginas): duas conversas, uma de cliente com caso de
Consumidor que a sócia segura e outra com o OneJur; a área Consumidor lista só a primeira e as vistas seguem contando
as duas; "Com o OneJur" lista só a segunda; "Comigo" lista só a dela; cabe no celular.

## F4, apagar a pessoa alcança o que o atendimento guardou (sem migração), 2026-12-13

Apagar os dados de uma pessoa deixava de fora o que entrou em F4 depois do apagamento: as sugestões de resposta da
conversa, as mensagens para depois (a que esperava ia sair depois do apagamento), a resposta sobre as transmissões e o
passo da conferência dos dados e da pergunta do relato em curso. Agora as sugestões e as respostas sobre transmissões
saem, a mensagem para depois perde o texto e a que esperava é desmarcada, e o passo em curso é limpo. A exportação da
pessoa leva as respostas sobre transmissões, com a pergunta de cada uma.

Teste: pgTAP `cases/apagamento.sql` (16).

## F4, passar a conversa a um colega (sem migração), 2026-12-13

AT-020, a parte do "Passar para": quem segura a conversa, ou quando ela está com o OneJur ou no celular, passa a um
colega do escritório, com uma nota se quiser (`api.conversation_pass`). O colega passa a segurá-la (o OneJur não
responde nela), o que o OneJur esperava se resolve como quando alguém assume, a nota fica na conversa citando o colega,
o fio diz "Helena passou a conversa para Bruno", o colega recebe "Helena passou uma conversa para você" no sino e no
navegador, e a espera do cliente passa a ser dele. Nunca para si mesmo nem para quem não é do escritório.

Testes: pgTAP `msg/eventos_da_conversa.sql` (11), a porta nova na costura.

Passeio de 13/12 (`f4ps-viva.mjs`, 9 de 9, nenhum erro nas páginas): a sócia passa ao advogado uma conversa que estava
com o OneJur, com uma nota; a tela diz "A conversa está com Bruno Lima Exemplo agora."; o fio mostra a nota e
"Helena Prado Exemplo passou a conversa para Bruno Lima Exemplo"; o cabeçalho diz com quem está; ele acha o aviso no
sino e a conversa em "Comigo"; cabe no celular.

O passeio achou um defeito: a aba "Esperando você" contava as linhas do escritório, e a sócia via 1 na aba depois de
passar a conversa, enquanto o sino dela, que mostra só o que é dela ou de ninguém em particular, não mostrava nada. A
aba passa a seguir a mesma regra do sino (`private.team_owes` com a de `api.my_attention`): o que espera o colega conta
para ele. Teste: pgTAP `msg/eventos_da_conversa.sql` (13).

## F5, o leitor de citações (sem migração), 2026-12-13

O começo de F5: `packages/knowledge` veio do sistema antigo como o plano manda (levado como está): o leitor de tudo o
que uma peça cita, com a chave de cada fonte na biblioteca e o que falha fechado (`ilegivel`), o nome canônico de uma
fonte, o que falta a uma citação para ser conferida, e a semelhança entre duas peças. Muda pelo desenho só o que o
plano muda: a chave e o nome de uma fonte deixam de ter cópia em SQL (o comando que guarda uma entrada da biblioteca os
escreve com este leitor), e o portão que recusa aprovar uma peça com citação fora da biblioteca será um comando em
TypeScript. Sob a checagem mais estrita do OneJur (o índice que pode faltar), os grupos que a expressão regular sempre
tem foram marcados como presentes, sem mudar o que o leitor faz.

Testes: os 28 do pacote (`npm test -w @onejur/knowledge`).

## F5, as fontes conferidas e a tela da biblioteca (0082), 2026-12-13

IA-051 e a parte das fontes de IA-054 e IA-060:

- **As fontes da plataforma** (`ref.legal_sources`): as 23 do sistema antigo, lidas das linhas da plataforma de
  08/12, cada uma citada como a página oficial escreve, com o título, o trecho, o endereço oficial, a nota, o texto
  anterior e a vigência; as 10 do módulo do passageiro levam a chave do módulo. O leitor do OneJur dá a cada uma a
  mesma chave que ela tinha. A semente só insere, nunca escreve por cima do que o operador mudar depois.
- **As fontes do escritório** (`docs.legal_sources`): um sócio ou um advogado guarda uma fonte como a peça a cita; o
  comando lê a citação pelo leitor de `@onejur/knowledge` e guarda a chave e as palavras dele, então uma entrada e as
  citações de uma peça sempre se encontram. Uma fonte é inteira (uma só, sem artigo sem norma, súmula de ninguém ou
  decreto sem ano, cada recusa dizendo o que falta), com o endereço oficial em https, quem conferiu e quando; nunca duas
  vivas da mesma chave; a retirada diz por quê e deixa a chave voltar. Nunca numa visita do suporte, nunca pela
  controladoria.
- **A tela** `/biblioteca`, no menu: as fontes do escritório (com "Nova fonte", o resultado dito onde a pessoa agiu e
  nada digitado perdido numa recusa) e as da plataforma, gerais primeiro; as de um módulo só quando a pessoa escolhe o
  módulo (`?modulo=`) e o escritório o tem. Os modelos entram depois.

Testes: pgTAP `docs/fontes_conferidas.sql` (13), `source.test.ts` (4), as portas novas na costura.

Passeio de 13/12 (`f5a-viva.mjs`, 10 de 10, nenhum erro nas páginas): a sócia abre a Biblioteca pelo menu; as fontes
gerais da plataforma estão lá e as do módulo do passageiro não; "Súmula 387" é recusada dizendo que falta quem editou, e
o que ela digitou fica; "art. 6º do CDC" com o endereço oficial é guardada, e a tela diz "Fonte guardada como art. 6º
da Lei nº 8.078." com quem conferiu; ela a retira dizendo por quê; cabe no celular; a controladoria lê e não acrescenta.
O passeio mostrou as fontes em ordem de texto ("art. 101" antes de "art. 14"); agora a ordem é por tipo, por quem
editou e pelo número e o artigo como números (pgTAP `docs/fontes_conferidas.sql`, 14).

## F5, os modelos da biblioteca (0083), 2026-12-13

IA-053 e a parte dos modelos de IA-054 e IA-059:

- **A regra das marcas** (`@onejur/rules/modelos`): o que um modelo escreve (petição inicial, peça do processo,
  procuração, contrato de honorários, declaração de residência, declaração de hipossuficiência) e as marcas que cada
  tipo aceita: as da peça, preenchidas na aprovação, sem dado de pessoa diante da IA; as do papel que a pessoa assina;
  as de cada declaração. Uma marca que o tipo não aceita é erro de digitação e o modelo não é guardado com ela. O que
  falta completar (`[COMPLETAR: o voo]`) é listado fora do texto. A petição passa a se chamar `peticao` no código (no
  sistema antigo, `piece`).
- **Os tipos de peça** (`ref.piece_kinds`): os 9 do sistema antigo, gerais, com o ato de cada um no juizado e na vara
  cível e o que os pede, que F6 lê.
- **Os modelos da plataforma** (`ref.models`): 15, "Versão provisória" até o curador revisar (D23). Gerais: a procuração
  geral e as duas declarações. Do módulo do passageiro: as duas iniciais, a procuração do passageiro e os modelos das 9
  peças do processo, com a instrução de cada peça. Os vivos de um módulo entram no manifesto da versão dele
  (`private.module_snapshot`, `pieces`). O nome deixou de dizer "modelo do ONE": a tela diz que é da plataforma.
- **Os modelos do escritório** (`docs.models`): até 40 (`library_max_models`), escritos por um sócio ou um advogado,
  nunca numa visita do suporte; por uso (o documento, o processo, o tipo de peça, a área do escritório que não é de um
  módulo, ou o módulo e o seu problema); um padrão por uso, o anterior deixando de ser no registro; um nome uma vez; o
  que foi copiado da plataforma e o que o OneJur preparou (`prepared`, para o modelo feito de um documento) marcados.
- **A tela**: em `/biblioteca`, os modelos do escritório (com "Novo modelo", o limite, e "O OneJur escreve deste" no
  padrão de cada uso) e os da plataforma, gerais primeiro, os de um módulo só com o módulo escolhido; o modelo da
  plataforma diz quando é dele que o OneJur escreve, porque o escritório não tem um padrão próprio para o mesmo uso.
  Cada modelo abre na sua página (`/biblioteca/modelos/[id]`): o do escritório se muda ali (as marcas do tipo
  oferecidas para pôr onde está o cursor, a marca errada dita enquanto se digita, o que falta completar listado) ou se
  tira; o da plataforma se lê e se copia para o escritório (`/biblioteca/modelos/novo?de=`), que já abre como padrão do
  uso.

Testes: pgTAP `docs/modelos_da_biblioteca.sql` (25), `modelos.test.ts` (5), as portas novas na costura.

Passeio de 13/12 (`f5b-viva.mjs`, 21 de 21, nenhum erro nas páginas): sem modelo próprio, a tela diz que o OneJur escreve
dos da plataforma, e só os gerais aparecem; a sócia abre a procuração geral, provisória, e a copia; a cópia abre com o
texto e como padrão; `[[JUIZO]]` numa procuração é dito enquanto ela digita e o botão não guarda; guardada, a página do
modelo diz "Modelo guardado.", e na lista o OneJur passa a escrever da cópia, não mais da plataforma; uma petição da
área Consumidor com `[[JUIZO]]` posto pela lista de marcas e o que falta completar listado; tirada, volta à biblioteca
sem ela; com o módulo dado e escolhido, os modelos dele aparecem; cabe no celular; a controladoria lê e não acrescenta.
O passeio mostrou o rótulo e a dica do texto do modelo em fonte de máquina e o tipo repetido ao lado de um nome que já o
diz; os dois foram corrigidos.

## F5, o modelo em Word, 2026-12-13

IA-058, a parte dos modelos da biblioteca:

- **O escritor de Word** (`@onejur/documents/docx-write`), levado do sistema antigo para o pacote: o texto em blocos
  (uma linha curta em maiúsculas é título, como se as marcas já estivessem preenchidas; os itens ficam na margem), as
  marcas como estão, A4 com as margens de uma petição; os mesmos bytes para o mesmo texto. No papel timbrado do
  escritório, quando ele o mandou em Word: o corpo é o texto, e o cabeçalho, o rodapé, a página e as margens ficam
  como o escritório os escreveu.
- **A rota do servidor** `/api/biblioteca/modelos/[id]/word`, no lugar da escrita no navegador do sistema antigo: lê o
  modelo pela sessão da pessoa (o do escritório ou um da plataforma que ele pode ler), o timbrado em Word confirmado e o
  arquivo dele, e devolve o `.docx` com o nome do modelo, sem guardar nada.
- **A tela**: "Baixar em Word" na página de cada modelo, do escritório e da plataforma.

Testes: `docx-write.test.ts` (4), que lê o arquivo de volta com `docxText`.

Passeio de 13/12 (`f5c-viva.mjs`, 5 de 5): a procuração geral da plataforma baixa como `procuracao-geral.docx` e lê de
volta com as marcas; a cópia do escritório baixa também; a pessoa de outro escritório recebe 404.

## F5, o modelo feito de um documento (0084), 2026-12-13

IA-055 e a parte de IA-056 que lê os dados do escritório no documento para a conferência:

- **A regra** (`@onejur/rules/modelo-de-documento`): a resposta da marcação lida em recusa (outro documento, outro
  tipo que o enviado, o que falta ao tipo), perguntas (no máximo duas rodadas; na última, o que ficou em aberto vira
  ponto a conferir) ou modelo; as trocas só valem quando nomeiam parágrafos que existem, em ordem e sem sobrepor; o
  modelo é escrito dos parágrafos do escritório, palavra por palavra fora das trocas; a conferência aponta o nome do
  cliente original, CPF, CNPJ, CEP, telefone, e-mail e OAB que não são do escritório (os do cadastro e os parágrafos
  do escritório contam como dele), algo a completar num papel que o cliente assina e marca que o tipo não aceita; o
  OneJur guarda sozinho só um modelo sem nada a conferir. A IA nunca lê e-mail, CPF, CEP, telefone nem o nome do
  arquivo.
- **O banco** (`docs.model_imports`, o propósito `model_source`: Word ou PDF de até 20 MB e 30 páginas, 20 pedidos por
  dia): o pedido por sócio ou advogado, nunca numa visita; o texto lido esquece o arquivo; a marcação guarda o modelo
  sozinha onde o escritório deixa (`model_from_document`, automático por padrão), marcado "Preparado pelo OneJur" e
  padrão do uso só quando o escritório não tem um; senão espera uma pessoa com o porquê (algo a conferir, pontos do
  advogado, a escolha do escritório, nome repetido, biblioteca cheia). A linha de atenção e o sino seguem o pedido; o
  pedido é esquecido em 7 dias, e o modelo fica. O trabalho entra no registro do que o OneJur fez.
- **O trabalho**: `docs.model_import_transcribe` (o Word lido pelo app; o PDF transcrito pela IA),
  `docs.model_import_mark` (na raia interativa) e `docs.model_import_expire`, com os conciliadores. Guardar o que o
  OneJur preparou é um comando da pessoa, não um trabalho (o plano listava `model_import_save`).
- **A tela**: "Fazer de um documento", primeiro na biblioteca: a pessoa diz, se quiser, o que o documento é e o envia;
  cada pedido diz onde está, com as perguntas para responder, o que mudou parágrafo por parágrafo, o que conferir, o
  nome e o padrão para guardar; o que o OneJur guardou sozinho diz que ele pode errar.

Testes: `modelo-de-documento.test.ts` (7), `docx-text.test.ts` (3), pgTAP `docs/modelo_de_um_documento.sql` (27), o
trabalhador com a IA falsa (`modelo.costura.test.ts`, 2: do Word ao modelo guardado sem o CPF diante da IA; o modelo
que ainda escreve o CPF espera uma pessoa) e as portas novas na costura.

Passeio de 13/12 (`f5d-viva.mjs`, 14 de 14, nenhum erro nas páginas), no desenvolvimento, onde a IA é a de mentira (ela
responde "Resposta de teste." e diz petição): enviado como procuração, o documento é recusado e o painel diz por quê em
palavras, com o arquivo já esquecido; enviado sem dizer o tipo, o modelo sem nenhuma troca ainda escreve o CPF da
cliente, espera uma pessoa dizendo "Há um CPF no texto.", e a sócia o guarda com outro nome; o modelo fica na
biblioteca, preparado pelo OneJur, com as palavras do escritório; cabe no celular. O caminho em que o OneJur guarda
sozinho foi provado com a IA falsa no teste do trabalhador. O passeio mostrou um ponto duplo no fim da recusa e o pedido
pronto sem dizer o que o OneJur leu que o documento é; os dois foram corrigidos.

## F5, a procuração do modelo do escritório (0085), 2026-12-13

IA-053 e CA-047, a parte que liga a biblioteca aos papéis do caso:

- **A regra** (`paperFromModel` em `@onejur/rules/papeis`): o papel escrito do modelo padrão de procuração do
  escritório, cada marca preenchida com o que o cadastro tem (a qualificação do cliente, com o estado civil e a
  profissão quando há; o nome, a nacionalidade, o CPF, o nascimento, o endereço, o CEP, o e-mail, o telefone; os
  advogados que assinam; o escritório com o registro da sociedade; o local e a data), cada parágrafo como o escritório
  escreveu. Uma marca cujo dado falta faz o papel esperar dizendo o quê, nunca um branco no lugar.
- **O banco**: o trabalhador lê o modelo padrão de procuração do escritório (o do módulo do caso primeiro, depois o
  geral) e os dados que as marcas pedem; sem modelo próprio, segue a procuração geral da plataforma. O papel guarda de
  que modelo saiu (`escritorio-<id>`). O que pode faltar num papel cresce com cada dado de uma marca (0085), e um papel
  que espera é tentado de novo quando o cadastro tem o dado ou quando o escritório muda o modelo. A parte contrária e o
  assunto (`[[RE]]`, `[[OBJETO]]`) esperam o processo planejado do caso; a página do modelo avisa isso.

Testes: `papeis.test.ts` (6), pgTAP `docs/papel_do_modelo.sql` (8); os 37 de `cases/papeis.sql` seguem.

## F5, os poderes da procuração e os dados do escritório lidos do modelo, 2026-12-13

- **IA-057** (`attorneyPowers` em `@onejur/rules/modelos`): a página de uma procuração, do escritório ou da plataforma,
  diz se ela dá o poder de receber e dar quitação (o levantamento de valores do cliente) e o de assinar a declaração de
  hipossuficiência (a justiça gratuita), lidos das palavras do modelo, como leitura do OneJur.
- **IA-056** (`officeOf` em `@onejur/rules/modelo-de-documento`): quando a marcação toma os dados de um documento como do
  escritório, o endereço que ela leu, o CEP, o e-mail e o telefone lidos por regra dos parágrafos do escritório (a IA
  não os vê), o registro da sociedade e um CNPJ válido escrito ali preenchem o cadastro onde ele está vazio
  (`private.fill_firm_office`, marcado como lido, com a linha para quem gerencia confirmar).

Testes: `modelos.test.ts` (6), `modelo-de-documento.test.ts` (8), pgTAP `docs/modelo_de_um_documento.sql` (28).

## F5, o conteúdo da plataforma no console do operador, 2026-12-13

IA-054, a parte do operador (`/admin/conteudo`, no menu "Conteúdo"):

- **Os modelos da plataforma**: o operador lê os 15, vivos e retirados, com o texto e a instrução de cada peça do
  processo; muda um, cria um novo ou retira um. Um modelo geral muda onde está; o de um módulo muda virando um modelo
  novo no lugar do antigo, que é retirado, para a versão publicada do módulo continuar nomeando o texto com que foi
  publicada (o módulo versionado como dado). Um padrão por uso. As marcas são conferidas pela regra antes do banco, e
  "Versão provisória" sai quando o curador revisa (D23). Um modelo retirado não é mais lido por nenhum escritório; as
  cópias dos escritórios continuam deles.
- **As fontes da plataforma**: guardadas como a peça cita, pelo mesmo leitor das fontes do escritório, com o módulo
  quando são de um; retiradas dizendo por quê.
- Só o operador, com o segundo fator; tudo no registro de auditoria.

Testes: pgTAP `docs/conteudo_da_plataforma.sql` (11) e as portas na costura; `ops/operador.sql` confere que a leitura
recusa quem não tem o segundo fator.

Passeio de 13/12 (`f5e-viva.mjs`, 10 de 10, nenhum erro nas páginas): a operadora abre Conteúdo pelo menu do console;
os modelos e as fontes da plataforma estão lá; um modelo novo com `[[JUIZO]]` numa declaração é dito antes de guardar;
guardado como provisório, passa a revisto no mesmo lugar e é retirado; uma fonte é guardada pela citação e retirada
dizendo por quê; cabe no celular. O que o passeio escreveu nas tabelas da plataforma foi apagado no fim.

## F5 e F6, o processo planejado (0086), 2026-12-13

TB-016, trazido para antes da peça, que é escrita para ele:

- **A regra** (`@onejur/rules/processo`): as regras de foro (`foro-v2`) e de tipo de processo (`tipo-de-processo-v2`)
  do sistema antigo, gerais para qualquer área: o foro no domicílio de quem pede, outro com o motivo registrado (e, onde
  um módulo sabe os lugares ligados aos fatos, só um deles); o menor e quem pede acima do teto vão à vara cível, a
  família com menor junta, separada só por escolha do advogado; e o plano do caso (`planCase`): o tribunal estadual do
  estado do foro, a comarca pela tabela do tribunal (nada adivinhado: cidade fora da tabela fica para conferir),
  prioridade a partir dos 60 anos, e o que ficou para conferir (domicílio, tribunal, comarca, nascimento).
- **O banco** (0086): o salário mínimo por vigência e o teto do juizado em salários (dado); as 246 comarcas do TJGO
  com as cidades, lidas pelo sistema antigo e ainda não conferidas; `lawsuits.lawsuits` ganha o estado (planejado,
  protocolado, encerrado), o foro, a parte contrária, o assunto, o plano e a conferência, sem número enquanto planejado;
  `lawsuits.claimants` (por que cada um está, prioridade, valor, justiça gratuita) e `lawsuits.lawyers`.
- **O trabalho** `lawsuits.plan`: quando todos os autores assinaram a procuração, `worker.case_advance` pede o plano; o
  trabalhador roda a regra e o banco guarda uma vez, com os advogados que assinam pelo escritório. Conferido na hora
  onde o escritório deixa (`create_lawsuits`); senão, ou quando ficou algo para conferir, a linha
  `lawsuits.plan_check` espera o escritório.
- **A tela**: o cartão "Processos" do caso, com o que o OneJur planejou dito como trabalho dele, o que conferir, a falta
  da parte contrária, e "Editar processo" (tribunal, comarca, vara, tipo, foro com o motivo, parte contrária com CPF ou
  CNPJ, assunto, valor e justiça gratuita de cada um, quem assina), que confirma o plano.

Falta: a parte contrária e o assunto lidos pelo OneJur do relato (hoje uma pessoa os escreve), o estado do caso dizendo
o processo a conferir, e os lugares ligados aos fatos do módulo do passageiro (F13).

Testes: `processo.test.ts` (7), pgTAP `cases/processo_planejado.sql` (16), o trabalhador (`processo.costura.test.ts`) e
as portas na costura.

Passeio de 13/12 (`f5f-viva.mjs`, 11 de 11, nenhum erro nas páginas): o trabalhador do servidor planejou o processo de
um caso de Anápolis/GO (juizado do TJGO, comarca de Anápolis pela tabela, conferido porque o escritório deixa); o
cartão Processos diz o plano como trabalho do OneJur e que falta a parte contrária; um foro diferente sem motivo é
recusado dizendo o que fazer, com o que ela digitou mantido; a parte contrária com CNPJ, o assunto e o valor são
guardados, e o cartão os mostra; cabe no celular.

## F5, a petição escrita pelo OneJur (0087), 2026-12-13

IA-032 a IA-039 e a primeira parte de IA-050, para a petição inicial do processo planejado:

- **A regra** (`@onejur/rules/peca`): a IA nunca lê quem o caso é: os nomes das pessoas do caso viram `[nome]`, e
  e-mail, CPF, CEP e telefone a sua marca, no modelo, nos fatos e no pedido do advogado. O pedido à IA vai com o que não
  muda primeiro (o modelo, a biblioteca) e os fatos por último, cada parte cercada como conteúdo; a biblioteca leva
  primeiro o que o modelo já cita, sem cortar uma fonte. O que a IA escreveu é lido: as fontes contra a biblioteca do
  escritório e da plataforma, o que falta completar, marcas de pessoa deixadas e marcas que a petição não aceita. O
  portão é o mesmo para quem aprova. Na aprovação as marcas são preenchidas do processo: o juízo, as partes com a
  qualificação, a parte contrária com o CNPJ ou o CPF, o valor da causa e de cada um (sem valor, o juiz define), os
  advogados, a gratuidade e a prioridade de quem as pede; o parágrafo que uma marca deixa vazio sai.
- **O banco** (0087): `lawsuits.pieces` e `lawsuits.piece_versions`. A petição começa sozinha quando o processo está
  conferido, tem a parte contrária e o relato está em ordem e não contestado (`start_piece`); o processo planejado
  passa a pegar a parte contrária que o relato leu. O trabalhador lê o modelo padrão de petição do escritório (da área,
  do módulo, geral), senão o da plataforma do módulo do caso; sem nenhum, a peça não é escrita e diz por quê. Cada
  versão guarda o texto, quem escreveu, o pedido do advogado, o que a IA pediu para conferir, a leitura e o hash. A
  aprovação é uma vez, na versão e no hash que o advogado leu, nunca de uma versão travada pelo portão; onde o portão
  passa e o escritório deixa (`piece_text`), o OneJur aprova sozinho e diz que pode errar. O advogado pede ajuste
  dizendo o que mudar, ou escreve a própria versão, lida de novo pela regra.
- **A emissão** (`lawsuits.piece_issue`, na raia render): as marcas preenchidas, o texto no papel timbrado do
  escritório (ou numa folha em branco), sem marca nem código do OneJur, com o nome do escritório como quem fez o
  arquivo; o que o processo não tem para uma marca espera o escritório no caso.
- **A tela**: o cartão "Peças" do caso, com a petição dita como trabalho do OneJur, o que conferir, as fontes sem
  conferência (com o caminho da biblioteca), o que falta, o texto, "Aprovar esta versão", "Pedir ajuste ao OneJur",
  "Escrever a minha versão", o PDF emitido e, sem modelo, o caminho de mandar um à biblioteca.

Falta: as peças do processo em curso (as publicações são de F6), a semelhança com outras peças, os fatos da inicial
que o cliente confere, a escrita seguida em transmissão e a fonte Unicode do PDF.

Testes: `peca.test.ts` (4), pgTAP `cases/peca.sql` (22), o trabalhador com a IA falsa (`peca.costura.test.ts`: escrita,
aprovação pelo OneJur e emissão, sem o nome da cliente diante da IA) e as portas na costura.

Passeio de 13/12 (`f5g-viva.mjs`, 13 de 13, nenhum erro nas páginas). A IA do desenvolvimento é a de mentira, que não
escreve uma petição, então a primeira versão entrou no banco como do OneJur, lida pela regra como o trabalhador lê:
citando um artigo que a biblioteca não tem e com algo a completar. O cartão Peças diz que a versão espera a sócia, o
que a segura, a fonte e o que falta, o que a IA pediu para conferir, e a aprovação espera; ela escreve a própria versão
sem a citação e com o fato completo, lida de novo; aprova; o trabalhador do servidor emite a petição numa folha em
branco com as marcas preenchidas; o cartão abre o PDF; cabe no celular.

O passeio achou um defeito no fim: apagar o escritório de teste parou na chave do PDF da peça, porque a cascata a partir
do escritório chega ao arquivo antes da peça que o nomeia. O mesmo valia para o documento de um pedido de modelo, e
quebraria o apagamento de uma conta (OP-016). As duas chaves agora soltam o arquivo ao apagar (0088), e um teste apaga
um escritório com logo, papel timbrado, foto, pedido de modelo e peça emitida (pgTAP `ops/apagar_escritorio_com_arquivos.sql`).

## F5, o estado do caso com o processo e a petição, 2026-12-13

A regra do estado do caso (`caso-v1`, `@onejur/rules/caso`) deixou de dizer "a petição vem a seguir" para sempre:
depois da procuração assinada e do relato em ordem, o topo do caso diz que o OneJur planeja o processo, que o processo
espera ser conferido ou a parte contrária, que o OneJur escreve a petição, que ela espera um advogado, que não foi
escrita, que espera um dado para ser emitida, que está sendo emitida, ou que o protocolo vem a seguir. Os fatos vêm de
`worker.case_facts` (`lawsuit`: planejados, a conferir, sem parte contrária, e o estado da petição mais recente).

Testes: `caso.test.ts` (52, três casos novos).

## F5, as petições parecidas de outros casos, 2026-12-13

IA-035, a parte da semelhança: cada versão guarda na leitura a assinatura do texto (MinHash de cinco palavras, de
`@onejur/knowledge`), e `api.piece_alike` compara a versão atual com a última versão de cada peça do escritório em
outros casos: até três, a partir de 30%, com o caso e a porcentagem. O cartão Peças as mostra com o caminho do outro
caso e, a partir de 80%, pede para conferir se nada daquele caso ficou na petição. Nada é decidido por isso.

Testes: pgTAP `cases/peca.sql` (24).

## F5, o caractere que o PDF não escreve segura a petição, 2026-12-13

O escritor de PDF usa as fontes padrão (Helvetica, Windows-1252) e deixava de fora, sem dizer, um caractere que elas
não escrevem ("≥", "→", "✓"). Para uma petição isso é perigoso: o portão da regra (`unwritableCharacters` em
`@onejur/rules/peca`) passa a segurar a aprovação de uma versão com um desses caracteres, e o cartão diz quais são para o
advogado trocar. A fonte Unicode embutida no PDF, que o plano prevê, muda a tipografia dos documentos do escritório e
fica para quando o dono decidir a fonte (regra da identidade visual).

Testes: `peca.test.ts` (5).

## F5, completar a petição e assumir as fontes (0089), 2026-12-13

- **IA-040**: cada `[COMPLETAR]` da versão em revisão vira um campo com as suas palavras e quantas vezes aparece;
  "Completar o texto" escreve as respostas no lugar de cada marca e guarda uma versão do advogado, lida de novo pela
  regra; "Pedir ao OneJur para completar" devolve ao OneJur, que completa do caso, do relato e dos documentos aceitos e
  mantém a marca onde nada diz.
- **IA-041** (0089, `api.piece_assume`): sócio ou advogado assume, para a versão e o hash que leu, exatamente as fontes
  que a biblioteca não cobre, confirmando a lista; quem, quando e quais ficam na versão, no histórico do caso e no
  registro, e o portão deixa a versão passar. Uma fonte escrita de um jeito que ninguém confere nunca é assumida; uma
  versão nova é lida de novo. O OneJur nunca assume uma fonte.
- **IA-049**: sem valor pedido, o valor da causa e o pedido de cada um dizem "o valor que este Juízo arbitrar"
  (decisão do dono de 2026-10-27).

Testes: pgTAP `cases/peca.sql` (28), a porta nova na costura.

Passeio de 13/12 (`f5h-viva.mjs`, 9 de 9): a sócia completa o valor no campo do que falta e a versão nova fica só com
a fonte sem conferência; o painel oferece assumir a fonte, só depois de ela dizer que conferiu; assumida, a aprovação
abre e ela aprova a versão 2. O passeio mostrou a lista "Fontes que a biblioteca não tem" e o painel ainda na tela
depois de assumidas, e "1 fontes"; agora o que foi assumido sai da lista e a frase diz a fonte ou as fontes.

## F5, os fatos da petição que o cliente confere (0090), 2026-12-13

IA-044:

- **A regra** (`@onejur/rules/peca`): para esta tarefa a IA lê a petição com cada pessoa do caso numa marca numerada
  (`[nome 1]`) e sem identificadores; o texto que volta tem os primeiros nomes repostos para o cliente ler.
- **O banco** (0090, `lawsuits.piece_facts`): quando uma versão não tem nada a completar, o OneJur escreve os fatos em
  palavras simples, na segunda pessoa (`lawsuits.piece_facts_write`, a tarefa `caso.peca.fatos_cliente`). Prontos, o
  cliente é avisado pelo WhatsApp e lembrado uma vez no dia seguinte pelos avisos de processo (`notice.piece_facts`,
  `notice.piece_facts_again`), e lê os fatos no link. Confirmados, o OneJur aprova a petição sozinho onde o escritório
  deixa; o OneJur não aprova mais uma versão sem a conferência do cliente da mesma versão, ou a dispensa do escritório
  com motivo. Ditos errados, uma petição não aprovada volta ao OneJur com as palavras do cliente; uma aprovada espera um
  advogado.
- **As telas**: no link do cliente, "Confira os fatos da sua ação", com "Está certo" e "Tem algo errado"; no cartão
  Peças, onde estão os fatos (sendo escritos, no link desde, confirmados, corrigidos com o que o cliente disse,
  dispensados por quem e por quê) e "Dispensar a conferência do cliente".
- O link do cliente deixou de listar o processo planejado, que ainda não tem número: o cliente o vê quando existir no
  tribunal.

Testes: `peca.test.ts` (6), `notice.test.ts`, pgTAP `cases/peca.sql` (32), a costura da petição (com a conferência
dispensada) e as portas novas.

Passeio de 13/12 (`f5i-viva.mjs`, 10 de 10, nenhum erro nas páginas): uma versão que passa no portão espera o cliente;
o cartão diz que os fatos estão no link; a cliente abre o link no celular, lê os fatos em palavras simples (e nenhum
processo planejado como se existisse), confirma, e a página diz que o escritório segue; o OneJur aprova a petição
sozinho e o trabalhador do servidor a emite; o cartão diz que a cliente confirmou e o OneJur aprovou. O passeio mostrou
"Este é o que a ação vai contar" na dica do link; agora "Estes são os fatos que a ação vai contar".

## F5, as saídas da peça (0091), 2026-12-13

IA-046: sócio ou advogado reabre uma aprovação cuja petição ainda não saiu (volta a esperar revisão na mesma versão) e
desiste de uma petição dizendo por quê (`discarded`, as versões guardadas para leitura, o que esperava dela fechado);
o OneJur só a escreve de novo quando alguém pede ("Pedir de novo"). Uma petição emitida é documento do escritório e não
se reabre nem se deixa de lado. O topo do caso diz que a petição foi deixada de lado.

Testes: pgTAP `cases/peca.sql` (37), `caso.test.ts`, as portas na costura.

## F5, a petição pergunta ao cliente e é escrita de novo quando o relato muda (0092), 2026-12-13

- **IA-043**: o que uma versão do OneJur deixa a completar vira perguntas ao cliente (até cinco, cada uma com as palavras
  da lacuna), como uma nova rodada das perguntas do relato (`peca_1` a `peca_5`), no link e na conversa de quem do caso
  escreveu nas últimas 24 horas; uma vez por versão, nunca com outra resposta devida nem depois da nona rodada. O cartão
  diz que o OneJur perguntou ao cliente.
- **IA-042**: as respostas reescrevem a ordem do relato; com o relato pronto de novo, uma petição do OneJur que ainda
  tem algo a completar, intocada por uma pessoa e mais velha que essa mudança, é escrita de novo, uma vez por mudança.
  A versão de uma pessoa nunca é escrita por cima.
- O relato pronto (pela IA ou por uma pessoa) e a resposta do cliente à ordem dos fatos passam a pedir o avanço do caso
  na hora: a petição começava só pela rede de uma hora.

Testes: pgTAP `cases/peca.sql` (42) e a suíte inteira (2.853).


## F6, a referência dos tribunais, as regras dos prazos e os adaptadores (0093), 2026-12-14

- **Referência** (TB-001 a TB-010, TB-013, TB-014): os sistemas de cada tribunal por tipo de ação (90 linhas, nenhuma
  confirmada), as unidades do TJGO (254), os foros por bairro do TJRJ (189), o calendário forense do TJGO de 2026 (33
  dias), os 15 atos de prazo, as 13 regras de sustentação oral, o canal MNI do TJGO (desligado, sem credencial), os
  sistemas de tela com as notas das regras lidas, os 8 PSC e os códigos do CNJ, semeados das linhas da plataforma. Um
  sistema de tela nunca liga uma forma antes de a regra escrita ser lida, nem oferece o navegador do OneJur onde o login
  pede o certificado (TB-A10, pela tabela).
- **Regras** (`packages/rules`): `prazo-v3`, `sustentacao-v2`, o resultado, a sentença, os caminhos, a atualização e os
  tribunais, como estavam, com `JUSTICES` definido uma vez; e `signersForState` (`inscricao-suplementar-v1`, TB-020a):
  os inscritos no estado do tribunal, senão o primeiro que ainda cabe nas 5 causas do ano, senão ninguém, com o motivo.
- **Adaptadores**: `packages/courts`, `psc`, `calendar` e `indices`, e o `.p7s` em `packages/documents/cms`, com o nome
  novo e os testes de contrato.

Testes: pgTAP `lawsuits/referencia.sql` (9), as regras (231), os contratos (111, 29, 17, 9, 11).

## F6, as publicações do DJEN e os prazos (0094), 2026-12-14

- **Captura** (TB-023, TB-029): `lawsuits.djen_capture` por inscrição na OAB de quem é do escritório, na raia `external`
  com a fonte `djen` em concorrência 1, devido quando a leitura vence (a cada 6 horas, os primeiros 30 dias de uma
  inscrição nova) e na hora por "Ler o DJEN agora". A listagem é inteira ou erro, com menos dias quando não cabe; cada
  comunicação fica uma vez no escritório pelo hash, ligada à ação de mesmo número; o que não pode ser guardado é contado.
  Uma comunicação que o tribunal cancela depois manda os prazos dela a rever. Fora da produção, o dublê
  (`DJEN_SIMULATOR=1`, `lawsuits.djen_stand_in`) ou nada: uma inscrição inventada nunca chega à API. A leitura parada
  avisa quem gerencia.
- **Leitura** (TB-024 a TB-027): `lawsuits.publication_read`, uma por publicação, com as quatro tarefas em vigor
  (triagem, prazo, audiência, ação) até a avaliação de F9; o prazo e a audiência só são tomados quando a regra
  `leitura-publicacao-v1` (as 29 conferências do SQL antigo, agora em `packages/rules/src/publicacao.ts`, 69 testes)
  mostra que o texto os diz sem dúvida. A triagem com certeza vale onde o escritório deixa; a sem certeza vai a uma
  pessoa (D28, a recomendação: a amostra por categoria saiu, e `publicacao.triagem` deixou de ser só sombra). A ciência
  é devida ao advogado a quem foi endereçada, nunca para o histórico.
- **Prazos** (TB-036 a TB-043, TB-046): `lawsuits.deadline_count` conta pela regra sobre o calendário do tribunal, com o
  prazo interno do escritório (`lawsuits.internal_days`), e confirma onde o escritório deixa, senão espera quem cuida dos
  prazos; uma contagem que muda nunca mexe num dia confirmado: o prazo vai a rever. Atenção: publicação a triar,
  ciência devida, publicação de prazo sem prazo, prazo a confirmar, a rever, vencido, leitura do DJEN parada.
- **Telas**: `/publicacoes` (uma fila, não uma tabela: as palavras do tribunal, o que o OneJur leu, as seis respostas a
  um clique, a ciência, a busca pelo número a partir de 7 dígitos fora do endereço, a leitura de cada inscrição),
  `/prazos` (o que espera confirmação primeiro, com o dia, a distância, o interno e como a regra contou) e o cartão
  "Publicações e prazos" do caso, com "Novo prazo".

Testes: pgTAP `lawsuits/publicacoes_e_prazos.sql` (25), a costura `tribunais.costura.test.ts` (do dublê do DJEN ao prazo
confirmado pelo OneJur) e as portas.

## F6, as audiências e as sessões de julgamento (0095), 2026-12-14

- **Audiências** (TB-049, TB-050, TB-052, TB-056): a audiência que uma publicação marca é registrada no fuso do tribunal
  (`ref.courts.zone`) onde o escritório deixa (`publication_hearing`), com o advogado do processo indo como escolha do
  OneJur; uma pessoa registra, muda, escolhe quem vai (alguém do escritório, da lista de quem vai sem conta, ou outra
  pessoa, que entra na lista) e diz o que a audiência deu, só depois dela; o acordo com dia de pagamento vira prazo do
  ato `pagamento_acordo`. Uma publicação de audiência sem audiência espera alguém registrá-la ou dizer que já está
  resolvida. A audiência sem resultado chama duas horas depois do início.
- **Avisos ao cliente** (TB-054, pronto 6): pelo motor dos avisos do processo (D55), a audiência marcada ou mudada, o
  lembrete na véspera e o resultado, dez minutos depois de uma pessoa dizê-lo, nunca com o valor do acordo.
- **Sessões de julgamento** (TB-057): registradas por uma pessoa (a leitura da pauta pelo OneJur vem com o resultado),
  com o limite de inscrição para sustentação oral contado por `sustentacao-v2` sobre o calendário do tribunal
  (`lawsuits.session_limit`), e a linha que espera "Inscrição feita" ou "Sem sustentação oral".
- **Telas**: as audiências e as sessões no cartão "Publicações e prazos" do caso.

Falta de TB-055: a agenda Google, que espera o projeto Google publicado (TB-A08); e o guia da audiência (TB-051) e o
pedido do resultado pelo WhatsApp (TB-053), que esperam os modelos da Meta.

Testes: pgTAP `lawsuits/audiencias.sql` (18) e a suíte inteira (2.905).

## F6, o pacote de protocolo e quem assina pelo estado (0096), 2026-12-14

- **Quem assina** (TB-020a, pronto 2): o plano do processo nomeia, por processo, os inscritos na OAB do estado do
  tribunal; sem nenhum, o primeiro que ainda cabe nas 5 causas do ano naquele estado (contando as protocoladas no ano,
  as planejadas de casos vivos e as do mesmo plano), dito na linha do tempo; sem ninguém que caiba, o processo espera
  "falta quem assina" (`assignSigners`, `@onejur/rules/processo`).
- **Pacote** (TB-072): o esquema `filing`; `filing.build_package` na raia `render` monta, do sistema do tribunal, a
  petição emitida, as procurações assinadas e os documentos aceitos de quem pede, na ordem e com os nomes de
  `planFiling`, uma foto virando PDF e um PDF cortado pelo limite do sistema (`@onejur/documents/pdf-split`, só
  pdf-lib: o trabalhador é um pacote só, sem módulo nativo; recomprimir imagens espera um serviço do servidor). O
  OneJur pede o pacote quando a petição sai, onde o escritório deixa (`request_package`).
- **O que segura** (TB-073): uma regra só (`@onejur/rules/protocolo`, `protocolo-segura-v1`), lida pelo trabalhador
  (`filing.package_check`) e guardada com a versão, relida de hora em hora; um pacote que pode estar no tribunal nunca é
  dito pronto nem montado de novo; um processo que mudou monta o pacote de novo. Pronto, espera o advogado do processo.
- **Recibo** (TB-079, TB-021, TB-022): o número conferido pelos dígitos e pelo tribunal, o dia nunca adiante (antes do
  caso só quando o advogado diz); o processo fica protocolado, o caso vai ao tribunal e o cliente é avisado pelo motor
  dos avisos (pronto 6).
- **Tela**: a parte "Protocolo" do cartão do caso, com o que segura o pacote em palavras simples, os arquivos na ordem
  e o recibo.

Testes: pgTAP `lawsuits/pacote.sql` (17), as regras (`protocolo.test.ts`, `processo.test.ts`), `pdf-split.test.ts` e a
suíte inteira (2.922).

## F6, as formas de protocolar, o lote e o tribunal de teste (0097), 2026-12-14

- **Formas** (TB-087): quem decide pelo escritório diz as formas (à mão sempre; o navegador do OneJur e a extensão
  como o escritório deixa), com a versão dos termos do protocolo; cada advogado escolhe a sua em cada sistema, só entre
  as que o escritório deixa e a tela do tribunal oferece (nunca o navegador onde o login pede o certificado). Um caso
  de teste vai sempre ao tribunal de teste. Um pacote pronto num sistema em que o advogado nunca escolheu pede a
  escolha no lugar (TB-095, a linha `filing.way_to_choose`).
- **Lote** (TB-089): o advogado aprova, com o segundo fator da sessão, os pacotes prontos dos processos que assina num
  sistema; cada um vira um envio reservado na hora, e nenhum pacote entra em dois lotes; parar o lote solta o que
  nunca foi e guarda o que foi ou pode ter ido. O navegador do OneJur e a extensão chegam com o robô na próxima parte:
  até lá um lote deles é recusado com o motivo, e o advogado protocola à mão com o pacote.
- **Tribunal de teste** (TB-105, TB-106): o operador faz o link de um escritório de teste (`admin.test_court_link`);
  pela página `/t/<token>`, uma pessoa faz o papel do tribunal: recebe o protocolo, dá um número de 2099 com os
  dígitos certos e o recibo (o processo fica protocolado, o caso vai ao tribunal, o cliente é avisado) e anda com o
  processo como um juizado, cada passo uma publicação que o OneJur lê.
- **Telas**: `/protocolo` (cada sistema em quatro números, a forma do advogado, os pacotes dele, os lotes) e a página
  do tribunal de teste.
- **Passeio de 14/12** (`f6b-viva.mjs`, 22 de 25): publicação, triagem pelo OneJur, ciência, prazo escrito no caso,
  contado e confirmado, audiência com quem vai de fora e resultado com acordo. Corrigidos: a vista ativa sem texto, a
  publicação que sumia ao dar ciência, "Lido até" ao lado de "só na produção", o processo protocolado sem recibo dito
  "Pronto para protocolar" e o prazo do pagamento do acordo que o recesso empurrava (o dia combinado é o dia).

Testes: pgTAP `lawsuits/formas.sql` (16), a costura `pacote.costura.test.ts` e a suíte inteira (2.938).

## F6, o login de tribunal selado, o pacote para baixar e o passeio do protocolo, 2026-12-14

- **Login de tribunal** (TB-088, pronto 1): o advogado cuja forma é o navegador do OneJur dá o seu login em
  `/protocolo`; a custódia começa na sessão dele, com o segundo fator, e o login é selado com a chave pública do
  navegador (`Custody.sealCourtLogin`), então o app nunca o lê de volta; a fila mostra só o estado; "Apagar o login"
  encerra na hora.
- **Pacote para baixar** (TB-072, TB-080): `/api/protocolo/pacote/<id>` entrega o pacote num ZIP, na ordem e nos nomes
  do sistema do tribunal (`@onejur/documents/zip`), para quem protocola à mão.
- **Passeio de 14/12** (`f6c-viva.mjs`, 16 de 16): num escritório de teste, o pacote pronto aparece em `/protocolo`, a
  sócia protocola um lote, a página do tribunal de teste recebe e dá um número de 2099, o processo fica protocolado, o
  caso vai ao tribunal, o cliente é avisado, e a distribuição e a audiência viram publicações que o OneJur lê.
  Corrigidos: os números da fila não somavam depois do lote (entrou "Em lote") e o tribunal de teste oferecia passos
  que ainda não podiam ser dados.

## F6, a assinatura em nuvem do pacote (0098), 2026-12-14

- **Custódia 1** (TB-074, TB-075): o advogado declara o próprio CPF e autoriza o OneJur no PSC do seu certificado em
  nuvem, em `/protocolo`; o estado e o verificador do PKCE ficam dez minutos no servidor (`core.psc_pending`) e só a
  mesma pessoa os toma, uma vez; na volta (`/api/psc/retorno`), o código é trocado, o certificado é lido e tomado só
  quando é do CPF declarado, e o token da sessão é selado no cofre como custódia daquele advogado, por até 7 dias. O
  certificado, a chave e os fatores nunca passam pelo OneJur. Sem autorização viva, quem assina um processo cujo
  tribunal pede o arquivo assinado é chamado (`filing.cloud_signature_missing`). Fora da produção, o simulador do PSC
  (`PSC_FAKE=1`), que o app e o trabalhador compartilham por um segredo.
- **Pacote assinado** (TB-076): `filing.sign_package` (raia `external`, fonte `psc`) abre a custódia só para os
  arquivos que declara (o SHA-256 de cada um), prepara o CMS de cada arquivo em volta do certificado do advogado, pede
  ao PSC as assinaturas numa chamada, monta cada `.p7s` e o guarda ao lado do arquivo; o ZIP do pacote leva os `.p7s`.
  Uma falha fica guardada no pacote e não se repete na mesma hora (o passo de costura achou o laço: a conferência pedia
  a assinatura de novo em seguida); um token que o PSC não aceita mais encerra a custódia.

Testes: pgTAP `lawsuits/assinatura.sql` (14) e a costura `assinatura.costura.test.ts` (o `.p7s` lido de volta como o
arquivo assinado pelo certificado do advogado, a custódia aberta uma vez, para aquele arquivo).

## F6, a agenda Google das audiências (0099), 2026-12-14

- **Agenda** (TB-055, TB-112, pronto 6): quem gerencia o escritório liga a agenda Google em Configurações, Conexões; o
  estado fica dez minutos no servidor e só a mesma pessoa o toma; na volta, a permissão (o token de renovação, de um
  fornecedor) é selada no cofre como conexão do escritório, e o OneJur faz na conta uma agenda própria das audiências.
  `lawsuits.calendar_sync` (raia `external`, fonte `google-calendar`) escreve cada audiência como evento de id próprio,
  com o ato e o número do caso, nunca o nome de alguém do caso, sem e-mail e sem convite, e o retira quando a audiência
  é cancelada; a permissão retirada ou a agenda apagada param a agenda, dito a quem gerencia, sem tentar de novo até
  alguém ligar outra vez. Fora da produção, o simulador do Google (`CALENDAR_FAKE=1`). Espera o dono: o projeto Google
  publicado (TB-A08) e o domínio da volta.

Testes: pgTAP `lawsuits/agenda.sql` (9) e a costura `agenda.costura.test.ts` (o evento sem nome de ninguém, retirado
quando a audiência é cancelada).

## F6, o resultado de cada processo (0100), 2026-12-14

- **Fatos do processo** (TB-063 a TB-066): cada publicação triada como decisão, pagamento ou ciência é lida pelas regras
  (`factsOfPublication`, em `@onejur/rules/outcome`: resultado-v1, sentença, acórdão, acordo, trânsito, depósito,
  alvará, arquivamento) em `lawsuits.outcome_read` (raia `core`); os fatos ficam em `lawsuits.facts` como do OneJur,
  com as palavras do tribunal ao lado, ou esperam a confirmação de uma pessoa onde o escritório quer (`record_outcome`).
  Cada publicação é lida uma vez. Um fato é corrigido com o motivo, nunca apagado. A IA não decide nada aqui.
- **O caso encerrado** (TB-069): quando todos os processos de um caso foram arquivados de vez, o OneJur encerra o caso
  como seu, se o escritório deixa (`close_case`), ou pede a alguém que o encerre; o cartão do tribunal no caso diz que
  foi o OneJur e o reabre com um clique.
- **O núcleo do robô** (para o pronto 3): o plano, o mapa aprendido de cada tela, o runner, a busca do número e o
  protocolo da extensão vieram do sistema antigo para `apps/web/src/domains/tribunais/robot/`, ainda sem ligação; 31
  testes que precisam de uma página ficam pulados até o jsdom entrar.

Testes: pgTAP `lawsuits/resultado.sql` (15) e `outcome.test.ts` das regras.

## F6, o lote na tela do tribunal pelo navegador do OneJur (0101), 2026-12-14

- **O navegador do OneJur** (TB-088 a TB-097, pronto 3): um processo próprio no VPS (`worker/navegador.ts`, empacotado
  como `navegador.mjs` com o script de cada página, `pagina.js`), na imagem do Playwright 1.65.2, que toma só a raia
  `browser` e é o único com `COURT_LOGIN_KEYS`. O login de tribunal que o advogado dá é conferido logo
  (`filing.login_check`): o navegador entra e para onde o tribunal pede o código; um login recusado encerra a custódia e
  avisa o advogado. O lote aprovado (`filing.browser_batch`) é tomado sob um número (`worker.screen_batch_start`), cada
  processo também; o código do tribunal é pedido ao advogado no OneJur (sino e o que espera por ele), selado para o
  navegador e lido uma vez; enquanto o OneJur aprende o sistema, o primeiro protocolo para no resumo do tribunal, sem
  enviar, com a imagem da tela guardada, até o advogado confirmar em `/protocolo`; o envio é marcado antes de apertar o
  botão, então nada vai duas vezes; o recibo do tribunal protocola o processo, e o caminho confirmado vira o de
  confiança do sistema (`ref.screen_maps`), que os próximos seguem. Uma resposta que o OneJur não leu para o lote e fica
  para o advogado conferir no tribunal ("Não chegou ao tribunal" devolve o pacote).
- **O tribunal substituto** (`robot/stand-in-court.ts`): fora da produção, toda requisição do navegador vai para ele,
  qualquer que seja o sistema do lote, com o seu planejador no lugar da IA; uma senha "recusada" e um código "000000"
  mostram as paradas. Em produção, a IA lê cada tela (`protocolo.tela`, raia `browser`) e o robô digita os valores.
- **O núcleo portado**: o navegador, o login no tribunal e a execução do lote vieram do sistema antigo para
  `domains/tribunais/robot/`, com os testes de página agora em jsdom (129 testes).
- **A entrega**: o `receber.sh` aceita o navegador e o sobe com o trabalhador quando há `navegador.env`; o passo
  `navegador` de `scripts/vps/preparar.mjs` faz o `navegador.env` no próprio servidor e sobe o serviço.

Testes: pgTAP `lawsuits/tela.sql` (17) e a costura `navegador.costura.test.ts` (um Chromium de verdade contra o banco
embutido e o tribunal substituto: o login conferido, o código pedido e tomado, o resumo segurado com a imagem, a
confirmação, o recibo com o número de 2099 e o caminho de confiança).

## F6, a extensão do advogado (0102), 2026-12-14

- **A extensão** (TB-098 a TB-101, pronto 3, a segunda forma): a extensão do Chrome (`apps/web/extension/`, versão
  0.7.0) protocola na sessão do próprio advogado o lote que ele aprovou, com o mesmo robô e as mesmas portas do
  navegador do OneJur. O advogado pede em `/protocolo` o código de vínculo (sete letras, dez minutos, guardado só como
  SHA-256) e o digita no painel da extensão, que passa a ter um token que o OneJur também guarda só como SHA-256
  (`filing.extension_links`). Cada chamada (`/api/extensao/v1/...`) é conferida pelo token e age só sobre os lotes
  daquele advogado (`api.extension_call`); um vínculo termina pelo advogado, por quem decide no escritório, por um novo
  vínculo ou pela saída do advogado. Os arquivos do pacote vão por links de quinze minutos.
- **A leitura de tela pedida pela extensão** (`filing.screen_plan`, raia `ai-interactive`): a chamada guarda a
  estrutura da tela e espera o trabalhador, que lê com a IA em produção e com o planejador do tribunal substituto fora
  dela (`work/screen-planner.ts`, o mesmo do navegador). Guardada um dia.
- **O tribunal substituto no app** (`/tribunal-substituto`, fora da produção): as mesmas páginas do navegador, onde a
  extensão de desenvolvimento protocola; o `smoke.mjs` da extensão a carrega num Chromium de verdade contra elas.
- **O pacote**: o build do app empacota a extensão com o `APP_ORIGIN` (`extension/package.mjs`) em
  `/extensao/onejur-extensao.zip`; sem o domínio do dono, o pacote chama a máquina de desenvolvimento. Ficaram fora as
  consultas no tribunal pela extensão e o diagnóstico da versão 0.1 do sistema antigo.

Testes: pgTAP `lawsuits/extensao.sql` (13), a costura `extensao.costura.test.ts` (o vínculo, a situação, o lote, o
processo com os links dos arquivos, a tela lida pelo trabalhador e o resumo segurado) e o smoke da extensão.

## F6, a ficha e o que volta do protocolo (0103), 2026-12-14

- **A ficha, a terceira forma** (TB-080): quem protocola à mão abre, no cartão do tribunal do caso, "Protocolar à mão:
  ver a ficha" (`/casos/[id]/ficha/[pacote]`): a tela do tribunal passo a passo, pelos nomes de cada sistema (eproc do
  TJSP e do TJRJ, PJe, e-SAJ, genérico para o Projudi), cada valor lido do caso pronto para copiar como o campo aceita
  (comarca, rito, classe e assunto com os códigos do CNJ, valor da causa ou "o juiz define", advogados com a OAB,
  autores com quem responde pelo menor, endereço e contato, a parte contrária, prioridade da pessoa idosa, os arquivos
  na ordem); o que falta é dito como falta, nunca preenchido. A leitura é aberta só sob pedido (`api.package_sheet`).
- **O contato que a tela pede** (TB-081): onde a tela do tribunal recusa autor sem e-mail e celular (o eproc do TJSP),
  o pacote fica segurado ("contact_missing") até o caso ter os dois, de quem responde pelo menor no lugar dele.
- **O pacote pronto há dias** (TB-082): depois dos dias da configuração (`filing_wait_days`, 3), os advogados da ação
  são lembrados no sino, em dia útil às 9h, no máximo nas rodadas da configuração (`filing_wait_rounds`, 3), por
  `filing.wait_reminder` (raia `send`, por instante guardado). O WhatsApp espera o modelo da Meta.
- **O que voltou de um protocolo** (TB-083): recusado, falhou ou enviado sem resposta lida é uma linha do que espera o
  advogado (`filing.submission_unknown`), aberta pelo trabalho que grava o resultado.

Testes: pgTAP `lawsuits/ficha.sql` (11) e `filing-sheet.test.ts` (8, com cada chave da ficha no catálogo).

## F6, o DJEN vigiado e lido pelo número (0104), 2026-12-14

- **A vigia** (TB-015): `lawsuits.djen_probe`, uma olhada por hora num tribunal estadual por vez (o olhado há mais
  tempo, no último dia útil), guardada 30 dias em `ops.djen_probes`: se respondeu, em quanto tempo, quantas vieram sem
  texto e para qual sistema apontam os links por tipo de ação. Sem resposta nas horas da configuração
  (`djen_down_hours`, 3), cada escritório que lê o DJEN vê "O DJEN não responde" (`lawsuits.djen_down`), que fecha
  quando ele volta. O cartão do operador vem com o console dos tribunais (TB-109).
- **O histórico pelo número** (TB-030; a recomendação da D31, que segue até o dono decidir): o advogado pede no cartão
  do tribunal do caso "Ler o histórico no DJEN"; uma vez por ação, só os últimos meses da configuração
  (`djen_history_months`, 12) e com teto mensal por escritório (`djen_history_month_cap`, 200). O que já passou entra
  resolvido (sem ciência, sem prazo, sem triagem); só os dias recentes (`djen_history_recent_days`, 15) são lidos como
  qualquer publicação.
- **O número do protocolo perdido** (TB-086): um protocolo sem resposta lida há mais de uma hora, em até dez dias, é
  procurado no DJEN pelas inscrições dos advogados da ação; o número vem do único ato que bate o tribunal, os autores, a
  parte contrária e o dia (`numero-no-djen-v1`, em `@onejur/rules/protocolo`); com dois candidatos, nada é tomado. O
  protocolo achado vira protocolado pela mesma função do recibo (`private.submission_filed`).

Testes: pgTAP `lawsuits/djen.sql` (13) e a regra do número perdido em `protocolo.test.ts`.

## F6, o andamento de cada processo (0105), 2026-12-14

- **O andamento pelo número** (TB-061): cada processo com número é lido no tribunal pelo número, nunca com o login de
  um advogado (`lawsuits.read_course`, raia `external`, uma leitura por vez): o Projudi do TJGO pelo webservice público,
  de noite entre 22h e 6h por cortesia, na hora quando uma pessoa pede; nos outros tribunais, o agregador que a
  plataforma escolher (`court_aggregator`, "none" até a D32 do dono, com a chave no ambiente do trabalhador). A última
  leitura fica em `lawsuits.course_reads`; cada movimento uma vez, pelo id da fonte, em `lawsuits.movements`, com as
  palavras do tribunal; o cartão do tribunal no caso mostra os últimos, conta os não vistos ("Vi os movimentos") e lê
  na hora ("Ler o andamento agora"). Um processo em segredo não mostra nada; uma leitura que falha é tentada de novo
  em uma semana e, depois de três, chama alguém (`lawsuits.course_stuck`). Fora da produção, o andamento de um processo
  de escritório de teste vem do tribunal de teste; nenhum tribunal de verdade é perguntado.
- TB-062 (o teste comparativo das fontes) segue no pacote dos tribunais, esperando as chaves de teste da D32.

Testes: pgTAP `lawsuits/andamento.sql` (12).

## F6, o valor devido e os caminhos da decisão (0106), 2026-12-14

- **Os índices** (TB-067): `ref.indices_fetch`, uma vez por dia, lê do Banco Central as taxas mensais do IPCA (SGS 433)
  e da Selic (SGS 4390) para `ref.index_rates`, dado da plataforma; fora da produção, o dublê (`INDICES_FAKE=1`) com
  taxas inventadas, e o Banco Central nunca é perguntado de uma máquina de desenvolvimento.
- **O valor devido** (TB-067): a condenação transitada (fatos guardados: a decisão ou o acordo com valor, e o trânsito)
  é atualizada pela regra `atualizacao-v1` (o IPCA e a Selic menos o IPCA desde 30/08/2024, Lei 14.905/2024) e, contra
  o depositado, diz o próximo passo: levantamento, complementação, cumprimento com a multa de 10% ou esperar os quinze
  dias úteis (`lawsuits.amount_due`, raia `maintenance`, atualizado a cada dia). O que pede o advogado abre
  `lawsuits.amount_step`. O OneJur nunca move dinheiro. Antes de 30/08/2024, o índice da sentença é o IPCA com juros de
  1% ao mês, até a leitura do índice de cada sentença.
- **Os caminhos depois da decisão** (TB-068): depois de uma sentença ou de um acórdão guardados, os caminhos que a regra
  `caminhos-v2` abre, com os custos para o cliente e o fundamento, e o recomendado (`recommendedPath`: a decisão contra
  o cliente, ou que deu menos da metade do pedido, recomenda o recurso; senão, aceitar); o advogado decide no cartão, com
  o segundo fator (`api.judgment_path_decide`). A ciência do cliente sobre os custos, no link, vem com o link do
  cliente.

Testes: pgTAP `lawsuits/valor.sql` (10) e a recomendação em `paths-update.test.ts`.

## F6, os consoles dos tribunais e o guia da audiência (0107), 2026-12-14

- **Os consoles do operador** (TB-108, TB-109, TB-015a): `/admin/tribunais` mostra a vigia do DJEN (as olhadas e as
  falhas do dia, se está fora), a saúde da captura dos escritórios só em números (inscrições, nunca lidas, atrasadas
  além de `djen_late_hours`, falhas por código, a leitura mais velha, as publicações do dia), as leituras de andamento,
  cada tribunal estadual com a última olhada e o sinal de links que apontam para outro sistema, e as telas dos
  tribunais com as formas e a regra lida, e os caminhos aprendidos, que o operador retira; `/admin/calendario` escreve e
  tira os dias do calendário forense de um tribunal e ano e marca o ano como conferido com a fonte. Funções do esquema
  `admin`, só do operador com o segundo fator, auditadas; nunca o conteúdo de um escritório (D43).
- **O guia da audiência** (TB-051): dois dias úteis antes, às 8h de Brasília, `lawsuits.hearing_brief` (raia
  `ai-background`) escreve com a tarefa `audiencia.preparo` o guia de quem vai, a partir do que o caso tem (a audiência,
  quem pede e quanto, o relato em ordem, os documentos aceitos, a peça); guardado para o dia e a hora da audiência (de
  novo se ela muda), tocado no sino de quem vai e dos advogados, aberto no cartão do tribunal do caso, dito como do
  OneJur, que pode errar. O WhatsApp a quem vai espera o app da Meta (TB-A14); o piso do escritório e os números da
  unidade vêm com os seus domínios.

Testes: pgTAP `ops/console_dos_tribunais.sql` (11) e `lawsuits/guia.sql` (8).

## F6, os prazos da decisão, 2026-12-14

- **Os prazos que uma decisão abre** (TB-040): quando o OneJur guarda uma sentença, um acordo homologado ou um acórdão
  de uma publicação (ou uma pessoa confirma o fato), escreve os prazos pelos atos do calendário forense: da sentença, os
  embargos e o recurso do tipo da ação (o inominado no juizado, a apelação na vara); do acordo, só os embargos; do
  acórdão, os embargos e os recursos extraordinários que cabem. Cada ato uma vez por publicação, contado pela regra e
  confirmado como o escritório deixa. A decisão dos embargos (`embargos-v1`) reabre o prazo do recurso a partir dela;
  aceitar a decisão tira o que o OneJur propôs e ninguém confirmou. Só funções, sem migração.

Testes: pgTAP `lawsuits/prazos_da_decisao.sql` (7).

## F6, o protocolo no passo a passo e os processos que o DJEN já mostra, 2026-12-14

- **Os passos do protocolo** (TB-110): no passo a passo do escritório, "Como o escritório protocola" depois da equipe
  (quem decide escolhe as formas: o navegador, a extensão; à mão sempre), feito quando `filing.firm_settings` tem a
  linha do escritório (`core.setup_filing`); no de cada advogado, "Como você protocola", com a forma por sistema dos
  estados e tribunais do escritório, o login de tribunal e o vínculo da extensão no mesmo passo, feito quando o
  advogado disse uma forma (`core.my_filing`). Só funções, gatilhos e sementes que se reaplicam.
- **Os cartões em Configurações, Atuação** (TB-111): "Protocolo nos tribunais" (as formas do escritório, a sua por
  sistema, o login só como estado, a extensão) e "Assinatura em nuvem". Os audiencistas de fora esperam uma porta
  própria de leitura e escrita, e os certificados (TB-077) ficam para depois.
- **Os processos que o DJEN já mostra** (TB-033): em `/casos/importar`, para quem trabalha os processos, os números
  das publicações do escritório que nenhum caso tem, contados, e a planilha nas colunas da importação para completar o
  cliente e importar (`api.firm_djen_lawsuits`, `/api/importar/djen`).

Testes: pgTAP `core/protocolo_no_passo.sql` (20), `core/passo_a_passo.sql` atualizado e `lawsuits/importar_djen.sql` (5).

## F6, o sistema, a unidade e a classe da ação (0108), 2026-12-14

- **O sistema do tribunal** (TB-017): ao planejar ou editar a ação, o OneJur nomeia o sistema que a tabela dá ao tribunal
  e ao tipo, dito como seu, e uma pessoa do escritório aprova, ou não aprova dizendo por quê (o dono de ONE,
  2026-10-27); o pacote espera a aprovação (`system_unapproved`, regra `protocolo-segura-v2`).
- **A unidade** (TB-018): quando a comarca tem uma só unidade do tipo da ação, o OneJur a dá, com a origem dita no
  cartão; uma pessoa que escreve outra fica com a sua. O foro pelo bairro segue no robô (`forumOfDistrict`).
- **A classe e o assunto da ação de área** (TB-019): o OneJur propõe pelas tabelas do CNJ (`protocolo.classe`,
  `lawsuits.class_propose`), um advogado confirma ou escreve, e o que ele confirmou vale para a área, o tipo de caso e o
  tipo de ação (`filing.case_type_filings`), de modo que o próximo processo desse tipo já vem com a classe; o pacote
  espera a classe confirmada e a parte contrária (`opponent_missing`).
- **Quem assina** (TB-020): `signers_named_at` diz quando o OneJur nomeou os advogados no plano; ele não os nomeia de
  novo depois que uma pessoa mudou.

Testes: pgTAP `lawsuits/registro.sql` (12) e as duas retenções novas em `protocolo.test.ts`.

## F6, o inventário de certificados (0109), 2026-12-14

- **Os certificados do advogado** (TB-077): em Configurações, Atuação, cada advogado diz, por sistema em que protocola,
  o tipo do certificado (A1, A3 em token ou cartão, em nuvem), quem emitiu, até quando vale e o que já conferiu no
  computador (entrar no sistema, o assinador, a validade e, no PJe, o PJeOffice), com o dia da conferência
  (`filing.certificate_inventory`). Um certificado que vence em até 30 dias, ou já venceu, é dito a ele
  (`filing.certificate_expiry`). Nada do certificado em si: nenhum arquivo, chave ou PIN, e o teste confere que a
  tabela não tem coluna de credencial. As regras `stationChecks` e `certificateExpiry` em `@onejur/rules/protocolo`.

Testes: pgTAP `lawsuits/certificados.sql` (8) e as regras em `protocolo.test.ts`.

## F6, a sentença perguntada só quando o texto não diz (0110), 2026-12-14

- **A decisão que não diz o que é** (TB-028; `sentenca-v1`, `acordo-v1`, `embargos-v1`; o dono de ONE, 2026-11-05):
  quando as regras não leem numa publicação triada como decisão nem a sentença nem outro fato, e o texto não diz que
  não é a sentença, o OneJur pergunta uma vez ao escritório, na própria publicação ("É a sentença?", com o que ela deu);
  um sim vira o fato da sentença dito como da pessoa, com os prazos, os caminhos e o fim do caso que a sentença traz; um
  não fecha a pergunta (`lawsuits.judgment_unclear`, `api.publication_judgment`).

Testes: pgTAP `lawsuits/sentenca_perguntada.sql` (8).

## F6, o raio-x pela OAB (0111), 2026-12-14

- **O raio-x** (TB-035): no console `/admin/tribunais`, o operador dá uma inscrição na OAB e os dias (até 30); o
  trabalhador lê o DJEN (`lawsuits.djen_xray`, o lugar único de onde o DJEN é lido) e guarda um dia só as contagens:
  comunicações, processos, por tribunal, tipo, mês e classe (`ops.djen_xrays`), nunca um texto, uma parte ou um número.
  A proposta de áreas no passo a passo do escritório a partir do raio-x fica para quando o passo a passo ganhar o
  encaixe da fonte.

Testes: pgTAP `ops/raio_x.sql` (6).

## F6, o caso por parte (sem migração), 2026-12-14

- **O cartão do tribunal dividido por parte** (TB-085): o caso mostra, cada um quando algo dele pede o escritório ou
  mostra o que o tribunal fez, os cartões "Protocolo" (o pacote de cada processo ainda a protocolar, o que o segura, a
  ficha e o recibo, e a forma do advogado neste sistema com "Trocar a forma" e "Protocolar" no próprio cartão), "No
  tribunal" (o andamento, o que o processo deu, o valor devido, os caminhos, o histórico do DJEN e o caso encerrado pelo
  OneJur), "Prazos", "Audiências" (com as sessões de julgamento) e "Publicações". Os avisos levam ao cartão da sua parte.

## F6, os prazos em aberto do sistema anterior (0112), 2026-12-14

- **A planilha do sistema anterior** (TB-044; o canvas "Prazos em aberto do sistema anterior", M7 item J, o dono de ONE
  em 2026-12-05): em `/casos/importar`, depois da carteira, o escritório manda a planilha dos prazos em aberto; o
  navegador a lê (cada fato pela sua coluna, "Prazo fatal" como o dia e nunca como o ato, os dias na ordem da coluna) e
  o banco diz, antes de gravar, o que cada linha vira pela regra `trazidos-v1`: recusada com o porquê, de um processo
  que o escritório não tem (trazido antes pela carteira), já vencida, já aberta (o mesmo processo, até um dia útil de
  distância, o mesmo ato ou as mesmas palavras) ou para a fila. Gravar lê de novo e decide de novo numa transação.
- **O prazo trazido**: guarda o dia antigo (`previous_due_on`); com o início e um ato de prazo conhecido, o OneJur o
  conta e mostra a diferença em dias úteis; sem eles, espera no dia antigo (`previous_system`). Nenhum é confirmado
  sozinho: espera quem cuida dos prazos pelo menor dos dois dias, e um clique o confirma no dia antigo. Um prazo perto de
  outro do mesmo processo diz qual talvez repita, nos dois (`lawsuits.deadline_may_repeat`), e nunca é descartado.
- **A linha do prazo vencido** (TB-046): a conferência de hora em hora lia valores trocados e corrigia, toda hora, as
  linhas que os comandos abriam; agora as duas leem o mesmo.

Testes: pgTAP `lawsuits/prazos_trazidos.sql` (30) e `lawsuits/publicacoes_e_prazos.sql` (26), a regra em
`deadline-import.test.ts` e a leitura da planilha em `@onejur/import`.

## F6, o que o OneJur decide sozinho no protocolo (0113), 2026-12-14

- **O sistema do tribunal** (TB-017, TB-113): onde o escritório deixa a decisão `court_system` ao OneJur (o padrão), o
  sistema que o OneJur nomeia é aprovado na hora e registrado como trabalho dele; onde uma pessoa decide, a linha espera
  com o sistema nomeado. A linha passou a abrir com os mesmos valores que a conferência de hora em hora lê, e não volta
  depois de uma recusa.
- **A assinatura do pacote** (TB-076, TB-113): onde o escritório guarda a decisão `sign_package` a uma pessoa, o OneJur
  nunca assina sozinho; o advogado do processo com a assinatura em nuvem viva é chamado (`filing.sign_waits`) e pede no
  cartão "Protocolo" do caso ("Assinar os arquivos"); o OneJur assina na hora com a autorização de quem pediu, e um
  pacote montado de novo pede de novo.
- **Quem vai às audiências sem conta** (TB-111): em Equipe, para quem cuida das audiências, a lista do escritório com o
  WhatsApp, as audiências marcadas de cada um e a próxima; corrigir o nome ou o número (o próximo guia vai ao número
  corrigido) e tirar da lista quando nenhuma audiência marcada a tem.

Testes: pgTAP `lawsuits/decide_protocolo.sql` (18), `lawsuits/audiencistas.sql` (12) e `lawsuits/registro.sql` (12).

## F6, o contato pedido ao cliente (0114), 2026-12-14

- **O e-mail e o celular que a tela do tribunal pede** (TB-081; o dono de ONE: a pessoa só é perguntada do que só ela
  sabe): quando um processo planejado vai a um sistema cuja tela recusa autor sem e-mail e celular (o eproc do TJSP), o
  OneJur pergunta ao cliente, uma pergunta por pessoa (quem responde por um menor no lugar dele), como uma rodada das
  perguntas do relato, no link e na conversa; nunca enquanto o cliente deve outra resposta (pergunta quando a rodada
  acaba). A resposta é lida pela regra `contato-v1` (o primeiro e-mail escrito como um, o primeiro celular do Brasil,
  nunca um fixo, um número cortado ou um CPF) e entra na ficha da pessoa só onde ela não tinha; os pacotes do caso são
  conferidos de novo, e o relato não é reescrito por ela. Uma resposta que não diz é perguntada mais uma vez, nunca uma
  terceira: o pacote espera e o cartão "Protocolo" diz que o OneJur já pediu.

Testes: pgTAP `cases/contato_pedido.sql` (16) e a regra em `protocolo.test.ts`.

## F6, cada pedido com a parte de cada um (sem migração), 2026-12-14

- **`pedidos-v2`** (TB-A17, a parte do resultado; regra nova com testes, `resultado-v2` para os fatos lidos dela): um
  pedido cujos valores vão cada um a um autor ("R$ 5.000,00 ao primeiro autor e R$ 3.000,00 à segunda autora") ou vêm
  cada um de um réu numa cláusula própria ("condeno a primeira ré ... condeno a segunda ré ...") guarda a parte de cada
  um, com as palavras do tribunal, e o valor do pedido é a soma; um total escrito antes da parte de cada autor ("R$
  10.000,00, sendo R$ 5.000,00 para cada autor") lê a parte de cada autor. Os fatos lidos antes ficam com a versão que
  os leu.
- **O que a sentença decidiu de cada pedido no caso** (TB-065): o cartão "No tribunal" mostra, sob a sentença, cada
  pedido concedido ou negado, com o valor, "para cada autor" quando é, e as partes de cada um.

Testes: a regra em `outcome.test.ts`.

## F6, as áreas propostas pelo raio-x (0115), 2026-12-14

- **O raio-x do escritório no passo a passo** (TB-035; o dono de ONE, 2026-11-20): quando alguém de um escritório que
  ainda não disse as suas áreas dá a inscrição na OAB, o OneJur lê o DJEN dos últimos 30 dias dela (`lawsuits.djen_xray`,
  o lugar único de onde o DJEN é lido), guarda só as contagens e as áreas que os processos dizem pela regra `areas-v1`
  (o tribunal, a classe, o tipo e se o texto nomeia o INSS; nunca uma companhia aérea, porque a área do módulo só
  aparece por escolha), e o passo "Como trabalha" marca as áreas propostas com quantos processos cada uma teve no DJEN,
  dizendo que o OneJur pode errar; a pessoa confere, tira ou acrescenta, e a área mantida fica registrada como proposta
  pelo raio-x. Sem inscrição lida ainda, um botão pede a leitura; nada é lido para um escritório que já escolheu.

Testes: pgTAP `ops/raio_x_do_escritorio.sql` (10), a regra em `areas.test.ts` e os sinais em `xray.test.ts`.

## F6, o passeio de 0112 a 0115 (sem migração), 2026-12-14

- Percorridas logado, no projeto de desenvolvimento com o build de produção: os cartões do caso por parte, cada pedido
  da sentença com as partes, o pacote que espera um advogado pedir a assinatura, o contato que a tela do tribunal pede
  já perguntado ao cliente, quem vai às audiências sem conta em Equipe (corrigido o WhatsApp), a parte dos prazos do
  sistema anterior em `/casos/importar` e as áreas propostas pelo DJEN no passo "Como trabalha".
- O que o passeio achou: a seleção "Sua forma neste sistema", com uma opção longa, passava da largura do celular (o
  campo de seleção do kit fica dentro do que o contém); e a contagem de audiências de quem vai saía com a sintaxe de
  plural escrita, que o catálogo não lê (dois textos, um e muitos, e um teste que recusa essa sintaxe em qualquer
  catálogo).
- O calendário de 2026 do TJGO corrigido (0116): o Dia do Servidor Público passou de 28 para 30/10 (Decreto
  Judiciário 5.123/2026), 07/12 foi ponto facultativo com os prazos passados ao dia útil seguinte (Decreto 5.998/2026)
  e o Dia do Evangélico suspendeu expediente e prazos em 30/11 em Águas Lindas de Goiás, Cocalzinho de Goiás, Luziânia
  e Planaltina; lido nas notícias dos tribunais de Goiás, a confirmar pelo operador na publicação do tribunal. O
  calendário de 2027 do TJGO ainda não foi publicado (o de 2026 saiu em abril de 2026).
- Duas conciliações das leituras do DJEN ao mesmo tempo esperam uma pela outra (`worker.reconcile_djen_capture`); e o
  teste da costura tenta de novo a conciliação que travou com a limpeza de outro arquivo, como a próxima batida do
  trabalhador faria.

## F7, o trabalho do dia (0117 e 0119), 2026-12-14

- **O trabalho do OneJur** (TR-049, TR-050): cada tipo de trabalho tem a sua família, a posição e a decisão do
  escritório que segue; os atos do atendimento, dos documentos e do relato entram no livro (o caso aberto pela conversa,
  a resposta e o aviso ao cliente, o link do caso, o documento conferido sozinho ou aprovado por uma pessoa, a ficha
  preenchida por um documento, o relato transcrito e posto em ordem, o papel para assinar); o ato de um escritório de
  teste conta à parte. O resumo do mês é escrito de hora em hora (`ops.work_rollup`), e os meses anteriores foram somados
  uma vez na migração. `/trabalho-do-onejur` mostra os 12 meses por família e tipo, as horas que uma pessoa levaria
  pela estimativa do escritório, o valor delas só a quem decide, as peças aprovadas pelo OneJur ao lado da Recomendação
  001/2024 da OAB, o que uma pessoa aprovou e os testes à parte, como se conta e a planilha; quem decide ajusta as
  estimativas, registrado sem o custo.
- **O que espera a pessoa** (TR-004, TR-012, TR-014): a lista do sino e do Hoje em quatro grupos (Atrasado, Hoje e
  próximos dias, O OneJur precisa de você, Para conferir); a resposta da IA que outra função decide aparece a quem
  decide pelo escritório como "Para conferir", sem contar; o número do sino fica vermelho quando algo passou do tempo; e
  "Ver todas as decisões" leva à fila.
- **As decisões** (TR-047, TR-048): `/aprovacoes`, fora do menu, com o que espera uma pessoa de todos os casos, 30 por
  página, a conferência de um documento e a ordem dos fatos do relato decididas ali (aprovar, corrigir e aprovar,
  devolver, recusar com o motivo) e as outras no seu lugar, e as últimas decididas com quem e quando.
- **O Hoje** (TR-001 a TR-011): a saudação com o primeiro nome, o dia, o escritório e os módulos dele; "Só você decide";
  o resumo da noite; os números do período (hoje, 7 dias, 30 dias) ao lado do período anterior (conversas atendidas,
  a mediana das respostas do OneJur e da equipe, quem espera a equipe agora, reuniões marcadas e leads novos); o que o
  OneJur fez, com o total do mês que a página diz; os prazos da semana e as intimações lidas para quem trabalha neles;
  e os casos, com o Hoje vazio dizendo que o OneJur espera o primeiro caso e a carteira a trazer. Cada parte lê e falha
  sozinha, e o Hoje acompanha o escritório.
- **O resumo da noite** (TR-002): qualquer pessoa pede; o sistema conta os números desde as 19h do último dia útil e a
  IA (`inicio.resumo_noite`, na raia interativa) escreve em volta deles, sem um número que não veio; a página diz que o
  texto pode errar, e a cota de IA no limite é dita no lugar.
- **A Agenda** (0118; TR-040 a TR-046; o canvas da Agenda, 2026-12-04): `/agenda?modo=mes|semana|dia` com os
  calendários de Prazos (o fatal e o interno ao lado), Audiências (com as sessões e o limite de sustentação), Reuniões,
  Publicações no dia em que o DJEN as deu e Recesso e feriados em faixa (só os dias dos tribunais com processo do
  escritório), cada um ligado ou desligado; as pessoas como calendários; o mês pequeno; o endereço guarda o modo, o dia e
  o que está desligado; no celular os dias viram cartões; uma leitura do intervalo visível. Adicionar prazo ou audiência
  de um caso; o dia aberto ao lado com "Abrir o caso"; `/agenda` sem modo com as audiências por estado e as publicações
  que devem uma audiência, cada uma a um clique do formulário (que liga as duas) ou de "Já está resolvida". O e-mail da
  manhã (`work.morning_email`, das 7h às 12h de dia útil, uma vez por pessoa e dia, só o ato e o número do caso, parado
  em um clique) com a prévia na Agenda, e o link de calendário de cada pessoa, guardado só pelo hash e terminado quando
  ela sai do escritório. O prazo interno passou a ser 2 dias úteis por padrão, como a regra diz, na contagem e na Agenda.
- O aviso de um momento ao lado do sino quando algo novo passa do tempo (TR-012). O passeio logado de F7 (o Hoje, o
  Trabalho do OneJur com a planilha, as Decisões com uma resposta decidida e a Agenda no mês e na lista de audiências,
  no celular também) passou em tudo; a espera que não foi medida no período diz "Nada medido", nunca um zero.

## F8, o site público e a marca (0120), 2026-12-14

- **O site** (SP-001 a SP-021, SP-A02 a SP-A05): um layout raiz próprio em `app/(site)/`, sem prefixo de língua (uma
  língua só; o plano 5.1 previa `[locale]/`, e a regra do site diz por que não), estático, sem tema de cliente nem
  catálogo no HTML; o que a moldura lê da plataforma (a empresa que opera, a ação principal, se a ajuda e o blog têm
  artigo, os canais de suporte) é lido na construção e de novo quando um comando do operador move a etiqueta
  (`site:configuracao`, `site:artigos`, `site:termos`), nunca numa visita; na construção sem banco, os padrões mais
  seguros. O domínio novo `domains/site` traz a moldura (cabeçalho escuro no início que flutua ao rolar, menu do celular
  num `dialog`, rodapé com a linha da empresa escondida enquanto vazia), o `pageMetadata` com o canônico e o cartão
  social, os dados estruturados (`Organization`, `BreadcrumbList`, `FAQPage`, `TechArticle`, `BlogPosting`), o mapa e o
  robots, e a 404 de verdade (`global-not-found`).
- **O início** (SP-001, SP-015, SP-016, SP-A05): portado seção por seção da planta do modelo de 2026-11-07 (`docs/DESIGN.md`,
  reescrito só com as linhas que valem): a janela do escritório sobre a faixa escura, o telefone com a conversa do cliente,
  o radar do acompanhamento, os objetos do dia a dia de um caso (o calendário contado por `@onejur/rules/deadlines`, a
  pasta nomeada por `@onejur/courts/filing`), o painel do que o OneJur decide sozinho, a chegada sem recomeçar, as
  perguntas e o fechamento, com a barra fixa no celular. Movimento só em CSS, com fim e pausa; as ilhas ao lado da
  página. O título "Você advoga. O OneJur cuida da rotina." é uma proposta, à espera do dono.
- **O contato** (SP-002; D5): "Falar com a equipe" é a ação principal enquanto o cadastro é por convite; o formulário
  com um campo-armadilha, até 5 mensagens por rede por hora (a rede guardada só como HMAC do IP com
  `PUBLIC_FORMS_IP_SALT`, nunca o IP), a mensagem gravada em `pub.leads` com auditoria e um e-mail à equipe
  (`ALERT_EMAIL_TO`, com o Reply-To de quem escreveu).
- **As páginas legais** (SP-006, SP-A02, SP-A03): uma descrição própria cada uma, e os dois estados ditos com palavras
  diferentes (ainda não publicado, ou não foi possível ler).
- **A ajuda e o blog como artigos do operador** (SP-007, SP-008, SP-028, SP-029, SP-A04, SP-A14; D13): `pub.articles` e
  `pub.article_groups`; `/ajuda` com a busca sobre os artigos já trazidos, por categoria, o artigo com até quatro
  vizinhos; `/blog` com os 50 mais novos; os links da ajuda e do blog só com o primeiro artigo publicado; uma leitura
  que falha na regeneração mantém a última página boa. O console `/admin/artigos` escreve, publica, tira do site,
  ordena e apaga, cada ato com auditoria, e move a etiqueta só quando o que o site mostra mudou. Sem comentários.
- **Os consoles do site** (SP-013, SP-014, SP-030, SP-031): `/admin/site` (a empresa com o CNPJ conferido, a cidade, a
  ação principal), `/admin/leads` (marcar como respondido, apagar com o motivo, a planilha), e o botão de suporte do site,
  sem script, só quando há um canal escrito em `/admin/configuracoes`.
- **A marca** (SP-020, SP-022, SP-033, SP-034, SP-040, SP-058, SP-A12, SP-A16; D12): o logo provisório em quatro mestres
  SVG (o símbolo de hoje e OneJur em Urbanist ExtraBold, em traços), o componente `Logo` que só os lê, e
  `npm run brand:assets`, que deriva as marcas de 512 e 192, o ícone de 180, os favicons claro e escuro, o PNG dos
  e-mails (agora no topo de cada e-mail) e o ícone da extensão; o cartão social sai de `app/opengraph-image.tsx`.
- **O ofício do site** (SP-051, SP-052, SP-053, SP-056): a regra do site, as duas skills e os dois ganchos reescritos
  (uma língua, estático por etiqueta, sem MUI nem GSAP), e o script dos orçamentos, que a CI roda, conferindo em cada
  página pública a marcação (20 kB), o CSS (15 kB), o JavaScript, um `h1`, uma descrição que nenhuma outra tem, o
  canônico, nenhuma chave do catálogo no texto e a 404 de verdade. O início tem 210 kB de JavaScript, e não 185: a
  única página longa, cujo payload RSC embutido (cerca de 26 kB) conta como JavaScript.
- **Achado na construção:** o Next manda a uma rota todo componente de cliente que o grafo do servidor alcança, até por
  um barril; a busca da ajuda e os formulários do console iam em toda página pública (cerca de 3,7 kB). As ilhas de uma
  página só passaram a uma porta do navegador (`client.ts`, `client.console.ts`), que a regra das fronteiras aceita, e a
  lição foi à regra do site, à das fronteiras e à skill.
- **Achado no passeio:** o cache de dados do Next sobrevive a um build; uma etiqueta movida com "max" deixa a entrada
  velha até uma visita a ler de novo, e um build sem visita no meio assava o texto velho em páginas que ele chama de
  novas por uma hora (o rodapé seguiu com a empresa do passeio depois do build seguinte). As leituras do site levam
  agora a época do build na chave (`SITE_CACHE_EPOCH`, escrita pelo `next.config.ts`). O menu do console do operador
  tinha as páginas de conteúdo num item só, que se empilhavam numa coluna; cada uma voltou ao seu item.

## F9, ir ao ar: o código (0121 e 0122), 2026-12-15

- **A entrega** (PL-029, PL-030, PL-032): o job `entregar` migra a homologação (`scripts/db/migrate-hosted.mjs`, com a
  ancestralidade conferida), constrói o app uma vez pela CLI da Vercel (fixada em 69.2.0), publica na homologação e o
  trabalhador dela, roda as cinco jornadas lá pelo desvio de proteção, migra a produção e publica o mesmo build e o
  trabalhador; sem os segredos, avisa e não faz nada. O `deploymentId` é o commit (Skew Protection); a homologação diz
  `SITE_INDEX=off`, e o interceptador e o `robots.txt` a tiram dos buscadores em tempo de execução, para um build servir
  os dois. `infra/staging/compose.yml` e `infra/prod/compose.yml` com a memória do plano, e o `receber.sh` recusa a
  entrega quando o arquivo de segredos de um serviço tem um nome que ele não pode ter. O job manual `avaliar` roda os
  conjuntos de avaliação sob o teto dado. O roteiro está em `docs/operacao/ir-ao-ar.md`.
- **As cópias e o ensaio** (0121; OP-033, OP-034, OP-A12, PL-018, PL-019, PL-A08): o quarto processo do VPS, `copias`,
  com `copias.env` só dele (o login `postgres`, o balde de fora, as duas chaves públicas e a privada do ensaio, nunca o
  cofre nem a IA); `ops.dump` toda noite, `pg_dump` sem o cofre e do `auth` só `users` e `identities`, cifrado com `age`
  para duas chaves antes de tocar o disco, 30 noites; `ops.files_sync` cifra e copia os arquivos dos escritórios e leva
  os apagamentos; `ops.erasure_log` acrescenta cada apagamento ao registro de fora, na transação do próprio apagamento;
  `ops.restore_drill` todo mês num Postgres em memória, refaz os apagamentos posteriores antes de ler, confere as tabelas
  e o isolamento entre dois escritórios, alerta se falhar e destrói a cópia. A tela `/admin/copias`, com "Fazer uma cópia
  agora" e o link de uma hora (só cifrado). As agendas nascem desligadas e o `copias` as liga ao subir. Sem `pg_dump`,
  `age` nem Docker nesta máquina, os testes usam programas dublês; a primeira rodada real espera o balde (D46).
- **Os alertas e a vigia** (0122; OP-052, OP-A13, PL-A09): o `ops.health_probe` passou a olhar a plataforma a cada 10
  minutos (fila atrasada, periódico parado, trabalho falhando três vezes seguidas, processo em silêncio, DJEN atrasado,
  gasto de IA acima da mediana); o `copias` lê as métricas do projeto (`ops.metrics_read`: swap, memória, conexões,
  espera no pooler); a vigia da Vercel (`/api/vigia`, `CRON_SECRET`, `vercel.json`) avisa o trabalhador em silêncio e o
  banco que não responde por e-mail direto, com a chave da condição e da hora (um por hora), e falha de propósito com
  `?ensaio=falha` para o ensaio do alerta do app. As linhas são `ref.settings`. A saúde no início do console do operador.
- **O que depende do domínio** (ID-A02, OP-039, SP-A11): os seis e-mails do login do Supabase em pt-BR, desenhados pelo
  mesmo quadro dos e-mails do OneJur, em `infra/supabase/templates/`, e `scripts/supabase-auth.mjs`, que os aplica com o
  SMTP do Resend, o endereço e os retornos de um projeto.
- **A saída da carteira inteira** (TR-057, TB-060): em Configurações › Escritório, para quem decide pelo escritório, com
  o segundo fator e três vezes por dia; as páginas lidas por GET sob a sessão, folha por folha, e a planilha montada no
  navegador (clientes, casos, processos, prazos, audiências e o índice dos documentos, a primeira folha avisando dos
  dados pessoais); nada salvo de uma carteira que não pôde ser lida inteira; o registro guarda só as contagens.
- **As jornadas e as medidas** (PL-038): cinco jornadas no Playwright (do convite ao passo a passo, da conversa ao caso,
  do caso à peça, do pacote ao tribunal de teste, a página do cliente no celular) e as páginas por link, com o axe e as
  regras de texto; a caminhada cronometrada (`docs/medidas/tempo-na-tela.json`: no celular lento, o início em 2,3 s de
  primeiro conteúdo) e a carga sintética (um escritório de 5.000 casos e 50 escritórios; o trabalhador drena 5.500
  trabalhos em cerca de 23 s).
- **A avaliação da IA** (U7): 23 conjuntos inventados, 126 casos, em `packages/ai/evals/`, com o executor de verdade, as
  checagens sem modelo juiz e o teto de gasto; `npm run avaliar` roda no dublê, e com a chave só com `--limit-usd`.
- **Achados e corrigidos na fase:**
  - o webhook do WhatsApp não tinha rota (`/api/webhooks/whatsapp`, AT-001), que agora confere a assinatura antes de ler;
  - o interceptador não conhecia nove páginas da área logada, e entrar perdia o destino (`src/infra/logged.ts`, com um
    teste que confere toda pasta da casca);
  - a busca do topo violava o axe (`role="combobox"`);
  - o convite que não abre nada não tinha título;
  - o resultado de um ato no protocolo e no tribunal de teste sumia com a linha (a lição foi à skill de telas);
  - o réu pessoa física ia com nome e CPF à IA que lê a tela do tribunal;
  - a lista de casos de um escritório de 5.000 casos levava 580 ms, porque a regra das visões tinha uma subconsulta e
    nunca era incorporada à consulta (agora 120 ms);
  - o laço do trabalhador girava sem dormir quando havia trabalho de outra raia vencido;
  - dois testes de audiência dependiam da hora.
- **Achados da avaliação, a corrigir com versões novas das instruções:** o `atendimento.conversa` cita entradas que o
  turno não manda (o perfil e o atendente do escritório nunca chegam à conversa); o `atendimento.assunto` geral fala da
  área "passageiro", chave que o turno não lê; a triagem de publicações julga urgência sem a data de hoje; a leitura de
  documento e a conferência carregam texto do módulo de passageiros na versão geral; a cronologia, a minuta e o preparo
  da audiência descrevem entradas que os seus alvos não mandam; o resumo da noite pede nomes que só chegam como contagens.
  A lista inteira, com arquivos e linhas, está em `docs/medidas/avaliacao-achados.md`, e entra como versões novas, cada
  uma passando pelo seu conjunto.
- **O desenvolvimento levado à mão** (2026-12-15): com o GitHub Actions parado pela cobrança da conta, o banco do
  projeto de desenvolvimento migrado por `npm run db:migrate:dev` e o trabalhador entregue ao VPS pela preparação
  (`--steps onejur,entrega`, que precisou de um espaço maior para o pacote com o `copias`). O passeio de F9 no build de
  produção passou: a saúde no console com o trabalhador e o navegador batendo, a cópia pedida agora indo à fila (e a
  tela dizendo que o serviço de cópias não está no ar), a carteira inteira baixada como planilha e registrada, a vigia e
  o webhook recusando quem não tem a chave, e entrar guardando a página de onde a pessoa vinha.

## F10, os livros do escritório (0123 a 0128), 2026-12-15

A fase foi construída em cinco frentes ao mesmo tempo, cada uma nos seus arquivos: a base (a sessão principal) e quatro
partes (extrato, contas, dinheiro, relatórios). A base fez primeiro o esquema `fin` inteiro, para as partes só
acrescentarem funções e telas, e os ganchos que cada parte preencheu (`private.finance_payment_made`, `..._unmade`,
`..._money_entry_cancelled`, `..._release_read`, `..._share_read`, `..._bill_attention`, `..._person_overdue`).

- **A base** (0123; FI-001 a FI-011, FI-077, FI-078, FI-081, FI-089): as 24 tabelas de `fin` e `ref.finance_chart`
  (o plano provisório, D21), as colunas do alvará recebido em `lawsuits.facts` e do cliente inadimplente em
  `core.people`; os cinco níveis de leitura (`private.finance_level`, a política restritiva `books_level` em toda
  tabela dos livros, os custos do caso a partir de "costs"), ditos por `api.my_viewer()` (`books`, `books_open`); a guarda
  de toda escrita (`private.finance_guard`); a abertura dos livros no seu próprio passo a passo, os cadastros, os
  lançamentos (o comprovante lido pelo OneJur, marcado "Lido do documento"), o início dos livros com os quatro números,
  o menu "Financeiro" só a quem lê os livros e o "Adicionar" com receita, despesa e transferência a quem lança; as duas
  decisões dos livros em `/settings/autonomia` só com os livros abertos. A linha do dinheiro: o lint recusa a cobrança
  do OneJur nos livros e os livros num arquivo que importa a cobrança; o pgTAP recusa uma função que cite os dois esquemas
  e uma coluna de credencial bancária. Um domínio grande pode dividir as leituras e os comandos por parte
  (`queries.<parte>.ts`, `commands.<parte>.ts`).
- **O extrato** (0125; FI-014 a FI-022, FI-025, FI-060, FI-062): o OFX, o CSV e a planilha lidos no navegador, o PDF lido
  pela IA e guardado só quando fecha com os saldos; `conciliacao-v1` pura, na ordem do plano (a parte repassada, o
  alvará esperado, a conta aberta, o lançamento à mão, a outra perna da transferência, a regra do escritório), rodada
  por `fin.decide_lines`; o que sobra lido por `fin.categorize_lines`, uma vez por linha; desfazer e remover desfazem o que
  a linha trouxe; `/financeiro/conciliacao` com o painel "Decidir".
- **As contas e os lembretes** (0127; FI-010, FI-023 a FI-039, FI-A03, FI-A08): a linha digitável (`boleto`), a conta
  aberta pelo documento, o pagamento inteiro, em parte ou com desconto, a multa e os juros pelo contrato
  (`encargos-v1`), renegociar, cancelar e dar baixa, as séries (`serie-v1`, `fin.series`), as contas antigas por
  `ops.import_batches`, a régua `cobranca-v1` por `fin.bill_reminder` no instante guardado, o Pix e o link do escritório;
  "Para cobrar ou informar" só quando a régua está desligada ou terminou. A 0127 corrige a regra do link da 0123
  (`{4,300}` passa do limite de repetição do PostgreSQL, e nenhum link podia ser salvo).
- **O dinheiro do cliente** (0124; FI-033, FI-043 a FI-066, FI-087, FI-090, FI-091): `ref.court_payment_paths`, os termos
  de honorários por área e tipo de caso, os honorários do caso, por ato e de êxito (`honorarios-v1`, `exito-v1`), a
  divisão com outro advogado, os custos do caso, o alvará recebido no cartão do resultado (`api.fact_received`), a
  divisão por `repasse-v1` em `fin.split_release` (gravada só quando soma o que chegou), o repasse em cinco dias úteis, a
  parte retida e a de menor, o recibo e a prestação de contas como documentos do escritório por
  `fin.issue_client_paper` (o carimbo sem o nome da plataforma), as seções "Valores do seu processo" e "Recibos" do
  link do cliente, `/financeiro/repasses` e o cartão do dinheiro no caso.
- **Os relatórios e as bordas** (0126, 0128; FI-012, FI-013, FI-067 a FI-076, FI-079, FI-080, FI-082, FI-088): a
  exportação dos lançamentos, a guarda `guarda-v1` (classe `livros`), a DRE gerencial, o fluxo de caixa, as 13 semanas, o
  orçamento, o fechamento `fechamento-do-mes-v1` no dia 25 por `fin.close_months` com o gatilho do mês fechado, as notas
  lidas, o contador e o envio do pacote por `fin.accountant_package`, as folhas `lancamentos` e `contas` na carteira
  inteira, "Valores em atraso" no Hoje, o cliente "Inadimplente" em Pessoas e na conversa, e o conferente noturno
  `fin.reconcile`.
- **O que fica:** os termos de honorários lidos do contrato do escritório (FI-042); o contrato de honorários como papel
  do caso, que a assinatura já aciona; "Simular assinatura" do tribunal de teste; a tela dos termos por área espera o
  canvas (FI-A01); os textos do recibo e da prestação e o plano de contas esperam a D21; o lembrete a um telefone real
  espera o app da Meta e a D18.
- **A ferramenta:** o `conferir` roda o lint, o prettier e os testes de unidade sobre a árvore inteira quando os arquivos
  mudados não cabem numa linha de comando do Windows (519 arquivos nesta fase).
- **O passeio** (scratchpad `f10-viva.mjs`, o build de produção contra o projeto de dev, pessoas inventadas): 21 de 21
  pontos (os livros abertos na própria configuração, o nível de um advogado, uma despesa lançada e cancelada, os
  honorários que viram conta, o recibo emitido, o extrato que paga uma conta aberta, o alvará dividido e a parte retida
  sem contrato, os relatórios, o Hoje, o advogado no celular e sem os livros, nenhum erro nas páginas). Ele achou, e
  ficou corrigido: a configuração dos livros que caía na tela inicial antes da primeira conta (`fin_home.accounts_ever`);
  as cinco listas que devolviam o dia como `date` e quebravam os lançamentos (o `check:db` agora recusa); 32 eventos do
  caso sem palavras no histórico (um teste lê cada `record_event` de caso); um menu dentro de um parágrafo, que fazia a
  hidratação falhar; o "0 no mês" do Hoje sobre os atos que ele listava (`private.record_work` move o resumo do mês); o
  zero com sinal; a tabela do resultado cortada; o valor em dinheiro partido em duas linhas.

## O WhatsApp Web no piloto (0129), 2026-12-15

O dono pôs o app do OneJur na Meta para depois do piloto
([2026-12-15](decisoes/2026-12-15-whatsapp-web-no-piloto.md)): no piloto, os dois números ligam pelo WhatsApp Web, o
OpenWA da plataforma, e o número do OneJur só fala com a equipe dos escritórios.

- **O número do escritório pelo QR** (AT-005): quem gerencia aceita o risco no diálogo de Conexões e o OneJur prepara
  um QR (`api.web_link_begin`, `msg.web_links`, versão do risco `2026-12-15`). O trabalhador faz a sessão no OpenWA,
  escreve o QR à medida que ele muda e grava o celular que o leu (`msg.web_link`, `worker.web_link_progress`,
  `worker.web_link_linked`); a página se relê a cada 4 segundos enquanto o QR vale (`ui/qr-link.tsx`). Um celular que já
  é o número de outro escritório, ou o do OneJur, é recusado; ler de novo usa a mesma sessão e o mesmo número, e só pelo
  mesmo celular; um número antigo do WhatsApp Web volta com as conversas dele.
- **O que se encerra no OpenWA** (AT-009): toda sessão que nenhum número, nenhuma ligação aberta e nenhum número do
  OneJur segura é encerrada pelo trabalhador (`msg.web_unlink`), e a rede (`worker.reconcile_web_unlink`) pega o que
  ficou para trás.
- **Quem não responde**: a cada 5 minutos o trabalhador pergunta ao OpenWA por cada sessão (`msg.web_watch`); um número
  sem resposta por `web_offline_minutes` (15) avisa uma vez, no sino, quem gerencia o escritório; uma sessão que o
  OpenWA perdeu desliga o número com o motivo `session_gone`. O do OneJur vira o alerta `platform_whatsapp` aos
  operadores.
- **O eco**: o OpenWA conta toda mensagem que a sessão envia, as do próprio OneJur também, antes ou depois de o
  trabalhador guardar o id; `api.whatsapp_deliver` reconhece o eco de uma mensagem do OneJur pelo mesmo texto à mesma
  pessoa nos últimos 10 minutos e lhe dá o id, em vez de gravá-la como escrita no celular.
- **A porta do trabalhador** (`infra/worker/openwa-ingress.ts`): o OpenWA entrega ao trabalhador pela rede dos serviços
  (`http://worker:8790/openwa`), nunca de fora; a assinatura é conferida antes de ler, e o que o banco não aceitou
  volta como 503 para o OpenWA reenviar.
- **O número do OneJur** (`msg.platform_numbers`, `/admin/whatsapp`): só o operador o liga pelo QR, lê de novo ou
  desliga. As linhas do sino da lista `team_whatsapp_keys` (o código do tribunal, o lote parado, a confirmação do
  primeiro protocolo, o pacote esperando, o guia da audiência, o cliente esperando, a conversa passada, o WhatsApp do
  escritório parado) vão também ao WhatsApp da pessoa (`private.team_whatsapp_due` em `private.notify`, `msg.team_whatsapp`),
  no máximo `team_whatsapp_per_hour` (6) por hora; uma linha lida antes de sair é pulada. Cada pessoa recusa no Perfil
  ("Receber no meu WhatsApp os avisos urgentes", `api.set_my_team_whatsapp`).
- **O servidor**: o serviço `openwa` (OpenWA 0.29.1, whatsapp-web.js, SQLite, sem painel nem porta) nos três
  `infra/*/compose.yml`; o passo `whatsapp` de `scripts/vps/preparar.mjs` faz no servidor a chave do OpenWA e o segredo
  das entregas, sem passar por esta máquina, e o `receber.sh` sobe o OpenWA onde há `openwa.env`, sem recriá-lo a cada
  versão do trabalhador.
- **O que fica:** um chip para o número do OneJur e o celular do escritório piloto para ler os QRs; a memória do OpenWA
  por sessão, medida no servidor (AT-A14); a API oficial depois do piloto (`docs/temporario.json`).

## D32, a amostra do comparativo dos agregadores (sem migração), 2026-12-15

O dono pediu para resolver as pendências que dependem dele, a D32 depois da Meta. O código do andamento fora de Goiás
já estava pronto desde F6 (`EscavadorSource`, `JuditSource`, `compareSources`, `ref.settings court_aggregator` em
`none`, `apps/web/src/infra/course.ts` lendo a chave do trabalhador só em produção). Faltavam três coisas, e só uma é
do dono:

- **A amostra fora de Goiás deixa de ser pedida ao dono** (`packages/courts/src/sample.ts`,
  `packages/courts/scripts/sample-from-djen.ts`): o OneJur a monta pelo DJEN público, por tribunal, com as comunicações
  dos últimos dias, só pelas classes da tabela do CNJ (436, o juizado especial cível; 7, o procedimento comum cível),
  repartidas pelos sistemas para onde cada tribunal aponta. A de 2026-12-15 tem 64 ações de 11 tribunais (TJGO como
  referência pelo Projudi, TJSP, TJRJ, TJMG, TJPR, TJRS, TJSC, TJBA, TJPE, TJDFT e TJCE), 3 de juizado e 3 comuns de
  cada (o TJMG deu 1 de juizado), em eproc, e-SAJ, PJe e Projudi. Os números ficam só em `.cache/d32/amostra.txt`, fora
  do git; o que se imprime são contagens.
- **O comparativo lê as chaves pelos nomes do trabalhador**: `compare-sources.ts` lia `ESCAVADOR_API_TOKEN`, e o
  trabalhador lê `ESCAVADOR_API_KEY`; agora os dois leem `ESCAVADOR_API_KEY` e `JUDIT_API_KEY`, do ambiente ou de
  `apps/web/.env.local`, pelo nome, sem imprimir valor.
- **O DataJud não substitui o agregador** (medido em 2026-12-15 com a chave pública do CNJ, só contagens): das 64
  ações da amostra, todas com comunicação no DJEN na última semana, o DataJud achou 18, nenhuma com movimento dos
  últimos 10 dias; o último movimento que ele tinha era de 69 a 182 dias antes (mediana por tribunal), e 42 consultas
  não responderam em 30 segundos. Serve à estatística, nunca ao andamento de uma ação. O que é do tribunal sem
  intermediário fica como está: o DJEN pelas OAB do escritório (as intimações) e a consulta pública do tribunal onde
  ela é um serviço (o Projudi do TJGO).
- **O que fica com o dono:** as chaves de teste da Judit e do Escavador, coladas em `apps/web/.env.local`; depois do
  comparativo, a escolha e o contrato, com a ciência automática desligada. A escolha entra por uma migração que muda
  `court_aggregator`, e a chave vai para o `worker.env` de produção em F9.

## D31, o histórico do DJEN pedido e lido inteiro pelo OneJur (sem migração), 2026-12-15

O dono decidiu a D31 entre três formas medidas (`docs/decisoes/2026-12-15-historico-do-djen-automatico.md`): toda ação
em curso importada tem o histórico no DJEN pedido pelo OneJur na hora, e a IA lê os 12 meses. A medida, na amostra da
D32 (64 ações de 11 tribunais): 5,1 publicações por ação em 12 meses, cerca de 3.000 caracteres cada, perto de R$ 0,44
por ação pelos modelos e preços em vigor.

- **A importação pede** (`api.import_commit`): a ação em curso sai com `history_state = 'asked'`, sem pessoa
  (`history_asked_by` nulo), e `lawsuits.djen_history` na fila; a encerrada espera o advogado, como antes.
- **Tudo é lido** (`worker.djen_history_saved`): o recente como qualquer publicação (`lawsuits.publication_read`); o que
  já passou entra resolvido, como antes, e agora espera a leitura no tipo novo `lawsuits.history_publication_read`, na
  raia `ai-batch` (chamadas comuns até o Message Batches; `publicacao.triagem` e `publicacao.acao` ganham a raia), com a
  sua rede (`worker.reconcile_history_publication_read`), que a rede da raia de fundo deixa de pegar.
- **Sem prazo, audiência nem triagem pedida** do que já passou: o alvo diz `settled` e a leitura pula `publicacao.prazo`
  e `publicacao.audiencia`; `worker.publication_read_save` guarda a leitura sem abrir a triagem para uma pessoa. A
  triagem segura da IA, onde o escritório deixa o OneJur triar, segue para o que o tribunal decidiu
  (`lawsuits.outcome_read`).
- **O teto mensal** (`djen_history_month_cap`) conta só o que as pessoas pedem; o cartão do processo diz que o OneJur
  lê cada publicação para saber a fase e o que o tribunal decidiu.
- pgTAP: `lawsuits/djen` (22) e `cases/importacao` (47).

## D53 e TB-A01, o canal do tribunal pelo MNI com a credencial do escritório (0134), 2026-12-15

O dono decidiu a D53 (`docs/decisoes/2026-12-15-credencial-do-mni.md`), com "Também o certificado do escritório": o
cofre guarda, por uma porta só sua, a credencial que o tribunal concede ao escritório como entidade, ou o e-CNPJ A1 do
próprio escritório; nunca o login pessoal de um advogado. Uma credencial por tribunal serve todos os advogados do
escritório: ela diz quem transmite, e cada petição vai assinada pelo seu advogado (a custódia 1).

- **A porta** (`@onejur/connectors/mni`, `MniDoor`): duas espécies, o identificador e a senha do manifestante, ou o PFX
  e a sua senha (até 12 KB), seladas para a chave pública do navegador do OneJur, como o login de tribunal; o `seal`
  geral continua recusando as duas. O app lê o PFX antes (`readPfx`, `certificateFacts`) e só aceita um e-CNPJ válido
  do CNPJ do escritório, nunca o de uma pessoa nem o de uma autoridade.
- **O banco** (0134): `ref.machine_channels.homologation_endpoint`, a forma `mni` do lote e o uso `filing.mni` em
  `core.custody_uses`. Funções novas: `api.mni_credential_begin` (quem gerencia o escritório, em aal2, uma conexão do
  escritório `mni.<tribunal>`), `api.mni_channels`, `worker.mni_credential_store` e `_open`, `worker.mni_batch_start`,
  `worker.mni_submission_result`, `worker.reconcile_mni_batch` e `admin.machine_channel_save`.
  `private.filing_way_of` diz `mni` onde o tribunal abriu o canal e o escritório deu a credencial, `api.batch_approve`
  recusa sem ela (`mni_credential_missing`) e enfileira `filing.mni_batch`, e `api.begin_connection` recusa `mni.*`.
- **O trabalho** (`filing.mni_batch`, raia do navegador, reserva de 1.800 s, 6 tentativas): abre a credencial para o
  lote, monta cada ação para o MNI com os códigos do tribunal (`mni-filing.ts`: localidade e órgão julgador por
  comarca, classe e competência por tipo, assunto e tipo de documento), reserva a submissão, envia (`MniFilingChannel`,
  com `mniCertificateFetch`, de `@onejur/courts`, onde a credencial é o certificado), guarda o recibo e grava a
  resposta. `unavailable` devolve a submissão e o lote para outra tentativa com espera crescente, e depois da última o
  lote para com o motivo; `refused` avisa o advogado no sino e confere o pacote de novo; `unknown` para o lote até um
  advogado conferir no tribunal. Fora da produção vai ao simulador (sem endereço de homologação, ou com
  `MNI_SIMULATOR`), e a produção só ao endereço de produção.
- **As telas**: o cartão "Canal do tribunal" em Conexões, só para um tribunal de canal aberto, onde quem gerencia dá a
  credencial ou o certificado e a encerra; os "Canais" no console `/admin/tribunais`, com o endereço, a homologação, a
  versão, o IP fixo e os códigos; o cartão do processo e `/protocolo` dizem que o OneJur protocola pelo canal do
  tribunal.
- **Os testes**: pgTAP `lawsuits/mni` (30); `@onejur/connectors` (30); `@onejur/courts` (118, com `mni-certificate`,
  um servidor TLS de ensaio que pede o certificado cliente de uma empresa inventada); `mni-filing` (5); as costuras.
- **O que fica com o dono (TB-A01):** pedir ao TJGO o acesso ao MNI 2.2.2 para o escritório como entidade, o ambiente
  de homologação do Projudi, qual autenticação ele concede, a liberação do IP fixo do servidor e as tabelas de códigos,
  que o operador grava em `/admin/tribunais`. A caminhada das telas espera o canal de homologação.

## F11, a gestão e a equipe (0130 a 0133), 2026-12-15

A fase foi construída em cinco frentes, cada uma nos seus arquivos: a base (a sessão principal) e quatro partes
(tarefas, gestão, pessoas, vagas). A base fez primeiro os três domínios (`tarefas`, `gestao`, `equipe` com as partes
`pessoas` e `vagas`), as quatro migrações reservadas, o gancho `private.pop_apply_on` (a admissão e a saída aplicam os
seus POPs) e o quadro do kit (`ui/board.tsx`, TR-029): arrastar com o mouse, a alça no celular e "Mover para" pelo
teclado, o cartão do OneJur travado, e o cartão que volta ao lugar quando o servidor recusa.

- **As Tarefas e os POPs** (0130; TR-024, TR-027 a TR-030, TR-032 a TR-039, TR-A03, TR-A04, TR-A08): `/tarefas` no quadro
  do kit com as visões e a carga do time, o painel da tarefa (checklist, comentários com menção ao sino, histórico),
  as colunas semeadas para cada escritório, `/tarefas/pops` com os dias de cada passo por `tarefa-v1`, o POP lido do
  procedimento escrito pela leitura genérica, a proposta no cartão do prazo, o POP de caso aberto aplicado pelo OneJur
  (`work.pop_on_case_open`, pedido por `api.open_case` e pelo turno), o trabalho do roteiro da área, o cartão do caso,
  as tarefas no Hoje e no calendário Tarefas da Agenda, a tarefa proposta pela IA a partir de uma conversa
  (`work.task_from_conversation`, montada na tela de atendimento) e o passo "avisar o cliente" pelos avisos do caso, com
  as palavras do escritório. Os limites da tarefa são um número só para o zod, o formulário e a coluna.
- **Os Números, a Controladoria e as Metas** (0131; TR-051, TR-052, TR-054 a TR-056, TR-080): um só conjunto agrupado no
  servidor, nunca uma média de menos de cinco, a margem só a quem lê os livros, cada número da Controladoria abrindo
  `/casos` com o mesmo corte (`cases_list` e `cases_counts` ganham `p_cut`), os casos de teste só enquanto não há real,
  as metas de fechamento por `fechamento-v1` (`cases.closings`, que o avanço do caso pede assim que há papel assinado e
  documentos aceitos) e o resumo semanal de segunda (`work.weekly_digest`, parado em um clique, pela página ou nas
  configurações; o envio real espera o remetente do domínio, D11). `api.my_viewer()` diz `numbers` e `control`, e o
  menu oferece Números e Controladoria só a quem os lê.
- **O Time e a Folha** (0132; TR-059, TR-061 a TR-063, TR-065, TR-066, a folha de TR-073): `work.team_people` com e sem
  conta, criado pelos comandos que fundam o escritório e aceitam o convite; a admissão que começa pelo documento lido
  na raia interativa, com o convite na mesma transação; o vínculo; a saída com o fim do acesso no dia
  (`work.end_access`); a folha lida do relatório do contador, cada linha casada com o Time pelo CPF e depois pelo nome,
  fechada como contas a pagar em "Salários e encargos" por `private.finance_bills_from_payroll`, no quinto dia útil de
  `folha-v1`.
- **As Vagas** (0133; TR-067 a TR-072, os candidatos de TR-073): os critérios conferidos por `vaga-v1` antes de abrir, a
  página pública `/vaga/[token]` na marca do escritório (fora dos buscadores e sem rastreador), o currículo lido sem a
  foto (`pdfWithoutImages`, `work.resume_read`, sem nota nem ordem), o quadro dos candidatos que só uma pessoa move, o
  banco de talentos ao fechar. Quem escreve no WhatsApp sobre uma vaga aberta vira candidato dela pelo turno (o caminho
  `vacancy` da conversa, `private.candidate_from_conversation`), nunca um contato do funil; com várias abertas e nenhuma
  nomeada o OneJur pergunta qual; o PDF ou Word que a mesma conversa manda depois vira o currículo
  (`worker.media_stored`).
- **O que fica:** a semelhança das peças em Números (TR-051) espera uma medida guardada; a tarefa do OneJur que segue a
  peça intermediária (TR-031) espera IA-047; o calendário Entrevistas (TR-A01) espera o canvas; as leituras de admissão,
  folha, POP e currículo rodam no dublê até a chave de desenvolvimento com teto (U7) e esperam a cota de IA (D7).
- **O passeio** (scratchpad `f11-viva.mjs`, o build de produção contra o projeto de dev, pessoas inventadas): 29 de 29
  pontos (o menu de quem lê os números, o quadro vazio, o POP de caso aberto aplicado pelo OneJur, a tarefa no cartão do
  caso, uma tarefa à mão movida pelo menu do cartão, a Controladoria e uma meta, uma pessoa admitida, o relatório da
  folha lido, casado pelo CPF e fechado nas contas a pagar, uma vaga publicada, a candidatura pela página pública no
  celular, o currículo lido e o painel do candidato, o resumo semanal nas configurações, a atendente sem Números nem
  Controladoria). Ele achou, e ficou corrigido: o menu do cartão cortado pela rolagem do quadro (agora no fluxo do
  cartão); "Publicar a vaga" só no menu ⋮ (agora o botão principal de um rascunho); a folha que esquecia, depois de
  recarregar, que o arquivo não tinha folha; o total do mês sem nome, que com uma pessoa parecia a linha repetida, e o
  cartão de uma folha fechada que ainda dizia "Fechar a folha"; o quadro dos candidatos espremido ao lado da vaga (agora
  na largura da página) e os fatos vazios da vaga com "Não definido"; e a contagem de uma coluna do quadro que ficava
  para trás enquanto um cartão se movia. O leitor de teste do worker de desenvolvimento diz que o arquivo não é uma
  folha: o passeio grava a resposta de um modelo e aplica a leitura como o worker aplica.

## TB-A05, os calendários forenses de outros anos e tribunais (sem migração), 2026-12-15

A pendência "Calendários: os forenses de outros anos e tribunais" das pendências técnicas: só o TJGO de 2026 estava
registrado, e a atenção de novembro que o plano pede (TB-A05, OP-044, risco 13) não existia.

- **Os dados** (`seeds/ref/tribunais_calendarios.sql`, 5 anos e 135 dias, lidos em 15/12/2026 nos atos dos próprios
  tribunais): o TJSP de 2026 (Provimento CSM 2.813/2025, com o Dia do Servidor passado a 30/10 pelo 2.845/2026) e de
  2027 (o calendário do TJSP pelo Provimento CSM 2.850/2026), o TJRJ de 2026 (o calendário que o tribunal compila, com
  os Atos Executivos do ano), os três marcados como conferidos. O TJRJ e o TJGO ainda não publicaram 2027: entram só os
  dias que a lei fixa todo ano (a LODJ do Rio, art. 83; o Regimento do TJGO, art. 123), com as datas móveis pela Páscoa
  de 28/03/2027, e os dois anos ficam sem conferência. Ficam fora, como no TJGO de 2026, os feriados nacionais e a
  suspensão de 20/12 a 20/01 (do código), os dias em fim de semana e o que valeu para uma unidade, um prédio ou um tipo
  de parte só (listados no relato da pesquisa).
- **O que falta é dito ao operador** (`private.calendars_owed`): cada tribunal estadual com processo em curso de um
  escritório que não é de teste deve o ano corrente e, a partir de `calendar_next_month` (novembro), o seguinte, até
  alguém conferir. `worker.health_check` levanta o alerta `calendar_missing` por tribunal e ano uma vez a cada
  `calendar_alert_days` (7), e `private.alerts_raise` manda o e-mail aos operadores; o console mostra "Calendários que
  faltam" em `/admin/calendario` e `/admin/tribunais` (`admin.courts_console` ganha `owed`), e a linha do tribunal
  mostra o ano seguinte que falta.
- **Um dia que muda reconta os prazos** (`private.calendar_day_recount`, gatilho em `ref.calendar_days`): cada prazo
  em vigor de um processo daquele tribunal cuja contagem lê o dia volta a `lawsuits.deadline_count` na mesma
  transação, seja pelo console, por uma semente ou por uma migração. Antes, só o prazo ainda em contagem era recontado,
  e o comentário de `admin.calendar_day_save` dizia o contrário. O prazo confirmado cuja data muda vai a rever, como
  já fazia `worker.deadline_counted`.
- pgTAP: `ops/console_dos_tribunais` (21) e `lawsuits/referencia` (170 dias semeados); a suíte inteira passou.
- **O que fica:** conferir o TJRJ e o TJGO de 2027 quando os tribunais publicarem (o TJGO publicou o de 2026 em
  13/01/2026), o que o alerta semanal lembra enquanto houver processo em curso neles; os calendários dos tribunais do
  primeiro escritório (D54) e dos TRT de um escritório trabalhista; os feriados municipais das comarcas fora das
  capitais.

## D33, a extensão pronta para a Chrome Web Store (sem migração), 2026-12-15

O que a loja pede e o repositório pode dar, para o usuário só criar a conta e enviar (`docs/operacao/extensao-na-loja.md`):

- **O pacote da loja** (`package.mjs --loja`): os arquivos na raiz do zip, como a loja lê o `manifest.json`, chamando
  `https://onejur.com.br`, em `apps/web/extension/loja/` (fora do git), recusando um endereço local ou sem https.
- **As capturas** (`smoke.mjs --capturas <pasta>`): no mesmo percurso do smoke, com pessoas inventadas e o tribunal
  substituto, três PNG de 1280 x 800 com o painel real à direita e, à esquerda, a marca na faixa escura e o passo.
- **A descrição** do `manifest.json` tinha 169 caracteres, e a loja recusa acima de 132: agora tem 118, e o `build.mjs`
  recusa um nome acima de 75 e uma descrição acima de 132.
- **Os textos** para colar no painel: a descrição, a finalidade única, a justificativa de cada permissão, o uso de
  dados declarado, a distribuição não listada no Brasil e as instruções de teste.
- **O que segura o envio:** a política de privacidade publicada (D9), que a loja pede porque a extensão leva dados de
  processos. Depois de publicada, o endereço da página na loja vem para o OneJur.

## D54, as comarcas dos 27 tribunais, a primeira: o TJMG (sem migração), 2026-12-15

O primeiro escritório litiga nos 27 tribunais de justiça (D54), e cada estado pede as suas comarcas e unidades. A ordem
é a do volume das ações de passageiros, medido no DJEN público de 1 a 12/12/2026 (comunicações com LATAM, GOL ou Azul
como parte): TJSP, TJMG, TJRJ, TJBA, TJPR, TJSC, TJAM, TJGO, TJRS, TJMT e os demais. Os calendários forenses ficam com
a sessão dos calendários; as comarcas e a leitura das regras escritas, com esta.

- **O TJMG:** os 853 municípios de Minas Gerais sob as 298 comarcas instaladas, lidos no Guia Judiciário do TJMG, cada
  linha com o endereço da página da sua comarca, conferidos contra a lista do IBGE (nenhum faltando, nenhum repetido) e
  contra a contagem de comarcas instaladas do próprio TJMG. Um município de comarca criada e nunca instalada fica na
  comarca de antes (LC 59/2001, art. 3º, § 3º); São José do Mantimento fica em Lajinha, porque o artigo que o mudou para
  Ipanema está suspenso por liminar do TJMG. Cada comarca tem a sua vara cível e o seu juizado, com escopo de comarca.
- **O teste:** `tests/lawsuits/comarcas.sql` conta municípios e comarcas por tribunal, confere que cada comarca tem as
  duas unidades e que nenhum município está em duas comarcas; o total de unidades em `referencia.sql` passa a 850.

## TB-A05, os calendários forenses dos 27 tribunais do primeiro escritório (sem migração), 2026-12-15

Com a D54 (o primeiro escritório litiga nos 27 tribunais de justiça), os calendários de 2026 e 2027 de todos eles, na
ordem das ações de passageiros no DJEN. A outra sessão ficou com as comarcas (`seeds/ref/tribunais_comarcas.sql`) e a
leitura das regras escritas de cada tribunal; os calendários ficam em `seeds/ref/tribunais_calendarios.sql`.

- **Os dados** (53 anos e 1.375 dias, com o TJGO de 2026 em `tribunais_referencia.sql`): lidos em 15/12/2026 no ato
  de cada tribunal, no seu diário ou na lista oficial do próprio tribunal, com o endereço de onde cada ano e cada dia
  vieram. 37 anos conferidos. 16 ficam sem conferência, com os dias que a lei de organização judiciária ou o regimento
  fixa todo ano, e o alerta semanal os pede ao operador: os de 2027 que os tribunais ainda não publicaram (TJMG, TJRJ,
  TJSC, TJGO, TJMT, TJES, TJRN, TJAL, TJPB, TJRR, TJCE, TJAC), o TJPA de 2027 (lido só na notícia do tribunal que
  copia o anexo), o TJSE de 2027 (12 pontos facultativos só previstos, que dependem de uma portaria cada) e os anos
  cujo ato não se deixou ler (TJRN de 2026, site fechado à leitura automática; TJAL de 2026, diário com captcha).
- **O que ficou de fora**, sempre do lado que não põe um prazo depois do que ele é: os feriados nacionais e a suspensão
  de 20/12 a 20/01 (do código), os dias em fim de semana, o que valeu para uma unidade, um prédio, um tipo de parte ou só
  os processos físicos, os pontos facultativos só previstos, e três dias sem fonte do próprio tribunal: o 30/10/2026 do
  TJPB (só a notícia do MPPB), o 30/11/2026 do TJAL (só o decreto estadual) e o 29/06/2026 do TJAP (o ato manteve os
  prazos). Um dia de sistema fora do ar só vale para o sistema que o ato nomeia.
- O gerador fica fora do repositório (os arquivos de pesquisa por tribunal e ano, e o script que os junta e confere:
  dia útil, sem feriado nacional, sem repetição, rótulos e endereços).
- pgTAP: a suíte inteira passou (4.229); `lawsuits/referencia` conta 1.410 dias, e `ops/console_dos_tribunais` tira
  os anos semeados dos quatro tribunais que usa, para ler só os seus.
- **O que fica:** conferir os 16 anos quando os tribunais publicarem ou deixarem ler (o alerta lembra), e os feriados
  municipais das comarcas fora das capitais.

## D54, as comarcas do TJSP, do TJRJ e do TJBA (sem migração), 2026-12-15

A seguir do TJMG, na ordem de volume, cada estado lido nas fontes do próprio tribunal e conferido contra a lista do
IBGE (nenhum município faltando, nenhum repetido), cada comarca com a sua vara cível e o seu juizado:

- **TJSP:** 645 municípios em 320 comarcas, da página de cada município no TJSP ("Lista Telefônica"), conferidas com a
  página das regiões judiciárias e o mapa de comarcas de 2025. Onde a LC 877/2000 criou uma unidade que as páginas do
  tribunal não mostram (Barrinha, Cajati, Guapiaçu, Tarumã e outras), vale o que o tribunal mostra. A capital é uma
  comarca, com as unidades "da Comarca da Capital"; o foro regional por rua fica fora da tabela.
- **TJRJ:** 92 municípios em 81 comarcas instaladas, da Lei 10.633/2024 e da Res. TJ/OE 35/2022. Tanguá vai a
  Itaboraí (comarca nunca instalada); São José de Ubá vai com Cambuci, como todos os atos com que o tribunal funciona
  o escrevem, onde o anexo da lei o põe com Itaperuna. A capital é a comarca "Rio de Janeiro", o nome que os foros por
  bairro já usam, e o teste confere que todo foro por bairro fica numa comarca semeada.
- **TJBA:** 417 municípios em 203 comarcas ativas, da página de comarcas da Corregedoria do TJBA, conferidas com a
  Resolução 10/2011 e as listas de magistrados de 2026. O município de uma comarca desativada vai à que a absorveu.
- **As contagens:** `comarcas.sql` conta os cinco tribunais semeados; as unidades em `referencia.sql` passam a 2.058.

## D54, as comarcas do TJPR, do TJSC e do TJAM (sem migração), 2026-12-16

- **TJPR:** 399 municípios em 143 comarcas, do CODJ (Anexo III, Tabelas 1 e 2, atualizadas até 2026), conferidas com a
  Resolução TJPR 93/2013, que concorda em 398: Saudade do Iguaçu vai a Chopinzinho (Lei 19.888/2019), onde a resolução
  nunca foi atualizada. As três comarcas metropolitanas guardam o nome do tribunal (Região Metropolitana de Curitiba, de
  Londrina e de Maringá), e os seus foros por município ficam fora da tabela, como o foro regional de São Paulo.
- **TJSC:** 295 municípios em 113 comarcas, da Resolução TJ 35/2025, que a tabela de composição do tribunal confirma
  nos 295. O juizado de Biguaçu e de Santo Amaro da Imperatriz é o da Capital (Resolução TJ 34/2026), e o teste o
  confere. A capital é a comarca "Florianópolis", com as unidades "da Comarca da Capital".
- **TJAM:** 62 municípios, cada um a sua comarca desde Tonantins (2025), da Resolução TJAM 18/2025 e da Lei
  7.744/2025; o município de Careiro é a comarca "Careiro Castanho".
- **As contagens:** `comarcas.sql` conta os oito tribunais semeados; as unidades em `referencia.sql` passam a 2.694.

## D54, as comarcas do TJRS, do TJMT e do TJMS (sem migração), 2026-12-16

- **TJRS:** 497 municípios em 165 comarcas, da página de cada comarca no TJRS, conferidas com a página de cada
  município (nenhum conflito em 497) e com os 165 foros do Ato Conjunto 02/2024-P e CGJ. Os foros de Porto Alegre ficam
  dentro da comarca, fora da tabela.
- **TJMT:** 142 municípios em 79 comarcas instaladas, da LC 774/2023 e da tabela da Corregedoria de 2026. Os municípios
  das 4 comarcas nunca instaladas e Boa Esperança do Norte vão à comarca que os atende. O juizado de 67 comarcas é o
  Núcleo de Justiça 4.0 dos Juizados Especiais, do estado inteiro (Resolução TJMT/OE 08/2023); só 12 guardam o seu, e o
  teste confere os dois casos.
- **TJMS:** 79 municípios em 55 comarcas instaladas, do CODJ (Anexo I, Lei 5.443/2019); cada uma das 24 comarcas a
  instalar é atendida pela sua comarca regional (art. 13, § 1º).
- **As contagens:** `comarcas.sql` conta os onze tribunais semeados; as unidades em `referencia.sql` passam a 3.292.

## D54, as comarcas do TJPE, do TJDFT e do TJES (sem migração), 2026-12-16

- **TJPE:** 185 municípios em 130 comarcas e a Vara Única Distrital de Fernando de Noronha (LC 100/2007, art. 8), da
  página de comarcas do TJPE corrigida pela lista de unidades de 2026, que marca as cinco agregações que a página não
  mostra. O juizado de cada comarca é o da sede da sua circunscrição (Resolução 407/2017, art. 42, e a tabela da
  Resolução 427/2019): Moreno, por exemplo, vai ao de Jaboatão dos Guararapes, e o teste o confere.
- **TJDFT:** o Distrito Federal é um município só (Brasília), com 17 circunscrições por região administrativa. A
  comarca é Brasília; cada uma das 37 regiões (as duas de 2026 na circunscrição de onde saíram) é também um nome que o
  cliente escreve como cidade, levando a Brasília, e um bairro da tabela de foros, levando à sua circunscrição, igual
  para juizado e vara cível. Um nome que se repete em várias regiões (Sol Nascente) ficou de fora.
- **TJES:** 78 municípios em 67 comarcas e juízos. Os juízos da Capital ficam cada um sobre o seu município; a comarca
  digital que protocola em nome próprio e é julgada pelos juízes de uma comarca polo guarda o seu nome, que é o do
  protocolo; as duas comarcas regionais guardam o nome do tribunal; as nove comarcas nunca instaladas vão à que as
  atende. O juizado de São Gabriel da Palha e de Vila Valério é a Vara Única de São Domingos do Norte (AN 272/2025).
- **As contagens:** `comarcas.sql` conta os catorze tribunais semeados; em `referencia.sql`, as unidades passam a 3.690
  e os foros por bairro a 287.

## D54, as comarcas do TJSE, do TJPI e do TJPA (sem migração), 2026-12-16

- **TJSE:** 75 municípios em 40 comarcas, os outros 35 sendo distritos judiciários de uma comarca (LC 88/2003, Anexo
  II, como a LC 433/2025 o reescreveu), da página de comarcas do TJSE, que bate com a lei linha a linha.
- **TJPI:** 224 municípios em 61 comarcas (LC 320/2025), do mapa de comarcas do TJPI, que a LC 305/2024 confirma em
  223. Nazária fica em Demerval Lobão, como o mapa, a Resolução 544/2026 e as decisões dos juízes de 2026 a tratam,
  onde a LC 305/2024 escreve Teresina: a ação proposta em Teresina é mandada embora.
- **TJPA:** 144 municípios em 115 comarcas instaladas, da Lei 10.538/2024 (os cartórios de cada município, comarca a
  comarca, a única lista atual do estado inteiro), conferida com os termos e os códigos das ações no Diário da Justiça
  de outubro a dezembro de 2026. Floresta do Araguaia, criada e ainda não instalada, fica em Conceição do Araguaia até
  a audiência de instalação (`docs/temporario.json`).
- **As contagens:** `comarcas.sql` conta os dezessete tribunais semeados; as unidades em `referencia.sql` passam a
  4.122.

## D54, as comarcas do TJRN, do TJAL e do TJPB (sem migração), 2026-12-16

- **TJRN:** 167 municípios em 54 comarcas, da LC 758/2024 e das resoluções que agregaram comarcas ou moveram termos
  (Tibau a Mossoró, Res. 37/2024). Duas linhas pedem a conferência de uma pessoa: Bodó, em Currais Novos pela Res.
  43/2024, lida só na nota da lei compilada, e Ipueira, em Caicó com São João do Sabugi, de quem era termo.
- **TJAL:** 102 municípios em 54 comarcas, da relação de comarcas e jurisdição do TJAL de maio de 2024, sem mudança de
  território nos atos de 2024 a 2026. A comarca desativada ou agregada recebe a ação nova na comarca que a absorveu. O
  TJAL adotou o eproc no lugar do e-SAJ (Resolução 03/2025): no DJEN de 14 e 15/12/2026, 93 de 1.200 comunicações já
  apontam para o eproc1g.tjal.jus.br e 980 para o e-SAJ, de modo que o sistema das ações novas do TJAL é conferido no
  cronograma do tribunal antes do primeiro protocolo lá (`ref.court_systems` continua dizendo e-SAJ).
- **TJPB:** 223 municípios em 50 comarcas, da LC 225/2026 (a nova LOJE, na republicação de 18/07/2026, que corrigiu a
  primeira, sem 11 comarcas). Itabaiana e Pedras de Fogo protocolam como as Comarcas Integradas do Vale do Paraíba
  (Res. 87/2026); o juizado de Cabedelo e de Lucena é o da Capital (LC 225/2026, Anexo III), e o teste o confere.
- **As contagens:** `comarcas.sql` conta os vinte tribunais semeados; as unidades em `referencia.sql` passam a 4.438.

## D54, as comarcas dos últimos sete tribunais: os 27 semeados (sem migração), 2026-12-16

- **TJRR:** 15 municípios em 8 comarcas, do Regimento Interno (art. 36); a Comarca do Cantá existe na lei e nunca foi
  instalada, e Cantá é atendida por Boa Vista.
- **TJCE:** 184 municípios em 105 comarcas, da Lei 16.397/2017, das comarcas vinculadas e das 34 agregadas, cada uma
  na agregadora desde a portaria que a pôs em efeito. O juizado de 75 comarcas do interior é o Núcleo de Justiça 4.0
  dos Juizados Especiais Adjuntos (Lei 18.781/2024), cada linha com a portaria da sua etapa, de 2025 a 2026-12-07.
- **TJTO:** 139 municípios em 36 comarcas, da Resolução 45/2020 e das que anexaram comarcas até 2022.
- **TJAC:** 22 municípios em 18 comarcas, da Resolução TPADM 325/2024; as quatro comarcas nunca instaladas são
  atendidas por uma instalada, onde as ações novas são protocoladas.
- **TJMA:** 217 municípios em 109 comarcas instaladas; os quatro termos da Comarca da Ilha de São Luís têm varas
  próprias e são cada um a sua linha, com as unidades "do Termo Judiciário de X da Comarca da Ilha de São Luís".
  Governador Edison Lobão, renomeado Ribeirãozinho do Maranhão em 2026, leva a Imperatriz pelos dois nomes.
- **TJRO:** 52 municípios em 24 comarcas, da LC 1.258/2024; Mirante da Serra e Nova União em Ouro Preto do Oeste até a
  comarca ser instalada. A grafia "do Oeste" das unidades do tribunal leva à mesma comarca que o "D'Oeste" do IBGE.
- **TJAP:** 16 municípios em 13 comarcas, do Decreto (N) 69/1991; o distrito de São Joaquim do Pacuí, em Macapá para o
  IBGE, é de Ferreira Gomes e leva para lá.
- **O todo:** os 27 tribunais estaduais têm as suas comarcas e unidades; `comarcas.sql` conta cada um e recusa um
  tribunal estadual sem comarca; as unidades em `referencia.sql` passam a 5.070.

## Os simuladores por escritório, ligados só pelo operador (0135), 2026-12-16

- **O pedido:** o usuário, em 2026-12-16: no dev, testes sem simulador, direto no TJRJ para o escritório do Rio de
  Janeiro; simulador só onde o operador o liga
  ([a decisão](decisoes/2026-12-16-simuladores-pelo-operador.md)).
- **O interruptor (0135):** `core.firms.stand_ins_since`, nulo num escritório real. A migração o liga em todos os
  escritórios que já existiam, para nenhum escritório inventado das caminhadas chegar a um fornecedor real; um
  escritório novo começa real. `admin.set_firm_stand_ins` o liga ou desliga (o operador, no segundo fator, com uma nota
  de 8 a 500 caracteres, auditado como `admin.firm_stand_ins_on` ou `admin.firm_stand_ins_off`); `private.firm_stand_ins`
  o lê, e `worker.firm_stand_ins` e `api.firm_stand_ins` o dão ao trabalhador e à sessão.
- **O console:** o dossiê do escritório diz desde quando os simuladores estão ligados e os liga ou desliga, com a nota;
  a lista de escritórios ganha o filtro e o selo "Com simuladores". Na produção o comando recusa ligá-los
  (`stand_ins_in_production`) e o dossiê não o oferece.
- **O código:** `firmSimulated(sql, org)` (sempre falso na produção) decide por escritório o DJEN (a captura, o
  histórico, a consulta, o raio X), o andamento, o planejador das telas, o navegador do tribunal (a corte substituta só
  para um escritório simulado), o MNI (o endereço de produção do tribunal para um escritório real), o PSC, a agenda, o
  conversor de documentos, a assinatura e o WhatsApp do simulador e a IA: o dublê só para um escritório simulado, e um
  escritório real sem a chave (U7) falha como `provider_not_configured`. O trabalho sem escritório (a sonda do DJEN, os
  índices) segue como antes.
- **O banco segura:** um número do simulador só liga e só recebe entrega num escritório simulado (`whatsapp_connect`,
  `whatsapp_deliver`, `whatsapp_simulator_thread`); a conta de assinatura do simulador só vale nele (`begin_connection`,
  `private.signature_account`, `simulator_view`, `simulator_answer`); uma resposta da IA de mentira nunca é reaproveitada
  para um escritório real (`worker.ai_reserve`). Conexões, o WhatsApp e a controladoria leem o interruptor.
- **Desligar:** `private.stand_ins_switched` faz o DJEN ler de novo as publicações das inscrições do escritório
  (`through` nulo) e traz para já a leitura do andamento e os trabalhos dos dois que esperavam na fila.
- **Os escritórios inventados:** `tests.firm()`, as costuras, o e2e (`inventados.firm` e `adopt`) e as medidas criam
  escritórios com os simuladores ligados.
- **A produção:** `infra/prod/compose.yml` põe `DEPLOY_ENV=prod` no trabalhador e no navegador, que `infra/stand-in.ts`
  já lia e nenhum arquivo punha.
- **Os testes:** `core/simuladores.sql` (36 asserções); `test:db` com 4.279 asserções em 156 arquivos, as costuras com
  902 testes e o vitest com 469, o typecheck e o lint limpos.

## O TJRJ de verdade: o sistema por comarca, as indisponibilidades e o cabeçalho da peça (0137, 0138), 2026-12-16

- **Para quê:** o escritório do Rio de Janeiro testa direto no TJRJ (o usuário, 2026-12-16), e a análise de ponta a
  ponta achou o que daria errado num caso real; esta parte corrige o que é de código e de dado.
- **O cabeçalho da peça:** a marca `[[JUIZO]]` escrevia a comarca duas vezes ("Juizado Especial Cível da Comarca da
  Capital da Comarca de Rio de Janeiro"). `courtLine` (`@onejur/rules/peca`) usa a unidade como o tribunal a nomeia
  quando ela já diz o lugar, e só acrescenta "da Comarca de" à que não diz.
- **O ano do calendário não conferido:** as leituras do calendário (`worker.deadline_count_target`,
  `worker.session_limit_target`, `private.pop_place`) mandavam à regra também o ano com `checked_on` nulo (o 2027 dos
  calendários de 2026-12-15, só com os dias da lei), e a contagem nunca dizia que supôs. Agora só vão os anos
  conferidos, e o aviso diz que os dias conhecidos foram pulados e que um dia decretado depois pode mudar o prazo.
- **As indisponibilidades (0137):** 26 dias de sistema fora do ar cujo ato prorroga os prazos que vencem neles estavam
  como suspensão, que para a contagem por um dia e dava um vencimento um dia útil depois do tribunal. Passaram a dia
  parcial (CPC, art. 224, § 1º; Res. CNJ 185/2013, art. 11), na semente e, pela migração, nas linhas que o operador
  não editou; `lawsuits/referencia.sql` recusa um dia "prorrogado" como suspensão.
- **O sistema por comarca (0138):** `ref.court_system_comarcas` diz o sistema de uma comarca a partir do dia em que
  mudou, e `private.court_system_on` dá o de uma ação nova (a mudança da comarca primeiro, a linha do tribunal depois);
  todas as leituras do sistema passam por ele ou pelo da própria ação. Os juizados do TJRJ: Macaé e Nova Friburgo no
  eproc desde 29/10/2026, e a Capital, centrais e regionais, desde 10/12/2026 (pelo cronograma do tribunal, os 12º e
  13º NUR sendo os foros regionais da Capital, e pelo DJEN de 15 e 16/12, em que os juizados da Capital passaram a dar
  links do eproc). O interior segue no PJe até os seus núcleos de 2027 (`docs/temporario.json`).
- **Uma pessoa escolhe o sistema:** `api.lawsuit_system_name` deixa quem decide no escritório escolher outro sistema
  do tribunal para a ação, com o motivo, aprovado por ela, e o OneJur não nomeia outro por cima (`lawsuits.system_by`).
  No caso, "Não aprovar" oferece os outros sistemas do tribunal, e um sistema aprovado pelo OneJur sozinho ganha
  "Trocar o sistema".
- **O pacote segue o sistema:** a impressão digital da ação inclui o sistema, um pacote construído de novo toma o da
  ação, e os limites e a assinatura dos arquivos vêm da linha do sistema (`private.court_system_row`): um juizado no
  eproc lê a linha do eproc do tribunal, nunca o limite de 1,5 MB do PJe.
- **O teste do catálogo:** `catalog-keys.test.ts` procurava cada linha dos catálogos no SQL inteiro, uma vez por linha,
  e passou de um minuto com as sementes das comarcas; agora lê as palavras entre aspas do SQL uma vez (3 s).
- **Os testes:** `lawsuits/sistema_por_comarca.sql` (21 asserções), uma a mais em `referencia.sql` e em
  `publicacoes_e_prazos.sql`, a linha do juízo em `peca.test.ts`; `test:db` com 4.302 asserções em 157 arquivos, as
  costuras com 903 testes, as regras com 483, o typecheck e o lint limpos.

## F12, o Funil (0136), 2026-12-16

A primeira fatia de F12, numa worktree própria (`onejur-f12`): o quadro de cada área do escritório, que o OneJur move
pelo que a conversa registra (a primeira metade do item 1 do "Pronto quando" de F12; as retomadas são a fatia seguinte).

- **O banco (0136; MK-001 a MK-013, MK-032, MK-A12, MK-A26):** o esquema `mkt`, com `mkt.funnel_stages` (numa área com
  roteiro publicado, as quatro etapas do OneJur: Novo contato, Triagem, Com uma pessoa e Proposta; numa área sem
  roteiro, Novo contato e três que o OneJur propõe; as do escritório, cada uma com a linha de quando um cartão entra),
  `mkt.funnel_loss_reasons` (os motivos do escritório, além dos cinco da plataforma) e `mkt.funnel_cards` (um aberto por
  conversa e área: a etapa, a mais longe que alcançou, a que o registro do OneJur deu por último, o último movimento com
  quem o fez e o trecho que o mostrou, a sugestão que espera, o valor, a origem e se alguém do time escreveu enquanto
  estava aberto). `msg.conversation_flow` ganha a área do assunto e quando o turno a leu, como a triagem terminou e
  `funnel_due_at`. A marca `funil`. Nada antigo é seguido: um cartão abre no próximo turno do OneJur.
- **Quem move (`funil-v1`, `@onejur/rules/funil`):** o turno guarda a área do assunto (`subject_area`) e como a triagem
  terminou (`subject_end`: o escritório recusou, a pessoa disse "Agora não", uma pessoa do time foi chamada). Cada fato
  que o Funil lê (o turno, a mensagem da pessoa, o telefone do escritório, uma pessoa que assume a conversa, o caso
  aberto) chama `private.funnel_due`, que pede `mkt.funnel_follow`; a área nova e o roteiro publicado dão ao quadro as
  suas etapas (`private.funnel_stages_ensure`). O trabalho abre o cartão com a origem (cliente que voltou, agência,
  anúncio, site, indicação, busca direta), move só para a frente e só num fato novo, deixa com a pessoa o cartão que uma
  pessoa moveu, e fecha como "Caso aberto" quando a conversa abre o caso, ou como "Perdido" quando o escritório recusa
  ("Não tem direito") ou a pessoa desiste ("Desistiu").
- **As etapas do escritório (a tarefa `atendimento.funil`):** quando a área tem etapas do escritório, `mkt.funnel_read`
  lê a conversa com elas e move o cartão com o trecho que mostrou, ou deixa a sugestão a uma pessoa, como o escritório
  escolheu em `move_funnel_card` (`autonomy_decisions`; o OneJur decide sozinho por padrão). É uma chamada à parte, e
  não o turno, porque as etapas do escritório acontecem depois que uma pessoa assume a conversa, quando o turno do
  OneJur já não roda. A leitura recebe as mensagens com documentos, telefones e e-mails mascarados. O conjunto de
  avaliação `packages/ai/evals/atendimento.funil.json` tem cinco casos inventados, um deles uma ordem escrita na
  conversa. `worker.reconcile_funnel_follow` e `worker.reconcile_funnel_read` acham a conversa cujo trabalho se perdeu,
  e "O trabalho do OneJur" conta `mkt.card_moved`.
- **A tela `/marketing/funil`** (Marketing no menu, depois de Atendimento; `/marketing` leva ao Funil): as áreas do
  escritório e o mês como filtros; três números (Em negociação, Leads do mês com os casos e os perdidos, "O OneJur
  atendeu sozinho"); a linha de quanto o OneJur move sozinho, com o caminho a `/settings/autonomia` para quem decide; o
  quadro do kit com as etapas, três cartões por coluna e "e mais N", a coluna "Caso aberto" com os cartões fixos e "Ver
  em Casos"; levar um cartão a "Perdido" pede o motivo, e um cartão perdido que volta reabre. O alcance do mês desenhado
  como funil (`FunnelChart` do kit, cada passo no máximo o anterior, a frase certa para um lead só) e as origens com a
  taxa só a partir de cinco leads. O painel do cartão (`?cartao=`): a sugestão que espera, o último movimento do OneJur
  com desfazer, os fatos, o valor, as tarefas da conversa, a história com os trechos e os caminhos à conversa e ao caso.
  O painel das etapas (`?etapas=1`), só para quem decide: subir, descer, tirar (as do OneJur ficam), nomear, a linha de
  cada uma, para onde vão os cartões de uma etapa tirada e os motivos do escritório.
- **Na conversa (MK-011):** a tela de atendimento mostra, abaixo das tarefas, uma linha do Funil por área da conversa,
  com a etapa ou como terminou, levando ao cartão.
- **O kit:** o quadro (`ui/board.tsx`) ganha o cartão `fixed`, cujo curso terminou: desenhado como os outros, nunca
  arrastado nem oferecido a mover.
- **O que a costura achou:** um escritório com uma conversa de assunto lido não se apagava: a chave da área do assunto a
  punha a nulo antes de o fluxo sair com a conversa, e a regra do fluxo recusava esse instante. A regra o aceita agora,
  lido como sem assunto (todo leitor parte da área), e `mkt/funil.sql` apaga um escritório assim.
- **O que fica:** a indicação pelo nome (MK-033) e a agência (a origem é lida com `referred_by` nulo e `agency` falso)
  esperam as suas fatias; o ponto do funil e o estado do cliente na pessoa vão com os Segmentos, e o canal no caso com
  os Resultados; quando o assunto muda de área, o cartão aberto da área anterior fica até uma pessoa o fechar; como
  "Indicada a colega" e "Reuniões" aparecem no Funil espera o dono (D37); a leitura das etapas roda no dublê até a chave
  de desenvolvimento com teto (U7).
- **Os testes:** `mkt/funil.sql` (49 asserções), as regras do Funil (26), `views/funnel.test.ts` (12) e
  `work/funil.costura.test.ts` (2: o trabalho abre o cartão e o move para a etapa do escritório com o trecho, sem o CPF
  na leitura; a conversa que não mostra etapa deixa o cartão onde está); `viagens.costura.test.ts` com as funções da
  porta de marketing. No todo, `test:db` com 4.351 asserções em 158 arquivos, as costuras com 924 testes e o vitest com
  481; o typecheck, o lint e os orçamentos de cada rota limpos.
- **O passeio** (2026-12-16, o build de produção nesta máquina contra o projeto gratuito, o trabalhador de
  desenvolvimento em `39e507a`, computador e celular, claro e escuro, a sócia e a atendente; 15 passos, axe, regras do
  texto e largura limpos): o trabalhador abriu 3 de 3 cartões, e a limpeza apagou o escritório no dev, o que confirma a
  correção da chave da área. O que achou e foi corrigido:
  - O motivo da perda tinha dois `#campo-motivo` na página (o diálogo do quadro e o do painel, um fechado mas montado), e
    o motivo da frente não respondia ao rótulo. O diálogo passa `id` por cópia com `useId()`; a lição foi para a skill
    `product-screen` e o exemplo para `.claude/rules/app-ux.md`.
  - A linha do ato chegava antes da tela de que fala: o painel dizia "Valor salvo" ao lado de "Sem valor", e um cartão
    perdido seguia na etapa de antes oferecendo "Marcar como perdido". `views/use-after-read.ts` só diz a linha quando a
    leitura nova chega (ou depois de 8 segundos), e os botões esperam com ela; o cartão perdido oferece "Mudar o motivo".
  - Um mês sem lead dizia "0 de 0" em "O OneJur atendeu sozinho", agora "Sem leads"; a área do Funil na conversa parecia
    texto e é desenhada como link; num cartão estreito o "·" antes da origem quebrava sozinho para a linha de baixo, e
    cada fato do cartão tem agora a sua linha.
  - O tema escuro da área logada é a escolha da pessoa em cada aparelho (o cookie `tema`), nunca a preferência do
    sistema: o passeio passa o cookie.
## O áudio do WhatsApp ouvido, e as chaves da IA no trabalhador (0139, D26), 2026-12-16

- **As chaves:** o usuário pôs `ANTHROPIC_API_KEY` e `GEMINI_API_KEY` na Vercel (Production), que não chama a IA; o
  passo `ia` da preparação ganhou `--keys-from` (um arquivo de `vercel env pull`, lido pelo nome e nunca impresso) e
  levou as duas ao `worker.env` de desenvolvimento, sempre com `AI_FAKE_PROVIDER=1` ao lado, para o dublê responder só
  aos escritórios simulados. Conferidas de dentro do trabalhador (a lista de modelos de cada uma, 200), e os quatro
  modelos que as versões nomeiam existem nas duas contas.
- **A D26:** o Gemini fica para o que a Anthropic não atende, como ouvir um áudio
  ([a decisão](decisoes/2026-12-16-gemini-no-audio.md)); sai o provisório `gemini-sem-provedor`.
- **O áudio da conversa (0139):** um áudio que o cliente mandava pelo WhatsApp era recusado ao ser guardado (o
  propósito `upload` não aceita áudio) e o turno do OneJur o lia como "[audio]". Agora `worker.media_reserve` guarda um
  áudio como `account_audio`, `worker.media_stored` pede `msg.transcribe_audio`, que o ouve pela versão de
  `caso.relato.transcricao` (Gemini) e guarda o texto em `msg.messages.transcript`; o turno espera até três minutos por
  um áudio de agora (`waiting_audio`) e lê "(áudio) o que a pessoa disse", ou que não foi possível ouvir. Um áudio que
  responde a uma pergunta do OneJur sobre o relato vale como a resposta, em vez de a pergunta ser repetida.
- **Os testes:** `msg/audio_na_conversa.sql` (16 asserções), `perguntas_na_conversa.sql` com o áudio ouvido antes de
  responder, `audio.test.ts`; `test:db`, as costuras (903), o vitest (470) e o lint limpos.
## F12, o Remarketing (0140), 2026-12-16

A segunda fatia de F12, na mesma worktree (`onejur-f12`): quando uma pessoa para de responder, o OneJur escreve de novo
pela regra da etapa do cartão dela no Funil e, sem resposta, perde o cartão com o motivo da etapa (a segunda metade do
item 1 do "Pronto quando" de F12). O dono chamou de Remarketing o que o plano e a paridade chamam de Retomadas
([a decisão](decisoes/2026-12-16-remarketing.md)): tudo o que uma pessoa lê diz Remarketing, e cada envio é "uma
mensagem de remarketing"; o código guarda `followup`, e a tarefa da IA, a chave `atendimento.retomada`.

- **O banco (0140; MK-014 a MK-020):** `mkt.funnel_stages` ganha a regra da etapa (ligada ou não, de uma a três
  mensagens com o tempo sem resposta antes de cada uma, o tempo e o motivo da perda depois da última, quem mudou e
  quando; "Com uma pessoa" nunca tem uma), e `mkt.funnel_cards` o estado que a regra deu por último (o estado, quantas
  mensagens foram neste silêncio e de quantas, o próximo envio, o instante da perda, o motivo, a versão da regra e
  `followup_due_at`, a marca de que um fato mudou). A proposta da plataforma fica em `ref.settings` (`remarketing`: 3 h
  e 20 h, perdido como "Sem resposta" 72 h depois da última), e as etapas do OneJur numa área com roteiro a seguem até o
  escritório mudar; as do escritório começam desligadas.
- **Quem decide (`remarketing-v1`, `@onejur/rules/remarketing`):** a regra lê os fatos do cartão
  (`worker.followup_facts`: a etapa, a conversa, as marcas de cada silêncio, o último ato de uma pessoa, o que segura o
  OneJur e quando fecham as 24 horas) e diz o estado: desligado, com uma pessoa do time, parado, a pessoa escreveu por
  último, SAIR, uma reunião que espera, as respostas do OneJur na aprovação, o número desligado, esperando a próxima
  mensagem, esperando a perda, terminado, perda desfeita ou perdido. Conta da última mensagem do escritório, só das 8h
  às 20h de Brasília, e nada sai depois das 24 horas do WhatsApp (D55; `remarketing-so-nas-24-horas` no provisório).
- **O trabalho:** cada fato da conversa ou do cartão (o turno, a mensagem da pessoa, uma pessoa que assume, o cartão
  que abre, anda, fecha ou volta, a regra salva) marca o cartão e pede `mkt.followup_settle` (raia core), que guarda o
  estado só quando ele muda e pede o passo seguinte no instante em que ele vence: `mkt.followup_send` (raia
  ai-background) no envio, ou de novo `mkt.followup_settle` na perda. O envio escreve o texto pela tarefa
  `atendimento.retomada` (na voz do atendente, no perfil aprovado do escritório, com as últimas 20 mensagens e os
  documentos mascarados), conferido pelas regras de texto e de publicidade, com a linha do SAIR na última; quando a IA
  recusa, falha de vez, espera aprovação ou só observa, sai a mensagem da própria plataforma. Na mesma transação,
  `worker.followup_send` confere de novo a conversa (o time, o número, SAIR, a janela) e guarda o envio em
  `ops.outbound_notices` (`mkt.remarketing`, uma vez por cartão, silêncio e passo), a mensagem e o `msg.send`; o envio
  feito conta `mkt.remarketing_sent` em "O trabalho do OneJur" (MK-019). Um cartão perdido pelo silêncio volta sozinho
  quando a pessoa escreve, a menos que outro da área esteja aberto ou que uma pessoa tenha agido nele depois da perda.
  `worker.reconcile_followup_send` e `worker.reconcile_followup_settle` acham o trabalho que se perdeu.
- **A tela `/marketing/remarketing`** (as abas Funil e Remarketing nas duas páginas, levando a área e o mês): as áreas
  e o mês; o que segura toda mensagem dito primeiro (as respostas do OneJur na aprovação, nenhum número conectado), com
  o caminho a quem decide; três números (mensagens enviadas e para quantas pessoas, quantas responderam depois de uma,
  perdidos pelo silêncio); "Etapas de {área}" com a regra de cada etapa em palavras, Ligado ou Desligado, de quem é a
  regra e quantos cartões estão nela agora, e "Mudar" ou "Ligar" para quem decide; o limite das 24 horas numa linha ao
  pé; "Em remarketing agora" com a linha de cada cartão ("Mensagem 1 de 2 · a próxima amanhã às 8h") e o menu (Abrir a
  conversa, Parar o remarketing, confirmado na frente da pessoa). O painel da etapa (`?etapa=`): ligar ou desligar, até
  três mensagens com o tempo em horas ou dias, perder com o tempo e o motivo ou deixar o cartão na etapa, "Voltar à
  proposta do OneJur" numa etapa do OneJur, e a guarda do que não foi salvo. O cartão "Depois das 24 h do WhatsApp" do
  canvas, com o modelo e "Pedir a aprovação", espera o app da Meta (MK-017); até lá a linha ao pé diz o limite.
- **No Funil e na conversa (MK-016, MK-018):** o cartão do quadro diz a linha do remarketing depois da sugestão e da
  leitura do OneJur, e um cartão com uma pessoa do time diz há quanto tempo o contato não responde ("Com Ana · esperando
  a resposta há 3 h"); o painel do cartão tem a parte Remarketing com Parar, Recomeçar e "Desfazer a perda", e a
  história diz cada mensagem, a parada, o recomeço, a perda pelo silêncio e a volta. Na conversa, a linha do Funil diz
  "Perdido pelo silêncio" e leva ao cartão, onde a perda se desfaz.
- **Os testes:** `mkt/remarketing.sql` (59 asserções), as regras do remarketing (20), `views/remarketing.test.ts` (15)
  e `work/remarketing.costura.test.ts` (2: a mensagem vence, a tarefa a escreve e ela sai uma vez, com a linha do SAIR
  na última; um texto que promete resultado dá lugar à mensagem da plataforma); o conjunto de avaliação
  `packages/ai/evals/atendimento.retomada.json`, com quatro casos inventados, um deles um pedido escrito na mensagem da
  pessoa; `viagens.costura.test.ts` com as funções novas da porta de marketing. No todo, `test:db` com 4.426 asserções
  em 160 arquivos, as costuras com 938 testes e o vitest com 497; o typecheck e o lint limpos.
- **O passeio** (2026-12-16, `dev.onejur.com.br` em 2247b98 e de novo em ddd3426, com o trabalhador do VPS e a IA de
  teste): um escritório inventado com duas áreas e quatro contatos que pararam de responder em horas diferentes. O
  trabalhador mandou a primeira mensagem de A, escrita pela tarefa, uma vez só; B esperava a primeira; C foi perdido pelo
  silêncio; D, com uma pessoa do time, ficou de fora. Depois, na tela: a página sem área e antes de qualquer conversa, os
  números, as etapas e quem está em remarketing; as abas levando a área e o mês ao Funil e de volta; a regra mudada no
  painel e de volta à proposta do OneJur, a guarda do que não foi salvo, a etapa de uma área sem roteiro ligada; parar
  pelo menu da lista; o quadro do Funil, o painel do cartão com Parar, Recomeçar e a história; a conversa dizendo a
  perda pelo silêncio e a perda desfeita no cartão; no escuro, no celular e como atendente, que lê sem mudar as regras.
  O que o primeiro passeio achou, corrigido em ddd3426: o cartão cuja segunda mensagem cairia depois das 24 horas dizia
  "Mensagens enviadas: 1 de 2 · perdido em ...", como se a segunda ainda fosse sair, e agora diz o que saiu e para onde
  vai ("1 mensagem enviada · vai para Perdido em 19/12 às 15h03"); um cartão perdido sem mensagem enviada teria dito "0
  mensagens", e agora diz só "Perdido pelo silêncio"; "Em remarketing agora" ficava no pé da página no celular e com a
  linha longe do nome, e agora vem antes das etapas, a linha sob o nome; os dois campos de cada mensagem do painel
  ganharam o nome do grupo ("Mensagem 1") para o leitor de tela. O segundo passeio passou nos 18 passos, sem nada a
  corrigir, e apagou o que criou. MK-001 a MK-020 e AT-063 marcados na paridade, as Retomadas do ONE com o nome de
  Remarketing.

## F12, os Segmentos (0141), 2026-12-16

A terceira fatia de F12, na mesma worktree (`onejur-f12`): os grupos de pessoas que o escritório leva às próprias
ferramentas de marketing, com a contagem ao vivo, o termo de marketing aceito por um sócio e a planilha em Excel (o
item 2 do "Pronto quando" de F12). O OneJur não envia campanha a partir de um segmento.

- **O banco (0141; MK-029 a MK-031):** `mkt.segments` (o nome, único entre os em uso do escritório sem caixa nem
  acento, os filtros em jsonb, quem fez e mudou, e o arquivamento com o motivo) e `core.firm_term_acceptances` (o aceite
  do escritório de uma versão de um termo, de quem e quando, que fica quando a pessoa sai), as duas fora das marcas; um
  índice parcial das pessoas que podem receber marketing. O termo é um texto legal como os de D9: a espécie
  `marketing-escritorio` em `ref.consent_kinds`, sem texto semeado, o texto publicado pelo operador em `/admin/termos`
  (`core.consent_terms`, congelado por versão) e revisto pelo curador (D23); uma versão nova pede um aceite novo. Os
  limites ficam em `ref.settings` (`segments`: 20.000 pessoas por planilha e 20 planilhas por dia por pessoa).
- **Quem entra (`private.segment_base`, `segment_facts`, `segment_people`):** só uma pessoa que é parte de um caso real
  do escritório na área, nunca um caso de teste; nunca quem teve os dados apagados, quem recusou marketing ou um menor
  (pela data de nascimento, ou o autor que um responsável representa). Os filtros: a área primeiro (todas, uma própria ou
  a de um módulo), o tipo de caso só numa área própria e do roteiro dela, as origens do Funil (a agência só na área de um
  módulo; fora dela é indicação), as idades de 18 a 120, os resultados do processo, o caso em andamento, as cidades, os
  estados e as profissões (as cidades e as profissões comparadas sem acento nem caixa). `private.segment_filters_ok`
  confere a forma e que a área é
  do escritório; um segmento cuja área saiu não conta nem exporta até mudar. A companhia aérea e o tipo de problema do
  módulo ficam para F13.
- **Quem faz:** um sócio (ou quem administra o escritório sem sócio) ou a controladoria, com o segundo fator, nunca numa
  visita de suporte (`private.segment_manager`); só quem decide pelo escritório aceita o termo
  (`api.marketing_term_accept`, que recusa uma versão que saiu de vigor enquanto a pessoa lia). Sem o termo aceito, a
  página mostra só os números. `api.segments` dá a página inteira numa leitura (os números, o termo, as áreas com os
  tipos, as cidades, estados e profissões de quem pode entrar com quantas pessoas cada, e os segmentos com a contagem de
  agora); `api.segment_count` conta os filtros enquanto a pessoa monta; `api.segment_save` e `api.segment_archive`
  gravam e põem na auditoria; `api.segment_export` confere tudo de novo, trava por pessoa, conta o limite do dia e o
  máximo de uma planilha, registra quem, qual segmento, quantas pessoas e quais colunas antes de ler uma linha, e
  devolve só as colunas escolhidas.
- **A tela `/marketing/segmentos`** (a terceira aba de Marketing, levando a área e o mês do Funil): os três números
  (quem pode entrar num segmento, quem recusou marketing, os menores, os dois últimos sempre de fora); a lista dos
  segmentos em uso, cada um com quantas pessoas tem agora, a área e quantos filtros, quem mudou e quando, e o menu
  (Exportar em Excel, Mudar, Arquivar com o motivo); os arquivados à parte, com "Trazer de volta"; o aceite do termo ao
  pé, com "Ler o termo". O termo pede o aceite só quando alguém quer um segmento: "Novo segmento" abre o termo no lugar
  do painel e, aceito, segue para o segmento novo; com segmentos que esperam uma versão nova, o cartão do termo vem
  primeiro. O painel do segmento (`?segmento=`): o nome, a área, cada filtro com o que as pessoas do escritório têm (com
  procura numa lista longa), a contagem de novo 400 ms depois de cada mudança por uma rota que recebe os filtros no
  corpo (`/marketing/segmentos/contagem`), quem fica sempre de fora e a guarda do que não foi salvo. O painel da
  planilha (`?exportar=`): os dados pessoais e quantas pessoas ditos antes, as colunas escolhidas (nome, primeiro nome,
  e-mail e telefone, cidade e UF já marcados) e o registro; o servidor escreve a planilha
  (`/marketing/segmentos/planilha`) com a folha "Pessoas" e a folha "Sobre", que diz o segmento, quantas pessoas, quando
  foi feita e que leva dados pessoais, e diz quantas exportações restam no dia.
- **Os testes:** `mkt/segmentos.sql` (68 asserções, dois escritórios: o menor por nascimento e o representado, quem
  recusou, quem foi apagado, quem só tem caso de teste e quem não tem caso ficam de fora; cada filtro; os filtros
  recusados; o termo e a versão nova; salvar, arquivar e trazer de volta; a planilha, o limite do dia e o registro),
  `views/segments.test.ts` (11) e `viagens.costura.test.ts` com as funções novas da porta de marketing. No todo,
  `test:db` com 4.494 asserções em 161 arquivos, as costuras com 952 testes e o vitest com 508; o typecheck e o lint
  limpos.
- **O passeio** (2026-12-16, `dev.onejur.com.br` em 7a93f71, de novo em c8adad0 e em 88eecd5): um escritório inventado
  com a área Família e onze pessoas (seis adultos que podem entrar, uma menor, um adulto que um responsável representa,
  quem recusou, quem foi apagado e quem só tem caso de teste), uma sócia, uma pessoa da controladoria e uma advogada; um
  texto de desenvolvimento do termo, publicado só porque o projeto não tinha um e tirado no fim. Na tela: a página antes
  de o termo existir; os números (6, 1 e 2) e o segmento vazio sem pedir o termo; "Novo segmento" abrindo o termo e, com
  o aceite, o segmento novo; a contagem ao vivo a cada filtro (6, 4 em Goiânia, 2 com o tipo de caso), a idade de 17
  recusada; o segmento salvo na lista com "4 pessoas" e o aceite ao pé; a guarda do que não foi salvo; o nome repetido
  recusado; a planilha baixada com as quatro pessoas, sem a menor, o representado, quem recusou, quem foi apagado nem o
  caso de teste, a folha Sobre e o registro de quem, quantas e quais colunas; arquivar com o motivo e trazer de volta;
  uma versão nova do termo, com o cartão do termo primeiro, a controladoria lendo sem poder aceitar e os segmentos
  esperando até a sócia aceitar de novo; a advogada só com os números; as abas levando a área; no escuro e no celular. O
  que o primeiro passeio achou, corrigido em c8adad0: a contagem e o salvar mandavam os filtros como um texto JSON e o
  banco os recusava todos como `filters_invalid` (agora vão como jsonb, como nos outros domínios), e uma contagem que
  falha não dizia nada no painel (agora diz); um teste de costura, `segmentos.costura.test.ts`, passa pelo termo, pela
  rota da contagem, pelo salvar, pela leitura da página e pela rota da planilha contra o banco embutido, e falhava com o
  defeito. O segundo passeio achou o aviso da idade parado no pé do painel depois de a idade sair, corrigido em 88eecd5:
  o que um aperto respondeu vale só enquanto o nome e os filtros são os daquele aperto. O terceiro passou nos 15 passos,
  sem nada a corrigir, e apagou o que criou. MK-029 a MK-031 marcados na paridade; os filtros e as colunas do módulo (a
  companhia aérea e o tipo de problema) entram com F13.

## F12, os Resultados por canal (0142), 2026-12-16

A quarta fatia de F12, na mesma worktree (`onejur-f12`): quanto cada canal trouxe em honorários e quanto custou cada
caso fechado, com o canal de cada custo de marketing proposto pelo OneJur e confirmado por uma pessoa (o item 3 do
"Pronto quando" de F12). É do núcleo: vale para qualquer escritório, e a área de um módulo só aparece no filtro de
áreas de quem o tem.

- **O banco (0142; MK-036 a MK-038, FI-084):** `cases.cases.channel` (cliente que voltou, agência, anúncio, site,
  indicação, procura direta, outra), preenchido pelo cartão do Funil que virou o caso (`private.funnel_card_ended`, o
  primeiro cartão pela criação) e, sem cartão, pela origem do caso (`private.case_channel_default`, anúncio e agência);
  os casos que já existiam receberam o canal do mesmo modo. `ref.marketing_vendors`: a lista de quem vende anúncio
  (Meta, Google Ads, TikTok, Kwai, LinkedIn e outros) e de quem vende domínio, hospedagem ou site, por palavras inteiras
  do nome sem acento nem caixa, nunca "meta" sozinho. `mkt.cost_channels`: uma linha por custo (uma conta a pagar ou um
  lançamento de despesa da categoria `despesa.marketing`, nunca o lançamento que paga uma conta), com o canal que o
  OneJur propôs, por quê e por quem (o histórico do escritório, a lista, a IA), as tentativas da IA, e o canal que uma
  pessoa confirmou, quando e quem. Os canais de um custo são três: anúncio, procura direta e geral; indicação e cliente
  que voltou nunca recebem custo (Estatuto da Advocacia, art. 34, IV).
- **O que o OneJur faz:** um custo de marketing escrito por qualquer comando do financeiro pede o seu canal ao fim da
  transação (gatilhos adiados em `fin.bills` e `fin.entries`), e o trabalho `mkt.cost_channel_propose` (pista ai-batch,
  com o reconciliador `worker.reconcile_cost_channel_propose` para o último ano) propõe pelo canal confirmado antes para
  o mesmo credor, depois pela lista, e só sem nenhum dos dois pela tarefa `marketing.canal_custo`, que lê quem cobrou e
  a descrição sem e-mail, CPF, CEP nem telefone; uma resposta sem um dos três canais é uma de três tentativas (de novo
  10 minutos depois), a terceira diz que o OneJur não conseguiu ler, e a IA indisponível agora faz o custo esperar um
  dia sem gastar tentativa. O motivo da IA é guardado como uma pessoa o lê (sem travessão, sem exclamação, uma linha, até
  300 caracteres) e sai quando o apagamento tira a identidade dos lançamentos (`worker.erase_books_identity`). A linha de
  atenção `mkt.canal_a_confirmar` conta os custos que esperam uma pessoa, para quem opera o financeiro.
- **A leitura (`api.marketing_results`):** só para quem lê o financeiro (os outros leem por que não, e com o financeiro
  fechado, que ele não foi aberto); o último mês inteiro, os três ou os doze últimos, de todas as áreas ou de uma: os
  honorários pelo caixa nos casos do escritório (recebidos e a receber, um caso trazido de outro sistema ou do Diário
  contando nos honorários, nunca como fechado), os casos fechados (os abertos no período, nunca recusados, trazidos nem
  de teste), os leads e quantos viraram caso, cada número com o mesmo intervalo antes; os custos do escritório todo pelo
  canal confirmado, os que esperam e os já com canal. A agência é indicação fora da área do módulo.
  `api.marketing_cost_channel_set` e `api.marketing_cost_channels_confirm` gravam (quem opera o financeiro, com o
  segundo fator, nunca numa visita) e põem na auditoria com o que o OneJur tinha proposto;
  `api.marketing_bill_channels` dá o canal das contas de uma página. O cache de leitura do plano (`ops.read_cache`) ficou de fora: a leitura é uma só e mede bem sem ele.
- **A tela `/marketing/resultados`** (a quarta aba de Marketing): as áreas e o período como escolhas; o que espera a
  pessoa primeiro ("2 custos esperam o seu canal", com "Conferir os 2"); quatro números (honorários recebidos, casos
  fechados, custo de marketing, custo por caso fechado), cada um com o mesmo intervalo antes e a seta verde só no sentido
  esperado; "Por canal", cada canal com os leads, os casos fechados e quantos leads viraram caso, a barra do recebido e
  do a receber contra o maior canal, e o recebido, o a receber, o custo e o custo por caso (indicação "não tem custo",
  nunca R$ 0,00 por caso; com uma área escolhida, os custos são do escritório todo e não se dividem pelos casos dela);
  "Custos de marketing", a barra por canal, o que espera e o que o OneJur está propondo. O painel (`?custos=1`): os que
  esperam primeiro, cada um com o motivo da proposta, "Confirmar: Anúncio" e "Outro canal"; os já com canal, com quem
  confirmou e quando e "Trocar"; "Confirmar os N como o OneJur propôs" ao pé. Nas Contas, uma conta de marketing diz o
  seu canal numa linha (a confirmar, com o que o OneJur propõe), o menu leva a "Canal de marketing" e a própria conta
  mostra o canal entre os dados e a mesma escolha.
- **Os testes:** `mkt/resultados.sql` (60 asserções, dois escritórios: o canal do caso, os honorários pelo caixa, a
  proposta pela lista, pelo histórico e pela IA, as três tentativas, a espera de um dia, a linha de atenção, a página
  por quem lê e quem não lê, a confirmação, a auditoria, a área de um módulo e a própria, os períodos, o escritório B
  sem nada do A), `views/results.test.ts` (19), `work/custos.test.ts` (4), `work/resultados.costura.test.ts` (o
  trabalho contra o banco embutido: a lista sem chamar a IA; a IA com os dados mascarados e o motivo limpo; a resposta
  sem canal contando uma tentativa), o conjunto de avaliação `marketing.canal_custo` (cinco casos inventados) e
  `viagens.costura.test.ts` com as funções novas da porta de marketing. No todo, `test:db` com 4.554 asserções em 162
  arquivos, as costuras com 979 testes e o vitest com 531; o typecheck e o lint limpos.
- **A caminhada** (dev.onejur.com.br, de 22ea584 a 6e7b39c): um escritório inventado com a sócia, uma pessoa da
  controladoria que lê o financeiro e uma advogada sem ele, duas áreas, 12 cartões e 6 casos, honorários de dois meses e
  cinco custos de marketing (o Meta em dois meses, uma redatora, a hospedagem e um estúdio ainda a pagar); o trabalhador
  do dev propôs o canal de cada um, o Meta e a hospedagem pela lista, os outros pela IA de teste. O que ela achou:
  - (2ebdae0) Um custo confirmado no painel pulava para "Já com canal" e levava junto a linha do que foi salvo: os
    custos guardam o lugar enquanto o painel está aberto, cada um dizendo quem deu o canal e quando. Todo custo tinha um
    "Confirmar" cheio: agora contornado, e o único cheio é o "Confirmar os N" do pé. Um canal cujos custos pagos ainda
    esperavam dizia "Nenhum pago" (agora "Nenhum confirmado"), e quem só lê via "Esperam a sua confirmação" (agora
    "Esperam a confirmação"). Nos 3 e 12 meses, o dinheiro era comparado com meses antes de o financeiro existir ("Nos 3
    meses antes: R$ 0,00"): `compare_money` só compara quando o financeiro estava aberto em todo o intervalo anterior
    (`mkt/resultados.sql` passou a 61 asserções).
  - (5492cb8) Depois de "Confirmar os 4", o painel ainda oferecia "Confirmar os 2": um custo do mês anterior, já com
    canal, sai das duas listas da leitura do período e voltava a contar como à espera. O painel guarda o que ele mesmo
    deu (`views/cost-panel.ts`, com seis testes), e um custo confirmado assim diz "Anúncio · proposto pelo OneJur,
    confirmado agora".
  - (6e7b39c) Na página da conta, o dado "Canal de marketing" dizia "Canal de marketing: Anúncio": sob o próprio nome,
    agora diz "Anúncio", ou "A confirmar: o OneJur propõe Anúncio".
  - A última caminhada passou nos 13 passos, sem achado: o financeiro fechado, as propostas do trabalhador, a página, a
    linha "a confirmar" nas Contas, o painel (trocar um, confirmar os demais), o custo por caso depois, os 3 meses e a
    área (o custo por caso some com uma área escolhida), a troca para Geral na própria conta, a controladoria que lê sem
    botões, a advogada que lê por que não, as abas levando a área, o escuro e o celular. Os dados inventados saíram no
    fim.

## F12, o Conteúdo (0143), 2026-12-16

A quinta fatia de F12, na mesma worktree (`onejur-f12`): os posts do escritório nas redes, das perguntas que chegam ao
atendimento à aprovação de um advogado (MK-039 a MK-049; os itens 2 e 3 do "Pronto quando" de F12). O OneJur lê as
perguntas, planeja as semanas, escreve cada pauta e a confere pela regra da OAB; uma pessoa só decide o que só uma
pessoa decide. As Artes (MK-050 a MK-054) são a próxima fatia: até lá, a peça vai ao advogado só com os textos e é
publicada com uma imagem do escritório, o que o painel diz no passo a passo.

- **As regras (3532b54):** `@onejur/rules/publicity` ganhou a regra do Provimento 205/2021 sobre um post, um slide, um
  formulário e uma página (a versão `publicidade-v1`), ao lado da regra das mensagens. `@onejur/rules/conteudo` decide a
  semana do escritório (os dias de n peças por semana, as duas próximas semanas com as ideias mais perguntadas, Instagram
  e LinkedIn alternados, a regra `conteudo-v1`), o dia em que a peça vai ao advogado (cinco dias antes) e mantém os
  assuntos, a pauta e a leitura da IA dentro das regras de texto e da forma que as Artes desenham; uma troca que só tira
  palavras fica para o advogado também. O domínio de marketing leva o leiaute, o tema e as larguras medidas da Inter
  (OFL, `scripts/art-widths.mjs`), para o OneJur saber antes das Artes se um slide cabe (`work/content-fit.ts`).
- **O banco (0143; d4fa204):** `mkt.settings` (os endereços, quantas por semana, quem aprova, as áreas, desde quando e
  quando o OneJur planeja de novo), `mkt.asked_topics` (a leitura semanal de cada área: quantas conversas, quantos
  assuntos, o estado) e `mkt.content_pieces` (a peça da ideia à publicação: a origem, a pauta, a conferência, a
  aprovação pela impressão digital dos textos com o nome e a OAB, o link do post), com a marca `conteudo`. Os trabalhos
  `mkt.topics_read` (tarefa `conteudo.temas`, os identificadores mascarados antes da IA, uma área sem conversa registrada
  sem a IA), `mkt.content_plan`, `mkt.content_write` e `mkt.content_rewrite` (tarefa `conteudo.pauta`, a regra da OAB
  reescrita até duas vezes, o que não cabe encurtado, a leitura `conteudo.leitura_oab`) e `mkt.art_ask` (sem as Artes,
  leva a peça pronta ao advogado), cada um com o seu reconciliador. As linhas de atenção pedem os ajustes a quem decide
  pelo escritório, a aprovação aos advogados com OAB que podem aprovar e a publicação a quem age. As três tarefas de IA
  têm o seu conjunto de avaliação, gerado pelos próprios montadores do trabalho.
- **A tela `/marketing/conteudo` (b71943a),** a quinta aba de Marketing: na primeira vez, quem decide responde os
  ajustes ali mesmo ou deixa para depois ("Agora não"), e quem não decide lê quem decide; depois, "Só você decide" (as
  aprovações para quem pode aprovar, as publicações) ao lado de "O que o OneJur fez esta semana", e o quadro (Ideia, Em
  fila, Em validação, Aguardando publicação, Publicado; Produzindo só aparece com uma peça nele, com as Artes), onde o
  OneJur move as peças e ninguém arrasta. A peça abre por `?peca=` com os seus dados, de onde veio, a pauta, a
  conferência da OAB linha a linha com as trocas do OneJur e a leitura da IA, a aprovação dos textos lidos, a mudança
  pedida e o passo a passo para publicar à mão com o link do post; os ajustes abrem por `?ajustes=1`. As áreas do
  escritório por padrão, a área de um módulo só quando escolhida.
- **A Agenda e o Hoje (47307b2):** o calendário "Conteúdo" da Agenda (acento 4) desenha as peças com dia das áreas do
  escritório, no dia planejado ou no dia em que uma publicada saiu, de todo o escritório, e abre o painel da peça; só
  existe enquanto o escritório tem o Conteúdo ligado (`content_on` de `api.agenda_me`), nunca no e-mail da manhã nem no
  link do calendário. O Hoje ganhou "Conteúdo da semana" (`api.content_week`): as peças da semana com as palavras do
  quadro, a próxima a sair marcada e as que esperam desde antes primeiro, ao lado dos prazos e das publicações da semana,
  que agora se arrumam lado a lado quantos couberem. A Agenda e o Hoje seguem a marca `conteudo`.
- **Os testes:** `mkt/conteudo.sql` (105 asserções, dois escritórios: os ajustes, as leituras, o plano, a pauta escrita,
  falha ou velha, a aprovação pela impressão digital e por quem a firma listou, a publicação pelo link da rede, a peça
  tirada, as linhas de atenção, o quadro, os reconciliadores, a Agenda e o Hoje, nada entre escritórios); os testes das
  regras (564), `views/content.test.ts` (16), `views/agenda.test.ts` com o calendário novo, `work/conteudo.test.ts` (10)
  e `work/conteudo.costura.test.ts` (do pedido à peça em validação contra o banco embutido); os três conjuntos de
  avaliação; `viagens.costura.test.ts` com as funções novas. No todo, `test:db` com 4.659 asserções em 163 arquivos, as
  costuras de viagens e do Conteúdo com 910 testes; o typecheck e o lint limpos.
- **A caminhada** (dev.onejur.com.br, de 47307b2 a 6ec11ac): um escritório inventado com a sócia sem OAB, uma advogada
  com OAB e um atendente, duas áreas; os ajustes dados na página e seis peças escritas pelo SQL em cada estado (a IA de
  teste não escreve pauta), o trabalhador do dev levando sozinho ao advogado a pauta pronta perto do dia. O que ela achou:
  - (2af1278) A sócia lia "O conteúdo ainda não foi ajustado" no lugar dos ajustes: `api.content_board` testava a visita
    com `current_setting('app.visit', true) = 'on'`, que é nulo numa conexão em que nenhuma visita entrou, e o `not`
    disso também, de modo que "ajustar" e "agir" vinham nulos. Agora `is not distinct from 'on'`, e o `in_visit` da
    Agenda do mesmo jeito. O pgTAP não pegava porque a fixture define `app.visit` vazio; o teste passou a exigir `true`
    e `false` de uma sócia (105 asserções). Usado como condição de um `if`, o nulo é falso e não engana; usado como valor,
    engana.
  - (6ec11ac) O tipo do gancho, que a IA escreve em minúscula ("mito"), começa em maiúscula como os outros dados do
    painel; a linha de uma leitura sem conversa dizia "Não achou conversa de 2 áreas" e agora diz o que o OneJur fez
    ("Olhou as conversas de 2 áreas: nenhuma nos últimos 30 dias").
  - A última caminhada passou nos 13 passos, sem achado: antes dos ajustes, nem o Hoje nem a Agenda falam do conteúdo; os
    ajustes da primeira vez; o quadro e o que só a sócia decide (publicar, nunca aprovar); a ideia e a peça que o OneJur
    escreve; a advogada revisa a primeira e aprova; a sócia publica (o link de outra rede recusado em palavras); a
    Agenda com o calendário e o dia que abre a peça; o Hoje com a próxima a sair; os ajustes no painel; o atendente que lê
    sem aprovar; o escuro e o celular. Os dados inventados saíram no fim.

## F12, as Artes (0144, 0145), 2026-12-16

A sexta fatia de F12, na mesma worktree (`onejur-f12`): a arte de cada peça do Conteúdo desenhada pelo OneJur na marca
do escritório (MK-050 a MK-054, e o que o Conteúdo deixou esperando por elas em MK-041, MK-044, MK-045 e MK-047; o item 2
do "Pronto quando" de F12). Só estilo gráfico: a letra, as formas, a cor e o logo do escritório, nunca foto nem imagem
feita por IA. Cinco dias antes do dia, a pauta pronta vai para a arte (a coluna Produzindo), e a peça chega ao advogado
com a arte desenhada, os arquivos prontos para baixar e postar.

- **Os arquivos (fbf5ce7):** `@onejur/documents/post-image` faz do slide o JPEG 4:4:4 que um feed aceita, abaixo de
  8 MB, baixando a qualidade aos poucos (jpeg-js, BSD), e `@onejur/documents/slides-pdf` junta os slides de um carrossel
  num PDF, um pixel por ponto, como o LinkedIn recebe um carrossel.
- **O banco (0144, b6a91ea; 0145, b38108b):** o tema das artes em `mkt.settings.art_theme`, `mkt.content_arts` (uma
  linha por versão da arte de uma peça: o que foi pedido, com a impressão digital dos textos, da medida e da marca; o
  tema desenhado, o que não coube, por que falhou) e `mkt.content_art_files` (o JPEG de cada slide, a medida e o hash),
  com a marca `conteudo`; o propósito de arquivo `content_art` e os limites em `ref.settings` (`content_arts`: 10 slides,
  48 horas, 3 rodadas). `private.art_ask` pede a arte (os mesmos textos e marca devolvem a mesma versão, nunca um segundo
  desenho; uma peça que as Artes não desenham vai ao advogado sem arte, dizendo por quê) e enfileira `mkt.art_draw` (raia
  render, a chave é a versão) e `mkt.art_timeout` (48 horas depois). `worker.art_drawn` registra o que veio: desenhada,
  a peça vai ao advogado e as versões de antes dão lugar, os arquivos que nenhuma versão guarda voltam; o que não coube
  volta a `mkt.content_rewrite` para o OneJur encurtar, três rodadas, e depois vai ao advogado; a falha vai ao advogado
  com os textos. `api.content_art_ask` ("Pedir a arte agora", e "Pedir a arte de novo" depois de uma falha) substituiu
  `api.content_piece_validate_now`, que a 0145 apaga, o primeiro caminho de `packages/db/removidos.txt`.
  `api.content_art_theme_save` guarda o tema e redesenha a peça em validação, mantendo os slides que não mudaram. O
  quadro e o Hoje levam a arte de cada peça, as rodadas e a versão aprovada; a aprovação guarda a versão da arte.
- **O desenho no servidor (a618b1b):** `mkt.art_draw` lê a versão, recusa o slide que a regra da OAB barra e manda o
  que desenhar ao serviço `render` (`worker/render.ts`, empacotado como `render.mjs` com a página e a letra Inter
  escritas dentro): uma página vazia no Chromium da imagem do Playwright, que não alcança nada, roda o mesmo leiaute e a
  mesma pintura da prévia e devolve os pixels de cada slide ou o que não coube. O trabalhador faz os JPEGs, o PDF e o ZIP
  de um carrossel, reserva e grava cada arquivo, mede e registra. O serviço não tem chave nem banco: roda ao lado do
  trabalhador na rede interna `artes`, um desenho por vez, com 1 GB e meia CPU, o Chromium fechado depois de dez minutos
  parado. `receber.sh`, o passo de entrega e o pipeline levam o bundle; o console dá nome aos dois trabalhos novos.
- **A tela (12bfdab, 674275a):** o cartão do quadro mostra o primeiro slide; o painel da peça abre "A arte": onde a arte
  está, o que não coube e por quê, o que o OneJur conferiu, os slides um a um ou todos, desenhados no navegador com o
  mesmo código e a mesma letra do arquivo, e os downloads (cada slide, o ZIP e o PDF para o LinkedIn) por
  `/api/arquivos/<id>`, que responde com o endereço assinado de um minuto e o nome tirado do título, cortado em até 40
  caracteres. Enquanto o OneJur desenha, o navegador prevê qual slide não vai caber. Quem gerencia a conta do escritório
  escolhe o tema (Automático, Claro, Escuro, e Cor da marca só onde as palavras leem sobre ela) na peça em validação,
  valendo para ela e as próximas. "Levar ao advogado agora" virou "Pedir a arte agora", e a aprovação diz a versão da
  arte que aprova. As ilhas carregam ao abrir, nunca com o quadro.
- **Os testes:** `mkt/artes.sql` (83 asserções, dois escritórios: o pedido e a mesma versão, a reserva e a medida dos
  arquivos, a arte pronta, velha, que não coube com as rodadas, que falhou e a largada em 48 horas, o tema e quem o
  escolhe, os slides que não mudaram mantendo o arquivo, a aprovação com a versão, os reconciliadores, nada entre
  escritórios) e `mkt/conteudo.sql` refeito para a arte (107); `post-image.test.ts` (4), `views/art.test.ts` (9),
  `views/content-panel.test.ts` (9), `work/art-draw.test.ts` (10, com o desenhista de teste e o HTTP),
  `views/content.test.ts` (18) e `work/content-fit.test.ts`; `work/conteudo.costura.test.ts` agora desenha a arte de
  ponta a ponta contra o banco embutido (três JPEGs, o PDF e o ZIP guardados e medidos). No todo, `test:db` com 4.745
  asserções em 164 arquivos, o Vitest inteiro, as costuras de viagens e do Conteúdo, o typecheck e o lint limpos;
  `RENDER_CHECK=1` desenhou o carrossel inventado com o `render.mjs`.
- **A entrega:** a 0144 e a 0145 no projeto de desenvolvimento, a Vercel em dev.onejur.com.br e o VPS pelo passo
  `onejur,entrega`, que criou a rede `artes` e subiu o contêiner `render` (a mesma imagem do `navegador`, já presente),
  respondendo `{"ok":true}` ao trabalhador, sem reinício.
- **A caminhada** (dev.onejur.com.br, de b38108b a 674275a): um escritório inventado com a cor da marca, a sócia sem
  OAB, uma advogada com OAB e um atendente; três peças escritas pelo SQL: um carrossel que cabe, um carrossel com um
  título longo demais e as rodadas já gastas, e um post de dois slides. O desenho real no VPS levou 6 segundos. O que
  ela achou:
  - (674275a) Na peça cujo segundo slide não coube, o painel abria na capa, que cabe, e as linhas que dizem qual slide
    não coube e por quê ficavam abaixo da prévia, fora da vista. Agora onde a arte está, o que não coube e o que o
    OneJur conferiu vêm primeiro, e a prévia abre no primeiro slide que não coube até a pessoa navegar.
  - A última caminhada passou nos passos: antes da arte, o quadro diz quando a peça vai para a arte; a sócia pede a
    arte agora e o OneJur desenha; a prévia, as conferências e os downloads (303 para o endereço assinado, o ZIP, o PDF
    e o JPEG com o nome `horas-extras-sem-registro-de-ponto`); o cartão com o primeiro slide; o tema Escuro redesenhando
    a peça; o atendente pede a arte da peça que não cabe, sem poder escolher o tema, e o painel diz o slide e o motivo;
    o post de dois slides vai sem arte, dizendo por quê; a advogada aprova e a peça guarda "Versão 2"; o escuro e o
    celular. Os dados inventados saíram no fim.

## O guarda e o lint das telas nas pastas do OneJur (sem migração), 2026-12-17

O usuário, testando, achou de novo problemas de UI e UX que a primeira versão já tinha tratado. As lições escritas
vieram inteiras (as 187 da skill `product-screen`, a `product-verify` e as regras de `.claude/rules/app-ux.md`, só com
"ONE" trocado por "OneJur"), mas o gancho que carrega a skill antes de cada edição de tela e o lint do produto ainda
procuravam a pasta de telas da plataforma antiga, que não existe aqui; o teste do harness conferia os dois na mesma
pasta antiga, e por isso nada falhou. De F1 a F11, nenhuma tela foi escrita com a skill carregada pelo gancho, e só 6
das 39 partes entregues a agentes a citavam no pedido. Agora `isProductScreenPath` (`.claude/hooks/lib/tool-paths.mjs`)
diz o que é tela do produto (`app/(app)`, `(cliente)`, `(link)`, `_conta`, `_dados`, as `views` de cada domínio menos o
site, e o kit em `src/ui`), o guarda lista os componentes do kit e manda ler `app-ux.md`, o lint fala do kit e não do MUI,
e o teste do harness confere as quatro pastas e que o site sozinho não dispara o guarda. Rodado sobre os 1.041 arquivos
do app, o lint acha avisos em 83 (rótulos sem `htmlFor`, interruptores sem nome, cores escritas à mão, três `confirm`
do navegador): o que se mede por máquina. O que a skill pede de julgamento em cada tela segue para a revisão das telas.
## A IA de teste lê a identidade e o comprovante como uma leitura, 2026-12-17

O usuário, em 17/12, num escritório do projeto gratuito: "Abrir um caso à mão" não preenche os campos depois de enviar
os documentos. O painel preenchia só o nome, com "Resposta de teste.", marcado "Lido pelo OneJur", e deixava vazios o
CPF, a data de nascimento, a nacionalidade e o endereço. A causa não estava no formulário: o escritório tinha os
simuladores ligados pela própria 0135 (o `stand_ins_since` é o instante em que ela foi aplicada, sem um evento
`admin.firm_stand_ins_on`), que os ligou em todo escritório que já existia, e a leitura rodou na IA de teste
(`ai.runs.model = 'fake'`), como as duas leituras dos papéis do escritório do mesmo dia. A IA de teste respondia cada
tarefa com a amostra do esquema, "Resposta de teste." em cada texto: o nome passa nas conferências do formulário, e o
CPF, o dia, a nacionalidade e o endereço não.

- **A resposta da IA de teste** (`apps/web/src/infra/ai-stand-in.ts`): a leitura de uma identidade ou de um comprovante
  de endereço (`caso.documento.leitura`, reconhecida pelo nome da saída e pelo tipo dito no texto que acompanha o
  arquivo) responde como uma leitura de verdade, com uma pessoa inventada cujo nome diz o que ela é: Maria Simulada de
  Souza, o CPF 529.982.247-25 dos manuais, nascida em 15/03/1988, brasileira, na Avenida Paulista, 1000, apartamento
  12, Bela Vista, São Paulo, e a observação "Leitura do simulador: os dados são de uma pessoa inventada.". Cada chave
  vem do esquema da versão em vigor, e a identidade não traz endereço nem o comprovante traz a pessoa, como o texto da
  tarefa pede. As outras tarefas, e outro documento dito, seguem com a amostra do esquema. `@onejur/ai` exporta
  `schemaName`, o nome da saída de uma tarefa, para a IA de teste reconhecer a tarefa pela mesma regra do executor.
- **Os testes:** `infra/ai-stand-in.test.ts` (5), contra as versões que a semente põe em vigor: a identidade e o
  comprovante passam pela mesma regra que o trabalhador roda sobre uma resposta (`documentReadingOf`) e enchem cada
  campo do formulário; as outras tarefas respondem a amostra; nenhuma resposta deixa de fora uma chave exigida. O
  typecheck, o lint e os testes de `@onejur/ai` limpos.
- **O que fica com o operador:** um escritório real que vai testar a leitura de verdade tem os simuladores desligados
  no dossiê ("Desligar os simuladores", [2026-12-16](decisoes/2026-12-16-simuladores-pelo-operador.md)); só então a
  leitura vai à IA de verdade.

## F12, o site do escritório (0146), 2026-12-17

A sétima fatia de F12, na mesma worktree (`onejur-f12`): o site de cada escritório, montado e publicado pelo OneJur
(MK-055 a MK-064 e MK-066; MK-065 já vinha dos Resultados por canal; o item 3 do "Pronto quando" de F12 até onde ele não
depende do dono). O OneJur desenha o mapa do que sabe do escritório, escreve cada página e cada artigo, confere tudo
pela regra da OAB, monta a versão e a guarda; o escritório pede o que o site deve dizer, muda um título, pede uma
reescrita e publica; cada advogado diz se aparece. Pôr o site no ar de fato espera o dono (D11, o domínio dos sites e
o DNS curinga) e a borda com o Orkestree (MK-A04): até lá a publicação monta e guarda a versão, e a tela diz o que segura.

- **Os pacotes (c7a56fb):** `@onejur/site` (o mapa, o cabeçalho de cada página, as páginas estáticas na cor do
  escritório, o sitemap, o robots.txt, a página de privacidade e a conferência de cada texto pela regra da OAB) e
  `@onejur/presence` (o diagnóstico como o Google e as buscas com IA leem, o leitor protegido contra SSRF), levados do
  ONE com o NOTICE, o agente de usuário com o nome novo; 166 e 28 testes no `test:adapters`.
- **O banco (0146, 04ba397):** o esquema `site`: `sites` (o estágio guardado: first, writing, assembled, published),
  `site_pages` (as palavras e o que a regra achou), `site_members` (o sim de cada advogado, com o texto que autorizou),
  `site_articles` (assinados por um advogado, aprovados pela impressão digital), `topic_dismissals`, `site_domains`,
  `site_builds` (um ZIP por versão, arquivo do escritório de propósito `site_build`, a chave em cascata) e
  `site_diagnoses`, todos sob a marca `site`. Quem publica (quem gerencia a conta ou um sócio) monta, muda o
  cabeçalho, esconde a página de uma área, pede reescrita, publica (nunca sem o domínio dos sites de D11, com uma
  página por escrever ou com achado da regra) e tira do ar. Tipos de trabalho: `site.map_sync` e `site.build` (core),
  `site.page_write` e `site.article_write` (ai-background), `site.diagnose` e `site.domain_check` (external),
  `site.sync_disk` (maintenance) e `site.weekly` (core), cada um com a sua rede. A leitura semanal das perguntas passa
  a servir o Site, e as ideias do Conteúdo saem só das áreas de um escritório com o Conteúdo configurado.
- **O trabalho (45edbf9):** os oito tipos com os seus handlers: o mapa tirado dos fatos do escritório; cada página e
  artigo escrito pela IA e lido pela regra da OAB (até duas reescritas); a versão publicada montada num ZIP do
  escritório, aberta na pasta da borda onde existe `SITES_ROOT`; o site lido como o Google lê; o domínio próprio lido
  nos resolvedores públicos; a semana do site. Os leitores de fora ficam em `infra/presence.ts`.
- **A tela (63e8823, b90578a):** `/marketing/site`, a sétima aba do Marketing, por estágio. Antes de montar: o que
  espera a pessoa, "O site que o OneJur monta" (o que o OneJur já sabe do escritório e o pedido) e o diagnóstico do
  site atual. Depois: onde o site está, a publicação com o que a segura, o domínio do escritório (o CNAME do `www`, o
  aviso de não trocar os servidores DNS), o que o site traz (as conversas do mês vindas do site e as vagas), as
  páginas, os artigos e as pautas do atendimento, o diagnóstico com as três medidas do Google pelos limites dele, a
  acessibilidade, os robôs de IA como escolha do escritório e o que não foi conferido. A página abre num painel (o
  título e a descrição para o Google, esconder a página de uma área, reescrever uma seção ou a página inteira, os
  achados da regra), o artigo noutro (aprovar pela impressão digital, pedir mudança com uma nota). A prévia
  (`/marketing/site/previa/...`) responde sob CSP com sandbox, nunca guardada nem indexada, as imagens por endereço
  assinado. Cada sócio e advogado diz sim no cartão "Você no site do escritório" de `/settings/atuacao`, perguntado
  uma vez pelo sino. `/api/public/site/ask` responde à borda se um nome é de um site no ar.
- **O registro da tela** (não há `apps/web/ARCHITECTURE.md` no repositório; as fatias de F12 registram aqui):
  `/marketing/site` lê tudo numa leitura (`readSiteBoard`, `api.site_board()`), segue a marca `site` (`LiveTopics`),
  e as ilhas carregam pela porta `client.ts` do marketing: `SiteBuildForm`, `SiteDiagnosisForm`, `SiteDomainForm`,
  `SiteTopicAsk`, `SitePagePanel` e `SiteArticlePanel`; o painel abre por `?pagina=` e `?artigo=`, o formulário do
  domínio por `?dominio=1`. `/settings/atuacao#site` lê `readSiteMember` e desenha `SiteMemberForm`. A prévia é uma
  rota que devolve o HTML do pacote `@onejur/site` com os links reescritos para dentro dela (`insidePreview`).
- **Os testes:** `site/site.sql` (107 asserções, dois escritórios), `views/site.test.ts` (25), `site-facts` (10),
  `site-domain` (5), `site-disk` (4), `site-work` (8), `site-writing` (10) e `work/site.costura.test.ts`; a costura de
  viagens com cada função nova da porta: 953 de 953 (a de `setMyProfile` estourou o tempo com a máquina carregada e
  passou sozinha), e a entrada de `siteEarly` rodada à parte; os testes do marketing, do catálogo e das regras de
  texto, o typecheck e o lint limpos depois do último conserto.
- **A entrega:** a 0146 no projeto de desenvolvimento pelo job `dev` da CI, que voltou a rodar: o `db:migrate:dev`
  local, rodado ao mesmo tempo, colidiu com ele num `create or replace` (23505) e parou sem estrago, o job terminou
  sozinho. Com as Actions de volta, a migração do projeto gratuito é do job; o envio do trabalhador ao VPS pela CI
  esbarrou uma vez no tempo do SSH, e o passo `onejur,entrega` daqui entregou cada commit. A Vercel em
  dev.onejur.com.br por cada commit enviado.
- **A caminhada** (dev.onejur.com.br, de 63e8823 a d0d638b): um escritório inventado com duas áreas, a sócia, uma
  advogada com OAB e um atendente. "Montar o site" foi apertado na página e o trabalhador do VPS desenhou o mapa; as
  palavras das páginas e um artigo foram escritos pelo SQL (a IA de teste não escreve páginas), uma página com
  promessa de resultado; o domínio dos sites posto só para a caminhada e devolvido no fim; a borda simulada marcando a
  versão como servida. O que ela achou:
  - (b90578a) O diagnóstico guardava as medidas do Google, a acessibilidade, os robôs e o que não rodou, e o cartão
    desenhava só os achados: agora diz cada um, nunca uma nota de 0 a 100 nem um zero do que o Google não mediu. A data
    de uma fonte do artigo saía como 2014-12-22: agora 22/12/2014.
  - (d2d0386) Tirado do ar enquanto o OneJur escrevia uma página (a página Artigos, que o primeiro artigo aprovado
    acrescenta), o site voltava à tela dos primeiros passos, "Montando", sem dizer que estava fora do ar nem deixar
    publicar de novo. Agora só um site nunca publicado está nos primeiros passos (`siteEarly`).
  - (d2d0386, 52ce4f3) O painel do artigo tinha a chave pelo estado e depois pela impressão digital, que só existe
    enquanto ele espera: aprovar montava o painel de novo e o diálogo "Artigo aprovado" fechava ao abrir; o painel da
    página, com o título na chave, perdia o "Salvo". As chaves passaram a ser o momento em que o OneJur escreveu.
  - (d0d638b) A primeira visita perguntava o site que o escritório já tem duas vezes, em "Montar o site" e na leitura,
    cada uma guardando: agora só a leitura pergunta, dizendo onde o OneJur achou o endereço que propõe. Sem pauta
    ainda, Artigos e Pautas eram dois cartões vazios seguidos: o de Artigos diz como as pautas vêm. O painel da página
    abria numa linha divisória.
  - A última caminhada passou nos 18 passos, sem achado de acessibilidade, de texto nem de largura: a primeira visita;
    a aba; montar com um pedido; o sino e o sim da advogada no próprio cartão; o que segura a publicação, o domínio dos
    sites primeiro; a regra da OAB levando à página marcada; o título para o Google; a reescrita da página; a prévia sob
    sandbox; publicar e a versão montada (6 arquivos ou mais); o CNAME do domínio; o que o site traz; o diagnóstico; a
    advogada aprovando o artigo; o atendente só lendo; o escuro; o celular; tirar do ar. Os dados inventados saíram.
  - As lições foram para a skill `product-screen` (o desfecho sobrevive à leitura que vem depois; o que um registro
    alcançou não se desfaz por um estágio depois; uma tela pergunta cada fato num lugar só) e os exemplos para
    `.claude/rules/app-ux.md`.

## O passo a passo pede a assinatura e o canal, e o OneJur espera o escritório (CA-050, ID-027, ID-028, AT-027), 2026-12-17

A conferência de 2026-12-17 (o que a gestão de casos precisa e o passo a passo não pedia) achou quatro lacunas; esta
parte fecha as duas primeiras, sem migração numerada.

- **A conta de assinatura (CA-050):** quem gerencia o escritório conecta a conta ZapSign ou D4Sign em Conexões e no
  novo passo "Assinatura" do passo a passo, depois de Roteiros. O OneJur confere a conta no provedor ao conectar
  (`checkSignatureAccount` em `infra/signatures.ts`): na ZapSign, aponta o webhook da conta para
  `/api/webhooks/zapsign` com um segredo novo e apaga o anterior; no D4Sign, lê os cofres da conta (com vários, a pessoa
  escolhe um) e cada documento leva o seu endereço com a chave. O token, a chave e o segredo vão só ao cofre, e o hash do
  segredo à conexão. Os dois webhooks (`api.signature_hook_target`, `api.signature_hook`, só para `app_server`)
  enfileiram `docs.signature_sync` apenas para um envelope aberto daquele método cuja conexão confere; um envelope que o
  OneJur não conhece recebe 200 e nada acontece. `d4signKeyMatches` no adaptador compara a chave em tempo constante.
  Sem o token real do D4Sign, tudo correu com o dublê e o teste de contrato.
- **O canal por último (ID-027, ID-028):** o passo "Canais" fecha o passo a passo com o cartão do WhatsApp do
  escritório (o dono, 2026-11-20). Os dois passos são feitos por um fato do banco em `private.setup_owed`
  (`core.setup_signature`, `core.setup_channel`), com as linhas em `ops.attention`, os gatilhos em `core.connections` e
  `msg.numbers`, e o fato relido quando o operador liga ou desliga os dublês (`private.stand_ins_switched`): o simulador
  só conta com os dublês ligados. No início, "O OneJur espera o primeiro caso" só aparece depois do canal, e o início
  vazio diz que o WhatsApp ainda não está ligado em vez de prometer que o caso chega por ele (`api.home_cases`
  responde `whatsapp`).
- **O portão (AT-027):** o turno lê `firm_ready` (o escritório respondeu como trabalha e aprovou o perfil) e
  `onejur_spoke`. Antes disso, quem escreve pela primeira vez fica para a equipe, e a conversa diz por quê; quem o
  OneJur já atendia, o cliente do escritório, a triagem em curso e a candidatura seguem. As jornadas inventam o
  escritório com o perfil aprovado e a operação respondida, como o passo a passo o deixa.
- **Os testes:** `core/assinatura_e_canal.sql` (22, dois escritórios: as linhas devidas, o simulador e os dublês, a
  conexão que cai e reabre o passo, o alvo e o pedido do webhook, só para `app_server`), `msg/turno.sql` (+3, o
  portão), `ops/hoje.sql` (+2, o canal no início vazio); o teste de contrato das assinaturas (38) e as costuras de
  `connectSignatureAccount` e `receiveSignatureHook`.

## A ZapSign conferida numa conta real, e o telefone do cliente sem 55 (CA-050), 2026-12-17

O primeiro teste do piloto parou por falta da conta de assinatura. O token da ZapSign que o usuário trouxe abre a
produção (o sandbox o recusa com 403), numa conta em uso; ele não entrou no repositório nem no banco: quem gerencia o
escritório o cola em Conexões ou no passo "Assinatura".

- **O que se conferiu na conta real, sem criar documento:** a leitura da lista de documentos (só o status); um webhook
  criado, com o seu cabeçalho, e apagado em seguida, com as respostas que o provedor espera (`{ "id": <número> }`, um
  JSON vazio, um corpo vazio). A referência da ZapSign relida no mesmo dia (criar, detalhar e cancelar um documento)
  bate com o que o provedor manda. Criar um documento ficou para o primeiro envelope do piloto: cada documento da API
  conta no plano da conta, assinado ou não.
- **O telefone sem 55:** a ZapSign só aceita um signatário com e-mail ou telefone, e o cliente do caso do piloto tinha
  só o telefone, digitado com o DDD e sem o 55. O provedor mandava `phone_country` vazio; agora um número de 10 ou 11
  dígitos com DDD vai com 55 (o DDD 55 de Santa Maria incluído). O teste de contrato das assinaturas tem 39.

## O escritório envia os documentos do cliente que já tem (CA-036), 2026-12-17

O usuário, olhando um caso recém-aberto em dev: quem abre o caso já tem os documentos em mãos e não precisa pedir de
novo ao cliente. O ONE tinha isso (`startCaseUpload`, `finishCaseUpload`), e a linha CA-036 o dava como faltando.

- **O banco:** `api.case_upload_reserve` e `api.case_upload_finish`, para uma pessoa do escritório com o segundo fator e
  nunca numa visita de suporte (`private.account_case_writer`), espelham o envio do cliente pelo link: o tipo e o tamanho
  do propósito `case_document`, o documento como do escritório (`source = 'firm'`, `created_by`), medido e conferido
  pelo `docs.check_document` como o do cliente, na trilha e na linha do tempo como enviado pelo escritório.
  `api.case_documents` diz quem do escritório mandou.
- **A tela:** no cartão Documentos, cada documento que o cliente ainda deve, que foi recusado ou que ele disse não ter
  tem "Enviar o documento" (uma foto ou um PDF; a foto diminuída antes), com o que aconteceu dito na própria linha; o
  documento enviado diz "Enviado por {nome} em {dia}". A linha do topo diz que o escritório pode mandar o link ou enviar
  os que já tem, e o cartão do link leva aos documentos enquanto o cliente deve algum.
- **Os testes:** `cases/documentos_pelo_escritorio.sql` (14, dois escritórios: a reserva, o tipo e o tamanho recusados,
  outro escritório que não alcança, o fim que conta como do escritório e põe a conferência na fila, o segundo fator e os
  grants) e as costuras de `startCaseUpload` e `finishCaseUpload`.

## O passo a passo pede o que a gestão dos casos depende: o contrato, os honorários, os estados e o protocolo do advogado (FI-041, FI-043, IA-061, ID-027, TB-074, IA-019), 2026-12-17

O usuário perguntou se o passo a passo já pede tudo de que a gestão dos casos depende, ou se o escritório só descobre a
falta quando o caso para. Depois da Assinatura e dos Canais (a parte anterior), faltavam o contrato de honorários, que o
caso nunca emitia, os honorários fora do passo a passo, os estados sem advogado inscrito e o CPF e os atos do advogado.

- **O contrato de honorários (0147):** `docs.case_papers.kind` aceita `fee_contract`. `worker.case_advance` emite um
  contrato para o primeiro autor, ao lado da procuração, só quando o escritório tem o próprio modelo padrão de contrato
  (o OneJur não escreve contrato próprio); `worker.reconcile_case_advance` o vê devido. `worker.paper_target` lê o modelo
  pelo tipo do papel, `private.paper_ready` tenta de novo o contrato quando muda o modelo de contrato, e o plano da ação
  (`case_advance`, `reconcile_lawsuit_plan`) espera só as procurações. O handler escreve o contrato do modelo
  (`[[CONTRATANTE]]` preenchido como `[[OUTORGANTE]]` pela regra `papeis`) e, sem o modelo, o papel falha com
  `model_missing`. Assinado, os termos em vigor passam ao caso como FI-043 já fazia.
- **O passo Assinatura:** depois da conta de assinatura, "O que o cliente assina" diz de que modelo saem a procuração e
  o contrato, com o painel do pedido de modelo da biblioteca (Word ou PDF, as perguntas no lugar, sem link para fora); e
  "Os honorários de cada caso", só para quem decide e quando o escritório guarda os livros no OneJur: entrada, parcelas e
  êxito, salvos pelo "Continuar" com os outros valores em vigor como estavam.
- **Como trabalha:** os estados marcados onde nenhum advogado do escritório tem inscrição na OAB são ditos ao marcar
  (`statesWithoutRegistration` em `@onejur/rules/state-count`, a regra das cinco causas por ano); `api.my_team` traz os
  estados das inscrições de cada pessoa.
- **Protocolo:** o advogado dá o CPF uma vez (`declare_lawyer_cpf`), mostrado mascarado depois; quem decide pelo
  escritório diz quais atos do advogado (`lawyer_act`) o OneJur faz sozinho, ligados por padrão (`set_autonomy`).
- **Da revisão de UI (a sessão de otimização):** em Você, "Eu assino" vem ligado para quem decide pelo escritório quando
  ninguém assina ainda, salvo só quando há inscrição; o passo Segurança não manda mais a pessoa às configurações.
- **Os testes:** `docs/contrato_de_honorarios.sql` (10, dois escritórios), o contrato na regra `papeis` e os estados sem
  inscrição em `state-count`.
- **Fica para depois:** ler os termos de honorários do contrato do escritório (FI-042), para o passo já abrir com eles.

## F12, o que a revisão de UI/UX achou no Marketing, 2026-12-17

A revisão independente de UI/UX da sessão Otimização e Performance mandou 22 achados que tocam o Marketing
(`para-marketing.md`, fora da árvore); esta leva, na worktree `onejur-f12`, corrige os que são das telas do Marketing.

- **Funil e Remarketing (f2937e4):** o Funil decidia que estava vazio pelas áreas com quadro e dizia "O Funil começa
  pelas áreas do escritório" a quem tinha áreas, mandando todos a `/settings/roteiros`, onde nenhuma área se inclui.
  `api.funnel_board` devolve `unboarded` (as áreas do escritório sem quadro); "sem área" só quando não há nenhuma, e a
  área que um módulo trouxe é dita como a que ganha o quadro com o módulo (F13). A ação leva ao passo
  `/configurar?passo=operacao`, só para quem gerencia a conta. No banco de dev nenhuma área própria estava sem quadro
  (5 de 5): a área que um módulo traz é o único caminho real até lá. O Remarketing ganhou o seu vazio, que leva ao Funil.
  "Ver em Casos" abre `/casos?area=` do quadro, e o cartão "Leads do mês" não repete as colunas Caso aberto e Perdido.
- **Conteúdo:** o painel da peça era montado de novo pela troca de estado e de impressão digital, e aprovar terminava
  sem nada dito. Agora a chave é `written_at`; aprovar termina em "Peça aprovada" e marcar como publicada em "Peça
  publicada", com o link guardado. O botão de publicar fica ligado e diz no campo o que falta, com o link conferido
  contra a rede enquanto se digita. O link para registrar a inscrição na OAB vai só a quem é sócio ou advogado, em outra
  aba, para o formulário ficar; os outros leem que o OneJur pede a inscrição a cada advogado na configuração dele.
- **Site:** o sim e o não a aparecer no site terminam num diálogo (o que aparece, quando, como sair); em
  `/settings/atuacao`, uma leitura do cartão do site que falha aparece com o título e a falha, na âncora `#site`
  (MK-066). As definições da origem da peça, do cabeçalho do Google e da conferência da OAB passaram para trás do "i".
- **Resultados:** um período sem nada diz isso uma vez (`resultsEmpty`), sem os quatro números a zero nem o vazio dos
  custos; "Nenhum recebido" e "Nenhum custo pago" no lugar de R$ 0,00; `api.marketing_results` conta os casos de teste
  do período (`test_cases`), ditos uma vez no topo.
- **Segmentos:** a planilha abre na folha "Sobre", com as pessoas em segundo.
- **Os testes:** `mkt/funil.sql` (50) e `mkt/resultados.sql` (61), `resultsEmpty` em `results.test.ts`, a ordem das
  folhas em `segmentos.costura.test.ts`, a entrada `marketing.resultsEmpty` na costura; 226 testes do Marketing e das
  regras do catálogo.
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 13 passos, no computador e no celular. Um achado do
  próprio roteiro: o quadro sem cartão mostra só o seu vazio (MK-010), e o cartão de leads foi conferido com cartões.
  Outro, corrigido: "Peça aprovada" dizia que os passos para publicar apareciam no dia, e eles já estavam na peça.
- **Ficam com outros donos:** os números de Resultados que abrem `/casos` com o período e a origem pedem um corte novo
  da lista de Casos; o desenho dos estados vazios e o anel do `NumberCard` (MK-017) são do kit; os eventos de
  remarketing na conversa (atendimento-19) são do Atendimento; o protocolo e as definições de `/settings/atuacao`
  (settings-setup-1, -5, -20, -21) são das sessões de Casos e de Onboarding. As abas em Captar e Aparecer mudam seis
  telas e vão a um canvas antes. O guarda de texto digitado vira o padrão do kit: quando chegar ao main, os quatro
  painéis do Marketing com cópia própria a perdem.

## Os ajustes do passo a passo pedidos pelo dono, e a ciência do risco ao ligar o protocolo automático (TB-087), 2026-12-17

O dono pediu, com três capturas, ajustes nos passos 3 a 8 do passo a passo (`/configurar`); a revisão de UI e UX da
mesma data mandou para esta frente o que achou nas formas de protocolar (settings-setup-1), no chip de várias escolhas
(prazos-agenda-protocolo-24, marketing-11), na espera dos roteiros (atendimento-7 e a parte dos roteiros de
atendimento-22) e no convite inválido (a parte das palavras de biblioteca-aprovacoes-links-30). Sem migração numerada.

- **O escritório (passo 3):** o timbrado já enviado aparece como a miniatura da primeira página (pdf.js no navegador,
  Apache-2.0, em `ui/pdf-thumb.tsx`, a 480px no passo), com o pulso do esqueleto enquanto o PDF de exemplo é montado,
  que no dev leva uns 4 segundos. O endereço abre só no CEP e os outros campos vêm da busca ou de "sem o CEP". O CEP
  digitado primeiro sumia do campo na primeira tecla, porque o campo era montado de novo, e o passo recusava "preencha o
  CEP": a chave do campo fica presa na primeira tecla (32ce811). O defeito já existia antes desta frente.
- **Como trabalha (passo 4):** "Todas as áreas", "Todos os estados" e "Todos" marcam tudo e travam as outras opções;
  desmarcar devolve o que estava escolhido. O `ToggleChip` do kit ganhou a caixa quadrada com o visto, cresce com o
  texto e mostra apagado o que está travado.
- **Equipe e Protocolo (passos 5 e 6):** as respostas eram guardadas e voltavam. O passo 5 fica aberto na lista enquanto
  ninguém foi convidado, e agora diz por quê. No passo 6, a forma da pessoa é um cartão de escolha para todos os
  sistemas, e a forma e o login de cada sistema ficam em "Configurações avançadas", que só aparece onde algum sistema
  oferece mais de uma forma e abre sozinha onde um sistema difere ou um login foi recusado.
- **Perfil (passo 7):** o perfil é editado no próprio lugar e conferido enquanto se digita (as marcas das regras de
  texto e a promessa de resultado); `api.save_personality` põe em uso o perfil editado, com os exemplos que tinha, na
  auditoria `core.personality_edited`. "Pedir uma mudança" saiu; ler o site de novo continua como escolha. O botão diz
  "Usar o perfil e continuar" sobre um perfil mudado.
- **Roteiros (passo 8):** uma regra só, `@onejur/rules/promessa`, acha a promessa de resultado, de valor ou de prazo
  frase a frase (uma pergunta, uma negação antes dela e o que vem depois de "mas" não são promessa), e
  `private.promise_in` é a sua gêmea no banco, as duas presas aos mesmos casos por `promessa.costura.test.ts`;
  `private.area_script_problem` e `private.personality_problem` conferem texto a texto. Cada área diz numa linha o que o
  OneJur escreveu, o roteiro dobrado em "Ver o roteiro"; o botão do passo põe em uso todos os roteiros prontos ("Usar
  os 2 roteiros e continuar"), que é o padrão do OneJur; "Ajustar" abre o editor, que marca o próprio campo que promete,
  com as palavras, enquanto se digita. Sem perfil aprovado, a página dos roteiros diz o que espera e leva ao passo do
  perfil ("Aprovar o perfil").
- **A ciência do risco (TB-087, settings-setup-1):** antes de quem decide pelo escritório dizer as formas, à mão é a
  única (`filing_profile`, `filing_queue`, `case_court`, `private.filing_way_of`; a tela dizia "cada advogado pode usar
  qualquer uma"). `api.set_firm_filing_ways` e `api.set_my_filing_way` recebem `p_aware`: uma forma automática que não
  estava ligada é recusada com `filing_risk_unaware` sem ele, e a auditoria guarda a ciência e a versão do termo em
  vigor (`protocolo-escritorio`, `protocolo-advogado`, lidos por `private.filing_terms`). O quadro `FilingRisk` diz o
  que o navegador do OneJur e a extensão fazem na tela do tribunal, que um tribunal pode mudar a tela ou limitar o
  acesso e que o OneJur não contorna uma restrição, com o termo publicado dobrado e uma caixa para marcar, uma só quando
  a mesma pessoa liga a forma do escritório e escolhe a sua. Aparece no passo Protocolo, nas formas do escritório da
  fila e na forma de cada advogado na fila, no cartão do tribunal do caso e em Configurações. Os termos ainda não foram
  publicados (são rascunhos em `docs/textos-legais/` à espera da revisão do advogado); até lá o quadro mostra só as
  linhas do catálogo e a versão gravada fica vazia.
- **O convite inválido:** diz para conferir o endereço ou pedir um novo convite a quem convidou, e "Entrar" fica só
  para quem já tem conta ("Já tem conta no OneJur?").
- **A caminhada** em `dev.onejur.com.br` (27ecd62, a web pela CLI da Vercel e o worker por `preparar.mjs`, porque o SSH
  do job `dev` expirou depois da migração), com dados inventados, achou e esta frente corrigiu: o CEP que
  sumia; o botão do perfil que dizia "Aprovar e continuar" sobre um perfil mudado; a dobra de configurações avançadas
  com uma forma só; a jornada 1, que parou nos passos Assinatura e Canais (414effc) e agora os atravessa. A miniatura
  em branco era a própria conferência da caminhada, que lia o canvas vazio (preto transparente) como tinta.
  A última caminhada passou inteira (2,2 min): os passos 3 a 10 no computador, com o timbrado, o CEP, "Todos", a
  equipe, a forma do escritório ligada (a ciência recusada sem a caixa e aceita com ela, gravada com `aware`), o perfil
  com a promessa recusada no campo, o roteiro ajustado e a promessa marcada no editor, até o início; e de volta, no
  celular e no computador, cada passo com a resposta escolhida, sem achado de acessibilidade, de texto nem de largura.
  Os dados inventados saíram.
- **Os testes:** `core/perfil.sql`, `core/roteiros.sql`, `core/protocolo_no_passo.sql` (29, o termo publicado pelo operador), `lawsuits/formas.sql`,
  `extensao.sql` e `tela.sql`; `promessa.test.ts`, `reply.test.ts`, `ways.test.ts`; as costuras da promessa, das viagens,
  da extensão e do navegador; a jornada 1.
- **As lições** foram para a skill `product-screen` (de volta, um passo mostra cada resposta como a opção escolhida;
  uma resposta para muitos, as exceções dobradas; o que o produto escreveu muda no lugar e é conferido enquanto se
  digita; uma conferência de muitos textos nomeia o texto e as palavras; o que o produto fez do que recebeu é usado como
  feito; o endereço vazio abre no CEP; uma lista de opções ganha "Todos" que trava o resto; um arquivo já enviado
  aparece como ele mesmo) e os exemplos para `.claude/rules/app-ux.md`; a da conferência do canvas (esperar o sinal de
  que desenhou e contar pixels opacos) foi para a skill `product-verify`. A linha TB-087 da paridade ficou marcada.

## A conta ZapSign sem o Plano de API, dita ao conectar e no caso (CA-050), 2026-12-17

Conectada a conta do piloto, a procuração foi recusada duas vezes (`provider_402`): em produção, a ZapSign responde
402 a qualquer documento de uma conta sem o "Plano de API" ("É obrigatório contratar um Plano de API para utilizá-la em
modo produção"), antes de ler o corpo. A conta aceita o token e o webhook, então a conexão passava e só o envio falhava.

- **Ao conectar:** `ZapSignProvider.apiPlanMissing` pergunta com um corpo vazio, que nunca vira documento, e
  `checkSignatureAccount` recusa a conta sem o plano (`signature_api_plan`) antes do webhook e do cofre, com o que fazer:
  contratar o plano ou conectar uma conta de teste.
- **No caso:** um 402 vira `provider_plan_missing`, e o cartão diz que falta o plano em vez de "tente mandar de novo". As
  frases da assinatura dizem a plataforma com o seu artigo ("pela ZapSign", "na D4Sign", "do simulador de assinatura"),
  em vez de "o ZapSign". O "Mandado" de um envio de novo saía ao lado da recusa que veio depois: a ilha das ações agora
  recomeça a cada envelope.
- **Os testes:** o de contrato das assinaturas (40: o plano que falta, num documento e na pergunta, que não cria
  documento) e `infra/signatures.test.ts` (3: a conta sem plano recusada antes do webhook, a com plano e o token
  recusado).

## F12, o Radar geral (0149), 2026-12-17

A oitava fatia de F12, na worktree `onejur-f12`: o mercado onde o escritório atua em números públicos, para planejar
onde atuar e sobre o que falar (MK-067, MK-068, PL-045). Só contagens, nunca uma pessoa; o Radar do módulo (MK-069) é
de F13, e o Radar ampliado (MK-083) espera o dono.

- **O pacote (54e3ef8):** `@onejur/radar` veio do ONE como estava, com o NOTICE (as fontes e a malha do IBGE) e o
  cliente `OneJur-Radar/1.0`: `OabBarSource` lê o Quadro da Advocacia do Conselho Federal só com as colunas conhecidas e
  os 27 estados, `IbgePopulationSource` lê a tabela 6579 da API de agregados, cada uma com o simulador e o teste de
  contrato com as respostas gravadas em 2026-12-03 (15 testes). `@onejur/fields` ganhou `UF_NAMES` e `isUf`.
- **O banco (0149):** `ref.radar_sources` (a última leitura de cada fonte, o que veio dela e o instante da próxima),
  `ref.radar_bar_counts`, `ref.radar_population` (o último ano, município a município) e `ref.radar_states` (os números
  de cada estado, escritos de novo quando uma fonte muda, por `private.radar_states_write`). `worker.radar_bar_saved` e
  `worker.radar_population_saved` só aceitam o que cobre os 27 estados; a OAB volta às 00:30 de Brasília do dia
  seguinte, o IBGE um mês depois; `worker.radar_source_unread` guarda o código e mantém os números, a OAB de novo em seis
  horas e o IBGE no dia seguinte. `api.radar_states` dá a qualquer pessoa de um escritório os estados contados.
- **O trabalho:** `ref.radar_read` na raia external, uma por fonte (a chave é `oab` ou `ibge`), no instante guardado,
  pela rede `worker.reconcile_radar_read` de cada tick; `apps/web/src/infra/radar.ts` dá os simuladores com
  `RADAR_FAKE=1` fora da produção e as fontes reais nos outros casos, como a regra do trabalho sem escritório pede.
- **A tela:** `/marketing/radar`, a aba Radar do Marketing: os advogados do país ou do estado (`?uf=`, pelo filtro
  `StateSelect`, pela linha da tabela ou pelo clique no mapa; o segundo clique volta ao país), os advogados por 100 mil
  habitantes e os habitantes por advogado com as fontes, o mapa em até cinco faixas (`radarView`, com as regras do ONE e
  os seus testes) e a tabela dos 27, que no celular deixa os habitantes de fora e não rola de lado. O mapa é o
  `BrazilMap` do kit, desenhado no servidor a partir de `ui/brazil-map-shapes.ts` (gerado por
  `scripts/brazil-map-shapes.mjs`; a API de malhas do IBGE não respondeu desta máquina, e os contornos são a saída do
  mesmo script no ONE): nenhuma malha nem script vai ao navegador, e a única ilha é a escolha do estado. Antes da
  primeira leitura, "Os números públicos ainda não chegaram" diz a leitura do OneJur; uma leitura que falha é dita.
- **Os testes:** `mkt/radar.sql` (26: só inteiro, só contagens, as duas firmas leem o mesmo, quem não é de escritório
  não lê nada, uma pessoa não alcança as tabelas nem as funções do trabalhador), `radar.test.ts` (13),
  `radar.costura.test.ts` (o trabalho pela fila com os simuladores, e a fonte fora do ar), as entradas
  `marketing.readRadar`, `radarDay`, `radarUfOf` e `radarView` na costura, e o nome do trabalho no console.
- **Um defeito do teste (44f3968):** os trabalhadores de teste do Funil, do Remarketing, dos Resultados e do Conteúdo
  tomavam todos os tipos do Marketing, e o tick deles rodava `ref.radar_read` com as fontes reais: um teste da CI leu a
  OAB e o IBGE e escreveu números reais que o teste do Radar leu como seus (a sessão da ZapSign avisou). Eles tomam só os
  tipos do escritório, e o teste do Radar limpa o que outro trabalhador deixou antes de ler.
- **No dev:** a CI migrou o projeto Free (0149) e entregou o trabalhador, que leu a OAB de 17/12/2026 e a estimativa do
  IBGE de 2026 no primeiro minuto (27 estados; 1.516.800 advogados, 708 por 100 mil habitantes).
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 8 passos, no computador e no celular, no claro e no
  escuro, com a sócia e com uma atendente. Achado e corrigido (327317b): o clique num estado deixava a moldura do foco
  em volta dele; os links do mapa ficam fora do teclado e sem moldura. A lição foi para `product-screen` e o exemplo
  para `app-ux.md`.

## F12, a origem do lead e o pedido de indicação (0150), 2026-12-17

A nona fatia de F12, na worktree `onejur-f12`: de onde veio cada lead, com o nome de quem indicou quando a pessoa diz,
e o agradecimento ao cliente depois do dinheiro com o pedido de indicação (MK-032, MK-033, MK-034; AT-016, AT-035 e
CA-014 junto).

- **O que já estava feito:** o anúncio (MK-032) chegou em F4 (0081: `msg.conversations.ad_referral`, a linha "Chegou por
  um anúncio" na ficha, o chip na caixa e a origem `ads` do caso em `worker.turn_apply`) e chegou ao Funil e aos
  Resultados em F12 (0136, 0142). O lead é o cartão do Funil, e o canal da pessoa se lê dos cartões dela: nenhuma pessoa
  é cadastrada na primeira palavra, como o ONE fazia.
- **A indicação pelo nome (1044d5f, 0150):** `msg.conversation_flow` ganhou `referred_by` e `referred_at`, com a regra
  do nome numa linha aparada, de 2 a 120 letras. A versão 4 de `atendimento.assunto` (o mesmo texto da 3, mais
  `indicado_por`, opcional) lê o nome quando a pessoa diz quem indicou, só o nome, nunca o dela nem o do escritório, e
  nada quando ela só diz onde viu o escritório; `referredName` e `worker.turn_apply` guardam o primeiro nome dito e
  deixam de fora marcas do mascaramento e palavras sem letra. `worker.funnel_facts` dá o nome dito nos 7 dias antes do
  assunto, o cartão abre com a origem `referral` e o nome, e o caso vem por esse canal; a ficha do contato diz "Disse em
  {dia} que veio por indicação de {nome}." O esquecimento (`private.person_forget`) apaga o nome da conversa e o do
  cartão, e fica o instante e a origem. O simulador nunca indica ninguém (`ai-stand-in.ts`), senão cada conversa de
  teste seria uma indicação.
- **A versão em vigor:** `seeds/ai/versoes_atendimento.sql` traz a 4 em vigor e só desliga a 3 quando a 4 ainda não
  existe, e a 3 ficou escrita fora de vigor em `versoes.sql`: as ferramentas que leem o texto das sementes (as
  avaliações, `avaliar --version active`, o teste do simulador) veem a 4, e um operador que voltou à 3 não é desfeito
  quando a semente roda de novo (conferido no banco embutido). O conjunto de avaliação ganhou o nome no caso da demissão
  e a checagem do vazio no da geladeira, ainda com 8 casos.
- **O agradecimento depois do dinheiro (MK-034):** quando o cliente confirma no link que recebeu a parte dele
  (`api.link_money_confirm`), o OneJur lhe agradece em nome do escritório e pede que passe o contato a quem precisar,
  dizendo que o escritório não oferece nada em troca de uma indicação. É um aviso do processo (`notice.referral_ask` em
  `msg.client_notice`, uma vez por caso, nas 24 horas seguintes, também num caso já encerrado) e não um tipo de trabalho
  à parte como no ONE: passa pelas mesmas travas dos avisos (SAIR, horário, teto do dia, janela, modelo), e não vai a
  quem parou o marketing nem enquanto uma pessoa da equipe segura a conversa.
- **Os testes:** `mkt/indicacao.sql` (30, duas firmas: o nome guardado, o primeiro que fica, o que não é nome, os 7
  dias, o cartão e o caso, a ficha, o agradecimento e as suas travas, o esquecimento, a versão em vigor),
  `referred.test.ts`, o caso do agradecimento em `notice.test.ts`, o simulador em `ai-stand-in.test.ts` e o cartão por
  indicação em `funil.costura.test.ts`; a suíte inteira do banco passou (4.986 em 170 arquivos).
- **No dev:** a CI migrou o projeto Free (0150) e entregou o trabalhador.
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): uma conversa em que a pessoa disse quem a indicou,
  aplicada por `worker.turn_apply` como o turno faria; o trabalhador do dev abriu o cartão com a origem e o nome, e a
  ficha do contato, o cartão do Funil e as Origens do mês disseram a indicação, no computador e no celular, no claro e
  no escuro, com a sócia e com uma atendente: 6 passos, nada achado. O agradecimento depois do dinheiro pede um processo
  com dinheiro pago e ficou coberto pelo teste do banco, não pela caminhada.
## A revisão independente de UI/UX das telas do OneJur (0148), 2026-12-17

- **Por quê:** testando a primeira versão, a pessoa que testa revia problemas de UI/UX que o ONE já tinha resolvido. A
  causa foi corrigida antes (o guarda e o lint das telas nas pastas do OneJur, acima). Esta revisão percorreu todas as
  telas lado a lado com as regras do ONE (o `ARCHITECTURE.md`, o histórico, `app-ux.md` e a skill `product-screen`) e
  com as capturas do computador e do celular. Os problemas que a pessoa já tinha achado foram para as sessões donas de
  cada tela e ficaram fora daqui.
- **O que achou:** 295 achados, 52 altos, 168 médios e 75 baixos. Por área: Atendimento 37, o caso 33, Biblioteca,
  Aprovações e o link do cliente 32, o kit, a casca e o console do operador 32, Início, Casos e Pessoas 31, Tarefas,
  Equipe e Números 31, Prazos, Agenda e Protocolo 30, Financeiro 28, Configurações e passo a passo 24, Marketing 17
  (feitos pela sessão do Marketing, na entrada anterior).
- **O kit:** o guarda do que foi digitado é o padrão do `Drawer` e do `Dialog` (`ui/unsaved.tsx`), com `PanelCancel` e
  `usePanel().markUnsaved()` para a mudança feita por botão; um painel que pergunta por conta própria desliga o do kit
  (`unsaved={false}`: o editor de roteiros e os quatro painéis do Marketing, até adotarem o do kit). Também entraram no
  kit: o resultado de um ato do menu (`MenuAct.outcome`), o `ConfirmButton` com tamanho, desligado e `onDone`, a leitura
  de documento que não desiste em dois minutos ("Parar de esperar"), o tom `attention`, `SectionTitle` com `hint`,
  `PhoneField` e `DocumentField` controlados com `invalidMessage`, o `CodeField` que confere uma vez nos seis dígitos, o
  `MenuButton`, a navegação da casca, o `ListBar` (ainda sem uso nas listas) e a dica do campo num `div`.
- **As telas, em uma linha cada:** Configurações (marca sem preto falso, a nota de salvo ao fechar um painel, a senha
  que confere as regras enquanto se digita, `NewPasswordField`, "Ver os planos" só com um plano à venda, `my_frame`
  `plans_on_sale`, e em Atuação a escolha das formas de protocolo por quem decide, a inscrição incluída dita no cartão e
  o ícone da assinatura em nuvem); o console do operador (a busca guardada num cookie, a trilha das contas, os
  resultados de zerar, bloquear e tirar um módulo); a casca e o kit acima; Tarefas e Números (`task_board`,
  `gestao_control_board`, `popCountsBefore`); o Financeiro (`books-gate`, o painel de lançamento, `fin_home`,
  `fin_bill`, `fin_entries` com `line_id`); Início, Casos e Pessoas (`home_cases`, `cases_list` com o passo e desde
  quando, `people_list`, `work_page`); Prazos, Publicações e Protocolo (o texto do tribunal sem HTML cru,
  `courtText`/`courtExcerpt`, a fila com o que se aprende); o Atendimento (a resposta do OneJur aprovada,
  `msg.messages.approved_by`, migração 0148, as contagens e a conversa paginadas, `team_owes_why`); o caso (as abas,
  `caso-v2` das regras, o cartão do link com o que o cliente deve, o protocolo num cartão seu, "Responde pelo caso" uma
  vez no topo com "Trocar", a peça que nunca é salva por cima de uma versão escrita no meio, `piece_save` com
  `p_base`, o hash da assinatura dobrado sob o nome); a Biblioteca e as Aprovações (a fila, o guarda do modelo, "Registrar
  na biblioteca" ao lado de cada fonte que falta, `link_marketing`), e no link do cliente o cartão "Mensagens do
  escritório", com os avisos do caso e as novidades, cada um com a sua escolha.
- **O protocolo com a main:** a escolha da forma de um advogado guarda a leitura do risco de TB-087 (d69ad8f); o diálogo
  de confirmação que a correção tinha posto no lugar pulava essa leitura e saiu.
- **Os testes:** os pgTAP de cada área tocada (fin/ 401, msg/ 461, cases/ 527, ops/ 726, lawsuits/ 393, core/ 926,
  `core/moldura` 15, `ai/autonomia` 76, a biblioteca e o link), as regras (`caso-v2` 66, `publicacao` 73, `tarefa`
  22), `trail.test.ts`, `list-bar.test.ts`, `kit-states.test.ts`, `hint-budget.test.ts`, `ready.test.ts` e
  `uses.test.ts`, e `npm run conferir` inteiro.
- **Ficam com outros donos:** o `filing_profile` que lista todos os sistemas a quem não tem inscrição nem processo
  (settings-setup-5) e o aviso passivo e a aba Perfil dos roteiros são do Onboarding; os links de Resultados e os
  eventos de perda e volta são do Marketing. **Ficam abertos**, por pedirem um dia ou mais: a leitura do contato de um
  currículo, do contrato de honorários e de um comprovante; a busca de pessoa no formulário de caso; o `TallyTile`; os
  passos do cliente; a conferência da foto no celular; o modelo do WhatsApp (o app da Meta é do dono); as respostas
  rápidas; o `ListBar` nas sete listas (muda várias telas: canvas antes); `MoneyField`, `FactGrid`, o campo de arquivo,
  `CollapsibleCard` e `ProgressBar`; e no caso o estado de cada documento com desde quando e "Enviar pelo cliente"
  (caso-12). **Decisão do dono:** o desenho das telas vazias, no canvas "OneJur · Desenhos das telas vazias"
  (https://claude.ai/artifact/BL798EmFGZSgHR6a5wNCvD), com a opção A recomendada.
- **A varredura das telas** no build de produção, contra o banco de dev com a 0148: 296 vistas (dois escritórios
  inventados, no computador e no celular, e as páginas públicas), sem erro de HTTP, de console ou de página, e sem
  página mais larga que o celular. Ela achou que o código de seis números se envia sozinho e as jornadas ainda
  apertavam "Confirmar" depois: `answerFactor` (`e2e/apoio/inventados.ts`) só aperta quando a página ainda está no
  fator.

## O que a revisão de UI/UX deixou com o passo a passo: os sistemas de quem não tem tribunal, o perfil no Atendente e o guarda do editor, 2026-12-17

A revisão independente da mesma data (a entrada acima) deixou com esta frente a metade do banco de settings-setup-5, a
aba Perfil do Atendente (atendimento-7) e a troca do guarda próprio do editor de roteiro pelo do kit, que chegou à
main com ela (`ui/unsaved.tsx`). Sem migração numerada.

- **Os sistemas perguntados (settings-setup-5):** `api.filing_profile` listava todos os sistemas que o OneJur conhece
  a quem nada nomeava um tribunal (nem os estados do escritório, nem uma inscrição, nem um processo), e um advogado de
  Minas escolhia a forma no Projudi de Goiás e no eproc de São Paulo. Agora não lista nenhum, e diz em `owed` se a
  forma da pessoa ainda é devida. `core.my_filing` (em `private.setup_owed`) nasce só onde um tribunal dos estados do
  escritório ou das inscrições da pessoa tem um sistema da tela do OneJur (`ref.screen_systems`), com os gatilhos que
  já havia em `core.firm_operation` e `core.bar_registrations`; um sistema que só um processo traz é perguntado no lugar,
  como antes. O passo Protocolo e o cartão de Atuação dizem, a quem advoga e não tem sistema, que protocola à mão e que
  o OneJur pergunta a forma quando houver um (`setup.filing_no_systems`), e o passo fica feito sem nada a escolher.
- **O perfil no Atendente (atendimento-7):** a aba Perfil mostra, abaixo do nome do atendente, o perfil em uso ("Como o
  escritório fala com os clientes"): o tratamento, o tom, as mensagens, como o escritório se apresenta, o que diz fora
  do horário, o que o OneJur evita e os casos que cada área aceita e não aceita, com "Em uso desde" na cabeça. Quem
  administra a conta muda o perfil por "Mudar o perfil", num painel com o próprio editor do passo 7, conferido
  enquanto se escreve, e o perfil salvo vale na hora (`api.save_personality`, lido por `readFirmPersonality`). Sem
  "Pedir uma mudança", como o dono pediu para o passo. Antes de haver um perfil em uso, a cabeça da página já diz o que
  segura o OneJur, com o passo, e o cartão não aparece.
- **O guarda do editor de roteiro:** o editor deixou a pergunta própria e fecha pelo guarda do kit; uma linha incluída
  ou tirada por botão conta como mudança (`UnsavedWhen`, do kit), e "Fechar" é o `PanelCancel`, que alcança o rodapé do
  `Drawer` desde 85b2bd3.
- **Os testes:** `core/` 875 (`protocolo_no_passo` 32, com quem não tem tribunal nomeado sem sistema nem pendência, e
  `passo_a_passo` 64), `lawsuits/` 393 e `ops/` 726; as 38 costuras (1081), com `identidade.readFirmPersonality` na
  tabela das viagens; as regras de texto, os catálogos, o orçamento das dicas e o kit.
- **A caminhada** em `dev.onejur.com.br` (ba3e507, que um deploy anterior a defada2 tinha substituído), com dados
  inventados, passou inteira: Atuação de um escritório só de Minas, sem sistema nem pendência, e de Goiás, com o Projudi
  e a forma devida; a aba Perfil com a promessa marcada no campo, a pergunta do guarda ao sair, o perfil salvo (versão
  2, tom formal, `core.personality_edited`); o editor de roteiro perguntando ao fechar depois de uma linha incluída; e a
  aba no celular, escura, na largura. Os dados inventados saíram.
- **Ficam esperando o dono:** o desenho das telas vazias (atendimento-22), no canvas da revisão.

## F12, o pedido de conteúdo em texto (0151), 2026-12-17

A décima fatia de F12, na worktree `onejur-f12`: uma pessoa do escritório pede ao OneJur uma peça do Conteúdo com as
próprias palavras, e o OneJur a escreve, confere e desenha como as que vêm das conversas (MK-082, MK-A08).

- **O pedido (78ff8b0, 0151):** "Pedir uma peça" fica ao lado de "Ajustes do conteúdo" para quem age no Conteúdo, e no
  estado vazio do quadro quando ele está vazio (então só ali). O endereço `?pedir=1` abre um painel lateral com o texto
  (de 10 a 1000 letras, a dica lembrando que a peça vai a público), o formato (o OneJur escolhe, carrossel, post ou
  story; o story só no Instagram), a rede quando o escritório tem as duas, a área quando há mais de uma e o dia, com o
  próximo dia livre já posto (`requestDay` em `packages/rules/src/conteudo.ts`: de depois de amanhã a 60 dias, nos
  dias úteis salvo quando o ritmo do escritório inclui o fim de semana, uma peça por dia). `mkt.content_pieces` ganhou
  `request`, `requested_by` e `format_asked`, com a regra de que só uma peça de origem `pessoa` tem pedido.
  `api.content_piece_request` confere tudo de novo, recusa um dia já tomado, grava a auditoria
  `mkt.content_requested` e põe na fila `mkt.content_write`; o título é a primeira frase do pedido (`requestTitle`).
  No painel da peça, "De onde veio" diz quem pediu, em que dia, e as palavras do pedido.
- **A IA:** a versão 7 de `conteudo.pauta` (`seeds/ai/versoes_conteudo.sql`, com a 6 escrita fora de vigor em
  `versoes.sql`) escreve no formato pedido e trata do que a pessoa pediu dentro da regra da OAB, sem inventar fato para
  atender ao pedido. O trabalhador recusa uma resposta em outro formato (`pautaOf` com o formato pedido, e
  `worker.content_written`) e o trabalho tenta de novo. O conjunto de avaliação ganhou o story pedido, com 6 casos.
- **O substituto da IA:** a pauta do simulador não tinha slides, então num escritório nos simuladores nenhuma peça era
  escrita. Agora ele escreve 4 slides num carrossel e 1 num post ou story, no formato pedido.
- **Fica de fora:** o reel e o story animado esperam o vídeo (MK-079), por isso o painel não os oferece.
- **O kit (85b2bd3):** o `PanelProvider` do `Drawer` passou a cobrir o rodapé, onde um `PanelCancel` não fazia nada, e
  os quatro painéis do Marketing (ajustes do Conteúdo, etapas do Funil, regra do Remarketing, segmento) fecham pelo
  guarda do kit, com `UnsavedWhen` para o que um botão mudou; as doze palavras das perguntas próprias saíram.
- **Os testes:** `mkt/conteudo_pedido.sql` (33, duas firmas), `mkt/conteudo` (107), as regras de `conteudo.test.ts`
  (29), a costura do Conteúdo com a resposta no formato errado tentada de novo, `ai-stand-in.test.ts`, as avaliações
  (7 de 7); a suíte inteira do banco (5.104 em 172 arquivos), `test:costura` (1.083 em 38 arquivos) e os testes da web
  (768) passaram.
- **No dev:** a CI migrou o projeto Free (0151) e entregou o trabalhador.
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): a sócia de um escritório com Instagram e LinkedIn
  pediu um story na área Família; o banco guardou o pedido, quem pediu, o formato, a rede e o dia; o trabalhador do dev
  escreveu um story de um slide, conferiu pela OAB e desenhou a arte de 1080 por 1920, e a peça chegou à validação; o
  dia tomado saiu dos livres e foi recusado; o painel perguntou antes de fechar com o texto escrito; a advogada também
  vê o pedido; no claro e no escuro, no computador e no celular. Ela achou o quadro vazio oferecendo "Pedir uma peça"
  duas vezes, no topo e no estado vazio: corrigido (5ddb590) e caminhado de novo, 12 passos, nada achado.

## F12, a varredura do que o desenho resolveu e das regras das Artes e do Conteúdo, 2026-12-17

A décima primeira fatia de F12, na worktree `onejur-f12`: cada item da paridade que a versão nova resolvia pelo desenho
ou que trazia uma regra das Artes e do Conteúdo foi conferido no código e no teste, e o que faltava foi feito (MK-035,
MK-A12 a MK-A19, MK-A24 a MK-A30, e as correções do Site da seção F12 do plano).

- **Um lead, uma regra (9da8cc6):** o Hoje contava os leads novos como pessoas criadas no período, e o Funil e
  Resultados contavam os cartões do Funil. `private.funnel_leads` é agora a regra de todos (os cartões abertos no
  período, numa área do escritório ou de um módulo que ele tem), lida por `api.home_numbers`, pelo quadro do Funil (o
  topo e as origens do mês), pelo alcance do mês e por `api.marketing_results`. `mkt/um_lead.sql` (12) prova que os
  três contam os mesmos leads no mês, também por canal (o Site com o seu, a agência como indicação sem área
  escolhida), que um módulo que o escritório deixou de ter sai da conta e que a firma B conta só os seus. A costura do
  Funil ganhou a conversa que veio de um anúncio e em que a pessoa também disse quem a indicou: o cartão abre pelo
  anúncio e o caso que o OneJur abre pela conversa vem com a origem e o canal do anúncio (MK-A13, MK-A16).
- **Uma leitura das perguntas:** o Conteúdo e o site já liam pela mesma leitura da semana de cada área
  (`mkt.asked_topics`, única por área e fim do período); `mkt/uma_leitura.sql` (8) prova que quem pede primeiro abre a
  leitura e o outro a encontra pronta, sem pedir de novo à IA (MK-A15).
- **As tarefas do site medidas (c75a40c):** os conjuntos de avaliação de `site.pagina` (4 casos), `site.secao` (3) e
  `site.artigo` (3), cada mensagem montada pelas funções do produto. Rodados com a chave: as primeiras versões passaram
  8 de 10 no Haiku, com uma página e um artigo sem espaço (`output_truncated`) e a descrição de um artigo acima dos
  155 caracteres que o leitor guarda, também no Sonnet. As segundas versões da página e do artigo
  (`seeds/ai/versoes_site.sql`, com espaço para 4000 tokens e a descrição pedida em até 150; as primeiras ficaram fora
  de vigor em `versoes.sql`) passaram 10 de 10 duas vezes no Haiku, a menos de um centavo de dólar a rodada. O Sonnet
  passou a página e a seção por cerca de dez vezes o custo, e o Haiku fica o modelo das três. `site.pautas` segue sem
  conjunto, porque nenhum código a chama (MK-A14).
- **O que já estava feito e só foi conferido:** o apagamento de uma pessoa alcança o cartão do Funil e a sua linha do
  tempo (`mkt/funil.sql`, MK-A12); os arquivos do site abertos inteiros no disco da borda, com só o manifesto no banco
  (`site-disk.test.ts`, MK-A17); as regras das Artes (o rótulo de duas linhas recusado, a versão do leiaute no hash do
  slide, o número citado nunca sozinho numa linha, os textos dos cartões numa coluna, o nome do arquivo cortado em 40,
  a largura medida da fonte presa ao seu hash, o encaixe conferido antes da arte; MK-A18, MK-A28, MK-A29) e as do
  Conteúdo (os tamanhos de cada texto e as palavras do título com a pontuação na pauta em vigor, a mudança de um
  advogado zerando as rodadas da arte; MK-A19, MK-A24, MK-A25, MK-A27); as Retomadas no lugar do seguimento de 0207
  (MK-035); a lição de MK-A30 no harness.
- **As correções do Site:** o encaminhamento guarda o assunto à parte de como ele acabou, e não há assunto "fechado";
  enquanto o escritório não está preparado o turno não responde a um contato novo e não lê assunto, e a mensagem
  seguinte da pessoa, com o escritório pronto, lê o assunto e abre o cartão com a origem Site da saudação (MK-A26); o
  funil de um lead só diz "O lead de {mês} chegou a {etapa}".
- **Os testes:** a suíte inteira do banco (5.128 em 174 arquivos), `test:costura` (1.085 em 38 arquivos), os testes de
  `@onejur/ai` (56) e as avaliações (7 de 7 com o substituto) passaram.
## Os desenhos das telas vazias, 2026-12-17

- **Por quê:** a revisão independente achou que a regra das telas pede um desenho onde uma seção ainda não tem nada, e o
  OneJur não tinha nenhum: as seções vazias mostravam um ícone e duas linhas sobre o branco. Os desenhos do ONE vinham
  do modelo comprado, que o OneJur não usa. A decisão foi do dono, no canvas "OneJur · Desenhos das telas vazias": a
  opção A, doze desenhos de traço feitos para o OneJur, na cor principal, sem licença.
- **O kit:** `ui/illustrations.tsx` desenha os doze (casos, conversas, prazos, tribunal, biblioteca, aprovacoes,
  tarefas, financeiro, equipe, funil, numeros, fila) com as cores das fichas: o traço na principal, o fundo redondo a
  7% da principal sobre o papel, as formas no papel e a 12%, de modo que o escuro os desenha no próprio cartão. As cores
  vão no próprio desenho, nunca como classes: a folha de estilo é a mesma do site público e medida nele, e as classes
  novas passavam o CSS da página inicial do site de 15 kB (`budgets.json`). A varredura do Tailwind lê cada palavra do
  arquivo, atributos e comentários: o livro inclinado da biblioteca usava o atributo que gira uma forma, cujo nome é
  também o de uma classe, e isso pôs a regra dela e as suas variáveis em todas as páginas; ele é escrito pelos quatro
  cantos, e a folha de estilo ficou igual à da main. `EmptyState` ganhou `illustration` e
  `layout="row"`: o desenho sobre as palavras, no centro, num cartão ou numa coluna, e ao lado delas numa faixa baixa,
  com as classes que as telas já usam. A página `/kit` mostra os doze e as duas formas.
- **As telas:** 117 estados vazios passaram ao desenho do seu assunto, nas listas, nos cartões do caso (em faixa), no
  quadro de tarefas e da Controladoria, nas metas, no Funil, na agenda, no Início, nas Configurações, no tribunal de
  teste e nos consoles do operador. Ficaram com o ícone os estados de permissão, de porta fechada (os livros não
  abertos), de ato feito (a assinatura em vigor, a conta apagada) e de pacote que sumiu. O painel de leitura do
  Atendimento e das salas só leva o desenho enquanto a lista ao lado tem o que escolher, para não haver dois.

## A leitura dos honorários do contrato, 2026-12-17

Na worktree `onejur-simuladores`, a pedido do usuário ("pode fazer a leitura dos honorários do contrato"), FI-042: o
OneJur lê os honorários escritos no modelo de contrato do próprio escritório e preenche com eles o passo de honorários
da configuração e os termos do Financeiro.

- **O banco (0152):** `fin.fee_terms_readings`, uma linha por escritório: o modelo lido (o id, o nome e o hash do texto),
  o estado (`waiting`, `read`, `not_contract`, `failed`), os honorários lidos, os campos lidos e os que caíram, e a nota.
  O gatilho de `docs.models` põe na fila `fin.fee_terms_read` quando o contrato padrão do escritório entra, muda ou sai,
  só num escritório que mantém os livros no OneJur e até `fee_terms_readings_per_day` (20) leituras por dia
  (`private.fee_terms_read_due`). Quem decide pede de novo por `api.fee_terms_read_ask` ("Ler de novo"), nunca numa
  visita, com a auditoria `fin.fee_terms_read_asked`. O trabalhador lê por `worker.fee_terms_read_target` e grava por
  `worker.fee_terms_read_done`: cada valor é conferido contra os campos de `fin.fee_terms` e os seus limites, e um
  contrato que mudou durante a leitura é lido de novo. O reconciliador `worker.reconcile_fee_terms_reading` põe de
  volta na fila a leitura que perdeu o trabalho, encerra como falha a que esperou mais de uma hora e lê o contrato que
  nunca foi lido. `api.fin_money_settings` ganhou, para quem decide, o contrato em vigor e a leitura.
- **A regra:** `@onejur/rules/leitura-de-honorarios`, o porte de `fee-terms-reading.ts` do ONE: o trecho do contrato que
  vai à IA, e a leitura da resposta, que guarda só o valor que as palavras do contrato dizem (dinheiro, percentual em
  algarismos ou por extenso, contagem), com os percentuais arredondados a centésimos. A tarefa
  `financeiro.honorarios.leitura` já tinha versão publicada; a resposta só preenche alguma coisa quando a IA terminou
  sem aprovação pendente nem sombra.
- **As telas:** no passo "Assinatura" da configuração e no cartão do dinheiro do Financeiro, uma linha diz em que pé está
  a leitura, com "Ler de novo". Os campos lidos abrem preenchidos com "Lido do contrato" até a pessoa escrever por cima,
  e um valor lido que o passo não pergunta (mensalidade, audiência, multa) entra à vista. No Financeiro, o botão do
  painel vira "Conferir os termos lidos". A leitura só propõe: os termos em vigor seguem os salvos até quem decide
  salvar, e a linha some quando os termos são confirmados depois da leitura.
- **O substituto da IA:** lê do contrato a entrada, as parcelas e o percentual de êxito pelas frases que os nomeiam,
  para que um escritório nos simuladores também veja a leitura.
- **Um defeito de fbb8597, corrigido:** `configurar/fees-data.ts`, que roda no servidor, importava `SETUP_FEES` de
  `setup-fees.tsx`, um módulo de cliente, e recebia só a referência. A página da configuração quebraria para quem
  decide num escritório que mantém os livros. O formato foi para `setup-fees-shape.ts`, que não é de cliente.
- **Os testes:** `fin/leitura_dos_honorarios.sql` (21, duas firmas), as regras da leitura (6), `ai-stand-in.test.ts`
  (8), a costura com `financeiro.askFeeTermsReading`, e o nome do trabalho no console do operador.

## Mais de uma parte contrária, 2026-12-17

Na mesma worktree, a pedido do usuário, com a tela "Editar processo" ("aqui deve ser possível adicionar mais de 1 parte
contrária"): um processo pode ser contra mais de uma parte (TB-016).

- **O banco (0153):** `lawsuits.lawsuits.other_opponents`, uma lista de até nove partes além da primeira, que nunca
  existe sem ela. A primeira segue em `opponent_name` e `opponent_doc`, de modo que tudo o que lia a parte contrária
  segue lendo a principal. `private.lawsuit_opponents` dá todas, em ordem. `api.lawsuit_save` recebe a lista (ou a
  forma antiga, de uma só), tira as linhas em branco, pede o nome de cada uma quando há mais de uma, aceita no máximo
  dez e só CPF ou CNPJ como documento. `api.case_lawsuits` lê todas. A impressão digital do pacote
  (`private.lawsuit_fingerprint`) as inclui só quando há outras, e nenhum pacote já montado é montado de novo por isso.
  O roteiro da audiência nomeia todas.
- **A peça:** `[[RE]]` lista cada parte com o seu CNPJ ou CPF (`@onejur/rules/peca`), e os fatos que a IA lê levam
  `partes_contrarias`.
- **O protocolo:** a folha do tribunal (`api.package_sheet`) e o que o robô envia (`worker.screen_to_send`) levam
  `defendants`. O robô digita cada uma como `reu.N`, a primeira como a companhia aérea num caso do passageiro e as
  outras só como réu. O MNI põe cada uma no polo passivo, uma pessoa pelo CPF. A folha de protocolo dá um grupo por
  réu, "Réu N: nome" quando há mais de um.
- **A tela:** em "Editar processo", uma linha por parte, com o nome e o CPF ou CNPJ; "Adicionar outra parte contrária"
  ao pé da lista; "Tirar" ao lado do nome de cada uma quando há mais de uma. As linhas recomeçam do que está salvo
  cada vez que o formulário abre. O cartão do processo mostra "Partes contrárias", uma por linha.
- **Os testes:** `cases/processo_planejado.sql` (de 16 para 25: a ordem, a linha em branco, o nome, o limite, o
  documento, a forma antiga, a impressão digital e a regra da tabela), `peca.test.ts` (8), a folha, o robô e o MNI com
  mais de um réu (85 nos seis arquivos do tribunal), e a costura de "Editar processo" com a lista.
- **As duas fatias juntas:** a suíte inteira do banco rodou com 5.117 asserções em 173 arquivos e uma falha, a leitura
  dos honorários, que contava as execuções por uma coluna que `ai.runs` não tem (`created_at` no lugar de
  `started_at`); corrigida, ela passou sozinha (21 de 21). `test:costura` (1.088 em 38 arquivos, a tabela das viagens
  de novo com a folha de exemplo que faltava `defendants`), os testes da web (773) e as regras passaram.
## O caminho do caso desenhado, 2026-12-17

- **Por quê:** testando o OneJur, o usuário viu o caminho do caso como uma fila de fichas iguais, com "feito" e "agora"
  escritos ao lado, e lembrou que no ONE ele era desenhado, de modo que se sabia a etapa atual num olhar. A lista de
  paridade dizia o mesmo: CA-015 e CA-021 estavam feitos só em parte. O desenho é o do canvas "O caso em abas", já
  aprovado pelo dono no ONE, por isso volta sem canvas novo.
- **O kit:** `ui/progress-steps.tsx` traz `ProgressSteps`, `ProgressBar` e `ProgressNow`. Os passos vão de lado a lado
  a partir do tablet, cada um uma marca com o seu ícone sobre uma linha preenchida até o passo em curso; o passo em
  curso fica na cor da espera, com um anel, os feitos na cor principal, os que faltam só com o contorno, e um passo
  onde o caminho parou fica cinza, com um X. No celular aparecem "Etapa 2 de 9: Documentos", o caminho em pequeno e
  "Ver as etapas", que abre os passos um sob o outro. `ProgressNow` diz com quem a coisa está, em negrito, a frase do
  que acontece e desde quando. As cores que a folha de estilo não tem como classe vão no próprio elemento: a folha
  cresceu 7 bytes e a página inicial do site segue em 15,0 kB. A página `/kit` mostra as três peças.
- **As telas:** o cartão "O que acontece agora" de `/casos/[id]` abre no caminho, cada passo levando ao cartão onde ele
  se faz (o link do cliente, os documentos, os papéis, as peças, o protocolo, as audiências, as publicações, o
  dinheiro), e diz com quem o caso está com a frase do passo; um caso no tribunal diz que o OneJur acompanha as
  publicações e os prazos, um encerrado mostra todos os passos feitos e um que não seguiu diz que parou. A lista de
  `/casos` mostra o caminho em pequeno sob a etapa de cada caso, no computador e no celular.
- **O que falta da paridade:** os passos do tribunal (audiência, sentença, pagamento) pedem os fatos das ações à regra
  do caso, e até lá um caso no tribunal fica em Distribuição; as vezes do cliente agrupadas numa linha e o que o
  OneJur fez há pouco, do cartão do ONE, também faltam.
- **A folha de estilo, corrigida no mesmo dia:** a lista dos passos no celular usava uma classe de recuo que nenhuma
  outra tela usava, 48 bytes a mais na folha. Nesta máquina a página inicial do site seguiu em 15,0 kB, mas o CI a
  mediu em 15,1 kB e parou: ele mede a mesma folha um pouco acima, e a main já estava no limite. O recuo foi para o
  próprio elemento e a folha voltou a ser igual à da main. Antes de usar uma classe que a folha ainda não tem, conte
  com o CI medindo acima desta máquina.

## F12, os números do Marketing que abrem Casos e o Remarketing na conversa, 2026-12-17

Na worktree `onejur-f12`, o que a sessão de Otimização deixou com o Marketing ao fechar as telas vazias: os links de
Resultados que abrem `/casos` com o período e a origem (marketing-6), e a perda e a volta do Remarketing na conversa
(atendimento-19).

- **Os números que abrem a lista de Casos (b725a70):** "Casos fechados" de Resultados, o "N casos fechados" de cada
  canal e o "Ver em Casos" de "Caso aberto" no Funil abrem `/casos` com um corte do mesmo tamanho do número. O corte
  ganhou três partes. `fechados-AAAAMMDD-AAAAMMDD` pega o caso aberto naqueles dias que não foi recusado nem trazido.
  `funil-AAAAMMDD-AAAAMMDD` pega o caso que um cartão ganho naqueles dias virou. `canal-k1-k2` vai pelo canal guardado
  no caso, com `none` para sem origem. O chip diz, por exemplo, "Fechados de 01/11/2026 a 30/11/2026 · Canal Anúncio ·
  Sem os casos de teste". A lista abre na visão "Todos", aberta ou encerrada, que não é aba e só aparece quando o
  endereço a pede. Uma regra só diz o que é caso fechado: `private.results_case_closed`, lida por
  `api.marketing_results` e pelo corte (`private.gestao_case_cut_ok`). `api.cases_counts` conta `todos`. Sem uma área
  de módulo escolhida, a Indicação abre também os casos de agência (`channelCaseKeys`), como a linha os conta.
  "Honorários recebidos" fica sem link. A lista de lançamentos não tem corte de período e categoria, e um corte de
  Casos pelos honorários mostraria um dado dos livros a quem não os lê.
- **O Remarketing na conversa (1fa0393):** o fio da conversa diz três coisas:
  - a perda pelo silêncio: "Sem resposta depois da última mensagem de remarketing. O OneJur moveu o cartão para
    Perdido · Sem resposta". A própria linha traz "Desfazer" enquanto a perda pode ser desfeita, fora de uma visita e
    sem outro cartão aberto da área. A pergunta antes de desfazer diz o que muda;
  - a volta, quando a pessoa responde: "A pessoa respondeu. O OneJur voltou o cartão para Novo contato";
  - quem desfez e para onde o cartão voltou.

  `api.conversation_thread` junta aos eventos da conversa os do cartão dela, e a volta e o desfazer guardam a etapa no
  evento. A caixa de entrada dizia "Retomada 2 de 3" e passou a dizer "Mensagem 2 de 3 de remarketing" (o dono, em
  2026-12-16: tudo diz Remarketing).
- **Os testes:**
  - `mkt/resultados_casos.sql` (14): o número e a lista do mesmo tamanho, cada canal, a Indicação com a agência, o
    cartão ganho, o mês anterior vazio e a firma B;
  - `mkt/remarketing_na_conversa.sql` (8): a perda com Desfazer, a visita sem ele, a firma B, quem desfez e a volta;
  - `mkt/remarketing.sql`, com a etapa na volta;
  - o corte e os seus rótulos em `controle.test.ts`, e `resultsDays` e `channelCaseKeys` em `results.test.ts`;
  - a suíte inteira do banco (5.150 asserções em 176 arquivos), `test:costura` (1.087 em 38) e os testes da web
    (770).
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 8 passos, no computador, no escuro e no celular.
  Resultados com 4 casos fechados abriu a lista com 4. A linha de Anúncio abriu 3, o encerrado entre eles. "Ver todos"
  tirou o corte. O Funil abriu o caso que o cartão virou. A conversa mostrou a perda com Desfazer, a pergunta e quem
  desfez. A primeira volta achou quatro defeitos, corrigidos em 3bb22b1, e a segunda passou sem nenhum:
  - Depois de qualquer ato, a tela de atendimento desenhava a conversa duas vezes. O rolo da conversa e o campo de
    escrever, irmãos no mesmo cartão, tinham a mesma chave, `thread.id`. A cópia velha seguia oferecendo Desfazer
    depois de a perda ter sido desfeita.
  - A linha do que segura "Responder" ficava com uma palavra por linha ao lado das abas. Agora tem ao menos 14rem e
    desce para baixo delas.
  - O chip do corte não quebrava e empurrava a página do celular para o lado. O `Chip` do kit ganhou `wrap`.
  - "Nenhum custo pago" saía do cartão. Um valor em palavras quebra nos espaços, e um valor com número continua sem
    quebrar.

  Nenhuma das correções acrescenta uma classe à folha de estilo; medido com e sem elas, a folha ficou do mesmo tamanho.
- **Fica com o usuário:** MK-A11 (U4), como os grupos do menu se abrem. A recomendação é o título do grupo não ser
  clicável e as visões terem o nome completo. Esperam o dono ou F13: D11, D36, o canvas de D37, o app e o parecer da
  Meta, D38 e D39, MK-069, MK-070 a 072, MK-084 e MK-021 a 028.
## Os passos do tribunal no caminho do caso, 2026-12-17

- **Por quê:** com o caminho desenhado, um caso no tribunal ficava sempre em Distribuição, porque a regra do caso só
  conhecia os estágios de antes do tribunal. No ONE, o caminho seguia o que as ações mostram.
- **A regra (`caso-v3`):** um caso no tribunal fica na Audiência enquanto nenhuma foi realizada ou outra está marcada
  à frente. Passa para a Sentença depois da audiência realizada, para o Pagamento quando sai a decisão dita sentença
  (com ou sem audiência antes) e para o Encerrado quando sai uma publicação de pagamento. `worker.case_facts` lê, só
  das publicações em vigor, a última audiência realizada, a primeira sentença e o primeiro pagamento publicados. O
  "desde quando" de um caso no tribunal continua sendo o dia em que ele entrou lá, que é o que o quadro da
  Controladoria e os recortes contam. O topo diz, em cada passo, o que o processo espera.
- **A migração 0154:** os mesmos fatos dão agora outro estado sem que nenhum fato se mova. Por isso o estado de cada
  caso no tribunal escrito por uma regra anterior fica devido de novo dez minutos depois, para que o trabalhador desta
  entrega já seja quem o lê. Até lá, o topo de um estado antigo diz o tribunal, e não o protocolo.
- **Os testes:** a regra em testes de tabela (os quatro passos, a sentença sem audiência, o "desde quando" e quem tem
  o caso) e o pgTAP de `caso_o_que_espera` com os três fatos e a outra firma, que não lê nada da primeira.
## A petição inicial enviada pronta, 2026-12-17

- **Por quê:** o usuário mostrou um caso tão específico que nenhum modelo serve. O cartão Peças dizia que o OneJur
  não escreveu a petição por falta de modelo, e o único caminho era mandar um modelo para a biblioteca. O advogado já
  tinha a inicial escrita e não havia onde colocá-la.
- **O que mudou:** o sócio ou o advogado envia a inicial pronta, em PDF ou Word (até 30 MB), em qualquer processo
  planejado que não esteja sendo protocolado. O botão "Enviar a petição pronta" fica ao lado de "Pedir de novo" quando
  a peça não foi escrita ou foi deixada de lado, ao lado de "Escrever a petição" num processo ainda sem peça, e como
  ação discreta no pé de qualquer outra peça. Enviado o arquivo, ele passa a ser a petição do processo:
  - o que o OneJur escrevia para, e as versões dele ficam para leitura;
  - uma aprovação antiga e um PDF já emitido deixam de valer;
  - o que o OneJur perguntou ao cliente sobre o próprio texto, ainda sem resposta, deixa de ser perguntado;
  - o trabalhador faz o PDF (`lawsuits.piece_receive`, na raia `render`): um PDF fica como veio, byte a byte, e um
    Word vira PDF pelo conversor do trabalhador;
  - o PDF emitido é o que o pacote de protocolo leva, e o pacote começa sozinho onde o escritório deixa;
  - o caso diz "Petição enviada pronta por" quem e quando, e a linha do tempo registra o envio.

  Um arquivo que não serve volta ao advogado dizendo por quê (não lido, grande demais, Word que não virou PDF), com
  "Enviar outro arquivo". "Pedir de novo" devolve a escrita ao OneJur.
- **Um arquivo trocado no meio:** o resultado do trabalhador vale só para o arquivo que ele leu. Se o advogado manda
  outro enquanto o primeiro vira PDF, a resposta atrasada do primeiro não muda nada, e o segundo é feito na vez dele.
- **A migração 0155:** `lawsuits.pieces` ganha `source_file_id`, `sent_by`, `sent_at` e o estado `receiving`, com as
  três falhas novas. A finalidade de arquivo `petition_source` guarda o original por 24 horas depois de medido, e o
  PDF emitido fica como o de uma peça do OneJur.
- **As funções:** `api.piece_send_reserve` e `api.piece_send_finish`, `worker.piece_receive_target` e
  `worker.piece_received`. O reconciliador pede de novo o trabalho que caiu e, depois de um dia sem trabalho, devolve
  a peça ao advogado. `api.piece_revise` limpa o envio, `worker.case_facts` lê a peça recebendo como aprovada (o caso
  diz que a petição está sendo emitida) e o resumo da audiência não lê o fato de uma petição enviada pronta.
- **Os testes:**
  - `cases/peticao_pronta.sql` (38): quem envia, o tipo, o tamanho, o processo sendo protocolado, a limpeza, o PDF
    emitido, a resposta atrasada de um arquivo trocado, a recusa, o pedido de novo, o reconciliador e a firma B, que
    não lê nem envia nada;
  - a costura dos dois comandos em `viagens.costura.test.ts` e o nome do trabalho no console;
  - a suíte inteira do banco (5.221 asserções em 178 arquivos), `test:costura` (1.093 em 38) e os testes da web
    (776).

## F12, as outras visões de Pessoas num menu (MK-A11), 2026-12-17

Na worktree `onejur-f12`, com a U4 que o usuário aceitou como recomendada: o título de grupo não se escolhe e cada
visão tem o nome completo. O OneJur novo ainda não tinha o menu das outras visões de Pessoas (parte de MK-021), e ele
nasceu já assim.

- **A tela (784f530):** ao lado da busca de Pessoas, "Visões" abre as outras visões da lista em dois grupos:
  - "Pessoas": Todas as pessoas, Com caso em andamento, Sem caso em andamento e Não querem marketing;
  - "Estado do cliente": Clientes ativos, Inadimplentes e Ex-clientes.

  O título de cada grupo é só um rótulo. Cada visão diz quantas pessoas tem, a escolhida fica marcada e o botão passa
  a ter o nome dela. Os quatro cartões do funil seguem acima da lista, e escolher um troca a visão do menu.
  "Inadimplentes" só aparece com os livros abertos.
- **O banco:** `private.people_view_ok` é a regra única de cada visão, lida por `api.people_list` e por
  `api.people_counts`, de modo que cada contagem abre uma lista do mesmo tamanho. O estado do cliente é o do chip da
  linha: inadimplente quando os livros abertos dizem que uma conta venceu, senão ativo com caso em andamento, senão
  ex-cliente. `api.people_counts` conta todas as visões, e as inadimplentes só com os livros abertos (antes, nulo).
- **Os testes:** `cases/pessoas_visoes.sql` (16, duas firmas): cada visão, as contagens iguais às listas, as
  inadimplentes antes e depois de abrir os livros, os três estados que somam os clientes e nada de outra firma. A
  suíte inteira do banco passou (5.199 asserções em 178 arquivos), e também `test:costura` (1.091) e os testes do
  domínio. A folha de estilo foi medida com e sem a tela nova e ficou do mesmo tamanho.
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 7 passos, no computador, no escuro e no celular. Os
  grupos têm só as suas visões, com os números certos. "Com caso em andamento" abre 2, e "Não querem marketing" e
  "Ex-clientes" abrem a sua pessoa. Com os livros abertos, "Inadimplentes" aparece e a cliente que deve sai das
  ativas. O cartão Leads e "Todas as pessoas" trocam a visão. Um achado, corrigido em 8f4c8a4 e 1b170cf: no celular,
  "Visões" dividia a linha com a busca e espremia o campo. O formulário tem agora ao menos 16rem, e o botão desce.
- **Fica de MK-021:** "Quem o escritório atende", as oito contagens depois da lista, e o anel em cada cartão do funil.

## Os anexos do processo e o caminho que segue o caso, 2026-12-17

- **Por quê:** o usuário enviou cinco arquivos pelo "Enviar a petição pronta" de um caso: a inicial e as provas. Cada
  um tomou o lugar da petição, e o processo ficou com um PDF de duas páginas, a última prova enviada, sem o texto da
  peça e sem as outras provas. O PDF veio byte a byte como foi enviado: faltava onde pôr as provas. Na mesma tela, o
  caminho do caso seguia em Documentos com a petição já emitida, porque o passo antes do tribunal vinha só do estágio
  do caso, que não muda até o protocolo.
- **Os anexos:** o sócio ou o advogado anexa ao processo as provas e os documentos que vão com a petição, vários de
  uma vez, em PDF ou foto (até 30 MB cada), pelo "Anexar provas e documentos" do cartão Peças. Cada anexo:
  - fica em `lawsuits.attachments` na ordem em que chegou, com o nome do arquivo ou o que o advogado escreveu;
  - é medido como qualquer arquivo, e o cartão diz quantas páginas tem, se é foto, se ainda está sendo lido ou se foi
    recusado;
  - entra no pacote de protocolo como prova, depois dos documentos do cliente, e o pacote é conferido de novo quando
    um anexo é guardado ou tirado (`private.lawsuit_fingerprint` passa a ler os anexos);
  - sai pelo menu da linha, "Tirar do processo", e o arquivo vai junto; um arquivo que o processo ainda tem nunca é
    recolhido.

  Nada se anexa nem se tira enquanto o processo está sendo protocolado. A linha do tempo do caso registra cada anexo.
- **A troca da petição pede confirmação:** num processo que já tem petição, o arquivo escolhido em "Enviar a petição
  pronta" só segue depois de "Trocar a petição", com a frase de que as provas vão em Anexos. O cartão diz, depois do
  envio, que o arquivo é a petição do processo.
- **O caminho (`caso-v4`):** antes do tribunal, o passo segue o que segura o caso agora: Documentos enquanto o cliente
  deve um documento ou o OneJur confere; Assinatura enquanto os papéis são feitos, enviados ou assinados; Inicial
  enquanto a petição é escrita; Distribuição quando ela está emitida. No tribunal nada muda (`caso-v3`). O quadro, as
  contagens, a lista, a página inicial e a aba que o caso abre leem o mesmo passo gravado, e a 0156 pede de novo o
  estado dos casos abertos ainda em outra versão da regra: vencido 10 minutos depois da migração, ele é refeito na
  conferência de hora em hora (`worker.reconcile_case_state`). No dev, o caso que o usuário mostrou, com a petição
  emitida, passou de Documentos a Distribuição na conferência das 07:50 de 2026-12-18.
- **A migração 0156:** a tabela `lawsuits.attachments`, com as marcas do cartão Peças, a finalidade
  `lawsuit_attachment` e as ações de auditoria `lawsuits.attachment_added` e `lawsuits.attachment_removed`.
- **As funções:** `api.attachment_reserve`, `api.attachment_finish` e `api.attachment_remove`. `worker.file_measured`
  pede a conferência do pacote quando um anexo é guardado, `worker.package_build_target` leva os anexos e
  `api.case_pieces` os lista em cada processo.
- **Os testes:**
  - `cases/anexos_do_processo.sql` (27, duas firmas): quem anexa, o tipo, a ordem e o nome, o pacote conferido e
    montado com o anexo guardado, o arquivo nunca recolhido enquanto o processo o tem, tirar e recolher, o processo
    sendo protocolado, e a firma B, que não lê nem tira nada;
  - três testes da regra para o caminho antes do tribunal;
  - a costura dos três comandos em `viagens.costura.test.ts`;
  - a suíte inteira do banco (5.280 asserções em 181 arquivos), `test:costura` (1.096 em 38) e os testes da web
    (776).

## F12, quem o escritório atende, depois da lista de Pessoas (MK-021), 2026-12-18

Na worktree `onejur-f12`. Depois da lista de Pessoas, o OneJur novo ainda não contava quem o escritório atende (parte
de MK-021), e o cartão nasceu em oito quadros, para qualquer pessoa do escritório.

- **A tela (ef4c97c):** "Quem o escritório atende" vem depois da lista, com oito quadros de um só cartão. Cada quadro
  tem o ícone numa coluna tingida, o nome, as três maiores partes com uma barra cada e "e mais N" quando há mais:
  - Situação: com caso em andamento, sem caso em andamento e não querem marketing. Sem área escolhida, cada linha abre
    a visão do menu que conta, com o mesmo número;
  - Origem, com os nomes da página Resultados. Uma agência conta como indicação fora da área de um módulo;
  - Faixa etária: menores de idade, quatro faixas, 60 anos ou mais e sem data de nascimento;
  - Áreas, ou Tipos de caso com uma área escolhida;
  - Resultado da ação: procedente, parcialmente procedente, improcedente ou acordo. Uma leitura corrigida fica fora;
  - Cidades, Estados e Profissões.

  Acima dos quadros, quando o escritório tem mais de uma área, ficam "Todas as áreas" e cada área sua (a de um módulo
  só para quem o tem). Escolher uma área estreita os quadros a quem tem caso nela e volta a página ao cartão. Uma área
  sem ninguém diz "Ninguém com caso nessa área ainda." com o desenho dos números.
- **O banco:** `api.people_numbers(area)` lê tudo numa consulta, no mesmo pipeline da lista e das contagens (nenhuma
  ida a mais ao banco). A situação usa a regra do menu, `private.people_view_ok`, e por isso, sem área, os três
  números são as visões do menu. Uma área de outra firma é lida como nenhuma.
- **Os testes:** `cases/pessoas_numeros.sql` (16, duas firmas) cobre:
  - a situação igual a `api.people_counts`;
  - a agência que vira indicação, as faixas, as áreas pelo nome, o resultado sem a leitura corrigida, as cidades com o
    estado e as profissões com o total;
  - os tipos de caso só com uma área;
  - a área de outra firma e a firma B, que conta só a sua pessoa.

  A suíte inteira do banco passou (5.253 asserções em 180 arquivos), e também `test:costura` (1.093) e os testes da
  web (776). A folha de estilo, medida com e sem o cartão, ficou do mesmo tamanho (14.354 bytes em gzip): o cartão usa
  só classes que já existiam.
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 7 passos, no computador, no escuro e no celular, 0
  achados.
  - Os oito quadros vêm na ordem, depois da lista, com a situação 5, 2 e 1.
  - Origem, idades, cidades, estados e profissões dão os números certos, com "e mais".
  - "Sem caso em andamento" abre a visão com as 2 pessoas.
  - Consumidor troca Áreas por Tipos de caso e conta só os seus 4 em andamento, e a situação deixa de abrir a lista,
    que não filtra por área.
  - Trabalhista, sem ninguém, mostra o estado vazio.
- **Fica de MK-021:** o anel em cada cartão do funil e, com o módulo do passageiro escolhido, as companhias aéreas no
  lugar dos estados, e os tipos de problema do módulo. O esquema ainda não tem os voos. Até lá, a área do módulo
  mostra os quadros gerais, com os tipos de caso nomeados pelo roteiro publicado da área.

## F12, o anel nos cartões do funil de Pessoas (MK-021), 2026-12-18

Na worktree `onejur-f12`. Os quatro cartões do funil sobre a lista de Pessoas mostravam a parcela numa barra, com
"x% do total" embaixo. O MK-021 e o canvas da dona de 2026-11-11 pediam um anel.

- **A tela (87e6abe):** cada cartão diz agora quantas pessoas tem e de quantas ("2", "de 6 pessoas"), com a parcela
  num anel ao lado do número, a porcentagem no centro e a cor do ponto do funil. O cartão segue abrindo a lista que
  conta. O anel também aparece no celular, com dois cartões por linha.
- **O kit:** `Ring` (`ui/ring.tsx`) desenha uma parte de um todo em SVG. As cores são as variáveis dos próprios tokens,
  em estilo inline (`HUE` em `ui/tone.ts`, a mesma cor do ponto de cada tom). Assim a folha de estilo de todas as
  páginas não cresce, e o anel segue o tema escuro. Uma parte que existe guarda uma lasca, para "pouco" nunca parecer
  "nenhum", e um todo vazio não desenha anel.
- **Os testes:** um teste do kit cobre o todo vazio, o zero com só o trilho, a lasca de 1 em 200, a parcela, o nome
  para leitor de tela e a cor do tom. Os testes da web passaram (777) e o CI também. A folha de estilo, medida com e
  sem o anel, ficou igual (14.354 bytes em gzip).
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 4 passos, 0 achados. Com seis pessoas, os cartões
  dizem 2, 1, 0 e 3 "de 6 pessoas", com os anéis de 33%, 17%, 0% (só o trilho) e 50% numa mesma linha. Contatos abre a
  lista dos 3. O escuro e o celular foram vistos, cada anel dentro do seu cartão.
- **Fica de MK-021:** com o módulo do passageiro escolhido, as companhias aéreas e os tipos de problema nos quadros de
  "Quem o escritório atende". Esperam os voos no esquema.

## F12, o canvas da D37: as indicadas a colegas e as Reuniões no Funil, 2026-12-18

Na worktree `onejur-f12`. O MK-080 e o MK-081 esperavam o canvas da D37 e o concordo da dona. O canvas "D37:
Indicadas a colegas e Reuniões no Funil" (https://claude.ai/artifact/QH2dFu7p2dVURXqkXr4JK1) está pronto e ainda é
privado, até ser mostrado à dona. Tem quatro pranchetas e uma nota:

- **Antes:** a foto do Funil de hoje em dev.onejur.com.br, com pessoas inventadas, apagadas no fim.
- **Depois A:** "Reuniões do mês" entra como o quarto número do topo, com as feitas e as marcadas no mês. Logo abaixo,
  uma linha só, sem quadro próprio, diz quantas pessoas o atendente indicou a colegas no mês, de áreas que o escritório
  não atende, com "Ver no Atendente". O resto do Funil fica como está.
- **Depois B:** a mesma linha das indicadas no pé das Origens, em vez do topo.
- **Depois A no celular:** os quatro números um sobre o outro e a linha das indicadas embaixo deles.
- **A nota** faz as duas perguntas à dona (as Reuniões entram no topo? a linha fica no topo ou nas Origens?) e
  recomenda A com as Reuniões. O colega nunca se chama Parceiro.

Nada do código mudou. O MK-080 e o MK-081 se constroem depois do concordo, e as fontes já existem (`msg.referrals` e
`work.client_meetings`, de F4).

## F12, as Reuniões do mês e as indicadas a colegas no Funil (D37, MK-080, MK-081), 2026-12-18

Na worktree `onejur-f12`. A dona aprovou o canvas da D37 na opção A, com duas palavras: o desenho do funil fica (o
Depois A o resumia numa linha, e ela leu que saía), e tudo o que puder ser ilustrado para a análise e a navegação se
ilustra. A decisão está em `docs/decisoes/2026-12-18-reunioes-e-indicadas-no-funil.md`.

- **A tela (efa1337):** o topo do Funil tem quatro números, cada um com o seu ícone:
  - Em negociação, com o anel dos cartões abertos que têm valor;
  - Leads do mês;
  - Reuniões do mês (MK-081): as feitas e as marcadas no mês com as pessoas da área, o anel das já feitas e "1 feita ·
    1 marcada" embaixo. O cartão abre a Agenda no mês, só no calendário das reuniões, cortada pela área (`?area=`),
    com o chip "Só as reuniões de Família" que tira o corte. A lista tem o tamanho do número;
  - O OneJur atendeu sozinho, com o anel dos leads atendidos só por ele.

  Embaixo dos números, uma linha diz quantas pessoas o atendente indicou a colegas no mês, de áreas que o escritório
  não atende (MK-080), com "Ver no Atendente". Ela abre a aba Áreas e colegas do Atendente na lista do mês
  (`?indicadas=`), com a mesma contagem, cada pessoa com as suas indicações numa linha e o chip do mês, que volta às
  últimas indicações. Sem ninguém indicado no mês, a linha não aparece. O desenho "Do contato ao caso" segue como era.
- **O banco:** `private.funnel_meeting_area` é a regra única de que uma reunião é de uma área (a conversa tem cartão
  nela), lida pelo Funil e pela Agenda. `api.funnel_board` ganhou `numbers.meetings` e `referred`,
  `private.agenda_items` diz as áreas de cada reunião, e `api.referrals_month(mês)` é nova. Nenhuma migração.
- **O kit:** `NumberCard` ganhou `icon`, `visual` (o `Ring` ao lado do número) e `sharedRows`; `IntoView` é nova.
- **Os testes:** `mkt/funil_d37.sql` (14, duas firmas) cobre as reuniões por área e por mês, as indicadas da firma no
  mês, a lista do mês, o mês que falta, as áreas da Agenda e o isolamento. A suíte do banco passou (5.294 asserções em
  182 arquivos), e também `test:costura` (1.098) e os testes da web (782). A folha de estilo ficou do mesmo tamanho
  (14.354 bytes em gzip): só classes que já existiam e estilos inline.
- **A caminhada** (dev.onejur.com.br, invenções apagadas no fim): 6 passos, no computador, no escuro e no celular.
  Achou duas coisas, e as fotos uma terceira, todas corrigidas:
  - com o ícone, "O OneJur atendeu sozinho" quebra em duas linhas e o seu número ficava abaixo dos outros. Os cartões
    passaram a dividir as linhas numa subgrade (6ddedbc). Não pegou: um `@container` tem contenção de layout, e a
    grade do CSS não deixa uma caixa assim ser subgrade, então o contêiner foi para a linha do número (3a85fae);
  - um título de uma linha ficava meia linha abaixo do de duas, e agora começa no topo da linha (24edc99);
  - "Ver no Atendente" deixava a pessoa no topo da página: a rota tem `loading.tsx`, e o roteador procura a âncora
    antes de a página chegar. `IntoView` traz o cartão quando ela chega (6ddedbc).

  Na última volta, 0 achados: os títulos começam a uma altura e os números e os anéis a outra (0%, 50% e 100%);
  Reuniões do mês abre a Agenda com Ana e Carlos e sem Beto, que é de Trabalhista, e tirar o chip mostra Beto; o
  Atendente diz "2 pessoas indicadas", Rita com as suas duas indicações, o cartão à vista, e tirar o chip mostra as
  últimas indicações. O celular põe os números um sobre o outro, cada anel no seu cartão.
- **A lição** foi para `product-screen` (um contêiner nunca é subgrade; um link para um cartão de uma página que chega
  por partes só chega com a página trazendo o cartão), e o exemplo para `.claude/rules/app-ux.md`.

## O Projudi do TJBA na tela do OneJur e os anexos que não terminavam, 2026-12-18

- **Por quê:** o usuário quis trocar a forma de protocolar de um processo no TJBA, e o cartão Protocolo só mostrava
  uma lista com "À mão". O Projudi do TJBA não estava em `ref.screen_systems`, a tabela dos sistemas em que o OneJur
  protocola pela tela, que tinha só quatro. No mesmo caso, ao anexar as provas, o primeiro "4" pareceu não entrar e
  foi anexado de novo, o menu da linha não parecia ter como remover, e o 7 e o 8 deram erro.
- **O TJBA:** o termo de adesão do advogado ao Projudi-BA diz que a senha é "de uso pessoal, intransferível e
  confidencial, não podendo ser revelada a quem quer que seja". Perguntado, o usuário respondeu pelo dono: a extensão e
  o navegador do OneJur, com o risco aceito ([a decisão](decisoes/2026-12-18-protocolo-na-tela-do-tjba.md)). O
  comunicado do Projudi-BA de 03/12/2026 confirma que a ação nova dos juizados entra no Projudi.
  - a semente de `ref.screen_systems` ganha o `projudi-tjba` (`projudi.tjba.jus.br`, a partir de `/projudi/`);
  - a lista do robô (`COURT_SYSTEMS`) e a extensão, agora na 0.8.0, passam a conhecer o host;
  - o primeiro protocolo do OneJur no sistema para no resumo do tribunal, para o advogado conferir.
- **A forma dita uma vez:** onde há escolha, o cartão do caso mostra só a lista. Onde não há, mostra a forma em vigor
  e o motivo, sem lista e sem "Escolher a forma": ou o OneJur ainda não protocola na tela do sistema, ou o escritório
  deixou só à mão, com o link para as formas do escritório. A página Protocolo diz o mesmo motivo.
- **Os anexos:** no dev, as seis conclusões que deram certo levaram em média 1,5 s, a mais lenta 2,9 s; a web desiste
  de uma trava depois de 3 s. Os bytes do 7 e do 8 chegaram ao armazenamento, mas a conclusão de cada um foi desfeita.
  Ambos caíram numa montagem de 59 s do pacote do mesmo processo, com o estado do caso e a conferência do pacote
  rodando junto. O primeiro "4" foi uma conclusão lenta da mesma forma.
  - `api.attachment_finish` lê o processo sem travá-lo; duas conclusões ao mesmo tempo tomam os lugares seguintes, um
    de cada vez;
  - o navegador pede de novo o início e a conclusão numa falha que passa sozinha (uma espera de trava, um tempo
    esgotado, um pedido que não voltou), duas vezes no máximo; concluir duas vezes dá o mesmo anexo;
  - o menu da linha diz "Remover do processo".

  As duas reservas que ficaram sem conclusão expiram sozinhas. O que o pacote repete (a CNH e o comprovante enviados
  também como anexo) e a petição que virou o arquivo 6 ficam com a sessão de Otimização e Performance.
- **Os testes:** `lawsuits/referencia.sql` conta cinco sistemas, o teste da lista do robô conhece o TJBA, e a suíte
  inteira do banco passou (5.284 asserções em 182 arquivos), com os testes da web (782) e o lint.

## O sistema de um tribunal sem cadastro, cadastrado pelo OneJur ao identificá-lo, 2026-12-18

- **Por quê:** depois do TJBA, o usuário pediu que o OneJur não dependa de alguém cadastrar cada tribunal: "senão
  houver o tribunal cadastrado, o Onejur deve inserir ao identificar mantendo o padrão adicionado inicialmente para a
  publicação". A tabela dos sistemas dos tribunais, montada das publicações do DJEN, já cobre os 27 tribunais de
  justiça; a das telas em que o OneJur protocola tinha cinco, e o robô e a extensão só conheciam os endereços de uma
  lista fixa no código.
- **O cadastro** ([a decisão](decisoes/2026-12-18-tribunal-cadastrado-ao-identificar.md)), migração 0157:
  - `private.screen_system_ensure`, chamada por `private.lawsuit_derive` ao identificar o sistema de um processo e por
    `private.package_start` para um processo de antes, insere a tela no padrão do TJBA: nome, endereço do DJEN, como
    o advogado entra (Projudi por e-mail, eproc por aplicativo, PJe e e-SAJ pelo certificado) e onde as telas começam;
  - as formas ficam desligadas: nenhuma forma antes de a regra escrita do tribunal ser lida (2026-11-20). A coluna
    `found_at` põe o sistema primeiro no console dos tribunais, com as formas do padrão já marcadas no formulário;
    salvar com a regra e o dia da leitura liga as formas e limpa a marca;
  - um sistema já cadastrado nunca muda (o eproc do TJRJ continua desligado), um sem endereço (TJRR) ou "outro" (TJSE)
    fica sem cadastro, e a chave passa a aceitar qualquer tribunal (`pje-trf1`);
  - o caso e a página Protocolo dizem que o OneJur cadastrou o sistema e espera a leitura das regras
    (`screen_reading` em `api.case_court` e `api.filing_queue`).
- **O robô e a extensão:** o navegador do OneJur e a extensão leem só os quadros do endereço do sistema do lote e os
  chamam pela chave dele (`batchScreen` em `robot/capture.ts`), sem depender da lista fixa. A extensão passa à 0.9.0,
  com `https://*.jus.br/*` no lugar dos cinco endereços; o servidor só entrega um lote num sistema fora desses cinco a
  uma extensão 0.9.0 ou mais nova, e o painel da antiga diz como atualizar.
- **O que ficou de fora:** ligar as formas de um sistema novo antes de alguém ler as regras do tribunal foi recusado
  pela verificação automática desta sessão, por mudar uma regra do dono; fica como decisão do dono, se ele quiser.
  O operador não recebe e-mail de um sistema novo: ele aparece no console.
- **Os testes:** `lawsuits/tela_identificada.sql` (18 asserções, duas firmas) e a suíte inteira do banco (5.312 em 183
  arquivos), os testes da web (785), os tipos, o lint e a construção da extensão 0.9.0.

## Os cartões da aba Ação e do relato, e o pacote que levava o mesmo arquivo duas vezes, 2026-12-18

- **Por quê:** o usuário mandou as telas de O relato, Processos, Peças e Protocolo de um caso no TJBA: "muita
  informação misturada, distribuição de componentes confusa, sem identificação correta, sinalizadores". O ONE tinha
  resolvido isso no canvas "Cartões do caso, antes e depois" (2026-11-24), e o OneJur não seguiu.
- **O que o banco mostrou no caso do usuário:** a petição de 41 páginas foi enviada, e depois os arquivos 2 a 6 por
  "Enviar outro arquivo", que troca a petição; a petição ficou sendo "6- Conversas com Gustavo Almeida" (2 páginas), o
  mesmo arquivo do anexo 6. O pacote levaria a CNH duas vezes e o comprovante de residência três (os documentos do
  cliente e os anexos 3, 4 e 4, com os mesmos bytes). Contado ao usuário para enviar a petição de novo.
- **O relato:** a cabeça diz onde ele está (Confirmado pelo cliente, Esperando respostas, Para aprovar); abre na ordem
  dos fatos, com a parte contrária e o lugar, e os fatos por dia (o dia como título, cada valor em negrito, uma linha
  sem dia fica sob o dia de antes: `accountDays`, `moneyParts` em `domains/casos/views/account-text.ts`); depois o
  que o cliente respondeu; por último "O que o cliente contou", cada relato com quem mandou, "por escrito" ou "em
  áudio" e a data, o texto fechado em "Ler o relato" quando já há ordem, as linhas vazias de uma imagem colada
  fechadas numa (`tidyAccount`). O chip "Escrito" saiu: era um tipo, não um estado.
- **Processos:** a cabeça diz Para conferir ou Conferido; o processo sem número tem o nome do tribunal e da comarca e
  diz "sem número até o protocolo"; uma linha diz quem planejou e quem conferiu, e o "pode errar: confira" só aparece
  enquanto ninguém conferiu (antes vinha ao lado de "Conferido por"); os fatos em Onde corre (com o sistema ao lado
  do tribunal, "Projudi" e não "projudi", e quem o nomeou e aprovou), O que pede (o tipo só quando não há classe), As
  partes (o "Valor pedido" com nome) e Quem assina; os campos de classe e assunto a confirmar tomam as colunas dos
  fatos, e o nome inteiro de uma classe cabe neles.
- **Peças:** a cabeça diz o estado da petição, e a peça o diz numa linha de estado; o PDF da petição é uma linha de
  arquivo com as páginas e o arquivo de onde veio, com "Trocar o arquivo da petição" ao lado (era "Enviar outro
  arquivo", no pé), a linha ficando com o nome do arquivo quando o link não pode ser assinado agora; quando a petição é o mesmo arquivo de um anexo, o cartão diz que ela pode ser a errada. "Provas e
  documentos" é uma seção no pé, com a ordem em que vão ao tribunal; cada anexo diz o que repete (a petição, a
  procuração assinada, um documento do cliente, outro anexo) ou que o envio não terminou.
- **O pacote leva cada arquivo uma vez:** `worker.package_build_target` deixa de fora o anexo cujos bytes já vão
  (a petição, enviada ou emitida, uma procuração assinada, um documento aceito do cliente, um anexo anterior), e
  `api.case_pieces` diz o que cada anexo repete, se a reserva venceu, as páginas da petição e o arquivo de origem.
- **Protocolo:** o ícone é o de envio, o mesmo da trilha (era a balança de Processos); a cabeça diz o estado (Pronto
  para protocolar, Montando o pacote, No tribunal); quando o advogado protocola à mão, uma linha diz "Sua vez" e
  "Guardar o recibo do protocolo" vem primeiro e cheio; o pacote é um bloco com quantos arquivos, se estão assinados,
  Baixar o pacote, a lista dos arquivos e a ficha. A forma de protocolar dita uma vez é da sessão Casos (4c7633e).
- **A folha de estilos:** nenhuma classe nova (o site não tem folga nos 15 kB); um verificador conferiu cada classe
  dos cartões contra a folha construída.
- **A lição** foi para `product-screen` (um lugar de um arquivo só mostra o arquivo e a troca diz que troca; arquivos
  iguais vão uma vez; uma linha de conferência diz o que veio dela) e o exemplo para `.claude/rules/app-ux.md`.
- **Conferido:** `npm run conferir` inteiro (pgTAP 183 arquivos, 5.304 testes, `cases/anexos_repetidos` 10/10 com duas
  firmas; vitest 1.101; a costura com `accountDays`, `moneyParts` e `tidyAccount` na porta; a folha de "/" em 15 kB); a
  varredura dos cartões no computador e no celular, num caso semeado com relato, resposta, processo, peça e cinco anexos.

## As formas de um tribunal cadastrado pelo OneJur ligadas antes da leitura das regras, 2026-12-18

- **Por quê:** a parte anterior cadastrava o sistema com as formas desligadas até um operador ler as regras do
  tribunal. Avisado disso, o usuário respondeu pelo dono: "pode ligar as formas antes de ler as regras"
  ([a decisão](decisoes/2026-12-18-tribunal-cadastrado-ao-identificar.md), agora com as formas ligadas).
- **Migração 0158:**
  - a regra da tabela aceita formas ligadas sem a regra lida numa linha que o OneJur cadastrou sozinho (`found_at`);
  - quando o operador salva a linha, a marca sai, e a regra e o dia da leitura voltam a ser pedidos como em todas;
  - as linhas já cadastradas com as formas desligadas ganham as do padrão.
- **No cadastro:** `private.screen_system_ensure` já liga o navegador do OneJur e a extensão onde o login é por senha,
  e só a extensão onde é o certificado.
- **Nas telas:** ao lado da escolha da forma, o caso e a página Protocolo dizem que o OneJur cadastrou o sistema sozinho
  e ligou as formas antes de ler as regras escritas do tribunal (`screen_reading`). O console dos tribunais o mostra
  primeiro, para o operador ler as regras e desligar a forma que alguma proibir.
- **Os testes:** `lawsuits/tela_identificada.sql` (18 asserções, duas firmas), a suíte inteira do banco (5.322 em 184
  arquivos), os testes da web, os tipos e o lint.
