# Plataforma e engenharia: inventário para a reconstrução

Domínio `plataforma-engenharia`. Lido em 2026-12-08, só leitura, da árvore `C:\AppsProjects\one` como está no disco (378 migrações, último commit local 271778cd), da revisão de arquitetura do mesmo dia (seção 5, `apoio/desenho/final-design.md`, `proposal-scratch.md`, as auditorias `background-work`, `infra-topology`, `migrations-and-tests`, `code-organization`, `residue`, `live-and-polling` e as verificações `attack-work` e `repo-ops`) e das notas de memória do domínio. Números marcados como medidos vêm da revisão (estatísticas do banco de 2026-10-21 a 2026-12-08, 48 dias) ou de contagens feitas aqui; o resto é estimativa e diz isso. O sistema antigo está fora do ar desde 2026-12-08: nada aqui depende dele continuar rodando.

Este domínio é a própria plataforma: o trabalho de fundo (as 105 varreduras, o trabalho logo depois da resposta, os três laços e os serviços do VPS), as telas que seguem o banco (os pulsos), a cópia de segurança, a CI e a entrega, os testes, os scripts, o harness dos agentes, o TypeScript, os workspaces e as versões. Onde um recurso também é de outro domínio, a linha diz "partilhado com", para a síntese deduplicar.

## 1. O que o domínio faz hoje (paridade)

Por ser a plataforma, cada item abaixo é uma capacidade, não uma tela.

### 1.1 Trabalho de fundo

- **As 105 varreduras.** Cada uma é um `Sweep` (`apps/web/src/lib/jobs/schedule.ts`: chave, quando roda, se roda também enquanto o ONE é usado, as tarefas de IA de que depende e o `run(service, until)`), declarada ao lado do código que roda (`lib/*/jobs.ts`, `lib/*-jobs.ts`, `lib/*/…-work.ts`, `modules/direito-do-passageiro/*/jobs.ts`) e listada em `lib/jobs/registry.ts` (58 importações; uma varredura fora da lista nunca roda). O teste `lib/jobs/registry.test.ts` (editado em 39 commits) prende a lista inteira, a validade de cada agenda e quais nunca rodam fora do relógio. Cadências medidas aqui: 45 a cada 5 min (38 também em uso), 14 a cada 10 (13 em uso), 13 a cada 15 (5 em uso), 9 a cada 30, 7 de hora em hora, 17 diárias; 56 rodam também enquanto o ONE é usado; 16 declaram `ai` (esperam quando o provedor recusa a conta). São 16.841 execuções por dia. A lista inteira, com o que cada uma reivindica e o que vira, está na seção 4.2. Decisão do dono de 2026-11-04 (sem eventos, o trabalho que uma pessoa espera logo depois da resposta, o resto em varreduras). Estado: pronto.
- **O relógio no VPS** (`apps/web/clock/main.ts`, desde 2026-11-14 com o sim do dono, commit bba20af): um processo Node no contêiner `one-relogio-relogio-1` (`node:22-slim`, 768 MB, 1 CPU) bate a cada 5 min, roda em série (`runSweeps` de `lib/jobs/sweeps.ts`) as varreduras devidas naquela batida, as diárias e horárias primeiro e as frequentes giradas pela batida (`clockOrder`, `inTurn`), por até 200 s de início (`BUDGET_MS`); o que passou do orçamento fica para a próxima vez que a agenda bater (não é enfileirado). Fala com o PostgREST com a chave de serviço, uma requisição HTTPS por `.rpc()`, sem timeout no cliente (`packages/auth/src/service.ts`). Medido: batidas de 18 a 74 s num dia sadio, 200 a 500 s com 26 a 80 varreduras puladas durante a parada de 2026-12-08. Estado: pronto, fora do ar desde 2026-12-08.
- **A marca da batida** (`clock_beat` em `platform_settings`, `lib/jobs/clock-beat.ts`): gravada no FIM de cada batida com o horário previsto; seu único leitor é a rodada enquanto o ONE é usado. Nada avisa ninguém quando o relógio para. Estado: pronto (sem alerta).
- **Memória do horário:** não existe. Uma batida que passa do horário pula as marcas que cobriu, uma diária só vence num minuto exato do dia (`dueAt`), e uma varredura que falha não é tentada de novo naquele dia. Na parada de 2026-12-08 (03:18Z a 12:25Z), 15 das 17 diárias tinham o minuto dentro dela. Os resumos da manhã (`agenda-digests`) e da segunda (`weekly-digests`) são diários disfarçados: rodam a cada 15 min e só enviam das 7h às 12h de Brasília.
- **O trabalho logo depois da resposta** (`soon(label, task)` de `lib/jobs/soon.ts`, sobre o `after()` do Next na Vercel): cerca de 60 chamadas em cerca de 50 arquivos (58 a 65 conforme se contam os invólucros `soonAi` de `lib/ai/health.ts` e `later` de `lib/whatsapp/attendance-actions.ts`); cada trabalho é reivindicado no banco, então a varredura pega o que não terminou. Também há `after()` direto no webhook de cobrança (`app/api/webhooks/[provider]/route.ts`), no e-mail de boas-vindas (`app/auth/callback/route.ts`, `lib/welcome-actions.ts`). Dentro do relógio `soon()` não faz nada (`clock/build.mjs` faz `after` lançar), então as cadeias que o relógio começa (captura, triagem, leitura, prazo, aviso) andam um elo por batida: até 20 a 25 min. A lista por rótulo está na seção 4.4. Estado: pronto.
- **A rodada enquanto o ONE é usado** (`sweepWhileUsed()` de `lib/jobs/while-used.ts`): quando `clock_beat` tem mais de 15 min (ou não pode ser lido), cada servidor da Vercel roda as 56 varreduras marcadas, uma vez a cada 5 min, por até 150 s, depois da resposta. Chamada do layout da área logada, do centro de pendências do cabeçalho, do link do cliente e da página de assinar, do acordo do passageiro e do chat de teste. Amplifica uma parada: dispara justamente quando o banco está lento. Estado: pronto.
- **A pausa da IA quando o provedor recusa a conta da plataforma** (0255, `lib/ai/health.ts`): a execução recusada marca o provedor fora (`ai_provider_health`); enquanto isso as varreduras com `ai` esperam sem gastar a tentativa de um escritório (`aiPausedFor`, cache de 30 s no processo); a varredura `ai-health` pergunta ao provedor a cada batida se voltou e os operadores são avisados uma vez na queda e uma na volta (`claim_ai_health_alerts`, e-mail e sino). Partilhado com o domínio de IA. Estado: pronto.
- **O navegador do ONE** (`clock/navegador.ts`, `lib/court-browser/*`, desde 2026-11-23; a primeira forma de protocolar, o dono, 2026-11-20): contêiner `one-relogio-navegador-1` (imagem `mcr.microsoft.com/playwright:v1.58.2-noble`, 2 GB mais 1 GB de memória compartilhada, 1,5 CPU), pergunta a cada 10 s duas coisas (`claim_court_login_check` de 0268 e `claim_filing_batch` de 0264) e marca `court_browser_beat` a cada 60 s; carrega `VAULT_KEYS` e abre o login do advogado só para o lote que ele aprovou (`court_login_open`, 0264); uma versão nova toma o lugar entre dois processos de um lote, nunca dentro de um; `ONE_BROWSER_CHECK=1` abre e fecha o Chromium antes da troca; `clock/navegador-smoke.mjs` testa com páginas dublê (nunca um redirecionamento HTTP no dublê). Partilhado com tribunais. Estado: pronto, fora do ar.
- **O conversor do timbrado** (`clock/conversor.ts`, 0300, desde 2026-11-25): contêiner `one-relogio-conversor-1` (`node:22-slim`, 384 MB) pergunta a cada 5 s (`claim_letterhead_paper`) e pede ao `conversor-office` (Gotenberg 9.4.0 com LibreOffice, 1 GB, sem porta publicada, fontes Liberation, Carlito e Caladea, sem as da Microsoft) o PDF do Word de um escritório. Achou trabalho para 1 timbrado em 195.186 perguntas. Partilhado com identidade (marca e timbrado). Estado: pronto, fora do ar.
- **O desenhista das artes** (`clock/artes.ts`, 0387, desde 2026-12-07; canvas aceito pelo dono em 2026-12-07): contêiner `one-relogio-artes-1` (Playwright, 1 GB mais 1 GB compartilhado, 0,5 CPU), pergunta a cada 5 s (`claim_content_art`), desenha os slides num Chromium próprio sem rede (`arte.js`, fonte Inter embutida) e grava PNG, PDF e ZIP nos arquivos do escritório; `ONE_ART_CHECK=1` desenha um carrossel inventado antes da troca de versão. A primeira arte pronta saiu em 2026-12-08. Partilhado com marketing. Estado: pronto, fora do ar.
- **A pasta dos sites no VPS** (varredura `site-disk`, 0384): o relógio monta `/opt/atendimento/one/sites` em `/sites` (`SITES_ROOT`) e escreve cada versão publicada em `builds/` com ligações em `hosts/`; a borda Caddy (do Orkestree, reescrita inteira pelo `borda.sh` dele) serviria a pasta com TLS sob demanda. A mudança da borda está escrita (df7c2079, a28105e3, `packages/atendimento/implantacao/sites-dos-escritorios.md`) e nunca foi aplicada. Partilhado com marketing. Estado: pela metade (esperando o domínio da plataforma e a palavra do operador).
- **O registro de cada batida:** uma linha JSON por batida no log do contêiner (3 arquivos de 10 MB): quantas rodaram, quais falharam, quantas puladas e, desde 2026-11-24, cada varredura de 1 s ou mais com seus milissegundos (`slowestSweeps`). Só contagens e chaves, nada de uma pessoa. Estado: pronto.
- **As que só o relógio roda** (por convenção, não por trava no banco): DJEN (captura, histórico, casos, vigia), leitura do tribunal, meses da ANAC, cópia noturna, newsletter, fontes e números do Radar, lembretes de cobrança e de reunião, saídas da equipe, disco dos sites. O que impede duas ao mesmo tempo é não terem `whileUsed` e uma linha do README.
- **A entrega do relógio** (`clock/build.mjs`, `clock/compose.yml`, `clock/receber.sh`): o deploy de produção empacota com esbuild os quatro processos do mesmo commit do app (`relogio.mjs`, `navegador.mjs`, `conversor.mjs`, `artes.mjs`, mais `pagina.js` e `arte.js`), com `server-only` e `next/server` trocados por dublês, `sharp` e `playwright-core` instalados no servidor na versão do app; envia por SSH com a chave `ONE_VPS_CLOCK_KEY`, que só pode rodar `receber.sh` (`restrict,command=`); o script confere o pacote, instala os módulos nativos (ou copia os da versão atual), carrega cada processo com as chaves do servidor antes de trocar, sobe tudo com `up -d --force-recreate` (recria os cinco contêineres a cada deploy, mesmo para uma mudança de tela) e guarda as três últimas versões. O `receber.sh` instalado no servidor é trocado à mão. Estado: pronto.
- **As chaves do VPS:** um arquivo só, `/opt/atendimento/one/segredos/relogio.env`, dado a todos os contêineres (o conversor e as artes recebem `VAULT_KEYS` e as chaves dos fornecedores sem precisar); mantido igual ao da Vercel à mão; nada compara os dois. Estado: pronto (risco).
- **Os outros serviços do ONE no VPS** (Hostinger KVM 4, Campinas, 16 GB, partilhado com o Orkestree): a pilha do atendimento `atendimento-one` (Chatwoot rails e sidekiq, Postgres 16 com pgvector, Redis, cerca de 725 MB em uso; e o OpenWA, 1,04 GB, para os números ligados pelo WhatsApp Web) e a borda Caddy do Orkestree. Partilhado com atendimento. Medido: o ONE usava cerca de 2,5 GB contra cerca de 11,3 GB de limites.
- **O Inngest residual** (`packages/jobs`, 22 linhas; `app/api/inngest/route.ts` com `functions: []`; o passo do deploy que sincroniza com até 5 tentativas; o prefixo público no `middleware.ts`; `INNGEST_SIGNING_KEY`; 30 arquivos de teste que fingem um `sendEvent` que não existe mais). Não roda nada desde 2026-11-14. Estado: resíduo.
- **A cópia lógica noturna** (`packages/backup`, varredura `backup` às 03:00 UTC, console `/admin/backups` com "fazer agora" e baixar): lê `select *` de cada tabela de `public` exceto `backup_runs`, `connection_secrets` e `test_chats` (`NEVER_BACKED_UP` com teste), grava JSONL comprimido, um objeto por tabela, no bucket `backups` do mesmo projeto que copia; 30 execuções guardadas (`backup_runs`, 0002); sem `auth`, sem DDL, sem arquivos, sem instantâneo entre tabelas e sem código de restauração. Medido: 254 s e cerca de 620 requisições por noite; a de 2026-12-08 precedeu a parada de nove horas. Estado: pronto (não protege contra a perda do projeto).
- **A cópia dos arquivos** (0205, `file_copies`, `file_copy_removals`, bucket `firm-files-copy`, varredura `files-copy`): cada arquivo copiado num segundo bucket do mesmo projeto, com um gatilho que leva o apagamento à cópia. Protege de um objeto apagado por engano, não da perda do projeto. Estado: pronto (resíduo na versão nova).
- **A manutenção dos eventos de uso** (0007, varredura `maintenance`): dobra os eventos de ontem em `product_events_daily` e apaga os brutos com mais de 13 meses. Partilhado com o console do operador.
- **Os interruptores de captura** (variáveis de ambiente lidas no código): `DJEN_CAPTURE` (ligado desde 2026-11-24, com o sim do dono), `JURIMETRICS_CAPTURE`, `COURT_TRACKING`, `COURT_AGGREGATOR`; e só fora da produção os dublês `WHATSAPP_SIMULATOR`, `CALENDAR_FAKE`, `PSC_FAKE`, `CHATWOOT_FAKE`, `INDICES_FAKE`, `RADAR_FAKE`, `AI_FAKE_PROVIDER` (cada um com sua própria checagem de `VERCEL_ENV`, em 12 arquivos).

