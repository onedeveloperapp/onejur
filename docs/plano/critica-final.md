# A crítica final do plano (2026-12-08)

O crítico leu o plano depois das quatro verificações e da correção. O veredito e as lacunas estão abaixo, como ele as escreveu. A seção "A crítica final" de `verificacao.md` diz o que mudou em cada uma.

## Veredito

O plano está bom para começar F0, desde que se corrijam antes alguns pontos. As contas fecham: as fases, a 7.1, a 7.2, o calendário e o PRODUCT.md batem entre si. Cada recurso tem destino, cada espera tem dono, os preços de IA citados conferem com os da Anthropic, e a verificação aplicou bem os 57 achados. O que falta é de operação e de borda, não de arquitetura. Uma promessa central do conjunto que vai ao ar, o cliente avisado, não se cumpre pelo OpenWA, o único caminho de WhatsApp que existirá no lançamento, e isso pede uma decisão do dono antes de F4. Faltam desenhar três coisas: o caminho que leva o main ao projeto Free e ao VPS antes de F9, a memória do VPS com três ambientes e a homologação protegida que precisa receber webhooks. O ramo em que a U7 é não também não tem saída. Os passos irreversíveis ou de segurança da seção 12 precisam de reforço: conferir as sementes antes de apagar o projeto antigo, revogar as chaves na origem, não reabrir na chave nova o acesso de root que a antiga dava, e tirar o próprio plano da pasta temporária. A verificação deixou ainda incoerências entre seções e com as listas de paridade: o PSC e o domínio, as dependências de F2, F5, F6 e F13, os aceites e alguns destinos de paridade. Recomendo corrigir o item que bloqueia e os importantes antes do primeiro commit de F0 (quase todos cabem num parágrafo), levar ao dono a decisão dos avisos no OpenWA junto com a D34 e a D54, e deixar os menores para a revisão do plano depois de F0. Os arquivos lidos estão em C:\Users\tribo\AppData\Local\Temp\claude\s\692883435926\scratchpad\rebuild\plano.

## As lacunas

### C01 · bloqueia

**Lacuna.** O conjunto que vai ao ar promete 'o cliente avisado', mas o único caminho real de WhatsApp no lançamento é o OpenWA (8.1, linha 1751). Pela paridade, o OpenWA não tem modelos e não envia nada fora das 24 horas (AT-005). Os avisos do processo fora da janela esperam modelos aprovados pela Meta (AT-058, AT-060), e o lembrete de cobrança nunca sai por WhatsApp Web (TR-075). Assim, o cliente do primeiro escritório não recebe o lembrete de audiência de 30, 7, 1 e 0 dias, o andamento a cada 15 dias, a ação protocolada nem o documento pedido de novo, a menos que tenha escrito nas últimas 24 horas. É o risco que a decisão de 2026-11-03 quis evitar: o cliente que falta à audiência no juizado (Lei 9.099, art. 51, I). O item 4.14 já diz isso das mensagens à equipe; do cliente, nada. Nenhuma decisão do dono trata disso, e a lista 'O que esse primeiro escritório ainda não tem' não cita a falta.

**Onde.** PLANO.md seção 0 (linha 43), 8.1 (linhas 1734, 1737 e 1751), pronto 6 de F6 (linha 1237), D34; paridade/atendimento-whatsapp.md AT-005, AT-058 e AT-060; paridade/trabalho-gestao-equipe.md TR-075

**Sugestão.** Levar ao dono uma decisão nova antes de F4, junto com a D34 e a D54, com três saídas: (a) o app da Meta vira condição de ir ao ar, com a verificação e a revisão começadas já, porque levam semanas; (b) no OpenWA, os avisos do processo saem fora da janela, com o risco aceito e registrado; ou (c) um canal de reserva (e-mail ou SMS com o link) para o que não cabe na janela. Dizer na 8.1 o que o primeiro escritório não terá enquanto isso. Pôr na lista de ir ou não ir: um aviso fora da janela chega ao cliente pelo caminho escolhido.

### C02 · importante

