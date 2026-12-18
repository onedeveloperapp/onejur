# OneJur · Plano da reconstrução

Escrito em 2026-12-08, a partir da revisão de arquitetura de 2026-12-08 (seções 4, 5, 8 e 10), do desenho do zero (`proposal-scratch.md`) e do desenho final (`final-design.md`), dos fatos de plataforma conferidos (`platform-facts-supabase.md`, `platform-facts-runtime.md`), dos doze inventários de domínio (961 recursos, 218 itens em aberto, 97 decisões do dono) e dos itens em aberto que as frentes antigas relataram em 2026-12-08.

Como ler os números: **[m]** é medido no sistema antigo; **[e]** é estimativa, com a base dita ao lado; **[a]** é suposição a conferir. Todo prazo deste plano é estimativa. A unidade é o **dia de frente**, como nas fontes (os inventários e a revisão): um dia de trabalho do desenvolvedor com o Claude numa frente, a sessão escrevendo e o desenvolvedor revisando, rodando as verificações e caminhando o que ela entrega. A verificação, não a escrita, dá o número: cerca de 35% de cada dia de frente é a verificação do desenvolvedor, que não se divide entre sessões. A seção 7 explica como os dias de frente viram calendário.

Os nomes de arquivos, tabelas e funções do sistema antigo citados aqui são a especificação, só leitura. O repositório antigo é `C:\AppsProjects\one`; o novo é `onedeveloperapp/onejur`, na pasta `C:\AppsProjects\onejur`.

Onde cada fonte mora (seção 5.1): este plano em `docs/PLANO.md`; as doze listas de paridade em `docs/paridade/<domínio>.md`, com o índice em `docs/PARIDADE.md`; o documento de produto em `docs/PRODUCT.md`; a verificação e a crítica final em `docs/plano/verificacao.md` e `docs/plano/critica-final.md`; a revisão de arquitetura em `docs/fontes/revisao-2026-12-08.md`; o desenho do zero, o desenho final e os fatos de plataforma em `docs/fontes/desenho/` (`proposal-scratch.md`, `final-design.md`, `platform-facts-supabase.md`, `platform-facts-runtime.md`); os doze inventários em `docs/fontes/inventario/<domínio>.md`; as medidas em `docs/medidas-f0.md`. Escritos numa pasta temporária de sessão, que uma reinicialização apaga, eles entram no repositório novo no primeiro commit.

---

## 0. Resumo

**O que se reconstrói.** O OneJur, o produto que se chamava ONE: o SaaS para escritórios de contencioso de massa no Brasil, muitos escritórios num banco só, isolados por RLS, com o primeiro módulo de produto (Direito do Passageiro). Ele é refeito do zero num repositório privado novo, `onedeveloperapp/onejur` (o nome com que foi criado em 2026-12-08; a pasta local é `onejur`), com a paridade do que o ONE fazia em 2026-12-08 e os itens que as frentes deixaram em aberto, reescritos para a versão nova.

**Por que do zero, agora.** A revisão de 2026-12-08 recomendou evoluir no lugar porque havia escritórios vivos, um piloto e sete a oito migrações entrando por dia; uma reconstrução congelaria recursos, manteria duas bases de código e mexeria em dados vivos de uma vez. Em 2026-12-08 o sistema antigo saiu do ar, não há piloto e nenhum dado passa. O que pesava contra a reconstrução deixou de existir, e o que só ela alcança vem junto: um banco que só o servidor alcança, esquemas por domínio, uma fila e um trabalhador, estado guardado quando muda, telas no servidor sem MUI e o TypeScript em fatias verticais. O que a revisão disse que ficaria igual fica igual: Supabase, Vercel e o servidor próprio; RLS com dois escritórios em todo teste; regras como código puro; todo fornecedor atrás de adaptador com simulador e teste de contrato; reservar antes de enviar; auditoria na transação; o cofre; a autonomia por escritório; o módulo versionado como dado.

**O nome.** OneJur, nesta grafia, em tudo que chega a uma pessoa (seção 2). Nunca num identificador de código ou de banco.

**O que o usuário faz agora.** Primeiro, o ONE antigo (seção 12.2): desliga os workflows de CI e Deploy do repositório antigo; tira a chave de entrega antiga do VPS e os segredos do repositório e do projeto Vercel antigos; confere que as linhas da plataforma continuam na pasta das sementes, que o Claude já leu do projeto antigo em 2026-12-08 (`C:\AppsProjects\_sementes-one-2026-12-08`, com o manifesto conferido); com o sim do dono à D49, apaga o projeto antigo, a cópia local e o que resta do ONE no VPS, avisando a sessão do Orkestree antes; e revoga na origem as chaves antigas (a da Anthropic, o token da Vercel, os tokens de sandbox das assinaturas e as outras de fornecedor), sem esperar a D49. O repositório privado já existe (criado em 2026-12-08 como `onedeveloperapp/onejur`, com escrita para a conta do GitHub que trabalha nesta máquina). Depois, confere quantos projetos gratuitos ativos a conta tem (o limite é de dois, em todas as organizações) e cria o projeto Free do Supabase em São Paulo, numa organização Free só dele, com chaves de assinatura assimétricas; prepara no VPS de Campinas uma pasta e uma chave de entrega só do OneJur, avisando a sessão do Orkestree antes de qualquer mudança na borda (seções 3 e 12).

**O que o dono faz.** Agora: responde à D49 (apagar o que sobra do ONE antigo); começa o app do OneJur na Meta, se aceitar a recomendação da D55, porque a verificação da empresa, a revisão do app e a aprovação dos modelos levam semanas; e encomenda os textos legais (D9) junto com as obrigações de operador de dados (D56), ao mesmo advogado. Antes de F2, dá uma chave da Anthropic só de desenvolvimento, com teto de gasto, se a U7 a aceitar. Antes de F3 terminar, diz quem é o primeiro escritório (a área, os estados, os tribunais e o caminho do WhatsApp: D54, com a D42), pede logo os cadastros de fornecedor que ele pede (o PSC, se o tribunal pede o arquivo assinado; a REDEMET e a FlightAware, se ele litiga passageiros) e dá as contas de sandbox do Asaas e da assinatura. Antes de F4, decide, com a D34 e a D54, como os avisos do processo chegam ao cliente fora da janela de 24 horas quando o escritório usa o WhatsApp Web (D55). Responde às outras decisões da seção 14 na fase que cada uma pede. Antes de ir ao ar: contrata o Supabase Pro (produção Small e homologação Micro em São Paulo) e o Vercel Pro (antes de qualquer versão hospedada, que a U8 pode trazer para F3), verifica o remetente de e-mail no domínio, entrega os textos legais com a empresa que opera e as obrigações de operador de dados prontas (D9 e D56), escolhe o caminho do WhatsApp do primeiro escritório (OpenWA com o risco aceito, ou o app na Meta), dá faixas, preços e a cota de IA, e escolhe o balde fora do fornecedor.

**As fases** (dias de frente, estimativa; seção 6):

| Fase | O que entrega | Dias | No ar primeiro |
|---|---|---:|:---:|
| F0 | Fundação: banco, servidor, fila, marcas, mecanismos comuns, kit de telas, CI, harness, medidas | 55 a 86,5 | sim |
| F1 | Identidade, escritório, operador e a assinatura do OneJur | 39,5 a 64,5 | sim |
| F2 | O núcleo da IA, a autonomia e o módulo versionado | 19 a 29,5 | sim |
| F3 | Casos, pessoas, documentos e a página do cliente | 33 a 53,5 | sim |
| F4 | Atendimento e WhatsApp | 30 a 45 | sim |
| F5 | Peças e biblioteca | 23 a 35 | sim |
| F6 | Tribunais, publicações, prazos, audiências e protocolo | 29 a 53 | sim |
| F7 | O trabalho do dia: Hoje, Agenda, Aprovações, Trabalho do OneJur | 9 a 14,5 | sim |
| F8 | O site público e a marca | 19,5 a 31 | sim |
| F9 | Ir ao ar | 14 a 24 | sim |
| F10 | Financeiro | 20,5 a 31 | depois |
| F11 | Gestão e equipe: Tarefas e POPs, Números, Controladoria, Time, Folha, Vagas | 18,5 a 29 | depois |
| F12 | Marketing e CRM | 19,5 a 29 | depois |
| F13 | O módulo Direito do Passageiro | 36,25 a 56,75 | dono decide |
| | **Paridade completa** (mais cerca de 9,5 a 14,5 por correr F10 a F13 com um escritório no ar) | **365,75 a 582,25** | |

**O que vai ao ar primeiro.** F0 a F9 (271 a 436,5 dias de frente): o menor conjunto com que um primeiro escritório real trabalha os seus casos de ponta a ponta, da conversa no WhatsApp ao protocolo pela forma que o advogado escolheu, com prazos, audiências e o cliente avisado, também fora da janela de 24 horas, pelo caminho que a D55 escolher. Depois, em ordem: F10, F11, F12 e F13. Se o primeiro escritório litiga passageiros, o núcleo de F13 (cerca de 18,5 a 29,5 dias) entra antes de F9, e essa é decisão do dono (seção 8; a D42 com a D54, antes de F3 terminar). Calendário (seção 7): com três sessões em paralelo, o conjunto que vai ao ar leva cerca de 154 a 247 dias úteis (7 a 12 meses) e a paridade completa cerca de 213 a 338 (10 a 16 meses); com cinco sessões, cerca de 130 a 210 (6 a 10 meses) e 180 a 286 (8,5 a 13,5 meses). Com o núcleo do módulo antes de F9 (D42), o conjunto que vai ao ar passa a 289,5 a 466 dias de frente: cerca de 164 a 264 dias úteis (8 a 12,5 meses) com três sessões e 139 a 224 (6,5 a 10,5 meses) com cinco. São pisos: a verificação do desenvolvedor, cerca de 35% de cada dia de frente, não se divide entre sessões, e as esperas do dono não entram na conta.

**Riscos principais** (seção 13): a regra única do estado do caso, que hoje são 1.611 linhas de TypeScript e 29,8 kB de SQL e da qual dependem lista, início, quadro, topo do caso e página do cliente; as invariantes de segurança das duas custódias e do "nunca protocolar duas vezes"; o portão e o mascaramento da peça; marcas que esquecem uma tabela e deixam uma tela parada; estado guardado que se afasta da regra; um trabalhador só, num servidor dividido com outro produto; esperas do dono que seguram a ida ao ar (domínio, textos legais, Meta, parecer sobre captação); e a própria estimativa, que nenhuma reconstrução deste tamanho mediu antes e que se refaz depois de F0 e F1, com a velocidade medida.

---

## 1. As decisões que este plano assume

### 1.1 As decisões do usuário de 2026-12-08

Dadas; o plano não as reabre.

1. Reconstruir do zero num repositório privado novo, criado pelo usuário em 2026-12-08 como `onedeveloperapp/onejur`, com escrita para a conta que trabalha nesta máquina. O produto passa a se chamar **OneJur**, nome definitivo, nesta grafia.
2. Tempo não é restrição. Importam a eficiência (menos viagens ao banco, menos JavaScript, menos trabalho ocioso, um banco pequeno), a qualidade e a experiência de cada pessoa. O produto continua em desenvolvimento.
3. Não há piloto. O sistema antigo saiu do ar em 2026-12-08 e nenhum dado passa para o OneJur.
4. O que está em aberto nas frentes antigas é reescrito para a versão nova; trabalho novo além da paridade e desses itens só depois de o OneJur estar no ar.
5. Nenhuma conta paga para construir: um projeto Free do Supabase em São Paulo para desenvolvimento (0,5 GB, banco de 500 MB, pausa depois de 7 dias ocioso, sem cópia baixável, SMTP próprio permitido; o e-mail embutido manda 2 por hora e só para os endereços da equipe). Supabase Pro (US$ 25 com US$ 10 de crédito; Micro de 1 GB coberto pelo crédito; Small de 2 GB por US$ 15) só antes do primeiro escritório real. Vercel Pro (US$ 20, uma cadeira) antes de o OneJur ser hospedado, porque os Termos da Vercel limitam o Hobby ao uso pessoal ou não comercial, e o OneJur é um produto comercial, também enquanto é construído (`platform-facts-runtime.md`, seção 1.1). O GitHub gratuito dá cerca de 2.000 minutos de Actions por mês em repositório privado.
6. O VPS compartilhado de Campinas (Hostinger KVM 4, 16 GB, refeito do zero em 2026-12-10 por `scripts/vps/preparar.mjs`, um usuário e um Docker sem root por projeto, o OneJur com o usuário `onejur`; o Orkestree saiu, e outro projeto do usuário entra no lugar dele) recebe o trabalhador e o navegador de tribunal.

A decisão 5 trata do Supabase, da Vercel e do GitHub. Dois gastos da construção que ela não nomeia ficam para o usuário confirmar, com a recomendação na seção 14.2: a API de IA durante a construção, para os conjuntos de avaliação e as instruções em sombra (U7), e uma versão hospedada de prévia antes de F9, para os webhooks dos fornecedores em sandbox (U8).

### 1.2 As decisões de produto do dono, levadas como estão

As decisões de produto valem como o dono as tomou e estão escritas em dois lugares do repositório antigo, que são a referência: a seção "Product decisions the code assumes" do `CLAUDE.md` e o `docs/PRODUCT.md` (reescrito para o ONE em 2026-10-22). No OneJur elas moram num lugar só, `docs/decisoes/`, uma por arquivo, com o nome trocado, nenhuma mudança de sentido e um índice gerado; o `CLAUDE.md` e o `docs/PRODUCT.md` as resumem e apontam para o arquivo, e o harness falha se um resumo citar uma decisão que não existe ali. Este plano não as copia. As que mais desenham a arquitetura, para lembrar onde cada uma entra:

- O que não precisa de pessoa, o OneJur faz, e o trabalho do OneJur nunca aparece como tarefa do escritório (2026-11-03): entra em `ops.attention`, que só guarda o que uma pessoa faz ou decide, e em `ops.work_ledger`, que guarda o que o OneJur fez (seção 4.2).
- Gestão geral primeiro; um módulo só aparece onde o escritório o tem e uma pessoa o escolhe (2026-12-05): o módulo é um esquema (`pax`) e uma fatia atrás de um contrato tipado, e um tipo de trabalho de módulo só roda para quem o tem (seções 4.2 e 4.5).
- O módulo versionado como dado (2026-11-11), a autonomia por escritório (2026-10-14), as duas custódias (2026-10-14 e 2026-11-20), as três formas de protocolar (2026-11-20), a linha do dinheiro (2026-11-07, mudada em 2026-12-03), o WhatsApp do escritório e o OpenWA como escolha com risco aceito (2026-11-11 e 2026-11-14), indicação e transmissões (2026-12-03).

Três pontos que o `CLAUDE.md` antigo deixou "a decidir" ou que os inventários reabriram estão na seção 14 (o aviso de 72 horas, a reclamação prévia em caso de área, os comunicados).

### 1.3 As decisões de engenharia que este plano adota

Cada uma com o motivo. As que mudam palavras do `CLAUDE.md` antigo vão ao dono para concordar (decisão D1 da seção 14), mas o plano já se apoia nelas.

**E1. Uma base nova com versões atuais.** npm workspaces com escopo `@onejur/*`, Node 24 em todo lugar, Next 16.5.1, React 19.3.1, Tailwind 4.3.5 e dois compiladores de TypeScript, de propósito. O TypeScript 7 nativo (7.0.2), instalado por alias do npm, roda o `tsc -b` no job `checar` e nesta máquina. O `typescript` 6.0.x fica para o `typescript-eslint`, que precisa da API de programa que o 7.0 não traz (prevista para o 7.1). O `next build` não confere tipos (`typescript.ignoreBuildErrors: true`), porque o mesmo fluxo só entrega um commit com o `checar` verde; a alternativa é `experimental.useTypeScriptCli` com o `tsc` 7. O `CLAUDE.md` novo diz qual `tsc` roda onde. Motivo: o Next 15 perde as correções de segurança em 2027-01-31; o Next 16 não pede versão de TypeScript; a verificação de tipos levou 13 min 41 s na CI antiga e é o passo que mais pesa no ciclo de conferência.

**E2. Um banco que só o servidor alcança.** O servidor web e o trabalhador falam SQL com o Postgres (postgres.js 4.2.0, pelo pooler em modo transação, `prepare: false`, de 3 a 5 conexões por instância, ajustadas pela medida, com `idle_timeout` de poucos segundos e `max_lifetime`; ou `pg` com o `attachDatabasePool` da Vercel). Na Vercel, o Fluid compute põe várias invocações na mesma instância, e o pooler dá 15 conexões por usuário, banco e modo: o tamanho do pool do papel do app no pooler vai para `budgets.json`, e nenhuma transação fica aberta durante uma parte em transmissão. Cada requisição é uma transação: o servidor diz nela o papel e as claims verificadas (`set local role`, `set_config('request.jwt.claims', ..., true)`) e lê tudo o que a página precisa. O PostgREST expõe um esquema só, `live`, com 6 a 10 funções (as marcas, o sino, a marca de um link). Motivo: o ONE tinha 1.967 pontos de chamada ao banco por HTTPS, cada um uma transação; 732 funções alcançáveis por uma sessão no navegador, das quais o navegador chamava 22; o cache de esquema do PostgREST levou 77,8 s para carregar [m]. A receita "papel e claims por transação" é praticável, não é documentada como recomendação pelo fornecedor: entra nas medidas de F0.

**E3. Esquemas por domínio.** Dezenove esquemas de tabelas (a revisão falava em cerca de 15; os inventários separaram também o cofre, o site do próprio OneJur e o de teste: `core`, `billing`, `custody`, `cases`, `docs`, `lawsuits`, `filing`, `msg`, `work`, `fin`, `mkt`, `site`, `pub`, `ai`, `ref`, `ops`, `pax`, `analytics`, `test`) e cinco de funções (`api`, `admin`, `worker`, `private`, `live`). Motivo: um módulo é um esquema e uma fatia; nenhuma consulta do núcleo cita coluna de módulo; uma cópia escolhe esquemas; as funções fora dos esquemas expostos deixam de pesar no cache do PostgREST. Meta da revisão: cerca de 265 tabelas e cerca de 650 funções, contra 313 e 2.057 [e].

**E4. Nova letra da regra 5.** "O escritório está em tudo: RLS em toda tabela, numa política gerada que lê o escritório uma vez por consulta; grants explícitos em todo esquema; as funções que a sessão de uma pessoa chama não recebem o escritório nem a agência como argumento, porque os dois vêm da sessão verificada e uma pessoa pertence a um escritório só ou a uma agência só, o que o banco garante; as funções do trabalhador e do operador continuam recebendo o escritório; o cliente de serviço nunca vai a uma ferramenta de IA; todo teste do banco roda com dois escritórios, e os do `pax` também com duas agências." Motivo: com uma pessoa num escritório só, um argumento de escritório nas funções da sessão é superfície de ataque e fonte de defeito (437 reconferências de papel no backend antigo); quem age entre escritórios (o trabalhador, o operador) precisa dizer qual.

**E5. Nova letra da regra 6.** "Trabalhos são idempotentes: reservar antes de enviar, numa fila única (`ops.jobs`: um segundo enfileiramento do mesmo tipo e assunto não faz nada enquanto o primeiro espera, dois do mesmo assunto nunca rodam juntos, `for update skip locked`); o que está devido é recalculado dos dados (um conciliador por tipo de evento, instantes guardados sondados pelo `tick`, agendas com a próxima execução); nunca `sleepUntil` nem estado escondido no processo. O trabalho que uma pessoa espera passa pela mesma fila, numa raia interativa, e começa em menos de um segundo; nada roda no servidor das telas (nem `after()` com trabalho, nem rodada enquanto o produto é usado), salvo a transmissão de uma resposta curta de IA que a pessoa acompanha na tela, que passa pelo mesmo executor, reserva a cota e o teto do escritório antes de começar e fica registrada como uma execução." Sem a rodada enquanto o produto é usado, um trabalhador parado deixa na fila a resposta ao cliente no WhatsApp, a conferência de documentos e os avisos até ele voltar, com alerta em até 15 minutos (4.5); isso vai ao dono com a D1. Motivo: `after()` não é fila (o trabalho cortado no limite se perde); uma peça de quatro minutos vivia dentro de uma requisição web; a rodada enquanto o ONE era usado disparou 55 rotinas por instância justamente com o banco engasgado na parada de 2026-12-08 [m].

**E6. Estado guardado quando muda.** O que as telas mostram é gravado no momento em que muda: `cases.case_state`, `ops.attention`, as marcas por escritório e por caso, `ops.work_ledger`, `core.firm_entitlements`, `pax.decision_cubes`, `ai.spend_days`. Um conferente por tipo recalcula o que estiver atrás da versão, para que "recalculado a partir dos dados" continue valendo do lado da leitura. Motivo: as dez funções de atenção eram 22,7% de todo o tempo do banco [m]; `case_forecast` levava 1.666 ms [m]; tudo era recalculado a cada leitura.

**E7. Uma fila, um trabalhador.** `ops.jobs` com raias de concorrência própria, um processo Node no VPS acordado pelo banco (`LISTEN`), o navegador de tribunal como processo próprio, o único com as chaves privadas que abrem um login de tribunal (a custódia 2 é selada com chave pública, e o app só sela), a raia de render (Chromium e LibreOffice) ligada no primeiro trabalho e desligada depois de 10 minutos parada, e um serviço de cópias com os seus próprios segredos (4.5). Motivo: 105 varreduras e três laços faziam cerca de 70 mil pedidos num dia ocioso [e]; os três laços sozinhos eram 28,2% de tudo o que o banco recebia [m].

**E8. Vida das telas: marcas, empurradas pelo Realtime.** Uma marca de versão por escritório e assunto e por caso e assunto; o trabalhador dobra o registro das marcas e empurra só ids e contadores num canal privado do Realtime por escritório; o navegador relê só a parte cuja marca andou; a volta é ler a marca ao conectar, ao voltar à aba e, com a aba visível, uma vez por minuto com o socket e três vezes por minuto sem ele; com a aba escondida, nenhuma vez. Motivo: metade do tempo de banco das pessoas logadas era sondagem [m]. Esta escolha resolve como engenharia a pergunta "socket ou pergunta" que o inventário de casos deixou ao dono: o mesmo gancho faz as duas coisas, e as medidas de F0 decidem o detalhe (seção 13). O dono é avisado, não perguntado.

**E9. Corpos como arquivos que se reaplicam.** Tabelas, colunas, índices e dados por migração numerada, com soma de verificação sobre o texto em LF e `lock_timeout`; funções, políticas, gatilhos e grants como arquivos aplicados quando o hash muda. Motivo: 41% de todo o texto de função escrito no ONE foi reescrita, e uma cópia velha derrubou um ramo em produção [m].

**E10. Segurança no banco, não no app.** O banco exige o segundo fator (política restritiva de AAL2) para ler dados de escritório de quem já tem fator; o operador é um papel do Postgres assumido pelo servidor só numa sessão AAL2; a visita de suporte é uma transação `READ ONLY`, no lugar de 231 gatilhos; todo evento de auditoria nasce em `private.record_audit`, com lista fechada de ações, e nenhum papel de sessão insere na trilha. Motivo: as lacunas 2, 6, 10 e 13 da seção 10 da revisão.

**E11. Telas no servidor, sem MUI.** Três layouts raiz; componentes de servidor por padrão e ilhas de cliente só onde há interação; Tailwind e os tokens sobre primitivas sem estilo de licença MIT (Base UI 1.9.0, Radix), embrulhadas em cerca de 35 componentes do projeto; textos resolvidos no servidor a partir de um catálogo por domínio; orçamentos de JavaScript por rota na CI. Motivo: a página do cliente levava 469 kB, o caso 758 kB e o início 772 kB [m]; não existe caminho do MUI sem Emotion (o Pigment CSS está parado); o catálogo inteiro ia em todo documento HTML.

**E12. A IA como raias.** Raias interativa, de fundo e de lote; idempotência pelo conteúdo; uma chamada por conteúdo; prefixos que entram no cache; teto mensal por faixa conferido na reserva; a saída na linha do domínio. Motivo: seção 8.2 da revisão: a IA é a linha de custo maior, e hoje nenhuma chamada usa cache.

**E13. Um fluxo só, que espera os testes.** Conferir, migrar homologação, migrar produção (só acrescentar), publicar app e trabalhador do mesmo commit, promovidos juntos. Produção e homologação só recebem migração do fluxo. Motivo: 25 de 27 falhas da CI antiga tiveram um deploy de produção no mesmo segundo [m].

**E14. Cópias fora do fornecedor.** As cópias diárias do Supabase Pro como primeiro caminho; um `pg_dump` noturno cifrado, feito no VPS, num balde S3 de outro fornecedor (nunca Cloudflare); a sincronização dos arquivos, onde um apagamento chega à cópia; um ensaio de restauração por mês que falha alto. Motivo: a cópia do ONE morava dentro do projeto que protegia, sem logins nem arquivos, e nunca foi restaurada [m].

**E15. O conteúdo da plataforma vai como dado.** As instruções em vigor das 51 tarefas de IA, a versão 1 de cada módulo com os textos publicados hoje, os modelos e fontes da plataforma, os tipos de peça, os preços, o catálogo das 25 decisões, os dados de referência dos tribunais. Vêm das migrações do repositório antigo e, para a versão de instrução que só existe no banco (114 no banco contra 113 nas migrações), das linhas da plataforma lidas do projeto antigo antes de apagá-lo, guardadas numa pasta durável com um manifesto conferido antes do apagamento da D49 (seção 12.2, passo 4), nunca de dado de escritório. Os textos que dizem "ONE" viram versões novas com "OneJur".

**E16. A marca fora dos identificadores.** O nome vive no `BRAND`, e os textos o leem por `{brand}`; tabelas, funções, chaves de mensagem, cookies, cabeçalhos, variáveis de ambiente e tipos de trabalho usam nomes neutros (`ops.work_ledger`, nunca `one_work_ledger`). Motivo: uma troca de nome nunca mais passa por 1.022 linhas em 320 migrações.

**E17. O módulo de passageiros como fatia.** O núcleo nunca importa o módulo; tudo pelo contrato tipado do registro, sem lista de exceções no lint; a suíte inteira passa com o módulo ausente. Motivo: 95 arquivos do núcleo estavam acoplados ao passageiro [m].

---

## 2. O nome OneJur

**A grafia.** OneJur, masculino: "o OneJur", "do OneJur", "pelo OneJur", "no OneJur". Nunca "ONE", "Onejur", "ONEJUR", "One Jur" nem "Onejuri", a grafia usada até 2026-12-10, num texto para pessoas. Um teste do catálogo, das cópias por canal, das literais do código e das sementes recusa a palavra "ONE" e as grafias erradas (F0). O console do operador segue o nome, embora seja isento das outras regras de texto.

**Onde o nome aparece** (o levantamento é do inventário do site, seção 1.J):

| Onde | Como fica |
|---|---|
| `BRAND` (`packages/content`) | `name: "OneJur"`; título padrão, descrição, cartão social, `Organization` e `WebSite`, manifesto, rótulo do logo, © do rodapé, título do app no celular, `{brand}` de entrar e cadastrar. Todo texto montado em código lê `BRAND.name` |
| Catálogo de mensagens | hoje 1.936 ocorrências em 1.760 textos [m]: a troca roda uma vez, por script, ao dividir o catálogo por domínio (F0), e escreve o nome do produto como `{brand}`, lido do `BRAND`, para que uma troca de nome seja uma troca de dado; "O que o OneJur fez", "Trabalho do OneJur", "O OneJur precisa de você", "O OneJur espera o primeiro caso", "Lido pelo OneJur", "Preparado pelo OneJur", "Acesso do suporte do OneJur", "pode errar"; os 14 rótulos curtos do atendimento revistos à mão; nenhuma chave com a marca no nome |
| E-mails | assuntos e corpo pelo `BRAND` ("Sua conta no OneJur está criada", "Convite para a equipe de {firm} no OneJur"); a assinatura usa a frase da marca (decisão D12) |
| E-mails do login (Supabase Auth) | os seis modelos (confirmação, nova senha, troca de e-mail, convite, link mágico, nova autenticação) em pt-BR com OneJur, no projeto novo; o remetente com esse nome (hoje dizem "FlyeeClub") |
| WhatsApp | os textos do atendente ("o assistente virtual do escritório", nunca a plataforma ao cliente), os modelos de aviso com nomes neutros (hoje `one_*`), que voltam à aprovação da Meta pela conta de cada escritório |
| Sino | os 24 textos do sino, do catálogo |
| Papel timbrado e documentos emitidos | o selo de cada página diz "Documento emitido por {firm} pelo OneJur." com o endereço de verificação no domínio definitivo; produtor e criador do PDF "OneJur"; `/verificar` diz "emitido pelo escritório {firm} por meio do OneJur". A peça em si é do escritório e não leva o nome da plataforma |
| Instruções de IA | versões novas com "OneJur": o texto geral das 51 tarefas (`module_key` nulo, em vigor para todo escritório) e, nas 14 que o módulo versiona, o texto do módulo na versão 1 dele |
| Textos semeados | o acordo da agência que o passageiro lê, o aceite da lista, as notas de funções: escritos já com OneJur nas sementes |
| Emissor do TOTP | `issuer: "OneJur"` explícito no cadastro do fator (hoje o autenticador mostra o host do projeto) |
| Extensão de protocolo | "OneJur · Protocolo nos tribunais", ícone de 128 px derivado pelo script, pacote `/extensao/onejur-extensao.zip`; a página não listada na Chrome Web Store é do dono (decisão D33) |
| Quem se apresenta a terceiros | `OneJur-Radar/1.0`, `OneJur-diagnostico-de-site/1.0`, `OneJur` na ZapSign |
| Endereços que a pessoa vê | `/trabalho-do-onejur`; `/manifest.webmanifest`; o domínio novo |
| Contas em fornecedores | app da Meta, tela de consentimento do Google, cadastro nos PSC (BirdID e SerproID), Chrome Web Store, domínio no Resend, conta e descrições de plano no Asaas ("OneJur · {faixa}"), projetos do Supabase e da Vercel (`onejur-dev`, `onejur-homologacao`, `onejur-producao`), pasta no VPS: todos criados com o nome OneJur |

**O escopo npm.** `@onejur/*` desde o primeiro commit (hoje `@flyee/*` em 1.588 linhas de import [m]).

**Nomes neutros onde não há pessoa.** Variáveis de ambiente sem a marca: `DATABASE_URL`, `DATABASE_POOLER_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (os tipos novos de chave; no app, que assina os envios e as leituras dos arquivos, e no `copias.env`, nunca no `worker`), `AUTH_JWKS` (as chaves públicas embutidas), `VAULT_KEYS` (os tokens de fornecedor e a custódia 1, no app e no `worker`), `COURT_LOGIN_PUBLIC_KEYS` (só sela a custódia 2, no app), `COURT_LOGIN_KEYS` (as chaves privadas que a abrem, com versão, só no `navegador.env`), `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `META_APP_SECRET`, `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_WEBHOOK_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `CRON_SECRET`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET`, `BACKUP_PUBLIC_KEYS`, `STORAGE_S3_KEY_ID` e `STORAGE_S3_SECRET` (a chave S3 do Storage, que passa por cima do RLS e só alcança os arquivos: no `worker.env`, para medir e remover, e no `copias.env`; nunca no app), `STORAGE_S3_REGION` (a região que assina, `sa-east-1` quando não dita), `PAGESPEED_API_KEY`, `SITES_ROOT`; os segredos da CI `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VPS_DEPLOY_KEY`, `VPS_KNOWN_HOSTS`, os do projeto Free para as jornadas noturnas (`DEV_SUPABASE_URL`, `DEV_SUPABASE_PUBLISHABLE_KEY`, `DEV_TEST_DATABASE_URL`, um papel de teste), os do job `dev` (`DEV_DATABASE_URL`, o login que migra o projeto Free, e `VPS_DEV_DEPLOY_KEY`, a chave que entrega o trabalhador de desenvolvimento), o desvio de proteção da Vercel para as jornadas e os webhooks da homologação e da prévia (`VERCEL_AUTOMATION_BYPASS_SECRET`, 3.2) e, só para o job manual `avaliar`, a `ANTHROPIC_API_KEY` de desenvolvimento (U7). Os dublês de desenvolvimento ficam com os nomes de hoje (`WHATSAPP_SIMULATOR`, `CALENDAR_FAKE`, `PSC_FAKE`, `INDICES_FAKE`, `RADAR_FAKE`, `AI_FAKE_PROVIDER`), honrados só fora da produção por uma função `standIn()` que recusa a produção. Os interruptores de captura (`DJEN_CAPTURE`, `COURT_TRACKING`, `JURIMETRICS_CAPTURE`, `COURT_AGGREGATOR`) deixam de ser variáveis e viram configuração em `ref.settings`. Cabeçalhos e cookies neutros (`x-path` no lugar de `x-one-path`; o cookie da visita deixa de existir). No banco, `msg.platform_messages` no lugar de `one_messages`, `ref.work_kinds` no lugar de `one_work_kinds`, o ator `platform` no lugar de `one`.

**O logo provisório.** Até a identidade oficial: a marca de hoje (o quadrado `#1074C6`, o anel branco e o ponto `#00BFEB`, que se lê como o "O" de OneJur) mais a palavra "OneJur" em Urbanist ExtraBold (OFL, já a face dos títulos), convertida em traços, letras `#0A2540` no claro e brancas no escuro. Quatro arquivos mestres em SVG (horizontal e marca, claro e escuro) com `role="img"` e `aria-label="OneJur"`; o horizontal vai de 180 por 64 para cerca de 300 por 64. Os derivados saem do script (marca de 512 e 192 px, ícone de 180 px, `.ico` claro e escuro, ícone da extensão em 128 px exatos, o PNG do topo dos e-mails, o cartão social de 1200 por 630). A identidade oficial depois troca só os quatro mestres e roda o script; a paleta `theme-blue` e os tipos ficam como estão (regra 9). Meio a um dia, dentro de F8; o desenho provisório precisa do sim do dono (decisão D12).

**O domínio é da gestão.** A busca do nome no INPI e o registro do domínio são da gestão do projeto, fora deste plano (o usuário, 2026-12-10, quando a D11 saiu da lista de decisões): o código lê o domínio como configuração, e dele dependem o remetente dos e-mails de login, o endereço de verificação impresso em cada página de documento emitido (um PDF protocolado carrega esse endereço por anos), o cadastro nos PSC com o certificado SSL ICP-Brasil do domínio, o OAuth do Google, a loja do Chrome, o app da Meta e os sites dos escritórios. Como o catálogo escreve o nome por `{brand}`, uma troca de nome custaria só uma troca de dado. Até F9: o remetente verificado no Resend. Quando vier: a identidade oficial (logo, paleta, tipos). Até o domínio existir, o desenvolvimento usa endereços locais e o simulador de e-mail; nada é emitido para alguém de fora.

---

## 3. Infraestrutura

### 3.1 Para construir, sem conta paga

**O projeto Free do Supabase em São Paulo** (`sa-east-1`), criado pelo usuário numa **organização Free só dele**: os planos não se misturam numa organização, e um projeto de desenvolvimento só fica de graça numa organização Free separada da que terá o Pro (fato da plataforma). Criado já com chaves de assinatura assimétricas (ES256) e os tipos novos de chave (`sb_publishable_`, `sb_secret_`), para que a conferência do token seja local e a descontinuação das chaves antigas no começo de 2027 não custe nada.

- Serve para: as caminhadas com sessão de verdade (Auth, Storage, o esquema `live`, o Realtime) e as jornadas noturnas; as medidas de F0 (o `alg` do token, `LISTEN` pelo pooler em modo sessão a partir do contêiner do VPS e desta máquina, os limites do Realtime no Free: 200 conexões ao mesmo tempo e 100 mensagens por segundo, o papel de login do app); o trabalhador de desenvolvimento no VPS, no commit do `main`, entregue pelo job `dev` da CI; as migrações do `main`, aplicadas pelo mesmo job (`npm run db:migrate:dev`), com soma de verificação e `lock_timeout` (seção 4.8).
- Não serve para: produção, homologação, dado de qualquer pessoa real (nem as publicações e decisões reais do DJEN, que trazem nomes de partes e de advogados: no desenvolvimento, o DJEN é o dublê ou respostas gravadas com gente inventada, e só a vigia, que guarda contagens e endereços, lê a API de verdade), teste de carga (banco de 500 MB e 0,5 GB de memória: o Nano do ONE parou por nove horas em 2026-12-08 [m]), cópia (nenhuma baixável; não há o que perder, porque as migrações e as sementes são a fonte), e-mail para fora da equipe (o embutido manda 2 por hora só a endereços da equipe; por isso a confirmação de e-mail fica desligada ali, e o gancho de envio de e-mail do Auth, uma função do Postgres, grava o link numa tabela só de desenvolvimento, que as caminhadas e as jornadas leem; os fatos de plataforma confirmam no Free só o gancho do token de acesso, e este é a medida 17 da seção 13.1, com a volta dita lá; o e-mail real das telas de entrada é conferido em F9, com o SMTP do Resend no domínio do dono).
- A pausa depois de 7 dias ocioso: o `tick` do trabalhador de desenvolvimento no VPS mantém o projeto ativo; se ele parar por uma semana, o usuário restaura o projeto pelo painel.

**O Postgres 17 embutido roda todos os testes.** `embedded-postgres` 17.12.0-beta.19, na mesma versão maior do Supabase (17), sem Docker: nesta máquina Windows 11 não há daemon de Docker. Cada worktree tem a sua pasta de dados e a sua porta (seção 11); um banco modelo migrado é guardado pelo hash do esquema e copiado para cada trabalhador de teste; pgTAP em 2 a 4 trabalhadores. O shim do Supabase do embutido ganha `realtime.messages`, `realtime.send` e `realtime.topic()`, para que a política do canal seja testada antes do projeto Free.

**Desenvolvimento no Windows sem Docker.** O Supabase hospedado é alcançado pelo pooler (as conexões diretas são só IPv6 e esta máquina não tem IPv6): o app local usa o modo transação, como na produção; só o `LISTEN`, as migrações e o `pg_dump` usam o modo sessão. O app roda local (`next dev` e, para as caminhadas, um build de produção local com `next start`) contra o projeto Free. Webhooks de fornecedores reais (Meta, OpenWA, Asaas, ZapSign, D4Sign) só chegam a um app hospedado; até lá, os simuladores de cada adaptador. Com a U8, uma prévia hospedada desde F3 recebe os de sandbox; sem ela, a primeira integração hospedada fica em F9. A memória desta máquina é apertada com muitas sessões abertas: o TypeScript nativo e a CI curta ajudam, e o número de sessões em paralelo leva isso em conta (seção 7).

**O VPS durante a construção.** Uma pasta só do OneJur (`/opt/onejur`), do usuário `onejur`, com o seu próprio Docker sem root (rootless), feitos pelo passo de preparação (`scripts/vps/preparar.mjs`, que leva `infra/vps/preparar.sh` e os arquivos de um commit, conferidos pelo hash), desde 2026-12-10; uma chave de entrega restrita a um comando (`receber.sh`, versionado e instalado por um passo de preparação com conferência do hash, nunca mais à mão), que aceita só o pacote do app (os bundles do esbuild e um manifesto com o hash de cada arquivo) e recusa qualquer compose, Dockerfile ou volume: o `infra/compose.yml` e os Dockerfiles chegam ao VPS só pelo passo de preparação do usuário, conferidos por hash, para que a chave de entrega nunca volte a valer root no servidor dividido (12.2, passo 2); um arquivo de segredos por serviço (`worker.env`, `navegador.env`, `render.env`, e `copias.env` a partir de F9). Rodam ali, apontando para o projeto Free e sempre no commit do `main`, que o job `dev` entrega: o `worker` (as raias), o `navegador` (a raia de tribunal, que precisa de IP brasileiro fixo para o DJEN, o MNI e os tribunais) e o `render` (ligado sob demanda), os dois últimos menores e um por vez (4.5). **Um trabalhador só por banco:** cada processo toma, ao subir, uma trava consultiva do Postgres, que vale por banco, com a chave do tipo de processo, na conexão de sessão que já segura o `LISTEN`, e um segundo processo igual no mesmo banco não sobe e diz por quê; um trabalhador nesta máquina roda só contra o Postgres embutido, nunca contra o projeto Free. A costura de um ramo roda nesta máquina, contra o Postgres embutido. Os contêineres antigos do ONE estão parados desde 2026-12-08 e não voltam. A borda Caddy é do Orkestree: nenhum arquivo dela muda sem a sessão do Orkestree avisada antes; durante a construção o OneJur não precisa de rota pública no VPS.

**O repositório privado e uma CI que cabe em cerca de 2.000 minutos por mês.** O runner de repositório privado tem 2 núcleos e 8 GB; cada job é arredondado para cima ao minuto; a cache tem 10 GB por repositório (fatos da plataforma). Um fluxo só, `.github/workflows/pipeline.yml`:

| Job | Quando roda | O que faz | Minutos [e] |
|---|---|---|---:|
| `plano` | todo push em `main` | lê os caminhos mudados desde o último commit conferido e decide quais jobs rodam | 1 |
| `checar` | código mudou | `npm ci` da cache, harness, lint sem programa de tipos (o `typescript-eslint` sobre o `typescript` 6), `tsc -b` do TypeScript 7 com a cache dos `tsbuildinfo`, testes de unidade em node (jsdom só nos `.test.tsx`), catálogo por domínio, contagens contra `budgets.json` | cerca de 6 |
| `banco` | mudou `packages/db/**`, `packages/rules/**`, `scripts/**`, `apps/web/src/infra/**`, um `queries.ts`, `commands.ts` ou `work/**` de um domínio, `apps/web/worker/**`, `package-lock.json` ou `.github/workflows/**` | Postgres embutido da cache, banco modelo pelo hash do esquema, pgTAP em 2 trabalhadores, invariantes gerados, costura do trabalhador, contagem de viagens por carregador, batida ociosa | cerca de 5 |
| `build` | telas ou app mudaram | `next build` com a cache, sem conferir tipos (o `checar` conferiu); `next start` e um script do Playwright que mede, em gzip, o JavaScript que cada rota baixa na primeira visita, contra `budgets.json` (catraca: falha a rota que cresce mais de 5 kB), porque o Next 16 tirou do `next build` a tabela de tamanhos | cerca de 7 |
| `dev` | todo push em `main` que muda o banco ou o trabalhador, só com `checar` e `banco` verdes sobre todo o intervalo de commits desde a última entrega ao desenvolvimento (um `banco` pulado nunca conta como verde, como no `entregar`); de F0 enquanto o desenvolvimento ficar no projeto Free, também depois de F9 | nesta ordem: `npm run db:migrate:dev` no projeto Free, com as recusas do fluxo, numa cópia limpa do commit; depois, o trabalhador de desenvolvimento entregue ao VPS pelo `receber.sh`; migrar antes de trocar o trabalhador, e os dois antes das jornadas da noite; segredos `DEV_DATABASE_URL` e `VPS_DEV_DEPLOY_KEY` | 2 a 3 |
| `previa` | só com a U8, de F3 a F9: em `main`, uma vez por noite com push, antes das jornadas, e por disparo manual | `vercel build` e a entrega pronta (`--prebuilt`) da prévia, que aponta para o projeto Free e fica atrás da proteção da Vercel; as jornadas da noite passam a rodar contra ela, com o segredo do desvio de proteção (3.2), sem o `next build` próprio | 8 a 10 |
| `entregar` | só em `main`, só depois do Vercel Pro, e só com os anteriores verdes sobre todo o intervalo de commits desde a última entrega (um `banco` pulado nunca conta como verde) | migra homologação e roda a suíte lá, migra produção (só acrescentar), `vercel build` e a entrega pronta, envia o trabalhador da homologação e o da produção, promove app e trabalhador juntos | 10 a 15 |
| `avaliar` | só por disparo manual, quando uma versão de instrução muda | os conjuntos de avaliação das tarefas mudadas, com a chave de desenvolvimento da U7, dentro do teto do mês | conforme o conjunto |

- Filtros de caminho: `paths-ignore` para `docs/**`, `.claude/**`, `.agents/**`, `.codex/**` e `*.md` fora de `packages/db`; um push só de documentos custa zero.
- Concorrência: um grupo por ramo; a conferência em `main` usa `cancel-in-progress: false` e `queue: max`, porque um grupo comum guarda um pendente só e cancela o anterior quando chega outro, e assim todo commit de `main` fica conferido; o grupo da entrega nunca cancela uma entrega em curso.
- Cache: npm, `.next/cache`, `tsbuildinfo`, os binários do Postgres embutido com o banco modelo, os navegadores do Playwright.
- Artefatos: o build passado ao `entregar` vai como artefato com `retention-days: 1`, ou é feito no próprio `entregar`, porque o plano gratuito guarda 500 MB de artefatos.
- Pull request: não roda por padrão (cada sessão confere localmente antes de empurrar); roda com a etiqueta `ci`.
- Noturno: as 5 jornadas autenticadas do Playwright, só se houve push no dia, com o `next build` que elas pedem: cerca de 13 a 15 min. Rodam contra o projeto Free, com contas inventadas criadas e apagadas a cada rodada, e leem o link de confirmação e de convite pela tabela só de desenvolvimento que o gancho de envio de e-mail grava. A CI recebe só a URL, a chave publicável e um papel de teste do projeto Free (seção 2). Se isso não der, as jornadas rodam só nesta máquina até F9, e a noite começa com a homologação.
- A conta do mês [e]: durante a construção, um push completo custa cerca de 19 minutos faturados (sem o `entregar`), mais 2 a 3 do `dev` quando o banco ou o trabalhador mudam, e um só de telas cerca de 14; as jornadas noturnas, cerca de 300 (13 a 15 minutos em cerca de 21 noites com push); com a U8, a `previa`, cerca de 40 a mais, porque as jornadas que rodam contra ela deixam de fazer o próprio `next build` (8 a 10 minutos de entrega e 6 a 8 de jornadas por noite, contra 13 a 15); a auditoria semanal de dependências, cerca de 8; as caminhadas manuais, cerca de 40; as avaliações por disparo manual, com teto, cerca de 50. Sobram cerca de 1.550 a 1.600 minutos: 70 a 90 pushes por mês, um por fatia pronta, nunca um por commit. Depois de F9, um push completo com o `entregar` passa a cerca de 30 minutos, mais os 2 a 3 do `dev`, que continua enquanto o desenvolvimento fica no projeto Free, e o mês cabe em cerca de 45 a 50 pushes: com três sessões em F10 a F13, isso pede a decisão U1 (o plano do GitHub) já em F9. O uso é olhado toda semana; passar de 80% dois meses seguidos também leva à U1.

### 3.2 Para ir ao ar

| Onde | O que roda | Quem |
|---|---|---|
| Supabase Pro, organização própria, São Paulo | produção em Small (2 GB, 90 conexões diretas); homologação em Micro (1 GB), alimentada só pelo fluxo e só com dados inventados; os dois com ES256 e os tipos novos de chave; Auth com o SMTP do Resend, os modelos em pt-BR, os endereços de retorno, o emissor do TOTP; o desenvolvimento continua no Free, em outra organização | o dono contrata; o usuário cria e configura |
| Vercel Pro, uma cadeira | o app com as funções em `gru1` (São Paulo) e o site público estático na borda; os webhooks; a vigia a cada 10 minutos, como rota agendada que confere `CRON_SECRET` (o caminho de um cron é público) ou como Schedule com alvo de função, se a Vercel já tiver tirado os Cron Jobs, que ela chama de legado; o Node pelo `engines.node` 24.x de todo `package.json` (o `vercel.json` não diz a versão do Node) e a região `gru1` no `vercel.json`; `deploymentId` igual ao commit no `next.config`, com a Skew Protection ligada, para que uma entrega não quebre as ações de servidor das abas abertas; a homologação como ambiente próprio do mesmo projeto, atrás da autenticação da Vercel e com `noindex`, com o desvio de proteção para automação da Vercel (Protection Bypass for Automation, a conferir no Pro [a]): o segredo vai como o parâmetro `x-vercel-protection-bypass` na URL de cada webhook de fornecedor (Asaas, ZapSign ou D4Sign, OpenWA, o retorno do PSC) e nas jornadas, e a outra saída é um endereço de webhooks fora da proteção; quem testa e não é membro da equipe na Vercel entra por um link compartilhável da Vercel ou, se o dono preferir, pela proteção por senha (US$ 20 por mês por projeto); o mesmo vale para a prévia da U8, desde F3; e a configuração do navegador (a URL do Supabase, a chave publicável, a VAPID) escrita pelo servidor em tempo de execução, nunca em `NEXT_PUBLIC_`, para que um build sirva os dois ambientes | o dono contrata antes de qualquer versão hospedada; o usuário cria o projeto, sem ligação com o GitHub do lado da Vercel |
| O VPS de Campinas | os serviços da produção: `worker`, `navegador`, `render` e `copias` (o `pg_dump` noturno, a cópia dos arquivos e o ensaio mensal) e o OpenWA, só enquanto um escritório o escolher; o `worker` da homologação, que aponta para o projeto de homologação e que o `entregar` troca junto com o da produção, e o do desenvolvimento (3.1), cada um com `navegador` e `render` menores, ligados sob demanda, um por vez entre os dois ambientes e desligados fora das caminhadas; a memória de cada ambiente em `budgets.json` (4.5) | o usuário prepara; o dono decide quando o trabalhador vai para um servidor próprio (decisão D48), antes de F9 se a memória dos três ambientes não couber na parte combinada com o Orkestree |
| Um balde S3 compatível noutro fornecedor (nunca Cloudflare) | o `pg_dump` noturno cifrado para duas chaves públicas (a do dono, fora de linha, e a do ensaio), 30 noites; a cópia dos arquivos dos escritórios | o dono escolhe o fornecedor e guarda a chave de desastre (decisão D46) |
| Domínio, DNS e e-mail | o domínio do site e do app, o subdomínio de envio verificado no Resend, o MX no Registro.br, o curinga dos sites dos escritórios (F12) | o dono |

**O custo por mês** (preços de tabela; a seção 8 da revisão, ajustada à decisão de manter o desenvolvimento no Free). Com 5 escritórios: Supabase US$ 40 (25 do plano, 15 da Small, 10 da Micro, menos 10 de crédito, conta feita sobre os fatos da plataforma), Vercel US$ 20 (mais US$ 20 se quem testa entrar pela proteção por senha, no lugar do link compartilhável), balde menos de US$ 1, CI zero dentro dos 2.000 minutos: **cerca de US$ 61, ou 81 com a proteção por senha, mais o VPS** (preço não está nos dados; dividido com o Orkestree; mais US$ 15 a 50 de um servidor próprio para a produção, se a D48 vier antes de F9), antes da IA. Com 50 escritórios (estimativa da revisão, sobre volumes supostos): **cerca de US$ 190 a 360** (banco Medium ou Large com disco e arquivos US$ 110 a 165, Vercel US$ 20 a 40, um servidor próprio para o trabalhador US$ 15 a 50 ou US$ 40 a 80 se a maioria escolher o WhatsApp Web, e-mail US$ 20, balde US$ 5, CI US$ 15 a 45). Com 200 escritórios: **cerca de US$ 430 a 900**, a linha menos confiável da revisão. A recuperação a um ponto no tempo custa cerca de US$ 100 por mês e entra quando o primeiro escritório contar os prazos no OneJur (decisão D47).

**A IA é uma linha à parte, e maior.** Por milhão de tokens, entrada e saída: Opus 5.5 US$ 4 e US$ 20; Sonnet 5.5 US$ 2 e US$ 10; Haiku 5.5 US$ 0,10 e US$ 0,50 até 100 mil tokens de entrada. Uma peça no Opus com a biblioteca de 60 mil caracteres custa cerca de US$ 0,15 a 0,42 [e]; um escritório que redige 500 peças por mês, com uma revisão cada (volume suposto), gasta US$ 150 a 420 por mês só nas peças. Por isso a cota por faixa existe no código desde F2, e os números são do dono (decisão D7).

### 3.3 O passo de cada um

**Do usuário, agora:** primeiro, os passos da seção 12.2 sobre o ONE antigo (os segredos tirados e revogados na origem, o projeto Supabase antigo apagado ou pausado; as linhas da plataforma já foram lidas pelo Claude em 2026-12-08, passo 4). Depois, conferir quantos projetos gratuitos ativos a conta tem em todas as organizações em que é dona ou administradora (o limite é de dois, e os pausados não contam); só então criar o projeto Free em São Paulo numa organização Free só dele, com ES256 e os tipos novos de chave e com a confirmação de e-mail desligada, e cadastrar os endereços da equipe para o e-mail embutido. O repositório privado já existe (`onedeveloperapp/onejur`, 2026-12-08). Preparar a pasta, o usuário (com o Docker sem root, se der) e a chave de entrega no VPS; avisar a sessão do Orkestree antes de tocar a borda.

**Do usuário, ao fim do núcleo de F0** (o repositório, as ferramentas do banco, o esqueleto do trabalhador e da CI), antes de o primeiro trabalhador subir no VPS: instalar o `receber.sh`, o `infra/compose.yml` e os Dockerfiles pelo passo de preparação, conferindo o hash de cada um; escrever o `worker.env` (com `VAULT_KEYS` e as chaves do projeto Free) e o `navegador.env` (com `COURT_LOGIN_KEYS`, que só ele tem), sempre com as chaves de desenvolvimento, nunca as de produção; criar no GitHub os segredos `DEV_*` (o `DEV_DATABASE_URL` do job `dev` e os das jornadas) e `VPS_*` (`VPS_DEV_DEPLOY_KEY` e `VPS_KNOWN_HOSTS`); e ligar o gancho de envio de e-mail do Auth do projeto Free, depois que a migração criou a função dele (medida 17 da seção 13.1).

**Do usuário, em F9 (ou em F3, para a prévia, se a U8 for sim):** criar a organização Pro, os projetos de homologação e produção, o projeto da Vercel, com o desvio de proteção para automação ligado e o seu segredo nas URLs dos webhooks de sandbox (3.2), os segredos em cada lugar (só os nomes são comparados pelo fluxo, nunca os valores), o balde.

**Do dono, agora:** o sim à D49; se aceitar a recomendação da D55, começar já o app do OneJur na Meta, porque a verificação da empresa, a revisão do app e a aprovação dos modelos levam semanas; e encomendar os textos legais (D9) junto com as obrigações de operador de dados (D56), ao mesmo advogado.

**Do dono, antes de F2:** se a U7 for sim, uma chave da Anthropic só de desenvolvimento (uma conta ou um workspace separado da produção), com teto de gasto mensal e quem paga; fica no `.env.local` de cada worktree e, para a CI, num segredo usado só pelo job manual `avaliar`. Até ela, as tarefas rodam no `AI_FAKE_PROVIDER` e nenhuma versão unida de instrução é publicada; se a U7 for não, F3, F4 e F6 publicam as instruções antigas adaptadas aos tipos novos, e F9 roda os conjuntos de avaliação com a chave de produção, sob teto, antes do primeiro escritório (4.7).

**Do dono, antes de F3 terminar:** quem é o primeiro escritório (D54, com a D42), porque dele dependem as sementes de F6 e a lista de ir ou não ir; as contas de sandbox do Asaas e da ZapSign ou da D4Sign; e, se a U8 trouxer a prévia hospedada, o Vercel Pro antes dela. Logo que a D54 responder, os cadastros de fornecedor que ela pede, porque levam semanas: se o primeiro escritório litiga num tribunal que pede o arquivo assinado (o Projudi do TJGO), o cadastro do OneJur como aplicação nos PSC, com o certificado SSL ICP-Brasil do domínio; se litiga passageiros (D42), a chave da REDEMET e a da FlightAware. Pedidos assim, eles passam a segurar a ida ao ar (8.1).

**Do dono, antes de F4:** a D55 (como os avisos do processo chegam ao cliente fora da janela de 24 horas quando o escritório usa o WhatsApp Web), com a D34 e a D54.

**Do dono, antes de F9:** Supabase Pro, Vercel Pro, o remetente verificado no domínio, balde e chave de desastre, conta do Asaas e faixas, textos legais e a empresa, as obrigações de operador de dados (D56), o caminho do WhatsApp, a chave do Gemini para o áudio (ou outra escolha), o curador do conteúdo (recomendado antes do lançamento). As esperas de fornecedor que não seguram a ida ao ar estão na seção 9 com o seu destino, e a 8.1 diz o que o primeiro escritório não tem enquanto cada uma dura: o Google, o Serpro, o agregador e o MNI; o PSC, a REDEMET e a FlightAware quando a D54 não os pede; e a Meta, salvo se a D55 a fizer condição de ir ao ar.

---

## 4. Arquitetura

### 4.1 Topologia

Três lugares, uma região:

- **Supabase em São Paulo:** Postgres 17, Auth, Storage e o Realtime só para Broadcast. Sem Edge Functions, sem `pg_cron`, sem `pg_net`, sem `pgmq` (não dá chave idempotente, raias nem linha morta que o operador vê).
- **Vercel em `gru1`:** o app Next 16; o site público estático na borda; os webhooks; a rota agendada que vigia o trabalhador e o banco.
- **O VPS de Campinas:** quatro processos do mesmo commit do app (`worker`, `navegador`, `render`, `copias`) e, só enquanto um escritório o escolher, o OpenWA; ao lado, o `worker` da homologação e o do desenvolvimento, com `navegador` e `render` menores, sob demanda e um por vez (4.5).

Sem fornecedor de filas, sem Inngest, sem Chatwoot, sem Redis, sem segundo Postgres, sem serviço da Cloudflare. Fora do fornecedor, só o balde das cópias.

### 4.2 O banco

**Esquemas e tabelas.** A lista vem da seção 3 de cada inventário, com as fusões já feitas. Contadas pela lista, são cerca de 285 tabelas; a meta da revisão é cerca de 265. A lista final sai de cada fase, e o número de tabelas por esquema fica em `budgets.json`, que a CI segura.

| Esquema | Tabelas | Fase |
|---|---|---|
| `core` | `profiles`, `firms` (só id, nome, quem criou, quando; as 36 colunas de `organizations` saem para a configuração tipada e outros domínios), `firm_profile`, `firm_operation`, `firm_brand`, `firm_settings`, `firm_personalities`, `area_scripts`, `firm_areas`, `firm_signers`, `firm_setup`, `firm_entitlements`, `firm_modules`, `firm_terms`, `firm_calendars`, `memberships`, `bar_registrations`, `invitations`, `access_links`, `consent_terms`, `consent_acceptances`, `connections`, `custody_uses`, `lawyer_cpfs`, `support_authorizations`, `people`, `person_data_requests`, `person_settings`, `push_devices`, `partners`, `partner_members` | F0, F1, F3, F13 |
| `billing` | `plans`, `subscriptions`, `invoices`, `coupons`, `billing_profiles`, `webhook_inbox`, `usage_days` | F1 |
| `custody` | `secrets`, `batch_codes` (o nome `vault` já é do Supabase, que traz esse esquema com `secrets` em todo projeto, conferido no projeto Free em 2026-12-09; não exposto; nenhum papel de login lê; só funções de definidor entram; fora do despejo noturno e de toda cópia que o OneJur faz; as cópias físicas diárias do Supabase Pro o levam selado e são o caminho dele num desastre, D46) | F1 |
| `cases` | `cases` (só o núcleo; `module` sem valor padrão), `parties`, `case_state`, `needs`, `accounts`, `interviews`, `answers`, `residence_declarations`, `client_consents`, `client_link_state`, `case_tasks`, `case_pauses`, `closings` | F3 |
| `docs` | `files`, `case_documents`, `signature_envelopes`, `case_papers`, `issued_documents`, `dossiers`, `legal_sources`, `models`, `model_imports` | F0, F3, F5 |
| `lawsuits` | `lawsuits`, `claimants`, `lawyers`, `course_reads`, `movements`, `facts`, `amounts`, `judgment_paths`, `judgment_sessions`, `publications`, `publication_ai` (a resposta em sombra, nunca lida por membro), `djen_reads`, `publication_readings`, `deadlines`, `hearings`, `hearing_briefs`, `hearing_reports`, `hearing_attendees`, `pieces`, `piece_versions`, `piece_citations`, `piece_fact_checks` | F5, F6 |
| `filing` | `packages`, `package_items`, `receipts`, `submissions`, `firm_settings`, `lawyer_ways`, `extension_links`, `batches`, `screen_maps`, `lookups`, `case_type_filings`, `certificate_inventory` | F6 |
| `msg` | `numbers`, `contacts`, `conversations`, `conversation_flow`, `messages`, `templates`, `stops`, `notice_kinds`, `firm_notice_kinds`, `waits`, `notes`, `quick_replies`, `scheduled_messages`, `team_rooms`, `team_room_members`, `team_room_messages`, `team_room_reads`, `settings`, `colleagues`, `colleague_areas`, `referrals`, `authorizations`, `platform_messages`, `firm_message_texts`, `notifications`, `bell_state` | F0, F4 |
| `work` | `task_columns`, `tasks`, `task_checklist_items`, `task_comments`, `pops`, `pop_runs`, `closing_goals`, `team_people`, `payroll_months`, `payroll_lines`, `vacancies`, `vacancy_criteria`, `vacancy_interviewers`, `candidates`, `candidate_marks`, `candidate_comments`, `meeting_hours`, `client_meetings` | F4, F11 |
| `fin` | `access`, `firm_settings`, `categories`, `cost_centers`, `accounts`, `account_state`, `entries`, `statements`, `statement_lines`, `rules`, `bills`, `bill_payments`, `series`, `client_papers`, `closings`, `invoices`, `budgets`, `fee_terms`, `case_finance`, `case_costs`, `fee_splits`, `releases`, `shares`, `client_accounts` | F10 |
| `mkt` | `funnel_stages` (com a regra da retomada), `funnel_loss_reasons`, `funnel_cards`, `segments`, `cost_channels`, `settings`, `asked_topics`, `content_pieces`, `content_arts` (e `content_videos` quando o vídeo vier) | F12 |
| `site` | `sites`, `site_pages`, `site_members`, `site_articles`, `site_domains`, `site_builds` (manifesto: os arquivos ficam no disco da borda, nunca no Postgres), `site_diagnoses` | F12 |
| `pub` | `articles` (ajuda e blog numa tabela, com `kind`), `article_groups`, `leads` (só se o dono mantiver um formulário que grava) | F8 |
| `ai` | `tasks`, `prompt_versions`, `runs`, `spend_days`, `provider_health`, `approvals`, `autonomy_decisions`, `firm_autonomy` | F2 |
| `ref` | `settings`, `modules`, `module_versions`, `models`, `legal_sources`, `piece_kinds`, `attention_kinds`, `work_kinds`, `audit_actions`, `law_areas`, `courts`, `court_systems`, `screen_systems`, `machine_channels`, `comarcas`, `court_units`, `forum_areas`, `calendar_years`, `calendar_days`, `deadline_acts`, `oral_argument_rules`, `court_payment_paths`, `psc_providers`, `cnj_codes`, `minimum_wages`, `finance_chart`, `marketing_vendors`, `radar_bar_counts`, `radar_population`, `radar_states` | todas |
| `ops` | `jobs`, `job_kinds`, `lanes`, `sources`, `schedules`, `job_runs`, `worker_beats`, `alerts`, `mark_sources`, `mark_log`, `firm_marks`, `case_marks`, `platform_rev`, `time_sources`, `attention`, `work_ledger`, `work_months`, `outbound_notices`, `entity_events`, `import_batches`, `import_rows`, `audit_events`, `access_events`, `record_versions`, `support_visits`, `operators`, `retention_policies`, `retention_runs`, `erasures`, `daily_counters`, `djen_probes`, `backup_runs`, `restore_drills`, `file_sync`, `schema_migrations`, `repeatable_objects`, `dirty_firms`, `read_cache` | F0, F1, F9 |
| `pax` | `case_facts` (as 17 colunas do módulo que saem de `cases`), `partnerships`, `api_keys`, `travelers`, `trips`, `trip_people`, `flight_legs`, `trip_documents`, `consents`, `clauses`, `flight_checks`, `case_weather`, `flight_alerts`, `complaints`, `claim_values`, `court_notes`, `airports`, `airlines`, `case_forecasts`, `djen_openings`, `conversation_intakes`, `market_captures`, `market_decisions` (bruto, fora da cópia noturna), `decision_cubes`, `jurimetry_theses` (o mercado é do módulo: criado pelas migrações dele) | F13 |
| `analytics` | `usage_events` (por mês), `usage_daily` | F1 |
| `test` | `firm_links` e as funções do tribunal de teste, só para o papel do servidor | F6 |

**Funções.** Cinco esquemas, cerca de 650 funções [e, a contagem da proposta do zero], contra 2.057 [m]:

- `api`: o que o servidor chama em nome de uma pessoa, cerca de 110 leituras (uma por parte de tela) e 320 comandos. Nunca recebe o escritório (regra 5 nova).
- `admin`: o que só o papel `operator` executa; recebe o escritório.
- `worker`: o que o trabalhador chama; recebe o escritório; inclui `worker.enqueue`, `claim`, `finish`, `fail`, `tick`, `beat`.
- `private`: ajudantes e funções de gatilho, como `private.firm()`, `private.aal_ok()`, `private.finance_reads()`, `private.knobs()`, `private.record_audit()`, `private.notify()`.
- `live`: o único esquema exposto pelo PostgREST: `live.my_marks(case_id)`, `live.link_mark(token)`, `live.bell(...)`; de 6 a 10 funções, invocadoras e finas. A do token chama um definidor de `private` que confere o hash; a da marca lê a batida do trabalhador por um definidor de `private`, porque a batida não é tabela de escritório.

Regras das funções:

- Um comando é guarda, escrita, evento de auditoria, linha de atenção, registro do que o OneJur fez e trabalho na fila, numa transação; responde `{ok, code}`; nenhuma frase para pessoa mora no SQL.
- Uma leitura é `language sql stable`, `security invoker`, sob RLS, devolvendo um tipo de linha declarado.
- `security definer` só nas portas de entrada que precisam (comandos que conferem além da política, páginas por token, o cofre), sempre com `search_path = ''`, e nunca num esquema exposto.
- Uma função que trava ou escreve é `volatile`. A lição de 0381: uma função `stable` que travava falhava em silêncio pela API.
- Os ajudantes usados dentro de uma consulta são SQL simples, sem `SET`, para o planejador os dobrar.

**Políticas.** Uma política gerada por tabela de escritório, na forma `org_id = (select private.firm())`, avaliada uma vez por consulta. `private.firm()` devolve a configuração da transação quando o servidor a gravou (por `api.my_viewer()`, 4.3); sem ela, devolve o escritório da filiação de `auth.uid()`, por um ajudante definidor em `private` (fora do PostgREST, com `search_path` vazio). Assim o navegador lendo `live.my_marks()` pelo PostgREST e a política de entrada do canal em `realtime.messages`, que usa o mesmo ajudante, veem o escritório de quem chama, e não zero linhas. Uma política restritiva de AAL2 em toda tabela de escritório para quem já tem fator (`(select private.aal_ok())`). `(select private.finance_reads())` onde a tabela é só de quem lê os livros, com o nível calculado uma vez por transação. Duas cercas no `pax` (escritório e parceiro). As chaves compostas `(id, org_id)` impedem um filho de apontar para o pai de outro escritório. Nenhuma política do operador lê conteúdo de escritório: as 61 de hoje não voltam.

**Gatilhos.** Os escritos à mão só guardam invariantes (cerca de 90 [e], contra 472 [m], dos quais 231 eram a trava da visita). Os das marcas e de `updated_at` saem gerados da declaração e não contam no orçamento dos escritos.

**O que é guardado quando muda.**

- `cases.case_state`, uma linha por caso:
  - campos: `holder` (cliente, escritório, plataforma, tribunal, encerrado), `why` (o código da razão, `wait:<código>` incluído), `step`, `step_since`, `stagnant_after`, `next_change_at` (o próximo instante em que muda só com o tempo), `flags`, `lines` (as linhas do topo do caso: o que o OneJur faz, o que fará, o que trava e de quem é cada uma), `tab_marks`, `rule_version`, `computed_rev`;
  - quem escreve: a regra única em TypeScript (`caso-v1` em `packages/rules`), sobre um `CaseFacts` carregado por uma função (`worker.case_facts`), sempre no trabalhador (`cases.state`, `cases.advance`). O comando da pessoa enfileira `cases.state` com `run_at` agora, e a resposta devolve as marcas; o topo do caso diz que está atualizando enquanto `computed_rev` estiver atrás da marca do caso. Assim a sessão de uma pessoa nunca chama uma função do esquema `worker` (E4), e a ação fica em um comando e uma releitura (4.3);
  - conferência: um conferente de hora em hora recalcula os casos com `computed_rev` atrás da marca do caso, e uma amostra completa por noite compara o guardado com o recalculado. A conta do que diferiu vai ao operador. Não há cópia da regra em SQL: `case_standing` não volta.
- `cases.needs`: o que cada caso deve de documento, por pessoa e tipo, essencial ou dispensável, e onde está. É escrito quando o caso abre, uma parte entra, um documento chega ou é decidido.
- `ops.attention`, uma linha por coisa que espera uma pessoa:
  - campos: `kind` (catálogo `ref.attention_kinds`, cerca de 75 tipos com grupo, ícone, palavras e quem vê), `subject_type`, `subject_id`, `case_id`, `for_user`, `for_functions`, `needs` (gerencia, nível dos livros, inscrição na OAB), `module_key`, `since`, `shows_from`, `due_at`, `late_at`, `detail` (ids e números, nunca palavras);
  - a linha é aberta e fechada pelo comando do domínio dono do fato, na mesma transação. O número do cabeçalho e a lista do Hoje leem as mesmas linhas, então não podem discordar;
  - um conferente de hora em hora roda um predicado de conjunto por tipo, para todos os escritórios de uma vez, nunca um por escritório, e corrige.
- As marcas: `ops.firm_marks(org_id, topic, rev)`, `ops.case_marks(case_id, org_id, topic, rev)`, `ops.platform_rev` (descritas abaixo).
- `ops.work_ledger`: o que o OneJur fez, gravado ao lado do evento de auditoria no comando onde o OneJur age. Campos: tipo (`ref.work_kinds`), caso, assunto, instante, assistido, teste, módulo, `undone_at`. O comando que desfaz um ato marca `undone_at`, para a conta seguir "só atos que ficaram". O resumo mensal é `ops.work_months`.
- `core.firm_entitlements`, o que o escritório pode: faixa, plano, limites, direitos (financeiro, monitor de voo), módulos dados, cota de IA, válido até, carência, fonte. É regravado pelos eventos de cobrança, pelos atos do operador e pela mudança de módulo, e lido onde um limite é aplicado.
- `core.firm_setup`: quando cada passo do passo a passo ficou feito; tem conferente noturno.
- `pax.decision_cubes`: tribunal, unidade, juiz, companhia, problema, tipo, lugar e mês, com contagens, êxito e histograma dos danos. A previsão e o Radar do módulo leem só os cubos, nunca as decisões brutas.
- `ai.spend_days`: por escritório, tarefa, modelo e dia, as chamadas, os tokens (entrada, saída, leitura e escrita de cache), o custo em micros de dólar e as chamadas sem preço. Substitui a cópia 1 para 1 de cada execução.
- Guardados nos seus domínios: `fin.account_state` (saldo por conta), `lawsuits.lawsuits` (o que segura o pacote, o próximo prazo, a próxima audiência, o estado da leitura), `pax.case_forecasts`, o estado das viagens e dos passageiros de agência, o canal e o ponto do funil da pessoa (`core.people`).

O que fica calculado na leitura, de propósito: o que é relativo a agora (atrasado, perto: instantes guardados comparados na consulta), o que depende de quem olha, busca e filtros livres sobre o estado guardado, os cartões de um caso (leituras simples por `case_id`), os relatórios raros.

**As marcas, por dentro.**

- `ops.mark_sources(table_name, state, topic, firm_path, case_path, ignored_columns, reason)` põe toda tabela num de três estados:
  - **move a marca**, com o assunto e as colunas de contabilidade que não contam (a reserva de um trabalho, `client_link_state.last_opened_at`);
  - **referência**, que move a revisão da plataforma;
  - **isenta**, com o motivo.
  Um teste do catálogo falha numa tabela que não esteja em nenhum dos três.
- Os gatilhos gerados são de instrução: três por tabela (inserção, mudança e remoção, com tabelas de transição). Eles inserem em `ops.mark_log` os pares distintos de escritório, caso e assunto da instrução e marcam o escritório como sujo (`insert into ops.dirty_firms(org_id) on conflict do nothing`). Só a transação que virou o escritório de limpo para sujo faz `pg_notify('marcas', org_id)`. No Postgres, uma transação que fez NOTIFY toma um bloqueio global no commit, para entregar os avisos na ordem dos commits; com o aviso em todo gatilho, todo commit que escreve numa tabela de escritório passaria a esperar os outros. Assim há no máximo um aviso por escritório por dobra, e um commit comum não faz NOTIFY. Inserir no registro não trava linha que outra transação quer; a única espera é a de dois escritores do mesmo escritório no instante em que ele vira sujo, medida na medida 8 da seção 13.1.
- A dobra (`ops.fold_marks`) apaga a marca de sujo do escritório, apaga as linhas do registro e soma as contagens em `ops.firm_marks` e `ops.case_marks`, numa transação; um escritor que chega no meio volta a marcar o escritório como sujo e avisa de novo. Quem dobra: o trabalhador, ao receber o aviso, com 300 ms de espera para juntar; e o `tick`, como rede.
- Uma revisão lida é o contador guardado mais as linhas do registro ainda não dobradas: nunca volta e nunca perde um commit atrasado.
- Assuntos do escritório: `atencao`, `casos`, `pessoas`, `conversas`, `tarefas`, `equipe`, `ledger`, `financeiro`, `publicacoes`, `prazos`, `audiencias`, `protocolo`, `configuracao`, `cobranca`, `conexoes`, `suporte`, `biblioteca`, `autonomia`, `funil`, `conteudo`, `site`, `pax`.
- Assuntos do caso: `topo`, `cliente`, `documentos`, `acao`, `processo`, `dinheiro`, `historico`, `pecas`, `prazos`, `audiencias`, `publicacoes`, `resultado`, `pax_viagem`, `pax_regras`, `pax_previsao`.
- `ops.time_sources` lista cada instante guardado que muda uma tela só com o tempo: a janela de uma conversa fechando, uma espera que vira atraso, uma audiência que passou, um prazo que vence.

**A fila.**

- `ops.jobs(id, kind, lane, org_id, key, payload, run_at, state, attempts, locked_until, locked_by, last_error_code, created_at, updated_at)`. Dois índices únicos parciais sobre `(kind, key)`: um onde o estado é `queued`, que faz um segundo enfileiramento não fazer nada enquanto o primeiro espera, e um onde o estado é `running`, que impede dois do mesmo assunto rodando juntos. Enfileirar com o assunto rodando cria um novo `queued`, que a reserva só pega quando o que roda termina; assim a segunda mensagem do cliente durante um turno, ou um prazo mudado durante uma contagem, ganha a sua execução, sem esperar o conciliador. Há um índice parcial `(lane, run_at)` onde o estado é `queued`. O `payload` leva só ids e parâmetros, nunca dado pessoal. Um trabalho morto é uma linha que o operador vê.
- A reserva só pega os tipos que o build do trabalhador conhece (`kind = any(...)`, a lista do build), no desenvolvimento e na produção: um tipo desconhecido espera, nunca morre, porque o app e o trabalhador não sobem no mesmo instante.
- `ops.job_kinds(kind, lane, source, module_key, ai_tasks, lease_seconds, max_attempts, backoff_steps, singleton, per_firm_cap, window, enabled)` é gerada das declarações de cada domínio (`work/kinds.ts`).
- Também: `ops.lanes(lane, concurrency, enabled)`, `ops.sources(source, concurrency, per_minute)`, `ops.schedules(kind, cadence, window, next_run, last_run, last_ok_at, last_result, enabled, module_key)`, `ops.job_runs` (por mês, 30 dias) e `ops.worker_beats(process, host, commit, lanes, at)`.
- A linha de origem continua sendo a verdade do domínio (a mensagem guarda o seu status; o protocolo guarda `sending` e `unknown`); o trabalho é só a posse, as tentativas e o despertar.

**Configuração.** `ref.settings` tem uma linha por chave, com o esquema de cada chave declarado no TypeScript e conferido na escrita. É lida uma vez por instrução por `private.knobs()`, nunca por um ajudante por número (eram 52 ajudantes e cerca de 470 chamadas [m]). Cerca de oito configurações tipadas por escritório, no lugar de 23 tabelas de uma linha: `core.firm_profile`, `core.firm_operation`, `core.firm_brand`, `core.firm_settings`, `msg.settings`, `filing.firm_settings`, `fin.firm_settings`, `mkt.settings`. Uma escrita do operador move `ops.platform_rev`, a chave do cache de referência de toda instância (4.3).

**As famílias da mesma forma viram uma coisa só**, e cada uma guarda a chave única da sua função, para que o "reservado uma vez, enviado uma vez" continue igual:

- `ops.outbound_notices`, "o OneJur escreveu para alguém": os avisos ao cliente, as mensagens da audiência à equipe, a mensagem do dia da viagem, as boas-vindas ao passageiro, os lembretes de cobrança, os pedidos de acesso e de consulta do protocolo, os lembretes do pacote pronto, os avisos de lote, o e-mail da manhã, o resumo semanal, o pacote do contador, os envios das retomadas e os pedidos de indicação;
- `ops.entity_events`: as linhas do tempo do caso, da tarefa, do candidato, da conversa e do cartão do funil;
- `core.access_links`: os links por token (do cliente, convite do escritório, convite de parceiro, vínculo da extensão, acordo do passageiro, agenda ICS, página da vaga, descadastro, ferramentas do escritório de teste), guardados como hash, menos o da vaga, que é publicado;
- `ops.import_batches` e `ops.import_rows`: a carteira, o DJEN, os prazos e as contas antigas;
- `cases.answers`: as quatro tabelas de respostas;
- `fin.client_papers`: o recibo e a prestação de contas;
- `pax.flight_legs` e `pax.trips`: três tabelas de trechos e duas de viagens;
- `core.custody_uses`: as aberturas das duas custódias.

**A visita de suporte.** Uma visita é a linha `ops.support_visits` (operador, a sessão verificada do operador, a pessoa, o escritório, a autorização em vigor, o motivo, o início e o fim), presa ao `session_id` verificado do operador. Com a sessão do operador em AAL2 e a linha viva, o servidor abre `begin read only`, diz na transação o papel `authenticated` e as claims da visita (o `sub` da pessoa visitada, `aal2` e o `session_id` do operador) e marca a requisição como suporte. O `my_viewer`, vendo a marca de suporte, confere a sessão do operador e a linha viva de `ops.support_visits`, nunca uma sessão da pessoa. O Postgres recusa toda escrita, sem gatilho nem linha por função. As poucas escritas da própria visita (encerrar, o registro) vão pelo papel do servidor, noutra transação. Não se cria sessão da pessoa, não há link mágico nem cookie de visita.

**O operador.** `ops.operators` substitui `profiles.is_superadmin`. As funções do esquema `admin` são executáveis só pelo papel `operator`, que o servidor assume (`set local role operator`) só quando o token é AAL2, a conta está em `ops.operators` e não há visita em curso. Um teste gerado manda um token AAL1 de operador a cada função e tabela do operador e espera recusa. O papel nunca é dado a si mesmo.

**Dados analíticos.**

- As decisões brutas do mercado são do módulo e moram no `pax`. São coletadas só nos tribunais onde litigam escritórios com o módulo, na produção, a partir de F9: o projeto Free nunca guarda decisões reais. Ficam fora da cópia noturna, porque são públicas e podem ser lidas de novo, e passam a arquivos comprimidos por tribunal e mês no armazenamento quando passarem de um tamanho (decisão D30). As telas leem cubos.
- Os eventos de uso são escritos pelo comando que faz a coisa, com vocabulário fechado e por mês, e dobrados num resumo diário.

**Declarado desde o primeiro dia**, porque mudar depois custa caro:

- as tabelas só de acréscimo para as quais nada aponta são particionadas por mês: `ops.audit_events`, `ops.access_events`, `ops.job_runs` e `analytics.usage_events`. `msg.messages`, `ai.runs` e `msg.notifications` ficam sem partição, com a guarda por apagamento em lotes, porque toda chave primária e todo único de uma tabela particionada precisam conter a chave de partição: as chaves compostas `(id, org_id)` e as estrangeiras que apontam para elas (a aprovação para a execução de IA, a mídia e a nota para a mensagem) teriam de levar o mês. Se a medida mostrar que precisam de partição, a chave primária vira `(id, month)`, as estrangeiras levam `month`, e o mês da mensagem vem do instante do fornecedor, nunca de `now()`, para que o único `(wamid, month)` pegue a reentrega;
- `statement_timeout` de 3 s para as leituras e 8 s para os comandos, e `lock_timeout`, ditos pelo módulo `db` em cada transação (`set local`), porque `set role` não aplica as configurações do papel (o Postgres as aplica só no login); o trabalhador tem as suas no próprio papel de login;
- `lock_timeout` em toda migração;
- `ops.jobs` com as suas configurações de vacuum, porque é a tabela mais quente.

### 4.3 O caminho de uma requisição

1. **O interceptador** (o `proxy.ts` do Next 16, antes chamado middleware) confere a assinatura do token de acesso localmente, contra as chaves públicas do projeto embutidas como configuração (`AUTH_JWKS`, com a de reserva incluída), por `jose` 6.3.1 ou pelo `getClaims` do `@supabase/ssr`. Busca as chaves só quando aparece uma chave desconhecida, com prazo. Lê `aal`, `sub` e `session_id` das mesmas claims. São três resultados que nunca se misturam:
   - válido;
   - inválido ou de chave desconhecida, e a pessoa sai;
   - vencido com uma renovação que não respondeu: uma página diz que a sessão não pôde ser confirmada, com tentar de novo, e nunca manda a pessoa de volta à tela de entrar.

   A renovação só acontece no vencimento, com prazo de 2 s, sem abortar antes do intervalo de reuso do servidor de login. Nenhuma isenção depende de cabeçalho, cookie ou parâmetro que o cliente escolhe. Custo: zero viagens ao banco e zero chamadas ao servidor de login enquanto o token vale.
2. **Uma transação por requisição.** O módulo `db` (`src/infra/db.ts`, o único que fala com o Postgres) abre a transação no pooler em modo transação, diz `set local role authenticated`, as claims verificadas, o `statement_timeout` e o `lock_timeout`, e a primeira instrução é `api.my_viewer()`. O app entra por um papel de login próprio, `NOINHERIT`, sem `BYPASSRLS`, dono de nada, membro só de `authenticated`, de `operator` e do papel do servidor: sem `set local role`, ele não lê nada (medida 13). Ela responde: o vínculo, o escritório (guardado numa configuração da transação, que `private.firm()` lê uma vez por consulta), o papel, a função, os módulos, se é operador, o nível dos livros, o fator devido, os passos devidos, o nome da faixa, a contagem do que espera a pessoa e a visita em curso. Também confere que a sessão ainda existe em `auth.sessions` e não foi banida, de modo que um banimento, uma saída noutro aparelho ou uma pessoa removida são recusados na requisição seguinte. A leitura de `auth.sessions` por uma função de definidor é medida em F0; a volta é uma vida de token de 10 minutos. `my_viewer` responde ok ou erro de forma explícita: um erro é uma página de erro, nunca "uma pessoa sem escritório". Uma requisição que esqueceu as claims lê zero linhas.
3. **A página lê tudo o que precisa** na mesma transação: o topo e as partes rápidas. As partes lentas chegam depois, em transmissão, cada uma com o seu limite e a sua falha.

**Orçamento por tipo de requisição**, segurado por um teste que conta as chamadas de cada carregador contra um `db` que conta:

| Requisição | Viagens ao banco | No ONE [m] |
|---|---|---|
| Interceptador | 0 (1 ao servidor de login só no vencimento) | 1 chamada de rede por requisição, prefetch incluído |
| Página inteira | 1 transação (quem olha e o topo) mais no máximo 1 parte em transmissão; uma tela com mais partes usa a regra de grupos (a soma do tempo sozinho das partes dividida por 300 ms, arredondada para cima) | início 36 a 40, caso 107 a 127 |
| Navegação suave | 1 | contexto 5, página e cerca de 20 do cabeçalho |
| Ação | 1 comando e 1 releitura na mesma resposta, que devolve as marcas que andaram | escrita e a rota inteira de novo, muitas vezes duas vezes |
| Página por token | 1 (`api.link_view(token)`, o token resolvido uma vez, sob o seu próprio limite) | 16 a 19, o token resolvido 16 vezes |
| Cabeçalho | 0 por navegação: a contagem vem com quem olha; a lista é lida quando o painel abre ou a marca `atencao` anda | 20 a 24 por navegação e por minuto |

**Ações e leituras.** Toda mutação é uma ação de servidor feita por `action(schema, handler)`: sessão, escritório, visita (a transação só de leitura recusa sozinha), validação pelo esquema `zod` 4.6.7 declarado uma vez para o formulário, a ação e a coluna, o envelope de resultado e as marcas que andaram. Uma tela usa o gancho `useAction`: pendente, erro, a palavra na resposta, "Feito" no botão, o foco devolvido, nada sob um campo em digitação. Uma leitura nunca é ação de servidor, porque o Next as executa uma de cada vez, junto com as escritas da pessoa. Uma releitura é uma rota GET que chama o mesmo leitor do servidor.

**Cache.**

- As tabelas de referência (tribunais, sistemas, módulos, configurações, companhias, tipos de peça) ficam no processo por 10 a 60 minutos, com a chave `ops.platform_rev`, que `api.my_viewer()` devolve: a escrita do operador e o migrador movem a revisão, e toda instância vê a mudança na requisição seguinte (uma etiqueta limpa no processo não alcançaria as outras instâncias).
- Um cartão pesado (números, linha do tempo, previsão) só guarda números que não dependem de quem olha e só é refeito quando a sua marca andou. O portão (função, nível dos livros, quem decide) e o que se esconde são aplicados depois de ler o cache; onde o conteúdo muda com quem olha, a chave leva a classe: `[escritório, cartão, revisão, classe]`. O cache mora numa tabela do banco (`ops.read_cache`, isenta das marcas, alcançada pela guarda e pelos apagamentos), nunca no cache de dados da Vercel, que nenhum apagamento alcança.
- Fora disso, nenhum dado de escritório fica em cache no servidor web.
- O site público é estático, regenerado por etiqueta.
- No Next 16, `cacheComponents` (a pré-renderização parcial) permite servir a moldura estática da área logada com as partes em transmissão; o uso é conferido em F0.

### 4.4 A vida das telas

- **Como uma tela fica sabendo.** O gatilho da marca avisa (`pg_notify`). O trabalhador, que já escuta o banco, dobra o registro e manda `{assunto, revisão, caso}` ao canal privado `firm:<org_id>` do Realtime (`realtime.send(..., private => true)`), só ids e contadores, nunca dado de cliente. O acesso ao canal é uma política em `realtime.messages` que confere a filiação na entrada. Um socket por navegador: uma aba líder repassa às outras por `BroadcastChannel`. A verdade é a linha da marca. O navegador lê `live.my_marks()` (uma leitura por chave primária, sob RLS, com o escritório tirado da filiação de quem chama, direto ao Supabase, nunca por uma função da Vercel) ao conectar, ao voltar à aba e, com a aba visível, a cada 60 s (uma leitura por minuto); se o socket não abrir, o mesmo gancho pergunta a marca a cada 20 s com a aba visível (três por minuto); com a aba escondida, não pergunta nada, com ou sem socket. Uma pessoa removida continua recebendo números até o token vencer, nunca conteúdo, e a próxima leitura dela é recusada por `my_viewer`.
- **O que uma mudança relê.** Só a parte cujo assunto andou, por uma rota GET que roda o leitor daquela parte, uma por vez por parte e no máximo uma a cada 2 s por assunto. A rota nunca é relida inteira. O fio da conversa busca só as mensagens depois da última. "O OneJur está trabalhando aqui" é desenhado a partir do estado empurrado, sem leitura. O que muda só com o tempo (uma espera que vira atraso) usa `next_change_at` e um temporizador no cliente, limitado a uma releitura a cada 5 minutos. As páginas por token perguntam um número (`live.link_mark(token)`) por tempo limitado depois de um ato e releem só a seção que mudou; a abertura de um link é registrada fora das marcas.
- **Quando uma leitura falha.** O cartão guarda o último desenho e diz desde quando; uma primeira leitura que falha diz isso no próprio cartão, com tentar de novo no lugar; o início nunca depende de uma leitura só. Um número que não pôde ser lido diz que não pôde, nunca mostra um número menor. Na página do cliente cada seção responde o seu próprio ok, e a cabeça nunca diz "tudo feito" sobre uma seção que não foi lida. O texto que se digita mora fora da árvore de dados, por conversa e por painel, e nenhuma releitura o apaga.
- **O trabalhador atrasado.** Sem batida há 2 minutos, a moldura diz que o OneJur está atrasado (a informação vem de `live.my_marks`). O trabalho espera na fila; nada passa a rodar no servidor das telas.

### 4.5 O trabalho de fundo

**Raias**, com a concorrência como dado, a ajustar pela medida:

| Raia | O que leva | Concorrência inicial |
|---|---|---|
| `send` | WhatsApp (API oficial e OpenWA), e-mail, sino, Web Push | 4, uma por contato, ordem por contato |
| `core` | passos do produto que só tocam o banco e enfileiram outros | 8, reserva de 60 s |
| `ai-interactive` | IA que uma pessoa espera (turno da conversa, documento enviado, relato, roteiro, perfil) | 4, teto de 2 por escritório, começa em menos de 1 s |
| `ai-background` | IA devida em minutos (peça, leitura de publicação, categorias, fatos ao cliente) | 3, teto de 1 por escritório |
| `ai-batch` | IA que ninguém espera (leituras semanais, histórico do DJEN, custos de marketing): pelo Message Batches depois do ar; até lá, chamadas comuns | 1 |
| `external` | fornecedores que não são IA nem mensagem, por fonte em `ops.sources` | por fonte; DJEN e Projudi com concorrência 1 |
| `browser` | protocolo na tela do tribunal e conferência do login | 1 contexto, processo e chaves próprios |
| `render` | Chromium (artes, sites, PDFs) e LibreOffice (papel timbrado) | 1 a 2, ligado no primeiro trabalho, desligado depois de 10 min parado |
| `maintenance` | retenção, vencimentos, dobra das marcas, conferentes, uso | 1; espalha as diárias depois de uma parada |
| `copias` | o despejo noturno, a sincronização dos arquivos, o registro dos apagamentos no balde, o ensaio mensal e a leitura das métricas do projeto, só no serviço `copias` | 1 |

**Três tipos de trabalho.**

- **E**, por evento: o comando ou o webhook que cria o trabalho o enfileira na mesma transação, com a chave do assunto. Um conciliador de hora em hora, com uma consulta de conjunto por tipo, refaz a pergunta "o que está devido" e enfileira o que falta, de modo que a fila nunca é a verdade.
- **I**, por instante guardado: o `run_at` é gravado quando o fato é escrito ou muda (o início da audiência, o dia do prazo, o vencimento da conta), e o `tick` sonda os índices parciais de todos os escritórios numa instrução, como rede.
- **P**, periódico: uma linha em `ops.schedules` com a próxima execução. Atrasado quer dizer adiado, nunca perdido. Onde o horário importa para a pessoa (o e-mail da manhã, o aviso do fim do período), o tipo declara uma janela, e o que passou dela é registrado como pulado, nunca enviado fora de hora.

Um tipo de módulo só roda para escritório que tem o módulo, e a agenda de um módulo só fica ligada enquanto algum escritório o tem (dono, 2026-12-05).

**As 105 varreduras do ONE, uma a uma** (`apps/web/src/lib/jobs/registry.ts`; o mapa é o da seção 4.2 do inventário de engenharia, com os nomes de tipo no padrão `<esquema>.<ação>` e a fase que os escreve):

| # | Varredura antiga | Tipo novo | Raia | Gatilho | Fase |
|---:|---|---|---|---|---|
| 1 | agenda-digests | `work.morning_email` | send | P diário às 7h de Brasília por pessoa, janela até 12h | F7 |
| 2 | ai-health | `ai.provider_check` | maintenance | E: a execução recusada pela conta enfileira com `run_at` de 5 min, de novo enquanto fora | F2 |
| 3 | ai-stale-runs | sai | | o prazo da reserva devolve o trabalho; a execução órfã fecha no `fail` | F2 |
| 4 | appeal-papers | `cases.appeal_papers` | render | E: a resposta de justiça gratuita no recurso | F3 |
| 5 | area-script | `core.area_script` | ai-interactive | E: o pedido do roteiro no passo a passo | F1 |
| 6 | backup | `ops.dump` | copias, no VPS | P diário em hora sem uso, uma por vez | F9 |
| 7 | bill-reminders | `fin.bill_reminder` | send | I: `remind_next_at` da conta, no horário dos avisos | F10 |
| 8 | billing-cancellations | `billing.settle_cancellation` | maintenance | I: o fim do período pago | F1 |
| 9 | billing-maintenance | `billing.expire_checkout` | maintenance | I: início do checkout mais 24 h; as reservas presas deixam de existir | F1 |
| 10 | billing-term-end | `billing.term_notice` | send | I: fim do período menos 15 dias, com janela | F1 |
| 11 | case-advance | `cases.advance`, `docs.papers_issue` | core; render | E: todo comando que muda um fato do caso (chave o caso, `run_at` mais 1 s para juntar); I: `next_change_at`; E: o papel que o avanço deixou devido (a procuração, o contrato, as declarações), emitido no papel timbrado | F3 |
| 12 | case-documents | `docs.check_document` | ai-interactive; nova tentativa em ai-background | E: o fim do envio | F3 |
| 13 | case-drafts | `lawsuits.piece_write`, `lawsuits.piece_check`, `lawsuits.piece_revise`, `lawsuits.piece_issue` | ai-background; core; ai-background; render | E: o pedido da peça; a conferência e a aprovação pelo OneJur enfileiradas pelo fim da escrita; a devolução do advogado com nota (chave a peça e o pedido); a peça aprovada, emitida no papel do escritório | F5 |
| 14 | case-forecasts | `pax.forecast_refresh` | maintenance | E: ação distribuída ou cubo novo; P diário de conferência; só módulo | F13 |
| 15 | case-interviews | `cases.interview_step` | send | E: o caso que pede a entrevista; I: o lembrete | F3 |
| 16 | case-statements | `cases.account_transcribe`, `cases.account_order`, `cases.account_ask` | ai-interactive; send | E: o áudio ou o texto do relato | F3 |
| 17 | chat-data-checks | `msg.data_check` | send | E: o aceite que deixou a conferência devida | F4 |
| 18 | chat-questions | `msg.question` | send | E: a pergunta devida ao cliente | F4 |
| 19 | chatwoot-mirror | sai | | o Chatwoot não volta | |
| 20 | chatwoot-upkeep | sai | | idem | |
| 21 | client-money | `fin.split_release`, `fin.issue_client_paper` | core; render | E: o alvará registrado como recebido, o repasse | F10 |
| 22 | client-notices | `msg.client_notice` | send | I: o próximo aviso de cada caso (audiência menos 30, 7, 1 e 0 dias; andamento a cada 15 dias); E: audiência mudou, ação protocolada, pagamento triado | F4 |
| 23 | content-pautas | `mkt.content_write` | ai-background (pedido de pessoa) ou ai-batch (a semana) | E: o plano, a mudança pedida, a arte que não coube | F12 |
| 24 | content-plan | `mkt.content_plan`, `mkt.art_ask`, `mkt.art_timeout` | core | P semanal por escritório com Conteúdo; I: a arte pedida 5 dias antes; I: o pedido mais 48 h | F12 |
| 25 | content-readings | `mkt.topics_read` | ai-batch | P semanal por área, junto com o Site | F12 |
| 26 | conversation-turns | `msg.turn` | ai-interactive | E: a mensagem recebida (chave a conversa, `run_at` mais 5,5 s para juntar, sem dormir numa função); uma chamada por turno com a instrução unida, e, sem a U7, as antigas adaptadas até a avaliação de F9 (4.7) | F4 |
| 27 | court-tracking | `lawsuits.read_course` | external (Projudi com concorrência 1 e janela das 22h às 6h; agregador) | I: a próxima leitura de cada ação; E: o pedido da pessoa | F6 |
| 28 | deadline-counts | `lawsuits.deadline_count` | core | E: o prazo escrito, a ação mudou, o calendário mudou | F6 |
| 29 | djen-capture | `lawsuits.djen_capture` | external (djen, concorrência 1) | P diário por inscrição na OAB; E: inscrição nova, "Ler o DJEN agora" | F6 |
| 30 | djen-cases | `pax.djen_open` | external (djen) | E: número visto no DJEN sem caso; só módulo | F13 |
| 31 | djen-history | `lawsuits.djen_history` | external (djen); a leitura em ai-batch | E: ação anterior ao OneJur, importação em curso, pedido do advogado | F6 |
| 32 | djen-watch | `lawsuits.djen_probe` | external (djen) | P de hora em hora | F6 |
| 33 | document-reuse | `cases.reuse_documents` | core | E: caso novo de cliente que volta, parte que entra | F3 |
| 34 | files-copy | sai; entra `ops.files_sync` | copias | P noturno, fora do fornecedor, levando os apagamentos | F9 |
| 35 | files-upkeep | `docs.expire_reservation` | maintenance | I: o prazo da reserva do envio | F0 |
| 36 | filing-access | `filing.access_ask` | send | E: pacote pronto num sistema que o advogado nunca configurou | F6 |
| 37 | filing-lookup-asks | `filing.lookup_ask` | send | I: um dia depois de um protocolo que pode estar no tribunal | F6 |
| 38 | filing-packages | `filing.build_package` | render | E: o pacote pedido pela pessoa ou pelo avanço do caso | F6 |
| 39 | filing-submissions | `filing.submit_channel` | external (canal do tribunal, tribunal de teste) | E: o pacote pronto e assinado onde há canal; nunca reservado de novo em `unknown` | F6 |
| 40 | filing-waits | `filing.wait_reminder` | send | I: os dias de espera do pacote pronto, em dia útil das 8h às 19h | F6 |
| 41 | finance-categorize | `fin.categorize_lines` | ai-background | E: as linhas que sobraram da decisão do extrato | F10 |
| 42 | finance-closing | `fin.close_months` | maintenance | P mensal, dia 25 às 9h | F10 |
| 43 | finance-documents | `docs.take_back_upload` (finalidade livros) | maintenance | I: a reserva mais 24 h | F10 |
| 44 | finance-receipts | `fin.issue_client_paper` | render | E: o pagamento gravado quando o recibo é do OneJur, ou "Emitir o recibo" | F10 |
| 45 | finance-retention | `ops.retention` (classe dos livros) | maintenance | P diário | F10 |
| 46 | finance-series | `fin.series` | maintenance | P diário | F10 |
| 47 | firm-personality | `core.personality` | ai-interactive | E: o pedido no passo a passo | F1 |
| 48 | flight-alerts | `pax.alert_send` | send | E: o alerta gravado; parado até a liberação do operador; só módulo | F13 |
| 49 | flight-checks | `pax.leg_check`, agrupado em `pax.vra_month` | external (anac, um mês por vez) | E: trecho gravado ou mudado; mês não publicado, mais 24 h | F13 |
| 50 | flight-watch | `pax.trip_watch` | external (flightaware, tetos diários) | I: o início da janela, depois a cada 20 min dentro dela; só módulo e com o direito `monitor_voo` | F13 |
| 51 | funnel | `mkt.funnel_follow` | core | E: cada evento da conversa; a etapa vem da resposta do turno | F12 |
| 52 | hearing-briefs | `lawsuits.hearing_brief` | ai-background, depois send | I: dois dias úteis antes da audiência | F6 |
| 53 | hearing-calendar | `lawsuits.calendar_sync` | external (google-calendar) | E: audiência gravada, mudada ou retirada; agenda reconectada | F6 |
| 54 | hearing-results | `lawsuits.hearing_ask_result` | send | I: o fim previsto da audiência | F6 |
| 55 | hiring-documents | `docs.take_back_upload` (finalidade seleção) | maintenance | I: a reserva mais 24 h | F11 |
| 56 | import-sweep | `ops.import_expire` | maintenance | I: o prazo do lote | F3 |
| 57 | intermediate-pieces | `lawsuits.piece_request` | core | E: a leitura da publicação ou o passo da condenação que pede a próxima peça | F6 |
| 58 | lawsuit-amounts | `lawsuits.amount_due`, `ref.indices_fetch` | external (bcb); maintenance | P diário; E: depósito, trânsito ou alvará novo | F6 |
| 59 | lawsuit-outcomes | `lawsuits.outcome_read`, `cases.close_by_platform` | core | E: movimento, publicação triada ou fato gravado | F6 |
| 60 | lead-followups | `mkt.followup_send`, `mkt.followup_settle` | send (o texto pela raia de IA) | I: o próximo passo e o prazo de perder, guardados no cartão | F12 |
| 61 | maintenance | `analytics.usage_rollup` | maintenance | P diário | F1 |
| 62 | market-reading | `pax.market_day`, `pax.cubes_refresh` | external (djen, a mesma fila); maintenance | P noturno, incremental, na produção a partir de F9; só tribunais com escritórios do módulo | F13 |
| 63 | marketing-cost-channels | `mkt.cost_channel_propose` | ai-batch | E: conta ou lançamento na categoria Marketing; conferente diário | F12 |
| 64 | meeting-reminders | `msg.meeting_reminder` | send | I: a véspera da reunião, no horário dos avisos | F4 |
| 65 | newsletter | sai se o dono aceitar a D13 | | | |
| 66 | package-signatures | `filing.sign_package` | external (psc) | E: pacote montado num sistema que aceita assinado; autorização nova | F6 |
| 67 | passenger-welcome | `pax.welcome_send` | send | E: o acordo ou o cadastro do escritório; parado até a liberação | F13 |
| 68 | pax-readings | `pax.document_read` | ai-interactive, teto por parceria | E: o fim do envio do documento | F13 |
| 69 | pax-retention | `pax.traveler_forget`, `ops.storage_remove`, `pax.draft_forget` | maintenance | I: a última viagem mais 30 ou 180 dias; o rascunho de cadastro da agência nunca confirmado, mais as horas da configuração (24 por padrão) | F13 |
| 70 | pax-unagreed-departures | `pax.unagreed_notice` | send (sino) | I: a partida menos 7 dias | F13 |
| 71 | payroll-documents | `docs.take_back_upload` (finalidade folha) | maintenance | I: a reserva mais 24 h | F11 |
| 72 | piece-facts | `lawsuits.piece_facts_write`, `lawsuits.piece_facts_tell`, `lawsuits.piece_facts_remind` | ai-background; send; send | E: o fim da conferência da peça; I: o lembrete 24 h depois do aviso (`piece_facts_remind`) | F5 |
| 73 | piece-filings | `filing.submit_piece` | external (canal do tribunal) | E: o advogado decidiu protocolar | F6 |
| 74 | pop-case-openings | `work.pop_on_case_open` | core | E: o caso aberto | F11 |
| 75 | publication-acks | `lawsuits.ack_notice` | send | E: a publicação triada; I: de novo uma vez por dia, até a ciência | F6 |
| 76 | publication-actions | fundida em `lawsuits.publication_read` | ai-background | E: a publicação capturada (uma leitura: categoria, certeza, prazo ou audiência, ação; sem a U7, as leituras antigas adaptadas ao tipo novo até a avaliação de F9, 4.7) | F6 |
| 77 | publication-reading | fundida em `lawsuits.publication_read` | | | F6 |
| 78 | publication-triage | fundida em `lawsuits.publication_read`; ai-batch para o histórico e o primeiro mês de um escritório | | | F6 |
| 79 | purge-leads | `ops.retention` (classe `pub.leads`) | maintenance | I: a inscrição mais 7 dias, só se houver lista | F8 |
| 80 | radar-court-numbers | parte de `pax.cubes_refresh` | maintenance | P noturno; só módulo | F13 |
| 81 | radar-sources | `ref.radar_read` | external (cna, ibge) | I: a próxima leitura de cada fonte | F12 |
| 82 | referral-asks | `mkt.referral_ask` | send | E: o cliente confirmou que o dinheiro chegou | F12 |
| 83 | resume-readings | `work.resume_read` | ai-background | E: a candidatura, o currículo vindo da conversa | F11 |
| 84 | session-limits | `lawsuits.session_limit` | core | E: a sessão lida, gravada ou mudada | F6 |
| 85 | signature-links | `msg.signature_link` | send | E: o envelope pronto para o cliente assinar no chat | F4 |
| 86 | signatures | `docs.signature_open`, `docs.signature_poll`, `docs.signature_cancel`, `docs.signature_sync` | external (zapsign, d4sign) | E: envelope reservado, cancelamento, webhook; I: a próxima consulta (ZapSign a cada 6 h, D4Sign diária) | F3 |
| 87 | site-articles | `site.article_write` | ai-background | E: o artigo pedido, a devolução do advogado | F12 |
| 88 | site-builds | `site.build` | render | E: "Publicar" | F12 |
| 89 | site-diagnoses | `site.diagnose` | external (pagespeed e o leitor protegido) | E: o pedido; P semanal por site publicado | F12 |
| 90 | site-disk | `site.sync_disk` | maintenance, no servidor que tem a pasta da borda | E: o fim do build, "Tirar do ar" | F12 |
| 91 | site-domains | `site.domain_check` | external (dns) | E: o domínio dado; I: a cada 10 min enquanto espera, depois diário | F12 |
| 92 | site-members | `site.member_ask` | send (sino) | E: "Montar o site", advogado novo | F12 |
| 93 | site-pages | `site.page_write` | ai-background | E: "Montar o site", a reescrita, os fatos do escritório mudaram | F12 |
| 94 | site-topics | fundida em `mkt.topics_read` | ai-batch | P semanal | F12 |
| 95 | team-documents | `docs.take_back_upload` (finalidade equipe) | maintenance | I: a reserva mais 24 h | F11 |
| 96 | team-exits | `work.end_access` | core | I: o início do dia da saída | F11 |
| 97 | template-imports | `docs.model_import_transcribe`, `docs.model_import_mark`, `docs.model_import_save`, `docs.model_import_expire` | ai-background; ai-interactive; core; maintenance | E: o documento enviado; E: as respostas do escritório que deixam o modelo pronto para salvar (`model_import_save`, sem IA); I: 7 dias | F5 |
| 98 | trip-day | `pax.trip_day_message` | send | I: a partida menos 2 h e o pouso mais 30 min; só módulo | F13 |
| 99 | usage-meter | `billing.usage_day` | maintenance | P diário, uma consulta de conjunto | F1 |
| 100 | vault-upkeep | `core.connection_expire`, `custody.rekey` | maintenance | I: a validade de cada conexão; E: uma versão nova de `VAULT_KEYS` | F1 |
| 101 | weekly-digests | `work.weekly_digest` | send | P segunda de manhã por pessoa, com janela | F11 |
| 102 | whatsapp-media | `msg.fetch_media` | external (meta, openwa) | E: a entrega com mídia; depois enfileira o turno | F4 |
| 103 | whatsapp-outbox | `msg.send` | send, ordem por contato | E: a linha gravada na saída | F4 |
| 104 | whatsapp-profile | `msg.sync_profile` | external (meta) | E: o número ligado, a marca ou os dados mudaram; conferente diário | F4 |
| 105 | whatsapp-scheduled | `msg.send_scheduled` | send | I: a hora do "Enviar depois" | F4 |

As 105 viram 117 tipos no mapa acima. O inventário de engenharia contava cerca de 110 (cerca de 60 por evento, 26 por instante guardado e 19 periódicos), sem os seis que as fases nomeavam dentro de uma varredura antiga e o mapa não trazia: `docs.papers_issue`, `lawsuits.piece_revise`, `lawsuits.piece_issue`, `lawsuits.piece_facts_remind`, `docs.model_import_save` e `pax.draft_forget`. Com os tipos novos abaixo (42 além dos do mapa, dois deles só depois do ar) e os 4 dos três laços do VPS, o OneJur tem cerca de 163 tipos: cerca de 106 com gatilho de evento, que pedem um conciliador cada, 29 por instante guardado e 28 periódicos. O índice gerado, a regra "todo tipo de evento tem conciliador" e a conta do dia ocioso partem dessa contagem. Saem três (as duas do Chatwoot e a cópia dos arquivos no mesmo projeto), `ai-stale-runs` vira regra da fila e a newsletter depende do dono. Das 52 funções `claim_*`, 27 faziam limpeza escondida dentro da reserva: na fila nova a limpeza é um tipo de manutenção próprio ou uma regra da fila. Cinco reservas marcavam feito sem prazo: na fila nova toda reserva tem prazo.

**Os três laços do VPS.** O `conversor` (195.186 perguntas para 1 papel timbrado [m]) vira `core.letterhead_convert` na raia render (E: o Word do timbrado enviado; F1). As `artes` viram `mkt.art_draw` na raia render (E: a arte pedida; F12). O `navegador` (118.335 e 118.330 perguntas para 6 lotes [m]) vira `filing.browser_batch` e `filing.login_check` na raia browser (E: o advogado deu o login, aprovou o lote; F6). Nenhum pergunta: o banco os acorda.

**O trabalho logo depois da resposta.** As cerca de 60 chamadas de `soon()` em cerca de 50 arquivos viram um `worker.enqueue` dentro da transação do comando, com `run_at` agora, e o trabalhador começa em menos de um segundo. O `after()` direto do webhook de cobrança vira a caixa de entrada `billing.webhook_inbox` com `billing.event`; o do e-mail de boas-vindas vira `core.welcome`. `sweepWhileUsed` sai. Onde a pessoa vê o texto sendo escrito (um rascunho curto, o resumo da noite), a resposta sai em transmissão pela própria requisição: é a única exceção da regra 6 nova (E5), passa pelo mesmo executor, reserva a cota e o teto do escritório antes de começar e fica registrada como uma execução. O que leva minutos nunca mais vive dentro de uma requisição. Sem a rodada enquanto o produto é usado, um trabalhador parado deixa na fila a resposta ao cliente no WhatsApp, a conferência de documentos e os avisos até ele voltar; o alerta sai em até 15 minutos (a batida, abaixo).

**Tipos novos, sem varredura antiga:** `ops.fold_marks`, `ops.reconcile` (um por tipo de evento), `ops.attention_reconcile`, `cases.state`, `cases.reconcile`, `ops.work_rollup`, `ops.retention` (um por classe de `ops.retention_policies`), `ops.partitions`, `ops.restore_drill`, `ops.health_probe`, `ops.alert_email`, `ops.email_send`, `core.welcome`, `core.invite_send`, `core.end_sessions`, `core.delete_files`, `core.support_request`, `core.setup_reconcile`, `billing.event`, `msg.templates_sync`, `msg.push`, `msg.staff_notice`, `msg.suggest`, `msg.attendant_test`, `ai.output_retention`, `fin.decide_lines`, `fin.fees_on_contract`, `fin.success_fee`, `fin.act_fee`, `fin.release_received`, `fin.accountant_package`, `fin.reconcile`, `filing.lookup_djen` (F6), `ops.metrics_read` e `ops.erasure_log` (na raia `copias`, F9); e, depois do ar, `ai.batch_submit` e `ai.batch_collect`. Mais seis que as fases nomeavam e o mapa não trazia, com raia, gatilho e fase: `filing.batch_notice` (send; E: a parada de um lote do navegador, quando o tribunal pede o código, o primeiro protocolo de um sistema espera o advogado ou o lote para; F6); `pub.contact_notice` (send; E: o contato gravado pelo site, avisado ao operador; F8); `work.task_from_conversation` (ai-interactive; E: "Criar tarefa" numa conversa; F11); `pax.case_weather` (external, REDEMET; E e I: o trecho do problema conhecido, com `run_at` 3 horas depois do horário do voo; F13); `pax.case_triage` (core; E: o clima lido, a causa alegada ou a resposta da entrevista que mudam a triagem do Tema 1.417; F13); `pax.leg_lookup` (external, FlightAware; E: o pedido de uma pessoa, ou o trecho recente ou no exterior que o VRA não cobre; F13).

**Reservar, depois enviar, uma vez.**

- Um segundo enfileiramento do mesmo tipo e assunto não faz nada enquanto o primeiro espera; com o assunto rodando, ele vira um novo na fila, que roda depois do primeiro (4.2, a fila).
- `locked_until` é a única regra de reserva velha, sempre maior que a chamada mais longa ao fornecedor.
- As tentativas e as esperas são colunas, com os passos como dado.
- Um protocolo `unknown` nunca é reservado de novo: `sending` é marcado antes do aperto.
- Uma mensagem pode não sair, nunca sai duas vezes: `sending` esquecido vira `unconfirmed`, nunca reenvio.
- Os envios a fornecedor mantêm "começa sob a pessoa, registra pelo servidor" e a sua linha de saída.

**O trabalhador no VPS.** Quatro contêineres do mesmo commit, empacotados por esbuild 0.28.2 a partir de `apps/web/worker/`, com imagens fixadas na versão do app e Node 24. Cada serviço recebe só os segredos de que precisa, num arquivo só dele. Um trabalhador só por banco: cada processo toma, ao subir, uma trava consultiva do Postgres, que vale por banco, com a chave do tipo de processo, e um segundo processo igual no mesmo banco não sobe e diz por quê (3.1).

- `worker`: as raias send, core, ai-interactive, ai-background, ai-batch, external e maintenance. Tem `VAULT_KEYS` (os tokens de fornecedor e a custódia 1, que `filing.sign_package` abre), nunca uma chave privada da custódia 2.
- `navegador`: a raia browser. Só ele tem as chaves privadas que abrem um login de tribunal (`COURT_LOGIN_KEYS`, com versão). O app sela o login do advogado e o código do lote com a chave pública (`COURT_LOGIN_PUBLIC_KEYS`, por troca de chaves X25519 e AES-256-GCM): o cofre de `VAULT_KEYS` é simétrico, e quem sela com ele também abre. Uma chave privada retirada encerra os logins que ela abria, sem regravar; `custody.rekey` nunca toca a custódia 2. O Chromium do Playwright abre por lote, sem disfarce, sem resolver captcha, sem proxy.
- `render`: a imagem do Playwright com LibreOffice e fontes métricas, construída no passo de preparação do usuário a partir de um Dockerfile fixado, conferido por hash (o `receber.sh` nunca constrói imagem), ou o LibreOffice continua no Gotenberg fixado. Não recebe `VAULT_KEYS`, chave de fornecedor nem credencial do Storage: no início de cada trabalho, recebe do `worker` URLs assinadas de leitura e de envio, válidas por minutos. Abre a ferramenta por trabalho e fecha depois de 10 minutos parada, porque o desenhista de artes do ONE desenhava com pouca memória no VPS (lição da frente de deploy e testes).
- `copias`: a raia `copias`, com o `pg_dump` pelo login `postgres` (um papel próprio não recebe uso do esquema `auth` no Supabase), a sincronização dos arquivos pela chave S3 do Storage e a leitura das métricas do projeto pela chave secreta. O `copias.env` é só dele, sem IA e sem cofre, com a chave privada do ensaio; o resultado vai para `ops.backup_runs` e `ops.alerts`. Assim a senha do `postgres` e a chave secreta nunca ficam ao lado das tarefas de IA (medida 4).
- A memória de cada ambiente fica em `budgets.json`, e o `infra/compose.yml` de cada um dá `mem_limit` a cada serviço [e]:
  - produção: `worker` 768 MB, `navegador` 2 GB mais 1 GB de `shm`, `render` 2 GB (ligado no primeiro trabalho), `copias` 1 GB e o OpenWA 512 MB por número (300 a 500 MB pela regra do kit, nunca medido; a medida 16 da seção 13.1, em F4): 6,75 GB mais 0,5 GB por número, 7,25 GB com um número;
  - homologação: `worker` 512 MB; `navegador` (1 GB mais 512 MB de `shm`) e `render` (1 GB) menores, ligados só nas jornadas, nas caminhadas e na carga; um número de teste no OpenWA (512 MB) só nas caminhadas;
  - desenvolvimento: `worker` 512 MB, com o mesmo `navegador` e o mesmo `render` menores, sob demanda.
  O `navegador` e o `render` da homologação e do desenvolvimento rodam um por vez entre os dois ambientes, por uma trava no próprio servidor, e ficam desligados fora das caminhadas; juntos, os dois ambientes pedem cerca de 3 GB (os dois `worker`, a vaga da trava, de 1,5 GB, e o número de teste). Durante a construção só o desenvolvimento roda ali, com cerca de 2 GB. Depois de F9, a produção com os outros dois soma cerca de 10 GB com um número no OpenWA, perto dos cerca de 10 GB livres medidos no VPS e acima de qualquer parte que deixe folga ao Orkestree. O `receber.sh` confere, antes de trocar, a soma dos limites de todos os ambientes instalados contra a parte combinada com o Orkestree. Se a produção com os outros dois não couber, a D48 vem antes de F9: a produção vai para um servidor próprio, e o VPS dividido fica com a homologação e o desenvolvimento.

Funcionamento:

- **O despertar.** Cada processo segura uma conexão de sessão só para `LISTEN`: o pooler em modo sessão (porta 5432, IPv4) ou a conexão direta, se o contêiner tiver IPv6 numa rede própria do compose, sem mexer no daemon do servidor dividido (medida de F0). O pool de trabalho vai pelo modo transação (6543); só o `LISTEN` usa o modo sessão, e cada conexão de sessão conta contra as 15 vagas do pooler por usuário, banco e modo, junto com o `pg_dump` e as migrações. O processo dorme até um `NOTIFY`, até o próximo `run_at` ou até 60 s, o que vier primeiro.
- **A reserva** respeita a concorrência da raia e da fonte, o teto por escritório, a cota de IA, a pausa por provedor e o módulo. Devolve o trabalho, o assunto e a versão das instruções numa viagem. `worker.finish` registra, precifica, aplica e enfileira o passo seguinte numa transação.
- **O `tick`**, uma instrução por minuto: transforma as agendas vencidas em trabalhos, sonda os índices dos instantes guardados, devolve as reservas vencidas e dobra as marcas se ninguém dobrou.
- **Prazos e falhas:** toda chamada externa com `AbortSignal` e um prazo menor que a reserva; um disjuntor por fonte; um disjuntor do banco, que espera mais a cada falha, avisa e não martela (o contrário do que a rodada enquanto se usava fez na parada de 2026-12-08); as diárias saem espalhadas depois de uma parada.
- **A batida** vai junto com o `tick`: uma instrução por minuto grava a do `worker` e a dos outros processos vivos, cada um visto pela sua sessão de `LISTEN` em `pg_stat_activity`, pelo `application_name` (a conferir na medida 3; se o pooler não o mostrar, cada processo bate uma vez por minuto, e o dia ocioso soma 1.440 instruções por processo). O alerta sai depois de 15 minutos, de dois lugares, para nenhum relatar a própria morte: o próprio trabalhador (fila funda por raia, trabalhos mortos, agenda atrasada, e o swap e a espera no pool, que o `copias` lê das métricas do projeto) e a vigia agendada da Vercel a cada 10 minutos (a batida velha, o banco que não responde). Um e-mail ao operador pelo Resend, no máximo um por condição por hora.
- **As falhas do app na Vercel.** O `onRequestError` do `instrumentation.ts` do Next 16 conta as falhas por rota e por ação de servidor, sem dado pessoal (a rota ou a ação, o código do erro, o instante), numa linha de `ops.alerts` por rota ou ação e janela de 15 minutos, escrita pelo papel do servidor numa transação própria; o trabalhador olha a taxa a cada `tick` e, passado o limite de `ref.settings`, manda o alerta ao operador pelo mesmo e-mail. Uma ação ou uma rota que responde 5xx deixa de aparecer só para a pessoa que agiu; com o banco fora, quem avisa é a vigia da Vercel.
- **A entrega:** a chave de entrega roda só o `receber.sh` versionado, que aceita só o pacote do app: os bundles do esbuild e um manifesto com o hash de cada arquivo e o do `infra/compose.yml` com que o commit foi conferido. Ele recusa qualquer compose, Dockerfile ou volume no pacote, e recusa trocar se o compose instalado não for o do manifesto, pedindo o passo de preparação; o `infra/compose.yml` e os Dockerfiles chegam ao VPS só por esse passo, que o usuário roda conferindo o hash, com o Docker sem root para o usuário do OneJur como recomendação, para que nenhuma chave de entrega (`VPS_DEPLOY_KEY`, `VPS_DEV_DEPLOY_KEY`) valha root no servidor dividido. Cada versão é carregada com as chaves do servidor antes de trocar; três versões ficam guardadas; só troca o serviço cujo pacote mudou; a troca espera o trabalho em curso, nunca no meio de um lote do navegador.
- **Um dia ocioso** [e]: o `tick` com a batida, 1.440 instruções; os conciliadores, uma consulta de conjunto por tipo de evento de hora em hora (cerca de 106 tipos, contados acima; os de um módulo só enquanto algum escritório o tem), cerca de 2.550; o conferente da atenção, um predicado de conjunto por tipo de hora em hora (cerca de 75), 1.800; as agendas, cerca de 200; e as dobras só quando há marca. São cerca de 6 mil instruções em poucas conexões e nenhum pedido HTTP, qualquer que seja o número de escritórios, contra cerca de 70 mil pedidos no ONE; o número vai para `budgets.json`. A volta da medida 3, se o `LISTEN` falhar, tem orçamento próprio ali (uma pergunta a cada 2 s são 43.200 instruções por processo). Memória ociosa de 0,3 a 0,5 GB para os processos ligados, contra 712 MB em uso no ONE [m].

### 4.6 As telas

- **Três layouts raiz**, sem `app/layout` no topo:
  - `app/(site)/[locale]/`: o site público, estático, sem tema de cliente, sem provedor de toast ou menu, sem catálogo no HTML;
  - `app/(link)/`: as telas de entrada (entrar, criar conta, senha, segundo fator, completar o perfil) e as páginas por token (`/c/[token]`, `/assinar/[token]`, `/convite/[token]`, `/acordo/[token]`, `/parceria/[token]`, `/vaga/[token]`, `/verificar`, `/t/[token]`), leves, sem `supabase-js` no navegador fora do entrar;
  - `app/(app)/`: a área logada com a casca.
  Cruzar de um layout raiz para outro é uma carga inteira da página (fato do Next), o que já acontece no entrar. Nenhuma fronteira de carregamento fica acima de uma página pública, para que uma página que falta responda 404 de verdade e uma que mudou responda redirecionamento de verdade.
- **Servidor por padrão.** Componentes de servidor; ilhas de cliente só para formulários, painéis, o campo da conversa, editores, a ilha viva e os gráficos que mexem. Os painéis, os diálogos e o painel de uma aba carregam ao aparecer pela primeira vez, e uma aba guarda o seu estado depois de montada (a forma vai ao canvas da decisão D2).
- **Os componentes do projeto**, cerca de 35, em `src/ui/`, sobre Tailwind 4.3.5 e os tokens de `packages/design-tokens` (os valores de hoje, sem mudança: regra 9), com primitivas MIT (Base UI 1.9.0, Radix) por baixo. Os nomes que as regras e as skills já usam ficam:
  - `EmptyState`, `PageHeader`, `CardTitle`, `SectionTitle`, `InfoHint` (a dica de até 200 caracteres atrás do "i"), `SetupWizard`, `OnboardingChecklist`, `CollapsibleCard`;
  - `Board`, `SidePanel`, `NumberCard`, `StateLine`, `AreaSelect`, `TallyTile`, `RatioGauge`, `MetricBars`, `ChronologyTimeline`, `AttentionList`, `UnsavedGuard`;
  - `FunnelChart` (desenho próprio: o do MUI é pago), `BrazilMap` (SVG no servidor), `DataTable` (tabela no servidor com ordenar, filtrar e paginar no endereço, e `@tanstack/react-table` 9.3.1 onde a tabela mexe), `LiveLine` (o "conferido às" e o "não foi possível conferir desde");
  - por baixo: `Button`, `IconButton`, `Field`, `Select`, `Combobox`, `DatePicker` (calendário próprio sobre o popover da primitiva), `Dialog`, `Menu`, `Tooltip`, `Tabs`, `Badge`, `Chip`, `Avatar`, `Alert`, `Notice`, `Skeleton`, `Logo`.
  Um componente que só um pacote pago teria é desenhado no código do projeto (regra 16). Em lugar nenhum fora do console do operador entra MUI; no console, a grade MIT do MUI X só se uma tela precisar do que a tabela do servidor não faz, e o peso fica nas rotas do console.
- **Elementos visuais** onde eles deixam uma tela intuitiva: o Funil desenhado como funil, o mapa, os medidores, a linha do tempo. A paleta, o logo e os tipos não mudam sem o dono pedir; uma mudança visual entre telas passa por canvas antes de ser construída.
- **Textos:**
  - um catálogo por domínio (`src/domains/<nome>/messages.pt-BR.json`), juntado na construção e resolvido no servidor; uma ilha recebe só o seu espaço de nomes, dezenas de chaves; nenhum documento HTML carrega o catálogo (hoje são cerca de 250 kB em gzip por documento [m]);
  - só pt-BR, com `LOCALES` como lista de um;
  - o teste das regras de texto (sem travessão, sem exclamação, sem emoji, sem as palavras proibidas), o teste da dica de 200 caracteres, a conferência das chaves que sobram ou faltam e o teste do nome.
- **Ícones:** Phosphor importado pelo nome onde é desenhado, no servidor; um registro só para os cerca de 42 nomes que são dado (o menu). Saem os 686 arquivos de ícone sem uso [m].
- **Orçamentos de JavaScript na primeira carga, em gzip**, conferidos na CI como catraca (falha a rota que cresce mais de 5 kB) por um script do repositório: num build de produção servido por `next start`, o Playwright lê os bytes de script transferidos por rota na primeira visita, porque o Next 16 tirou do `next build` as colunas de tamanho. Os números ficam em `budgets.json`; o analisador do Next 16.1 (`next experimental-analyze`) serve para achar a causa de um aumento:
  - página pública 115 kB, com 20 kB de HTML e 15 kB de CSS (hoje 121 a 257 kB [m]);
  - página por token 150 kB (hoje a do cliente tem 469 kB [m]);
  - casca da área logada 170 kB;
  - uma tela comum: a casca mais 30 a 60 kB;
  - o caso e o atendimento: a casca mais 120 kB (hoje 758 e 689 kB [m]).
- **Enquanto carrega:** os primeiros bytes levam a moldura (menu, cabeçalho, título) e um esqueleto por cartão no formato do cartão; sem camada branca e sem portão de montagem; a lista do que espera chega primeiro.
- **Quando uma parte falha:** aquele cartão diz que não pôde ser lido e oferece tentar de novo; os outros ficam. O que foi salvo é dito onde a pessoa agiu, no momento em que a escrita responde.
- **Sem rastreador** na área logada e nas páginas por token. O site mede por atributos declarados e só com consentimento, se o dono quiser (decisão D13).

### 4.7 A camada de IA

Fica como foi feito: tarefas e versões de instruções como dado imutável, o executor sobre uma interface de registro, a entrada guardada só como hash, o mascaramento, a pausa por provedor, a autonomia por escritório, as regras como código depois do modelo. O provedor principal é a Anthropic, pelo `@anthropic-ai/sdk` 1.18.0; o Gemini fica só se a transcrição de áudio ficar nele (decisão D26); os provedores OpenAI e OpenRouter não voltam, porque nenhuma versão os nomeia.

- **Raias.** Cada tarefa declara a raia permitida: interativa (uma pessoa espera; respostas curtas em transmissão pela requisição, a exceção da regra 6 nova, com a cota reservada antes e a parte estruturada como uma cauda curta), de fundo (devida em minutos, no trabalhador) e de lote (ninguém espera; Message Batches pela metade do preço, ligado pelo `custom_id` igual ao id do trabalho, depois do ar).
- **Idempotência pelo conteúdo.** A chave é `(escritório, tarefa, versão, hash da entrada)`, com índice. Uma execução bem-sucedida com essa chave é a resposta antes de qualquer chamada, então uma nova reserva não paga duas vezes. Reaproveitar entre escritórios a leitura de um texto público idêntico fica desligado (decisão D29).
- **Uma chamada por conteúdo.** `read-document` responde tipo, conferência e campos; a leitura de uma publicação responde categoria, certeza, prazo ou audiência, ação e resumo; um turno da conversa responde caminho, resposta, intenção de reunião e etapa do funil. No ONE eram duas leituras por documento, três por publicação e até três tarefas por mensagem [m]. As instruções unidas entram como versões novas. O texto geral (`module_key` nulo) é publicado pelo operador e vale para todo escritório, como no ONE desde 0359 e 0367; nas 14 tarefas que o módulo versiona entra também o texto do módulo, que só chega aos casos dele por uma versão publicada do módulo. Cada uma roda em sombra contra o seu conjunto de avaliação antes de valer. Sem a chave da U7, as instruções unidas são escritas e testadas no dublê, mas F3, F4 e F6 publicam as instruções antigas (duas ou três chamadas), adaptadas aos tipos novos, como versões que os tipos novos aceitam, e a versão unida espera o passo de F9 dito em "O modelo de cada tarefa", abaixo.
- **Pedidos feitos para o cache.** As instruções e o esquema vão como prefixo marcado (`cache_control`); o conteúdo estável vai antes do variável (o perfil do escritório, a biblioteca e o modelo antes dos fatos e das mensagens); a troca do robô de tela só acrescenta. Os tokens de leitura e escrita de cache são registrados e precificados no razão. Um prefixo partilhado entre escritórios é só o da plataforma, nunca dado de um escritório.
- **Contas.** Duas viagens por execução: a reserva devolve trabalho, conteúdo e o id da versão (as versões imutáveis ficam na memória do trabalhador), e um fim registra, precifica, aplica e enfileira o passo seguinte. No ONE eram 4 a 6 viagens e 3 linhas [m].
- **Teto por faixa.** Uma cota mensal por faixa como dado, conferida na reserva: aviso aos 80%; o que acontece no limite é configuração da faixa em `billing.plans`, com a recomendação da D7 como padrão até a resposta (o que ninguém espera aguarda e o que uma pessoa espera passa a uma pessoa, dito assim na tela); a parte usada aparece em porcentagem, nunca em dólares. Antes de uma chamada grande, uma contagem de tokens. Os números são do dono (decisão D7); o mecanismo existe desde F2.
- **O modelo de cada tarefa** é escolhido por um conjunto pequeno de avaliação, com dados inventados, guardado com a tarefa e rodado por disparo manual (o job `avaliar`) quando uma versão muda, fora da conta de minutos de push e dentro do teto do mês da chave de desenvolvimento (U7). Enquanto essa chave não vem, as tarefas rodam no `AI_FAKE_PROVIDER` e nenhuma versão unida é publicada. Antes do primeiro escritório, nos dois ramos da U7, F9 roda os conjuntos de avaliação com a chave de produção, sob um teto de gasto: uma versão unida só é publicada, ou fica em vigor, se passar; sem a U7, as antigas adaptadas valem até ela passar. O Haiku 5.5 com subida ao Sonnet 5.5 nas leituras simples, quando a medida deixar; o Opus 5.5 na petição inicial até a medida dizer o contrário. O esforço e o teto de saída são campos obrigatórios de uma versão.
- **O contrato de saída** de cada tarefa é gerado do esquema e conferido contra os simuladores na CI (lição de 0294: só os testes de ida e volta pegavam a chave que faltava). O console recusa publicar uma versão cujo provedor não tem chave na produção, e a saúde cobre todo provedor em vigor.
- **Guarda.** `ai.runs` guarda os metadados, o hash, os tokens e o custo; a resposta mora na linha do domínio e fica na execução só enquanto uma aprovação espera ou por 30 dias (muda a regra 2 como escrita: decisão D10). O apagamento de uma pessoa alcança todas as execuções sobre ela.
- **Quem diz se cabe é o código** (lição das frentes de Conteúdo e Artes, 2026-12-08): a IA reescreve; o código mede com a mesma letra e o mesmo leiaute (a tabela de larguras tirada do Chromium, presa ao hash da fonte), antes de a arte ser pedida.

### 4.8 A engenharia

**Fatias verticais.**

- Cada domínio vive em `apps/web/src/domains/<nome>/`, com:
  - `index.ts`, o único ponto que outro domínio importa;
  - `queries.ts`, toda leitura;
  - `commands.ts`, toda escrita, por `action(schema, handler)`;
  - `views/`, as telas;
  - `work/`, os tratadores e o `kinds.ts`, com raia, fonte, gatilho, janela, tarefas de IA, módulo, conciliador ou agenda;
  - `messages.pt-BR.json`;
  - um `CLAUDE.md` do domínio.
- O lint recusa:
  - o cliente do banco fora de `queries.ts`, `commands.ts` e `src/infra/`;
  - uma importação entre domínios fora do `index.ts`;
  - o módulo fora do registro;
  - `next/*` dentro de `work/`;
  - `@mui/x-*-pro`, `@mui/x-*-premium` e `@mui/x-license`;
  - `@mui/*` fora do console;
  - a fatia `financeiro` importando a cobrança do OneJur, e o contrário: a linha do dinheiro fica simétrica, com um teste de catálogo que recusa uma função de `fin` que cite `billing` e o contrário.
- Um script gera o índice dos tipos de trabalho, as linhas de `ops.job_kinds` e `ops.schedules`, e um teste confere que todo tipo tem tratador, raia e gatilho e que todo tipo de evento tem conciliador. Nenhum arquivo central é editado por todos: o registro antigo de varreduras teve 26 commits, e o seu teste, 39 [m].

**Tipos gerados.** Do Postgres embutido que a CI já sobe saem os tipos de cada esquema, os tipos de linha das leituras, as uniões das listas fechadas e as chaves de rótulo. Uma conversão de nomes na fronteira. Sem espelho de ORM: o Drizzle não volta.

**Onde uma regra mora.** Uma vez, pura e versionada, em `packages/rules`. O servidor a roda e guarda o que ela decidiu com a versão; o SQL guarda o isolamento, as restrições, a auditoria e as reservas, e confere só a forma do que foi guardado. A IA nunca decide uma regra. Saem do SQL para TypeScript:

- de tribunais: `filing_blocker`, `filing_package_hold`, `mayBeAtCourt`, `screenStanding`, as 29 funções `reading_*` de 0040, `case_asks_contact`;
- da cobrança e da equipe: a régua de cobrança (`bill_reminder_step`), `criterion_protected`;
- dos livros: a conciliação (`conciliacao-v1`), o êxito, a série, o fechamento, a guarda;
- da peça: o portão, o mascaramento, a chave e a citação da fonte.

`JUSTICES` fica definido uma vez só.

**Testes**, cada regra testada uma vez, na camada onde vive:

| Camada | O que testa | Ferramenta | Meta |
|---|---|---|---|
| Regras puras | foro, prazos, sessões, triagem, estado do caso, leitores | `node --test` com TypeScript apagável | menos de 1 min |
| Unidade do app | o que `queries.ts` devolve, a validação de `commands.ts`, a lógica pura das telas | Vitest 5.1.2 em node; jsdom só para `.test.tsx` | menos de 1 min |
| Banco por domínio | cada função: a resposta, a recusa para o escritório B, o evento de auditoria | pgTAP numa pasta por esquema, fixture comum (`tests.two_firms()`, `tests.sign_in(pessoa, aal)`, `tests.as_worker()`), 2 a 4 trabalhadores sobre cópias de um banco modelo | cerca de 3 min |
| Invariantes gerados | RLS e grants em toda tabela; isolamento entre dois escritórios sobre o catálogo; toda tabela declarada nas marcas ou isenta; toda função com chamador; todo tipo de trabalho com tratador; toda função do operador recusada em AAL1; toda escrita recusada numa visita; nenhuma coluna, em nenhum esquema, com nome de credencial (`private.is_credential_name`), e nenhum valor jsonb com chave de credencial fora das portas das duas custódias e da do MNI (D53), com o teste falhando se a lista de esquemas varridos não for a do catálogo inteiro (o teste antigo varria só `public`, onde o banco novo não tem tabela); `live.my_marks()` chamada só com `request.jwt.claims`, sem `my_viewer`, devolve as marcas do escritório A e nada do B; a política do canal do Realtime aceita um membro e recusa um não membro | pgTAP gerado do catálogo | segundos |
| Costura do trabalhador | cada tratador contra o banco embutido pelo módulo `db` real, com fornecedores dublês; duas conexões reservando o mesmo tipo (só uma envia); um evento que chega enquanto o trabalho do mesmo assunto roda produz exatamente mais uma execução, depois da primeira (o turno da conversa e a contagem de prazo como casos); a batida ociosa faz uma instrução | Vitest em node | dentro dos 3 min |
| Contratos | cada adaptador contra o dublê e as respostas gravadas | `node --test` | menos de 1 min |
| Jornadas | cinco percursos com sessão: do cadastro ao passo a passo; da conversa ao caso; do caso à peça; do pacote ao protocolo no tribunal de teste; a página do cliente no celular. Com axe e as regras de texto no que se lê. Contra o projeto Free até F9 (seção 3.1; com a U8, pela prévia, com o desvio de proteção da Vercel), depois contra a homologação | Playwright 1.65.2, computador e celular | noturno, 13 a 15 min com o build |
| Orçamentos | viagens por carregador, as leituras de marca de uma aba parada (com a aba visível, 1 por minuto com o socket e 3 sem ele; escondida, nenhuma), JavaScript por rota (o script do Playwright sobre `next start`), contagens do catálogo, custo de escrita das marcas | Vitest, o build e o Playwright | dentro dos jobs |
| Avaliações de IA | um conjunto pequeno, inventado, por tarefa | script próprio, no job manual `avaliar`, com a chave da U7 | quando uma versão muda, dentro do teto do mês |
| Restauração | a cópia da noite restaurada num Postgres em memória, com o teste de isolamento | no serviço `copias` do VPS, mensal | alerta se falhar |
| Tempo na tela | primeiro conteúdo e conteúdo completo do início, do caso e da página do cliente, computador e celular lento | Playwright na homologação | em F9 e nos marcos |

A substância dos 5.553 asserts de pgTAP do ONE é a lista das regras e recusas a manter; os 14 testes do Playwright, os testes de texto e de catálogo, os de contrato e os 23 arquivos de `packages/rules` vão como especificação. Saem o emulador do PostgREST, os 22 testes que liam o SQL com expressões regulares e o arquivo de pgTAP por migração.

**Migrações.**

- Tabelas, colunas, índices e dados vivem em arquivos numerados em `packages/db/migrations/`, com soma de verificação sobre o texto normalizado (sem a marca BOM, que o PowerShell desta máquina grava, e com CRLF trocado por LF), guardada em `ops.schema_migrations` com o commit, e com `lock_timeout` de 3 s e até cinco novas tentativas.
- Funções, políticas, gatilhos e grants são um arquivo por objeto em `packages/db/functions/`, `policies/`, `triggers/` e `grants/`, aplicados quando o hash, calculado sobre o mesmo texto normalizado, muda, e registrados em `ops.repeatable_objects` com o commit de cada objeto aplicado. Uma mudança de três linhas é um diff de três linhas que o git junta.
- O migrador recusa aplicar um objeto cujo commit gravado não é ancestral do HEAD de quem aplica (pede o rebase), para que uma cópia atrás de `main` nunca reaplique o corpo velho de uma função por cima do novo.
- O harness recusa uma migração numerada que defina função, política ou gatilho, recusa editar uma migração já aplicada e recusa a marca BOM em `packages/db`.
- O fluxo e o `db:migrate:dev` recusam um arquivo pendente com número abaixo do maior aplicado, salvo quando o número consta do `NUMEROS.md` como dado pelo alocador e ainda não aplicado (duas sessões que terminam fora da ordem em que pegaram os números), ou com marca explícita no arquivo.
- O `.gitattributes` diz `* text=auto eol=lf`, para a soma ser a mesma aqui e na CI: o repositório antigo não tinha esse arquivo e usava `core.autocrlf` ligado [m].
- Os números saem do alocador da seção 11.

**Fluxo.** Conferir, migrar homologação e rodar a suíte lá (o pgTAP conta só os seus próprios ids, porque a homologação não começa vazia a cada rodada), migrar produção (só acrescentar), publicar app e trabalhador do mesmo commit e promovê-los juntos; a entrega leva de 10 a 15 minutos com o `vercel build`. O contrair vem numa entrega posterior, nunca antes de duas semanas sem uso e uma cópia. Uma entrega de emergência é um caminho manual que nomeia o commit, fica registrado e alerta; mais de duas por semana querem dizer encurtar a CI antes de qualquer outra coisa.

**Ambientes.**

| Ambiente | Onde | Quem o alimenta |
|---|---|---|
| Testes | o Postgres embutido | a própria suíte |
| Desenvolvimento | o projeto Free, noutra organização | só o `main`, pelo job `dev` da CI (3.1): `db:migrate:dev`, com as mesmas recusas do fluxo, numa cópia limpa do commit de `main`, e depois o trabalhador de desenvolvimento pelo `receber.sh`; um trabalhador só por banco; cada frente prova o seu ramo no Postgres embutido |
| Homologação | Micro | só o fluxo e dados inventados |
| Produção | Small | só o fluxo |

Nenhum teste toca a produção: o migrador recusa rodar pgTAP num projeto marcado como produção.

**Cópias e o ensaio mensal.**

- As cópias diárias do plano Pro, 7 dias, com os logins e o cofre selado, são o primeiro caminho.
- Toda noite, no serviço `copias` do VPS, num horário próprio: um `pg_dump` em formato próprio, sem o cofre (regra do `CLAUDE.md`; decisão D46), sem o cache e sem o bruto do mercado; do esquema `auth`, só `users` e `identities`. Ficam fora os dados de `auth.mfa_factors`, `auth.mfa_challenges`, `auth.mfa_amr_claims`, `auth.sessions`, `auth.refresh_tokens`, `auth.one_time_tokens` e `auth.flow_state` (`--exclude-table-data`), para que nenhuma semente de segundo fator, sessão ou token de renovação saia do Supabase. O despejo é cifrado para duas chaves públicas antes de tocar o disco compartilhado, um objeto por noite no balde, 30 noites.
- Uma sincronização dos arquivos dos escritórios, onde um apagamento chega à cópia.
- Cada apagamento de pessoa grava também, na hora, uma linha (só ids e instante) num objeto só de acréscimo no balde de fora (`ops.erasure_log`), porque o apagamento feito depois do último despejo só estaria no banco perdido.
- Por mês, um ensaio de restauração num contêiner com armazenamento só em memória (em disco temporário quando o despejo passa de 1 GB): roda o teste de isolamento entre dois escritórios, refaz antes de qualquer leitura os apagamentos daquele registro posteriores à cópia, manda o resultado pelo caminho de alerta e destrói a cópia. A chave privada do ensaio fica só no `copias.env`, nunca no arquivo do trabalhador.
- O relatório do ensaio diz, em palavras, que uma restauração por esse despejo obriga cada escritório a ligar de novo o WhatsApp, as assinaturas e os logins de tribunal, e cada pessoa a cadastrar o fator e entrar de novo.

**Orçamentos e registros.** `budgets.json`, segurado pela CI, guarda:

- as viagens por carregador, as leituras de marca de uma aba parada (1, 3 e 0 por minuto, 4.4), a batida ociosa e o JavaScript por rota;
- a memória de cada serviço por ambiente (produção, homologação e desenvolvimento), que o `receber.sh` soma antes de trocar (4.5);
- as contagens do catálogo: funções expostas, gatilhos escritos à mão, tabelas por esquema, famílias `claim_*` (zero), arquivos que chamam o cliente do banco;
- o custo de escrita das marcas: o tempo a mais de uma escrita de uma linha no 95º percentil e de uma importação de 5.000 linhas, medido em F0.

`docs/temporario.json` registra tudo o que é provisório (cada dublê, a identidade provisória, o caminho do OpenWA enquanto não há o app da Meta), com dono, condição de fim, data de rever e o que sai junto; a data vencida vira um aviso e uma linha para o operador, nunca uma falha de commit ou de CI, para que uma espera do dono não trave as sessões.

---

## 5. O repositório

### 5.1 A árvore

```
onejur/
  apps/web/                         o app Next 16 (raiz do projeto na Vercel)
    src/app/
      (site)/[locale]/              layout raiz do site público, estático
      (link)/                       layout raiz leve: entrar, cadastro, senha, fator, páginas por token
      (app)/                        layout raiz da área logada (casca, menu, cabeçalho)
      api/                          webhooks, rotas GET de releitura por parte, API da extensão, rota agendada de vigia
    src/domains/<nome>/             uma fatia por domínio
      index.ts                      o único ponto que outro domínio importa
      queries.ts                    toda leitura
      commands.ts                   toda escrita, por action(schema, handler)
      views/                        as telas e os cartões do domínio
      work/                         os tratadores e kinds.ts (tipos de trabalho declarados)
      messages.pt-BR.json           os textos do domínio
      CLAUDE.md                     o que vale ao trabalhar nesta pasta
    src/ui/                         os cerca de 35 componentes do projeto e os ícones
    src/infra/                      db (postgres.js), sessão, action, useAction, live, cache, catálogo, orçamentos
    worker/                         as entradas do trabalhador (main.ts, navegador.ts, render.ts) e build.mjs (esbuild)
    extension/                      a extensão "OneJur · Protocolo nos tribunais"
    e2e/                            Playwright: o site, as páginas por token, as cinco jornadas
  packages/
    db/                             schema/<esquema>/, migrations/ (tabelas e dados), functions/, policies/,
                                    triggers/, grants/ (um arquivo por objeto), seeds/, tests/<esquema>/
    rules/  knowledge/  documents/  fields/
    courts/ signatures/ flights/ identity/ calendar/ psc/ whatsapp/ email/ storage/ ai/ billing/
    indices/ jurimetrics/ radar/ presence/ site/ connectors/
    design-tokens/                  os tokens (valores de hoje) e o espelho TypeScript gerado
    content/                        BRAND (o nome, a frase, os endereços)
  infra/                            VPS: compose.yml (worker, navegador, render, copias, openwa) e os Dockerfiles, que
                                    entram no VPS só pelo passo de preparação do usuário; receber.sh, cópias,
                                    ensaio de restauração, o bloco da borda para os sites (aplicado só com o Orkestree)
  docs/                             PLANO.md (este plano), PARIDADE.md (o índice das listas), PRODUCT.md, HISTORICO.md,
                                    medidas-f0.md, temporario.json, decisoes/ (uma decisão do dono por arquivo)
    paridade/<domínio>.md           as doze listas de paridade
    plano/                          verificacao.md e critica-final.md
    fontes/                         revisao-2026-12-08.md (a revisão de arquitetura); desenho/ (as três propostas,
                                    a síntese, final-design.md, platform-facts-supabase.md, platform-facts-runtime.md);
                                    revisao-apoio/ (as auditorias, as medidas e as verificações da revisão);
                                    inventario/<domínio>.md (os doze inventários)
  scripts/                          db:new (o alocador), migrador, runner do Postgres embutido, gerador de políticas
                                    e de gatilhos de marca, tipos, catálogo, nome, marca, harness
  .claude/  .codex/  .agents/  AGENTS.md  CLAUDE.md   o harness (seção 11)
  .gitattributes                    * text=auto eol=lf
  budgets.json                      os orçamentos que a CI segura
```

Os domínios de `src/domains/`: `identidade`, `escritorio`, `operador`, `plataforma`, `ia`, `casos`, `pessoas`, `documentos`, `atendimento`, `pecas`, `biblioteca`, `tribunais`, `publicacoes`, `prazos`, `audiencias`, `protocolo`, `trabalho`, `agenda`, `equipe`, `financeiro`, `marketing`, `site`, `pax`. O trabalhador é empacotado do mesmo código: os tratadores ficam em `work/` de cada domínio e nunca importam `next/*`.

### 5.2 O que vem do repositório antigo

Pelos inventários, seção 6 de cada um. "Como está" quer dizer só o escopo trocado para `@onejur/*` e o nome OneJur onde é o nome do produto.

| O quê | Destino | Por quê |
|---|---|---|
| `packages/rules` (23 arquivos de teste), `packages/knowledge`, `packages/fields` | como está | regras puras e testadas; `JUSTICES` fica num lugar só; `checkMessage` e `checkTemplate` passam para `packages/rules/publicity` |
| `packages/documents` | como está | detectar, medir, normalizar, qualidade, códigos, emitir, selo, `.p7s` (`cms`), PDFs; `text-pdf` ganha uma fonte Unicode embutida (F5); detectar e medir entraram em F0 (2026-12-09), o resto entra com a fase que o usa |
| `packages/courts`, `signatures`, `flights`, `identity`, `calendar`, `psc`, `indices`, `jurimetrics`, `radar`, `presence`, `site` | como está | adaptadores com dublê e teste de contrato (regra 3); muda só o agente de usuário |
| `packages/whatsapp` | como está, sem o provedor `test` | Meta, OpenWA, simulador, assinatura do webhook, regras da janela e dos modelos |
| `packages/connectors` | com mudanças | o cofre (AES-256-GCM, `VAULT_KEYS` fora do banco, recusa de nomes de credencial); muda o armazém do app para SQL do servidor, e a custódia 2 passa a ser selada por chave pública, para que só o `navegador` a abra (4.5); a porta própria da credencial do MNI do escritório (`MniDoor`, `@onejur/connectors/mni`, D53, feita em 2026-12-15) |
| `packages/design-tokens` | como está | os valores não mudam (regra 9); o espelho TypeScript só com o que se usa |
| `packages/content` | com mudanças | `BRAND` com o nome OneJur; o catálogo sai daqui e vai para cada domínio |
| `packages/ai` | com mudanças | o registro de duas viagens, a chave de conteúdo, `cache_control`, transmissão; saem `openai.ts`, `openrouter.ts` e `strict-schema.ts` |
| `packages/billing` | com mudanças | o cliente do Asaas, os tipos, o dublê, o contrato e as chaves de direito ficam; a escada herdada sai (decisão D6) |
| `packages/email` | com mudanças | vira adaptador como os outros (Resend pela API REST, sem o SDK, desde 2026-12-09; o dublê em memória como simulador; contrato), rodando na raia `send`; os modelos com o nome novo |
| `packages/storage` | novo | uma interface para os baldes, com dublê e contrato: o Storage do Supabase pela API REST, para os arquivos do escritório (F0, 2026-12-09, medida 18), e o balde S3 de fora, para o `pg_dump` e a cópia dos arquivos (F9) |
| `packages/db` | reescrito | a árvore nova (seção 4.8); o espelho Drizzle não volta |
| `packages/auth`, `packages/audit`, `packages/backup`, `packages/onboarding` | reescritos | sessão local, `record_audit` no SQL, `pg_dump` no VPS; do `onboarding` fica o cálculo do progresso |
| `packages/chatwoot`, `packages/atendimento`, `packages/jobs` | não vêm | o Chatwoot sai; do kit de atendimento vão para `infra/` só os arquivos do OpenWA; o Inngest não guarda nada desde 2026-11-14 |
| As regras puras de `apps/web/src/lib` (estado do caso, pendências, agenda, hoje, números, tarefas, folha, vagas, conversas, avisos, protocolo, robô de tela, extensão, publicações, prazos, audiências, livros, conteúdo, artes, site, funil, radar, módulo) | com mudanças | vão para `packages/rules` ou para o `work/` e as `views/` da fatia, sem o import de módulo que hoje entra no núcleo |
| As telas, os carregadores e as ações (`*-view.tsx`, `load-*.ts`, `*-actions.ts`, `*-work.ts`) | reescritos | MUI de cliente para servidor com ilhas; uma leitura por parte; `action()`; tratadores de fila |
| As funções SQL (2.057) | reescritas | cerca de 650, em arquivos que se reaplicam; o SQL de hoje é a especificação |
| Os pgTAP (366 arquivos, 5.553 asserts) | a substância | testes por esquema com a fixture comum; `0003` e `0012` viram invariantes gerados |
| As instruções de IA, as versões dos módulos, os modelos e fontes da plataforma, os dados de referência dos tribunais, aeroportos e companhias | como dado | sementes em `packages/db/seeds/`, com o nome OneJur; a versão que só existe no banco sai das sementes lidas do projeto antigo antes de apagá-lo, guardadas em `C:\AppsProjects\_sementes-one-2026-12-08` com um manifesto (seção 12.2, passo 4), conferido antes do apagamento da D49 |
| `apps/web/extension` | com mudanças | nome, ícone, endereço da API; o protocolo e o código de execução ficam |
| `apps/web/clock/` | com mudanças | `navegador.ts` e `lib/court-browser/*` viram o processo da raia browser; `main.ts` vira a entrada do `worker`; `conversor.ts` e `artes.ts` viram tratadores da raia render; `receber.sh` versionado |
| `.claude/` (skills `product-screen`, `product-verify`, `marketing-page`, `marketing-verify`; regras `app-ux.md`, `marketing.md`, `design-tokens.md`; ganchos `marketing-guard`, `product-screen-guard`, `marketing-lint`, `product-lint`, `harness-sync`) | com mudanças | sem nome de produto nas skills; as partes do MUI trocadas por Tailwind e primitivas; `icons.md` e `web-boundaries.md` reescritos para as fatias; o `product-lint` entra também no Codex |
| `scripts/db-embedded/run.mjs`, `supabase-shim.sql`, `prune-messages.mjs`, `sync-agent-harness.mjs`, `test-agent-harness.mjs`, `brand-assets.mjs`, `generate-tokens.mjs`, `djen-systems.mjs`, `art-widths.mjs`, `brazil-map-shapes.mjs` | com mudanças ou como estão | ferramentas puras dos seus domínios; o runner ganha pasta e porta por worktree, banco modelo pelo hash e trabalhadores em paralelo |
| `docs/HISTORICO.md` (921 KB), `apps/web/ARCHITECTURE.md` (348 KB), `packages/db/README.md` | não vêm como arquivos | são a especificação de paridade, só leitura; o OneJur começa os seus |
| O resto de `scripts/` (`check-db-refs.mjs`, `check-mui-classes.mjs`, `pull-schema.mjs`, `prepare-supabase-local.mjs`, `generate-icon-stubs.mjs`), os 22 testes que leem SQL, o emulador `embedded-db.ts` | não vêm | os tipos gerados, o kit sem MUI e o módulo `db` real fazem o trabalho deles |

### 5.3 As versões

Conferidas no npm em 2026-12-08:

| Ferramenta | Versão |
|---|---|
| `next` | 16.5.1 |
| `react`, `react-dom` | 19.3.1 |
| `tailwindcss` | 4.3.5 |
| `typescript` | 7.0.2 (o compilador nativo, por alias do npm) para o `tsc -b`, tentado primeiro em F0; 6.0.x para o `typescript-eslint`, até o 7.1 trazer a API de programa; volta: 6.0.3 nos dois |
| `postgres` (postgres.js) | 4.2.0 |
| `@supabase/supabase-js` | 2.120.0 (no navegador só para entrar, enviar um arquivo assinado, ler `live` e ouvir o Realtime) |
| `@supabase/ssr` | 0.12.7 |
| `zod` | 4.6.7 |
| `@base-ui/react` | 1.9.0 (MIT); primitivas Radix (MIT) onde faltar |
| `@tanstack/react-table` | 9.3.1 |
| `vitest` | 5.1.2 |
| `@playwright/test` | 1.65.2 |
| `esbuild` | 0.28.2 |
| `jose` | 6.3.1 |
| `pdf-lib` | 1.17.1 (contar as páginas de um PDF ao medir; a última versão, de 2021) |
| `@anthropic-ai/sdk` | 1.18.0 |
| `resend` | não entra: a API REST do Resend, uma chamada, pelo adaptador (F0, 2026-12-09) |
| `embedded-postgres` | 17.12.0-beta.19 (a mesma versão maior do Supabase) |
| Node | 24 em todo lugar (`.nvmrc`, `engines.node` 24.x em todo `package.json`, CI, imagens; na Vercel, pelo `engines.node`, porque o `vercel.json` não diz a versão; a conferir em F9) |

Uma instalação só, pela raiz (`npm install`, `npm ci` na CI e em cada worktree). As versões ficam fixadas no `package-lock.json`, e a Vercel CLI e o Node, no repositório.

---

## 6. As fases

Os ids são estáveis: a lista de paridade é escrita a partir deles. Eles seguem a ordem em que as fases rodam, não a do esqueleto do pedido. As mudanças, pelo que os inventários mostram:

- o núcleo da IA sai de "IA, peças, biblioteca e autonomia" e vem logo depois da fundação, como F2, porque seis domínios dependem dele;
- as peças e a biblioteca ficam em F5;
- o mecanismo do que espera uma pessoa, o registro do que o OneJur fez, os livros de envio, a linha do tempo, os links de acesso, o sino, o e-mail e os arquivos vão para F0, porque todo domínio escreve neles;
- o trabalho do dia (F7) se separa da gestão (F11);
- o site e a marca vêm antes de ir ao ar;
- o financeiro, a gestão, o marketing e o módulo ficam para depois do ar.

| Esqueleto do pedido | Id deste plano |
|---|---|
| F0 fundação | F0 |
| F1 identidade, escritório, operador e a assinatura | F1 |
| F2 casos, pessoas e documentos | F3 |
| F3 atendimento e WhatsApp | F4 |
| F4 IA, peças, biblioteca e autonomia | F2 (o núcleo) e F5 (peças e biblioteca) |
| F5 tribunais, publicações, prazos, audiências e protocolo | F6 |
| F6 trabalho do dia e gestão | F7 (o trabalho do dia) e F11 (a gestão e a equipe) |
| F7 financeiro | F10 |
| F8 marketing e CRM | F12 |
| F9 o módulo Direito do Passageiro | F13 |
| F10 o site público e a marca | F8 |
| F11 ir ao ar | F9 |

Os dias de cada fase saem dos blocos dos inventários (seção 8 de cada um), já sem o que dois domínios contaram duas vezes, com os mecanismos movidos para onde são construídos e os itens em aberto da seção 9 que entram na fase (seção 7).

**A dependência do canvas.** Antes de qualquer tela de F1, o dono vê e aprova um canvas com o kit de componentes, duas telas de referência, o início e o caso, e o início do site público. O canvas mostra:

- como uma parte carrega e falha;
- o "conferido às" e o "não foi possível conferir desde";
- a tela sem camada branca;
- a página do cliente no celular, na marca do escritório;
- o painel de uma aba carregado ao abrir;
- se o aviso "o OneJur está fazendo" segura ou não a tela;
- o início do site público refeito sobre o kit, em Tailwind e sem MUI, porque F8 refaz os 37 componentes do site e a referência visual do site antigo saiu do ar com ele.

O canvas fica pronto em F0; a decisão é a D2. Sem o sim, F1 constrói os comandos, as leituras e os testes, e espera nas telas.

### F0 · Fundação

**Objetivo.** O repositório de pé com tudo o que um domínio precisa para nascer como fatia, e as medidas que decidem o desenho.

**Domínios e grupos de paridade.**

- `plataforma-engenharia`: 1.1 a 1.7, menos cópias, alertas e entrega hospedada, que vão para F9.
- A fundação de telas, que nenhum inventário contou.
- De `trabalho-gestao-equipe` 1.2 e 1.6: o mecanismo, não as telas.
- De `operador-plataforma` 1.K, sino e e-mail, e 1.E e 1.F: a função de auditoria e a configuração.
- De `casos-documentos` 1.H: a reserva e o envio assinado.
- De `site-publico-marca` 1.G e 1.J: o catálogo por domínio e o teste do nome.

**Leva e reescreve.**

- Leva: os tokens, as faces dos tipos (carregadas em cada layout raiz), o `BRAND` renomeado (e o catálogo escrevendo o nome do produto como `{brand}`, lido do `BRAND`, para que uma troca de nome seja uma troca de dado), `use-fresh.ts`, os tipos de cadência de `lib/jobs/schedule.ts`, os testes das regras de texto, os scripts da marca e dos tokens, o harness (seção 5.2).
- Reescreve: o runner do Postgres embutido (com o shim do Realtime), o migrador (as recusas do `remote-db-gate.mjs` mais a soma de verificação, o `lock_timeout`, a regra de ordem com o registro do alocador, a conferência do commit de cada objeto reaplicável, o `main` como única origem do projeto Free e a proibição de testes em produção), o ESLint sem programa de tipos, o `next.config` com `typescript.ignoreBuildErrors` (os tipos são do `tsc -b` do `checar`, e o Next 16 já não roda o lint no build), o Vitest em node, a CI, o trabalhador (de `clock/main.ts`), o `packages/email` como adaptador.
- Não leva: Drizzle, Inngest, `check-db-refs`, o emulador do PostgREST, os testes que leem SQL, o caminho do Supabase local com Docker.

**A preparação do Claude** (feita em 2026-12-08: as lições que valem estão no `CLAUDE.md`, em `.claude/rules` e na memória do projeto novo, `c--AppsProjects-onejur`). Antes da primeira fatia, o Claude leva para o `CLAUDE.md` novo, para `.claude/rules` ou para a memória do projeto novo as lições da memória do Claude Code do projeto antigo, nesta máquina, que ainda valem: as junções que apagaram a árvore, a porta 3100 de outro projeto, o vitest só a partir do C maiúsculo, as sessões em paralelo na mesma árvore, o canvas antes de uma mudança visual, o dono que prepara tudo para commit, as migrações rascunhadas fora da árvore, o `.env.local` cujo erro de leitura imprime a senha; e descarta as que eram só do ONE (as frentes, os números de migração, os commits locais). A seção 11 já leva parte delas; o resto não fica só na memória antiga, que as sessões em `onejur` e nas worktrees não leem.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: `ops.mark_sources`, `mark_log`, `dirty_firms`, `firm_marks`, `case_marks`, `platform_rev`, `time_sources`; `ops.read_cache`; `ops.attention` com o catálogo vazio, que cada domínio enche; `ops.work_ledger` e `work_months`; `ops.outbound_notices`, `entity_events`, `import_batches`, `import_rows`; `core.access_links`; `ops.audit_events` com `private.record_audit` e `ref.audit_actions`; `ref.settings` com `private.knobs()`; `msg.notifications` e `bell_state`; `docs.files`; a fila inteira.
- Tipos: `ops.fold_marks`, a moldura de `ops.reconcile`, `ops.attention_reconcile`, `ops.partitions`, `ops.health_probe`, `ops.email_send`, `docs.expire_reservation`, `docs.take_back_upload`, `ops.storage_remove`.
- Telas: a moldura da área logada (menu, cabeçalho com o sino e a gaveta do que espera, a linha "o OneJur está atrasado"); uma página do kit, só em desenvolvimento, nunca publicada; o canvas para o dono.

**Testes e orçamentos que precisam passar.**

- Os invariantes gerados da seção 4.8, com a coluna de credencial recusada em todo esquema, `live.my_marks()` só com as claims e a política do canal do Realtime.
- Duas conexões reservando o mesmo tipo, e só uma envia; um evento que chega com o trabalho do mesmo assunto rodando produz exatamente mais uma execução.
- A batida ociosa faz uma instrução quando nada está devido.
- O contador de viagens por carregador.
- O custo de escrita das marcas medido e posto em `budgets.json`: uma escrita de uma linha e uma importação de 5.000 linhas, com 8 e 16 escritores ao mesmo tempo.
- Os orçamentos dos três layouts raiz (115, 150 e 170 kB) como catraca, medidos pelo script do Playwright.
- A regra de texto e o teste do nome.
- Um push completo em até 19 minutos faturados, mais 2 a 3 do job `dev` quando o banco ou o trabalhador mudam; a conferência local do que uma mudança toca em menos de 2 minutos.
- As medidas da seção 13 gravadas em `docs/medidas-f0.md`, cada uma com a decisão que tomou.

**Pronto quando.** Uma sessão consegue, sem perguntar a ninguém:

- criar uma tabela por `npm run db:new`, com a sua política gerada e a declaração de marca;
- escrever uma leitura em `queries.ts` e um comando por `action()` que audita, abre uma linha de atenção, grava no registro do OneJur e enfileira um trabalho;
- ver o trabalhador, no VPS de desenvolvimento, entregue pelo job `dev` depois de um push em `main`, com a migração aplicada antes, acordar pelo banco e rodar o tratador;
- ver uma tela feita com o kit se redesenhar sozinha quando outra aba muda o dado.

A CI fica verde dentro do orçamento, e o canvas está com o dono.

**Dias:** 55 a 86,5. Plataforma 30,5 a 48,5; fundação de telas 10 a 15; mecanismos comuns 10,5 a 14,5; as famílias da mesma forma (`ops.outbound_notices`, `ops.entity_events`, `core.access_links`, `ops.import_batches` e `import_rows`), que os inventários supõem prontas e nenhum contou, 2 a 5 [e]; medidas 1 a 2; canvas 1 a 1,5.

**Depende de:** os passos do usuário (repositório, projeto Free, pasta no VPS) e, ao fim do núcleo, os da seção 3.3 ("Do usuário, ao fim do núcleo de F0"), sem os quais o trabalhador não sobe no VPS.

**Em paralelo:** por dentro, três frentes. A: repositório, ferramentas do banco, caminho do servidor, marcas. B: kit, layouts, catálogo, canvas. C: CI, harness, trabalhador, mecanismos. F1 e F8 começam quando o núcleo de F0 (repositório, ferramentas do banco, caminho do servidor, esqueleto do trabalhador e da CI, kit) estiver pronto, perto de 15 a 20 dias de frente, e F2 logo depois do núcleo de F1 (F1 e F2 são um par, com ordem por dentro); o resto de F0 corre ao lado deles.

### F1 · Identidade, escritório, operador e a assinatura do OneJur

**Objetivo.** Os papéis de cada um e o que o operador faz:

- uma pessoa cria a conta, cadastra o segundo fator, funda o escritório ou aceita um convite;
- quem gerencia faz o passo a passo do núcleo e convida a equipe, e cada pessoa faz o seu passo a passo;
- o escritório assina o OneJur;
- o operador cuida das contas, dá o módulo contratado, marca o escritório de teste e visita com autorização, sem poder escrever.

**Domínios e grupos de paridade.**

- `identidade-escritorio`, 1.A a 1.H: conta, escritório e equipe, portão e passos a passo, o escritório preparado antes do primeiro atendimento, configurações, a assinatura, o cofre e o mecanismo das custódias (selar, abrir para um uso declarado e encerrar, com o simulador; autorizar no PSC e selar o login de tribunal depois da escolha da forma são de F6, onde estão o PSC, a escolha e os sistemas de tela), suporte e privacidade.
- `operador-plataforma`, 1.A a 1.H, 1.J, 1.L, 1.M só na publicação dos textos legais (parte de OP-049; os PSC e os limites de arquivo vão a F6, as companhias a F13) e 1.O: papel e cerca, visão geral, escritórios, visita, auditoria, configurações, comunicados, cobrança no console, eventos de uso, privacidade e retenção, o console da fila de trabalhos.

**Leva e reescreve.**

- Leva:
  - as regras puras do portão, dos passos, dos papéis e do menu, do cadastro, do roteiro e do perfil;
  - a leitura do Word e a medida do papel timbrado (`lib/brand/*`);
  - o cliente do Asaas;
  - os corpos das guardas SQL (`is_credential_name`, `personality_problem`, `area_script_problem`, `guard_consent_term_text`) como arquivos;
  - os modelos de e-mail do convite, das boas-vindas, da assinatura ativa e cancelada, do fim de período;
  - os predicados do console de escritórios;
  - os pgTAP de 0001 a 0013, 0021, 0160, 0202 a 0204, 0211, 0217, 0220, 0251, 0256, 0258, 0260, 0271 a 0273, 0291, 0300 e 0361 como especificação, e de 0048, 0263 e 0264 só a parte do cofre e do mecanismo das custódias (o resto deles é de F6).
- Reescreve: todas as telas, a sessão, o contexto de membro (vira `my_viewer`), a visita (vira transação só de leitura), a auditoria (vira `record_audit`), o webhook (vira caixa de entrada e trabalho), a cobrança no servidor.
- Não leva: a camada de moeda, a atribuição, os eventos de conversão, a garantia, o acesso avulso, as concessões e os adicionais com os seus consoles, `organizations.slug`, os botões escondidos do Google e do GitHub, as 231 travas de visita, as 437 reconferências de papel, o argumento `target_org` das funções da sessão.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado:
  - `core.firm_entitlements`, `core.firm_setup`, `ops.support_visits`, `ops.operators`, `billing.usage_days`;
  - as marcas `equipe`, `configuracao`, `cobranca`, `conexoes`, `suporte`;
  - os tipos de atenção: passos do escritório e da pessoa, fator devido, papel timbrado a confirmar, perfil a aprovar, roteiro a publicar, dados lidos a confirmar, falta quem assina, teto da faixa a 80% e 100%, pagamento que falhou, checkout pendente, pedido de suporte (a autorização de assinatura em nuvem vencendo e o login de tribunal recusado são de F6);
  - os tipos do registro: áreas propostas, perfil escrito, roteiro escrito, papel copiado, cor do logo lida, dados do escritório lidos, uso medido.
- Tipos de trabalho: `core.personality`, `core.area_script`, `core.letterhead_convert`, `core.welcome`, `core.invite_send`, `core.connection_expire`, `custody.rekey`, `billing.event`, `billing.settle_cancellation`, `billing.expire_checkout`, `billing.term_notice`, `billing.usage_day`, `core.end_sessions`, `core.delete_files`, `core.support_request`, `core.setup_reconcile`, `ops.retention` com as classes deste domínio, `analytics.usage_rollup`.
- Telas:
  - as de entrada, no layout leve (entrar, criar conta, confirmar e-mail, senha, segundo fator, completar o perfil), e `/convite/[token]`;
  - a casca com o menu por papel;
  - `/configurar` (o passo a passo do escritório e o da pessoa, com os encaixes de Canais, protocolo e módulos que F4, F6 e F13 preenchem, os papéis no painel do pedido de modelo, que F5 constrói, e as áreas propostas pelo raio-x da OAB, que F6 constrói; até lá, o passo propõe as áreas pelo que o escritório informa);
  - `/settings` (perfil, segurança, atuação, escritório, regras, módulos, conexões, plano e pagamentos, dados) e `/assinatura`;
  - `/equipe`, a parte da conta: pessoas, papéis, funções, convites, assentos;
  - `/admin`: visão geral, escritórios, dossiê em página, cobrança, trilhas, configurações, termos com a tela de publicar os textos legais, comunicados, uso, a fila de trabalhos.
  - O início de um escritório sem caso diz que o OneJur espera o primeiro caso; o Hoje completo é de F7.

**Testes e orçamentos.**

- pgTAP de `core`, `billing` e `custody` com dois escritórios.
- Um token AAL1 recusado em toda função e tabela do operador (gerado).
- Toda escrita recusada numa visita (gerado).
- Nenhuma coluna com nome de credencial em nenhum esquema (gerado; seção 4.8).
- Banir encerra as sessões na requisição seguinte.
- O webhook idempotente pelo id do evento, e 503 com o banco fora.
- Jornadas: do cadastro ao passo a passo pronto; do convite à pessoa pronta; o fator na entrada; do checkout ao pago (dublê do Asaas; o sandbox só com a prévia hospedada da U8, senão em F9); a troca de faixa; o cancelamento; a visita; a exclusão de conta com os arquivos pela fila; conectar e desconectar; selar, abrir para um uso declarado e encerrar uma custódia no cofre, com o simulador (autorizar no PSC e selar o login de tribunal são jornadas do fim de F6).
- Orçamentos: entrada e convite até 150 kB; casca 170 kB; configurações com a casca mais 30 a 60 kB; uma página, uma transação.

**Pronto quando:**

1. o operador libera um escritório;
2. uma sócia cria a conta com o segundo fator e completa o passo a passo do núcleo: o papel timbrado copiado pelo OneJur, as áreas, a operação, o perfil e os roteiros escritos pelo OneJur e aprovados por ela, quem assina;
3. ela convida um advogado, que faz o seu próprio passo a passo;
4. o escritório assina (no dublê do Asaas, ou no sandbox se a U8 trouxer a prévia hospedada, ou por cortesia do operador);
5. o operador vê a conta, dá o módulo e abre uma visita autorizada que não consegue escrever nada.

**Dias:** 39,5 a 64,5. Identidade 23,5 a 37,5 (sem o painel de envio dos passos, que F5 constrói e o passo só usa: 1,5 a 2, seção 7.2); operador 13 a 22; console da fila 1 a 1,5; itens em aberto 2 a 3,5: os limites dos roteiros de área e os textos fixos que seguem o tratamento do perfil.

**Depende de:** F0; F2, como par, com ordem por dentro: primeiro o núcleo de F1 (o escritório, os papéis, os direitos e as faixas, em `core.firm_entitlements` e `billing.plans`), depois o executor de F2, depois o perfil e os roteiros de F1, que o executor escreve; o canvas (D2) antes das telas; as decisões D3, D4, D5, D6, D8, D43 e D44, com os padrões recomendados enquanto não vêm.

**Em paralelo com:** F2, F8.

### F2 · O núcleo da IA, a autonomia e o módulo versionado

**Objetivo.** Toda chamada a um modelo passa por um executor só, com tarefas e versões como dado, execuções registradas e precificadas, cota por faixa, aprovações, a autonomia de cada escritório e o módulo versionado. O conteúdo da plataforma entra como dado, com o nome OneJur.

**Domínios e grupos de paridade.** `ia-pecas-autonomia` 1.A a 1.D e 1.H a 1.L: o executor, as tarefas de todo o produto, as aprovações e o que o OneJur decide sozinho, o módulo versionado, ler um documento para preencher, as tarefas de transcrição e cronologia, a conferência de toda mensagem, o uso e o custo por escritório, o console de IA.

**Leva e reescreve.**

- Leva:
  - de `packages/ai`, os erros, o dublê e os esquemas, com os testes;
  - as partes puras de `lib/admin/module-versions.ts`, `lib/ai/decisions.ts` e `lib/ai/approvals.ts`;
  - `text-changes`, `document-prefill`, `read-fields`;
  - como dado: as instruções em vigor das 51 tarefas, o catálogo das 25 decisões, as 22 fontes e os modelos da plataforma, os 9 tipos de peça, os essenciais por problema, os preços dos 4 modelos.
  - A versão de instrução que só existe no banco sai das sementes lidas do projeto antigo antes de apagá-lo, guardadas em `C:\AppsProjects\_sementes-one-2026-12-08` com um manifesto (a contagem e o sha256 de cada tabela) conferido antes do apagamento da D49 (seção 12.2, passo 4): só as linhas da plataforma (`prompt_versions`, `module_versions`, modelos, fontes, tipos de peça, preços), nunca uma linha de escritório; F2 as lê dali para as sementes.
- Com mudanças: o registro de duas viagens, a Anthropic com cache e transmissão, a autonomia lida do catálogo, o contrato de saída gerado, a saúde no trabalhador.
- Não leva: OpenAI, OpenRouter, `strict-schema`, a cópia 1 para 1 do gasto, `ai-stale-runs`, a gravação de preços pelo navegador, o segundo sentido de `shadow`.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: `ai.runs` (sem partição, com a guarda por apagamento em lotes) e `ai.spend_days`; a cota no `firm_entitlements`; as marcas `autonomia` e a revisão da plataforma; os tipos de atenção (resposta da IA esperando quem a tarefa nomeia; provedor fora, para o operador; rascunho de versão parado; cota a 80%).
- Tipos de trabalho: `ai.provider_check`, `ai.output_retention`; a mecânica das raias de IA.
- Telas: `/settings/autonomia`, `/admin/ia`, `/admin/modulos`, o custo por escritório no dossiê, a ilha genérica "ler um documento para preencher".

**Testes e orçamentos.**

- Zero chamadas pagas repetidas num teste de nova reserva.
- No máximo 2 viagens de contas por execução.
- O contrato de saída de toda tarefa conferido contra os dublês.
- Os tokens de cache registrados e precificados.
- A pausa por provedor não gasta tentativa de escritório.
- A cota: aviso aos 80%; o comportamento no limite lido da faixa em `billing.plans`, com o padrão recomendado (o fundo espera e o interativo passa a uma pessoa) até a D7.
- Os conjuntos de avaliação das tarefas que escolhem modelo, pelo job manual `avaliar`, quando a chave da U7 existir; até lá, os contratos de saída contra os dublês e nenhuma versão unida publicada; se a U7 for não, as instruções antigas adaptadas aos tipos novos (4.7), e os conjuntos rodados em F9 com a chave de produção.
- O console recusa versão sem chave em produção.

**Pronto quando:**

1. quem decide pelo escritório escolhe, decisão por decisão e com o segundo fator, o que o OneJur decide sozinho;
2. uma resposta da IA que o escritório quer conferir abre uma linha para a função certa e é decidida uma vez;
3. o operador publica uma versão de módulo, e um caso de teste criado pela fixture a carimba (o carimbo num caso de verdade é conferido em F3);
4. o custo de IA de cada escritório aparece por dia, e o operador vê a saúde de cada provedor.

**Dias:** 19 a 29,5. Os blocos do núcleo da IA, sem o que outros domínios contam (seção 7.2), com o mecanismo que F2 constrói e os domínios só usam (a leitura para preencher, a transcrição e a conferência de mensagem, 1,5 a 2,5), mais 1 a 2 de uma chamada por conteúdo.

**Depende de:** F0; o núcleo de F1 (o escritório, os papéis, os direitos e as faixas), que vem antes do executor, porque a cota mora em `core.firm_entitlements`, o comportamento no limite em `billing.plans`, `/settings/autonomia` pede o papel e o segundo fator, e o custo por escritório vai no dossiê do console de F1. F1 e F2 são um par: o núcleo de F1, o executor de F2, o perfil e os roteiros de F1.

**Em paralelo com:** F1 (como par), F8.

### F3 · Casos, pessoas, documentos e a página do cliente

**Objetivo.** O caso, o centro do produto, e o que gira em volta dele:

- abrir um caso à mão (a exceção);
- as pessoas e as partes;
- os documentos lidos e conferidos pelo OneJur;
- o relato e a entrevista;
- as assinaturas e os documentos emitidos;
- a regra única do estado do caso, guardada;
- a lista, a importação da carteira e as pessoas com a LGPD;
- a página do cliente por token.

**Domínios e grupos de paridade.** `casos-documentos` 1.A a 1.N: abrir e conduzir, o estado do caso, a tela do caso, as pessoas, o relato e a entrevista, os documentos, a assinatura, os arquivos e documentos emitidos, o link do cliente, o lado do caso dos avisos, a lista, a importação, Pessoas. A abertura pelo DJEN, que é do módulo, fica em F13.

**Leva e reescreve.**

- Leva: `packages/documents`, `signatures`, `identity`, `fields`; o mecanismo da qualificação e da entrevista (a regra no caso, a liberação com motivo, uma pergunta por vez), sem as regras do passageiro (`qualificacao-v2` e `entrevista-v1`), que entram em F13 pelo contrato do registro; as regras de especificidades, pessoa, estoque, CNJ, tribunais, áreas, triagem de área e indicação; os leitores da planilha, que rodam no navegador; `verification.ts`.
- Com mudanças: a regra do estado do caso. Hoje é `caseNow` (1.611 linhas), mais `journey.ts`, `WAIT_PLACE`, `clientStanding`, `card-state`, `case-tabs` e `sections`; vira uma regra só em `packages/rules`, sobre `CaseFacts`, com a saída gravada em `case_state`. O teste que comparava TypeScript e SQL vira o conferente. O contrato de `case-action.tsx` vira o `useAction` geral.
- Reescreve:
  - `load-case.ts` (1.130 linhas, 107 a 127 viagens) vira `case_top` e uma leitura por aba;
  - a tela e os cartões do caso;
  - a lista, hoje na grade do MUI X, vira tabela no servidor;
  - a página do cliente inteira (16.464 linhas com o que importa [m]), sem MUI;
  - `client-link.ts` (15 leituras por token) vira `api.link_view`, e as 35 ações viram cerca de 13 comandos;
  - cerca de 400 funções viram cerca de 25 leituras, 70 comandos e 25 funções do trabalhador.
- Não leva: `case_pulse`, `case_standing` como cópia em SQL, a releitura inteira da página do cliente a cada 10 s com `last_opened_at` em cada leitura, `case_advances` com o estacionamento de 6 horas, os gatilhos `case_row_wakes_advance`, o valor padrão de `cases.module`, as 17 colunas do módulo em `cases`, a leitura das companhias na lista geral, `notice_optins`, o segundo balde.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado:
  - `cases.case_state`, `cases.needs`, as colunas do funil e do estado do cliente em `core.people` (escritas por F4, F10 e F12);
  - as marcas do caso;
  - os tipos de atenção deste domínio: documento a decidir; assinatura gov.br ou e-Notariado a confirmar; papel com dado faltando; link que o OneJur não pôde mandar; ordem dos fatos a aprovar; cronologia contestada; relato sem respostas; caso não qualificado a liberar; cidade da conta diferente; declaração de residência a dispensar; cliente que terminou; documento parado; o OneJur esperando há dias; lote de importação pela metade; caso encerrado pelo OneJur; parte contrária faltando;
  - os tipos do registro.
- Tipos de trabalho: `cases.advance`, `cases.state`, `cases.reconcile`, `docs.check_document`, `cases.account_transcribe`, `account_order`, `account_ask`, `cases.interview_step`, `cases.reuse_documents`, `cases.appeal_papers`, `docs.signature_open`, `poll`, `cancel`, `sync`, `docs.papers_issue`, `ops.import_expire`.
- Telas: `/casos`, `/casos/[id]` (moldura, topo, abas e os cartões deste domínio), `/casos/importar`, `/pessoas`, `/pessoas/[id]`, a busca global, `/c/[token]`, `/assinar/[token]`, `/verificar`.

**Testes e orçamentos.**

- A regra do estado do caso em testes de tabela: fatos e resposta esperada.
- Deriva zero do conferente nas jornadas.
- O caso: o topo numa transação e uma leitura por aba.
- A página do cliente: uma leitura, 150 kB, nenhuma chave do catálogo fora da sua, cada seção diz a sua própria falha.
- A importação nunca abre a mesma ação duas vezes, e desfazer remove só o que ninguém tocou.
- Jornadas:
  - caso aberto à mão, link mandado, documentos pelo celular, conferidos, procuração emitida, assinada (dublê), a página do cliente com o estado;
  - uma planilha inventada importada.

**Pronto quando:**

1. um escritório abre um caso à mão e manda o link;
2. o cliente envia os documentos pelo celular, e o OneJur os lê, confere e marca o que leu;
3. a procuração sai no papel timbrado e o cliente assina;
4. o topo do caso diz com quem está, por quê e desde quando, e a lista, as pessoas e a busca funcionam;
5. uma carteira importada vira casos.

**Dias:** 33 a 53,5. Os blocos de casos, menos a reserva de arquivos (F0), a abertura pelo DJEN (F13) e o que F2 e F5 constroem e o caso só usa (a leitura para preencher, a transcrição e os fatos no link, 3 a 4, seção 7.2), mais 0,75 a 1 de itens em aberto: HEIC no trabalhador e o aviso da recusa do documento de residência.

**Depende de:** F1, F2. A regra do estado do caso começa como código puro logo depois de F0, numa frente própria (seção 11: a frente C depois de F2 com três sessões, a frente E com cinco).

**Em paralelo com:** F4, na parte do adaptador, dos webhooks e da tela; F8.

### F4 · Atendimento e WhatsApp

**Objetivo.** O WhatsApp único do escritório e tudo o que passa por ele:

- a API oficial, com simulador, e o OpenWA como escolha do escritório com o risco aceito;
- o atendente de IA com uma chamada por turno;
- o encaminhamento por área e o caso aberto pela conversa;
- os avisos ao cliente com SAIR;
- a tela de atendimento, as salas da equipe, a reunião com pausa e a página Atendente.

**Domínios e grupos de paridade.** `atendimento-whatsapp`:

- entram 1.1, 1.2, 1.4, 1.5, 1.6 e 1.8 (o simulador), de 1.10 o registro de autorização, e de 1.3 o que vale para qualquer caso desde 0274: os documentos pedidos um a um, os links para assinar, a conferência dos dados, as perguntas antes de ir a juízo e o link mandado na conversa (AT-040 a AT-043 e AT-047, com F3), e a regra de uma coisa de cada vez (AT-045, com o relato de F3);
- vão para outras fases: de 1.3, só o que é do passageiro (AT-039 a entrada, AT-044 quem viajou junto, AT-046 o aviso do voo) vai a F13; 1.7 (as Retomadas) vai a F12;
- 1.9 (o Chatwoot) não volta.

**Leva e reescreve.**

- Leva: `packages/whatsapp`; o Web Push sem biblioteca (`web-push.ts`), o `sw.js` e o manifesto; os módulos puros do encaminhamento, do contexto do turno, das reuniões, dos papéis, das perguntas, das dúvidas, dos colegas, da resposta e do celular de teste; as instruções como dado; cerca de 1.100 chaves; os 39 pgTAP (751 asserts) e as idas e voltas como especificação.
- Com mudanças: `attendant.ts` vira a regra única de como o escritório é chamado numa frase, aplicada a mensagens, modelos, instruções e telas, com teste; isso corrige "escritório Escritório X". As regras SQL que decidem (`reserve_wa_send`, `wa_ingest_inbound`, `wa_apply_status`, os gatilhos das esperas, `notice_candidates`, `meeting_free_slots`) viram arquivos em `msg`. Os arquivos do OpenWA vão para `infra/`.
- Reescreve: `agent-work.ts` (2.862 linhas) vira uma tabela de passos com uma chamada de IA por turno, que devolve caminho, resposta, intenção de reunião e etapa do funil. As ações, os carregadores e as telas também.
- Não leva: todo o Chatwoot, o kit de atendimento, o chat de teste antigo e o provedor `test`, `notice_optins`, o seguimento de 0207 (as Retomadas de F12 o substituem; até lá, o OneJur não escreve de novo a quem parou de responder, seção 8.1), as colunas de fila.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado:
  - `msg.waits`, `msg.conversation_flow`, `msg.authorizations` (o registro das autorizações, com o envio de transmissão desligado até o parecer: D35);
  - as marcas `conversas`, uma por conversa e uma por sala;
  - as fontes de tempo (a janela fechando, a longa espera, a mensagem para depois, a reunião sem decisão, o próximo aviso);
  - os tipos de atenção: conversa esperando a equipe, resposta do OneJur esperando "Enviar", reunião sem decisão, mensagem para depois que não saiu, modelo recusado pela Meta, número desligado;
  - os tipos do registro.
- Tipos de trabalho: `msg.send`, `fetch_media`, `send_scheduled`, `sync_profile`, `templates_sync`, `turn`, `data_check`, `question`, `signature_link`, `client_notice`, `meeting_reminder`, `push`, `staff_notice`, `suggest`, `attendant_test`.
- Telas:
  - `/atendimento`: lista, fio incremental, o campo (nota, citação, respostas prontas, Sugerir, Enviar depois, modelos, arquivo), a ficha, segurar e passar, salas, som, Web Push;
  - `/atendente`, com cinco abas e o celular de teste;
  - o cartão do WhatsApp em Conexões, com "Desligando" enquanto o fornecedor responde, o que corrige o "Conectado" depois de desligar;
  - `/settings/mensagens`;
  - o passo Canais do passo a passo.

**Testes e orçamentos.**

- HMAC sobre o corpo cru antes de ler, e a entrega sem assinatura recusada.
- O simulador nunca chega ao fornecedor.
- A janela de 24 horas decidida no banco, com o caminho que a D55 escolher para os avisos do processo fora dela (o OpenWA, só os tipos de AT-058, no horário dos avisos e dentro da cota do dia, com o risco aceito e registrado pelo escritório; ou o e-mail com o link do cliente), construído dentro dos dias de F4.
- Reservar e depois enviar, nunca duas vezes.
- Uma chamada de IA por turno, com a instrução unida; se a U7 for não, as antigas adaptadas, até a avaliação de F9 (4.7).
- O teste da regra do nome do escritório.
- Apagar a pessoa alcança as conversas e as saídas dos turnos (D10).
- Jornadas no simulador: mensagem, turno e resposta; ligar e desligar; aviso; reunião; indicação; sala.
- Orçamentos: o atendimento com a casca mais 120 kB; o fio busca só depois da última mensagem; nada digitado se perde.

**Pronto quando:**

1. um cliente escreve para o número do escritório (simulado; um número de teste no OpenWA só com a prévia hospedada da U8, senão na homologação, em F9);
2. o OneJur responde como o assistente virtual do escritório, encaminha por área, pede os documentos e abre o caso;
3. a equipe vê o que espera, assume a conversa, anota e conversa nas salas;
4. o cliente recebe os avisos dos fatos de F3, também fora da janela de 24 horas pelo caminho da D55, e para com SAIR; os avisos de audiência e de protocolo entram no pronto de F6, que grava esses fatos.

**Dias:** 30 a 45. Os blocos do atendimento, menos a entrada do passageiro, quem viajou junto e o aviso do voo (F13: 0,5 a 1, do roteiro de 2 a 3,5), as Retomadas (F12) e a conferência de mensagem, que F2 constrói e o atendimento só aplica (0,5 a 1, seção 7.2), mais 2 a 3,5 de itens em aberto: a regra do nome do escritório, o registro de autorização e o apagamento das conversas.

**Depende de:** F1, F2, F3.

**Em paralelo com:** F3 (parte), F5, F6, F8.

### F5 · Peças e biblioteca

**Objetivo.** A peça escrita pelo OneJur a partir do que ele sabe, e a biblioteca do escritório:

- o portão: citações cobertas, mascaramento, nada a completar;
- a aprovação uma vez, pelo advogado ou pelo OneJur, conforme a autonomia do escritório;
- a peça emitida no papel timbrado;
- a biblioteca, com as fontes e os modelos por uso, área e módulo, e os modelos feitos de um documento;
- as peças do processo e os fatos da inicial que o cliente confere.

**Domínios e grupos de paridade.** `ia-pecas-autonomia` 1.E, 1.F e 1.G.

**Leva e reescreve.**

- Leva: `packages/knowledge`; `lib/library/{docx,imports,firm-record,firm-paper,powers,scope}`; o papel timbrado e a medida de `packages/documents`; os modelos e as fontes como dado.
- Com mudanças: as instruções montadas com o estável primeiro; o mascaramento inteiro em TypeScript, com os nomes do caso vindos de casos; o escritor de Word numa rota do servidor; a fonte Unicode no PDF.
- Reescreve: o SQL das peças, da biblioteca e dos pedidos de modelo. Onde a regra é do código (o portão, o mascaramento, a chave da fonte, a montagem dos fatos), vira comandos em TypeScript.
- Não leva: as cópias SQL do leitor de fontes, o portão e o mascaramento em SQL, `case_draft_to_work`, a sondagem do caso enquanto o modelo escreve.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: a situação de cada peça, que entra no `case_state`; as marcas `pecas` (do caso) e `biblioteca`.
- Os tipos de atenção: peça esperando advogado; algo a completar; fontes sem cobertura; peça desistida; peça do processo para decidir protocolar ou segurar; fatos corrigidos pelo cliente; pedido de modelo com perguntas, pronto ou recusado; citação de modelo sem fonte.
- Os tipos do registro: peça escrita, aprovada pelo OneJur, reescrita; modelo feito de um documento; procuração emitida; dossiê; fatos da inicial escritos para o cliente.
- Tipos de trabalho: `lawsuits.piece_write`, `piece_revise`, `piece_check`, `piece_issue`, `piece_facts_write`, `piece_facts_tell`, `piece_facts_remind`, `docs.model_import_transcribe`, `model_import_mark`, `model_import_save`, `model_import_expire`.
- Telas: a aba de peças do caso (editor, prévia com o hash, diferenças, fontes, parecidas, o que falta, ajustes, seguir a escrita pelas marcas, com o texto parcial que o trabalhador grava, sem sondagem: a peça leva minutos e roda no trabalhador, fora da exceção da regra 6), `/biblioteca`, o painel do pedido de modelo (o mesmo do passo a passo de F1), `/admin/conteudo`.

**Testes e orçamentos.**

- O portão como regra pura, com testes adversários.
- O mascaramento contra grafias variadas: uma marca inventada ou mudada impede a aprovação.
- O leitor de citações falha fechado.
- A aprovação acontece uma vez, sobre a versão e o hash que o advogado leu, ou pelo OneJur pelo mesmo portão.
- O PDF escreve todos os caracteres.
- Jornadas: da peça pedida ao PDF; a devolução com nota; a aprovação pelo OneJur; o modelo com perguntas; uma versão de módulo publicada chegando a um caso.

**Pronto quando:**

1. para um caso com os documentos aceitos e o relato aprovado, o OneJur escreve a petição inicial;
2. o advogado revisa e aprova, ou o OneJur aprova, se o escritório deixou;
3. o PDF sai no papel do escritório, sem marca nem código do OneJur, porque a peça é do escritório (seção 2);
4. a biblioteca guarda as fontes e os modelos do escritório.

**Dias:** 23 a 35. Os blocos de peças e biblioteca, sem o que outros domínios contam, com o mecanismo que F5 constrói e os domínios só usam (os fatos do cliente no link e o painel de envio dos passos, 3,5 a 4,5, seção 7.2), mais o conteúdo padrão do console (0,5 a 1) e a fonte Unicode (0,5 a 1).

**Depende de:** F2, F3; F4 na parte final, os envios: o aviso dos fatos da inicial ao cliente (`lawsuits.piece_facts_tell`) e o lembrete (`lawsuits.piece_facts_remind`) saem por `msg.send` e pelo catálogo de avisos de F4.

**Em paralelo com:** F4, F6.

### F6 · Tribunais, publicações, prazos, audiências e protocolo

**Objetivo.** Tudo o que vem depois de a ação existir:

- a referência dos tribunais;
- a captura do DJEN, com uma leitura por publicação;
- os prazos contados pela regra;
- as audiências e sessões, com a agenda do Google;
- o andamento e o resultado;
- o pacote de protocolo montado por sistema e assinado onde o tribunal pede o arquivo assinado (custódia 1);
- o envio pelo canal do tribunal (MNI com simulador, tribunal de teste) ou pela forma que o advogado escolheu: o navegador do OneJur com a custódia 2 e o código pedido a cada lote, a extensão na sessão do próprio advogado, ou à mão com o guia. Sempre o lote que o advogado aprovou, e nunca duas vezes.

**Domínios e grupos de paridade.** `tribunais-prazos-protocolo` REF, PROC, PUB, PRZ, AUD, AND, PROT, FORMA, TESTE, CONF e OPER. A jurimetria (JUR) fica em F13. Os consoles de referência de `operador-plataforma` 1.M entram aqui, com os PSC e os limites de arquivo (as companhias vão a F13). De `identidade-escritorio`, o fim das custódias: autorizar o OneJur no PSC e selar o login de tribunal depois da escolha da forma, sobre o cofre de F1.

**Leva e reescreve.**

- Leva:
  - `packages/courts`, `psc`, `calendar`, `indices`;
  - as regras `deadlines` (`prazo-v3`), `sessions`, `outcome` (com `decodeEntities`), `judgment`, `paths`, `forum`, `proceedings` e `state-count` (`inscricao-suplementar-v1`: quem assina num estado onde não tem inscrição na OAB, TB-020a);
  - os dados de referência das migrações como sementes: tribunais, sistemas, comarcas de GO, unidades do TJGO, foros do TJRJ, o calendário do TJGO de 2026, atos, regras de sustentação, PSC, TPU, sistemas de tela com as notas das regras lidas;
  - as instruções das 9 tarefas como dado.
- Com mudanças: o robô de tela (`lib/court-robot/*`); a extensão (`lib/court-extension/*`) com o nome novo; o navegador como processo da raia browser; as partes puras de publicações, prazos, audiências, valores, sessões, ficha e fila do protocolo, e do tribunal de teste.
- Reescreve:
  - cerca de 450 funções SQL (46 mil linhas) viram 130 a 150;
  - `filing_blocker`, `filing_package_hold`, `mayBeAtCourt`, `screenStanding` e as 29 `reading_*` viram código;
  - os gatilhos de reação (20 em `proceedings`, 11 em `publications`, 9 em `hearings`) viram comandos e trabalhos;
  - `filing-card.tsx` (1.561 linhas) se divide por parte.
- Não leva: os pulsos por hash, os interruptores de ambiente que valiam em produção, a credencial do MNI no ambiente, a batida que ninguém lia, as correções de dado que rodaram uma vez. A credencial do MNI (`idManifestante` e `senhaManifestante`, ou um certificado cliente do TLS) sai do ambiente para o cofre só quando o tribunal a concede ao escritório como entidade (procuradoria): fica selada como conexão do escritório do tipo `mni.<tribunal>`, por uma porta própria do cofre, a única que aceita o campo da senha do manifestante. Nunca é o login pessoal de um advogado: um tribunal cujo MNI pede o CPF e a senha do advogado fica fora até o dono decidir. O certificado cliente do TLS entra só se for o e-CNPJ A1 do próprio escritório, do mesmo CNPJ, pela mesma porta (D53, decidida em 2026-12-15).

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado:
  - o estado da ação em `lawsuits.lawsuits`: o que segura o pacote, o próximo prazo, a próxima audiência, o estado da leitura;
  - as marcas `publicacoes`, `prazos`, `audiencias`, `protocolo`, `processos`;
  - as fontes de tempo;
  - os tipos de atenção: publicação a triar, ciência devida, publicação de prazo sem prazo, prazo a confirmar ou rever, prazo vencido, prazo trazido que talvez repita, audiência sem resultado, cliente sem aviso, agenda perdida, limite de sustentação, sistema a aprovar, comarca a conferir, classe de caso de área, fato de resultado, caminho da sentença, leitura do tribunal que falhou, autorização em nuvem faltando ou vencendo, login de tribunal recusado, falta quem assina num estado (TB-020a), pacote pronto esperando o advogado, protocolo que voltou, vez do advogado no lote, forma a escolher, consulta pendente, DJEN fora do ar, e, para o operador, o calendário do ano seguinte que falta (abre em novembro quando falta o calendário do ano seguinte de um tribunal com prazos em aberto, e fecha quando ele é carregado);
  - os tipos do registro.
- Tipos de trabalho: as linhas F6 da tabela da seção 4.5, mais `filing.browser_batch`, `filing.login_check`, `filing.batch_notice` e `filing.lookup_djen`: um protocolo `unknown` há mais de uma hora, ou protocolado sem número, recebe o número do primeiro ato do DJEN que bate tribunal, autores, parte contrária e dia, só com correspondência única, para todo escritório; o casamento pela companhia aérea fica no contrato do módulo (F13).
- Telas: o cartão Processos; publicações (lista e cartão); prazos; as fontes de audiências e sessões para a Agenda; `/protocolo`; o cartão e o guia do protocolo; o painel da extensão; a forma de protocolar nos passos a passo e nas configurações (do escritório e de cada advogado); a autorização da assinatura em nuvem e o login de tribunal do advogado; `/admin/calendario`, `/admin/tribunais` (sistemas, unidades, sistemas de tela, PSC, a saúde da captura do DJEN por inscrição em todos os escritórios, a vigia do DJEN com os sinais de troca de sistema, o raio-x pela OAB e, se a D28 a mantiver, a política da triagem); as ferramentas do escritório de teste e o tribunal de teste (`/t/[token]`).

**Testes e orçamentos.**

- Nunca duas vezes: `unknown` nunca reservado de novo; `sending` antes do aperto; um pacote que pode estar no tribunal nunca é dito pronto; na procura do número pelo DJEN, com dois candidatos, nada é tomado.
- O ambiente do app e o do `worker` não têm chave privada da custódia 2, e um selo feito pelo app só abre no `navegador` (conferido também pelos nomes dos segredos de cada serviço, em F9).
- O `seal` geral do cofre continua recusando `senha`; só a porta do MNI aceita o campo da senha do manifestante (D53).
- A regra das 5 causas por estado (`inscricao-suplementar-v1`) em testes de tabela, com as ações do mesmo plano contadas.
- O código por lote é selado por 2 minutos, com 3 tentativas, nunca pelo WhatsApp.
- A extensão abaixo da versão mínima não recebe trabalho.
- Um captcha para o lote.
- A regra de prazos em testes de tabela.
- O DJEN idempotente pelo hash: uma listagem inteira ou erro.
- Revisão dupla das custódias, do banco e do app em separado, e de novo depois das correções (lição das revisões de S10).
- Jornadas: publicação, prazo e confirmação; audiência, guia e resultado; pacote, protocolo no tribunal de teste e recibo; um lote do navegador contra páginas dublê; autorizar o OneJur no PSC (simulador) e encerrar a custódia 1; dar, conferir e encerrar o login de tribunal (a custódia 2).

**Pronto quando:**

1. um advogado escolhe a sua forma de protocolar e, se escolheu o navegador do OneJur, dá o seu login de tribunal, que fica selado;
2. o OneJur monta o pacote no sistema do tribunal do caso, com os assinantes que a regra das 5 causas por estado nomeia;
3. o advogado aprova o lote e o protocolo acontece pela forma escolhida (em desenvolvimento, contra páginas dublê e o tribunal de teste; nos tribunais reais, depois da sessão com um advogado, que espera o dono);
4. as publicações do DJEN das inscrições do escritório chegam, cada uma lida uma vez (em desenvolvimento, pelo dublê ou por respostas gravadas com gente inventada; a primeira leitura real é na produção, item da lista de ir ou não ir);
5. os prazos são contados pela regra e confirmados conforme a autonomia;
6. as audiências vão para a agenda, e o cliente recebe os avisos de audiência e de protocolo, também fora da janela de 24 horas, pelo caminho da D55.

**Dias:** 29 a 53. Os blocos de tribunais, menos a jurimetria (F13), a tela da Agenda (F7) e a abertura pelo DJEN do módulo, que F13 conta (1 a 2), mais os consoles de referência do operador (0,5 a 1) e 3 a 5,5 de itens em aberto: as lacunas das regras do resultado, os sistemas do TJRJ (o juizado da Capital vai ao eproc em 2026-12-10) e os calendários forenses do ano corrente e do seguinte de cada tribunal com escritório ativo, condição de lançamento (o do ano seguinte assim que o tribunal o publica; até lá, a contagem diz que supôs, e a atenção do operador abre em novembro). As sementes que vêm do ONE cobrem as comarcas e as unidades de GO, os foros por bairro do TJRJ e a leitura dos atos do TJGO, do TJRJ e do TJSP. Cada estado novo do primeiro escritório (D54) soma cerca de 1,5 a 3 dias [e]: a tabela das comarcas (0,5), as unidades a partir dos atos do tribunal (0,5 a 1,5), os calendários forenses do ano corrente e do seguinte (0,25 a 0,5) e a leitura dos atos escritos antes de automatizar a tela (0,25 a 0,5).

**Depende de:** F1, F2, F3; F5 para o pacote, que leva a petição; F4 na parte final, os envios: os avisos de audiência e de protocolo ao cliente (`msg.client_notice`, pronto 6), os tipos da raia `send` desta fase (`filing.access_ask`, `filing.lookup_ask`, `filing.wait_reminder`, `filing.batch_notice`, `lawsuits.ack_notice`, `lawsuits.hearing_ask_result`) e as mensagens da audiência à equipe saem por `msg.send` de F4.

**Em paralelo com:** F4, F5 (no começo: a referência, o DJEN, os prazos e as audiências não esperam F5), F8. Depois de F5, F6 tem duas sessões (seção 11).

### F7 · O trabalho do dia

**Objetivo.** As telas de quem trabalha no escritório todo dia:

- o Hoje e o centro do cabeçalho, que leem as mesmas linhas do que espera uma pessoa;
- a Agenda composta;
- as Aprovações;
- o Trabalho do OneJur.

**Domínios e grupos de paridade.** `trabalho-gestao-equipe` 1.1, 1.2 (as telas), 1.4, 1.5 e 1.6.

**Leva e reescreve.**

- Leva: `lib/home/today.ts`, `lib/agenda/{calendars,ics,agenda}.ts`, `lib/one-work/{work,estimates}.ts`, o `pending.test.ts` como especificação dos grupos e de quem vê, a instrução de `inicio.resumo_noite`.
- Reescreve: `home-view.tsx` (1.046 linhas) vira partes do servidor com ilhas pequenas; a Agenda, as Aprovações, o Trabalho do OneJur e o centro do cabeçalho também.
- Não leva: `homeTiles`, `attentionGroups`, `somethingForMe`, `one-work-line.tsx`, a ação `readPendingCenter` com o seu relógio de 60 s, as leituras repetidas.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: `ops.work_months`; as marcas `atencao`, `tarefas`, `ledger`.
- Tipos de trabalho: `work.morning_email`, `ops.work_rollup` e o resumo da noite na raia interativa, em transmissão pela requisição (a exceção da regra 6 nova, E5).
- Telas:
  - `/inicio`;
  - o centro do cabeçalho;
  - `/agenda`: os calendários de prazos, audiências, sessões, publicações e reuniões, e os de tarefas e conteúdo quando F11 e F12 chegarem; os modos, as pessoas, adicionar, o painel do dia, a lista de audiências, o link ICS, o e-mail da manhã;
  - `/aprovacoes`;
  - `/trabalho-do-onejur`.

**Testes e orçamentos.**

- O número do cabeçalho é igual à lista, e "Para conferir" aparece mas não conta.
- Cada parte falha sozinha: o Hoje nunca cai inteiro.
- O estado vazio diz que o OneJur espera o primeiro caso.
- Uma aba parada e visível lê a marca uma vez por minuto com o socket e três vezes sem ele; escondida, não lê nada; nenhum outro pedido.
- O início com a casca mais 60 kB; o tempo de servidor do início no 95º percentil abaixo de 300 ms na homologação [a: meta da revisão, a medir em F9].

**Pronto quando:** uma pessoa abre o Hoje e vê só o que ela faz ou decide, o que o OneJur fez, a agenda de prazos, audiências e reuniões, e decide o que o escritório pediu para conferir.

**Dias:** 9 a 14,5.

**Depende de:** F2, F3, F4, F6.

**Em paralelo com:** F8 e a preparação de F9.

### F8 · O site público e a marca

**Objetivo.** O site público estático na borda, sem MUI:

- as páginas legais com o texto publicado, ou "ainda não publicado";
- o contato, a ajuda e o blog como artigos do operador;
- a busca;
- o logo provisório;
- o nome em todos os textos.

**Domínios e grupos de paridade.** `site-publico-marca` 1.A a 1.J. A máquina do catálogo e o teste do nome são de F0.

**Leva e reescreve.**

- Leva: `matchPublicPath`, `localizeHref`, `lib/seo.ts`, `JsonLd` e `BreadcrumbJsonLd`, `product-examples.ts`, as regras dos formulários públicos e do descadastro, as 315 chaves do grupo `marketing` com o nome trocado e os textos vencidos corrigidos, os testes de ponta a ponta do site.
- Com mudanças: os 37 arquivos de componentes em uso viram componentes de servidor em Tailwind (o acordeão vira `details`, a gaveta vira `dialog`, o `Parallax` perde o GSAP); `logo.tsx` com a arte nova; `LegalDocument` com os dois estados; as leituras viram SQL no servidor, sem cliente anônimo.
- Reescreve: o layout raiz do site, o `sitemap` e o `robots`, as skills `marketing-page` e `marketing-verify`, `.claude/rules/marketing.md` (a linha do protocolo, "filing is assisted: the lawyer reviews and files with their own login", já não bate com as decisões de 2026-11-05 e 2026-11-20 e passa a dizer: o site nunca diz que um passo é automático quando um advogado o decide, e descreve o protocolo pelas três formas e pelo canal oficial do tribunal, como o escritório escolhe; D13), os ganchos do site e um `DESIGN.md` só com as linhas que valem.
- Não leva: os 15 arquétipos sem uso, `green.css`, `orange.css` e `purple.css`, os comentários do blog, `news` e `members`, o GSAP com as cinco skills, `formik` e `yup`, `SEO.md`, `TRACKING.md` e `HOME-COPY.md`, os modelos de e-mail com "FlyeeClub", `marketing-shots.mjs` (capturava as telas de demonstração para o `ProductShot`, que sai com os arquétipos); a atribuição, as conversões, o cupom, a moeda, a lista de espera e a newsletter, se o dono concordar (D5 e D13; se ele mantiver a lista e a newsletter, elas voltam aqui, com mais 1 a 3 dias).

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: as etiquetas `site:artigos`, `site:configuracao` e `site:termos`, que os comandos do operador movem para regerar as páginas.
- Tipos de trabalho: `pub.contact_notice` e, se houver lista, a classe `pub.leads` de `ops.retention`.
- Telas: o início (sem piloto, com as três formas de protocolar), as páginas legais, contato, ajuda, blog (os links ficam escondidos até o primeiro artigo), a 404 que volta ao site, o cartão social; `/admin/site` (estágio, empresa, canais de suporte), `/admin/artigos`, `/admin/leads`.

**Testes e orçamentos.**

- 115 kB de JavaScript, 20 kB de HTML e 15 kB de CSS por página pública; nenhuma chave do catálogo no HTML.
- Um `h1` por página e uma descrição única por página indexada, com teste.
- Os dados estruturados pelo componente.
- O axe sem violação crítica, a regra de texto e o teste do nome.
- 404 e redirecionamento de verdade.
- A regeneração que falha mantém a última versão boa.

**Pronto quando:** o site é gerado e servido localmente, com os textos legais publicados (ou "ainda não publicado"), o contato que fala com a equipe e um artigo publicado pelo operador; aberto a qualquer pessoa, no domínio, em F9, quando o dono der o domínio.

**Dias:** 19,5 a 31. Os blocos do site, menos o catálogo (F0) e a lista de espera, mais 0,5 de itens em aberto. A medição com consentimento antes (0 a 1,5) fica na faixa até a D13 ser respondida: o inventário do site recomendou nenhuma no lançamento, e a recomendação não é do dono.

**Depende de:** F0, F1; o sim ao canvas da D2, que inclui o início do site público; e, antes de F8, as páginas públicas do código antigo capturadas nas três larguras da skill `marketing-verify`, numa pasta fora dos dois repositórios (`C:\AppsProjects\_site-one-2026-12-08`), para comparar depois: o código antigo serve o site sem banco.

**Em paralelo com:** F2 a F7.

### F9 · Ir ao ar

**Objetivo.** A produção e a homologação em São Paulo, e tudo o que precisa estar de pé antes de o primeiro escritório real entrar:

- o fluxo único publicando app e trabalhador juntos;
- as cópias fora do fornecedor e o ensaio de restauração;
- os alertas;
- a caminhada cronometrada;
- a lista de ir ou não ir;
- as contas do dono no lugar.

**Domínios e grupos de paridade.** `plataforma-engenharia`: entrega hospedada, cópias, alertas, jornadas e tempo na tela. `operador-plataforma` 1.I (a tela das cópias). De `trabalho-gestao-equipe`, a saída da carteira inteira (TR-057), com as folhas que existem no ar.

**O que faz.**

- A organização Pro com produção Small e homologação Micro, criadas a partir das migrações, com ES256, os tipos novos de chave, o SMTP do Resend, os modelos de e-mail do login em pt-BR, os endereços de retorno e o emissor do TOTP.
- O projeto Vercel Pro em `gru1`, sem ligação com o GitHub do lado da Vercel: o Node pelo `engines.node` 24.x de todo `package.json`; a vigia como rota agendada que confere `CRON_SECRET`, ou como Schedule com alvo de função; `deploymentId` igual ao commit no `next.config`, com a Skew Protection ligada; a homologação como ambiente próprio do mesmo projeto, atrás da autenticação da Vercel e com `noindex`, com o desvio de proteção para automação (o segredo como `x-vercel-protection-bypass` na URL de cada webhook de fornecedor e nas jornadas, ou um endereço de webhooks fora da proteção) e o acesso de quem testa por um link compartilhável ou pela proteção por senha (3.2), e a configuração do navegador escrita pelo servidor em tempo de execução, para que um build sirva os dois ambientes; o job `entregar`, de 10 a 15 minutos.
- Os serviços de produção no VPS (`worker`, `navegador`, `render`, `copias`) e o `worker` da homologação, com o `navegador` e o `render` menores, sob demanda e um por vez com os do desenvolvimento (4.5), que o `entregar` troca junto com os da produção; os segredos por serviço, a comparação dos nomes dos segredos de cada lugar (nenhum serviço além do `navegador` tem `COURT_LOGIN_KEYS`) e os limites de memória de cada ambiente, de `budgets.json`. Se a soma dos três ambientes não couber na parte combinada com o Orkestree, a produção vai antes para um servidor próprio (D48).
- O `pg_dump` noturno, a sincronização dos arquivos, o registro dos apagamentos no balde, o ensaio mensal, os alertas dos dois lugares, inclusive uma inscrição ativa sem leitura do DJEN além de `late_hours`, ou com falha repetida, e as falhas do app contadas pelo `onRequestError` (4.5).
- A primeira integração hospedada com os fornecedores em sandbox e na homologação: o webhook do Asaas, a assinatura do cliente na ZapSign ou na D4Sign, um número de teste no OpenWA, o PSC (quando a D54 o pediu e o cadastro já saiu), as chamadas pelo desvio de proteção da Vercel, e as correções que ela pedir (vai para F3 se a U8 trouxer a prévia hospedada).
- As cinco jornadas e a caminhada cronometrada na homologação (computador e o perfil de celular de gama média), e a carga sintética: um escritório de 5.000 casos, e 50 escritórios para o trabalhador. O e-mail real das telas de entrada, pelo SMTP do Resend.
- Os calendários forenses do ano corrente e do seguinte de cada tribunal com escritório ativo carregados (o do ano seguinte assim que o tribunal o publica), e as sementes dos estados do primeiro escritório (D54).
- Os conjuntos de avaliação das tarefas de IA rodados com a chave de produção, sob um teto de gasto, antes do primeiro escritório, nos dois ramos da U7: uma versão unida de instrução só é publicada, ou fica em vigor, se passar; sem a U7, as antigas adaptadas valem até ela passar (4.7).
- A saída da carteira inteira (TR-057): clientes, casos, processos, prazos, audiências e o índice dos documentos numa planilha, para quem decide pelo escritório, com o segundo fator; as folhas dos livros e do módulo entram com F10 e F13.
- O bloqueio de 72 horas (D14) e os valores da cota de IA (D7).
- Os textos legais publicados como versão 1, duas contas de operador com fator, os e-mails de login saindo do domínio.
- A medida 15 da seção 13.1: uma entrega `--prebuilt` no Pro de um commit de outro autor, para manter ou tirar a regra do autor dos commits.

**Tipos de trabalho e telas.** `ops.dump`, `ops.files_sync`, `ops.erasure_log`, `ops.restore_drill`, `ops.metrics_read`, `ops.health_probe`, `ops.alert_email`; a tela das cópias e a saúde no início do console; o botão "Levar a carteira inteira".

**Testes e orçamentos.** Na homologação: as cinco jornadas verdes; os orçamentos de viagens e de JavaScript cumpridos no host de verdade; um ensaio de restauração passado; um alerta de cada lugar recebido pelo operador; um alerta de falha do app recebido (uma rota que responde 5xx de propósito); um webhook de fornecedor e uma jornada que passam pela proteção da Vercel; uma entrega que falha de propósito não promove nada; nada salvo de uma carteira que não pôde ser lida inteira.

**Pronto quando:** a lista de ir ou não ir (seção 8.1) está verde, e o operador cria o primeiro escritório real na produção, que faz o seu passo a passo e tem a sua primeira conversa atendida. Depois do ar, um marco próprio, que leva semanas de tribunal: o primeiro caso protocolado, e a primeira publicação, o primeiro prazo e a primeira audiência tratados.

**Dias:** 14 a 24. Entrega hospedada 1 a 1,5; cópias, restauração e alertas 4 a 6; a tela das cópias 0,5 a 1; jornadas e tempo na tela 1,5 a 3; o trabalho próprio de ir ao ar (projetos, Auth, domínio, carga, a avaliação de IA com a chave de produção, o desvio de proteção, lista) 4 a 7; a saída da carteira inteira, vinda de F11, 1 a 1,5; a primeira integração hospedada com os fornecedores, 2 a 4 [e].

**Depende de:** F1 a F8; as contas e decisões do dono (seção 8).

**Em paralelo com:** o fim de F7.

### F10 · Financeiro

**Objetivo.** Os livros do escritório, os honorários e custos do caso, o dinheiro do cliente, os relatórios e o fechamento, o contador, e os lembretes de cobrança em nome do escritório, com a linha do dinheiro intacta: o OneJur lê, calcula, prepara e avisa, e nunca move dinheiro nem cria cobrança.

**Domínios e grupos de paridade.** `financeiro` FIN1 a FIN91, com os lembretes (FIN33 a FIN40) que o inventário de trabalho também listava.

**Leva e reescreve.**

- Leva: `boleto.ts`, `payout.ts` (`repasse-v1`), `finance.ts`; os leitores de extrato e de contas antigas no navegador; os textos e as regras puras de recibos, prestação, relatórios, contas, lembretes e honorários; as seis instruções como dado; o modelo de e-mail do contador; cerca de 950 chaves.
- Com mudanças: as regras que hoje vivem em SQL, ou em SQL e TypeScript, viram uma regra pura versionada cada: `conciliacao-v1`, `exito-v1`, o honorário por ato, multa e juros pelo contrato, `cobranca-v1`, `serie-v1`, `fechamento-do-mes-v1`, `guarda-v1`. O que espera nos livros vira linhas guardadas. O nível de leitura passa a ser calculado uma vez por transação. Os termos de honorários e os centros de custo passam a ser por área e tipo de caso, para todo escritório, e os do módulo só pelo contrato dele (FIN-A1 e FIN-A2, com canvas).
- Reescreve: cerca de 145 funções (12 mil linhas de SQL); as telas (cerca de 7.500 linhas); `load-finance.ts`, que vira uma leitura por parte, paginada.
- Não leva: `fetchAllPages`, as colunas e reservas de fila dos livros, os ajudantes por número, o espelho em SQL das palavras de dinheiro do cliente, a lista à mão de `discard_file` (vira chave estrangeira com `on delete restrict`), os 29 gatilhos da visita.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: `fin.account_state`; as marcas `financeiro` e `dinheiro`; cerca de 13 tipos de atenção; os instantes `remind_next_at`, `due_on` e o dia 25.
- Tipos de trabalho: `fin.decide_lines`, `categorize_lines`, `issue_client_paper`, `split_release`, `bill_reminder`, `series`, `close_months`, `accountant_package`, `fees_on_contract`, `success_fee`, `act_fee`, `release_received`, `reconcile`, e as classes de `ops.retention`.
- Telas: o início e a configuração dos livros, lançamentos, conciliação, contas, repasses, relatórios, a aba do dinheiro no caso, as seções "Valores do seu processo" e "Recibos" no link do cliente, Adicionar, o painel do lembrete, o cartão "Valores em atraso" do Hoje.

**Testes e orçamentos.**

- O lint da linha do dinheiro, simétrico, e o teste de catálogo `fin` contra `billing`.
- Nenhuma coluna de credencial bancária.
- A divisão do alvará soma exatamente o que chegou (`check`).
- Jornadas: extrato, decisão, conta liquidada e recibo; alvará, divisão, repasse lido e prestação; o lembrete pelo simulador; o fechamento do dia 25.

**Pronto quando:**

1. quem decide pelo escritório abre os livros e dá os níveis de leitura;
2. um extrato importado é conciliado pelo OneJur;
3. a conta do cliente vira recibo;
4. um alvará é dividido e prestado;
5. o cliente recebe o lembrete do honorário combinado, no nome do escritório, com o Pix do escritório.

**Dias:** 20,5 a 31.

**Depende de:** F3, F4, F6, F7.

**Em paralelo com:** F11, F12, F13.

### F11 · Gestão e equipe

**Objetivo.** O que o escritório usa para se organizar:

- as Tarefas e os POPs;
- os Números;
- a Controladoria e as Metas;
- o Time na parte de pessoas (vínculos, admissão pelo documento, saída e fim do acesso);
- a Folha;
- as Vagas com a página pública;
- o resumo semanal.

**Domínios e grupos de paridade.** `trabalho-gestao-equipe` 1.3, 1.7, 1.8, 1.9 (a parte de pessoas), 1.10, 1.11 e 1.13.

**Leva e reescreve.**

- Leva: `tasks.ts` (`tarefa-v1`), `hiring.ts` (`vaga-v1`, a cópia em SQL sai), `stock.ts` (`estoque-v1`), o quinto dia útil da folha, `pdfWithoutImages`, o leitor de Word, as leituras de admissão, folha e currículo com as suas instruções.
- Reescreve: as telas (`vagas-view.tsx` 1.275 linhas, `folha-view.tsx` 955, `pops-view.tsx` 846); as 2.220 linhas de SQL de tarefas e POPs e as de equipe, folha e vagas, que viram comandos.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado: as marcas `tarefas` e `equipe`; os tipos de atenção e do registro do domínio.
- Tipos de trabalho: `work.pop_on_case_open`, `end_access`, `resume_read`, `weekly_digest`, `docs.take_back_upload` (equipe, folha, seleção); as leituras de IA na raia interativa; `work.task_from_conversation`.
- Telas: `/tarefas`, `/tarefas/pops`, `/numeros`, `/controladoria`, `/controladoria/metas`, `/equipe` (pessoas), `/equipe/folha`, `/equipe/vagas`, `/vaga/[token]`.

**Testes e orçamentos.**

- A seleção: nada que a Lei 9.029/1995 e a LGPD proíbem chega à IA ou à vaga; sem nota nem ordem; só uma pessoa move um candidato.
- O salário nunca aparece no Time, numa conversa ou no Hoje de outra pessoa.
- Os limites declarados uma vez: o título e as notas da tarefa (hoje 400 e 5.000 na ação, contra 160 e 4.000 no banco [m]).
- Nunca uma média de menos de cinco.
- Jornadas.

**Pronto quando:** o escritório organiza o trabalho em tarefas e POPs, com o OneJur aplicando o POP de abertura; vê os números e as metas; fecha a folha; publica uma vaga e recebe currículos lidos pelo OneJur.

**Dias:** 18,5 a 29. Os blocos da gestão, menos a saída da carteira inteira, que vai a F9 (1 a 1,5), mais 2 a 3 de itens em aberto: a tarefa proposta pela IA a partir de uma conversa e o passo "avisar o cliente" num POP.

**Depende de:** F7, F10 (a folha escreve contas pelo `index.ts` dos livros).

**Em paralelo com:** F12, F13.

### F12 · Marketing e CRM

**Objetivo.** O Funil, as Retomadas, os Segmentos, a origem do lead e o pedido de indicação, os Resultados por canal com o canal dos custos, o Conteúdo com as Artes, o site de cada escritório e o Radar geral.

**Domínios e grupos de paridade.** `marketing-crm` 1.1 a 1.8 e 1.10. Pessoas está em F3; os leads do próprio OneJur, em F8. Mais o que as frentes deixaram para a versão nova:

- As regras das Artes dos commits 73787cca e 4ab3efcb:
  - um número citado nunca fica sozinho numa linha;
  - os textos dos cartões começam numa coluna só, ao lado do título de cartão mais largo;
  - o nome do arquivo é cortado na última palavra inteira até 40 caracteres;
  - um rótulo que toma duas linhas é recusado;
  - o hash do slide inclui a versão do leiaute, de modo que uma mudança de leiaute redesenha tudo;
  - os limites: rótulo 24; texto do cartão 46 sob um número, 31 sob uma palavra de até 7 letras e 29 com 8.
- As regras do Conteúdo: a pauta escreve cada texto no tamanho que cabe; os tamanhos são medidos juntos; as palavras do título são medidas pela largura, com a pontuação; a mudança de um advogado zera as rodadas da arte; o encaixe é conferido no código antes da arte.
- As correções do Site: a rota "o escritório ainda não atende" carrega o assunto; o plural certo de um funil de uma pessoa.

**Leva e reescreve.**

- Leva: `packages/site`, `presence` e `radar` (com os NOTICE); `publicity.ts`; `lib/content-art/*` com `widths.json` preso ao hash da fonte Inter; `content-fit.ts`; as funções puras do funil, das retomadas, dos resultados e do site; a malha do mapa.
- Com mudanças: cerca de 13.400 linhas de SQL viram comandos que gravam a linha, a auditoria, a atenção, o registro e o trabalho; `clock/artes.ts` vira o tratador da raia render.
- Não leva: os arquivos do site no banco (vão para o disco da borda), as duas leituras paralelas do que se pergunta (uma só, `mkt.asked_topics`), o seguimento de 0207, as colunas de reserva.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado:
  - no cartão do funil: a etapa mais longe, a retomada e o seu próximo instante, o último movimento;
  - o ponto do funil e o estado do cliente na pessoa; o canal no caso (um vocabulário, com `site`);
  - o estágio e as versões do site; a versão da arte; os números do Radar por estado;
  - as marcas `funil`, `conteudo`, `site`; cerca de 11 tipos de atenção e 16 do registro.
- Tipos de trabalho: as linhas F12 da tabela da seção 4.5, mais `mkt.art_draw`.
- Telas: Funil (desenhado como funil), Retomadas, Segmentos, Resultados, Conteúdo com as Artes, Site (domínio, membros, artigos, diagnóstico, prévia), Radar; os nomes dos grupos no menu de listas de Pessoas (U4).
- Infraestrutura: a borda com TLS sob demanda (Caddy `on_demand_tls` com `ask` a um endereço do OneJur que confirma o nome) e a pasta dos sites no VPS, quando o dono der o domínio dos sites e o DNS curinga. Fica combinada com o `borda.sh` do Orkestree; foi escrita nos commits df7c2079 e a28105e3 e nunca aplicada.

**Testes e orçamentos.**

- O funil do mês monotônico.
- As regras das retomadas.
- Os segmentos nunca levam menor, quem recusou marketing, quem foi apagado ou caso de teste.
- A exportação com o segundo fator e registro, até 20.000.
- As regras das Artes como testes.
- O leitor de sites protegido contra SSRF.
- O site do escritório sem formulário, cookie ou rastreador.
- O Radar só com contagens e a amostra mínima.

**Pronto quando:**

1. o OneJur move os cartões do Funil pelo que a conversa registra, e as retomadas saem no horário;
2. a semana de conteúdo é planejada, escrita no tamanho certo e desenhada;
3. o advogado aprova;
4. o site do escritório é montado e publicado no subdomínio (no domínio do escritório pelo CNAME, quando houver).

**Dias:** 19,5 a 29. Os blocos de marketing sem Pessoas, mais 1 a 1,5 de itens em aberto. O vídeo da arte (3 a 4) só se o canvas W63iFtB3Pp6itELWnzqjhF tiver o sim antes desta fase; senão, depois.

**Depende de:** F3, F4, F7 e a parte de F10 que ele lê (as contas, para o canal dos custos e os Resultados por canal).

**Em paralelo com:** F11, F13; começa depois da parte de F10 que ele lê.

### F13 · O módulo Direito do Passageiro

**Objetivo.** O primeiro módulo como fatia e esquema próprios, atrás do contrato do registro:

- os fatos e as regras do caso do passageiro: qualificação, plano das ações, família na vara cível com o aceite, foro, valor, Tema 1.417 com o clima lido pelo OneJur, reclamação prévia, entrevista;
- os voos do caso pelo registro da ANAC (VRA) e pela FlightAware a pedido;
- a parte do passageiro no roteiro do chat (a entrada, quem viajou junto, o aviso do voo; o resto do roteiro vale para qualquer caso e fica em F3 e F4);
- a abertura de casos pelo DJEN;
- o acompanhamento de viagens e as mensagens ao passageiro, atrás da liberação do operador;
- a agência parceira com a sua área e a sua API;
- o mercado, a previsão e o Radar do módulo;
- o conteúdo e as instruções do módulo como versão 1;
- os consoles do módulo.

**Domínios e grupos de paridade.** `modulo-passageiro` 1.A a 1.K; de `atendimento-whatsapp` 1.3, só o que é do passageiro (AT-039 a entrada, AT-044 quem viajou junto, AT-046 o aviso do voo; o resto de 1.3 é de F3 e F4); de `tribunais-prazos-protocolo`, JUR1 a JUR5; de `casos-documentos`, a abertura pelo DJEN; de `operador-plataforma`, as parcerias no console de escritórios (OP-007) e o console das companhias aéreas (OP-049, PX-097).

**Leva e reescreve.**

- Leva:
  - `packages/flights` e `jurimetrics`;
  - as regras `foro-v1`, `tipo-de-processo-v2`, `tema-1417-v1`, `qualificacao-v2`, `entrevista-v1`, `flight-problem-v4`, `conferencia-voo-v1`, `mercado-v2`;
  - as partes puras do módulo;
  - os dados: 4.008 aeroportos, as companhias, os salários mínimos, as notas dos tribunais, as 8 teses, as configurações, os textos dos avisos e as 14 instruções como versão 1.
- Com mudanças: o contrato do registro cresce e fica obrigatório. Cobre os tipos de problema, os cartões e seções do caso, os passos de conversa, os tipos de trabalho, o esquema `pax`, as configurações, a área do parceiro, os tipos de atenção, do registro e de aviso, e as esperas do estado do caso. `boundary.ts` sai, sem exceções. A previsão passa a ler os cubos, com a cascata mantida.
- Reescreve: os cartões do módulo, a área da agência (12 telas), `/acordo` e `/parceria`, a configuração do módulo, `/settings/parceiros`, o mapa do Radar no servidor.
- Não leva: as partes do chat de teste, `LEGACY_MODULE_IMPORTS`, as viagens duplicadas e a sincronização entre elas, as funções sem chamador, o valor padrão de `cases.module`, os redirecionamentos de `/modulos`.

**Estado guardado, tipos de trabalho e telas.**

- Estado guardado:
  - o estado da viagem e o seu próximo instante; o estágio do passageiro de agência;
  - os fatos guardados do caso, com a versão da regra;
  - `monitor_voo` e os tetos no `firm_entitlements` (como recurso de faixa, ou de um adicional se a D6 e a D7 o mantiverem); `ops.daily_counters`; os cubos e as previsões;
  - as marcas `pax`, `pax_viagem`, `pax_regras`, `pax_previsao` e as da parceria.
- Tipos de trabalho: as linhas F13 da tabela da seção 4.5, mais `pax.case_weather`, `pax.case_triage`, `pax.leg_lookup`, `pax.draft_forget`.
- Telas: os cartões do módulo no caso; a área da agência; as páginas por link do módulo; a configuração do módulo; os consoles (liberação da primeira palavra, mercado, notas dos tribunais, companhias).

**Testes e orçamentos.**

- Duas cercas (escritório e parceiro), com dois escritórios e duas agências em todo pgTAP do `pax`.
- A suíte inteira passa com o módulo ausente.
- As regras em testes de tabela.
- A jurimetria nunca serve para escolher juiz: nada abaixo de cinco decisões; o corte pede 30 decisões de mérito.
- A primeira palavra a um passageiro real espera a liberação do operador.
- Jornadas: da agência ao caso; o passageiro do escritório; a volta da viagem; o VRA; o DJEN; a previsão.
- Orçamentos: `/acordo` em 150 kB; as telas da agência numa casca de parceiro mais leve.

**Pronto quando:**

1. um escritório com o módulo recebe um passageiro pela conversa;
2. o OneJur confere o voo no registro oficial, qualifica, decide o foro e o tipo de ação pelas regras, e escreve a peça com os fatos da viagem;
3. a agência parceira cadastra os seus passageiros e passa ao escritório os que deram o acordo;
4. a previsão do caso lê os cubos;
5. um escritório sem o módulo não vê nada disso, nem um lugar vazio para ele.

**Dias:** 36,25 a 56,75, conta a conta: os blocos do módulo (35 a 55) sem a jurimetria, as versões do módulo e a abertura pelo DJEN, que outros domínios também contaram (4 a 8, seção 7.2), dão 31 a 47; mais a jurimetria vinda dos tribunais (2 a 4), a abertura pelo DJEN vinda de casos (1 a 2), a entrada do passageiro, quem viajou junto e o aviso do voo, do roteiro do chat (0,5 a 1), e 1,75 a 2,75 de itens em aberto: `monitor_voo` aplicado, as lacunas de `mercado-v2`, a regra do cartão Viagens. A área da agência e a API (8 a 12) podem vir logo depois do resto (D40). O núcleo para ir ao ar com o módulo, sem a agência, o acompanhamento e o mercado, é de cerca de 18,5 a 29,5. A recaptura do mercado leva dias de relógio depois da decisão do escopo (D30) e roda na produção, a partir de F9, gravando o bruto comprimido fora do banco e os cubos no `pax`; por isso a previsão chega semanas depois de ir ao ar, mesmo com a D42. Se o dono der o balde antes, o trabalhador de desenvolvimento pode gravar o bruto comprimido direto nele, nunca no projeto Free, e F9 monta os cubos na produção por um trabalho de importação declarado, nunca uma cópia do projeto Free.

**Depende de:** F3, F4, F5, F6, para o módulo inteiro. O núcleo para ir ao ar com o módulo (D42) se divide: as regras, o VRA e a entrada na conversa dependem de F3 e F4; a peça com os fatos da viagem, de F5; a abertura pelo DJEN, da captura de F6. Assim ele corre ao lado de F5 e F6, numa frente própria (seção 11).

**Em paralelo com:** F10, F11, F12.

---

## 7. O tamanho e o tempo

### 7.1 Da soma dos inventários ao total deste plano

Os doze inventários somam 358,5 a 566 dias de um desenvolvedor com Claude, pelos totais que cada um declarou. Dois têm blocos que somam mais que o total declarado: identidade (29 a 46 contra 26 a 40) e trabalho (32,5 a 50,5 contra 32 a 50). Este plano usa os blocos.

| Linha | Baixo | Alto |
|---|---:|---:|
| Soma dos totais declarados nos inventários | 358,5 | 566 |
| Blocos de identidade acima do total declarado | mais 3 | mais 6 |
| Blocos de trabalho acima do total declarado | mais 0,5 | mais 0,5 |
| O que dois domínios contaram duas vezes (7.2) | menos 27,5 | menos 44,5 |
| A fundação de telas, que nenhum inventário contou (10 a 15; o catálogo por domínio, 3 a 5, saiu do site) | mais 7 | mais 10 |
| As famílias da mesma forma de F0 (`ops.outbound_notices`, `ops.entity_events`, `core.access_links`, `ops.import_batches`), que os inventários supõem prontas [e] | mais 2 | mais 5 |
| As medidas de F0 e o canvas | mais 2 | mais 3,5 |
| O console da fila de trabalhos | mais 1 | mais 1,5 |
| O trabalho próprio de ir ao ar (projetos, Auth, domínio, carga, lista de ir ou não ir) | mais 4 | mais 7 |
| A primeira integração hospedada com os fornecedores em sandbox (F9, ou F3 com a U8) [e] | mais 2 | mais 4 |
| O que sai: a lista de espera e a raia de lote (vai para depois do ar); a medição do site fica em F8 até a D13 | menos 1 | menos 1,5 |
| Os itens em aberto que entram nas fases (seção 9) | mais 14,5 | mais 24,25 |
| Diferença entre a soma das fases e as linhas acima, das frações arredondadas na conta de cada fase (a de F13, refeita linha a linha, é a maior) | menos 0,25 | mais 0,5 |
| **Paridade completa, com os itens em aberto das frentes (a soma das fases, 7.4)** | **365,75** | **582,25** |

Fora do total: se o dono mantiver a lista de espera e a newsletter (D5 e D13), mais 1 a 3 em F8; cada estado novo do primeiro escritório, mais cerca de 1,5 a 3 em F6 (D54); se a U7 for não, cerca de 1 a 2 em F3, F4 e F6 para publicar as instruções antigas adaptadas aos tipos novos [e] (4.7); e correr F10 a F13 com um escritório no ar custa cerca de 10% delas, 9,5 a 14,5 (7.4).

### 7.2 O que dois domínios contaram duas vezes

| O quê | Contado em | Fica em | Sai |
|---|---|---|---:|
| O console de contas do operador, a visita de suporte e as trilhas | identidade e operador | operador (F1) | 2,5 a 4 |
| Termos, aceites e retenção | identidade e operador | operador (F1) | 0,5 a 1 |
| A transação por requisição com as claims | identidade (sessão) e engenharia (caminho do servidor) | engenharia (F0) | 1 a 1,5 |
| A central de ajuda e a lista de espera | operador e site | site (F8) | 1,5 a 2,5 |
| As cópias de segurança | operador e engenharia | engenharia (F9); a tela fica com o operador | 1,5 a 2 |
| Os alertas ao operador | operador e engenharia | engenharia (F9) | 1 a 1,5 |
| Os consoles de calendário e de tribunais | operador e tribunais | tribunais (F6) | 1 a 1,5 |
| Os lembretes de cobrança | trabalho e financeiro | financeiro (F10) | 1,5 a 2,5 |
| Pessoas | marketing e casos | casos (F3) | 2,5 a 4 |
| As Retomadas | atendimento e marketing | marketing (F12) | 1 a 1,5 |
| A jurimetria e a previsão, as versões do módulo, a abertura pelo DJEN | tribunais, passageiro, IA e casos (a abertura também no bloco do DJEN dos tribunais) | passageiro (F13) para a jurimetria e a abertura; IA (F2) para as versões; F6 deixa de contar a sua cópia da abertura (1 a 2) | 5 a 10 |
| O papel timbrado sob a peça, a leitura para preencher, a transcrição, os fatos do cliente no link, o painel de envio nos passos, a conferência de mensagem | IA e casos, identidade e atendimento | o papel timbrado na identidade (F1), que o constrói; o resto na fase que constrói o mecanismo, F2 (a leitura para preencher, a transcrição e a conferência de mensagem) e F5 (os fatos no link e o painel de envio), saindo dos domínios que só o usam: F1 1,5 a 2, F3 3 a 4, F4 0,5 a 1, mais a parte da IA no papel timbrado, 1 a 2 [e: a divisão é estimativa, refeita depois de F0 e F1] | 6 a 9 |
| A tela da Agenda, o link ICS e o e-mail da manhã | tribunais e trabalho | trabalho (F7) | 1,5 a 2,5 |
| O serviço do navegador no VPS | engenharia e tribunais | tribunais (F6) | 1 |
| **Total** | | | **27,5 a 44,5** |

Além disso, partes foram **movidas sem sair da conta**:

- para F0: a reserva de arquivos, de casos; o mecanismo do que espera e o registro do OneJur, de trabalho; o sino, o e-mail, a função de auditoria e a configuração, do operador; o catálogo por domínio, do site;
- para F13: do roteiro do chat do atendimento, só a entrada do passageiro, quem viajou junto e o aviso do voo (0,5 a 1; o resto fica em F4); a abertura pelo DJEN, de casos;
- para F2 e F5: o mecanismo da linha de 6 a 9 dias acima, dos domínios que só o usam;
- para F5: o conteúdo padrão, do operador;
- para F9: a tela das cópias, do operador; a saída da carteira inteira, do trabalho (1 a 1,5);
- para F6: os consoles de referência, do operador.

**O que nenhuma das contas tem, e por quê.** Os tratadores das 105 varreduras foram contados por cada domínio dentro dos seus blocos de trabalho de fundo, pela leitura dos blocos; o inventário de engenharia estimou 12 a 20 dias somados e pediu essa conferência. O tempo de espera do dono e as rodadas com fornecedores reais não entram: a rodada da Meta, quando o app existir, leva 1 a 2 dias; a homologação do MNI, os PSC, o Google e a FlightAware não têm tamanho ainda. Os dias de relógio da recaptura do mercado também não: a captura roda sozinha, mas leva dias.

### 7.3 O que sai e o que fica para depois do ar

**Sai e não é reconstruído** (a seção 10 dá o motivo de cada um): o Chatwoot, o chat de teste antigo, o Inngest, o espelho Drizzle, a escada de cobrança herdada fora do que a D6 mantém, a newsletter e a lista de espera (se o dono aceitar a D13 e a D5; senão, voltam em F8), a atribuição e as conversões, os comentários do blog, os provedores OpenAI e OpenRouter, o segundo balde de arquivos e a cópia dentro do projeto, os 15 arquétipos de site sem uso, o GSAP, o rastreador por padrão, o tribunal de reprise do piloto e o executor com ferramentas, que nunca foi construído.

**Fica para depois do ar**, fora da paridade ou à espera de alguém:

- a raia de lote da IA (0,5 a 1);
- a busca nos textos da biblioteca;
- conferir um trecho transcrito contra a fonte;
- a medida de que o advogado leu;
- os pontos que a defesa ataca primeiro;
- os passos próprios do e-SAJ;
- os limites conhecidos dos livros (FIN-A4 a A6, A10 a A13, A18);
- o passageiro cadastrando a viagem antes de voar;
- o radar dos voos da ANAC e os 52 aeroportos;
- a demanda por área (DataJud), o DataForSEO e a concorrência no Radar;
- o vídeo da arte (3 a 4) se o sim não vier antes de F12;
- tudo o que depende do app da Meta (publicar o Conteúdo, Comentários e Direct, anúncios, a Mesa, o gasto por campanha, o Instagram);
- o envio de transmissões (o parecer);
- as fontes pagas de jurimetria;
- o servidor próprio do trabalhador.

Onde o inventário não deu tamanho, este plano também não dá.

### 7.4 Os dias por fase

| Fase | Baixo | Alto | Vai ao ar primeiro |
|---|---:|---:|:---:|
| F0 Fundação | 55 | 86,5 | sim |
| F1 Identidade, escritório, operador e assinatura | 39,5 | 64,5 | sim |
| F2 Núcleo da IA, autonomia e módulo versionado | 19 | 29,5 | sim |
| F3 Casos, pessoas, documentos e página do cliente | 33 | 53,5 | sim |
| F4 Atendimento e WhatsApp | 30 | 45 | sim |
| F5 Peças e biblioteca | 23 | 35 | sim |
| F6 Tribunais, publicações, prazos, audiências e protocolo | 29 | 53 | sim |
| F7 O trabalho do dia | 9 | 14,5 | sim |
| F8 O site público e a marca | 19,5 | 31 | sim |
| F9 Ir ao ar | 14 | 24 | sim |
| **Subtotal: o que vai ao ar primeiro** | **271** | **436,5** | |
| F10 Financeiro | 20,5 | 31 | depois |
| F11 Gestão e equipe | 18,5 | 29 | depois |
| F12 Marketing e CRM | 19,5 | 29 | depois |
| F13 Direito do Passageiro | 36,25 | 56,75 | dono decide |
| **Subtotal: depois do ar** | **94,75** | **145,75** | |
| **Total das fases** | **365,75** | **582,25** | |
| Correr F10 a F13 com um escritório no ar, cerca de 10% delas [a] | 9,5 | 14,5 | depois |
| **Total, indo ao ar com F0 a F9** | **375,25** | **596,75** | |

### 7.5 O calendário com 1, 3 e 5 sessões em paralelo

Os dias de frente vêm das fontes como dias de trabalho do desenvolvedor com o Claude (a linha 5 deste plano), e quem dá o número é a verificação. Uma sessão a mais só divide a escrita; a verificação é do desenvolvedor, que é um só, e pesa cerca de 35% de cada dia de frente pela conta da seção 7.6 (cerca de 64 dias de verificação de uma pessoa contra cerca de 120 de escrita). A primeira versão deste plano dividia o total inteiro por 2,4 ou 3,25 sessões efetivas e contava o paralelo duas vezes. A conta certa é a de um gargalo:

- **o calendário de n sessões é o total de dias de frente vezes (0,35 + 0,65/n)**: o ganho é de 1,77 vezes com três sessões e 2,08 com cinco, e nunca passa de 2,86, por mais sessões que se abram.

Os outros limites só empurram o calendário para cima [a, a medir em F0 e F1]:

- **Arquivos partilhados.** O kit, o catálogo, o harness e as declarações de marca e de trabalho são tocados por várias frentes, e o alocador de migrações serializa o que é de banco.
- **A memória desta máquina** é apertada com muitas sessões, cada uma com a sua worktree, o seu `node_modules` e o seu Postgres embutido: 15,7 GB, com cerca de 1 GB livre medido na revisão deste plano. A medida 14 da seção 13.1 diz quantas sessões cabem.
- **Os minutos da CI** dão 70 a 90 pushes completos por mês na construção e 45 a 50 depois de F9, qualquer que seja o número de sessões.
- **A corrente das fases.** F0, o par F1 e F2 (com a ordem por dentro: o núcleo de F1, o executor de F2, o perfil e os roteiros de F1), F3, F5, F6, F7 e F9 andam em corrente, cada uma esperando a anterior, e uma sessão sem fatia livre fica parada. F4 corre ao lado de F3 e entra na parte final de F5 e de F6, os envios.

| Sessões em paralelo | Fator (0,35 + 0,65/n) | O que vai ao ar primeiro (271 a 436,5) | O que vai ao ar com o núcleo do módulo antes de F9 (D42; 289,5 a 466) | A paridade completa, indo ao ar primeiro (375,25 a 596,75, com os 10% da 7.4) |
|---|---:|---|---|---|
| 1 | 1 | 271 a 437 dias úteis, cerca de 13 a 21 meses | 290 a 466 dias úteis, cerca de 14 a 22 meses | 375 a 597 dias úteis, cerca de 18 a 28,5 meses |
| 3 | 0,57 | 154 a 247 dias úteis, cerca de 7 a 12 meses | 164 a 264 dias úteis, cerca de 8 a 12,5 meses | 213 a 338 dias úteis, cerca de 10 a 16 meses |
| 5 | 0,48 | 130 a 210 dias úteis, cerca de 6 a 10 meses | 139 a 224 dias úteis, cerca de 6,5 a 10,5 meses | 180 a 286 dias úteis, cerca de 8,5 a 13,5 meses |

Meses de 21 dias úteis. São pisos: não contam as esperas do dono nem as rodadas com fornecedores reais (7.2), e supõem que nenhuma sessão fica parada esperando outra. A coluna do módulo soma ao conjunto o núcleo de F13 (18,5 a 29,5 dias de frente, cerca de 10,5 a 17 dias úteis a mais com três sessões), quando o primeiro escritório litiga passageiros (D42); o núcleo corre numa frente própria ao lado de F5 e F6 (seção 11), e a conta do gargalo continua valendo.

**O caminho crítico não encurta a conta.** Refeito com as frentes da seção 11, a eficiência de cada sessão e a dependência de cada fase, o revisor do plano contou cerca de 125 a 220 dias úteis até ir ao ar com três sessões e 110 a 180 com cinco, sobre os totais anteriores [e]: abaixo da conta do gargalo, que é então o limite que segura. A tabela de trechos da primeira versão sai: ela punha cada trecho em menos dias do que as sessões da seção 11 permitiam (F1 com F2 e F8 em 17 a 28 dias pedia cerca de 4,5 sessões efetivas, contra as 3,25 de cinco sessões). Para a corrente não deixar sessões paradas, a regra do estado do caso começa como código puro logo depois de F0, numa frente própria, e F6 tem duas sessões depois de F5 (seção 11). Refeita com o par F1 e F2 e com F4 na parte final de F5 e de F6 (a crítica final de 2026-12-08), a corrente não muda: o executor de F2 começa depois do núcleo de F1 e termina antes de F1, que segue sendo o trecho longo até F3; e o envio de F4, que F5 e F6 usam no fim, é das primeiras partes de F4, que anda ao lado de F3. Os números da tabela não mudam.

Mais de cinco sessões quase não encurtam o calendário. Recomendação (decisão U6): três sessões em F0 e F1, onde há poucas fatias independentes e a maior chance de colisão; até quatro ou cinco de F3 em diante, quando F4, F5, F6 e F8 andam lado a lado, se a medida de memória de F0 mostrar que cabem.

Depois do ar, as fases F10 a F13 correm com um escritório real usando o sistema. Isso pede expandir e contrair com cuidado, ensaio na homologação a cada entrega e mais caminhadas, e custa cerca de 10% a mais nessas fases [a]: os 9,5 a 14,5 dias de frente que a seção 7.4 soma.

### 7.6 Por que a diferença com o piso da revisão

A revisão chamou de piso o seu número de reconstrução, 120 a 130 dias, e o disse a estimativa menos confiável do documento. A diferença para 365,75 a 582,25 tem quatro partes.

1. **A unidade não é a mesma.** O piso soma coisas de natureza diferente:
   - 30 dias de autoria, que são 60% dos cerca de 50 dias úteis de calendário do primeiro build, um build que rodou com várias sessões em paralelo (o inventário de marketing conta cerca de oito dias de quatro a cinco sessões só para aquele domínio);
   - cerca de 64 dias de verificação feitos por uma pessoa: as 107 páginas a meio dia e as 38 jornadas a um quarto;
   - a fase 0 do sistema vivo e o ensaio de dados, que agora não existem.

   Lido como calendário, o piso fica abaixo do começo das faixas da tabela 7.5 para o conjunto que vai ao ar: 130 dias úteis com cinco sessões, 154 com três. Lido em dias de frente, com cerca de quatro sessões na autoria, dá perto de 120 de autoria e 64 de verificação: cerca de 180 a 200 [e]. É dessa conta que sai a parte da verificação, cerca de 35%, que a seção 7.5 não divide entre sessões.
2. **O que o piso não contou e os inventários contam:**
   - a camada de telas refeita sem MUI em todas as páginas (o piso supunha reaproveitar o que existia);
   - o mecanismo novo inteiro: fila única, marcas, estado guardado, esquemas por domínio, cerca de 650 funções escritas a partir de 2.057;
   - a verificação no rigor que a revisão pede: invariantes gerados, dois escritórios em todo teste, jornadas e caminhadas com sessão no computador e no celular, a revisão dupla das custódias;
   - a fundação de telas, os itens em aberto e o trabalho de ir ao ar.
3. **O que pode deixar os inventários altos.** As faixas altas supõem o ciclo lento da CI antiga (meio dia por mudança conferida no banco, com a CI de 22 e 15 minutos) e as fatias de risco feitas uma de cada vez, com revisão dupla. Com a CI nova (meta de 8 a 10 minutos), o TypeScript nativo e os testes em paralelo, o terço de baixo da faixa é o mais provável, mas ninguém mediu.
4. **O que fazer com isso.** O plano trabalha com 365,75 a 582,25 e refaz a estimativa depois de F0 e de F1, com a velocidade medida (dias por mudança conferida, por tela, por tipo de trabalho), como a revisão pediu para o seu próprio caminho.

---

## 8. O que vai ao ar primeiro

### 8.1 O conjunto: F0 a F9

**271 a 436,5 dias de frente.** É o menor conjunto com que um primeiro escritório real trabalha os seus casos de ponta a ponta:

| Passo do caso | Fase |
|---|---|
| O cliente escreve no WhatsApp do escritório; o OneJur atende como o assistente virtual do escritório, encaminha pela área e abre o caso | F4, F3 |
| Os documentos são lidos e conferidos pelo OneJur; a procuração sai no papel timbrado e o cliente assina | F3, F2 |
| O relato vem antes da peça; a peça é escrita pelo OneJur, revisada pelo advogado ou aprovada pelo OneJur conforme a autonomia que o escritório escolheu, e emitida no papel do escritório | F5 |
| O pacote de protocolo é montado para o sistema do tribunal, e o advogado protocola pela forma que escolheu: à mão com o guia, desde o primeiro dia; ou com o navegador do OneJur ou a extensão, depois de a primeira tela de cada sistema ser aprendida com o advogado confirmando antes de qualquer botão que possa enviar | F6 |
| As publicações chegam pelo DJEN; os prazos são contados pela regra e confirmados; as audiências vão para a agenda; o cliente é avisado, também fora da janela de 24 horas, pelo caminho da D55 | F6, F4, F7 |
| A equipe trabalha pelo Hoje, pela Agenda e pelas Aprovações; o escritório assina o OneJur; o site e os textos legais existem; a produção tem cópias e alertas | F7, F1, F8, F9 |

**O que esse primeiro escritório ainda não tem:**

- os livros (F10): as seções de dinheiro da página do cliente e o estado do cliente pelos livros ficam escondidos enquanto os livros não forem abertos, como já era no ONE, onde abrir os livros era escolha do escritório; o cartão "Valores em atraso" do Hoje;
- a gestão e a equipe (F11): as tarefas e os POPs, os números, a controladoria e as Metas, o Time (vínculos, admissão pelo documento, saída marcada com o fim do acesso), a folha, as vagas e o resumo semanal de segunda;
- o marketing (F12): o Funil, as Retomadas, os Segmentos, os Resultados por canal, o Conteúdo, o site do escritório, o Radar geral e o pedido de indicação no encerramento. Sem as Retomadas, o OneJur não escreve de novo a quem parou de responder no meio do atendimento ou da entrevista: a retomada de 0207 não volta, e as regras por etapa (3 h, 20 h, perdido em 72 h) chegam com F12;
- o módulo de passageiros, salvo a decisão D42; e, mesmo com ela, a previsão no topo do caso, que espera a recaptura do mercado na produção (D30);
- o que cada fornecedor ainda não deu (seção 9): sem o contrato do Serpro, a conferência do CPF de um adulto no Serpro (o nome, o nascimento e a maioridade), e o caso segue com o CPF lido do documento; sem o projeto Google publicado fora do modo de teste, a agenda Google pede uma nova permissão a cada sete dias; sem o cadastro nos PSC, a assinatura em nuvem dos arquivos do pacote, e onde o tribunal pede o arquivo assinado (o Projudi do TJGO) o advogado assina cada arquivo no próprio assinador e protocola à mão, com o guia; com a D42, sem a REDEMET e a FlightAware, o clima lido pelo OneJur e o voo recente ou no exterior; sem o agregador, o andamento fora de Goiás; sem o acesso ao MNI, o protocolo pelo canal do próprio tribunal;
- o que a resposta da D55 deixa de fora: com (a), nada dos avisos falta, mas a ida ao ar espera o app da Meta e os modelos aprovados pela conta do escritório; com (b), os avisos do processo saem pelo OpenWA também fora da janela, com o risco aceito, e só eles: as transmissões, o marketing e os lembretes de cobrança esperam a API oficial (TR-075), e os modelos da equipe e o relato da audiência pelo WhatsApp esperam o app (item 4.14); com (c), o que não cabe na janela vai por e-mail com o link do cliente, e quem não tem e-mail no caso só recebe o aviso quando escreve.

A saída da carteira inteira (TR-057), que o ONE criou porque sair do produto é um direito, entra em F9, com as folhas que existem no ar (clientes, casos, processos, prazos, audiências e o índice dos documentos); as dos livros e do módulo chegam com F10 e F13.

**O que precisa estar no lugar**, antes de F9 terminar (a lista de ir ou não ir):

- do dono: o Supabase Pro e o Vercel Pro;
- da gestão do projeto: o domínio, o DNS e o remetente;
- do dono: os textos legais com a empresa (D9);
- do dono: o caminho do WhatsApp do primeiro escritório: o OpenWA com o risco aceito (D34) é o único caminho real enquanto o app da Meta não existe; um número real no OpenWA caminhado na homologação; a D55 respondida;
- um aviso do processo fora da janela de 24 horas chega ao cliente pelo caminho que a D55 escolheu, caminhado na homologação;
- do dono: as obrigações de operador de dados prontas antes do primeiro escritório (D56): o contrato de operador com ele, a lista de suboperadores, as cláusulas de transferência internacional, o roteiro de comunicação de incidente e o encarregado ou o canal do titular;
- do dono: faixas e preços com a cota de IA, ou cortesia ao primeiro escritório (D7); o webhook do Asaas de produção recebido;
- do dono: o curador, recomendado antes do lançamento (D23): os modelos da plataforma estão marcados "Versão provisória";
- do dono: o balde e a sua chave (D46);
- do dono: a decisão das 72 horas (D14);
- o primeiro escritório criado (D54), com os atos escritos dos tribunais dele lidos (a leitura feita cobre TJGO, TJRJ e TJSP), os calendários forenses do ano corrente e do seguinte desses tribunais (o do ano seguinte assim que o tribunal o publica) e as sementes dos estados dele;
- os conjuntos de avaliação de IA rodados com a chave de produção, e em vigor só as versões unidas de instrução que passaram (4.7);
- a assinatura do cliente conferida no fornecedor real (ZapSign ou D4Sign);
- uma leitura real do DJEN pela produção, do VPS, por uma inscrição do primeiro escritório;
- a extensão publicada na Chrome Web Store (D33), se algum advogado do primeiro escritório escolher a forma 2;
- o PSC real, se o tribunal do primeiro escritório pede o arquivo assinado (o Projudi do TJGO), com o cadastro pedido logo que a D54 respondeu (3.3);
- a REDEMET e a FlightAware, se a D42 trouxer o módulo, pedidas logo que a D54 respondeu;
- antes do primeiro protocolo pelo navegador do OneJur ou pela extensão num tribunal real, uma sessão com um advogado naquele sistema (o teste do posto, espera antiga do dono).

### 8.2 O que vem depois, e em que ordem

| Ordem | Fase | Dias | Por que nesta posição |
|---|---|---:|---|
| 1 | F10 Financeiro | 20,5 a 31 | o estado do cliente, os lembretes de cobrança, as seções de dinheiro do link e "Valores em atraso" dependem dos livros |
| 2 | F11 Gestão e equipe | 18,5 a 29 | a folha escreve contas pelos livros |
| 3 | F12 Marketing e CRM | 19,5 a 29 | os Resultados por canal leem os livros; boa parte do valor espera o app da Meta e o parecer de qualquer forma |
| 4 | F13 Direito do Passageiro | 36,25 a 56,75 | ou o núcleo antes de F9, se o primeiro escritório litiga passageiros (D42) |

Somam 94,75 a 145,75 dias de frente, mais cerca de 10% por correrem com um escritório no ar (9,5 a 14,5) [a]. Com três ou mais sessões, F10 a F13 andam lado a lado: só F11 e F12 esperam partes de F10.

### 8.3 A alternativa: ir ao ar só com a paridade completa

- **Quanto custa:** 365,75 a 582,25 dias de frente, num lançamento só (sem os 10% de correr ao lado de um escritório vivo). Com três sessões, cerca de 207 a 330 dias úteis até o primeiro escritório, contra 154 a 247 do conjunto menor; com cinco, 176 a 280 contra 130 a 210 (a conta da seção 7.5).
- **O que ganha:**
  - as fases de F10 a F13 são construídas sem um escritório vivo ao lado;
  - o primeiro escritório vê tudo de uma vez;
  - a paridade com o ONE fica inteira no primeiro dia;
  - as contas pagas começam alguns meses depois.
- **O que perde:**
  - o primeiro escritório real chega cerca de 54 a 83 dias úteis mais tarde com três sessões, ou 46 a 70 com cinco [e];
  - os caminhos de maior risco (WhatsApp, peças, protocolo, prazos) encontram o uso real mais tarde;
  - as medidas que só um escritório real dá esperam: o custo de IA por tarefa, os volumes por dia, os bytes por caso, que fixam a cota de IA e o tamanho do banco (itens 12 e 14 da seção 11 da revisão);
  - boa parte do que F12 e F13 entregam continua esperando o app da Meta, o parecer sobre captação e os canvases, com ou sem lançamento.

### 8.4 A recomendação

**Ir ao ar com F0 a F9 e seguir com F10, F11, F12 e F13 depois.** Quatro razões:

1. O primeiro escritório real valida, meses antes, o que o OneJur vende: o cliente atendido no WhatsApp, os papéis conferidos, a peça escrita, os prazos contados, o pacote montado. E as medidas que só ele dá fixam a cota de IA e o tamanho do banco antes de vir o segundo.
2. As fases de depois são fatias com esquema próprio (`fin`, `work`, `mkt`, `site`, `pax`). Com funções em arquivos que se reaplicam, migrações que só acrescentam e a homologação alimentada pelo fluxo, construí-las ao lado de um escritório vivo é seguro; custa os cerca de 10% ditos acima.
3. Tempo não é restrição, mas qualidade e experiência são: uma superfície menor no lançamento é mais fácil de caminhar e de corrigir com quem a usa de verdade.
4. Muito do que vem depois espera o dono de qualquer forma.

O inventário do financeiro recomendou os livros antes de ir ao ar. Este plano os põe primeiro na fila depois do ar, e os traz para antes de F9 se o primeiro escritório pedir (decisão D20, mais 20,5 a 31 dias).

**O módulo de passageiros é escolha do dono** (D42, respondida com a D54 antes de F3 terminar, para que o núcleo do módulo corra ao lado de F5 e F6, numa frente própria da seção 11, cerca de 10,5 a 17 dias úteis a mais com três sessões, 7.5), pelo que o primeiro escritório litiga:

- **Se for um escritório de direito do passageiro,** o núcleo do módulo entra antes de F9, cerca de 18,5 a 29,5 dias: a moldura, o esquema `pax`, os fatos e as regras do caso, os voos do caso pelo VRA e pela FlightAware a pedido, a entrada do passageiro na conversa, quem viajou junto, a abertura pelo DJEN e o conteúdo como versão 1. Sem as Retomadas (F12), esse núcleo também não escreve de novo ao passageiro que parou de responder na entrevista.
- **O que vem logo depois, mesmo nesse caso:**
  - a área da agência e a API, que esperam o parecer;
  - o acompanhamento de viagens com mensagens ao passageiro, que espera o parecer e a chave da FlightAware;
  - o mercado e a previsão, cuja recaptura leva dias de relógio e roda na produção, a partir de F9 (D30): a previsão chega semanas depois de ir ao ar.
- **Se o primeiro escritório for de outra área,** o módulo segue na ordem de 8.2, e nada dele aparece para esse escritório.

---

## 9. O que estava em aberto no ONE, reescrito

Cada item da seção 7 dos doze inventários, numerado como no resumo dos inventários, a lista das frentes de 2026-12-08 e as três decisões levadas ao dono em 2026-11-12 que nenhum inventário trazia (3.17, 4.20 e 9.26), com o destino:

- **uma fase**: construído nela;
- **resolvido pelo desenho**: não pede trabalho além da própria fase;
- **espera o dono** ou um fornecedor: com a decisão da seção 14, quando houver;
- **depois do ar**;
- **sai**, com o motivo.

Os itens que entram numa fase somam os 14,5 a 24,25 dias da seção 7 (F1 2 a 3,5; F2 1 a 2; F3 0,75 a 1; F4 2 a 3,5; F5 0,5 a 1; F6 3 a 5,5; F8 0,5; F11 2 a 3; F12 1 a 1,5; F13 1,75 a 2,75).

### 9.1 Identidade, escritório e assinatura

| # | Item | Destino |
|---|---|---|
| 1.1 | O aceite dos termos no cadastro não é gravado | F1 grava o aceite na criação da conta; os textos esperam o dono (D9) |
| 1.2 | E-mails de login do produto anterior, sem SMTP próprio | F9: os seis modelos em pt-BR com OneJur e o Resend como SMTP; espera o domínio, que a gestão dá |
| 1.3 | A cobrança nunca rodou no Asaas; faixas, preços, `areas_max` e cota sem valor | F1 constrói no sandbox ou no dublê; os valores e a conta do Asaas esperam o dono (D7) |
| 1.4 | Resíduo da escada de cobrança herdada | espera o dono (D6); F1 constrói só o que a D6 mantém |
| 1.5 | Lacunas de segurança lidas no código | resolvido pelo desenho (F0 e F1: AAL2 no banco, papel de operador, visita só leitura, `record_audit` fechado, banir encerra sessões) |
| 1.6 | Sem recuperação do segundo fator | D4; F1, dentro dos blocos de identidade |
| 1.7 | Agência visitada sem a autorização dela; o pedido do operador só no sino | D41; o e-mail do pedido em F1, a autorização da agência em F13 |
| 1.8 | O painel enxuto (fase 5 do plano de 2026-11-20) | vai ao canvas D2; com o sim, a casca de F1 já nasce enxuta |
| 1.9 | Limites conhecidos dos roteiros de área | F1 (item em aberto, 1,5 a 2,5 dias) |
| 1.10 | Textos fixos ignoram o tratamento do perfil | F1 (0,5 a 1) |
| 1.11 | Foto do perfil do WhatsApp | espera o app da Meta (dono); o código em F4 |
| 1.12 | Custódia 1 sem PSC real | espera o dono (cadastro na BirdID e no SerproID, certificado SSL ICP-Brasil do domínio, um advogado com certificado em nuvem); F1 e F6 com o simulador; se a D54 nomear um tribunal que pede o arquivo assinado, o cadastro é pedido logo que ela responde e passa a segurar a ida ao ar (3.3, 8.1) |
| 1.13 | Privacidade da conta pela metade | D10; F1 constrói o exportar e o pedido de exclusão |
| 1.14 | Cadastro aberto com o site em lista de espera | D5 |
| 1.15 | `PRODUCT.md` desatualizado sobre a cobrança | F1 escreve o estado certo no `docs/PRODUCT.md` do OneJur |
| 1.16 | Leituras repetidas por tela | resolvido pelo desenho (uma leitura por parte) |
| 1.17 | A troca do nome | F0 (script e teste do nome, com o nome no catálogo por `{brand}`) e cada fase nos seus textos; o domínio e a busca no INPI são da gestão, fora do plano |
| 1.18 | A identidade visual oficial | espera o dono; até lá o provisório (D12) |

### 9.2 Trabalho do dia, gestão e equipe

| # | Item | Destino |
|---|---|---|
| 2.1 | Calendário Entrevistas na Agenda | espera um canvas (dono); depois do ar, na onda de F11, ou em F11 se o canvas vier antes |
| 2.2 | Calendário Campanhas | depois do ar; espera o app da Meta e o parecer |
| 2.3 | Tarefa proposta pela IA a partir de uma conversa | F11 (1 a 1,5) |
| 2.4 | O passo "avisar o cliente" num POP | F11 (1 a 1,5) |
| 2.5 | Tempo de resposta em horário de trabalho | D16; F4 e F7 |
| 2.6 | Canais de lead sem fonte e comentários a aprovar | depois do ar; espera o app da Meta, os formulários e o parecer |
| 2.7 | Ponto e férias | D17 (fora da paridade) |
| 2.8 | Limites da tarefa diferentes na ação e no banco | resolvido pelo desenho (limites declarados uma vez; F11) |
| 2.9 | Partes que falham sem dizer | resolvido pelo desenho (F0 e F7) |
| 2.10 | O canvas de como uma parte carrega e falha | D2 |
| 2.11 | Caminhadas não feitas (o lembrete num celular real; Agenda e Hoje com prazos e audiências reais) | viram roteiros de teste em F7 e F10 com o simulador; o celular real espera o app da Meta |
| 2.12 | As palavras do alerta contra golpe | D18 |
| 2.13 | O custo do Hoje e do cabeçalho | resolvido pelo desenho (`ops.attention` guardado; F0 e F7) |

### 9.3 Casos e documentos

| # | Item | Destino |
|---|---|---|
| 3.1 | Consulta de CPF no Serpro | espera o contrato do Serpro (dono); F3 com o simulador |
| 3.2 | ZapSign e D4Sign contra o fornecedor real | espera as contas de sandbox (dono, antes de F3 terminar); a lista do README conferida na primeira integração hospedada (F3 com a U8, senão F9); a assinatura conferida no fornecedor real está na lista de ir ou não ir (8.1) |
| 3.3 | Os textos que o cliente aceita no link | D9 e o curador (D23) |
| 3.4 | Reconhecer sozinho as colunas do Astrea | espera um cabeçalho real; até lá a confirmação manual (F3), e os cabeçalhos reconhecidos guardados como dado |
| 3.5 | Limites da qualidade da foto calibrados | depois do ar, com fotos do primeiro escritório |
| 3.6 | Foto HEIC no `sharp` do trabalhador | F3 (0,5) |
| 3.7 | Aviso de documento de residência recusado | F3 (0,25 a 0,5) |
| 3.8 | Reclamação prévia em caso de área | D15 |
| 3.9 | Erros mostrados como vazios | resolvido pelo desenho (F3) |
| 3.10 | A abertura do link move a marca do caso | resolvido pelo desenho (a abertura fora das marcas) |
| 3.11 | Empurrar pelo Realtime ou perguntar a marca | resolvido como engenharia (E8): marcas empurradas, com a pergunta como volta; medido em F0 |
| 3.12 | Se o aviso "o OneJur está fazendo" segura a tela | D2 (recomendação: não segura) |
| 3.13 | O aviso de 72 horas | D14 |
| 3.14 | Uma exportação real de um sistema de gestão | depois do ar, com o primeiro escritório, nunca em fixture |
| 3.15 | Os pontos que a defesa ataca primeiro | depois do ar (recurso novo) |
| 3.16 | Passageiros de agência contados em `/settings/dados` sem o módulo | resolvido pelo desenho (geral primeiro) |
| 3.17 | O valor da causa "que este Juízo arbitrar" quando o escritório não dá o Valor da Causa Pedido, contra o CPC, arts. 291, 292, V, e 319, V (a revisão de 2026-11-11 o deixou para o dono rever a decisão de 2026-10-27) | D50, levada ao dono em 2026-11-12 e sem resposta |

### 9.4 Tribunais, publicações, prazos, audiências e protocolo

| # | Item | Destino |
|---|---|---|
| 4.1 | O cliente MNI nunca rodou contra um tribunal | espera o acesso ao MNI do TJGO (dono); F6 com o simulador. A credencial vai ao cofre só quando o tribunal a concede ao escritório como entidade (procuradoria), selada como conexão do escritório do tipo `mni.<tribunal>` por uma porta própria do cofre, a única que aceita o campo da senha do manifestante, ou o e-CNPJ A1 do próprio escritório; nunca o login pessoal de um advogado (D53, decidida em 2026-12-15). Feito em 2026-12-15 (0134): a porta, o canal com o simulador, o certificado cliente e os códigos do tribunal em `/admin/tribunais`; falta o acesso do TJGO |
| 4.2 | Andamento fora de Goiás espera o agregador | D32; depois do ar, salvo se o primeiro escritório litiga fora de GO |
| 4.3 | Nenhum protocolo de ponta a ponta confirmado; o teste do posto com advogado | espera uma sessão com um advogado em cada sistema (dono), antes do primeiro protocolo pelas formas 1 e 2 num tribunal real |
| 4.4 | Sistemas "não confirmados"; o juizado da Capital do TJRJ no eproc a partir de 2026-12-10 | F6 (dado da semente, 0,5); o ato do TJRJ lido por uma pessoa (o site recusa robôs) |
| 4.5 | Calendário forense só do TJGO de 2026 | F6 e F9 (dado, 1,5 a 3): o ano corrente e o seguinte de cada tribunal com escritório ativo, condição de ida ao ar para os tribunais do primeiro escritório (o do ano seguinte assim que o tribunal o publica); uma atenção do operador abre em novembro quando falta o calendário do ano seguinte de um tribunal com prazos em aberto |
| 4.6 | Comarcas e unidades só de GO; foros por bairro só do TJRJ | F6 para os estados do primeiro escritório (D54), cerca de 1,5 a 3 dias por estado novo [e]; os outros quando um escritório precisar, do mesmo tamanho |
| 4.7 | A assinatura em nuvem nunca rodou contra um PSC | espera o dono (cadastro e certificado); F6 com o simulador |
| 4.8 | Agenda Google com permissão de sete dias | espera o projeto Google publicado fora de teste (dono) |
| 4.9 | A extensão por zip com o nome ONE; a consulta real nunca viu a tela | F6 (nome e ícone); a loja é D33; a primeira consulta real depois do ar |
| 4.10 | O navegador do OneJur não protocola no PJe | sai como está: o PJe assina só com certificado no PJeOffice do advogado (Res. CNJ 185/2013); a tabela recusa a forma 1 num sistema com login por certificado |
| 4.11 | A meta para uma categoria da triagem sair da sombra | D28 (retirar a amostra por categoria) |
| 4.12 | O DJEN nunca lido do app publicado; a busca por parte nunca rodou | F6 com o dublê e respostas gravadas com gente inventada, porque o projeto Free não recebe dado de pessoa real (só a vigia, que guarda contagens e endereços, lê a API de verdade); a primeira leitura real é na produção, pelo VPS, com IP brasileiro, na lista de ir ou não ir (8.1); F13 (a busca por parte) |
| 4.13 | As decisões do mercado precisam ser lidas de novo | D30; a recaptura roda na produção, a partir de F9, e a previsão chega semanas depois de ir ao ar |
| 4.14 | Modelos de WhatsApp da equipe e o relato da audiência dependem do app na Meta | espera o app (dono); F6 com o simulador |
| 4.15 | A batida do navegador gravada e lida por ninguém | resolvido pelo desenho (`ops.worker_beats` lida pela saúde) |
| 4.16 | Lacunas das regras do resultado e do mercado | F6 para o resultado (1 a 2); F13 para o mercado (`mercado-v3`) |
| 4.17 | Telas de protocolo nunca percorridas com protocolo real | depois do ar |
| 4.18 | e-SAJ só com passos genéricos | depois do ar, se um escritório precisar do TJAL ou do TJMS |
| 4.19 | O tribunal de reprise do piloto | sai, junto com o piloto (decisão 3 do usuário) |
| 4.20 | O lembrete de audiência não diz o que custa faltar (Lei 9.099, art. 51, I; CPC, art. 334, § 8º) | D52, levada ao dono em 2026-11-12 e sem resposta; antes de submeter os modelos de aviso (F4) |

### 9.5 Atendimento e WhatsApp

| # | Item | Destino |
|---|---|---|
| 5.1 | O app do OneJur na Meta | espera o dono; depois, 1 a 2 dias (respostas reais nos contratos, o Signup, os modelos, a foto do perfil) |
| 5.2 | Modelos aprovados pela Meta | espera o app e a submissão pela conta de cada escritório |
| 5.3 | As chaves VAPID de produção | F9 |
| 5.4 | As chaves do OpenWA no ambiente novo | F4 (o contêiner em `infra/`, sem Chatwoot) e F9; D34 |
| 5.5 | Transmissões só pela API oficial e só a quem autorizou | D35: o registro de autorização em F4, o envio depois do parecer e do app |
| 5.6 | Comentários e Direct do Instagram | depois do ar; a coluna `channel` na conversa desde F4 |
| 5.7 | O aceite de contato dos formulários do site | D35 (o mesmo registro); espera o parecer |
| 5.8 | Tempo de resposta em horário comercial | D16 |
| 5.9 | O defeito "escritório Escritório X" | F4: a regra única do nome do escritório numa frase, com teste (0,5 a 1); vale também para o lembrete de cobrança |
| 5.10 | Conexões mostra "Conectado" logo depois de desligar | resolvido pelo desenho em F4 (o comando devolve o estado novo, "Desligando", a saída do fornecedor num trabalho) |
| 5.11 | Apagar a pessoa não alcança as conversas nem as saídas dos turnos; sem guarda para conversas de não clientes | D10; F4 e F2 (0,5 a 1) |
| 5.12 | Textos que o dono deve (honorários e dúvidas, o domínio do link do cliente) | espera o dono (D9) e o domínio, que a gestão dá |
| 5.13 | Limites conhecidos do adaptador | depois do ar |
| 5.14 | Memória do OpenWA por número | D7 (faixa e preço) e D34 (teto por servidor); medida em F4 (medida 16 da seção 13.1), e a soma dos três ambientes no VPS na 4.5 |
| 5.15 | O desligamento do sistema antigo neste domínio | seção 12 |

### 9.6 Marketing, CRM e o site do escritório

| # | Item | Destino |
|---|---|---|
| 6.1 | O vídeo da arte (reel por carrossel e story animado) | D36; em F12 se o sim vier antes, senão depois do ar; a pauta v6 do reel vai junto |
| 6.2 | Publicar o Conteúdo pela Meta, Comentários e Direct, Perfil, Anúncios e a Mesa, gasto por campanha | depois do ar; espera o app da Meta e, para anúncios, o parecer |
| 6.3 | Formulários e Transmissões | D35; espera o parecer |
| 6.4 | Publicar o site do escritório | F12, quando a gestão der o domínio dos sites e o DNS curinga, o MX conferido no Registro.br e a `PAGESPEED_API_KEY` (opcional); a borda só com o Orkestree avisado |
| 6.5 | Radar: DataJud, DataForSEO, radar de voos, mapa público, concorrência | depois do ar (o parecer, D38, U3) |
| 6.6 | "Indicada a colega" no Funil | D37 (canvas); F12 |
| 6.7 | "Reuniões" no topo do Funil | D37 (o mesmo canvas); F12 |
| 6.8 | Pedido de conteúdo em texto por uma pessoa | F12 (0,5 a 1) |
| 6.9 | Decisões do usuário relatadas pelas frentes | U2, U3, U4 |
| 6.10 | Falhas achadas | resolvidas pelo desenho em F3 e F12: o cartão sem cópia do nome (o apagamento alcança), um lead e um canal guardados com a precedência do cartão e `site` no vocabulário, uma leitura dos assuntos (`mkt.asked_topics`), os arquivos fora do Postgres, o modelo escolhido por tarefa |
| 6.11 | Commits locais nunca publicados | parte da paridade de F12 e F8 (4ab3efcb, 40851f50, a28105e3, df7c2079, 45db787f, 6ff5a77d, 859cec28, 97605513, 85e74087, de405558, 99e2ee88, 73787cca, 271778cd) |

### 9.7 IA, peças, biblioteca e autonomia

| # | Item | Destino |
|---|---|---|
| 7.1 | IA incluída numa faixa | D7; o mecanismo em F2 |
| 7.2 | A chave do provedor da transcrição (Gemini) | D26 |
| 7.3 | O curador do conteúdo da plataforma | D23 |
| 7.4 | Cache das instruções e o seu custo | F2 |
| 7.5 | A raia de lote | depois do ar |
| 7.6 | Conjuntos de avaliação por tarefa | F2 para as tarefas que escolhem modelo; cada fase para as suas; todos pelo job manual `avaliar`, com a chave de desenvolvimento da U7 e dentro do teto do mês |
| 7.7 | Uma chamada por conteúdo | F2 (1 a 2) e as instruções unidas em F3, F4 e F6, em sombra: como versão nova do texto geral (`module_key` nulo), que vale para todo escritório, e, nas tarefas que o módulo versiona, também como texto do módulo, que só chega aos casos dele por uma versão publicada do módulo; sem a U7, F3, F4 e F6 publicam as instruções antigas adaptadas aos tipos novos, e a versão unida só vale depois de passar nos conjuntos de avaliação rodados com a chave de produção em F9 (4.7) |
| 7.8 | Transmissão para quem espera | F2 (raia interativa) e F5 (seguir a peça sem sondagem) |
| 7.9 | A saída guardada para sempre; o apagamento pela metade | D10; F2 |
| 7.10 | O executor com ferramentas | sai: nunca construído, e o inventário recomenda deixar de fora |
| 7.11 | A busca nos textos da biblioteca | depois do ar |
| 7.12 | Conferir o trecho transcrito contra a fonte | depois do ar |
| 7.13 | Fontes sugeridas a partir do modelo enviado | D25; F5 com o sim |
| 7.14 | A medida de que o advogado leu | depois do ar |
| 7.15 | Limites da peça (mascaramento e caracteres do PDF) | F5 (a fonte Unicode, 0,5 a 1); o alcance do mascaramento é D27 |
| 7.16 | A meta da triagem para sair da sombra | D28 |
| 7.17 | A versão de instrução que só existe no banco | F2, das sementes lidas do projeto antigo antes de apagá-lo, guardadas numa pasta durável com o manifesto conferido antes do apagamento da D49 (seção 12.2, passo 4) |
| 7.18 | O nome do produto nas instruções e nos rótulos | F2 (versões novas) e F0 (catálogo) |
| 7.19 | O contrato de saída de todas as tarefas | F2 |
| 7.20 | Esforço e teto obrigatórios por versão | F2 |
| 7.21 | Teto por escritório nas raias de IA | F0 (a reserva) e F2 |
| 7.22 | A peça em Word no papel do escritório | D24 |
| 7.23 | As teses da unidade lidas pela peça | F13 (o operador confere a amostra de 30 e libera) |
| 7.24 | A peça do processo pelo canal do tribunal | espera o acesso ao MNI (dono); o código em F6 |
| 7.25 | O site promete "advogado no controle de cada decisão" | D13 |

### 9.8 Financeiro

| # | Item | Destino |
|---|---|---|
| 8.1 | FIN-A1 termos de honorários por área e tipo de caso | F10, depois do canvas (dono) |
| 8.2 | FIN-A2 centros de custo por área | F10, no mesmo canvas |
| 8.3 | FIN-A3 o trabalho do OneJur aparecendo como tarefa em "Para cobrar ou informar" | resolvido pelo desenho em F10 (a linha só quando a régua está desligada ou terminou) |
| 8.4 | FIN-A4 console do operador para o plano de contas, os caminhos e os números | depois do ar; até lá, por migração |
| 8.5 | FIN-A5 extrato CSV de colunas desconhecidas | depois do ar |
| 8.6 | FIN-A6 contas antigas de colunas desconhecidas | depois do ar, com um cabeçalho real |
| 8.7 | FIN-A7 lembrete a um telefone real | espera o app da Meta |
| 8.8 | FIN-A8 "O escritório Escritório X" no lembrete | a regra de F4, aplicada em F10 |
| 8.9 | FIN-A9 o alerta contra golpe ao lado do Pix | D18 |
| 8.10 | FIN-A10 limites da leitura do dinheiro no extrato | depois do ar |
| 8.11 | FIN-A11 limites do caminho direto | depois do ar; o caminho do TJGO e dos outros tribunais conferido pelo operador |
| 8.12 | FIN-A12 limites das contas | depois do ar |
| 8.13 | FIN-A13 limites dos honorários | depois do ar |
| 8.14 | FIN-A14 recibo e prestação no WhatsApp | depois do ar; espera o app da Meta (modelo próprio) |
| 8.15 | FIN-A15 o pacote do contador nunca rodou | F10 com o dublê; o envio real espera o remetente, no domínio que a gestão dá |
| 8.16 | FIN-A16 o plano de contas provisório | D21 |
| 8.17 | FIN-A17 as palavras do recibo e da prestação | D21 |
| 8.18 | FIN-A18 relatórios (a Lei 14.905/2024, o orçamento sem receita, o XML da nota) | depois do ar |
| 8.19 | FIN-A19 o holerite lido por quem só vê os livros | resolvido pelo desenho em F10 e F11 (nomes e salários só a quem lança ou configura) |
| 8.20 | FIN-A20 a guarda contada do movimento | D10 (o curador confirma) |
| 8.21 | FIN-A21 o CNPJ do recibo vindo da cobrança do ONE | resolvido pelo desenho (o documento do escritório em `core.firm_profile`) |
| 8.22 | FIN-A22 a regra do lint não cobre tudo | resolvido pelo desenho (a fatia inteira, simétrica, mais o teste de catálogo) |
| 8.23 | FIN-A23 documentos desatualizados | F10 (o `PRODUCT.md` do OneJur diz o que os livros fazem e a linha do dinheiro desde 2026-12-03) |
| 8.24 | FIN-A24 o trabalho do OneJur nos livros contado pela metade | D22 |

### 9.9 Módulo Direito do Passageiro

| # | Item | Destino |
|---|---|---|
| 9.1 | A primeira palavra a um passageiro real | espera o parecer sobre captação; F13 constrói atrás da liberação do operador |
| 9.2 | O escritório recebendo passageiros de agência | espera o mesmo parecer; F13 (D40) |
| 9.3 | FlightAware | espera a chave e o comercial (D7); F13 com o simulador; se a D54 trouxer passageiros, pedida logo que ela responde (3.3) |
| 9.4 | REDEMET | espera o cadastro da chave (dono); F13 com o simulador; se a D54 trouxer passageiros, pedida logo que ela responde (3.3) |
| 9.5 | O passageiro cadastra a viagem antes de voar (M4 S12) | depois do ar; espera o parecer, a FlightAware e o app da Meta |
| 9.6 | Os textos da plataforma para o curador | D23 |
| 9.7 | Teses do mercado em sombra | F13 (o operador confere a amostra de 30 e libera) |
| 9.8 | Fontes pagas de jurimetria e DataJud | D39; depois do ar |
| 9.9 | A leitura do mercado por tarefa de IA | depois do ar; pede um jeito de cobrar as execuções da própria plataforma |
| 9.10 | Lacunas de `mercado-v2` | F13 (1 a 2) |
| 9.11 | O monitor de voo como adicional, nunca aplicado | F13 (o direito aplicado, 0,5); se é recurso de faixa ou adicional, e o preço, são D6 e D7 |
| 9.12 | Lacunas de automação (o clima, a causa alegada, a triagem do Tema 1.417) | F13, nos blocos do módulo |
| 9.13 | O cartão Viagens | U2; F13 |
| 9.14 | Os 52 aeroportos com o sinal dos voos | U3; depois do ar |
| 9.15 | O radar dos voos da ANAC | U3; depois do ar |
| 9.16 | Notas dos tribunais sobre a família dividida | F13 (o operador lê outros tribunais; dado) |
| 9.17 | O perfil de reclamação prévia das unidades vazio | F13 (o operador lê os atos; dado) |
| 9.18 | O custo da IA no histórico de carteira aberta pelo DJEN | D31, decidida em 2026-12-15: cerca de R$ 0,44 por ação importada, metade em lote depois do ar |
| 9.19 | O aviso de 72 horas | D14 |
| 9.20 | O segundo problema da mesma viagem vira caso separado | fica como limite conhecido; um advogado pode juntar |
| 9.21 | O cadastro da agência num diálogo centrado | resolvido pelo desenho (painel lateral, F13) |
| 9.22 | `module_snapshot` copia toda peça da plataforma | resolvido pelo desenho (filtro por `module_key`, F2 e F13) |
| 9.23 | Resíduos do geral primeiro | resolvidos pelo desenho em F3 (`cases.module` sem padrão, a lista sem companhias) |
| 9.24 | O teste de ponta a ponta da agência pede duas contas | F13, na homologação, com uma conta de escritório e uma de agência |
| 9.25 | Companhias aéreas sem console | F13 (os consoles do módulo), porque `pax.airlines` nasce com o esquema `pax` |
| 9.26 | O foro na sede da companhia (Lei 9.099, art. 4º, I), que a regra do dono recusa salvo numa cidade da viagem | D51, levada ao dono em 2026-11-12 e sem resposta |

### 9.10 Console do operador e serviços da plataforma

| # | Item | Destino |
|---|---|---|
| 10.1 | A cerca do operador sem o segundo fator no banco | resolvido pelo desenho em F1 (papel `operator` em AAL2, `ops.operators`, teste gerado) |
| 10.2 | A recuperação do operador | D4; o roteiro de emergência em F1 |
| 10.3 | A duração da visita nunca é lida | resolvido pelo desenho (lida no servidor por `private.knobs()`) |
| 10.4 | Bloquear não encerra as sessões | resolvido pelo desenho (`core.end_sessions` e `my_viewer`) |
| 10.5 | O pedido de acesso chega só pelo sino | F1, também por e-mail (D41) |
| 10.6 | Visita a pessoas de agência sem a autorização da agência | D41; F13 |
| 10.7 | Textos legais não publicados e sem tela de publicar | F1 (a tela de publicar); os textos são D9 |
| 10.8 | Funções do operador sem tela | F1 a de publicar os textos legais; os PSC e os limites de arquivo em F6 (`/admin/tribunais`); as companhias em F13 |
| 10.9 | Eventos de uso sem tela | F1 (o cartão de uso no console) |
| 10.10 | E-mails do login do produto anterior | F9, no domínio que a gestão dá |
| 10.11 | A chave do Resend e o remetente não conferidos | espera o domínio, que a gestão dá; F9 |
| 10.12 | A cópia dentro do projeto que ela protege | resolvido pelo desenho em F9 (D46) |
| 10.13 | Nenhum alerta ao operador | F9 (dois lugares) |
| 10.14 | Apagar dados de teste vale para qualquer escritório | D44; F1 |
| 10.15 | Auditoria inventável e eventos gravados depois do fato | resolvido pelo desenho em F0 (`record_audit`, lista fechada) |
| 10.16 | O operador lê o conteúdo de todos os escritórios por 61 políticas | D43; as políticas não voltam |
| 10.17 | O funil herdado e a escada de cobrança herdada | D13 e D6 |
| 10.18 | Os direitos da própria conta | D10; F1 |
| 10.19 | A retenção espalhada por rotinas | resolvido pelo desenho em F1 (`ops.retention_policies`); os prazos são D10 |

### 9.11 Site público e marca

| # | Item | Destino |
|---|---|---|
| 11.1 | Os textos legais não existem | D9; F8 diz "ainda não publicado" até lá |
| 11.2 | As páginas legais com a mesma descrição | U5; F8 |
| 11.3 | "Não conseguimos carregar" quando o texto não existe | resolvido pelo desenho em F8 (dois estados) |
| 11.4 | Leitura que falha vira lista vazia na ajuda e no blog | resolvido pelo desenho em F8 (fica a última versão boa) |
| 11.5 | Textos do início vencidos (piloto e protocolo) | F8, aprovados pelo dono (D13) |
| 11.6 | A frase da marca desencontrada | D12; o `BRAND` lido em todo lugar (F0) |
| 11.7 | A empresa que opera ausente do rodapé | D9; F8 |
| 11.8 | Canais de suporte vazios | espera o dono (o WhatsApp ou o e-mail de suporte do OneJur) |
| 11.9 | Rastreadores e conversões | D13 |
| 11.10 | Domínio e remetente | da gestão, fora do plano |
| 11.11 | E-mails do login do produto anterior | F9, no domínio que a gestão dá |
| 11.12 | O logo provisório e a identidade oficial | D12; F8 |
| 11.13 | Skills, regras e `DESIGN.md` do produto anterior | F0 (o harness) e F8 (as do site) |
| 11.14 | Ajuda e blog sem conteúdo; `/novidades` | D13; F8 (os links escondidos até o primeiro artigo; `/novidades` sai) |
| 11.15 | A extensão com o nome ONE e o ícone de 512 px como 128 | F6 (o ícone pelo script) e D33 |
| 11.16 | A página de planos | espera os preços (D7); a página lê `billing.plans` quando houver |
| 11.17 | A troca do nome em tudo | F0 e cada fase |

### 9.12 Trabalho de fundo, infraestrutura e engenharia

| # | Item | Destino |
|---|---|---|
| 12.1 | Desligar de vez o sistema antigo | seção 12 |
| 12.2 | A cópia local do sistema antigo com dados pessoais | D49; apagada agora, depois da leitura das linhas da plataforma (seção 12.2) |
| 12.3 | O repositório novo | o usuário (decisão 1) |
| 12.4 | O projeto Supabase | o usuário agora (Free); F9 (Pro) |
| 12.5 | O projeto Vercel | F9, ou F3 se a U8 trouxer a prévia hospedada (o Pro antes da primeira versão hospedada) |
| 12.6 | O lugar no VPS e a borda partilhada | o usuário (seção 3); a borda só com o Orkestree avisado |
| 12.7 | A borda dos sites dos escritórios | F12, no domínio que a gestão dá |
| 12.8 | A cópia fora do fornecedor e o ensaio | F9 (D46) |
| 12.9 | O e-mail dos alertas | F9; espera o domínio, que a gestão dá |
| 12.10 | As medidas do primeiro dia | F0 (seção 13) |
| 12.11 | As palavras de engenharia do `CLAUDE.md` | D1 |
| 12.12 | O `receber.sh` instalado à mão | F0 (versionado, com conferência do hash); aceita só o pacote do app, e o `infra/compose.yml` e os Dockerfiles entram só pelo passo de preparação do usuário (3.1, 4.5) |
| 12.13 | Os interruptores de captura como dado | F0 e F6 (`ref.settings`: DJEN ligado; mercado desligado até D30; leitura do tribunal só onde há fonte; agregador conforme D32) |
| 12.14 | Os tratadores de cada varredura | cada fase (a tabela da seção 4.5) |
| 12.15 | O registro do que é temporário | F0 (`docs/temporario.json`) |
| 12.16 | As fontes do Word na raia render | F1 (as métricas Liberation, Carlito e Caladea na imagem; a tela continua oferecendo o PDF que o Word salva) |

### 9.13 O que as frentes relataram em 2026-12-08

| Frente | Item | Destino |
|---|---|---|
| Artes (UI) | As regras de 73787cca e 4ab3efcb (número citado nunca sozinho, textos dos cartões numa coluna, nome de arquivo até 40 caracteres em palavra inteira, rótulo de duas linhas recusado, o hash com a versão do leiaute) e os limites (rótulo 24; texto do cartão 46, 31 e 29) | F12, como testes |
| Artes | O reel e o story (canvas W63iFtB3Pp6itELWnzqjhF: um serviço de vídeos de 1 GB e 1 CPU, a trilha composta em código, Sóbria, Calma, Sem trilha; a letra do reel é a do carrossel vezes 828/936, com piso de 44 px) | D36 |
| Artes | A citação na arte com fonte própria (só ideia) | depois do ar; é mudança visual, pede canvas do dono |
| Conteúdo (Melhorias) | A pauta no tamanho que a arte cabe, os tamanhos medidos juntos, as palavras do título pela largura com a pontuação, a mudança de um advogado zerando as rodadas, o encaixe conferido no código antes da arte (a tabela de larguras do Chromium presa ao hash da fonte) | F12 |
| Conteúdo | A pauta v6 do reel | com D36 |
| Conteúdo | Publicar pelo app da Meta | depois do ar; espera o app |
| Site do escritório (Casos) | A conversa que encontra o escritório antes do passo a passo entra no Funil (0396) | F12 (paridade) |
| Site do escritório | A rota "fechado" carrega o assunto, senão o lead some do Funil | F4 (o encaminhamento guarda o assunto à parte de "atendido ou não") e F12 |
| Site do escritório | O plural certo de um funil de uma pessoa | F12 |
| Site do escritório | Publicar: domínio e DNS curinga, TLS sob demanda na borda (escrito para o `borda.sh` do Orkestree, nunca aplicado), a pasta dos sites, o MX no Registro.br, a `PAGESPEED_API_KEY` | F12, quando a gestão der o domínio |
| Site do escritório | "escritório Escritório X" quando o nome começa por Escritório | F4 |
| Site do escritório | Conexões mostrando "Conectado" depois de desligar (não confirmado) | F4, pelo desenho |
| Deploy e Testes | O Nano parou de 03:18Z a 12:22Z de 2026-12-08 e voltou a usar 511 MB de swap 15 minutos depois de reiniciado; projetos Small ou maiores, em São Paulo | seção 3 (produção em Small em São Paulo, desenvolvimento nunca é produção) e 4.5 (disjuntor do banco, alertas de dois lugares, diárias espalhadas) |
| Deploy e Testes | O servidor de artes desenha com pouca memória no VPS | 4.5 (a raia render com limite de memória próprio, um trabalho por vez, a ferramenta fechada quando parada) |
| M7 (Automação Marketing) | O cartão Viagens; os 52 aeroportos; os nomes dos grupos no menu de listas | U2, U3, U4 |
| M7 | Descrições iguais nas páginas `/legal` | U5 |
| M7 | O parecer sobre captação, o app da Meta, a conta do DataForSEO, o radar dos voos da ANAC | esperam o dono (D38, U3) |
| M7 | Lição: duas sessões gravando o `HISTORICO.md` e o `ARCHITECTURE.md` a partir de cópias velhas apagaram as linhas uma da outra | seção 11 (cópia fresca, `git diff --cached`, só acréscimo, `merge=union`, a checagem no gancho `commit-msg`) |
| M7 | Lição: duas sessões pegaram o mesmo número de migração | seção 11 (o alocador) e 4.8 (a recusa no fluxo) |

### 9.14 As esperas antigas do dono (`CLAUDE.md` do ONE)

| Espera | Destino |
|---|---|
| O cadastro na REDEMET | 9.4 |
| Os projetos Supabase em São Paulo | o Free agora (o usuário); o Pro em F9 |
| O Vercel Pro | F9 |
| A identidade oficial | D12 (o provisório até ela) |
| Os textos legais | D9 |
| O app da plataforma na Meta | 5.1 |
| O contrato do Serpro | 3.1 |
| A chave da FlightAware | 9.3 |
| O agregador de andamento (chaves de teste e contrato; a amostra fora de GO o OneJur monta pelo DJEN) | D32 |
| O cabeçalho de uma exportação do Astrea | 3.4 |
| O teste do posto de protocolo no eproc e no PJe com um advogado | 4.3 |
| A meta para uma categoria da triagem sair da sombra | D28 |
| O projeto do Google Cloud para a agenda | 4.8 |
| O ajuste da IA por escritório (a IA incluída numa faixa) | D7 |
| O cliente MNI e o protocolo pelo canal do próprio tribunal | 4.1 e 7.24 |
| As rodadas que restavam do M7 | o que foi construído está na paridade das fases; o que espera a Meta ou o parecer fica depois do ar |

---

## 10. O que não se refaz

### 10.1 Resíduo e partes herdadas que não voltam

| O quê | Tamanho no ONE [m] | Por quê |
|---|---|---|
| O Chatwoot inteiro: pacote, rotas, painel, tabelas e colunas `chatwoot_*`, a seção do painel antigo, a pilha no VPS | cerca de 12.200 linhas, 6 tabelas, 29 funções, 4 contêineres, 725 MB | o dono decidiu em 2026-12-03 que a tela própria do atendimento substitui o painel; o OneJur nasce com ela |
| O kit `packages/atendimento` (robô, modelos, `gerado/`, `escolhas.json`) | o robô de 2.566 linhas nunca ligado | nunca rodou; só os arquivos do OpenWA vão para `infra/` |
| O chat de teste antigo (`test_chats`, `lib/test-chat`, `app/t/[token]/test-chat.tsx`, o provedor `test`) | 12 funções | decisão do dono de 2026-11-11; o celular de teste do atendente o substitui; as ferramentas do escritório de teste e o tribunal de teste ficam |
| O Inngest (pacote, rota, passo do deploy, chave) | 30 simulações em testes, cerca de 157 pacotes no lockfile | não guarda nada desde 2026-11-14 |
| O espelho Drizzle e `db:schema:pull` | 8.455 linhas, 141 de 313 tabelas, sem importador | os tipos são gerados do banco |
| `soon()`, `sweepWhileUsed`, o `after()` com trabalho, a batida no fim | cerca de 60 chamadas | a regra 6 nova: a fila única e nada no servidor das telas |
| Os sete pulsos por hash e `useLiveRead` como estava | 6,3% do tempo do banco | as marcas |
| As 231 travas da visita, as 268 conferências nos corpos, as 52 do cookie | | a transação só de leitura |
| As 61 políticas de leitura do operador sobre o conteúdo dos escritórios | | o console vê a conta; o conteúdo só por visita autorizada (D43) |
| `case_standing` e as outras cópias de regra em SQL | 29,8 kB só a do estado do caso | uma regra só, em TypeScript, guardada |
| As 52 filas embutidas e as funções `claim_*` | 173 colunas em 48 tabelas | a fila única |
| O segundo balde de arquivos e a cópia lógica dentro do projeto | 7.045 objetos no balde de cópias | a cópia fora do fornecedor, com ensaio |
| `notice_optins` | | nenhum escritor desde 0088 |
| Os provedores OpenAI e OpenRouter e `strict-schema` | 598 linhas e 366 de testes | nenhuma versão de instrução os nomeia |
| O MUI e o Emotion na área logada, no site e nas páginas por token; `@mui/lab` em beta; os 686 ícones sem uso; 6 dependências sem import; o CSS de componentes que nunca aparecem; a camada branca e o portão de montagem | primeira carga de 469 a 772 kB | o kit sobre Tailwind e primitivas MIT (E11) |
| Os 15 arquétipos de site sem uso, `green.css`, `orange.css`, `purple.css`, o espelho `native`, o GSAP e as cinco skills do GSAP, `formik` e `yup` | 1.345 linhas de arquétipos | o site estático com o kit; o movimento em CSS |
| Os documentos e textos do produto anterior: `docs/BILLING*.md`, `SEO.md`, `TRACKING.md`, `HOME-COPY.md`, o `DEPLOY.md` do flyee.club, os modelos de e-mail com "FlyeeClub", as linhas de Stripe e flyee.club no `.env.example` e no `.vercelignore` | 7 documentos, cerca de 2.040 linhas | o OneJur escreve os seus |
| `stash@{0}`, a reforma da casca pública do produto anterior | | fora do plano desde o M0 |
| A escada de cobrança herdada fora do que a D6 mantém: acesso avulso, concessões, adicionais (`modules`, `subscription_modules`), camada de moeda, garantia, atribuição, eventos de conversão, prévia da oferta | cerca de 10.400 linhas, 12 tabelas (9 vazias) | o OneJur cobra uma assinatura; o resto só faria falta se uma venda pedisse (D6) |
| A newsletter, os comentários do blog, `news` e `members`, o grupo de tradução da ajuda | 0 linhas em produção, o que não decide nada num produto que não foi lançado | D13, recomendação ainda sem resposta (seção 10.2) |
| As cerca de 21 funções sem chamador e as correções de dado que rodaram uma vez | | nada as chama |
| O tribunal de reprise do piloto | nunca construído | o piloto acabou (decisão 3 do usuário) |
| O caminho do Supabase local com Docker (`db:start`, `db:stop`, `test:db`) | | nunca rodou nesta máquina |
| `organizations.slug`, as colunas `billing_*` na tabela do escritório, o valor padrão de `cases.module`, as 17 colunas do módulo em `cases` | | ninguém lê o `slug`; o resto vai para a configuração tipada, `billing.billing_profiles` e `pax.case_facts` |
| O executor com ferramentas | nunca construído | o inventário recomenda deixar de fora |

### 10.2 O que é do dono decidir antes de reconstruir ou largar

- **A escada de cobrança herdada** (D6): o plano constrói só a assinatura recorrente em reais com faixas, cupons, Pix e cartão, carência e cortesia.
- **O funil herdado do site** (D5 e D13): a lista de espera, a newsletter, a atribuição, as conversões, o blog com comentários, os comunicados, os rastreadores.
- **As decisões judiciais brutas** (D30): só cubos no banco; o bruto fora do banco transacional e da cópia.
- **`packages/presence`** (5.386 linhas, o diagnóstico do site do escritório): a revisão perguntou se esse escopo é o que se quer manter. O plano o leva como está em F12, porque está construído, testado e não custa nada parado; se o dono quiser um escopo menor, sai sem custo.
- **Os 12 arquétipos de site sem importador**, que a revisão via como o kit do site oficial: o plano não os leva. Quando a identidade oficial vier, o site oficial é composto com o kit.
- **A cópia local do ONE e o que sobra dele** (D49).

---

## 11. Como as sessões trabalham

**Frentes por fase.** Uma sessão do Claude por frente, numa worktree própria.

| Período | Com 3 sessões | Com 5 sessões |
|---|---|---|
| F0 | A: banco, caminho do servidor, marcas. B: kit, layouts, catálogo, canvas. C: CI, harness, trabalhador, mecanismos | as mesmas três; uma quarta nas medidas e nos mecanismos |
| F1, F2, F8 | A: F1 (sessão, identidade, cobrança), o núcleo primeiro. B: F8, depois as telas de F1 com o canvas aprovado. C: o resto de F0 até o núcleo de F1 ficar pronto, então F2 (o executor antes do perfil e dos roteiros de F1), depois a regra do estado do caso (F3) como código puro | A: F1 núcleo. B: F1 telas. C: F2, depois do núcleo de F1. D: F8. E: a regra do estado do caso (F3) como código puro |
| F3 a F6 | A: F3, depois F6 com C. B: F4. C: F5, depois F6 (duas sessões em F6 depois de F5) | A: F3. B: F4. C: F5, depois o protocolo de F6 com D. D: o que de F6 não espera F5 (a referência, o DJEN, os prazos, as audiências), depois o resto com C. E: F3 telas e a página do cliente |
| O núcleo do módulo, se a D42 for sim | B: depois de F4, o núcleo de F13: as regras, o VRA e a entrada na conversa; a peça com os fatos da viagem, depois de F5; a abertura pelo DJEN, depois da captura de F6 | E: depois das telas de F3 e da página do cliente, o núcleo de F13, na mesma ordem |
| F7, F9 | A: F7. B: F9. C: as correções das caminhadas | idem, mais o começo de F10 e a preparação da recaptura do mercado, que roda na produção a partir de F9 (D30) |
| Depois do ar | uma frente por fase de F10 a F13, até três ao mesmo tempo | uma por fase |

**Um alocador de números de migração.**

- `npm run db:new <assunto>` roda `scripts/db-new.mjs`. O estado do alocador mora fora da árvore versionada, em `$(git rev-parse --git-common-dir)/onejur/migracoes.json`, que todas as worktrees desta máquina partilham; o script toma uma trava exclusiva (um arquivo criado em modo exclusivo) ao lado dele.
- Com a trava, ele lê esse arquivo, reserva o próximo número, grava nele, acrescenta a linha "número · sessão · assunto · data" ao `NUMEROS.md` da própria worktree, cria o arquivo da migração e solta a trava. Um `NUMEROS.md` versionado, que fica velho em cada ramo, nunca é a fonte do próximo número.
- O `NUMEROS.md` tem `merge=union` no `.gitattributes`, e a sessão faz o commit da sua linha junto com a sua migração. Nenhuma sessão trabalha no checkout principal, e ninguém faz commit nele.
- Uma sessão fora desta máquina (o Codex noutro lugar, uma sessão na nuvem) não cria migração numerada.
- A CI e um gancho `pre-push` recusam dois arquivos com o mesmo número. O fluxo e o `db:migrate:dev` recusam um arquivo pendente com número abaixo do maior aplicado, salvo quando o `NUMEROS.md` o dá como reservado e ainda não aplicado, ou com marca explícita (4.8).
- Funções, políticas, gatilhos e grants não usam número: são arquivos que se reaplicam, e era neles que a maior parte das colisões acontecia.

**Documentos escritos a partir de uma cópia fresca.**

- Antes de mexer em `docs/HISTORICO.md` ou em `apps/web/ARCHITECTURE.md`, a sessão traz `main` (`git fetch` e rebase) e edita o arquivo como ele está naquele momento.
- Antes de todo commit, `git diff --cached` é lido.
- Um gancho `commit-msg` (o pre-commit roda antes de a mensagem existir) recusa um commit que apague linhas do `HISTORICO.md`: só acréscimo, salvo marca explícita na mensagem. O `HISTORICO.md` tem `merge=union`.
- O `ARCHITECTURE.md` é dividido numa seção por frente, ou num arquivo por domínio e frente, editado só por ela: duas frentes do mesmo domínio (F1 núcleo e F1 telas, F3 e F3 telas) não escrevem na mesma seção.
- Foi isso que faltou em de405558 e 271778cd.

**LF em todo lugar.** `.gitattributes` com `* text=auto eol=lf` desde o primeiro commit, `core.autocrlf false` na configuração do repositório e os editores em LF. A soma das migrações e o hash dos objetos tiram a marca BOM e normalizam CRLF, e o harness recusa a BOM em `packages/db`: a soma é a mesma aqui e na CI.

**Commits e pushes.**

- Um commit por peça.
- Todo commit sai com o autor da conta dona da Vercel, pela configuração de git do próprio repositório, até a medida 15 da seção 13.1 mostrar que a entrega `--prebuilt` no Pro aceita outro autor: no ONE, a entrega já era pelo GitHub Actions com a CLI e um token, e a Vercel bloqueava o commit de outro autor (`TEAM_ACCESS_REQUIRED`).
- O pre-commit não esconde o trabalho de outra sessão: sem stash, só os arquivos preparados, formatação e lint sem tipos, em menos de 10 s. As checagens do harness só rodam quando os seus arquivos mudam.
- Sem pull request, um ramo chega a `main` assim: buscar, rebasear, conferir de novo, `git push origin HEAD:main` e repetir se o push for recusado. Uma worktree nunca abre `main` como ramo próprio, porque outra já o tem.
- Push só com a palavra do usuário, um por fatia pronta, por causa dos minutos da CI.
- Nunca um `.env`, nunca um token de sessão impresso, nunca um arquivo de ambiente antigo copiado.
- As fixtures só com pessoas inventadas: os CPFs 123.456.789-09, 529.982.247-25 e 111.444.777-35 e números de processo de 2099.

**Worktrees.**

- Cada sessão tem o seu `npm ci`, nunca uma junção para o `node_modules` de outra: a remoção de uma worktree com junção apagou a árvore principal em 2026-10-27.
- Cada sessão tem a sua pasta de dados do Postgres embutido e a sua porta. O `.env.local` de uma worktree aponta para o projeto Free só para ler e caminhar; quem migra o projeto Free é o job `dev` da CI (3.1 e 4.8), nunca uma worktree, e um trabalhador nesta máquina roda só contra o Postgres embutido (um trabalhador só por banco). Se a conta tiver a segunda vaga de projeto gratuito, ela serve de banco de rascunho para a caminhada de uma frente por vez, com trava, recriada a partir do `main`.
- As portas por worktree saem de uma faixa reservada (por exemplo, o app de 3200 a 3299 e o Postgres de 54400 a 54499), nunca a 3100, que é de outro projeto, nem a 54329, que o Postgres embutido do flyee-club pode estar usando. Antes de caminhar, `netstat` diz quem está na porta: um `next start` parado pelo TaskStop continua servindo o build antigo pelo processo filho.
- As worktrees ficam em `C:\AppsProjects\`, com o C maiúsculo: o vitest só roda a partir de um caminho com o drive em maiúscula. Um `tsc` longo tem a CPU conferida antes de se esperar por ele, porque já ficou parado sem CPU.
- Uma worktree é apagada só depois de conferido que nada nela é ligação para fora.

**O que vai para onde.**

- `docs/HISTORICO.md`: o que cada peça entregou, com as migrações, os tipos de trabalho, a caminhada e o que ela achou, do mais antigo ao mais novo.
- `apps/web/ARCHITECTURE.md`: o registro de cada tela (rota, partes e as suas leituras, ilhas, assuntos ao vivo, orçamento medido, o canvas que a aprovou).
- `docs/decisoes/`: uma decisão do dono por arquivo, com um índice gerado; é a fonte única delas.
- `CLAUDE.md`: o resumo das decisões de produto, apontando para `docs/decisoes/` (o harness falha se o resumo citar uma decisão que não existe ali), e a seção curta "onde estamos", que o `harness:check` segura.
- `src/domains/<nome>/CLAUDE.md`, espelhado num `AGENTS.md` aninhado para o Codex: o que vale ao trabalhar num domínio.
- `docs/temporario.json`: o que é provisório.

**A caminhada do usuário em cada fase.**

- No fim de cada fase, um build de produção é caminhado com dados inventados: durante a construção, `next build` e `next start` nesta máquina contra o projeto Free; depois de F9, a homologação.
- A caminhada cobre o computador e o celular, claro e escuro, pessoa nova e pessoa que volta, com as skills `product-verify` e `marketing-verify`.
- A fase só termina depois da caminhada e das correções.
- As telas seguem `product-screen` e `marketing-page` antes de serem construídas, e uma mudança visual entre telas passa por canvas antes.

---

## 12. O ONE antigo

### 12.1 Feito em 2026-12-08

- O sistema saiu do ar.
- Os endereços `one.flyee.club` e `one-platform-two.vercel.app` foram desligados.
- Os contêineres do ONE no VPS estão parados: o relógio, o navegador, o desenhista de artes, o conversor, o Gotenberg, a pilha do Chatwoot e o OpenWA.
- O repositório antigo está privado.
- Uma cópia lógica do banco e 64 arquivos foram guardados em `C:\AppsProjects\_backup-one-2026-12-08`. Ela tem dados pessoais.

### 12.2 Do usuário, agora, antes de F1 e nesta ordem

Nada do plano novo precisa dos dados ou dos segredos do ONE antigo, e guardá-los até o OneJur ir ao ar (de 6 a 21 meses, pelo calendário da seção 7.5) deixaria viva uma superfície com dados pessoais e chaves num servidor dividido. Por isso tudo sai agora, depois de lidas as linhas da plataforma.

1. Desligar os workflows de CI e de Deploy do repositório antigo (`onedeveloperapp/one-platform`): um push publicaria de novo na Vercel e no relógio do VPS.
2. Tirar a chave de entrega antiga do `authorized_keys` do usuário `one` no VPS (o comando forçado dela aceita um pacote com o próprio `compose.yml` e o sobe com Docker, o que equivale a root num servidor dividido com o Orkestree; a chave nova do OneJur não reabre esse acesso, porque o `receber.sh` aceita só o pacote do app e recusa compose, Dockerfile e volume, 3.1) e apagar do repositório antigo os segredos e as variáveis `ONE_VPS_CLOCK_KEY`, `ONE_VPS_SSH`, `ONE_VPS_KNOWN_HOSTS`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` e `PRODUCTION_URL`.
3. Tirar das variáveis do projeto Vercel antigo (`one-platform`) `VAULT_KEYS`, a chave de serviço do Supabase e `ANTHROPIC_API_KEY`, e apagar o projeto.
4. **Feito pelo Claude em 2026-12-08.** As linhas da plataforma foram lidas do projeto Supabase antigo, numa transação só de leitura e sem tocar nenhuma tabela de escritório, para `C:\AppsProjects\_sementes-one-2026-12-08`, fora da pasta temporária e fora dos dois repositórios (o `LEIAME.md` diz o que tem): 33 tabelas e 11.264 linhas, entre elas `prompt_versions` (115 versões, 2 delas gravadas depois da cópia das 03:00 UTC), `module_versions`, `piece_kinds`, os modelos e as fontes sem escritório (`draft_templates` e `legal_sources` com o escritório vazio), os dados de referência dos tribunais, os calendários forenses, os aeroportos e as companhias, e `platform_settings`, onde ficam os preços de IA (`ai_prices` é uma chave dela, não uma tabela). As colunas que apontam para uma conta de pessoa (`created_by`, `updated_by`) saíram. O `manifesto.json` tem a contagem e o sha256 de cada tabela; uma segunda leitura do projeto deu os mesmos 33 hashes; nenhuma linha leva escritório; a busca por CPF, número de processo, e-mail, telefone e inscrição na OAB achou só exemplos sequenciais. Contra a cópia local `C:\AppsProjects\_backup-one-2026-12-08`, depois de igualar o formato das datas e dos números, sobram só as linhas gravadas depois das 03:00 UTC: 2 versões de instrução e 1 troca de ativa, 3 migrações, 2 comarcas, 11 áreas do foro, a amostragem diária dos sistemas de tribunal, os números do radar e as duas batidas. Antes do passo 5, basta conferir que a pasta continua com os 33 arquivos e o manifesto.
5. **Feito em 2026-12-10**, depois de conferidas as sementes contra o manifesto (33 tabelas, 11.264 linhas, todos os hashes iguais). Com o sim do dono à D49: apagar o projeto Supabase antigo (ou, se o dono quiser guardá-lo um tempo, girar as chaves e a senha e pausá-lo: um projeto pausado do plano gratuito pode ser restaurado por até um ano) e apagar a cópia local `C:\AppsProjects\_backup-one-2026-12-08`, que tem dados pessoais.
6. **Feito em 2026-12-10, de outro modo:** o Orkestree foi descontinuado pelo usuário, as duas sessões do OpenWA (a do ONE e a do Orkestree) foram desligadas pelo logout e o VPS foi reinstalado do zero, o que levou tudo o que estava nele. A ordem prevista era, no VPS, com a sessão do Orkestree avisada antes:
   1. encerrar cada sessão do OpenWA ligada a um número real, pelo celular do número ("Aparelhos conectados", pedido a cada escritório) ou subindo só o OpenWA, sem webhook, e chamando o logout: depois que a pilha sai com os volumes, o servidor não desloga mais ninguém;
   2. tirar `sites/one.caddy` (as rotas `atendimentoone.orkestree.com` e `waone.orkestree.com`), as variáveis `ONE_*` do `borda.env` e `borda-one` da lista de redes do compose da borda, recriar a borda e conferir os endereços do Orkestree: o proxy declara cada rede `borda-<pilha>` como externa, e sem esse passo a próxima recriação da borda falha e derruba os sites do Orkestree;
   3. rodar `docker compose down -v` em `one-relogio` e em `atendimento-one` (o Postgres do Chatwoot guarda cópias de conversas de clientes);
   4. rodar `docker network rm borda-one`;
   5. apagar `/opt/atendimento/one`, com `segredos/relogio.env`, que tem a chave de serviço e `VAULT_KEYS`;
   6. conferir que nenhum projeto compose do OneJur vai usar os nomes `one-relogio` ou `atendimento-*`.
7. Apagar o app do ONE no Inngest.
8. Apagar as pastas de bancos de teste do repositório antigo nesta máquina (cerca de 9,7 GB em `.cache/db-embedded`), só as que nenhuma sessão usa.
9. Só então, conferir quantos projetos gratuitos ativos a conta tem em todas as organizações em que é dona ou administradora (o limite é de dois, e os pausados não contam) e criar o projeto Free do OneJur (seção 3.3).
10. Revogar na origem, sem esperar o sim da D49 (pode vir logo depois do passo 4, porque nenhum passo seguinte precisa das chaves antigas): a `ANTHROPIC_API_KEY` de produção, no console da Anthropic; o `VERCEL_TOKEN`, nas configurações da conta da Vercel, provavelmente a mesma em que o projeto novo vai nascer; os tokens de sandbox da D4Sign e da ZapSign que o cofre antigo selou, nos dois fornecedores; e qualquer outra chave de fornecedor que o ONE usou, pelos nomes do `CLAUDE.md` antigo e do `apps/web/.env.example` (nunca um valor), onde existirem: `GEMINI_API_KEY`, `RESEND_API_KEY`, `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN`, `META_APP_SECRET` e `META_CAPI_TOKEN`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GA4_API_SECRET`, `JUDIT_API_KEY`, `ESCAVADOR_API_TOKEN`, `SERPRO_CONSUMER_SECRET`, `PSC_BIRDID_CLIENT_SECRET`, `PSC_SERPROID_CLIENT_SECRET`, `FLIGHTAWARE_API_KEY`, `REDEMET_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `STRIPE_SECRET_KEY` e as do Inngest. Depois que o passo 4 não precisar mais dele, apagar o `apps/web/.env.local` do repositório antigo. Uma chave revogada na origem não volta a valer, mesmo que uma cópia dela sobre num disco.

### 12.3 O que fica

O repositório antigo fica privado (conferido em 2026-12-08), como a especificação de paridade, só leitura. Do ONE antigo não fica mais nada: nem banco, nem cópia, nem segredo, nem contêiner. De cada chave da lista do passo 10, confere-se que foi revogada na origem, e não só tirada do lugar. Fica fora dele, de propósito, só a pasta das sementes da plataforma (`C:\AppsProjects\_sementes-one-2026-12-08`), sem dado de escritório, até as sementes entrarem no repositório novo.

---

## 13. Riscos e o que medir primeiro

### 13.1 O que medir em F0, antes de fixar o desenho

As respostas vão para `docs/medidas-f0.md`, cada uma com a decisão que tomou. Duas já têm resultado parcial, de 2026-12-08 (as medidas 3 e 6); o que falta delas continua a medir.

| # | Medida | Como | O que decide | A volta, se não der |
|---|---|---|---|---|
| 1 | O `alg` e a vida do token de acesso, e a conferência local | ler o cabeçalho de um token do projeto Free; conferir com `jose` contra as chaves embutidas; medir o interceptador | zero viagens no interceptador | girar as chaves para ES256 no painel (um clique) ou `getUser` com prazo |
| 2 | Uma função de definidor lendo `auth.sessions` | pgTAP e uma chamada no projeto Free | `my_viewer` recusa a sessão encerrada ou banida na requisição seguinte | vida do token de 10 minutos, dita ao dono |
| 3 | `LISTEN` pelo pooler em modo sessão, a partir do contêiner do `worker` no VPS (com a rede do compose) e desta máquina; o IPv6 numa rede própria do compose, sem mexer no daemon do servidor dividido; o `application_name` de cada processo visível em `pg_stat_activity` pelo pooler | um processo que escuta e outro que avisa, por uma hora; parcial em 2026-12-08: desta máquina até o projeto antigo (us-east-1), pelo pooler em modo sessão, os 5 avisos chegaram, de 315 a 467 ms do aviso à chegada, com 154 a 157 ms por ida e volta; falta medir do contêiner do VPS contra o projeto de São Paulo | o despertar do trabalhador em menos de 1 s; a batida junto com o `tick` | uma pergunta de uma instrução a cada 2 s na conexão aberta, sem HTTP, com orçamento próprio no `budgets.json`; ou o complemento IPv4 no Pro (cerca de US$ 4 por mês), que não existe no Free |
| 4 | Um papel de login próprio do trabalhador | criar o papel com os grants das funções `worker.*` e conectar pelo pooler | o trabalhador sem a chave de serviço (o `pg_dump` com o login `postgres` e a chave secreta ficam só no serviço `copias`) | entrar pelo `postgres` e `set local role` para um papel sem login criado pelas migrações |
| 5 | O Realtime no Free: canal privado com a política em `realtime.messages`, `realtime.send` de dentro da dobra, 200 conexões e 100 mensagens por segundo | uma tela de teste com várias abas | o empurrão das marcas e a prova real da política do canal com o ajudante de `private.firm()` | só a pergunta da marca: três por minuto (a cada 20 s) com a aba visível, nenhuma com a aba escondida; com o socket, uma por minuto |
| 6 | TypeScript 7 nativo com o Next 16 e as referências de projeto | `tsc -b` em todos os pacotes, a extensão e os tipos gerados; tempo e memória; o ESLint com o parser do `typescript-eslint` sobre todos os pacotes, com o `typescript` 6; parcial em 2026-12-08: o `tsc` 7.0.2 conferiu o `apps/web` do ONE antigo em 35,1 s com 3,2 GB (o TypeScript 5.8 levava 13 min 41 s na CI antiga), com 5 erros de tipos mais rigorosos; falta o código novo, com as referências de projeto e o Next 16 | o tempo da CI | o TypeScript 6.0.3 também no `tsc -b` |
| 7 | O pacote da casca e dos layouts | o script do Playwright sobre `next start`, que mede os bytes de script por rota; `next experimental-analyze` para a causa | os orçamentos de 115, 150 e 170 kB | tirar componentes da casca, carregar painéis ao abrir |
| 8 | O custo de escrita das marcas e o tempo de trava ao criar os gatilhos | uma escrita de uma linha (95º percentil) e uma importação de 5.000 linhas, no harness de duas conexões; commits por segundo com 8 e 16 escritores ao mesmo tempo, com e sem o aviso, e a espera no índice de `ops.dirty_firms` entre escritores do mesmo escritório | a linha do orçamento de escrita | marcas escritas pelo comando nas tabelas quentes, com o teste de cobertura |
| 9 | O postgres.js no pooler em modo transação, com `prepare: false` e as claims por transação | latência por transação desta máquina (a de `gru1` só em F9); dez requisições ao mesmo tempo numa instância com o Fluid compute, a espera no pool e as vagas ocupadas no pooler | o módulo `db` e o tamanho do pool | o mesmo módulo sobre o PostgREST com o JWT da pessoa: perde-se o "banco só pelo servidor" e fica o resto |
| 10 | `cacheComponents` do Next 16 para a moldura estática | uma tela de referência com partes em transmissão | a moldura nos primeiros bytes | Suspense por cartão, sem pré-renderização |
| 11 | O `next build` e o pgTAP no runner de 2 núcleos e 8 GB | a primeira CI | a conta dos minutos | dividir os jobs |
| 12 | Node 24 na Vercel e a entrega pronta com workspaces (`vercel build` na CI, `--prebuilt`), com `deploymentId` e a Skew Protection | em F9 | o job `entregar` | a Vercel constrói pela CLI, sem gastar minutos do GitHub |
| 13 | O papel de login do app | criar o papel (`NOINHERIT`, sem `BYPASSRLS`, dono de nada), conceder `authenticated` e `operator` e trocar de papel pelo pooler em modo transação no projeto Free | o app sem o `postgres` | entrar pelo `postgres`, com um teste que falha se uma consulta do app rodar sem `set local role` |
| 14 | A memória por worktree nesta máquina | `next dev`, o Postgres embutido e o `tsc -b` de uma worktree, medidos juntos, com as outras sessões abertas | quantas sessões cabem (U6) | menos sessões, ou os testes de uma worktree por vez |
| 15 | O autor dos commits no Pro | uma entrega `--prebuilt` de um commit de outro autor, em F9 | manter ou tirar a regra de todo commit sair com o autor da conta dona da Vercel | manter a regra |
| 16 | A memória do OpenWA por número (AT-A14: 300 a 500 MB pela regra do kit, nunca medida) | em F4, um número de teste ligado por uma semana, com conversas e mídias, lido pelo `docker stats` | o limite por número no `compose.yml`, o teto de números por servidor (D34) e a soma dos três ambientes da 4.5, que pode trazer a D48 para antes de F9 | o limite de 512 MB por número e um teto baixo de números até a D48 |
| 17 | O gancho de envio de e-mail do Auth como função do Postgres no projeto Free (os fatos de plataforma confirmam no Free só o gancho do token de acesso) | ligar o gancho a uma função que grava o link numa tabela só de desenvolvimento, e pedir uma confirmação e um convite | as caminhadas e as jornadas lendo os links de confirmação e de convite | uma rota do servidor só de desenvolvimento, que gera o link pela API de administração do Auth, ou um SMTP de captura |

### 13.2 Riscos

| # | Risco | O que o plano faz |
|---|---|---|
| 1 | A regra única do estado do caso (hoje 1.611 linhas de TypeScript e 29,8 kB de SQL; lista, início, quadro, topo e página do cliente dependem dela) | a primeira coisa de F3, começada como código puro logo depois de F0, numa frente própria: com três sessões, a frente C depois de F2; com cinco, a frente E (seção 11); testes de tabela; o conferente de hora em hora e a amostra noturna |
| 2 | As duas custódias e o "nunca protocolar duas vezes" | fatias de risco uma de cada vez; revisão dupla, do banco e do app, e de novo depois das correções; testes gerados; a custódia 2 selada por chave pública, com as chaves privadas só no processo `navegador` |
| 3 | O portão e o mascaramento da peça | testes adversários antes de dar por pronto |
| 4 | Uma tabela fora da declaração das marcas deixa uma tela parada | o teste de catálogo recusa a tabela sem estado declarado |
| 5 | O estado guardado se afasta da regra | um conferente por tipo, a amostra noturna e a contagem ao operador |
| 6 | Um trabalhador só, num VPS dividido com o Orkestree | batida, alertas de dois lugares, disjuntor, política de reinício; a memória de cada ambiente em `budgets.json`; um servidor próprio antes de 50 escritórios, ou antes de F9 se a memória dos três ambientes não couber (D48, 4.5); uma chave de entrega que só aceita o pacote do app |
| 7 | O Realtime não garante a entrega, e um membro removido recebe números até o token vencer | a marca é a verdade; a pergunta é a volta; no canal, só ids e contadores |
| 8 | A estimativa, que nenhuma reconstrução deste tamanho mediu | refeita depois de F0 e de F1, com a velocidade medida |
| 9 | Esperas do dono seguram a ida ao ar (domínio, textos legais e obrigações de operador de dados, WhatsApp, Asaas, curador) | a lista da seção 8.1; F9 não termina sem elas; o resto não espera por elas; o que leva semanas começa agora (o INPI e o domínio, o app da Meta, os cadastros de fornecedor que a D54 pede) |
| 10 | As telas refeitas sem a identidade oficial | o canvas antes (D2); a identidade oficial depois troca os tokens e os quatro SVG, sem mexer nos componentes |
| 11 | O projeto Free pausa depois de 7 dias ocioso | o `tick` do trabalhador no VPS o mantém ativo; o usuário restaura se parar |
| 12 | A memória desta máquina com muitas sessões | o número de sessões limitado pela medida 14 de F0 (U6), TypeScript nativo, testes por domínio |
| 13 | Datas que vencem: a captura do mercado leva dias; os calendários forenses valem por ano, e os prazos de um lançamento no segundo semestre já atravessam o ano; o juizado da Capital do TJRJ vai ao eproc em 2026-12-10 | a recaptura roda na produção logo que ela existir, em F9, e a previsão chega semanas depois de ir ao ar (D30); os calendários do ano corrente e do seguinte de cada tribunal com escritório ativo em F6 e F9, e uma atenção do operador que abre em novembro quando falta o do ano seguinte de um tribunal com prazos em aberto; o dado do TJRJ em F6 |
| 14 | A Meta e o parecer sobre captação seguram partes do produto | o OpenWA como caminho do primeiro escritório (D34), com os avisos do processo fora da janela de 24 horas pelo caminho da D55 e o app da Meta começado já; transmissões e anúncios desligados (D35); a primeira palavra a passageiro atrás da liberação do operador |
| 15 | O custo da IA cresce com os casos | a cota por faixa desde F2; o razão por dia; o modelo de cada tarefa escolhido por avaliação; o cache |

---

## 14. Decisões do dono e do usuário

Só decisões verdadeiras. As 97 dos inventários foram juntadas quando repetiam (as regras 5 e 6 aparecem em seis inventários) e retiradas quando este plano as resolve como engenharia, com o dono avisado:

- empurrar pelo Realtime ou perguntar a marca (E8);
- a importação sem o cabeçalho do Astrea (a confirmação manual e os cabeçalhos guardados como dado);
- o modelo de IA de cada tarefa, escolhido por avaliação;
- construir atrás da liberação do operador o que espera o parecer;
- quando pagar cada ambiente e onde o trabalhador roda durante a construção (decididos pelo usuário em 2026-12-08);
- o chat de teste antigo (decidido pelo dono em 2026-11-11);
- o domínio e os endereços, com a busca do nome no INPI (antes a D11), que são da gestão do projeto e não do plano (o usuário, 2026-12-10): o código os lê como configuração, e o que depende deles (o remetente dos e-mails, o cadastro nos PSC, os sites dos escritórios) espera esse dado.

### 14.1 Do dono

| # | Decisão | Recomendação | Responder antes de |
|---|---|---|---|
| D1 | A nova letra das regras de engenharia do `CLAUDE.md`: a 5, com o escritório e a agência vindos da sessão, e a 6 (seção 1.3), com a exceção da transmissão de uma resposta curta de IA e sem a rodada enquanto o produto é usado: com o trabalhador parado, a resposta ao cliente no WhatsApp, a conferência de documentos e os avisos esperam na fila até ele voltar, com alerta em até 15 minutos; a 2, se D10 aceitar a guarda; a 12 (ícones importados pelo nome, um registro só para o menu); funções, políticas e gatilhos como arquivos que se reaplicam; a entrega que espera a CI, sem prévia por pull request até F9 (ou desde F3, com a U8); produção e homologação só pelo fluxo; sem Drizzle nem Inngest; o autor dos commits, depois da medida 15 da seção 13.1; o Node 24 no lugar do 22; e as linhas de pilha do `apps/web/CLAUDE.md` (o kit sobre Tailwind e primitivas MIT no lugar do MUI, zod no lugar de Formik e Yup, o catálogo por domínio) | **Aceita em 2026-12-10.** aceitar | F0 (o `CLAUDE.md` novo) |
| D2 | O canvas do kit, das duas telas de referência (o início e o caso) e do início do site público, que F8 refaz sem MUI: como uma parte carrega e falha, o "conferido às", sem camada branca, a página do cliente no celular na marca do escritório, o painel da aba carregado ao abrir, se "o OneJur está fazendo" segura a tela | **Aprovado em 2026-12-10.** aprovar; o aviso não segura a tela: o topo diz o andamento e as ações que não mexem na mesma coisa ficam livres | as telas de F1 |
| D3 | O segundo fator obrigatório para todas as pessoas de um escritório, cadastrado antes de fundar ou aceitar o convite | **Aceita em 2026-12-10.** sim: o banco passa a exigir AAL2 em toda leitura de dado de escritório | F1 |
| D4 | A recuperação: dois fatores por conta; duas contas de operador desde o primeiro dia, com autenticadores em aparelhos diferentes; um roteiro de emergência escrito (SQL como `postgres`, auditado) | **Aceita em 2026-12-10, com um operador por enquanto; o segundo quando o usuário o indicar.** sim; zerar o fator de alguém continua ato do operador com fator e motivo | F1 |
| D5 | O cadastro só por convite do operador até haver preço no Asaas, e a ação principal do site "Falar com a equipe" (o contato gravado e avisado ao operador; "Entrar" no cabeçalho) | **Aceita em 2026-12-10.** sim; o cadastro aberto volta com o preço | F1 e F8 |
| D6 | O que fica da escada de cobrança herdada | **Aceita em 2026-12-10, com o monitor de voo só como recurso de faixa.** a assinatura recorrente em reais no Asaas, faixas como dado, cupons, Pix e cartão, carência, cortesia do operador; saem acesso avulso, concessões, adicionais (`modules`, `subscription_modules`), moeda, garantia, atribuição, eventos de conversão; parcelas só se houver plano anual. O monitor de voo, que o ONE vendia como adicional, fica só como recurso de faixa (`monitor_voo` nos limites do plano); se o dono o quiser à parte, fica um adicional só, `billing.addons`, com uma linha por assinatura que soma limites (cerca de 1 dia em F1) | F1 |
| D7 | Os termos comerciais: faixas, preços, limites (com `areas_max`), a conta do Asaas; a cota de IA por faixa, o que conta nela e o que acontece no limite; o financeiro em todas as faixas, com uma chave nos direitos; o monitor de voo como recurso de faixa ou como o adicional da D6, e o plano da FlightAware; o WhatsApp Web no preço da faixa que o permite (300 a 500 MB por número) | o primeiro escritório em cortesia até ir ao ar (o dono, 2026-12-15, `docs/decisoes/2026-12-15-cortesia-no-piloto.md`); os termos definidos antes de ir ao ar; tudo conta na cota, inclusive o resumo da noite; aviso aos 80%; no limite, o que ninguém espera aguarda e o que uma pessoa espera passa a uma pessoa (configuração da faixa em `billing.plans`, com essa recomendação como padrão até a resposta); a parte usada em porcentagem; perguntar à FlightAware sobre o uso B2B (Standard ou Premium) | F9 (os mecanismos existem desde F1 e F2 com valores provisórios) |
| D8 | O módulo dado pelo operador, não vendido no checkout, até depois do lançamento | **Aceita em 2026-12-10.** sim | F1 |
| D9 | Os textos legais (termos, privacidade, cookies) com o nome OneJur e a empresa que opera (nome, CNPJ, cidade, também no rodapé); os textos que o cliente aceita no link; as palavras antes da cláusula da agência; o aceite gravado no cadastro e um novo aceite a cada versão | encomendar já, junto com as obrigações de operador de dados (D56), ao mesmo advogado; publicar como versão 1 antes de qualquer escritório. Os rascunhos da versão 1 para o advogado revisar estão em `docs/textos-legais/` (2026-12-15), com o que o dono dá antes e o que o advogado decide | F9 (segura a ida ao ar) |
| D10 | Os direitos do titular e a guarda | **O mecanismo aceito em 2026-12-10; os valores, com o jurídico, antes de F9.** a própria pessoa exporta os seus dados; a exclusão por pedido, executada pelo operador, respondida em até 15 dias (a conferir com o jurídico); entradas por 12 meses (o mínimo do Marco Civil é 6); auditoria enquanto cliente e 5 anos depois; a saída das execuções de IA por 30 dias ou enquanto uma aprovação espera (muda a regra 2); ao apagar uma pessoa, limpar corpos, mídias, nomes e saídas de IA das conversas, guardando datas e contagens; conversas de quem nunca virou cliente apagadas 24 meses depois da última mensagem; os livros guardados 6 anos contados do movimento, alongados para menor, e o repasse em 5 dias úteis, conferidos pelo curador | F1 (o mecanismo); os valores antes de F9 |
| D12 | O logo provisório e a frase da marca | a marca de hoje mais "OneJur" em Urbanist ExtraBold, em traços; a frase "A automação com IA do escritório de contencioso de massa."; a identidade oficial depois troca só os quatro SVG | F8 |
| D13 | O que o site diz e o funil herdado | nenhum rastreador no lançamento (com campanha, o consentimento antes de carregar, e nenhuma conversão para a Meta antes do parecer); ajuda e blog como artigos do operador, os links escondidos até o primeiro; sem comentários, newsletter nem atribuição; os comunicados aos escritórios ficam, simples (a identidade sugeria tirar, o operador manter); a frase sobre protocolo: "O OneJur monta o pacote de protocolo. O advogado protocola com o próprio login, ou aprova o lote que o OneJur envia na tela do tribunal; onde o tribunal abre o canal oficial, o OneJur protocola por ele, como o escritório escolheu" (a frase anterior, "protocola só o lote que um advogado aprovou", contrariava a decisão `file_lawsuit` de 2026-11-05: pelo canal oficial, o OneJur protocola sozinho por padrão); a medição, se houver, com consentimento antes (os 0 a 1,5 dias ficam em F8 até a resposta); manter "o escritório escolhe o que uma pessoa revisa"; tirar "faz o resto" e "advogado no controle de cada decisão" (CFOAB, Recomendação 001/2024, item 3.1); o início sem o piloto e com as três formas de protocolar | F8 |
| D14 | O aviso de 72 horas antes da produção | confirmar a 0147 como regra: no sim ao alerta não abre caso; num caso aberto à mão, as ações esperam um sócio ou advogado liberar com motivo; atualizar o texto da decisão | F3 |
| D15 | A reclamação prévia em caso de área | regra do módulo de passageiros; o roteiro da área diz o seu próprio passo anterior | F3 |
| D16 | O tempo de resposta da equipe | no horário do escritório (dias úteis de Brasília, a faixa da operação, 8h às 20h por padrão), com o tempo corrido na nota do cartão; o do OneJur, corrido | F4 |
| D17 | Ponto e férias na paridade da Equipe | não (segunda versão) | F11 |
| D18 | Os lembretes de cobrança e o alerta contra golpe | lembrar por padrão só honorários contratuais e reembolsos; êxito só se o escritório ligar; o lembrete nomeia o contrato e a parcela, nunca um valor liberado; o alerta: "O escritório nunca pede pagamento para liberar um valor da sua ação. O lembrete de pagamento só fala de honorários combinados com você, com o Pix em nome do escritório."; o dono relê os dois textos juntos antes de submeter no app da Meta | F10 |
| D19 | Um meio de pagamento para o escritório cobrar (o Asaas da conta do escritório ou outro) | não: seria o OneJur cobrar em nome do escritório, contra a linha do dinheiro; fica o Pix ou o link do escritório e o pagamento lido no extrato | F10 |
| D20 | Os livros antes de ir ao ar ou logo depois | logo depois, primeiro na fila (seção 8.4); antes, se o primeiro escritório pedir (o inventário do financeiro recomendava antes) | F9 |
| D21 | A revisão do plano de contas (27 linhas) por um contador e dos textos do recibo e da prestação pelo curador | antes de o primeiro escritório real abrir os livros; até lá a tela diz que o plano é provisório | F10 |
| D22 | Quanto do trabalho do OneJur nos livros aparece no Trabalho do OneJur | registrar todos os atos e contar os que poupam uma pessoa (liquidar pelo extrato, série, fechamento, alvará e repasse, honorários escritos, lembrete), com minutos como dado do operador, só a quem lê os livros | F10 |
| D23 | O curador do conteúdo da plataforma e do módulo | contratar antes do lançamento; revisar primeiro iniciais, procuração, declarações, os 9 modelos de peça do processo e as fontes; os textos do passageiro antes da primeira mensagem a um passageiro real; até lá a marca "Versão provisória" | F9 |
| D24 | A peça em Word no papel do escritório (`writeDocxOnLetterhead`) | fora da paridade por agora; o PDF continua; depois do ar se um escritório pedir | F5 |
| D25 | Fontes sugeridas a partir do modelo enviado | sim, como sugestão "Sugerida pelo OneJur" conferida por um advogado com um clique; o OneJur nunca as dá por conferidas | F5 |
| D26 | O provedor da transcrição de áudio | manter o Gemini e pôr a chave no projeto novo; o console recusa versão de provedor sem chave | F2 |
| D27 | O alcance do mascaramento antes da IA | mascarar também os nomes de terceiros e os endereços que o caso registra, além das pessoas do caso, do CPF, do CEP, do telefone e do e-mail | F5 |
| D28 | A triagem da IA por amostra por categoria (0035) | retirar: a resposta sem certeza vai a uma pessoa, e a meta para sair da sombra deixa de ser necessária | F6 |
| D29 | Reaproveitar entre escritórios a leitura de um texto público idêntico do DJEN | não, por agora; só dentro do mesmo escritório | F6 |
| D30 | O escopo da recaptura do mercado | só os tribunais onde litigam escritórios com o módulo (TJGO, TJSP e TJRJ primeiro), 12 meses, cubos no banco (`pax`), o bruto comprimido fora do banco transacional e da cópia. A recaptura roda na produção, a partir de F9, e a previsão chega semanas depois de ir ao ar, mesmo com a D42; se o dono der o balde antes, o trabalhador de desenvolvimento grava o bruto comprimido direto nele, nunca no projeto Free, e F9 monta os cubos na produção por um trabalho de importação declarado, nunca uma cópia do projeto Free | F9, para a recaptura começar com a produção |
| D31 | O histórico do DJEN de uma carteira importada e o custo da IA nele | **Decidida em 2026-12-15** (`docs/decisoes/2026-12-15-historico-do-djen-automatico.md`): o OneJur pede o histórico de toda ação em curso importada, sem esperar o advogado, e a IA lê os 12 meses, o que já passou na raia de lote e sem prazo nem audiência; o teto mensal por escritório só para o que as pessoas pedem | F6 |
| D32 | O agregador de andamento | pedir já as chaves de teste (Judit, Escavador); a amostra de ações fora de GO o OneJur monta pelo DJEN público (`packages/courts/scripts/sample-from-djen.ts`, 2026-12-15); escolher pelo comparativo um que sirva muitos escritórios, com a ciência automática desligada | antes de acompanhar ações fora de GO |
| D33 | A extensão publicada não listada na Chrome Web Store, em nome do OneJur | sim, no lançamento, mantendo a versão mínima; o pacote da loja, as capturas e os textos estão prontos, e a conta e o envio são do usuário, depois da política de privacidade publicada (`docs/operacao/extensao-na-loja.md`, 2026-12-15) | F9 |
| D34 | O WhatsApp Web (OpenWA) desde o primeiro dia | sim, com o risco aceito registrado e um teto de números por servidor; a API oficial vira o padrão quando o app da Meta existir; os avisos do processo fora da janela de 24 horas são a D55 | F4 |
| D35 | Transmissões antes do parecer | construir já o registro de autorização (a pergunta do atendente com o texto congelado e a resposta guardada; o mesmo para o aceite dos formulários) e manter o envio desligado até o parecer e o app da Meta | F4 |
| D36 | O vídeo da arte (canvas W63iFtB3Pp6itELWnzqjhF) | a opção 2 (a letra do reel é a do carrossel vezes 828/936, piso de 44 px), construída depois do ar | F12 |
| D37 | Como "Indicada a colega" e "Reuniões" aparecem no Funil | **Aceita em 2026-12-18, na opção A do canvas, com o desenho do funil mantido (`docs/decisoes/2026-12-18-reunioes-e-indicadas-no-funil.md`).** "Reuniões do mês" como o quarto número do topo, abrindo a Agenda só com as reuniões da área; uma linha "Indicadas a colegas" logo abaixo dos números, sem quadro próprio, abrindo a lista do mês no Atendente | F12 |
| D38 | A conta do DataForSEO | esperar o ar e o primeiro escritório usando o Conteúdo | depois do ar |
| D39 | Fontes pagas de jurimetria e o DataJud | chaves de teste só depois do lançamento, para o comparativo; a autorização do CNJ junto com o parecer | depois do ar |
| D40 | A área da agência e a API no primeiro lançamento do módulo ou logo depois | o esquema desde o primeiro dia e a área no fim da ordem do módulo; se o módulo for ao ar com o primeiro escritório, a agência logo depois (8 a 12 dias) | F13 |
| D41 | A visita de suporte a pessoas de uma agência parceira exige a autorização da agência, e o pedido do operador chega também por e-mail | **Aceita em 2026-12-10.** sim | F1 e F13 |
| D42 | O conjunto que vai ao ar e o primeiro escritório | **Decidida em 2026-12-15** (`docs/decisoes/2026-12-15-modulo-de-passageiros-depois-do-ar.md`): F0 a F9; o núcleo do módulo de passageiros depois de ir ao ar, e os casos de passageiro do primeiro escritório como casos de uma área dele no núcleo | antes de F3 terminar, com a D54, para que o núcleo do módulo corra ao lado de F5 e F6, numa frente própria (seção 11) |
| D43 | O operador não lê conteúdo de escritório fora de uma visita autorizada, só a conta e as contagens | **Confirmada em 2026-12-10.** confirmar (é a decisão de 2026-11-11 sobre leitura sob sigilo) | F1 |
| D44 | Apagar dados de teste só num escritório marcado como de teste | **Aceita em 2026-12-10.** sim | F1 |
| D45 | Quem vê a agenda de cada pessoa | manter como foi construído: todos do escritório veem todos | F7 |
| D46 | A cópia fora do fornecedor: o fornecedor, a chave de desastre, as noites e o cofre | um balde S3 compatível em São Paulo que não seja da Cloudflare (o inventário do operador cita AWS sa-east-1 ou Backblaze B2); a chave de desastre com o dono, fora de qualquer máquina; 30 noites; o cofre fora do despejo, como a regra do `CLAUDE.md` manda, com a cópia gerenciada do Supabase Pro, que o leva selado, como o caminho do cofre num desastre (o inventário de engenharia recomendava as linhas seladas dentro do despejo cifrado, nunca as chaves); do esquema `auth`, o despejo leva só `users` e `identities`, sem as sementes de segundo fator, as sessões e os tokens de renovação, de modo que nenhuma semente de fator de advogado sai do Supabase e cada pessoa cadastra o fator de novo depois de uma restauração por ele; a chave privada do ensaio só no `copias.env`; cada apagamento registrado na hora no balde, para a restauração refazê-lo | F9 |
| D47 | A recuperação a um ponto no tempo (cerca de US$ 100 por mês) | ligar quando o primeiro escritório contar os prazos no OneJur | F9 |
| D48 | Um servidor próprio para o trabalhador | o VPS compartilhado durante a construção e nos primeiros escritórios; um servidor próprio antes de 50 escritórios ou de muitos números no WhatsApp Web; e, para a produção, antes de F9, se a soma de memória dos três ambientes no VPS dividido não couber na parte combinada com o Orkestree (4.5: a conta estimada dá cerca de 10 GB com um número no OpenWA, perto dos cerca de 10 GB livres medidos) | depois do ar; antes de F9, se a memória não couber |
| D49 | O que sobra do ONE antigo com dados pessoais | **Em parte feita em 2026-12-10:** o projeto Supabase antigo e a cópia local apagados, e o VPS refeito do zero depois de desligadas as duas sessões do WhatsApp; faltam o projeto Vercel antigo, o app do Inngest e as chaves antigas revogadas na origem. Apagar logo depois da leitura das linhas da plataforma, antes de F1, na ordem da seção 12.2 (os segredos saem já, sem esperar a resposta) | agora |
| D50 | O valor da causa quando o escritório não dá o Valor da Causa Pedido: manter "o valor que este Juízo arbitrar" (decisão de 2026-10-27) ou escrever um valor, diante do CPC, arts. 291, 292, V, e 319, V, e da Lei 9.099, art. 14, § 1º, III | reabrir com o Claude Doc "ONE · Três decisões sobre as petições e o aviso de audiência" de 2026-11-12, que traz a lei, o risco, a recomendação e a alternativa | F5 (as marcas da peça) e F13 |
| D51 | O foro na sede da companhia (Lei 9.099, art. 4º, I), que a regra do dono recusa salvo numa cidade da viagem | idem | F13 |
| D52 | O lembrete de audiência diz o que custa faltar (Lei 9.099, art. 51, I; CPC, art. 334, § 8º) | idem | F4, antes de submeter os modelos de aviso |
| D53 | A credencial do MNI no cofre: o que entra e por qual porta | **Decidida em 2026-12-15** (`docs/decisoes/2026-12-15-credencial-do-mni.md`): a credencial que o tribunal concede ao escritório como entidade (procuradoria), ou o e-CNPJ A1 do próprio escritório (o mesmo CNPJ, válido), selada como conexão do escritório do tipo `mni.<tribunal>` por uma porta própria do cofre, a única que aceita o campo da senha do manifestante e o PFX; uma por tribunal serve todos os advogados, cada petição assinada pelo seu; nunca o login pessoal de um advogado (um tribunal cujo MNI pede o CPF e a senha do advogado fica fora até o dono estender a ele a custódia 2) | F6 |
| D54 | O primeiro escritório: a área, os estados, os tribunais e os sistemas em que litiga, e o caminho do WhatsApp | **Decidida em 2026-12-15** (`docs/decisoes/2026-12-15-primeiro-escritorio.md`): o escritório de Goiânia, de Direito do Passageiro e consumidor em geral, nos 27 tribunais de justiça (o TJGO incluído), semeados em ordem de volume das ações de passageiros no DJEN (as comarcas e as unidades dos 27 feitas em 2026-12-16, os calendários de 2026 e 2027 em 2026-12-15), começando já no ambiente de teste, com o WhatsApp pelo OpenWA (D34, D55); o cadastro nos PSC já, porque o Projudi do TJGO pede o arquivo assinado; a REDEMET e a FlightAware esperam o módulo (D42) | antes de F3 terminar |
| D55 | Os avisos do processo ao cliente fora da janela de 24 horas quando o escritório usa o WhatsApp Web. O OpenWA não tem modelos, e pela regra do banco, a mesma da API oficial para o texto livre, nada sai por ele fora das 24 horas que a mensagem da pessoa abre (`packages/whatsapp/src/providers/openwa.ts` recusa modelos e diz isso no cabeçalho). Assim, o cliente do primeiro escritório só recebe o lembrete de audiência de 30, 7, 1 e 0 dias, o andamento a cada 15 dias, a ação protocolada ou o documento pedido de novo se tiver escrito nas últimas 24 horas. As saídas: (a) o app da Meta vira condição de ir ao ar, com a verificação da empresa, a revisão do app e a aprovação dos modelos começadas já, porque levam semanas; (b) no OpenWA, os avisos do processo (só os tipos de AT-058; nunca transmissões, marketing ou lembretes de cobrança, que seguem só pela API oficial, TR-075) saem também fora da janela, no horário dos avisos e dentro da cota do dia, com o risco aceito pelo dono e registrado por escritório; (c) um canal de reserva, o e-mail com o link do cliente, para o que não cabe na janela | **Aceita em 2026-12-12 ([decisão](decisoes/2026-12-12-avisos-fora-da-janela.md)): (a) e, até o app, (b).** começar (a) já, porque o app da Meta é preciso de qualquer forma (os modelos, as transmissões, os lembretes de cobrança, a API oficial como padrão pela D34); até ele existir, (b) para os avisos do processo, porque o lembrete de audiência é o que evita o arquivamento no juizado (Lei 9.099, art. 51, I); (c) só se o dono recusar (b). A 8.1 diz o que o primeiro escritório não tem com cada resposta | antes de F4, com a D34 e a D54 |
| D56 | As obrigações de operador de dados. O OneJur trata dados pessoais por conta dos escritórios, e a D9 cobre só os termos, a privacidade e os cookies. Faltam: o contrato de operador com cada escritório; a lista de suboperadores (Supabase, Vercel, Anthropic, Google, Resend, Asaas, ZapSign ou D4Sign, Meta, o fornecedor do VPS e o balde da D46); a base da transferência internacional dos documentos e textos enviados à Anthropic e ao Google (LGPD, art. 33, e o regulamento de transferência internacional da ANPD, com as cláusulas-padrão, Resolução CD/ANPD nº 19/2024); o roteiro de comunicação de incidente (LGPD, art. 48, e Resolução CD/ANPD nº 15/2024); o encarregado ou o canal do titular (LGPD, art. 41, e Resolução CD/ANPD nº 18/2024) | encomendar junto com a D9, ao mesmo advogado; pronto antes do primeiro escritório, na lista de ir ou não ir (8.1) | F9 (segura a ida ao ar) |

### 14.2 Do usuário

| # | Decisão | Recomendação | Responder antes de |
|---|---|---|---|
| U1 | O plano do GitHub | começar no Free, com um push por fatia pronta; passar ao Pro (cerca de US$ 4 por mês, a conferir, pelo inventário de engenharia) já em F9, quando um push com o `entregar` passa a cerca de 30 minutos (mais 2 a 3 do `dev`) e o mês cabe em 45 a 50 pushes, ou antes, se dois meses seguidos passarem de 80% dos minutos; quem paga o Pro é o dono | F0, e de novo em F9 |
| U2 | O cartão Viagens na página da pessoa | só para quem tem caso ou viagem do módulo | F13 |
| U3 | Os 52 aeroportos com o sinal dos voos e o radar dos voos da ANAC | guardar o canvas como especificação e construir depois do ar, sob a área do módulo no Radar, só para planejar e para conteúdo, nunca para anúncio a passageiros de um voo | depois do ar |
| U4 | Os nomes dos grupos no menu de listas de Pessoas | título de grupo não clicável e as visões com o nome completo | F12 |
| U5 | As descrições iguais nas páginas `/legal` | uma descrição por página e um teste que exija descrição única em toda página indexada | F8 |
| U6 | Quantas sessões em paralelo | três em F0 e F1; até quatro ou cinco de F3 em diante, onde as fatias são independentes, se a medida de memória por worktree de F0 (medida 14: `next dev`, Postgres embutido, `tsc`) mostrar que cabem | F0 |
| U7 | O gasto com a API de IA durante a construção, que a decisão 5 não nomeia: uma chave da Anthropic só de desenvolvimento (conta ou workspace separado da produção), com teto mensal, para os conjuntos de avaliação e as instruções em sombra | sim, com um teto pequeno, dado e pago pelo dono; até lá, `AI_FAKE_PROVIDER`, e nenhuma versão unida de instrução publicada, porque a primeira chamada real de uma instrução nova seria com o primeiro escritório. Se for não: as instruções unidas são escritas e testadas no dublê; F3, F4 e F6 publicam as antigas (duas ou três chamadas) adaptadas aos tipos novos, como versões que eles aceitam (cerca de 1 a 2 dias a mais, fora do total, 7.1); e F9, nos dois ramos, roda os conjuntos de avaliação com a chave de produção, sob teto, antes do primeiro escritório, e só publica a versão unida que passar (4.7) | F2 |
| U8 | Uma versão hospedada de prévia antes de F9, para receber os webhooks dos fornecedores em sandbox (Asaas, ZapSign ou D4Sign, OpenWA, PSC) | sim, desde F3, com o Vercel Pro antecipado (US$ 20 por mês) e a prévia apontando para o projeto Free, entregue pelo job `previa` uma vez por noite com push (3.1), atrás da proteção da Vercel, com o desvio de proteção para automação nos webhooks e nas jornadas, e quem testa entrando por um link compartilhável ou pela proteção por senha (US$ 20 por mês a mais); sem ela, os sandboxes de F1, F3, F4 e F6 ficam todos para a primeira integração hospedada de F9 | F3 |