### 1.2 Telas que seguem o banco

- **O gancho `useLiveRead`** (`components/product/use-live-read.ts`, desde a auditoria do dono de 2026-11-05): cada tela pergunta do navegador direto ao Supabase um pulso (`stamp`, um hash do que a tela mostra); quando muda, relê a rota inteira (`router.refresh()`). Sete telas: início (`firm_pulse`, 0096 até 0388), caso (`case_pulse`, 0096, 13 definições, a última 0352), atendimento (`firm_inbox_pulse`, 0327 até 0352), fila do protocolo (`filing_pulse`, 0316), Funil (`funnel_pulse`, 0336 e 0356), Conteúdo (`firm_content_pulse`, 0389), Site (`firm_site_pulse`, 0393). Medido: `case_pulse` 372 ms e `firm_pulse` 160 a 392 ms por chamada (o comentário supõe 10 ms); os pulsos são 6,3% do tempo do banco e cerca de metade do tempo das pessoas logadas é sondagem. Estado: pronto.
- **As cadências** (`pulseDelay` de `lib/cases/pulse.ts`): 20 s parada; 1,5 s por 30 s depois da ação da pessoa; 2 s enquanto o ONE trabalha ali; 4 s até 2 min depois da ação; 60 s depois de uma falha; resposta esperada por 8 s; nada com a aba escondida, uma pergunta ao voltar e ao focar; uma pergunta por vez. O atendimento fica em 2 s o tempo todo (`busy` sempre verdadeiro). Estado: pronto.
- **O aviso de tela mudada** (`SCREEN_CHANGED`): quando uma tela que segue o banco mostra algo novo, o sino pergunta de novo (no máximo a cada 3 s); o sino também pergunta a cada 60 s. Estado: pronto.
- **O que mudou há pouco** (`components/product/use-fresh.ts`, canvas do dono de 2026-11-10): marca por 6 s o que mudou numa releitura. Puro. Estado: pronto.
- **O centro de pendências do cabeçalho** (`components/layout/pending/pending-center.tsx`, `lib/firm/pending-actions.ts`): uma ação de servidor a cada 60 s, a cada troca de endereço e ao voltar à aba, com 12 leituras de uma vez num pool de 10 conexões; as dez funções de atenção somam 22,7% do tempo do banco. O mecanismo da atenção é do domínio trabalho-gestao-equipe; a sondagem é deste.
- **As sondagens de um trabalho** (param sozinhas): pasta do cliente a cada 10 s por 5 min; publicações com espera crescente; biblioteca e passos do passo a passo a cada 3 a 6 s; Pix a cada 4 s; diálogos da agência 2,5 s e 60 s; acordo 10 s por 5 min; chat de teste 2 s e 8 s; cartão de conexão 3 s e 10 s. `router.refresh()` aparece 156 vezes em 84 arquivos.

### 1.3 Entrega e ambientes

- **A CI** (`.github/workflows/ci.yml`, em todo pull request e push em `main` desde 2026-11-09, ao lado do deploy, que não espera): `verify` (harness, classes MUI, lint, tipos, testes, catálogo de mensagens, referências ao banco, build; heap de 6 GB) e `database` (migrações e pgTAP no Postgres embutido, depois os round trips). Medido em 2026-12-08: `verify` 22 min 35 s (tipos 13 min 41 s), `database` 15 min 15 s (pgTAP 12 min 53 s, round trips 55 s). Das 27 CIs que falharam desde 2026-11-09, 25 tiveram um deploy de produção bem-sucedido no mesmo segundo. Últimas 30 em `main`: 24 sucessos, 4 falhas, 2 canceladas. Estado: pronto (não protege a produção).
- **O deploy** (`.github/workflows/deploy.yml`, decisão do dono de 2026-10-21, como no MedChina): push em `main` vai à produção, pull request à prévia, manual escolhe; `vercel@latest` sem versão fixa, build na nuvem da Vercel (7 min 45 s esperando no runner), sincronização do Inngest (81 s), envio do relógio ao VPS (34 s). O `next.config.mjs` ignora erros de tipo e de lint no build. O deploy não aplica migrações: o banco e o código chegam à produção por mãos diferentes (o `/atendimento` ficou uma hora em erro entre um deploy e sua migração). Estado: pronto.
- **Os ambientes:** um projeto Supabase só (`onlcepszjzcakcacmckx`, us-east-1, Nano de 426 MB, vivendo no swap) para produção, desenvolvimento e testes manuais; Vercel Hobby (uso não comercial pelos termos); o VPS partilhado. A produção rodava as varreduras sobre o banco de desenvolvimento, correndo contra os ensaios locais. Estado: pronto (o que a revisão mais condenou).
- **O autor dos commits:** todo commit como `onedeveloperapp`, porque o Hobby só constrói commits do dono do time (`TEAM_ACCESS_REQUIRED`). Na versão nova, com a Vercel Pro e o deploy pela CLI, a regra deixa de ser necessária.
- **Os segredos em três lugares:** Vercel (produção), o arquivo do VPS e os segredos do GitHub (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `ONE_VPS_CLOCK_KEY`; variáveis `ONE_VPS_SSH`, `ONE_VPS_KNOWN_HOSTS`, `PRODUCTION_URL`). A CLI da Vercel desta máquina é de outra conta: o ONE usa `vercel -Q C:\Users\tribo\.vercel-one`.

### 1.4 Testes

- **pgTAP** (`packages/db/tests`, 366 arquivos, 85.632 linhas, 5.553 asserções planejadas): cada arquivo entra como uma pessoa do escritório A, chama a função real e confere a resposta, a recusa para o escritório B (`42501` em 202 arquivos) e muitas vezes o evento de auditoria. Dois varrem o catálogo: `0003_two_firms_isolation` e `0012_grants_catalog_scan` (RLS e grants em toda tabela, a lista das tabelas que só o backend toca). Um arquivo por migração, sem fixture comum (`pg_temp.sign_in` redefinida em 229 arquivos), arquivos quentes (`0003` tocado em 65 commits). Estado: pronto.
- **O Postgres embutido sem Docker** (`scripts/db-embedded/run.mjs` com `supabase-shim.sql`, Postgres 17.10 embutido e pgTAP 1.3.3 baixados no primeiro uso): aplica as migrações e roda a suíte em série numa conexão; `--only`, `--no-tests`, `--sql`, `--keep`, `--then`, `--port`. Uma pasta de dados por checkout (52 cópias privadas deixadas no disco, 9,7 GB), nenhum tempo por arquivo. A suíte inteira passava de uma hora sob carga nesta máquina. Estado: pronto.
- **Round trips** (`npm run test:db:roundtrip`, 38 arquivos `*.db.test.ts` listados no `package.json` da raiz): o código do app (os trabalhadores) contra o banco migrado, com fornecedores dublês, sobre uma emulação escrita à mão do supabase-js e do PostgREST (`lib/testing/embedded-db.ts` e `embedded-select.ts`, 572 linhas, uma conexão só). Três defeitos foram do emulador. Estado: pronto.
- **Vitest do app** (322 arquivos, 2.396 casos; jsdom para todos, embora só os `.tsx` precisem): inclui o teste das regras de texto (`lib/i18n/copy-rules.test.ts`), o do catálogo (`lib/i18n/messages.test.ts`) e 22 arquivos que leem o SQL das migrações com expressões regulares para conferir que uma lista em TypeScript é igual a uma checagem do banco. Estado: pronto.
- **Testes dos pacotes** (cerca de 80 arquivos, `node --experimental-strip-types --test`): regras (`packages/rules`, 23 arquivos), documentos, site, presença, IA, cofre, cobrança e os testes de contrato de cada adaptador (`courts`, `flights`, `identity`, `signatures`, `whatsapp`, `calendar`, `chatwoot`, `psc`, `indices`, `jurimetrics`, `radar`, `presence`), cada um contra o dublê e contra respostas gravadas. Estado: pronto.
- **Playwright** (`apps/web/e2e/baseline.spec.ts`, 14 testes em três perfis: desktop, iPhone 13 em Chromium, 320 px): o site público, o token que nunca fica no endereço, nenhum rastreador nas páginas por link, o webhook do WhatsApp que recusa o não assinado, axe sem violação crítica, as regras de texto no que se lê. Construído com o Supabase em branco; fora da CI. Nenhum teste automático da área logada: as telas eram conferidas por caminhadas de agentes contra o banco que a produção usava. Estado: pronto (cobertura curta).
- **O portão do banco remoto** (`scripts/remote-db-gate.mjs`, `db:plan:remote`, `db:migrate:remote`, `db:gate:remote`, `test:db:remote`): recusa um alvo local, recusa um banco que este repositório não construiu, trava por advisory lock; sem checksum no registro (`schema_migrations(version, applied_at)`), sem `lock_timeout`, e roda pgTAP dentro do banco da produção. Estado: pronto (risco).

### 1.5 Scripts

- `scripts/check-db-refs.mjs` (273 linhas): toda tabela, coluna, função e argumento que o código passa ao supabase-js existe nas migrações. Faz por padrão de texto o que tipos gerados fariam.
- `scripts/prune-messages.mjs` (`check:messages`): nenhuma chave do catálogo sem uso, nenhuma usada que falte (13.045 chaves de `product`, catálogo de 1 MB editado por 64% dos commits).
- `scripts/check-mui-classes.mjs`: nenhuma regra de CSS contra uma classe do MUI que o DOM nunca recebe; também recusa `shadow-sm !`.
- `scripts/sync-agent-harness.mjs` e `test-agent-harness.mjs`: o espelho `AGENTS.md` e as pontes `.agents/skills`, os tetos do `CLAUDE.md` (40.000 caracteres, "Where things stand" até 3.000) e do Codex (96 KiB); os ganchos rodados com entradas de exemplo.
- `scripts/djen-systems.mjs`: amostra a API pública do DJEN e conta, por tribunal, o sistema para onde cada comunicação aponta (só hosts e contagens). Partilhado com tribunais.
- `scripts/art-widths.mjs` (larguras da fonte Inter medidas no Chromium para o servidor diagramar as artes; partilhado com marketing) e `scripts/brazil-map-shapes.mjs` (contornos dos estados a partir da malha do IBGE; partilhado com o Radar).
- `scripts/db-embedded/pull-schema.mjs` (`db:schema:pull`, o espelho Drizzle) e `scripts/prepare-supabase-local.mjs` com `supabase/config.toml` (`db:start`, `db:stop`, `test:db`, `test:db:ci`, modelos de e-mail com "FlyeeClub"): resíduo.
- `apps/web/scripts/brand-assets.mjs` (rasters da marca), `generate-icon-stubs.mjs` (pontes Nexture, resíduo), `marketing-shots.mjs` (capturas do site); `packages/design-tokens/scripts/generate-tokens.mjs` (`tokens:generate`); `apps/web/extension/package.mjs` (empacota a extensão do protocolo em cada build; partilhado com tribunais); `clock/build.mjs`.

### 1.6 O harness dos agentes

- `CLAUDE.md` (39,9 KB, teto 40.000), `apps/web/CLAUDE.md` (15,8 KB), `.claude/rules` (`app-ux.md` 31 KB, `marketing.md`, `design-tokens.md`, `icons.md`, `web-boundaries.md`), 11 skills em `.claude/skills` (`product-screen` 108 KB, `product-verify`, `marketing-page`, `marketing-verify`, cinco do GSAP, `premium-frontend-ui`, `ui-ux-pro-max` com 1,9 MB em 38 arquivos), 5 ganchos em `.claude/hooks` (`marketing-guard` e `product-screen-guard` antes de escrever, com o resumo do catálogo de componentes; `marketing-lint` e `product-lint` depois; `harness-sync`). Decisão do dono de 2026-11-04: as skills de tela não têm nome de produto, para irem a outro projeto.
- `AGENTS.md` gerado (98.296 bytes, a 8 bytes do limite de 98.304 que o `.codex/config.toml` dá ao Codex), pontes `.agents/skills/*` geradas, `.codex/config.toml` com os mesmos ganchos (falta o `product-lint` no Codex).
- `.husky/pre-commit`: `harness:check`, `harness:test`, `check:mui-classes` e `lint-staged --concurrent 1` (o ESLint em paralelo estourava a memória). O lint-staged esconde as mudanças não preparadas dos arquivos parcialmente preparados durante o commit: com várias sessões na mesma árvore, isso duplicou linhas e escondeu trechos de outras sessões por minutos.
- `.claude/settings.json`: permissões de lint, prettier, tokens e `npx tsc`; os ganchos.