**Lacuna.** Entre F0 e F9, nada diz como o projeto Free e o trabalhador de desenvolvimento acompanham o main. O job `entregar` só existe depois do Vercel Pro. O `db:migrate:dev` é 'um passo único depois do push', mas sem dono, e precisa de uma pasta limpa que nenhuma worktree é. O trabalhador do VPS 'roda o commit do main', mas nada o entrega lá antes de F9. As caminhadas, as jornadas noturnas e o próprio pronto de F0 ('ver o trabalhador, no VPS de desenvolvimento, acordar pelo banco') dependem desses dois passos. A 3.3 também não lista os passos do usuário que só existem depois do núcleo de F0: instalar o `receber.sh` conferindo o hash; escrever `worker.env` e `navegador.env` com as chaves de desenvolvimento (`VAULT_KEYS`, `COURT_LOGIN_KEYS`); criar no GitHub os segredos `DEV_*` e `VPS_*`; ligar o gancho de e-mail do Auth, que pede a função criada pela migração. E nada impede um trabalhador local de disputar a fila do projeto Free com o do VPS.

**Onde.** PLANO.md 3.1 (tabela de jobs, linha 171, e 'O VPS durante a construção', linha 161), 3.3 (linha 198), 4.8 'Ambientes' (linha 662), pronto de F0; paridade/plataforma-engenharia.md PL-A06

**Sugestão.** Definir esse caminho. Uma opção é um job `dev` no main, depois de `checar` e `banco` verdes, que roda o `db:migrate:dev` e entrega o trabalhador de desenvolvimento pelo `receber.sh`. Outra é um temporizador no próprio VPS que busca o `origin/main` com uma chave só de leitura, migra e troca os serviços. Escrever quem roda o passo, a ordem (migrar antes de trocar o trabalhador e antes da noite) e a regra de um trabalhador só por banco. Acrescentar à 3.3 a lista 'Do usuário, ao fim do núcleo de F0' com os passos acima.

### C03 · importante

**Lacuna.** Depois de F9, o VPS dividido precisa de três conjuntos de serviços: a produção; a homologação, para as jornadas, a carga sintética e a suíte do `entregar`; e o desenvolvimento, que continua no projeto Free durante F10 a F13. Cada conjunto leva um `navegador` (2 GB mais 1 GB de shm) e um `render` (2 GB). O plano não define o trabalhador da homologação e orça um conjunto só. Pelos próprios limites da 4.5, a produção com um número no OpenWA já soma cerca de 7,3 GB, acima do exemplo de 7 GB dos cerca de 10 GB livres; com os outros dois conjuntos, passa dos 16 GB da máquina. Como o `receber.sh` confere essa soma antes de trocar, a regra do próprio plano recusaria a primeira entrega de F9. A memória do OpenWA por número (AT-A14) também não foi medida e não está na 13.1.

**Onde.** PLANO.md 3.2 (linha do VPS), 4.5 'O trabalhador no VPS' (linha 537), F9 (linha 1351), 13.1; paridade/atendimento-whatsapp.md AT-A14

**Sugestão.** Escrever em `budgets.json` um orçamento de memória por ambiente. A homologação e o desenvolvimento teriam `navegador` e `render` menores, ligados só sob demanda e um por vez entre ambientes, ou desligados fora das caminhadas. Definir o trabalhador da homologação na 3.2 e em F9. Acrescentar à 13.1 a medida do OpenWA por número, feita em F4. Se não couber, antecipar a D48 para antes de F9.

### C04 · importante

**Lacuna.** A homologação fica 'atrás da autenticação da Vercel', mas precisa receber chamadas de fora: os webhooks do Asaas, da ZapSign ou da D4Sign e do OpenWA, o retorno do PSC e as jornadas automáticas do Playwright. Sem um desvio dessa proteção, essas chamadas recebem 401, e a primeira integração hospedada de F9 não acontece. Com uma cadeira só, quem não é membro da equipe na Vercel também não abre a homologação. A prévia da U8, que o plano recomenda, tem o mesmo problema e ainda não tem job de entrega na tabela da 3.1 nem minutos na conta do mês.

**Onde.** PLANO.md 3.2 (linha 187), F9 (linhas 1347 a 1351), U8 (linha 2424), 3.1 (tabela de jobs e conta do mês); review/design/platform-facts-runtime.md (proteção por senha das prévias a US$ 20 por mês)

**Sugestão.** Planejar em F9, ou em F3 se a U8 for sim, o desvio de proteção da Vercel para automação ('Protection Bypass for Automation'): o segredo vai na URL de cada webhook e nas jornadas. A outra saída é um endereço de webhooks fora da proteção. Definir também o acesso de quem testa (link compartilhável, ou a proteção por senha com o custo na tabela da 3.2) e acrescentar à 3.1 um job `previa`, com os seus minutos.

### C05 · importante

**Lacuna.** Se a U7 for não, o plano não tem caminho até o ar. As instruções unidas (uma chamada por conteúdo: `docs.check_document`, `lawsuits.publication_read`, que funde as varreduras 76 a 78, e o `msg.turn` de F4) só passam a valer depois de rodar em sombra contra o conjunto de avaliação. Sem a chave, 'nenhuma versão unida é publicada'. Mesmo assim, F3, F4 e F6 são escritas para essas instruções, e as antigas, de duas ou três chamadas, não ficam como volta. F9 também não roda as avaliações com a chave de produção antes do primeiro escritório. As duas regras juntas impedem a ida ao ar: nada vale sem sombra, e nada é publicado sem a chave.

**Onde.** PLANO.md 4.7 ('Uma chamada por conteúdo' e 'O modelo de cada tarefa'), 4.5 linhas 26 e 76 a 78, testes de F2, 3.3 (linha 202), U7 (linha 2423), item 7.7 da 9.7

**Sugestão.** Escrever o ramo do não. Ou a U7 vira condição de F3, e sem ela F3, F4 e F6 mantêm as instruções antigas como versões que os tipos novos aceitam. Ou F9 ganha um passo, com teto de gasto, que roda os conjuntos de avaliação com a chave de produção antes do primeiro escritório.

### C06 · importante

**Lacuna.** A 12.2 tira os segredos antigos do repositório, da Vercel e do VPS, mas não os revoga na origem. A `ANTHROPIC_API_KEY` de produção continua válida na Anthropic. O `VERCEL_TOKEN` continua válido na conta da Vercel, provavelmente a mesma em que o projeto novo vai nascer. Os tokens de sandbox da D4Sign e da ZapSign selados no cofre antigo continuam válidos nos fornecedores. O `apps/web/.env.local` do repositório antigo fica no disco. Mesmo assim, a 12.3 diz que do ONE antigo não fica 'nem segredo'.

**Onde.** PLANO.md 12.2 passos 2 e 3, 12.3; PRODUCT.md seção 9, 'O ONE antigo'

**Sugestão.** Acrescentar à 12.2 um passo 'revogar na origem': a chave da Anthropic no console, o token nas configurações da conta da Vercel, os tokens dos fornecedores de assinatura e qualquer outra chave de fornecedor que o ONE usou. Depois, apagar o `.env.local` do repositório antigo. Na 12.3, conferir que cada chave foi revogada, e não só tirada do lugar.

### C07 · importante

**Lacuna.** As linhas da plataforma lidas do projeto antigo (passo 4 da 12.2) guardam a única cópia da versão de instrução que só existe no banco (114 no banco contra 113 nas migrações), e o projeto é apagado logo depois, no passo 5. O arquivo é 'conferido à mão', mas nada diz onde ele fica até o repositório novo existir, e o repositório só é criado depois. Nada confere também que ele está completo (as contagens por tabela contra o projeto, a versão 114 presente) antes do apagamento. A tabela da 5.2 adia a conferência para F2, depois do passo irreversível.

**Onde.** PLANO.md 12.2 passos 4 e 5, 5.2 (linha 756), E15, item 7.17 da 9.7