### 1.7 TypeScript, workspaces e versões

- TypeScript 5.8.3 fixado em `apps/web`; 6.0.3 içado na raiz (um `npx tsc` da raiz pega o errado). Um programa só para o app (3.018 arquivos), 13 min 41 s na CI com 6 GB de heap; 46 a 70 min nesta máquina sob carga, às vezes parado sem CPU.
- Os pacotes dos adaptadores conferidos à parte (`packages/tsconfig.adapters.json`: `erasableSyntaxOnly`, `allowImportingTsExtensions`, `verbatimModuleSyntax`), para rodarem no `node --experimental-strip-types`.
- ESLint com o parser tipado (`parserOptions.project`) sem nenhuma regra tipada ligada; regras de fronteira (`LEGACY_MODULE_IMPORTS` com 10 arquivos do núcleo que importam o módulo; nenhum pacote pago do MUI X; a linha do dinheiro).
- npm workspaces (`apps/*`, `packages/*`), 31 pacotes no escopo `@flyee/*` (885 arquivos e cerca de 1.500 linhas o citam), instalação só da raiz, `overrides` do React 19.2.3. Next 15.5.18 (as correções de segurança da linha 15 acabam em 2027-01-31). Node 22.14.0 no `.nvmrc`, 24 na CI, 22 no deploy e na imagem do VPS, 24 nesta máquina. `core.autocrlf` ligado e nenhum `.gitattributes`.
- O espelho Drizzle (`packages/db/src`, 8.455 linhas, 141 de 313 tabelas, gerado pela última vez em 2026-11-03) não tem nenhum importador. Resíduo.

## 2. Regras e invariantes que a versão nova precisa manter

1. **Reservar, depois enviar.** Um trabalho que escreve a pessoas pode rodar duas vezes; o banco marca a linha na mesma instrução que a devolve, e só então a mensagem sai. Uma mensagem pode se perder num envio que falhou, nunca sair duas vezes. A linha de origem (a mensagem na saída, o aviso, o lembrete) continua sendo a verdade do domínio; a fila só guarda a reserva, as tentativas e quando roda.
2. **O que vence é recalculado dos dados.** Nenhum trabalho depende de um evento que se perdeu: cada tipo disparado por evento tem um reconciliador (a pergunta "o que está devido", uma consulta de conjunto) que enfileira o que falta; a chave única por tipo e assunto torna a reenfileiração inofensiva. Nada de `sleepUntil` nem de estado escondido no processo.
3. **Atrasado é adiado, nunca perdido.** Cada agenda guarda a próxima execução; uma parada atrasa, não apaga. Onde o horário importa para a pessoa (o resumo da manhã, o aviso do fim do período, os lembretes ao cliente), o tipo declara a sua janela, e um atraso que passou dela é registrado como pulado, nunca enviado fora de hora. Depois de uma parada as diárias saem espalhadas, nunca em rajada.
4. **Um de cada vez onde o fornecedor ou o recurso pedem**, garantido pelo banco (concorrência 1 por tipo ou por fonte), nunca por convenção: o DJEN (a API conta chamadas por endereço; captura, histórico, casos, vigia e mercado numa fila só), a leitura do tribunal, o download de um mês da ANAC, a cópia noturna, as fontes do Radar, o disco dos sites.
5. **Módulo só onde o escritório o tem** (o dono, 2026-12-05): um tipo de trabalho de um módulo roda só para escritórios que contrataram o módulo; uma agenda de módulo só fica ligada enquanto algum escritório o tem; a abertura de um processo pelo número no DJEN (0287) só para quem tem o módulo.
6. **A IA nunca gasta a tentativa de um escritório numa conta recusada** (0255): cada tipo declara as tarefas de IA que roda, e a reserva pula os tipos cujo provedor está fora; os operadores são avisados uma vez na queda e uma na volta.
7. **Um escritório nunca atrasa outro:** mensagens numa raia que nunca espera a IA; teto por escritório nas raias de IA; a ordem das mensagens a um mesmo contato preservada (dois envios ao mesmo contato nunca em paralelo).
8. **Toda chamada externa tem prazo**, menor que a reserva do trabalho, e nunca é cortada entre o pedido ao fornecedor e o registro do que ele respondeu.
9. **Nenhum dado pessoal em log nem em mensagem de erro:** o registro de um trabalho guarda tipo, chave (ids), contagens, códigos e milissegundos.
10. **A produção nunca honra um dublê** (`WHATSAPP_SIMULATOR`, `CALENDAR_FAKE`, `PSC_FAKE`, `INDICES_FAKE`, `RADAR_FAKE`, `AI_FAKE_PROVIDER`); um número simulado nunca chega ao fornecedor; uma entrega assinada pelo simulador só toca números simulados. O escritório de teste marcado pelo operador (0220) usa os dublês nos seus próprios trabalhos (voos simulados, tribunal de teste), e só ele.
11. **O cofre:** `VAULT_KEYS` nunca no banco, nunca na cópia, nunca entre ambientes, só nos processos que abrem o cofre. O login do advogado no tribunal só se abre para um lote que ele aprovou, no processo do navegador (`court_login_open`). Nenhuma senha, semente de segundo fator ou certificado fora das duas custódias.
12. **O trabalhador roda o mesmo commit que o app**; app e trabalhador entram juntos ou a entrega falha alto; uma versão nova é carregada com as chaves do servidor antes de trocar a que roda; a troca espera o trabalho em curso (nunca no meio de um processo de um lote do navegador).
13. **Nenhum teste toca a produção.** A homologação só recebe migrações do pipeline e só dados inventados; fixtures só com pessoas inventadas (CPFs de manual: 123.456.789-09, 529.982.247-25, 111.444.777-35; processos de 2099).
14. **Dois escritórios em todo teste do banco**, e as varreduras do catálogo: RLS em toda tabela, grants explícitos contra uma lista permitida, isolamento entre escritórios, toda tabela vista por uma pessoa declarada nas marcas ou isenta por nome.
15. **Migração aplicada nunca é editada** (o checksum do registro prova); tabelas e dados mudam por arquivo novo; funções, políticas, gatilhos e grants vivem como arquivos que se reaplicam quando o conteúdo muda.
16. **Configuração é dado:** raias, tipos, agendas, tentativas, espera entre tentativas, reservas, janelas, tetos e limiares de alerta ficam em tabelas.
17. **Toda escrita registra auditoria** dentro da transação que grava; o que o trabalhador faz por conta própria fica registrado como do Onejuri.
18. **Sem rastreador** na área logada e nas páginas por link; texto para pessoas em pt-BR, sem travessão, sem exclamação, sem emoji (o console do operador é isento); nenhum componente de licença paga; nenhum serviço específico da Cloudflare.
19. **O harness:** fontes canônicas em `CLAUDE.md`, `.claude/rules`, `.claude/skills` e `.claude/hooks`; espelhos gerados nunca editados à mão; tetos de tamanho checados no commit.
20. **Segurança do repositório:** nunca commitar `.env`, `.env.local` nem chaves; nunca empurrar sem pedido; o repositório é privado.

## 3. Dados: das tabelas de hoje ao esquema novo

### 3.1 As tabelas de hoje

| Tabela ou objeto | Migração | O que guarda | Destino na versão nova |
|---|---|---|---|
| `platform_settings` | 0002 | chave e valor da plataforma; deste domínio: `clock_beat`, `court_browser_beat`, as reservas e tentativas de cada fila (`conversation_agent`, `ai_runs`, `notices`, `drafts` e outras), os horários | dividida: as reservas, tentativas e esperas viram linhas de `ops.job_kinds`; as batidas viram `ops.worker_beats`; o resto vai para a configuração tipada (`ref.settings`, de outro domínio) |
| as 52 filas embutidas (173 colunas de fila em 48 tabelas de domínio: `claim_seq`, `claimed_at`, `attempts`, `next_attempt_at` e parecidas) | 0019 a 0399 | a reserva de cada trabalho na própria linha do domínio, cada uma com sua função `claim_*` e sua regra de reserva velha | substituídas por `ops.jobs`; a linha do domínio fica só com o seu estado (enviada, falhou, lida) |
| `backup_runs` | 0002 | 30 execuções da cópia lógica | substituída por `ops.backup_runs` (cópia cifrada fora do fornecedor: início, fim, tamanho, sha256 do objeto, onde está) e `ops.restore_drills` |
| `schema_migrations` | criada pelo portão remoto | versão e data | substituída por `ops.schema_migrations` (versão, checksum do texto normalizado em LF, quando, por qual commit) e `ops.repeatable_objects` (nome, tipo, hash, quando) |
| `file_copies`, `file_copy_removals` | 0205 | a cópia de cada arquivo num segundo bucket e o apagamento que chega a ela | saem; a cópia fora do fornecedor ganha `ops.file_sync` (objeto, versão, copiado em, apagado em) |
| `product_events`, `product_events_daily` | 0007 | eventos de uso e o resumo diário | mantidas, particionadas por mês (`analytics`), com a dobra noturna; partilhado com o console do operador |
| `ai_provider_health` | 0255 | provedores que recusam a conta da plataforma | mantida no esquema `ai` (domínio de IA); lida pela reserva para pausar tipos |
| `djen_probes` | 0201 | a vigia do DJEN | mantida (domínio de tribunais) |
| `notifications` | 0002 | o sino | fora deste domínio; a raia `send` escreve nela |
| os sete pulsos (`firm_pulse`, `case_pulse`, `firm_inbox_pulse`, `filing_pulse`, `funnel_pulse`, `firm_content_pulse`, `firm_site_pulse`) | 0096 a 0393 | um hash recalculado a cada pergunta | substituídos pelas marcas (`ops.firm_marks`, `ops.case_marks`) e por `live.my_marks()` |
| Inngest, espelho Drizzle | 0000 em diante | nada no banco | saem |

### 3.2 O esquema novo deste domínio

Dois esquemas. `ops`, nunca exposto, com RLS ligada e sem política (só o trabalhador e funções de definidor o tocam), entra na varredura do catálogo e nas listas da cópia. `live`, o único que o PostgREST expõe ao navegador, com 2 a 4 funções.

- `ops.jobs(id, kind, lane, org_id, key, payload, run_at, state, attempts, locked_until, locked_by, last_error_code, created_at, updated_at)`: chave única `(kind, key)` enquanto o estado é `queued` ou `running`; índice parcial `(lane, run_at)` onde `state = 'queued'`; `payload` só com ids e parâmetros, nunca dado pessoal; um trabalho morto é uma linha que o operador vê.
- `ops.job_kinds(kind, lane, source, module_key, ai_tasks, lease_seconds, max_attempts, backoff_steps, singleton, per_firm_cap, window, enabled)`: o catálogo dos tipos como dado, gerado a partir das declarações de cada domínio e conferido por teste.
- `ops.lanes(lane, concurrency, enabled)` e `ops.sources(source, concurrency, per_minute)` (a fonte de uma chamada externa: djen, projudi, agregador, anac, flightaware, bcb, ibge, cna, google-calendar, psc, zapsign, d4sign, dns, pagespeed, meta, openwa).
- `ops.schedules(kind, cadence, window, next_run, last_run, last_ok_at, last_result, enabled, module_key)`: o trabalho periódico como linhas com a hora da próxima execução.
- `ops.job_runs` (tipo, escritório, início, fim, código, milissegundos), particionada por mês, 30 dias.
- `ops.worker_beats(process, host, commit, lanes, at)`: uma linha por processo, a cada 30 s.
- `ops.alerts(condition, last_sent_at, count)`: no máximo um aviso por condição por hora.
- As marcas: `ops.mark_sources(table_name, state, topic, firm_path, case_path, ignored_columns, reason)` (toda tabela de `public` e dos esquemas de domínio em um de três estados: move a marca, referência da plataforma, isenta com motivo); `ops.mark_log(org_id, case_id, topic)` só com inserções, gravada por gatilhos de instrução gerados a partir da declaração (sem trava de linha, então duas transações não se travam por causa das marcas); `ops.firm_marks(org_id, topic, rev)`, `ops.case_marks(case_id, org_id, topic, rev)` e `ops.platform_rev`, atualizadas só pela dobra; a revisão lida é o contador mais o que está no registro ainda não dobrado, então nunca volta e nunca perde um commit tardio.
- `ops.time_sources(table_name, column_name, setting)`: os instantes guardados que mudam uma tela só com o tempo (uma janela de conversa fechando, uma espera que vira atrasada, uma audiência que passou), de onde `live.my_marks()` responde o próximo instante.
- `ops.backup_runs`, `ops.restore_drills`, `ops.file_sync`, `ops.erasures` (o que foi apagado desde a cópia, para reaplicar depois de uma restauração; partilhado com identidade e privacidade).
- `ops.schema_migrations`, `ops.repeatable_objects`.
- Funções: `worker.enqueue(kind, key, payload, run_at, org)` (chamada dentro do comando que cria o trabalho, com `pg_notify` da raia no commit), `worker.claim(lanes, n, process)`, `worker.finish`, `worker.fail`, `worker.tick()`, `worker.beat`; `ops.fold_marks()`; `live.my_marks(case_id)` (revisões por assunto do escritório, revisão do caso aberto, revisão da plataforma, sino não lido, contagem do que espera a pessoa, próximo instante que muda com o tempo, e se o trabalhador está em dia) e `live.link_mark(token)` (para as páginas por link, por tempo limitado).