**Sugestão.** Antes do passo 5: gravar o arquivo num lugar durável (o repositório novo, criado antes, ou uma pasta fora da pasta temporária); conferir contagens e um hash por tabela contra o projeto antigo; conferir que nenhuma linha de escritório entrou; só então apagar. Trocar 'conferido em F2' por 'conferido antes do apagamento da D49'.

### C08 · importante

**Lacuna.** Estão todos numa pasta temporária de sessão, que uma reinicialização ou limpeza apaga: o plano, as doze listas de paridade, a verificação, os inventários e os fatos de plataforma que o plano cita como fonte (`platform-facts-*.md`, `final-design.md`). A árvore do repositório novo (5.1) não tem lugar para eles, e o `PRODUCT.md` cita 'as listas de paridade' sem dizer onde estão. É a especificação de vários meses de trabalho.

**Onde.** PLANO.md 5.1 (pasta `docs/`), seção 0; PRODUCT.md 'Fontes' (linha 536)

**Sugestão.** Pôr como primeiro passo do usuário: guardar já esses arquivos num lugar durável e, no primeiro commit do onejuri, em `docs/plano/` (PLANO.md, verificacao.md, paridade/*.md, com os fatos citados), ou publicá-los como documentos apontados pelo `CLAUDE.md`. Acrescentar essa pasta à árvore da 5.1.

### C09 · importante

**Lacuna.** A D11 diz 'decidir agora', mas a seção 0 (linha 21) e a 3.3 (linha 206) põem o domínio e o remetente 'antes de ir ao ar'. O `PRODUCT.md` repete as duas versões: a D11 'agora' e a seção 10 (linha 367) 'antes de ir ao ar'. Do domínio dependem esperas longas: o cadastro nos PSC com o certificado SSL ICP-Brasil, a verificação do Google, o Resend, a loja do Chrome, o app da Meta e o endereço impresso nos documentos emitidos. E a busca no INPI decide se o nome 'definitivo' fica, mas vem depois de F0 já ter escrito 'Onejuri' em cerca de 1.760 textos do catálogo.

**Onde.** PLANO.md seção 0 (linha 21), 3.3 (linha 206), seção 2 ('O que espera o dono'), D11 (linha 2368); PRODUCT.md seção 10 (linha 367) e D11

**Sugestão.** Pôr o domínio e a busca no INPI em 'agora' em todas as listas do dono e na 3.3, antes de o script do nome rodar em F0. Escrever o nome no catálogo por `{brand}`, lido do `BRAND`, para que uma recusa do INPI custe só uma troca de dado.

### C10 · importante

**Lacuna.** A 3.3 (linha 206) e a seção 10 do `PRODUCT.md` dizem que PSC, Google, Serpro, FlightAware e REDEMET não seguram a ida ao ar. Já a 8.1 (linhas 1760 e 1761) põe na lista de ir ou não ir o PSC real, quando o tribunal pede o arquivo assinado (o Projudi do TJGO, onde estava o escritório de referência), e a REDEMET e a FlightAware, quando a D42 traz o módulo. F9 conta 'o PSC' na primeira integração hospedada (linha 1350), o que não acontece sem o cadastro do Onejuri como aplicação no PSC, e esse cadastro não tem data. A 8.1 também não diz o que o primeiro escritório não terá enquanto cada espera dura: a conferência do CPF no Serpro, a agenda Google além da permissão de sete dias, a assinatura em nuvem.

**Onde.** PLANO.md 3.3 (linha 206), 8.1 (linhas 1737, 1760 e 1761), F9 (linha 1350); PRODUCT.md seção 10

**Sugestão.** Tornar essas esperas condicionais à D54, com data. Quando a D54 nomear o TJGO ou passageiros, pedir já o cadastro no PSC (com o certificado do domínio), a REDEMET e a FlightAware, e nesse caso tirar o PSC da lista das que não seguram. Listar na 8.1 o que falta ao primeiro escritório enquanto cada fornecedor espera.

### C11 · importante

**Lacuna.** F2 diz 'Depende de: F0' (linha 996), mas precisa de F1: a cota mora em `core.firm_entitlements` e o comportamento no limite em `billing.plans`, as duas tabelas de F1; `/settings/autonomia` pede o papel e o segundo fator de F1; o custo por escritório vai no dossiê do console de F1. E F1, por sua vez, depende do executor de F2. Do outro lado, F5 (linha 1172) e F6 (linha 1241) não listam F4, embora usem o envio de F4 (`msg.send`, `msg.client_notice`): o pronto 6 de F6 (os avisos de audiência e de protocolo), os tipos `send` de F6 e o `lawsuits.piece_facts_tell` de F5.

**Onde.** PLANO.md F2 ('Depende de', linha 996, e 'Estado guardado' e 'Telas'), F1 ('Depende de'), F5 (linha 1172), F6 (linha 1241), 7.5 ('A corrente das fases')

**Sugestão.** Declarar F1 e F2 como um par, com ordem interna: primeiro o núcleo de F1 (escritório, papéis, direitos e faixas), depois o executor de F2, depois o perfil e os roteiros de F1. Acrescentar F4 às dependências de F5 e F6, na parte final de cada uma, e conferir de novo a corrente da 7.5.

### C12 · importante

**Lacuna.** Se o primeiro escritório litigar passageiros (o que é provável: o escritório de referência e o piloto eram de passageiros), a 8.4 e a D42 querem o núcleo do módulo 'ao lado de F5 e F6'. Mas F13 diz 'Depende de: F3, F4, F5, F6' (linha 1565). Nenhuma frente da seção 11 recebe esse núcleo, e nem a 7.5 nem a seção 0 dão o calendário desse ramo: mais 18,5 a 29,5 dias de frente, cerca de 10,5 a 17 dias úteis com três sessões.

**Onde.** PLANO.md F13 (linha 1565), 8.4 (linha 1800), D42 (linha 2399), seção 11 (tabela de frentes), 7.5, seção 0

**Sugestão.** Dividir as dependências do núcleo: as regras, o VRA e a entrada na conversa depois de F3 e F4; a peça com os fatos da viagem depois de F5; a abertura pelo DJEN depois da captura de F6. Dar ao núcleo uma frente na seção 11 para o caso de a D42 ser sim, e acrescentar à 7.5 e à seção 0 a linha do calendário com o módulo.

### C13 · importante

**Lacuna.** A 12.2 tira a chave de entrega antiga porque o comando forçado dela 'aceita um pacote com o próprio compose.yml e o sobe com Docker, o que equivale a root num servidor dividido com o Orkestree'. O desenho novo não diz o que um pacote entregue ao `receber.sh` pode trazer. O `render` é 'construído pelo receber.sh a partir de um Dockerfile', e o `receber.sh` 'confere' o `infra/compose.yml` antes de trocar, o que sugere que os dois chegam com a entrega. Se chegarem, o `VPS_DEPLOY_KEY` da CI volta a valer root no VPS dividido.

**Onde.** PLANO.md 3.1 ('O VPS durante a construção'), 4.5 ('O trabalhador no VPS' e 'A entrega', linhas 535 a 546), 12.2 passo 2

**Sugestão.** Escrever que o `receber.sh` aceita só o pacote do app (os bundles do esbuild e um manifesto com hash) e recusa compose, Dockerfile e volumes. O `compose.yml` e os Dockerfiles entram no VPS só pelo passo de preparação do usuário, conferidos por hash. Considerar Docker sem root para o usuário do Onejuri.

### C14 · importante

**Lacuna.** Nenhuma decisão e nenhuma lista tratam das obrigações de um software que trata dados pessoais por conta dos escritórios. Faltam: o contrato de operador com cada escritório; a lista de suboperadores (Supabase, Vercel, Anthropic, Google, Resend, Asaas, ZapSign ou D4Sign, Meta, o VPS, o balde); a base da transferência internacional dos documentos e textos enviados à Anthropic e ao Gemini (LGPD, art. 33, e o regulamento de transferência internacional da ANPD, com as cláusulas-padrão); o roteiro de comunicação de incidente (art. 48 e o regulamento da ANPD); o encarregado ou o canal do titular. A D9 cobre só termos, privacidade e cookies.

**Onde.** PLANO.md D9 e D10 (14.1), 8.1 (lista de ir ou não ir); PRODUCT.md seções 10 e 11

**Sugestão.** Acrescentar esses itens à D9, ou a uma decisão nova com prazo antes de F9, para o jurídico conferir. Pôr na lista de ir ou não ir o contrato de operador e as cláusulas de transferência prontos antes do primeiro escritório.

### C15 · menor

**Lacuna.** O teste de F7 espera 'zero pedidos por minuto com o socket e uma leitura de marca por minuto sem ele'. A 4.4, a E8 e a volta da medida 5 dizem outra coisa: com o socket, a marca é lida a cada 60 s (uma por minuto); sem ele, a cada 20 s com a aba visível (três por minuto). O orçamento da 4.8 ('uma pergunta de marca por aba parada') não diz a unidade.

**Onde.** PLANO.md F7, testes (linha 1278); 4.4 (linha 374); E8; 4.8, Orçamentos (linha 638); 13.1, medida 5

**Sugestão.** Fixar um número só, por exemplo 1 por minuto com o socket e 3 por minuto sem ele, com a aba visível, e 0 com a aba escondida. Usar esse número em F7, na 4.8 e em `budgets.json`.

### C16 · menor

**Lacuna.** As listas de paridade não seguiram toda a verificação. O aceite F2.3 ainda diz 'um caso novo carimba', quando o plano diz 'um caso de teste criado pela fixture'. O F4.4 de casos-documentos ainda é o antigo. TB-060 e FI-076 mandam a saída da carteira a F11 ('a carteira é da Controladoria'), embora a P07 a tenha levado a F9 com as audiências e as folhas dos livros a F10. Nenhuma linha PX traz a folha do módulo que a 8.1 promete com F13. A 9.13 ainda fala da 'checagem no pre-commit', e a seção 11 a passou ao `commit-msg`. A verificação diz que as linhas de paridade 'foram ajustadas juntas'.

**Onde.** paridade/casos-documentos.md linha 5; paridade/ia-pecas-autonomia.md linhas 9 e 50; paridade/modulo-passageiro.md linha 7; paridade/operador-plataforma.md linhas 13 e 115; paridade/tribunais-prazos-protocolo.md TB-060 (linha 84); paridade/financeiro.md FI-076 (linha 140) e preâmbulo; PLANO.md 9.13 (linha 2125)

**Sugestão.** Gerar os textos de aceite das listas a partir dos prontos do plano, corrigir TB-060 e FI-076 para F9 e F10, acrescentar a linha PX da folha do módulo e alinhar a 9.13 com a seção 11.

### C17 · menor

**Lacuna.** Alguns tipos de trabalho aparecem só nas fases e faltam no mapa da 4.5 e na lista 'Tipos novos': `docs.papers_issue`, `lawsuits.piece_revise`, `piece_issue`, `piece_facts_remind`, `docs.model_import_save`, `filing.batch_notice`, `pub.contact_notice`, `work.task_from_conversation`, `pax.case_weather`, `pax.case_triage`, `pax.leg_lookup` e `pax.draft_forget`. O índice gerado, a regra 'todo tipo de evento tem conciliador' e a conta do dia ocioso partem dessa lista.

**Onde.** PLANO.md 4.5 (tabela e 'Tipos novos'); F3 (linha 1035), F5 (linha 1151), F6 (linha 1213), F8 (linha 1311), F11 (linha 1432), F13 (linha 1542)

**Sugestão.** Acrescentar esses tipos à 4.5 com raia, gatilho e fase, e refazer a contagem de cerca de 110 tipos.

### C18 · menor

**Lacuna.** As jornadas e as caminhadas leem os links de confirmação e de convite por um 'gancho de envio de e-mail do Auth, uma função do Postgres', no projeto Free. Os fatos de plataforma confirmam no Free só o gancho do token de acesso, não o de envio de e-mail, e a 13.1 não mede esse gancho.

**Onde.** PLANO.md 3.1, 3.3 e 4.8 (Jornadas); review/design/platform-facts-supabase.md (linhas 249 a 259)

**Sugestão.** Acrescentar uma medida à 13.1 (o gancho de envio de e-mail como função do Postgres no Free) com uma volta, por exemplo uma rota só de desenvolvimento que gera o link pelo servidor, ou um SMTP de captura.

### C19 · menor

**Lacuna.** Só os calendários forenses de 2027 são condição de ida ao ar (TB-A05, F6, F9, risco 13). Pelo calendário do próprio plano, o lançamento cai no segundo semestre de 2027 ou depois, quando os prazos já atravessam para 2028. O plano não prevê os calendários de 2028 nem uma tarefa anual do operador.

**Onde.** PLANO.md F6 (dias), F9, item 4.5 da 9.4, 13.2 risco 13; paridade/tribunais-prazos-protocolo.md TB-A05

**Sugestão.** Trocar '2027' por 'o ano corrente e o seguinte de cada tribunal com escritório ativo'. Criar um tipo de atenção para o operador que abre em novembro quando falta o calendário do ano seguinte de um tribunal com prazos em aberto.

### C20 · menor

**Lacuna.** A regra do `PRODUCT.md` 'Fora delas, o cofre guarda só o token de um fornecedor' contradiz a porta do MNI da D53: uma credencial de tribunal, com senha, do escritório como entidade. A ID-058 repete a regra ('o cofre guarda só token de fornecedor'), e a regra de segurança do `CLAUDE.md` antigo pede a mesma emenda.

**Onde.** PRODUCT.md seção 3, regras que valem em tudo (linha 105); paridade/identidade-escritorio.md ID-058; PLANO.md D53

**Sugestão.** Escrever nos três lugares a exceção condicionada à D53 ('salvo a credencial do MNI concedida ao escritório, por uma porta própria, se a D53 for sim'), para que o `CLAUDE.md` novo não nasça contraditório.

### C21 · menor

**Lacuna.** Os alertas cobrem o trabalhador, o banco e a vigia da Vercel, mas nada leva ao operador as falhas do próprio app na Vercel: uma ação de servidor ou uma rota que responde 5xx só aparece para a pessoa que agiu. Com prazos em jogo, um comando quebrado passa despercebido.

**Onde.** PLANO.md 4.5 ('A batida' e alertas), F9 (alertas), 4.8

**Sugestão.** Usar o `onRequestError` do `instrumentation.ts` do Next 16 para contar as falhas por rota e por ação, sem dado pessoal, em `ops.alerts`, com alerta por taxa. Pôr 'um alerta de falha do app recebido' entre os testes de F9.

### C22 · menor

**Lacuna.** A memória do Claude Code com as lições desta máquina está sob a chave do projeto antigo. Ali estão as junções que apagaram a árvore, a porta 3100, o vitest só com C: maiúsculo, as sessões em paralelo na mesma árvore, o canvas antes de mudança visual, o dono que prepara tudo para commit e as migrações rascunhadas fora da árvore. As sessões em `onejuri` e nas worktrees começam sem ela. A seção 11 copia parte dessas lições, mas o plano não pede para levar o resto.

**Onde.** PLANO.md seção 11 e 12.2

**Sugestão.** Acrescentar à 12.2 ou à preparação de F0 um passo: levar para o `CLAUDE.md` novo, para `.claude/rules` ou para a memória do projeto novo as notas que ainda valem, e descartar as que eram só do ONE.

### C23 · menor

**Lacuna.** F8 refaz sem MUI, em Tailwind, os 37 componentes do site público (o acordeão vira `details`, a gaveta vira `dialog`, o `Parallax` perde o GSAP). Nenhum canvas cobre o site: a D2 trata só do kit, do início e do caso. A referência visual do site antigo saiu do ar com ele, embora a regra mande não mudar o visual sem o dono pedir.

**Onde.** PLANO.md F8 ('Com mudanças'), D2, 4.6 e seção 11 (a regra do canvas)

**Sugestão.** Antes de F8, capturar as páginas públicas do código antigo, que servem sem banco, numa pasta fora do repositório antigo, para comparar depois; ou incluir uma página do site no canvas da D2.