### 3.3 O estado guardado que este domínio é dono

- As marcas de versão por escritório e assunto, por caso e assunto, e da plataforma (seção 5.4 da revisão).
- O estado de cada trabalho e a próxima execução de cada agenda.
- A saúde do trabalhador (batidas por processo) e os alertas enviados.
- As cópias e os ensaios de restauração.
- Não são deste domínio, mas são escritos por tipos de trabalho daqui: o estado do caso (`case_state`, casos-documentos), o que espera uma pessoa (`ops.attention`, trabalho-gestao-equipe), o registro do que o Onejuri fez (trabalho-gestao-equipe), o que o escritório pode (identidade), os cubos das decisões (tribunais).

## 4. Trabalho de fundo

### 4.1 Como ler a tabela

Raias (concorrência inicial como dado, a ajustar pela medida):

| Raia | O que leva | Concorrência inicial | Observação |
|---|---|---|---|
| `send` | mensagens a pessoas: WhatsApp oficial e OpenWA, e-mail, sino | 4, uma por contato | nunca espera a IA; ordem por contato |
| `core` | passos do produto que só tocam o banco e enfileiram outros | 8 | curtos, reserva de 60 s |
| `ai-interactive` | IA que uma pessoa espera (turno da conversa, documento enviado, relato, roteiro, perfil, página do site) | 4, teto de 2 por escritório | começa em menos de 1 s |
| `ai-background` | IA devida em minutos (peça, triagem, leitura, ações, categorias, fatos ao cliente) | 3, teto de 1 por escritório | |
| `ai-batch` | IA que ninguém espera (leituras semanais, temas do site) | 1 | pelo Message Batches |
| `external` | chamadas a fornecedores que não são IA nem mensagem, por fonte | por fonte (`ops.sources`) | DJEN uma por vez |
| `browser` | protocolo na tela do tribunal e conferência do login | 1 contexto | processo e chaves próprios |
| `render` | arquivos: Chromium (artes), LibreOffice (timbrado), PDFs (pacote, recibos, declarações, sites estáticos) | 1 a 2 | ferramenta aberta por trabalho, fechada após 10 min ociosa |
| `maintenance` | retenção, expiração, dobra das marcas, reconciliadores, uso, cópias, ensaio | 1 | espalha as diárias depois de uma parada |

Gatilhos: **E** (evento: enfileirado pelo comando ou pelo webhook que cria o trabalho, chave = o assunto, com o reconciliador de hora em hora), **I** (instante guardado: `run_at` gravado quando o fato é escrito ou muda, e o `tick` sonda os índices parciais como rede), **P** (periódico: linha em `ops.schedules`). "Só módulo" quer dizer que o tipo carrega `module_key`.

### 4.2 As 105 varreduras, uma a uma

| Varredura | Cadência | Em uso | Reivindica hoje (migração) | Tipo novo | Raia | Gatilho e quem enfileira |
|---|---|---|---|---|---|---|
| agenda-digests | 15 min | não | `agenda_digests_owed`, `reserve_agenda_digest` (0132, 0167); envia só das 7h às 12h | `agenda.digest` | send | P diário às 7h de Brasília por pessoa, janela até 12h |
| ai-health | 5 min | não | `ai_providers_down`, `record_ai_provider_check`, `claim_ai_health_alerts` (0255) | `ai.provider_check` | maintenance | E: a execução recusada pela conta enfileira a checagem com `run_at` a 5 min, de novo enquanto fora; o aviso vai pela `send` |
| ai-stale-runs | 15 min | sim | `expire_stale_ai_runs` (0016) | sai | | a reserva vencida do trabalho o devolve; a execução órfã fecha no `fail` |
| appeal-papers | 15 min | sim | `appeal_papers_owed` (0218) | `case.appeal_paper` | render | E: o pedido de justiça gratuita no recurso |
| area-script | 5 min | sim | IA; `claim_area_script_requests` (0273) | `firm.area_script` | ai-interactive | E: o pedido do roteiro da área no passo a passo |
| backup | diário 03:00 UTC | não | `runBackup` (JSONL no bucket do próprio projeto; 0002) | `ops.dump` | maintenance (no VPS) | P diário em hora sem uso, uma por vez, longe das outras diárias |
| bill-reminders | 30 min | não | `bill_reminder_firms`, `reserve_bill_reminders`, `claim_wa_outbox` (0321) | `finance.bill_reminder` | send | I: próximo lembrete na conta (3 dias antes, no vencimento, 7 depois, no horário do escritório), regravado quando a conta muda ou o pagamento é lido |
| billing-cancellations | 15 min | não | `settleDueBillingCancellations` (0004, 0202) | `billing.settle_cancellation` | maintenance | I: `run_at` no fim do período pago |
| billing-maintenance | diário 04:20 | não | `expire_stale_billing_leases` e checkouts abandonados (0004) | `billing.expire_lease` | maintenance | I: prazo da reserva; sai com a escada herdada, se o dono decidir |
| billing-term-end | diário 13:15 UTC | não | `claim_term_end_notices`, `claim_access_end_notices`, `claim_access_endings` (0011) | `billing.term_notice` | send | I: dias antes do fim do período, com janela de horário; o acesso avulso sai com a escada herdada |
| case-advance | 5 min | sim | `claim_case_advances` (0039, 0055; estaciona o que não vence) | `case.advance` | core | E: todo comando que muda os fatos do caso (chave = caso, `run_at` +1 s para juntar); I: `next_change_at` do estado do caso |
| case-documents | 5 min | sim | IA; `claim_case_documents` (0024; limpeza antes) | `case.document_check` | ai-interactive; nova tentativa em ai-background | E: o envio confirmado do arquivo |
| case-drafts | 5 min | sim | `approve_case_drafts_unattended`, `claim_case_drafts` (0029, 0182) | `case.draft` e `case.draft_approve` | ai-background; core | E: o pedido da peça; a aprovação enfileirada pelo fim da escrita |
| case-forecasts | 30 min | não | `refresh_case_forecasts` (0250, 0331, 0374) | `analytics.case_forecast` | maintenance | E: processo distribuído ou cubo novo; P diário de conferência; só módulo |
| case-interviews | 5 min | sim | `interviews_to_start`, `interviews_open`, `interview_resumes_owed` (0095, 0351) | `case.interview_step` | send | E: o caso que pede a entrevista; I: o lembrete da que espera |
| case-statements | 5 min | sim | IA; `claim_case_statements`, `account_asks_owed` (0026, 0092) | `case.statement` | ai-interactive | E: o áudio ou o texto do relato; a cronologia enfileirada pela transcrição |
| chat-data-checks | 5 min | sim | `chat_data_checks_owed` (0232) | `conversation.data_check` | send | E: o aceite que deixou a conferência devida |
| chat-questions | 5 min | sim | `chat_questions_owed` (0233) | `conversation.question` | send | E: a pergunta devida ao cliente no chat |
| chatwoot-mirror | 5 min | sim | `chatwoot_claim_conversations`, `chatwoot_claim_rooms` (0223, 0238) | sai | | o Chatwoot sai (o dono, 2026-12-03) |
| chatwoot-upkeep | 15 min | não | `chatwoot_claim_account`, `chatwoot_claim_deletions` (0223, 0375) | sai | | idem |
| client-money | 10 min | sim | divisão do valor liberado, `claim_money_statements` (0156) | `finance.money_split` e `finance.money_statement` | core; render | E: a liberação registrada como recebida, o repasse, o pedido do extrato |
| client-notices | 10 min | sim | `notice_firms`, `reserve_client_notices` por escritório (0038, 0351), `claim_wa_outbox` | `notice.client` | send | I: o próximo aviso de cada caso guardado (passos da audiência, andamento a cada 15 dias, horário de envio); o laço por escritório vira uma consulta de conjunto |
| content-pautas | 10 min | sim | IA; `content_work_due` (0383; reivindica) | `content.write` | ai-interactive | E: a reescrita pedida e o plano da semana |
| content-plan | hora, :10 | não | `content_plan_due` (0383; grava o plano) | `content.plan` | core | P por escritório com Conteúdo; I: a arte pedida cinco dias antes |
| content-readings | 30 min | não | `content_readings_due` (0383) | `content.read_area` | ai-batch | P semanal por área |
| conversation-turns | 5 min | sim | `claim_conversation_turns` (0048, 0050) | `conversation.turn` | ai-interactive | E: a mensagem recebida (chave = conversa, `run_at` +5,5 s para juntar; hoje um sono de 5,5 s dentro da função) |
| court-tracking | 10 min | não | `claim_proceeding_reads` (0031, 0119), horas do Projudi | `lawsuit.read_course` | external (projudi, agregador) | I: a próxima leitura de cada processo, na janela de horas da fonte; só onde a leitura está ligada |
| deadline-counts | 5 min | sim | `claim_deadline_counts` (0034, 0354) | `deadline.count` | core | E: o prazo criado de uma publicação ou da importação |
| djen-capture | 5 min | não | `prepare_djen_captures`, `claim_djen_captures` (0028) | `djen.capture` | external (djen) | P diário por inscrição na OAB; E: inscrição nova |
| djen-cases | 15 min | não | `prepare_djen_case_reads`, `claim_djen_case_reads` (0287) | `djen.open_case` | external (djen) | E: número visto no DJEN sem caso; só módulo |
| djen-history | 5 min | não | `claim_proceeding_history_reads` (0286) | `djen.history` | external (djen) | E: processo do passado acrescentado |
| djen-watch | 15 min | não | `djen_probe_due` (0201, 0275) | `djen.probe` | external (djen) | P de hora em hora; a queda avisada pela send |
| document-reuse | 5 min | sim | `document_reuses_due` (0157) | `case.reuse_documents` | core | E: caso novo de cliente que volta |
| files-copy | 30 min | não | `file_copy_removals_due` (0205) | sai; entra `files.sync_outside` | maintenance | E: arquivo gravado ou apagado; P noturno de conferência |
| files-upkeep | hora, :20 | não | `expire_file_reservations` (0018, 0074) | `files.expire_reservation` | maintenance | I: o prazo da reserva do envio |
| filing-access | 5 min | sim | `filing_access_owed`, `reserve_filing_access_ask` (0304) | `filing.ask_access` | send | E: pacote pronto na tela de um tribunal que pede o acesso do advogado |
| filing-lookup-asks | 30 min | não | `filing_lookup_asks_owed`, `reserve_filing_lookup_ask` (0317) | `filing.ask_lookup` | send | I: um dia depois do protocolo que pode estar no tribunal |
| filing-packages | 5 min | sim | `claim_filing_packages` (0027; apaga arquivos antes) | `filing.build_package` | render | E: pacote pedido pela pessoa ou pelo Onejuri |
| filing-submissions | 5 min | sim | `claim_filing_submissions` (0101, 0267) | `filing.submit` | external (canal do tribunal, tribunal de teste) | E: protocolo decidido |
| filing-waits | hora, :20 | não | `filing_waits_owed`, `reserve_filing_waits` (0269) | `filing.remind_wait` | send | I: dias de espera do pacote pronto, no horário |
| finance-categorize | 5 min | sim | IA; `claim_finance_categorization` (0128) | `finance.categorize` | ai-background | E: linhas do extrato importadas |
| finance-closing | diário 09:00 | não | `close_finance_months_by_one` (0137) | `finance.close_month` | maintenance | P diário, fecha a partir do dia 25 |
| finance-documents | diário 05:40 | não | `finance_unused_documents` (0140, 0165) | `finance.drop_unused_document` | maintenance | I: um dia depois da reserva |
| finance-receipts | 5 min | sim | `claim_finance_receipts` (0152) | `finance.issue_receipt` | render | E: recibo devido |
| finance-retention | diário 05:20 | não | `finance_retention_sweep` (0127) | `finance.retention` | maintenance | P diário |
| finance-series | diário 06:10 | não | `finance_series_sweep` (0151) | `finance.series` | maintenance | P diário |
| firm-personality | 5 min | sim | IA; `claim_personality_requests` (0272) | `firm.personality` | ai-interactive | E: o pedido no passo a passo |
| flight-alerts | 5 min | sim | `claim_flight_alerts`, `reserve_flight_alert` (0047) | `pax.flight_alert` | send | E: alerta guardado; só módulo |
| flight-checks | 30 min | não | `claim_flight_checks` (0030); um mês da ANAC baixado uma vez | `pax.flight_check` | external (anac, um mês por vez) | E: trecho acrescentado; só módulo |
| flight-watch | 10 min | sim | `claim_trip_watch` (0051, 0172), `claim_flight_alerts` | `pax.watch_trip` | external (flightaware, teto diário pago conferido na reserva) | I: janela e intervalo de cada viagem; só módulo |
| funnel | 5 min | sim | `funnel_due` (0336; insere e reivindica) | `funnel.follow` | core | E: cada evento da conversa (a etapa vem da resposta do turno) |
| hearing-briefs | 30 min | não | `hearing_briefs_owed`, `reserve_hearing_staff_message` (0187) | `hearing.brief` | send | I: dois dias úteis antes da audiência |
| hearing-calendar | 10 min | sim | `claim_hearing_syncs`, `claim_hearing_removals` (0037) | `hearing.calendar_sync` | external (google-calendar) | E: audiência gravada, mudada ou retirada |
| hearing-results | 15 min | sim | `hearing_results_owed`, `reserve_hearing_staff_message` (0188) | `hearing.ask_result` | send | I: uma hora depois do início |
| hiring-documents | diário 05:55 | não | `hiring_unused_documents` (0324) | `team.drop_unused_resume` | maintenance | I: um dia depois da reserva |
| import-sweep | diário 05:10 | não | `expire_import_batches` (0032) | `import.expire_batch` | maintenance | I: o prazo do lote |
| intermediate-pieces | 10 min | sim | `intermediate_pieces_owed` (0189, 0289) | `piece.start_owed` | core | E: publicação ou condenação que pede a próxima peça |
| lawsuit-amounts | diário 10:20 | não | `lawsuit_amounts_owed` (0184, 0214), séries do Banco Central | `lawsuit.amount_due` | external (bcb) | P diário; E: depósito registrado |
| lawsuit-outcomes | 10 min | sim | leituras de `movements`, `publications`, `lawsuit_facts`; `close_cases_by_one` (0130) | `lawsuit.outcome` | core | E: movimento, publicação ou fato gravado |
| lead-followups | 15 min | sim | `followups_owed`, `settle_followups` (0356) | `conversation.followup` | send | I: o próximo passo do acompanhamento guardado na conversa |
| maintenance | diário 04:30 | não | `rollup_product_events`, `purge_product_events` (0007) | `ops.usage_rollup` | maintenance | P diário |
| market-reading | 5 min | não | `market_plan_captures`, `market_days_due`, `record_market_day` (0190, 0250) | `analytics.market_day` | external (djen, a mesma fila) | P diário incremental, direto para os cubos; só tribunais onde litigam escritórios com o módulo |
| marketing-cost-channels | 15 min | sim | `marketing_costs_due` (0378; insere, propõe e reivindica) | `marketing.cost_channel` | ai-background | E: custo registrado |
| meeting-reminders | 15 min | não | `reserve_meeting_reminders` (0350) | `meeting.reminder` | send | I: a véspera da reunião |
| newsletter | 5 min | não | `newsletter_sends`, `claim_newsletter_batch` (0010) | `newsletter.batch`, se ficar | send | E: envio iniciado; uma por vez; decisão do dono sobre a pilha herdada |
| package-signatures | 5 min | sim | `claim_package_signatures` (0042) | `filing.sign_package` | external (psc) | E: pacote pronto que deve assinatura |
| passenger-welcome | 5 min | sim | `welcomes_owed`, `reserve_passenger_welcome` (0174, 0220) | `pax.welcome` | send | E: o passageiro concordou; só módulo |
| pax-readings | 5 min | sim | IA; `claim_pax_document_readings` (0070, 0074; teto diário) | `pax.read_document` | ai-interactive | E: documento anexado pela agência; teto diário por parceiro conferido na reserva; só módulo |
| pax-retention | diário 07:20 | não | `pax_retention_sweep`, `pax_file_removals_due` (0072, 0106) | `pax.retention` | maintenance | P diário; só módulo |
| pax-unagreed-departures | hora, :40 | não | `pax_unagreed_notices_owed` (0094) | `pax.unagreed_notice` | send | I: dias antes da partida; só módulo |
| payroll-documents | diário 05:50 | não | `payroll_unused_documents` (0323) | `team.drop_unused_payroll_document` | maintenance | I: um dia depois da reserva |
| piece-facts | 5 min | sim | IA; `claim_piece_fact_checks` (insere a fila), `piece_fact_messages_owed` (0182) | `piece.client_facts` | ai-background; a mensagem na send | E: peça pronta |
| piece-filings | 10 min | sim | `claim_piece_filings` (0189) | `piece.file` | external (canal do tribunal) | E: o advogado decidiu protocolar |
| pop-case-openings | 10 min | sim | `pop_case_openings_due`, `apply_pop_by_one` (0320) | `task.pop_on_case_open` | core | E: caso aberto |
| publication-acks | 5 min | sim | `publication_acks_owed` (0104, 0295) | `publication.ack_notice` | send | E: publicação triada; I: de novo uma vez por dia, depois do horário, até alguém dizer ciente |
| publication-actions | 10 min | sim | IA; `claim_publication_actions` (0186) | `publication.action` | ai-background | E: triagem feita |
| publication-reading | 5 min | sim | IA; `settle_publication_readings`, `claim_publication_readings` (0040) | `publication.read` | ai-background | E: publicação triada como prazo ou audiência |
| publication-triage | 5 min | sim | IA; `claim_publication_triage` (0028) | `publication.triage` | ai-background | E: publicação capturada (a cadeia deixa de andar um elo por batida) |
| purge-leads | diário 04:40 | não | `purge_expired_leads` (0010) | `leads.purge` | maintenance | I: sete dias depois da inscrição não confirmada (a promessa da página) |
| radar-court-numbers | hora, :50 | não | `refresh_radar_court_numbers` (0376) | `radar.court_numbers` | external (djen) | P diário por tribunal, nova tentativa na hora |
| radar-sources | hora, :40 | não | `radar_sources_due` (0319) | `radar.read_source` | external (cna, ibge) | I: a próxima leitura de cada fonte |
| referral-asks | 10 min | sim | `referral_asks_owed` (0183) | `referral.ask` | send | E: o cliente confirmou o dinheiro |
| resume-readings | 5 min | sim | IA; `candidate_reading_due` (0324; reivindica) | `team.read_resume` | ai-interactive | E: candidatura recebida |
| session-limits | 5 min | sim | `sessions_to_count`, `record_session_limit` (0219, 0226) | `session.count_limit` | core | E: sessão lida da pauta, gravada ou mudada |
| signature-links | 5 min | sim | `signature_links_owed` (0231) | `conversation.signature_link` | send | E: envelope pronto para o cliente assinar no chat |
| signatures | 10 min | sim | `claim_signature_envelopes`, `signature_envelopes_to_poll`, `signature_cancels_to_send` (0023, 0254) | `signature.open`, `signature.poll`, `signature.cancel` | external (zapsign, d4sign) | E: envelope reservado, cancelamento; I: a próxima consulta de um pendente sem aviso do fornecedor |
| site-articles | 5 min | sim | IA; `claim_site_articles` (0384) | `site.write_article` | ai-interactive | E: artigo pedido |
| site-builds | 5 min | sim | `claim_site_publishes` (0384) | `site.build` | render | E: publicação pedida |
| site-diagnoses | 5 min | não | `claim_site_diagnoses` (0384), PageSpeed | `site.diagnose` | external (pagespeed) | E: diagnóstico pedido; P semanal |
| site-disk | 5 min | não | `site_sync_list`, `record_site_synced` (0384); escreve `/sites` no VPS | `site.sync_disk` | maintenance, no servidor que tem a pasta da borda | E: build pronto; P de conferência |
| site-domains | 10 min | sim | `claim_site_domains` (0384) | `site.check_domain` | external (dns) | E: domínio informado; I: nova consulta enquanto pendente |
| site-members | 15 min | não | `site_members_to_ask` (0384) | `site.ask_member` | send | E e I: membro a perguntar |
| site-pages | 5 min | sim | IA; `claim_site_pages` (0384) | `site.write_page` | ai-interactive | E: site pedido |
| site-topics | diário 09:20 | não | IA; `site_attendance_subjects`, `record_site_topics` (0384) | `site.topics` | ai-batch | P diário |
| team-documents | diário 05:45 | não | `team_unused_documents` (0322; 3,7 s numa chamada) | `team.drop_unused_document` | maintenance | I: um dia depois da reserva |
| team-exits | 30 min | não | `end_team_accesses_due` (0322) | `team.end_access` | core | I: o dia da saída |
| template-imports | 5 min | sim | IA; `expire_template_imports`, `claim_template_imports` (0067, 0079) | `library.import_template` | ai-interactive | E: documento enviado; I: a expiração |
| trip-day | 5 min | sim | `reserve_trip_day_message` (0173, 0220) | `pax.trip_day_message` | send | I: duas horas antes da partida e meia hora depois do pouso; só módulo |
| usage-meter | hora, :25 | não | `record_usage_day` (0202) | `billing.usage_day` | maintenance | P diário, uma consulta de conjunto |
| vault-upkeep | diário 04:50 | não | `expire_connections` (0017) | `vault.expire_connections` | maintenance | I: a validade de cada conexão |
| weekly-digests | 15 min | não | `weekly_digests_owed`, `reserve_weekly_digest` (0200) | `firm.weekly_digest` | send | P semanal, segunda de manhã por pessoa, com janela |
| whatsapp-media | 5 min | sim | `claim_wa_media` (0019) | `wa.fetch_media` | external (meta, openwa) | E: webhook com mídia; depois enfileira o turno |
| whatsapp-outbox | 5 min | sim | `claim_wa_outbox` (0019; marca antes o que ficou em envio) | `wa.send` | send, ordem por contato | E: a linha gravada na saída |
| whatsapp-profile | 30 min | não | `wa_numbers_profile_due` (0262) | `wa.sync_profile` | external (meta) | E: marca ou dados do escritório mudaram |
| whatsapp-scheduled | 5 min | sim | `send_due_wa_messages` (0328) | `wa.send_scheduled` | send | I: o instante do "enviar depois" |

Resumo: 105 varreduras viram cerca de 110 tipos (3 saem: as duas do Chatwoot e a cópia dos arquivos; `ai-stale-runs` vira regra da fila; algumas se dividem em dois ou três tipos). Por gatilho, cerca de 60 por evento, 26 por instante guardado e 19 periódicas, o que bate com a divisão da auditoria (60, 25, 20). 27 das 52 funções `claim_*` fazem limpeza antes, depois ou dentro da reserva (`attack-work`, Q4): na versão nova a limpeza é um tipo de manutenção próprio ou uma regra da fila, nunca escondida dentro da pergunta. Cinco reservas marcam como feito sem prazo (`claim_term_end_notices`, `claim_access_end_notices`, `claim_access_endings`, `claim_deadline_lines_left`, `claim_ai_health_alerts`): na fila nova uma reserva tem sempre prazo.

### 4.3 Os três laços do VPS

| Laço hoje | Pergunta | Medido | Tipo novo | Raia | Gatilho |
|---|---|---|---|---|---|
| `conversor` (`clock/conversor.ts`) a cada 5 s | `claim_letterhead_paper`, `record_letterhead_paper` (0300) | 195.186 perguntas para 1 timbrado | `brand.letterhead_paper` | render (LibreOffice aberto por trabalho) | E: o Word do timbrado enviado |
| `artes` (`clock/artes.ts`) a cada 5 s | `claim_content_art`, `record_content_art`, `content_art_progress` (0387) | 2.713 perguntas em 11 horas, 420 ms cada no host em swap | `content.draw_art` | render (Chromium aberto por trabalho, sem rede) | E: a arte pedida |
| `navegador` (`lib/court-browser/worker.ts`) a cada 10 s | `claim_court_login_check` (0268), `claim_filing_batch` (0264), `court_browser_beat` a cada 60 s | 118.335 e 118.330 perguntas para 6 lotes | `filing.check_court_login`, `filing.browser_batch` | browser (processo próprio, Chromium por lote) | E: o advogado deu o login, aprovou o lote |

Os três laços somavam 28,2% de tudo o que o banco recebeu (434.564 pedidos). Na versão nova nenhum pergunta: o banco os acorda.

### 4.4 O trabalho logo depois da resposta

Cada chamada vira um `worker.enqueue` dentro da transação do comando, com `run_at` agora; o trabalhador começa em menos de um segundo. Os rótulos de hoje e o tipo novo:

- Do caso: `case-advance` (`case.advance`), `case-document` (`case.document_check`), `case-statement` (`case.statement`), `case-draft` (`case.draft`), `case-interview` (`case.interview_step`), `piece-facts`, `piece-filings`, `appeal-papers`, `filing-package`, `filing-submission`, `package-signature`, `signature-open` e `signatures.open` (`signature.open`), `signature-links`, `deadline-count` e `deadline-counts` (`deadline.count`), `session-limits`, `lawsuit-outcomes`, `proceeding-read` (`lawsuit.read_course`).
- Das publicações: `djen-capture`, `djen-history`, `djen-cases`, `publication-triage`, `publication-reading`, `publication-actions`, `publication-acks`.
- Da conversa: `conversation-turn` (com o atraso de 5,5 s como `run_at`), `whatsapp-media`, `referral-asks`, e as notícias à equipe dadas depois da resposta (`person-called-notice`, `meeting-lawyer-notice`, `meeting-tell-client`, `conversation-holder-notice`, e pelo `later` do atendimento `conversation-passed-notice`, `conversation-note-notice`, `room-mention-notice`), todas `notify.staff` na raia send.
- Do escritório e do marketing: `area-script`, `personality`, `letterhead-paper`, `content-work`, `site-work` (páginas, artigos, build, domínio), `resume-reading` (três lugares), `template-import`, `newsletter`.
- Do financeiro: `finance-categorize`, `finance-receipts`, `client-money`, `money-statements`, `client-notices` e `client-notices-firm`.
- Das audiências: `hearing-calendar`.
- Do módulo de passageiros: `pax-reading`, `trip-day`, `passenger-welcome`, `flight-alert`, `flight-check`.
- `after()` direto: o processamento do webhook de cobrança e o e-mail de boas-vindas (`auth/callback`, `welcome-actions`) viram tipos da raia send e core; o webhook só grava o evento e enfileira.
- Saem: `sweeps-while-used` (a rodada enquanto o ONE é usado) e os quatro do Chatwoot (`chatwoot-mirror`, `chatwoot-rooms`, `chatwoot-given-back`, `chatwoot-person-wrote`).

Onde a pessoa vê o texto sendo escrito (um rascunho curto na tela), a resposta sai em fluxo da própria requisição web pelo mesmo executor e fica registrada igual; o que leva minutos nunca mais vive dentro de uma requisição.

### 4.5 O trabalhador da versão nova

- **Um processo por função, três contêineres** no servidor (imagens fixadas na versão do app, Node 24): `worker` (raias send, core, ai-interactive, ai-background, ai-batch, external, maintenance), `navegador` (raia browser, com as chaves que abrem o cofre e o Chromium aberto por lote) e `render` (raia render, imagem do Playwright com LibreOffice e as fontes métricas; Chromium e LibreOffice abertos por trabalho e fechados após 10 min ociosos). Cada serviço recebe só os segredos de que precisa: o `render` não recebe `VAULT_KEYS` nem chaves de fornecedor.
- **Acordado pelo banco:** cada processo segura uma conexão de sessão só para `LISTEN` (o pooler em modo sessão, porta 5432 em IPv4, ou a conexão direta, que pede IPv6 ou o complemento IPv4 de cerca de US$ 4 por mês: a conferir no primeiro dia) e um pool pequeno para o trabalho; dorme até um `NOTIFY`, até o próximo `run_at` ou até 60 s (a rede de segurança), o que vier primeiro; reserva com `for update skip locked` por raia.
- **A reserva** (`worker.claim`) respeita a concorrência da raia e da fonte, o teto por escritório, a pausa da IA por tarefa e o módulo; devolve o trabalho, o assunto e a versão das instruções numa viagem só. `worker.finish` grava, registra o custo e enfileira o passo seguinte na mesma transação.
- **O `tick`** (uma instrução por minuto): transforma as agendas vencidas em trabalhos, sonda os índices parciais dos instantes guardados, devolve as reservas vencidas e dobra as marcas se ninguém dobrou.
- **O reconciliador** (de hora em hora, uma consulta por tipo de evento): roda a pergunta "o que está devido" do tipo e enfileira o que falta. É o "recalculado dos dados" da regra 6. As sete perguntas `_due` que hoje escrevem (`candidate_reading_due`, `content_work_due`, `funnel_due`, `marketing_costs_due`, `content_readings_due`, `content_plan_due`, `end_team_accesses_due`) viram duas coisas separadas: a pergunta estável e o comando que age.
- **Prazos e falhas:** cada chamada externa com `AbortSignal` e prazo menor que a reserva; tentativas e espera crescente como dado; um trabalho que esgota as tentativas fica morto e visível; um disjuntor por fonte (o DJEN fora, o provedor de IA recusando) e um disjuntor do banco (quando reservar falha ou demora, o processo espera mais a cada vez, avisa e não martela; o contrário do que a rodada enquanto o ONE é usado fazia na parada de 2026-12-08).
- **A batida:** `worker.beat` a cada 30 s por processo; a área logada diz que o Onejuri está atrasado depois de 2 min sem batida (lido de `live.my_marks`); o alerta sai depois de 15 min, de dois lugares para nenhum relatar a própria morte: o próprio trabalhador (fila funda por raia, trabalhos mortos, agenda atrasada, swap e espera no pool lidos das métricas do projeto) e uma rota agendada na Vercel a cada 10 min (a batida velha, o banco que não responde). Um e-mail ao operador pelo Resend, no máximo um por condição por hora.
- **Módulos e escritório de teste:** um tipo com `module_key` só reserva trabalho de escritório que tem o módulo; a agenda de um módulo só liga enquanto algum escritório o tem; o escritório de teste usa os dublês nos seus trabalhos.
- **Declarado onde mora:** cada domínio declara os seus tipos em `src/domains/<nome>/work/kinds.ts` (raia, fonte, gatilho, janela, tarefas de IA, módulo, reconciliador ou agenda) e o seu handler em `work/`; um script gera o índice e as linhas de `ops.job_kinds` e `ops.schedules`; um teste confere que todo tipo tem handler, raia e gatilho, que todo tipo de evento tem reconciliador e que nenhum handler importa `next/*`. Nenhum arquivo central editado por todos (hoje o teste do registro está em 39 commits e o `registry.ts` em 26).
- **A entrega ao servidor:** o mesmo commit do app, empacotado por esbuild; uma chave de deploy restrita a um comando (`receber.sh` novo, versionado e instalado por um passo de preparação com conferência do hash, nunca mais à mão); cada versão carregada com as chaves do servidor antes de trocar; três versões guardadas; troca só do serviço cujo pacote mudou; parada elegante (a reserva devolve o que não terminou).

### 4.6 Um dia ocioso e a carga

- Hoje (medido e estimado pela auditoria): cerca de 25 mil pedidos HTTPS por dia do relógio mais cerca de 47 mil dos três laços, cerca de 70 mil por dia com ninguém usando; 96% respondem "nada"; as sondagens e os laços somaram 41,6% do tempo do banco em 48 dias.
- Versão nova (estimativa): 1.440 sondas de segurança, cerca de 200 execuções agendadas, 24 rodadas do reconciliador e as dobras só quando há marca: cerca de 3 a 5 mil instruções por dia em poucas conexões e nenhum pedido HTTP. Memória ociosa (estimativa): cerca de 0,3 a 0,5 GB para os três processos, contra 712 MB em uso e 5,15 GB de limites hoje.
- O que cresce primeiro com escritórios (da revisão): o OpenWA (300 a 500 MB por número, se escolhido), o navegador (um lote por vez hoje: o número de contextos vira dado) e a IA (lotes e tetos por faixa). Nada disso muda o desenho.

## 5. Telas

- **Console do operador, a fila** (`/admin/trabalho`, nova): por raia, quantos esperam e há quanto tempo o mais velho; os que rodam; os mortos com "tentar de novo" e "descartar" (comandos com segundo fator e auditoria); as agendas com última execução, resultado e próxima; a batida de cada processo; os alertas enviados. Leituras: uma por parte (resumo das raias, lista de mortos paginada pelo endereço, agendas, batidas). Ilhas de cliente: os botões e os filtros. Ao vivo: o assunto `work` da marca da plataforma, a cada 20 s.
- **Console do operador, cópias** (`/admin/backups` hoje; mesmo lugar): as cópias noturnas (data, tamanho, sha256, onde estão, retenção), o último ensaio de restauração (data, resultado, teste de isolamento), "fazer agora" (enfileira `ops.dump`, uma por vez). Sem baixar a cópia pelo app: ela é cifrada fora do fornecedor, e quem a abre é o dono com a chave. Uma leitura; uma ilha (o botão); ao vivo pela marca da plataforma.
- **Saúde no início do console** (`/admin`): uma linha por coisa que pode parar (trabalhador, agendas atrasadas, cópia, ensaio, IA, DJEN), cada uma com seu estado; uma leitura.
- **A linha "o Onejuri está atrasado"** na moldura da área logada, quando a batida passa de 2 min: sem leitura própria, vem de `live.my_marks`.
- **A ilha ao vivo** em toda tela que segue o banco (o gancho único da seção 6.1): diz quando conferiu por último, diz que não conseguiu conferir desde tal hora (nunca uma contagem menor no lugar), oferece tentar de novo. Uma leitura da marca por aba visível; relê só a parte cujo assunto andou.

## 6. O que se reaproveita

### 6.1 Pacotes e arquivos

| O que | Veredito | Por quê |
|---|---|---|
| `lib/jobs/schedule.ts` | levado com mudanças | os tipos de cadência, `isValidWhen` e `slowestSweeps` servem às agendas e ao registro; `clockOrder` e `inTurn` saem (não há mais batida em série) |
| `lib/jobs/sweeps.ts`, `registry.ts`, `registry.test.ts` | reescritos | viram o laço das raias e as declarações por domínio com índice gerado e teste |
| `lib/jobs/soon.ts`, `while-used.ts`, `clock-beat.ts` | saem | o enfileiramento na transação e a batida do trabalhador tomam o lugar |
| `clock/main.ts` | reescrito | vira a entrada do `worker` |
| `clock/navegador.ts`, `lib/court-browser/*`, `clock/navegador-smoke.mjs` | levados com mudanças | a lógica do navegador fica; a pergunta a cada 10 s vira reserva acordada pelo banco |
| `clock/conversor.ts`, `clock/artes.ts` | fundidos na raia render | o desenho (`lib/content-art/*`) e a conversão (`lib/brand/letterhead-paper-work.ts`) vão com seus domínios; o laço sai |
| `clock/build.mjs` | levado com mudanças | esbuild do mesmo commit; os dublês de `next/server` deixam de ser precisos quando `work/` não importa o Next |
| `clock/compose.yml` | reescrito | três serviços, segredos por serviço, Node 24, imagem do Playwright igual à do app com LibreOffice; sem Gotenberg sempre ligado |
| `clock/receber.sh` | levado com mudanças | chave restrita, versão testada com as chaves do servidor e três versões ficam; troca só do que mudou, instalação versionada, conferência dos nomes dos segredos |
| `packages/jobs`, `app/api/inngest`, o passo de sincronização | saem | o Inngest não guarda nada desde 2026-11-14 |
| `packages/backup` | reescrito | vira `pg_dump` cifrado no VPS com cópia fora do fornecedor e ensaio mensal; a ideia de `NEVER_BACKED_UP` com teste fica como lista de exclusão do dump |
| `components/product/use-live-read.ts`, `lib/cases/pulse.ts` | levados com mudanças | um gancho só (`useLive`) lê `live.my_marks` uma vez por aba e relê só a parte cujo assunto andou; as cadências ficam (20 s, 1,5 s por 30 s, 2 s, 4 s, 60 s, 8 s, nada com a aba escondida); `SCREEN_CHANGED` sai (o sino segue a própria marca) |
| `components/product/use-fresh.ts` | levado como está | puro e testado |
| os sete pulsos | saem | as marcas tomam o lugar |
| `.github/workflows/ci.yml`, `deploy.yml` | reescritos | um fluxo só (seção 6.2) |
| `scripts/db-embedded/run.mjs`, `supabase-shim.sql` | levados com mudanças | pasta de dados e porta por worktree, banco modelo pelo hash do esquema, workers em paralelo, milissegundos por arquivo, objetos reaplicáveis |
| `scripts/db-embedded/pull-schema.mjs`, `packages/db/src` (Drizzle), `drizzle.*.config` | saem | sem importador |
| `scripts/remote-db-gate.mjs` | reescrito | vira o migrador do pipeline: as recusas ficam (alvo local, banco estranho, trava), entram checksum, `lock_timeout`, a regra de ordem e a proibição de testes na produção |
| `scripts/check-db-refs.mjs` | sai | os tipos gerados do esquema fazem isso no compilador |
| 22 testes que leem o SQL com expressões regulares | saem | as listas fechadas são declaradas uma vez e geradas |
| `scripts/prune-messages.mjs` | levado com mudanças | um catálogo por domínio |
| `scripts/check-mui-classes.mjs` | sai, salvo no console | a área logada deixa o MUI |
| `scripts/sync-agent-harness.mjs`, `test-agent-harness.mjs` | levados com mudanças | `AGENTS.md` aninhado por domínio e checagens novas (seção 6.4) |
| `scripts/djen-systems.mjs`, `art-widths.mjs`, `brazil-map-shapes.mjs` | levados como estão | ferramentas puras de seus domínios |
| `scripts/prepare-supabase-local.mjs`, `supabase/config.toml`, `db:start`, `db:stop`, `test:db`, `test:db:ci` | saem | o caminho com Docker nunca rodou aqui; os modelos de e-mail do Auth são de identidade |
| `apps/web/scripts/brand-assets.mjs`, `packages/design-tokens/scripts/generate-tokens.mjs` | levados como estão | a marca e os tokens não mudam (regra 9) |
| `apps/web/scripts/generate-icon-stubs.mjs` | sai | sem a ponte Nexture |
| `apps/web/scripts/marketing-shots.mjs` | levado com mudanças | serve ao `marketing-verify` |
| `lib/testing/embedded-db.ts`, `embedded-select.ts` | saem | o emulador do supabase-js não é preciso: o servidor fala SQL e os testes usam o mesmo módulo `db` |
| `packages/db/tests` (366 arquivos) | substância levada | as regras e recusas viram testes por domínio com fixture comum; `0003` e `0012` viram invariantes gerados |
| `apps/web/e2e/baseline.spec.ts`, `playwright.config.ts` | levados com mudanças | os 14 continuam; entram 5 jornadas autenticadas |
| `apps/web/vitest.config.ts` | levado com mudanças | `node` por padrão, jsdom só para `.test.tsx` |
| `apps/web/eslint.config.ts` | reescrito | sem programa de tipos; fronteiras novas (seção 6.5) |
| `apps/web/next.config.mjs` | reescrito | sem ignorar tipos e lint; sem a lista de `transpilePackages` do Inngest e do Drizzle |
| `packages/tsconfig.adapters.json` | generalizado | um tsconfig base apagável para todos os pacotes, com referências de projeto |
| `.husky/pre-commit`, `.lintstagedrc` | reescritos | sem esconder mudanças de ninguém (sem stash), checagens do harness só quando seus arquivos mudam |
| `packages/atendimento` (o kit) | sai do repositório | o Chatwoot sai; os arquivos de implantação do OpenWA vão para `infra/` (atendimento) |
| `docs/DEPLOY.md` | reescrito | descreve o flyee.club, Stripe e uma licença paga |
| `docs/HISTORICO.md` (921 KB), `apps/web/ARCHITECTURE.md` (348 KB), `packages/db/README.md` (96 KB) | não levados como arquivos | são a especificação de paridade, só leitura; a versão nova usa leia-mes por domínio e decisões em arquivos separados |
| `.env.example`, `vercel.json` | reescritos | nomes de verdade, a região `gru1` no arquivo, a versão do Node |

### 6.2 CI e entrega em cerca de 2.000 minutos por mês

Fatos: um repositório privado no GitHub Free tem US$ 12 por mês de computação, cerca de 2.000 minutos de Linux de 2 núcleos e 8 GB; cada job é arredondado para cima ao minuto; a cache tem 10 GB por repositório. Hoje um push gasta cerca de 47 a 50 minutos faturados (CI 23 e 16, deploy 8 a 11), ou seja, o mês grátis cobre cerca de 41 pushes.

O fluxo novo (`pipeline.yml`), num arquivo só:

1. **Gatilhos:** push em `main` (fora docs, `.claude`, `.agents`, `.codex`); manual (homologação ou produção; caminhada cronometrada); agendado à noite só para as jornadas. Pull requests não rodam a CI por padrão (rodam por etiqueta), porque cada sessão confere localmente antes de empurrar.
2. **plano** (1 min): lê os caminhos mudados desde o último commit conferido e decide quais jobs rodam.
3. **checar** (cerca de 6 min): `npm ci` da cache, harness, lint sem programa de tipos, `tsc -b` com a cache dos `tsbuildinfo`, testes de unidade (node; jsdom só nos `.tsx`), catálogo de mensagens por domínio, contagens do catálogo contra `budgets.json`.
4. **banco** (cerca de 5 min, só quando mudaram o banco, o trabalhador, `queries.ts` ou `commands.ts`): Postgres embutido da cache, banco modelo pelo hash do esquema (um push que não toca o banco reaproveita), pgTAP em 2 workers, invariantes gerados, testes de costura do trabalhador, contagem de viagens por loader, a batida ociosa.
5. **build** (cerca de 5 min): `next build` com a cache, a tabela de rotas contra o orçamento de JavaScript (catraca: falha uma rota que cresce mais de 5 kB), a saída pronta para o deploy.
6. **entregar** (cerca de 4 min, só em `main`, depois de 3 a 5 verdes): migra a homologação, migra a produção (só expandir; o contrair vem numa entrega posterior), sobe o app pronto na Vercel sem trocar o domínio, envia o trabalhador e espera o teste dele, promove os dois juntos; se um falha, alerta e nada é promovido. O grupo da entrega nunca cancela uma entrega em curso; a conferência em `main` não cancela a anterior.

Conta do mês (estimativa): push completo cerca de 21 minutos faturados; push só de telas cerca de 16; só de docs, zero. Jornadas noturnas 30 x 7 = 210; auditoria semanal de dependências cerca de 8; caminhadas manuais cerca de 40. Sobram cerca de 1.700 minutos: 80 a 100 pushes por mês, um por fatia pronta (rebase e conferência local antes), nunca um por commit. O uso do mês é olhado toda semana; passar de 80% dois meses seguidos leva à decisão do plano (seção 9).

O que sai da CI de hoje: a segunda migração do zero, o ESLint com programa de tipos, o heap de 6 GB, a sincronização do Inngest e o runner esperando 7 min 45 s pelo build na nuvem da Vercel. O deploy pronto (`vercel build` na CI e `vercel deploy --prebuilt`) falhou no passado com os pacotes do workspace (o comentário do `deploy.yml` explica); conferir no primeiro deploy do Onejuri, e a alternativa que não gasta minutos do GitHub é a Vercel construir pelo próprio Git e o pipeline só promover. Um runner próprio é grátis por minuto, mas no VPS disputaria memória com o trabalhador e com o Orkestree: não recomendo.

Outras regras do fluxo: as versões de ferramentas (Node, npm, Vercel CLI) fixadas no repositório; a região `gru1` no `vercel.json`; os nomes (nunca os valores) dos segredos de cada lugar comparados, e uma entrega falha quando falta um; `*.sql text eol=lf` num `.gitattributes`, para o checksum ser o mesmo aqui e na CI; uma entrega de emergência por um caminho manual que registra e alerta.

### 6.3 Estratégia de testes

Cada regra testada uma vez, na camada onde vive.

| Camada | O que testa | Ferramenta | Meta |
|---|---|---|---|
| Regras puras | foro, prazos, sessões, triagem, leitores de respostas | `node --test` sem transpilar (TypeScript apagável) | menos de 1 min |
| Unidade do app | o que `queries.ts` devolve lido, a validação de `commands.ts`, a lógica pura das telas | Vitest em node; jsdom só para `.test.tsx` | menos de 1 min |
| Banco por domínio | cada função: a resposta, a recusa para o escritório B, o evento de auditoria | pgTAP numa pasta por esquema, fixture comum (`tests.two_firms()`, `tests.sign_in(pessoa, aal)`, `tests.as_worker()`), 2 a 4 workers sobre cópias de um banco modelo | cerca de 3 min |
| Invariantes gerados | RLS e grants em toda tabela, isolamento entre dois escritórios sobre o catálogo, toda tabela declarada nas marcas ou isenta, toda função com chamador, todo tipo de trabalho com handler | pgTAP gerado do catálogo | segundos |
| Costura do trabalhador | cada handler contra o banco embutido pelo módulo `db` real, com fornecedores dublês; duas conexões reservando o mesmo tipo (um só envia); a batida ociosa faz uma instrução | Vitest em node | dentro dos 3 min do banco |
| Contratos | cada adaptador contra o dublê e respostas gravadas | `node --test` | menos de 1 min |
| Jornadas | 5 percursos autenticados (cadastro ao passo a passo, conversa ao caso, caso à peça, pacote ao protocolo, página do cliente no celular) com sessão cunhada pela chave de teste, axe e as regras de texto no que se lê | Playwright, desktop e celular | noturno, 5 a 7 min |
| Orçamentos | viagens ao banco por loader (cliente que conta), uma pergunta da marca por aba ociosa, JavaScript por rota, contagens do catálogo | Vitest e o build | dentro dos jobs |
| Avaliações da IA | um conjunto pequeno inventado por tarefa | script próprio | quando uma versão de instrução muda |
| Restauração | o dump da noite restaurado num Postgres em memória, com o teste de isolamento | no VPS, mensal | alerta se falha |
| Tempo na tela | primeiro conteúdo e conteúdo completo do início, do caso e da página do cliente, desktop e celular lento | Playwright na homologação | nos marcos, manual |

O que se leva dos testes de hoje: a substância dos 5.553 asserts de pgTAP como lista das regras e recusas a manter; os 14 testes do Playwright; os testes das regras de texto e do catálogo; os testes de contrato; os 23 arquivos de `packages/rules`. O que sai: o emulador do PostgREST, os testes que leem SQL com expressões regulares, o arquivo de pgTAP por migração. Local: menos de 2 min para o que uma mudança toca; menos de 10 s por commit (formatação e lint sem tipos dos arquivos preparados).

### 6.4 O harness

- **`CLAUDE.md`** reescrito para o Onejuri, menor: o que é o produto, a segurança (inteira: segredos, as duas custódias, dublês, `VAULT_KEYS`, fixtures inventadas), as regras de engenharia com as palavras novas, os comandos, e onde ficam as regras de cada domínio. As decisões do dono vão para `docs/decisoes/`, um arquivo por decisão, com um índice gerado; o teto de 40.000 caracteres e o de "onde estamos" ficam.
- **Um `CLAUDE.md` por domínio** em `src/domains/<nome>/` (o Claude Code o lê quando trabalha naquela pasta), espelhado num `AGENTS.md` aninhado para o Codex (que lê da raiz até a pasta de trabalho). O `AGENTS.md` da raiz, hoje a 8 bytes do limite, deixa de carregar tudo.
- **`.claude/rules`:** `app-ux.md`, `marketing.md`, `design-tokens.md` levados com os nomes dos componentes novos; `icons.md` reescrito (Phosphor importado pelo nome, registro só dos nomes que são dado); `web-boundaries.md` reescrito para as fatias.
- **Skills:** `product-screen`, `product-verify`, `marketing-page`, `marketing-verify` levadas (sem nome de produto, por decisão do dono de 2026-11-04), com as partes do MUI trocadas por Tailwind e primitivas sem estilo. `ui-ux-pro-max`, os cinco do GSAP e `premium-frontend-ui` saem do repositório (ficam no nível do usuário, se alguém quiser).
- **Ganchos:** `marketing-guard`, `product-screen-guard`, `marketing-lint`, `product-lint` levados e adaptados (troca de token, controle sem nome, erro mostrado como vazio, GSAP fora do site, `confirm()` nativo); `harness-sync` levado; o `product-lint` entra também no Codex. Novos, no `harness:check` ou como gancho: uma migração numerada que define função, política ou gatilho é recusada; uma migração já aplicada não se edita; nenhuma família nova de `claim_*`; o registro do temporário (`docs/temporario.json`: cada dublê, período lado a lado ou "não oferecido mais", com dono, condição de fim, data de rever e o que sai junto) falha quando uma data passa sem decisão; `budgets.json`.
- **Memória:** as notas de hoje vivem na pasta do projeto antigo (`C:\Users\tribo\.claude\projects\c--AppsProjects-one\memory`); o repositório novo terá outra. As lições de engenharia que valem (seção 6.5, o ambiente Windows, os cuidados com junções, os segredos que nunca se imprimem) entram nos docs do repositório novo, não na memória.

### 6.5 Repositório e sessões em paralelo (as lições de 2026-12-08)

- **Fatias verticais:** `apps/web/src/domains/<nome>/` com `queries.ts` (toda leitura), `commands.ts` (toda escrita), `views/`, `work/`, o catálogo de mensagens e o `CLAUDE.md` do domínio; `apps/worker/` com as três entradas; `packages/db/` com `schema/` (tabelas por esquema), `functions/`, `policies/`, `triggers/`, `grants/` (um arquivo por objeto, reaplicado pelo hash), `migrations/` (só tabelas e dados), `seeds/` e `tests/<esquema>/`; `infra/` (VPS, cópias, borda); `scripts/`. O lint deixa o cliente do banco só em `queries.ts` e `commands.ts`, um domínio importa outro só pelo `index.ts`, o módulo de passageiros só pelo registro, `work/` nunca importa o Next, nenhum pacote pago do MUI X, a linha do dinheiro.
- **Uma worktree por sessão**, cada uma com o seu `npm ci` (nunca junção para o `node_modules` de outra: a remoção de uma worktree com junção apagou a árvore principal em 2026-10-27), a sua pasta de dados do Postgres embutido e uma porta livre. Cada fatia num ramo local, rebase em `main`, conferência local e push. Some o protocolo de turnos no banco embutido e nos commits.
- **Duas sessões no mesmo número de migração:** nomes por carimbo de tempo gerados por `npm run db:new <assunto>` (sem alocador central para disputar); o pipeline recusa um arquivo pendente mais velho que o último aplicado, salvo marca explícita no arquivo; as funções, que eram a maior parte das colisões, deixam de ser migrações.
- **Duas sessões apagando as linhas uma da outra em `HISTORICO.md` e `ARCHITECTURE.md`** (de405558 e 271778cd): nenhum arquivo de registro que todos acrescentam. O histórico de cada entrega é um arquivo próprio (`docs/historico/AAAA-MM-DD-<assunto>.md`) e o estado de cada domínio fica no leia-me do domínio, que só a sessão daquele domínio edita. O mesmo vale para o catálogo de mensagens (um por domínio, juntado no build), o registro dos tipos de trabalho e o catálogo de componentes.
- **O pre-commit nunca esconde o trabalho de outra sessão** (sem stash; formata e passa o lint sem tipos só nos arquivos preparados) e nunca leva dez minutos.
- **A parada do Nano de 03:18Z a 12:22Z** (voltou só com um reinício; 15 min depois o swap já tinha 511 MB): produção num tamanho que não vive em swap, em São Paulo, separada do desenvolvimento e da homologação; a cópia fora do caminho quente (`pg_dump` do VPS, fora do horário, com `statement_timeout` e `lock_timeout`); nada que rode no web host quando o banco está lento; o disjuntor do trabalhador; os alertas lidos das métricas do projeto; as diárias espalhadas na volta.
- **Uma versão de tudo:** um TypeScript fixado na raiz, Node 24 em todo lugar (`.nvmrc`, `engines`, CI, Vercel, imagens; a Vercel com Node 24 a conferir), Next 16 desde o início (a linha 15 perde as correções de segurança em 2027-01-31), escopo `@onejuri/*` desde o primeiro commit, npm workspaces com instalação só pela raiz.

## 7. Em aberto neste domínio

| Item | Onde está | O que falta |
|---|---|---|
| Desligar de vez o sistema antigo | nota `onejuri-rebuild` da memória; repositório `onedeveloperapp/one-platform`; VPS `one@187.53.106.93`; projeto Supabase `onlcepszjzcakcacmckx`; projeto Vercel `one-platform` | do usuário: desligar os workflows de CI e Deploy do repositório antigo (um push redeploiaria a Vercel e o relógio no VPS); pausar o projeto Supabase; depois do Onejuri no ar, apagar o projeto Supabase, o projeto Vercel, as pilhas `one-relogio` e `atendimento-one`, `/opt/atendimento/one/segredos/*`, `sites/one.caddy`, a linha da chave de deploy no `authorized_keys` do usuário `one`, o app do Inngest e os segredos do repositório antigo |
| A cópia local do sistema antigo | `C:\AppsProjects\_backup-one-2026-12-08` (cópia lógica de 2026-12-08 e os 64 arquivos, com dados pessoais) | a decisão de quando apagar (seção 9) |
| O repositório novo | `onedeveloperapp/onejuri` | criado pelo usuário entrando como `onedeveloperapp`, com a conta do GitHub que trabalha nesta máquina como escritora (o `gh` e a chave SSH desta máquina são dessa conta) |
| O projeto Supabase do Onejuri | nenhum ainda | um projeto em São Paulo com chaves de assinatura assimétricas (Free enquanto se constrói); a homologação depois |
| O projeto Vercel do Onejuri | nenhum ainda | criado com a raiz em `apps/web`, região `gru1`; Pro antes da primeira versão hospedada |
| O lugar do Onejuri no VPS | hoje `/opt/atendimento/one`, usuário `one` | um usuário e uma pasta próprios do Onejuri, a chave de deploy com comando forçado, um arquivo de segredos por serviço; a borda Caddy é do Orkestree e reescrita inteira pelo `borda.sh` dele: qualquer mudança (os sites dos escritórios) entra no `borda.sh` com a sessão do Orkestree avisada |
| A borda dos sites | df7c2079, a28105e3, `packages/atendimento/implantacao/sites-dos-escritorios.md` | escrita e validada com Caddy descartável, nunca aplicada; espera o domínio da plataforma e a palavra do operador (com marketing) |
| A cópia fora do fornecedor | não existe | o fornecedor S3 (não Cloudflare), as duas chaves (a do dono e a do ensaio), o primeiro ensaio de restauração |
| O e-mail dos alertas | `RESEND_API_KEY` nunca conferida na produção antiga | o domínio do Onejuri no Resend (depende da identidade oficial); o operador com segundo fator |
| Medidas do primeiro dia no stack novo | `final-design.md`, seção 11; `platform-facts-supabase.md`, seção 5 | se o `LISTEN` segura pelo pooler em modo sessão; se o VPS tem IPv6 (senão o complemento IPv4); se uma função de definidor pode ler `auth.sessions`; se o deploy pronto funciona com os workspaces; Node 24 na Vercel; o tempo do `tsc -b` e do pgTAP por arquivo; o custo de escrita das marcas; a batida ociosa; uma análise de bundle |
| As palavras de engenharia do `CLAUDE.md` que mudam | regra 6, "toda mudança do banco é uma migração nova", "ao lado do deploy, que não espera", "ORM: Drizzle", as linhas do Inngest e do Hobby | a concordância do dono (seção 9) |
| A troca do `receber.sh` à mão | memória `one-jobs-one-clock` | na versão nova, o script é versionado e instalado com conferência do hash |
| Os interruptores de captura | `DJEN_CAPTURE` ligado desde 2026-11-24; `JURIMETRICS_CAPTURE`, `COURT_TRACKING`, `COURT_AGGREGATOR` | viram configuração da plataforma (dado), com os valores iniciais escritos no plano |
| Os handlers de cada varredura | os arquivos da seção 4.2 | cada domínio porta o seu para `work/`; a tabela 4.2 é a especificação; o reconciliador de cada tipo de evento é trabalho do domínio |
| O temporário sem dono | nada registra Chatwoot, chat de teste, dublês e Inngest como provisórios | o `docs/temporario.json` com a checagem, desde o primeiro commit |
| As fontes do Word no render | a imagem do Gotenberg não tem as fontes da Microsoft (um timbrado em Aptos sai substituído) | escolher as fontes da imagem do render; a tela continua oferecendo o PDF que o Word salva (identidade) |

## 8. Estimativa

Dias de um desenvolvedor com Claude, até a paridade deste domínio na arquitetura nova, conferida pelos testes e por uma entrega real na homologação:

| Bloco | Baixo | Alto |
|---|---:|---:|
| Repositório e base: workspaces `@onejuri`, um TypeScript com referências de projeto, tsconfig apagável, ESLint sem tipos com as fronteiras, Vitest em node, Node único, `.gitattributes`, pre-commit sem stash, worktrees | 2 | 3 |
| Ferramentas do banco: pastas por esquema, migrações por carimbo de tempo com checksum e `lock_timeout`, objetos reaplicáveis pelo hash, `db:new`, runner embutido refeito (por worktree, modelo pelo hash, workers, tempo por arquivo), shim, tipos gerados, fixture pgTAP comum, invariantes gerados, gerador de políticas | 6 | 9 |
| Caminho do servidor ao banco: módulo `db` (postgres.js no pooler de transação, uma transação por requisição com papel e claims locais), `action(schema, handler)` e `useAction`, contador de viagens nos testes | 3 | 5 |
| Trabalhador: `ops.jobs`, raias, fontes, agendas, registro, funções `worker.*` com pgTAP; processo com `LISTEN`, raias, tetos, pausa da IA, prazos, disjuntores, batida; reconciliador; os tipos da própria plataforma; os três serviços e a entrega ao VPS; testes de duas conexões e da batida ociosa | 8 | 12 |
| Marcas e vida das telas: declaração, gatilhos gerados, dobra, `live.my_marks` e `live.link_mark`, o gancho único com releitura por parte, os instantes que mudam com o tempo, testes de cobertura e da aba ociosa | 5 | 8 |
| CI e entrega: o fluxo único, caches, filtros, orçamentos, migração de homologação e produção, app e trabalhador promovidos juntos, comparação dos segredos, a vigia agendada | 4 | 6 |
| Cópias, restauração e alertas: `pg_dump` cifrado, adaptador do armazenamento externo com dublê e contrato, sincronização dos arquivos com apagamento, ensaio mensal, apagamentos a reaplicar, caminho único de alerta | 4 | 6 |
| Harness: `CLAUDE.md` por domínio e espelho aninhado, ganchos adaptados, checagens novas, skills revistas | 3 | 5 |
| Jornadas e tempo na tela: 5 percursos autenticados, perfil de celular, axe, regras de texto, caminhada cronometrada | 2 | 4 |
| Scripts levados e adaptados | 1 | 2 |
| **Total** | **38** | **60** |

Premissas:

- A fundação de telas não está contada aqui: os cerca de 35 componentes do projeto, os três layouts raiz e o catálogo dividido por domínio (estimativa à parte: 10 a 15 dias). Os inventários vizinhos dizem que "a fundação comum é contada em outro domínio" sem dizer qual; a síntese precisa dar dono a essa parte. O caminho do servidor ao banco está contado aqui (3 a 5 dias) e pode ir para identidade, que cuida da sessão e do segundo fator.
- Não conta os handlers das varreduras, que cada domínio porta (cerca de 0,1 a 0,2 dia por tipo para a declaração e o reconciliador, 12 a 20 dias somados entre os domínios), nem as filas próprias que os domínios hoje mantêm.
- O ciclo de conferência fica curto (CI de 8 a 10 min, conferência local de menos de 2 min); se ficar como o de hoje (uma mudança conferida no banco custando meio dia), vale a faixa alta.
- Os primeiros 15 a 20 dias (repositório, ferramentas do banco, caminho ao banco, esqueleto do trabalhador e da CI) vêm antes de qualquer outro domínio; o resto corre em paralelo com eles.
- Não inclui a espera do dono (contas, domínio, fornecedor da cópia) nem nenhuma migração de dados (nada é levado).

Dependências de outros domínios:

- Identidade e escritório: a sessão verificada no servidor, o segundo fator e o papel do operador, a visita de suporte como transação só de leitura, o cofre e as custódias, a lista de apagamentos para reaplicar depois de uma restauração, o SMTP do Auth.
- IA: o executor, as versões das instruções, a saúde dos provedores, os tetos e a cota por faixa que a reserva das raias de IA confere.
- Casos e documentos: os arquivos (envio assinado, apagamento que chega à cópia de fora), o estado do caso escrito pelo trabalhador.
- Tribunais, prazos e protocolo: os tipos do DJEN e da leitura do tribunal, o navegador e a custódia do login, a extensão empacotada no build, os cubos do mercado.
- Atendimento e WhatsApp: a ordem de envio por contato na raia send, o OpenWA no servidor, a saída do Chatwoot.
- Marketing e CRM: a raia render para as artes, o disco dos sites e a borda, o PageSpeed.
- Trabalho e gestão da equipe: as linhas do que espera uma pessoa e o registro do que o Onejuri fez escritos pelos tipos; o cabeçalho e o sino lendo as marcas.
- A fundação de telas (componentes, layouts, catálogo), onde quer que seja contada.

## 9. Decisões que só o dono pode tomar

1. **As palavras de engenharia do `CLAUDE.md` que o desenho novo muda.** A regra 6 passa a dizer: o trabalho que uma pessoa espera passa pela fila e começa em menos de um segundo, e nada de trabalho roda no servidor das telas (sai a rodada enquanto o ONE é usado). Mudam também "toda mudança do banco é uma migração nova" (funções, políticas e gatilhos viram arquivos reaplicáveis; tabelas e dados continuam migrações numeradas), "ao lado do deploy, que não espera" (a entrega espera a CI), os comandos `db:*:remote` (produção e homologação só pelo pipeline), "ORM: Drizzle" e as linhas do Inngest e do Hobby. Recomendo concordar com todas: um trabalho de minutos deixa de viver dentro de uma requisição web, e a fila mantém o "recalculado dos dados" pelo reconciliador.
2. **O plano do GitHub.** O Free dá cerca de 2.000 minutos por mês num repositório privado; o desenho cabe nisso com um push por fatia pronta. O Pro (cerca de US$ 4 por mês, preço a conferir) dá cerca de 3.000 minutos (US$ 18 de computação) e, pelo que sei, a proteção do ramo em repositório privado (a conferir na página do GitHub). Recomendo começar no Free com o uso olhado toda semana e passar ao Pro se dois meses seguidos passarem de 80%.
3. **Onde o trabalhador roda.** No VPS partilhado com o Orkestree (cabe com folga: o ONE usava 2,5 GB de 16 GB) ou num servidor só do Onejuri (cerca de US$ 15 a 50 por mês). Hoje o servidor partilhado guarda a chave de serviço e `VAULT_KEYS` ao lado de outro produto. Recomendo o VPS partilhado, com usuário, pasta e segredos próprios, enquanto se constrói e para os primeiros escritórios, e um servidor próprio antes de 50 escritórios ou de muitos números no WhatsApp Web.
4. **A cópia fora do fornecedor.** Qual fornecedor S3 (nunca Cloudflare, pela regra da plataforma), quem guarda a chave de desastre, quantas noites (o que limita quanto tempo uma pessoa apagada fica numa cópia), e se as linhas seladas do cofre entram no dump. Recomendo: um fornecedor S3 comum, a chave do dono guardada fora de qualquer máquina, 30 noites, e as linhas seladas dentro do dump cifrado (sem `VAULT_KEYS`, que nunca entra, elas não abrem; fora, uma restauração obrigaria cada escritório a ligar de novo WhatsApp, assinaturas e logins).
5. **Quando pagar cada ambiente.** Construir no Supabase Free em São Paulo e na máquina local; Supabase Pro com o tamanho Small antes do primeiro escritório real, e a homologação (Micro) desde o primeiro deploy hospedado; Vercel Pro antes de qualquer versão hospedada (o Hobby é só para uso não comercial, e um desenvolvedor pago conta como comercial); a vigia agendada a cada 10 min roda na Vercel Pro, sem fornecedor novo. Recomendo exatamente essa ordem.
6. **A recuperação a um ponto no tempo** (cerca de US$ 100 por mês; ponto de recuperação de 24 horas para 2 minutos). Recomendo ligar quando o primeiro escritório contar os seus prazos no Onejuri; até lá, as cópias diárias do Pro e o dump noturno de fora.
7. **Os trabalhos da pilha herdada.** A newsletter, o fim do acesso avulso, as reservas da escada de cobrança, a limpeza dos leads da lista de espera, os eventos de uso. Recomendo manter só o que o produto usa: a limpeza dos leads enquanto a lista de espera existir e os eventos de uso; a newsletter e o acesso avulso saem.
8. **As decisões judiciais brutas do mercado** (86.607 linhas, 42% do banco antigo, para 30 casos). Recomendo coletar só os tribunais onde litigam escritórios com o módulo, guardar os cubos e deixar o bruto fora do dump noturno (é público e pode ser lido de novo).
9. **O que sobra do sistema antigo com dados pessoais.** A cópia local de 2026-12-08 e os recursos antigos (Supabase, Vercel, VPS, Inngest, repositório). Recomendo apagar todos no dia em que o Onejuri estiver no ar, já que nenhum dado é levado.
