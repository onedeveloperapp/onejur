# Casos, pessoas, documentos e o cliente por link: inventário para a reconstrução

Lido em 2026-12-08, só leitura, da árvore `C:\AppsProjects\one` (migrações até 0399, `apps/web`, `packages/*`), de `apps/web/ARCHITECTURE.md` (seções "Cases and the portfolio import", "People and their data", "The client's link and the verification page", "The vault and files", "Approvals"), de `docs/HISTORICO.md` (por busca), de `docs/PRODUCT.md` (inteiro), das auditorias `ux-data-flow.md`, `db-hot-paths.md`, `db-schema.md`, `live-and-polling.md` e de trechos de `request-fanout.md`, `frontend-weight.md` e `security-and-invariants.md`, e das notas de memória `one-case-journey-plan-2026-11.md` e `one-module-only-when-chosen.md`. Onde o código e uma nota discordam, vale o código.

Convenções deste arquivo:

- "Hoje" é o sistema chamado ONE; "o Onejuri" é a versão nova. A palavra ONE nas descrições do que existe é a do produto atual.
- Estado de cada recurso: **pronto** (código, banco e tela construídos e testados), **pela metade**, **esperando o dono**, **esperando canvas**.
- "Nota de domínio" marca um recurso que aparece neste domínio mas cujo dono é outro (atendimento, ações, peças, protocolo, prazos, audiências, financeiro, módulo de passageiros `pax`, IA, marketing). A síntese decide onde ele fica; aqui ele está listado para nada se perder.
- Números de tempo e de viagens ao banco vêm das auditorias de 2026-12-08 (medidos no host Nano em swap).

## 1. O que o domínio faz hoje (paridade)

Total de recursos listados nesta seção: 105.

### 1.A Abrir e conduzir um caso

1. **Abrir um caso à mão ("Abrir um caso")**: painel lateral que começa pelos documentos (identidade, comprovante de endereço e, no módulo de passageiros, o documento da viagem), lidos pelo ONE (tarefa `caso.documento.leitura`, 0085) e marcados como lidos campo a campo; digitar é a contingência. Pergunta primeiro de que é o caso quando o escritório tem mais de um módulo ou área (`AreaChoice`, `firm_area_choices`, 0362). Um CPF que o escritório já tem abre o caso para essa pessoa e o digitado só completa o que falta (`case_client_person`, 0292). Dia de partida sem ano no bilhete é perguntado, nunca suposto (0293, `dia_mes_saida`). Comprovante em nome de outro pede o documento do vínculo (0294). Entra por "Mais ações" de `/casos`, por uma conversa (`?conversa=`) e pela página de uma pessoa (`target_person`). Quem: qualquer pessoa da equipe que escreve casos. Decisões: 2026-11-03 (todo cadastro começa pelos documentos; abrir à mão é a exceção), 2026-11-25 (caso para pessoa já cadastrada e caso de área). Onde: `app/(dashboard)/casos/components/new-case-dialog.tsx` (706 linhas), `lib/cases/actions.ts` (`createCase`, `createAreaCase`), `lib/cases/prefill-actions.ts`, `prefill-browser.ts`, `document-prefill.ts`, `area-choices.ts`, `area-choices-read.ts`; funções `create_case` (0022, 0292), `create_area_case` (0292). Estado: pronto.
2. **Caso de uma área do escritório**: `cases.module` nulo, com `area_id` e `case_type` (0256) e a versão do roteiro `area_script_id` (0274, `case_area_script` quando a versão foi retirada). Aberto pelo ONE ao fim da triagem da área no WhatsApp (`one_open_area_case`, 0274), à mão (0292) ou trazido de planilha sem roteiro (`open_brought_case`, 0364). Sem viagem; documentos do tipo de caso (`area_documents`, `case_documents.need`, `case_documents_need_of_area`); cartão da área (`casos/[id]/components/area-card.tsx`: tipo, versão do roteiro, respostas da triagem como nota do escritório, etapas, trabalho fora do processo `case_tasks` marcado com `mark_case_task`); parte contrária (`cases.opponent_*`, `set_case_opponent`, `cnpj_is_valid`, 0368), lida pelo ONE do relato quando falta (`one_read_case_account`, 0369, marcada "Lido pelo ONE"); lugar dos fatos (`cases.facts_city`, `facts_uf`, 0369); "Preencher ou corrigir" troca a área de um caso trazido (`move_brought_case`, 0364). Decisões: 2026-11-20 (casos de qualquer área), 2026-12-05 (gestão geral primeiro), 2026-12-06 (canvas CwRwGQjrzMb9eUZbY3fPqu, sete recomendações aceitas). Estado: pronto.
3. **Caso aberto pelo ONE a partir da conversa** (decisão `open_case_from_chat`, ONE por padrão; `open_case_from_chat` 0176, `one_open_case_from_intake`, `one_open_area_case` 0274). Nota de domínio: a conversa é do atendimento; a criação do caso, o link e os documentos pedidos são deste. Estado: pronto.
4. **Caso aberto pelo ONE a partir do DJEN** (0287): decisão `open_case_from_djen` (ONE por padrão), só para escritório com o módulo de passageiros (regra de 2026-12-05). Fila `djen_case_reads` (`prepare_djen_case_reads`, `claim_djen_case_reads`, `record_djen_case_read`), o DJEN perguntado pelo número, clientes tirados do lado que processa nas comunicações que passam por um advogado do escritório, a companhia do lado processado (`addressedTo` de `lib/import/djen-cases.ts`, `one_open_djen_case`), caso aberto em juízo dentro de um lote de importação próprio (`import_batches.kind` 'djen', um por dia), desfeito como qualquer lote e nunca reaberto; antes acha a ação que o próprio ONE levou ao tribunal sem ler o número (0313). Quem guarda a decisão com uma pessoa tem "Abrir os casos" (`ask_djen_cases`, segundo fator). O CPF de cada cliente que o ONE nomeou vem do escritório (`complete_djen_client`). Cada caso aberto e mantido conta como trabalho do ONE do mês (`caso_aberto_djen`). Onde: `lib/import/djen-cases-work.ts`, `djen-actions.ts`, `casos/importar/components/djen-lawsuits-card.tsx`. Estado: pronto.
5. **Caso aberto pelo sim de um passageiro** (alerta de voo 0047 e `one_alert_not_qualified` 0147; agência `pax_lead_to_firm` 0171). Nota de domínio: módulo de passageiros; o caso que nasce é deste domínio. Estado: pronto.
6. **Casos de teste**: `cases.is_test` (0061), o tribunal de teste (`test_court_view`, `test_court_act`, 0061) e o escritório de teste marcado pelo operador (0220); números e funil contam os casos de teste enquanto o escritório não tem caso real (0138, 0146). Decisão 2026-11-11 (sem chat de teste; escritório de teste com número real). Estado: pronto.
7. **Estágios do caso e "Mudar etapa"**: `cases.status` (intake, documents, signature, drafting, ready, filed, closed, declined) com `status_changed_at` e o evento `status_changed`; `set_case_status` (0022); "Mudar etapa" nas ações rápidas do cabeçalho (`stage-dialog.tsx`), dizendo o que cada etapa desliga; encerrar ou recusar com motivo (`close_reason`); caso encerrado pelo ONE (`closed_by_one`, `close_acked_by`, `close_acked_at`, 0130) com "Reabrir" (`acknowledgeCaseClosure`). Decisão 2026-11-05 ("Mudar etapa" é a exceção). Estado: pronto.
8. **A versão do módulo que o caso segue** (0212): `cases.module_version_id` carimbado na criação com a última publicada; o caso lê por ela (`case_module_manifest`) os documentos por problema, a versão de cada instrução de IA e os modelos da plataforma; versão retirada manda os casos para a última publicada; o dossiê nomeia a versão. Decisão 2026-11-11. Estado: pronto.
9. **Resumo do caso e responsável**: incidente, companhia, dia do voo, causa, origem, nota do escritório (nunca mostrada ao cliente) e quem responde pelo caso (`responsible_id`, escolhido também no cartão de tarefas); `update_case` (0022); `summary-card.tsx` (escondido em caso de área). Origem geral para todos (`originsFor`; "Agência de viagens" só no módulo, `originKeyFor` lê a marca antiga como "Indicação", 0364). Estado: pronto.
10. **Prioridade da pessoa idosa** (0178, `especificidades-v1` de `@flyee/rules/specificities`, `case_priority`): 60 anos ou mais pede prioridade, 80 ou mais a especial, pela data de nascimento lida dos documentos; a peça recebe a marca `[[PRIORIDADE]]`. Estado: pronto.
11. **Qualificação** (0147, `qualificacao-v1` de `@flyee/rules/qualification`): binária, a regra decide e o banco guarda (`cases.qualification`, `record_case_qualification`); caso que não qualifica segura as ações até um sócio ou advogado seguir mesmo assim com motivo (`release_case_qualification`); no sim ao alerta, problema que não qualifica não abre caso. Absorveu o "aviso de 72 horas". Decisões 2026-11-07 e 2026-11-10. Nota de domínio: a regra é do módulo de passageiros; o mecanismo (regra no caso, liberação por advogado) é geral. Estado: pronto.
12. **Fechamento do caso** (0146, `fechamento-v1`, `case_closings`): procuração ou contrato assinado e depois os documentos necessários, contado uma vez por caso no dia do último dos dois; alimenta as metas de fechamento (`closing_goals`, domínio de marketing e controladoria) e o funil. Decisão 2026-11-10. Estado: pronto.
13. **Pausa do caso até uma reunião** (0350, 0351, `case_pauses`): o ONE pausa a pedido do cliente na conversa; "Desfazer a pausa"; enquanto pausado o caso não pede nada ao cliente; cartão `meeting-card.tsx`. Nota de domínio: atendimento escreve, o caso lê. Estado: pronto.
14. **Indicação no encerramento** (0183): depois que o cliente confirma no link que o dinheiro chegou, o ONE agradece em nome do escritório e pede indicação uma vez por caso (`cases.referral_asked_at`); quem chega indicado vira lead de origem indicação (`people.referred_by`). Nota de domínio: o envio é do atendimento. Estado: pronto.

### 1.B O estado do caso: com quem está, por quê, em que passo, desde quando

15. **O caminho do caso** (`lib/cases/journey.ts`): passos intake, documents, signature, drafting, filing, hearing, judgment, payment, closed, cada um feito, em curso ou a vir com o momento; antes do tribunal pelos estágios, no tribunal pelo que as ações mostram (audiência realizada ou marcada, decisão, pagamento). Nomes "Inicial" e "Distribuição" (decisão 2026-11-07). Estado: pronto.
16. **O topo do caso: o que acontece agora** (`caseNow`, `lib/cases/now.ts`, 1.611 linhas, 0096): o que o ONE faz agora (`working`), o que fará depois (`later`, 0280, nunca segura a tela), o que trava o caso e de quem é a vez (`blocking`: o escritório com a função que age, o cliente, o ONE, a plataforma), com quem está (`holder`: client, firm, one, platform, court, ended), cada linha a um clique do cartão onde se resolve; o dono de cada espera vem de uma tabela só (`WAIT_PLACE`, `lib/cases/advance.ts`), lida também pela central do que espera. Decisões 2026-11-03 (trabalho do ONE nunca como tarefa do escritório) e 2026-11-05 (auditoria da tela do caso). Estado: pronto.
17. **Quem tem cada caso, sobre todos os casos** (`case_standing`, 0111, última definição 0364: 29,8 kB de SQL, 31 CTEs sobre 21 tabelas e 13 funções auxiliares): a mesma regra do topo sobre o conjunto, com um teste que compara TypeScript e SQL caso a caso (`lib/cases/standing.db.test.ts`) e outro que compara `WAIT_PLACE` com `wait_owner`; razões por dono (`lib/cases/standing.ts`); "Na etapa há" em dias de Brasília e "Estagnado" pelos dias da etapa (`estoque-v1`, `packages/rules/src/stock.ts`). Lida pela lista, pelo estoque (`firm_case_stock`, 1.222 ms de média), pelo quadro da controladoria e pelo início. Decisão 2026-11-08 (uma regra só). Estado: pronto; é o objeto mais caro do banco e vira estado guardado.
18. **O que o ONE espera para seguir** (`case_advances`, 0039: quando olhar de novo, reivindicação, tentativas, se o caso já teve ações; `waiting` e `waiting_since`, 0044): mostrado no topo e na central do que espera ("one_waits"). Estado: pronto; vira fila e estado guardado.
19. **O ONE leva o caso adiante sozinho** (`one-case-advance`, `lib/cases/advance-work.ts` com 1.128 linhas, `advance_case_steps` e cerca de 44 funções `advance_*`): cria as ações (`create_lawsuits`), nomeia quem assina (`firm_signers`), pede o primeiro texto da peça (`start_piece`), pede o pacote (`request_package`), assina os arquivos (`sign_package`), emite e manda os papéis para assinar (`send_signature_papers`), manda o link do cliente (`send_client_link`), encerra o link quando o caso tem o que precisa (0240), pergunta o que falta do relato (0092), fecha reclamação sem resposta no prazo (0180), reescreve a peça quando o relato mudou depois dela (0097), propõe a ação de um caso de área (0370) e a classe e o assunto (0371), diz ao cliente que recebeu (0055), copia documentos de quem volta (0157), cada passo como o escritório deixou (`autonomy_decisions`, `firm_autonomy`); nada que uma pessoa desfez é refeito. Acordado pelas escritas (gatilho `case_row_wakes_advance` em 10 tabelas, `wake_case_advance`), pelo relógio a cada batida e pelo caso aberto na tela (`lookAtCaseNow`, até poucas vezes por minuto, nunca numa visita de suporte); depois da última assinatura segue na hora (`queueCaseAdvance`, 2026-11-25). Decisão 2026-10-14 (automação primeiro). Nota de domínio: os passos chamam ações, peças e protocolo; o condutor é deste domínio. Estado: pronto.
20. **O ONE trabalhando no caso, na tela** (`casos/[id]/components/case-at-work.tsx`, `AtWorkNotice`, `lib/cases/one-at-work.ts`): aviso sobre a página com os passos e desde quando, só para trabalho do próprio ONE; depois de dois minutos "Continuar sem esperar" e "Esperar mais". Decisão 2026-11-07 (padrão depois do ADVBox). Estado: pronto; se continua segurando a tela é decisão do dono (seção 9).

### 1.C A tela do caso (`/casos/[id]`)

21. **A moldura e as abas**: cabeçalho com a etiqueta e o nome de quem responde pelo caso, o chip do estágio e "Mudar etapa"; o topo "Andamento do caso" num cartão (`journey-card.tsx`: passos menores, o caso e o que o trava à esquerda, as vezes do cliente agrupadas numa linha que abre a lista, ao lado a previsão em três números e o que o ONE fez há pouco); seis abas na ordem do caminho (Cliente, Documentos, Ação, Processo, Dinheiro, Histórico; `lib/cases/case-tabs.ts`, `case-tabs-bar.tsx`), cada uma dizendo o que espera nela (`tabMarks`); abre em `?aba=`, senão na aba da primeira coisa que pede o escritório, senão na do passo, e nunca move a pessoa sozinha; link para um cartão abre a aba e o cartão (`use-case-tab.ts`, `lib/anchor-arrival.ts`, `tabAddress`). Decisões: canvas "O caso em abas" F4VWvYgHz1v9xgHE9Rq81F (2026-11-25). Estado: pronto.
22. **Uma ação por vez, dita onde a pessoa agiu** (`case-action.tsx`, `useCaseAction`, `useCaseActions`): o botão diz o verbo, os outros controles esperam dizendo por quê, ler continua livre; o resultado numa linha verde no cartão (`ActionNote`), "Feito" no botão, anel no cartão que mudou, toast só quando a linha está fora de vista; a tela vai ao "Andamento" quando o caminho mudou; nada sob um campo em digitação. Decisões: canvas "Ações no caso" (2026-11-10), 2026-11-11, auditoria da sincronia (2026-11-25, 0298). Estado: pronto; o contrato fica, o mecanismo muda.
23. **Cartões que dizem quem deve o quê, onde e com quê** (2026-11-12): um sinal por cabeça (`lib/cases/card-state.ts`), linha devida com dono, lugar e um botão (`client-asked.tsx`), conferência com o documento na frente (`person-read-check.tsx`), fatos com nome (`FactGrid`), listas uma linha por coisa com o que pede primeiro (`ItemRows`, `lib/cases/document-rows.ts`), padrão de "Incluir" no pé e "⋯" por item (2026-11-12). Estado: pronto.
24. **A tela segue o banco sozinha** (`useLiveRead` sobre `case_pulse`, 0096, 0298, 0316, 0352; 1,5 s por 30 s depois do ato, 2 s com o ONE trabalhando, 4 s por dois minutos, depois 20 s; nada em aba escondida; `lastReady` e o aviso "desatualizado" com "Tentar de novo" quando a releitura falha). Estado: pronto; o mecanismo vira marcas de versão.
25. **Os cartões, por aba, e de quem é cada um**: Cliente: Reunião (atendimento), Pessoas (este), Área (este) ou Viagem (pax), O que aconteceu (este), Link do cliente (este), Avisos ao cliente (lado do caso aqui, envio no atendimento). Documentos: Documentos, Assinaturas, Dossiê (este). Ação: Tarefas (domínio de tarefas; `case_tasks` da área é deste), Como este caso vai a juízo (pax, com o Valor da Causa Pedido, a família, a vara cível, a justiça gratuita), Reclamação (pax), Processos (ações), Peças (peças), Protocolo (protocolo). Processo: Publicações, Prazos, Audiências, Peças do processo, Resultado (ações, prazos, audiências). Dinheiro: Dinheiro do cliente, Honorários e custos (financeiro). Histórico: Resumo e Linha do tempo (este). Onde: `case-view.tsx` (588 linhas) e 50 componentes em `casos/[id]/components`. Estado: pronto.
26. **Linha do tempo do caso** (`case_events`, 0022, só acréscimo; `record_case_event`; ator person, support, client, system ou ai; `timeline-card.tsx`). Estado: pronto.

### 1.D As pessoas de um caso

27. **Pessoas do caso** (`people-card.tsx`, 913 linhas; `case_parties` com os papéis claimant e guardian e o menor com quem responde por ele; `save_case_person`, `remove_case_party`, 0022): os dados de cada um (nome, CPF, nascimento, nacionalidade, estado civil, profissão, e-mail, telefone, endereço), o que o ONE leu marcado até alguém conferir (`people.read_fields`, 0063; "Conferir com os documentos" e `confirm_person_read_fields`, 0094), "Preencher pelo cliente" como exceção; e-mail e celular só onde o sistema do tribunal pede (`case_asks_contact`, `case_asks_contact_of`, 0283); os dados que o ONE pergunta no chat ditos como trabalho do ONE até perguntar (`case_chat_data`, `case_data_in_chat`, 0280). Estado: pronto.
28. **Conferência do CPF no Serpro** (`begin_cpf_check`, `record_cpf_check`, 0022; `checkCpf`; `packages/identity` com o provedor Serpro, o simulador e o teste de contrato; limite `cpf_checks_per_day` 200; respostas found, not_found, birth_date_mismatch, minor; nunca para menor; sem a chave a tela não diz nada do ambiente). Estado: esperando o dono (contrato do Serpro).
29. **O que um documento diz entra no cadastro** (0063): só de documento que é da pessoa pelo nome, só enquanto o caso é reunido, só onde o cadastro está vazio; o nome completado uma vez quando todas as palavras batem e nunca depois de um papel emitido; o endereço inteiro e só quando concorda com o que há. Decisão 2026-10-27. Estado: pronto.

### 1.E O relato do cliente e a entrevista

30. **Relatos em áudio ou texto e a transcrição** (0026 `case_statements`; tarefa `caso.relato.transcricao`; fonte cliente, escritório ou WhatsApp; "Registrar um relato", "Ler o relato", ouvir; `statements-card.tsx`, `lib/cases/statements.ts`, `statement-actions.ts`, `statements-work.ts`, `statement-facts.ts`). Estado: pronto (a transcrição depende da chave do provedor de áudio, domínio da IA).
31. **A ordem dos fatos (cronologia)** (tarefa `caso.relato.cronologia`; decisão `chronology`, ONE por padrão; o cliente confirma ou contesta no link e o ONE ordena de novo dentro das rodadas; `ChronologyTimeline` sobre `lib/cases/chronology.ts`). Decisão 2026-11-04 (o relato vem antes da peça). Estado: pronto.
32. **O que falta no relato e as rodadas** (0090: `faltam`, `perguntas`, `statements.account_topics`, `case_account_state`, até três rodadas; 0092 pergunta também na conversa; 0094 "Seguir sem essas respostas" por sócio ou advogado `close_account_gaps`; 0097 reescreve a peça quando o relato muda; 0297 o escritório complementa `complete_case_statement`, `other_accounts`, `reconcile_account_gaps`). Estado: pronto.
33. **A entrevista do passageiro, uma pergunta por vez** (0095 `case_interviews`, `case_interview_answers`; `entrevista-v1` em `packages/rules/src/interview.ts`; no WhatsApp e uma por tela no link; lembrete; modelo `case_questions` fora das 24 horas; "Responder pelo cliente"; o aviso de 72 horas lido como fato `noticeStanding`; `interview-section.tsx`, `lib/cases/interview.ts`, `interview-work.ts`). Decisão 2026-11-04. Nota de domínio: as perguntas são do módulo de passageiros; a mecânica é geral. Estado: pronto.
34. **O relato de um caso de área** (0369: cinco pontos gerais `AREA_ACCOUNT_TOPICS` de `lib/cases/account.ts`, `parte` e `pedido` nos tópicos; a cronologia geral lê a parte contrária e o lugar dos fatos). Estado: pronto.
35. **Complementar o relato pelo topo** (`complement-account-panel.tsx`, `NowItem.complement`, carregado sob demanda). Decisão 2026-11-25. Estado: pronto.

### 1.F Documentos do caso e o que o ONE pede ao cliente

36. **Documentos do caso** (`case_documents`, 0022 e 12 migrações: tipos identity, address_proof, ticket, boarding_pass, receipt, evidence, power_of_attorney, residence_declaration, residence_link, free_justice_declaration, income_proof, contract, petition, baggage_report, defense, intermediate_petition, other; fontes client, firm, whatsapp, reuse, agency; estados uploading, received, accepted e rejected com motivo que o cliente lê). Cartão `documents-card.tsx` (812 linhas) com "Pedem a sua ação" primeiro, o trabalho do ONE depois, o resolvido por último; `startCaseUpload`, `finishCaseUpload`, `openCaseFile`, `decideCaseDocument`. Estado: pronto.
37. **O que cada caso pede ao cliente** (0022 `required_documents`, 0177 `documents_by_problem` com essenciais e dispensáveis, 0212 pela versão do módulo, 0274 pelo tipo de caso da área, 0364 caso trazido; `case_required_documents`, `case_problem_documents`, `case_module_manifest`, `case_dispensables`, `area_documents`, `case_document_needs` com 689 ms de média): o essencial segura as ações; o dispensável é pedido uma vez e o caso segue com "não tenho" ou depois de `dispensable_days` (7) (`case_document_answers`, `client_link_not_have`, `record_document_not_have`); o que se pede ao cliente espera a assinatura (0181). Estado: pronto.
38. **A foto medida na chegada** (`packages/documents/src/quality.ts`, regra `qualidade-da-imagem-v1`; `case_documents.quality`; setting `document_quality`): tamanho, nitidez e luz; o cliente é avisado na hora e tira outra ou manda assim; nada é recusado pela regra. Decisão 2026-10-13. Estado: pronto (limites a calibrar com fotos reais).
39. **A normalização para os tribunais** (`packages/documents/src/normalize.ts`; propósito `normalized`): foto vira página PDF A4 em pé sobre branco, PDF grande partido nas páginas, imagens recomprimidas. Estado: pronto (HEIC no `sharp` do ambiente publicado não conferido).
40. **A conferência pela IA e a decisão** (tarefa `caso.documento.conferencia`, oitava versão; decisão `document_check`, ONE por padrão; a sugestão espera na fila de aprovações e no cartão; aceitar ou recusar com o segundo fator conta como decidir a conferência; o recusado é pedido de novo pelo WhatsApp com o motivo; `decide_case_document`; `lib/cases/document-check.ts`, `documents-work.ts`; cartão em `/aprovacoes` `document-check-card.tsx`; o tipo `other` também é conferido, 0369; bilhete num caso de área vira `other` e não escreve trechos, 0368). Estado: pronto.
41. **Ler um documento para preencher um cadastro** (`caso.documento.leitura`, 0085 e 0293): no painel de novo caso, na nova pessoa e nos trechos; não decide nada. Nota de domínio: a leitura do recibo de protocolo (`caso.protocolo.leitura`) é do protocolo. Estado: pronto.
42. **Os documentos de quem volta** (0157: `document_reuses_due`, `record_document_reuse`, fonte `reuse`, `reused_from`; identidade aceita e comprovante aceito há até 90 dias copiados para o caso novo e ditos como trazidos do anterior; `lib/cases/document-reuse-work.ts`). Decisão 6 do plano do financeiro (2026-11-07). Estado: pronto.
43. **As provas do momento** (0209: o momento em que o ONE recebeu cada foto ou recibo e, quando a foto diz, o do EXIF, `packages/documents/src/taken.ts`, `keep_document_taken`, `case_documents.taken_local`, `taken_offset`; `case_evidence_moments`; "Provas do momento" no dossiê; a linha no link avisa que o ONE registra a hora). Estado: pronto.
44. **O comprovante de endereço** (0237: dos últimos três meses pela data da conta; 0123 conta em nome de outro aceita pelo escritório `organizations.third_party_bill` com a declaração de residência `residence_declarations`, quem é o titular para o cliente, emitida e assinada; 0294 o documento do vínculo `residence_link` conferido pelos nomes, "um ou outro"; `firm_third_party_bills`; seguir sem a declaração por sócio ou advogado com segundo fator; cidade da conta diferente do cadastro espera uma pessoa; `residence-line.tsx`, `lib/cases/residence.ts`, `residence-actions.ts`). Decisões 2026-11-09 e 2026-11-25. Estado: pronto, menos o aviso no WhatsApp de um documento do vínculo recusado (pela metade).
45. **A justiça gratuita e a declaração de hipossuficiência** (0125 `free_justice_answers`, um papel por assinante, prova de renda opcional; 0218 no recurso do juizado; `free-justice.tsx`, `lib/cases/free-justice.ts`). Nota de domínio: hoje ligada à vara cível do módulo; o conceito é geral. Estado: pronto.
46. **O aceite da vara cível por cada autor** (0025 `civil_court_answers`, `family-court.tsx`). Nota de domínio: módulo de passageiros (família com menor). Estado: pronto.

### 1.G A assinatura do cliente

47. **Os papéis que o cliente assina** (0054 `case_papers`: procuração e contrato do modelo do escritório, a plataforma propõe uma procuração e nunca um contrato; `case_paper_filled` com os fatos da pessoa; papel incompleto não sai e o caso diz o que falta `paper_incomplete`; fila de papéis `advance_paper_to_issue`, `advance_record_paper` (0123); declarações de residência e de hipossuficiência; papéis do recurso `appeal_paper_to_issue`, `record_appeal_paper` (0218); papel no timbrado copiado do escritório (0260, 0300); procuração geral da plataforma para caso de área sem modelo próprio (0370, 0373)). Decisão `send_signature_papers`, ONE por padrão. Estado: pronto.
48. **O cliente assina primeiro** (0181): os papéis saem quando a identidade e o comprovante foram aceitos; a entrevista e os dispensáveis esperam a assinatura (`case_waits_signature`). Item 3.2 do plano da jornada. Estado: pronto.
49. **Envelopes de assinatura** (0023 `signature_envelopes`: métodos zapsign, d4sign, govbr, enotariado; estados reserved, opening, pending, received, signed, refused, expired, cancelled, failed, uncertain; reservar antes de mandar, envelope sem resposta vira uncertain e nunca é reaberto sozinho; `request_signature`, `cancel_signature`, `confirm_signature`, `claim_signature_envelopes`, `record_signature_*`, `signature_envelopes_to_poll`, `signature_cancels_to_send`; o PDF assinado vira documento do caso de quem assinou, `case_documents_signed_party`; cartão `signatures-card.tsx`, 882 linhas; `lib/signatures/actions.ts`, `work.ts`, `methods.ts`). Estado: pronto.
50. **A conta de assinatura do escritório, ZapSign ou D4Sign** (0017 cofre, 0253, 0254): uma conta conectada por vez (`firm_signature_account`), token e chave no cofre, webhooks `/api/webhooks/zapsign` e `/api/webhooks/d4sign` com segredo próprio e o estado relido no provedor, D4Sign com 10 chamadas por hora (`record_signature_retry`, `retry_after`, até 24 tentativas) e um e-mail por signatário (`signature_emails_problem`); conectar e desconectar em `lib/signatures/actions.ts` (`connectSignatureAccount`, `connectD4Sign`). Decisão 2026-11-17 (D4Sign com o sandbox para o piloto). Estado: pela metade (nenhum dos dois rodou contra o fornecedor; o sandbox do D4Sign tem uma lista de conferências no README de `packages/signatures`).
51. **gov.br e e-Notariado**: o cliente baixa o PDF no link, assina no gov.br e devolve; arquivo devolvido sem assinatura é recusado na chegada (0281, `packages/documents/src/pdf-signature.ts`, `client_link_upload_to_finish` com `envelope_id`); uma pessoa do escritório confirma com o arquivo aberto e o validar.iti.gov.br ao lado; no e-Notariado o escritório dá o link do cartório e confirma o arquivo assinado. Estado: pronto.
52. **O menor de 16 ou 17 anos assina junto, no link do adulto** (0224). Estado: pronto (com D4Sign, a conferir no sandbox).
53. **O endereço para assinar dito no chat e a página só de assinar** (0231 `signature_links_owed`, `tellSignatureLinks`, sweep `signature-links`; 0237 `/c/[token]/assinar`, `one_tell_signature_links` faz um link novo quando preciso). Estado: pronto.
54. **O caso segue na última assinatura** (`queueCaseAdvance` depois de `confirmSignature` e de `syncEnvelope`, 2026-11-25). Estado: pronto.

### 1.H Arquivos e documentos emitidos

55. **Os arquivos do escritório** (0018 `files`; balde privado `firm-files` em `org/<org_id>/<purpose>/<file id>`; reservar (`reserve_file_upload`, `reserve_file`), o navegador manda os bytes direto ao armazenamento por URL assinada, o backend mede (SHA-256, tipo pelos primeiros bytes, tamanho, páginas de um PDF) e guarda ou rejeita (`confirm_file`); download por URL assinada de um minuto depois de a sessão ler a linha; o que se pode enviar por propósito é setting `files` (upload, issued, client, normalized, signed, statement, paper, filing, filing_receipt, petition, whatsapp, brand e outros de outros domínios); devolver um arquivo é registro primeiro e bytes depois (`takeBackFile`, `discard_file` com 18 definições ao longo das migrações); `lib/files/uploads.ts` (`startUpload`, `finishUpload`, `downloadUrl`, `discardUpload`), `save-file.ts`, `bucket.ts`, `browser-upload.ts`, `packages/documents/src/detect.ts`, `measure.ts`, `files.ts`). Estado: pronto.
56. **A manutenção dos arquivos** (`files-upkeep` de hora em hora: reservas vencidas `expire_file_reservations`, objetos sem registro `orphaned_firm_files`). Estado: pronto.
57. **A cópia dos arquivos num segundo balde** (0205 `file_copies`, `file_copy_removals`, sweep `files-copy` a cada 30 minutos, balde `firm-files-copy` no mesmo projeto). Estado: pronto; a revisão recomenda trocar por cópia fora do fornecedor (decisão do dono, seção 9).
58. **Documentos emitidos com código público** (0018 `issued_documents`: versão, código de 12 caracteres, hash dos bytes, idempotente pela chave, um renderizador por vez, revogado e nunca apagado, a versão nova nomeia a anterior; marca de verificação com QR no pé de cada página `packages/documents/src/stamp.ts`, `issue.ts`, `codes.ts`; `lib/documents/issue.ts` `issueFirmDocument`, `store.ts`). Usados hoje pelo dossiê e, no financeiro, pelos recibos e extratos do cliente. Estado: pronto.
59. **Conferir um documento** (`/verificar` e `/verificar/[code]`, `verify_document`, `lib/documents/verification.ts`, `file-check.tsx`): o escritório, o tipo, a versão, as datas, se foi revogado ou substituído, e a comparação da impressão digital do arquivo calculada no navegador; nunca o conteúdo; público, sem rastreador, sem referrer, fora dos buscadores. Estado: pronto.
60. **O dossiê do caso** (0029 `dossiers`; `lib/cases/dossier.ts` `buildDossier`, `dossier-work.ts` `loadDossierFacts`, `dossier-actions.ts`; `dossier-card.tsx`): quem é cada pessoa, o que fizeram no link, o que assinaram, o que contaram, o que foi tentado antes da ação, as provas do momento e a versão do módulo, emitido com código; versão para caso de área (2026-12-07: área, tipo, parte contrária, lugar dos fatos, ação pela justiça do tribunal). Estado: pronto.
61. **O `.p7s` anexado** (`packages/documents/src/cms.ts`: CMS com o documento dentro e a assinatura feita no PSC do advogado; `readAttachedCms`). Nota de domínio: o uso é do protocolo; o código mora em `packages/documents`. Estado: pronto (não conferido no Projudi real).
62. **PDF de texto e de tabela** (`text-pdf.ts` para o dossiê, os papéis e a peça, com o timbrado; `table-pdf.ts` e `pdf-text.ts` para a lista de casos exportada; `letterhead.ts` e `office.ts` são da marca do escritório). Estado: pronto.

### 1.I O link do cliente (`/c/[token]`)

63. **O link por token** (0022 `client_links`: token de 32 bytes aleatórios guardado só como SHA-256; vale 30 dias; limites por link de 60 arquivos, 8 dependentes e 12 tentativas de CPF, todos em `platform_settings` `cases`; `create_client_link`, `revoke_client_link`; cartão `client-link-card.tsx` com o que o cliente aceitou, quando abriu e "Gerar um novo link"; 61 funções `client_link_*` que resolvem o token cada uma; o robô de prévia de um mensageiro não recebe nada e sua visita não conta, `lib/links/preview-robot.ts`; sem referrer, fora dos buscadores, sem rastreador, só a marca do escritório e nunca "ONE"; `client-frame.tsx` com o aviso de link vencido ou encerrado). Estado: pronto.
64. **O ONE manda o link** (0046 `send_client_link`, ONE por padrão): dentro das 24 horas da conversa, nunca um segundo link a quem já teve um daquele caso, nunca a quem pediu para parar; o que não pôde mandar vai à central do que espera (`case_links_owed`, "links_owed"); a mensagem diz de qual caso é (`lib/cases/link-subject.ts`, 2026-12-07). Estado: pronto.
65. **O ONE encerra o link quando o caso tem o que precisa** (0240 `one_finish_client_links`; o "Terminei" do cliente saiu). Estado: pronto.
66. **A página na ordem do que o cliente faz** (`lib/cases/client-standing.ts` `clientStanding`; `client-folder.tsx`, 1.644 linhas; cabeça `client-head.tsx` com os fatos do caso, o caminho e de quem é a vez; passos numerados `StepCard`; a próxima audiência; o processo num cartão; "Já feito" `client-done.tsx`; "Mensagens do escritório"; cada seção no mesmo quadro `client-section.tsx`). Proposta aprovada em 2026-11-13 (WyUGp1yMCeFNzKT27WnfAX). Estado: pronto.
67. **A marca do escritório no link** (0261 `client_link_brand`, `lib/cases/client-brand.ts`: logo acima do nome e a cor só onde lê sobre branco). Estado: pronto.
68. **Os aceites do cliente** (0023 `client_consents`, texto congelado de `consent_terms` com slug `cliente-*`, como foi aceito; `client_link_terms`, `client_link_accept_terms`). Estado: esperando o dono (os textos que o cliente aceita e o curador; nenhuma migração os semeia).
69. **Os dados do cliente e dos filhos** (`client_link_save_person`, `client_link_add_dependent`, `client_link_new_cpf`, `client_link_cpf_spent`, `readClientChildDocument`; o que veio dos documentos marcado como lido). Estado: pronto.
70. **A viagem no link** (`client_link_save_segment`, `client_link_remove_segment`). Nota de domínio: pax. Estado: pronto.
71. **Os documentos pelo link** (`client_link_reserve_upload` com `target_need`, `client_link_finish_upload`, `client_link_discard_upload`, `client_link_assign_upload`; foto difícil de ler dita na hora sob a linha de onde foi mandada; enquanto um documento mandado há pouco espera, a página se relê inteira a cada 10 segundos por até 5 minutos; "não tenho"; a linha das provas do momento). Estado: pronto.
72. **Assinar no link e em `/assinar`** (`client_link_signatures`, `client_link_for_signer`, `client_link_signature_original`, `client_link_reserve_signed`, `client-sign.tsx`; passos do gov.br; o menor assistido). Estado: pronto.
73. **O relato no link** (áudio ou texto `client_link_reserve_statement`, `client_link_finish_statement`, `client_link_write_statement`, `client_link_take_statement`; completar `client_link_complete_statement`; confirmar ou contestar a ordem dos fatos `client_link_answer_chronology`; a entrevista uma pergunta por tela `client_link_interview`, `client_link_interview_answer`; `client-statements.tsx`, `client-interview.tsx`). Estado: pronto.
74. **As respostas do cliente no link**: vara cível `client_link_answer_civil_court` (pax); justiça gratuita `client_link_answer_free_justice`; quem é o titular da conta `client_link_answer_residence` (`client-residence.tsx`); reclamação prévia guiada no consumidor.gov.br `client_link_record_complaint`, `client_link_complaint_answer` (pax, 0180); fatos da peça `client_link_answer_facts` (peças, 0182); caminho depois da sentença `client_link_answer_judgment_path` (ações, 0185, 0225). Estado: pronto.
75. **O processo no link** (`client_link_course`: número, próxima audiência com como estar, últimos movimentos, a sentença e os valores, o alerta contra o golpe; `client_link_publication_news`; `client-course.tsx`, `client-judgment.tsx`). Nota de domínio: dados das ações e audiências. Estado: pronto.
76. **O dinheiro e os recibos no link** (0135, 0152, 0155, 0156: `client_link_money`, `client_link_money_statements`, `client_link_money_statement_file`, `client_link_receipts`, `client_link_receipt_file`; `client-money.tsx`, `client-receipts.tsx`). Nota de domínio: financeiro. Estado: pronto.
77. **Avisos e marketing no link** (`client_link_notices`, `client_link_set_notices` para parar ou voltar, com o que o servidor viu do pedido; `client_link_marketing`, `setClientMarketing` "Não quero receber marketing", que nunca para os avisos do processo; `client-notices.tsx`, `client-marketing.tsx`). Estado: pronto.
78. **A agência no link** (`client_link_agency`). Nota de domínio: pax. Estado: pronto.

### 1.J Avisos ao cliente, o lado do caso

79. **Avisos sem pedir aceite** (0088): o aviso vai a quem o processo avisa (autores adultos e quem responde por um menor) no WhatsApp que o escritório tem, a menos que a pessoa peça para parar no link, ao escritório (que registra como) ou com SAIR (`notice_stops`, `wa_optouts`); o pedido vale até ela pedir para voltar; cartão `notices-card.tsx`. Decisão 2026-11-03. Estado: pronto.
80. **O que, no caso, dispara um aviso**: documento recusado (`document_refused`), o que o cliente mandou chegou (`case_received`, 0055), as perguntas da entrevista fora das 24 horas (`case_questions`, 0095), a ação protocolada (`lawsuit_filed`, 0055), o andamento a cada quinze dias (`lawsuit_update`), a audiência marcada, mudada, lembrada e o resultado (`hearing_*`, 0038, 0248), o alerta contra o golpe quando um pagamento é triado (`payment_alert`); a regra do que é devido `notice_candidates` (20,9 kB), `case_notices` (1.039 ms), `reserve_client_notices`. Nota de domínio: modelos, envio e números de WhatsApp são do atendimento; os fatos de audiência, publicação e pagamento vêm das ações. Estado: pronto.

### 1.K A lista de casos (`/casos`)

81. **A lista** (`firm_cases`, 0033 a 0364: uma página por vez, ordem, 25, 50 ou 100 por página, contagens de cada filtro, a busca por nome, CPF, número do processo ou do caso no corpo da requisição e nunca no endereço, `?ver=` escolhe a visão, `?conversa=` abre um caso novo com os dados da conversa; `lib/cases/list.ts`, `list-read.ts`, `list-actions.ts` `listFirmCases`; `cases-view.tsx`, 1.220 linhas, sobre a grade MIT do MUI X). Estado: pronto.
82. **Os números e as visões** (quatro `NumberCard`s: Em andamento, Novos, Ajuizados e Encerrados no mês contra o mesmo período do mês anterior, 0108; visões por estágio, por quem tem o caso (com-escritorio, com-cliente, com-one, no-tribunal, com-plataforma, estagnados), por passo (etapa-intake a etapa-closed, 0116), do tribunal (mov-hoje, mov-7, mov-30, parado-30, parado-45, parado-90, nunca-capturados, 0110) e por pendência (documentos, cliente-terminou, cronologia, reclamacao, pecas, andamento, vara-civel, agencia); contagens de quem tem o caso pelo estoque `firm_case_stock`, lido uma vez por carga). Estado: pronto.
83. **Área e tipo de caso, o módulo por escolha** (0364: filtro "Área" `AreaSelect` sobre `firm_area_choices`, filtro "Tipo de caso"; escolher a área do módulo vai a `?modulo=`, onde voltam a coluna Voo, os filtros Tipo de problema e Companhia e a agência sob o cliente; o ponto da área na linha). Decisão 2026-12-05 (canvas BpBrH2k1iggme4A96izHVJ com as duas recomendações). Estado: pronto.
84. **Exportar a lista** (XLSX ou PDF feitos no navegador; `firm_cases_export`, `beginCaseExport`, `readCaseExport`; recusas not_allowed, support_visit, daily_limit, too_many, empty; colunas gerais para todos e as do módulo só quando escolhido; `lib/cases/export.ts`, `use-case-export.ts`, `lib/export/xlsx-write`, `table-pdf.ts`). Estado: pronto.
85. **O andamento dos casos no início e o quadro** (`components/cases/cases-progress-card.tsx`: as contagens do estoque, cada passo abre `/casos?ver=etapa-*`; o quadro da controladoria `firm_case_board`, `readFirmCaseBoardColumn`; os últimos casos do início dizem "Área · Tipo"). Nota de domínio: telas do início e da controladoria que leem o estado do caso. Estado: pronto.

### 1.L A importação da carteira (`/casos/importar`)

86. **A planilha do sistema anterior** (0032): lida no navegador e nunca enviada, Excel (`lib/import/xlsx.ts`) ou texto (`csv.ts`) pelos bytes; a linha de cabeçalho achada sob um título; as colunas adivinhadas e confirmadas (`mapping.ts`); cada linha mostrada como o que faria antes de gravar (`portfolio.ts`: abrir caso, já no ONE, repetida, ou não lida e por quê); o número CNJ conferido e os zeros devolvidos; cliente pelo CPF só sob um nome que bate (`import_names_match`, `namesMatch`); a companhia pelos nomes em juízo (`airlines.court_names`); gravado poucas linhas por chamada com o segundo fator e desfeito do mesmo jeito (só os casos que ninguém tocou); lote parado continua ou desfaz pelo histórico; o que a planilha diz de pessoas fica só enquanto o lote corre (7 dias, sweep `import-sweep`); `import_batches`, `import_rows`, `create_import_batch`, `add_import_rows`, `commit_import_batch`, `revert_import_batch`, `discard_import_batch`, `known_lawsuits`, `import_limits`; `import-view.tsx` (1.328 linhas), `lib/import/actions.ts`, `words.ts`, `limits.ts`, `names.ts`, `dates.ts`, `table.ts`, `who.ts`. Quem: sócio, advogado ou quem cuida dos prazos. Estado: pronto (nunca rodou com a exportação real de um sistema).
87. **Cada linha numa área do escritório** (0364: `withAreas`, `areaOfLawsuit` pelo tribunal e pela classe; as linhas que o ONE não leu vão à área escolhida; linha de área própria abre caso de área sem roteiro `open_brought_case`; sem área numa firma sem módulo é recusada `area_missing`; o passo da companhia só para as linhas do módulo). Estado: pronto.
88. **Os processos que o DJEN já mostra** (0208 `firm_djen_lawsuits`, 0287 `firm_djen_cases`; `djen-lawsuits-card.tsx`: primeiro o CPF de cada cliente que o ONE nomeou, depois a decisão onde uma pessoa a guarda, o trabalho do ONE, o que deixou e por quê, e a planilha do que o ONE não abre `lawsuitsToComplete`; palavras gerais para firma sem o módulo). Estado: pronto.
89. **O histórico das ações trazidas** (0286, 0287: a ação ainda em curso deve o histórico ao DJEN na hora, a encerrada espera um advogado pedir; `queue_proceeding_history`). Nota de domínio: ações e publicações. Estado: pronto.
90. **Os prazos em aberto do sistema anterior** (0354, 0355, 0360, 0380: `deadline_imports`, `deadline_import_rows`, `deadlines-import.tsx` na mesma página, nunca confirmados pelo ONE). Nota de domínio: prazos. Estado: pronto.
91. **Reconhecer sozinho as colunas do Astrea**: hoje uma pessoa confirma cada coluna; o reconhecimento automático espera o cabeçalho de uma exportação real do Astrea (só os nomes das colunas). Estado: esperando o dono.

### 1.M Pessoas (`/pessoas` e `/pessoas/[id]`)

92. **A lista de pessoas e o funil** (`firm_people`, 0133, 0148, 0330, 0362; quatro cartões do funil, cliente, lead, não qualificado e contato, cada um com a sua parte do total (`NumberCard` `ratio`, `RatioGauge`), sobre a lista que filtram; `people_funnel`; iniciais na cor do ponto do funil; CPF mostrado pelo meio; `people-view.tsx`, `lib/people/read.ts`, `people.ts`). Decisões 2026-11-10 (o que é lead e cliente), 2026-11-11 (canvas XUzAdGtGiHrdPZTJ48wQ3L) e 2026-11-12. Estado: pronto.
93. **O estado do cliente** (0318, 0330: ativo, inadimplente em coral, ex-cliente; `people_client_states`, `people_overdue_bills`, `client_state`; visões clientes-ativos, inadimplentes e ex-clientes; o "i" com o caso e o dia da conta vencida mais antiga, nunca o valor; "Ver no Financeiro" para quem lê os livros). Decisões 2026-12-02 e 2026-12-03, canvas 3DhNGFetpqWNgix3W8ceVK. Estado: pronto.
94. **Quem o escritório atende** (`people_facts`, `firm_people_numbers(org, area)`; oito `TallyTile`s gerais (situação, origem, faixa etária, áreas, resultado da ação, cidades, estados, profissões); com uma área própria o quarto é o tipo de caso; com a área do módulo voltam tipo de problema, companhias e agência; 0362, canvas 47ZzUHcf9s6CcBgUDCwYkb). Estado: pronto.
95. **Nova pessoa** (`components/people/new-person-panel.tsx`: a partir da identidade e do comprovante lidos pelo ONE, "Preencher à mão" como contingência; `firm_save_person`, um CPF que o escritório já tem responde como essa pessoa; entra como contato; "E agora?" oferece os passos dos módulos que o escritório tem (`personStep`, `components/people/module-people.tsx`) ou "Só cadastrar"; também no "Adicionar" do topo). Decisão 2026-11-11. Estado: pronto.
96. **A página da pessoa** (`firm_person`: os casos e as ações, os dados, os documentos, as conversas, os avisos; o estado do cliente; "Abrir um caso" com a pessoa, escondido para quem teve os dados apagados; o número do processo como o tribunal escreve; `pessoas/[id]/person-view.tsx`). Estado: pronto.
97. **A busca global** (`components/layout/search/global-search.tsx`, `use-global-search.ts`, `firm_people_search` 0133 e `listFirmCases`): pessoas primeiro, depois casos, depois conversas; por nome, CPF, telefone, número do caso ou do processo; fora das telas de configuração. Estado: pronto.
98. **Os dados de uma pessoa (LGPD)** (0133 `person_data_requests`, `person_data_export`, `erase_person`; por quem decide pelo escritório, com o segundo fator; apagar é recusado com o motivo enquanto há caso ou ação aberta; mantém o nome e o CPF; apaga o que a IA leu dos documentos e relatos). Estado: pronto.
99. **"Não quero receber marketing"** (`set_person_marketing`, `people.marketing_off_at`, `marketing_off_how`): tira a pessoa de todo segmento e nunca para os avisos do processo. Estado: pronto.
100. **Os segmentos na página de pessoas** (0134, 0362: `firm_segments`, `segment_count`, `save_marketing_segment`, `archive_marketing_segment`, `export_marketing_segment`, termo de marketing do sócio). Nota de domínio: marketing. Estado: pronto.

### 1.N O que mais toca o domínio

101. **"Adicionar" no topo** (`components/layout/add/`: "Nova pessoa" e o painel de novo caso, por grupo e pelo que a pessoa pode). Estado: pronto.
102. **A fila de decisões da IA** (`/aprovacoes`: o cartão da conferência de documento e o da ordem dos fatos; cada decisão também no seu lugar do caso). Nota de domínio: a fila é da IA; os cartões e as decisões são deste. Estado: pronto.
103. **Os campos semânticos** (`packages/fields`: validar e formatar CPF, CNPJ, telefone e CEP, `viaCep`; componentes `CpfField`, `CnpjField`, `CpfCnpjField`, `PhoneField`, `CepField`, `CurrencyField` em `components/product/fields`). Estado: pronto.
104. **A previsão ao lado do topo** (`ForecastSummary` de `forecast-card.tsx`, 0250, 0310, 0374; só nos casos do módulo). Nota de domínio: jurimetria e pax. Estado: pronto.
105. **Os cartões de outros domínios dentro do caso** (Processos, Peças, Protocolo, Publicações, Prazos, Audiências, Peças do processo, Resultado, Dinheiro do cliente, Honorários e custos, Viagem, Como vai a juízo, Reclamação, Tarefas, Reunião): o caso dá a moldura, a aba, o padrão de ação e a marca; o recurso é do outro domínio (item 25). Estado: pronto.

## 2. Regras e invariantes que a versão nova precisa manter

Cada uma vira um teste na versão nova (pgTAP com dois escritórios, teste puro ou jornada).

**Isolamento e acesso**

1. Todo registro do domínio tem `org_id`; uma sessão do escritório A lê e muda zero linhas do escritório B. As chaves compostas `(id, org_id)` ficam: um filho nunca aponta para o pai de outro escritório (hoje 61 chaves para `cases`, 20 para `people`, 13 para `files`).
2. Uma pessoa pertence a um escritório só; o cliente nunca tem conta e chega por um link com token.
3. O token do link é guardado só como SHA-256 (32 bytes aleatórios); link encerrado ou vencido não lê nem escreve nada; o token alcança só o seu caso e a sua pessoa, e só enquanto a pessoa ainda é parte do caso; os limites por link (dias, arquivos, dependentes, tentativas de CPF) ficam em configuração e são conferidos no banco. Na versão nova nada é concedido ao papel `anon`: o servidor resolve o token uma vez e abre a transação com o escopo do cliente.
4. A página do cliente leva só a marca do escritório e nunca o nome da plataforma; sem referrer, fora dos buscadores, sem rastreador; o robô de prévia de um mensageiro não recebe dado do caso e sua visita não conta como do cliente.
5. Visita de suporte não escreve nada e não exporta; o que abre o vigia é a sessão verificada, nunca um cookie.
6. Exportar ou apagar os dados de uma pessoa, aceitar ou recusar um documento com efeito de decisão, desfazer um lote de importação e as decisões do escritório pedem o segundo fator.

**Arquivos e documentos emitidos**

7. Os bytes nunca passam pela aplicação: reserva, envio direto ao armazenamento por URL assinada, medida pelo backend (hash, tipo pelos bytes, tamanho, páginas) e só então guardado ou rejeitado; download por URL assinada curta depois de a sessão ler a linha; nenhuma política de armazenamento dá acesso direto a uma sessão.
8. Devolver um arquivo é sempre o registro primeiro e os bytes depois; bytes sem registro são da manutenção; um registro nunca fica sem bytes.
9. Documento emitido: a mesma chave é a mesma versão, um renderizador por vez, revogado e nunca apagado, a verificação pública mostra o escritório, o tipo, a versão, as datas e o hash e nunca o título nem o conteúdo; a impressão digital do arquivo a conferir é calculada no navegador e não sai dele.

**Assinatura**

10. O envelope é reservado antes de qualquer chamada ao provedor (reservar e depois mandar); o envelope sem resposta vira incerto e nunca é reaberto sozinho; recusado ou vencido nunca vira assinado; versão nova do documento abre envelope novo; o arquivo assinado é guardado com o hash.
11. O token e a chave do provedor do escritório ficam só no cofre; o webhook nunca é a verdade, o estado é relido no provedor; D4Sign respeita o limite de chamadas por hora (espera, não falha) e exige um e-mail próprio por signatário.
12. O arquivo devolvido pelo gov.br precisa trazer assinatura de PDF; o menor de 16 ou 17 anos assina junto com quem o assiste.
13. O cliente assina primeiro: os papéis saem quando a identidade e o comprovante foram aceitos, e o resto do que se pede ao cliente espera a assinatura (onde o ONE manda os papéis).
14. A plataforma propõe procuração, nunca contrato de honorários; papel com dado faltando não sai e diz o que falta; um papel que uma pessoa cancelou fica cancelado.

**O que o ONE faz e o que a pessoa decide**

15. A IA sugere e registra; a regra decide (qualificação, prioridade, foro, o que cada caso pede, quem tem o caso); o escritório diz quanto o ONE decide sozinho (`autonomy_decisions`, `firm_autonomy`: `document_check`, `chronology`, `create_lawsuits`, `send_client_link`, `send_signature_papers`, `open_case_from_chat`, `open_case_from_djen`, `close_case`).
16. O trabalho do ONE nunca aparece como tarefa do escritório; o que o ONE gerou ou decidiu diz ao lado que ele pode errar; o que uma pessoa desfez nunca é refeito (ações removidas, peça descartada, papel cancelado, link encerrado, caso do DJEN desfeito).
17. Todo cadastro começa pelos documentos; digitar é a contingência; o dado lido entra só onde o cadastro está vazio e fica marcado como lido até alguém conferir; nada é mudado depois de um papel emitido para aquela pessoa.
18. A foto é medida e nunca recusada pela regra de qualidade; quem a mandou é avisado na hora.
19. O relato vem antes da peça; até três rodadas de perguntas; o que outro relato do caso já contou não é perguntado de novo; sócio ou advogado pode seguir sem as respostas.
20. Os essenciais seguram as ações; o dispensável é pedido uma vez e segue com "não tenho" ou depois dos dias da configuração; o caso lê a lista da versão do módulo com que foi aberto; o comprovante vale até três meses; conta em nome de outro vale com o documento do vínculo ou com a declaração de residência, "um ou outro".
21. Uma só regra diz quem tem o caso, em que passo e desde quando, e todas as telas a leem (topo, lista, estoque, quadro, início, página do cliente); uma contagem abre uma lista do tamanho que diz.
22. Nada vira tarefa da pessoa que o ONE pode fazer; abrir caso à mão continua como exceção; o primeiro caso chega pela conversa no WhatsApp.

**Gestão geral primeiro**

23. Nenhuma tela, filtro, contagem ou texto do núcleo mostra o que vem de um módulo como se fosse do Onejuri; o escritório sem o módulo não o vê nem um lugar vazio para ele; quem tem o módulo o vê só depois de escolher (`?modulo=`, filtro "Área", caso do módulo aberto). Caso de área não tem viagem, companhia, previsão nem reclamação à companhia; o trabalho de fundo de um módulo (a abertura pelo DJEN) roda só para quem tem o módulo. Um escritório começa sem módulo.
24. O caso guarda a versão do módulo e do roteiro em que foi aberto; versão retirada manda os casos para a última publicada.

**Cliente, avisos e dados pessoais**

25. Os avisos do processo saem sem pedir aceite a quem o processo avisa; param pelo link, pelo escritório (que registra como) ou com SAIR; "não quero marketing" nunca para os avisos.
26. O ONE manda o link só dentro das 24 horas, nunca um segundo link à pessoa que já teve um do caso e nunca a quem pediu para parar; encerra o link quando o caso tem o que precisa.
27. O aceite do cliente guarda o texto congelado da versão e como foi dado.
28. Exportar e apagar os dados de uma pessoa ficam registrados; apagar é recusado com o motivo enquanto há caso ou ação aberta e mantém o nome e o CPF; nenhum dado pessoal em log ou mensagem de erro.
29. A importação casa a ação pelo número CNJ e nunca abre a mesma duas vezes; o CPF só vale sob um nome que bate; desfazer remove só os casos que ninguém tocou e diz quantos ficaram; a planilha é lida no navegador e nunca enviada; o que ela diz de pessoas some quando o lote termina ou vence.
30. Fixtures só com pessoas inventadas, CPFs de manual (123.456.789-09, 529.982.247-25, 111.444.777-35) e números de processo de 2099.

**Tela**

31. Um erro nunca aparece como vazio: cada parte do caso e cada seção da página do cliente diz que não pôde ser lida, com "Tentar de novo", e a cabeça nunca diz "tudo feito" sobre uma seção que não foi lida (hoje quebrado: sete leituras do caso e a página do cliente, achados F5 e F6 de `ux-data-flow`).
32. Nada digitado se perde numa releitura; a tela nunca move a pessoa de aba sozinha; o salvo é dito no momento em que a escrita responde, no cartão onde a pessoa agiu.
33. Toda mutação e o seu evento de auditoria entram na mesma transação; a linha do tempo do caso só cresce.
34. Texto para pessoas em pt-BR simples, sem travessão, sem exclamação, sem emoji (`copy-rules.test.ts` continua).

## 3. Dados: das tabelas de hoje ao esquema novo

Esquemas da proposta: `core`, `cases`, `docs`, `lawsuits`, `filing`, `msg`, `work`, `mkt`, `fin`, `billing`, `site`, `ai`, `ref`, `ops`, `pax`, `analytics`; funções em `api`, `worker`, `private` e `live`.

| Tabela de hoje (migração) | O que vira | Esquema novo | Por quê |
|---|---|---|---|
| `cases` (0022 e 14 migrações, 54 colunas) | mantida só com o núcleo (seq, status, origem, resumo, responsável, módulo, versão do módulo, área, tipo, roteiro, parte contrária, lugar dos fatos, qualificação, encerramento, teste) | `cases.cases` | as 17 colunas do módulo (`incident`, `airline_iata`, `flight_date`, `cause`, `airline_stated_cause`, `suspension_*`, `weather_*`, `family_choice*`, `partnership_id`) saem; `module` sem valor padrão (hoje ainda 'direito-do-passageiro', 0068) |
| as 17 colunas do módulo em `cases` | linha de extensão por caso | `pax.cases` | nenhuma consulta do núcleo cita coluna de módulo (achado db-schema-9) |
| `people` (0022, 0063, 0133, 0183) | mantida, com o estado guardado do funil e do cliente | `core.people` (pessoas do escritório, usadas por casos, atendimento, marketing e financeiro) | `people_funnel` e `people_client_states` deixam de ser recalculados a cada leitura |
| `case_parties` (0022, 0025) | mantida (`claim_cents` fica: o Valor da Causa Pedido é por autor) | `cases.parties` | |
| `case_documents` (0022 e 12 migrações) | mantida como registro (tipo, fonte, estado, motivo, quality, taken, need, reused_from, envelope, check_run_id) | `docs.case_documents` | as colunas de fila (`processing`, `processing_claimed_at`, `processing_attempts`, `processing_error`) vão para `ops.jobs` |
| `case_events` (0022) | linha do tempo genérica | `ops.entity_events` (assunto 'case') | família de cinco linhas do tempo vira uma (db-schema-14) |
| `client_links` (0022, 0026) | link genérico por token, mais uma linha estreita com os contadores do link do cliente | `core.access_links` (tipo 'client') e `cases.client_link_state` | família de cinco tabelas de token vira uma; `last_opened_at` registrado à parte, fora da marca do caso (achado F7) |
| `client_consents` (0023) | mantida | `cases.client_consents` | texto congelado por versão |
| `signature_envelopes` (0023, 0253, 0254) | mantida como registro | `docs.signature_envelopes` | `claimed_at`, `attempts`, `retry_after`, `provider_cancel_pending` viram trabalhos em `ops.jobs` |
| `case_papers` (0054) | mantida | `docs.case_papers` | um papel por caso, pessoa e tipo |
| `files` (0018, 0070) | mantida | `docs.files` | |
| `issued_documents` (0018) | mantida | `docs.issued_documents` | a reivindicação curta (`claim_token`, `claim_expires_at`) pode ficar como cerca ou ir à fila |
| `file_copies`, `file_copy_removals` (0205) | saem | nenhum | cópia noturna fora do fornecedor (decisão do dono); a segunda é tabela que só existe como fila |
| `dossiers` (0029) | mantida pequena | `docs.dossiers` | |
| `case_statements` (0026, 0090, 0092, 0094) | mantida como os relatos do caso | `cases.accounts` | `work`, `work_claimed_at`, `work_attempts`, `work_after`, `work_error`, `asked_*` vão para `ops.jobs` |
| `case_interviews` (0095) | mantida | `cases.interviews` | lembretes e passos como trabalhos com hora |
| `case_interview_answers`, `free_justice_answers` (0125), `civil_court_answers` (0025), `case_document_answers` (0177) | uma tabela de respostas com tipo | `cases.answers` | quatro tabelas da mesma forma (db-schema-14), cada uma com a sua chave única preservada |
| `residence_declarations` (0123, 0294) | mantida | `cases.residence_declarations` | |
| `admin_complaints` (0026, 0180) | mantida | `pax.complaints` | canais (Anac Passageiro, consumidor.gov.br, Procon, companhia) são do módulo |
| `piece_fact_checks` (0182) | mantida | `lawsuits` ou o esquema das peças (domínio de peças) | a fila (`claims`, `claimed_at`, `attempts`, `work_after`) vai para `ops.jobs` |
| `person_data_requests` (0133) | mantida | `core.person_data_requests` | registro de exportação e apagamento |
| `import_batches`, `import_rows` (0032, 0287, 0364) | um par de lote e linha com tipo (carteira, DJEN, prazos, financeiro) | `ops.import_batches`, `ops.import_rows` | junta com `deadline_imports`/`deadline_import_rows` (0354) e `finance_imports` (0154) |
| `djen_case_reads` (0287) | fica o resultado (código, caso, lote); a fila vai para a tabela de trabalhos | `cases.djen_case_reads` mais `ops.jobs` | o escritório vê o que o ONE deixou e por quê |
| `case_advances` (0039, 0044) | sai | `ops.jobs` (tipo `case.advance`, chave o caso) e `cases.case_state` | `waiting` e `waiting_since` viram estado guardado; o "olhar de novo a cada 6 horas" (`checked_at`) sai |
| `case_tasks` (0274) | mantida | `cases.case_tasks` | trabalho fora do processo de um caso de área |
| `case_pauses` (0350) | mantida | `cases.case_pauses` | escrita pelo atendimento |
| `flight_segments` (0022) | junta com `tracked_legs` e `pax_trip_legs` | `pax.flight_legs` | mesma forma de trecho em três tabelas |
| `case_weather` (0025), `court_notes` (0025), `firm_claim_defaults` (0052) | do módulo | `pax.*` | |
| `minimum_wages` (0025), `court_units` (0179) | referência | `ref.*` | leitas pelas regras e pelas ações |
| `module_versions` (0212) | referência publicada pelo operador | `ref.module_versions` (ou `core`) | o caso lê por ela |
| `notice_stops` (0088) | mantida | `msg.notice_stops` (atendimento) | o caso lê |
| `notice_optins` (0038) | sai | nenhum | resíduo: nenhum escritor desde 0088 |
| `client_notices` (0038) | registro "o ONE escreveu para alguém" | `ops.outbound_notices` (atendimento) | família de 11 registros vira um |
| `case_type_filings` (0371) | do protocolo | `filing.*` | |
| `proceedings`, `proceeding_parties`, `proceeding_lawyers` (0022) | das ações | `lawsuits.*` | nasceram em 0022 com o caso |

**Estado guardado que este domínio é dono (seção 5.4 da revisão)**

- `cases.case_state` (uma linha por caso): `holder` (client, firm, one, platform, court, ended), `why` (código da razão, incluindo `wait:<código>`), `step` (passo do caminho), `step_since`, `stagnant_after` (o instante em que vira estagnado), `next_change_at` (o próximo instante em que muda só com o tempo), `flags` (documentos a conferir, cliente terminou, cronologia contestada, reclamação vencida, peça esperando, ação que andou, vara cível, agência), `lines` (as linhas do topo: o que o ONE faz, o que fará, o que trava e de quem é cada uma, com a seção do cartão; a mesma saída que hoje `caseNow` calcula na tela), `tab_marks`, `rule_version`, `computed_rev`. Escrita pela regra única em TypeScript (hoje `caseNow` mais `case_standing`, que sai), pelo comando da própria pessoa na mesma requisição e pelo trabalhador nas outras mudanças; o conferente da seção 4 recalcula o que está atrás da versão, e uma amostra completa por noite compara o guardado com o recalculado.
- `cases.needs` (opcional, recomendado): o que cada caso deve de documento por pessoa e tipo, essencial ou dispensável, e onde está (enviado, aceito, recusado, não tem, passou dos dias, pedido), escrito quando o caso abre, uma parte entra, um documento chega ou é decidido e o cliente diz que não tem. Tira `case_document_needs` (689 ms) e a releitura de `case_required_documents` de cada tela, do link e do estado.
- `core.people.funnel_stage`, `funnel_since`, `client_state`: escritos quando um caso, um fechamento, uma qualificação, uma conversa ou uma conta mudam.
- `ops.attention` (uma linha por coisa que espera uma pessoa), tipos deste domínio: documento a decidir; assinatura gov.br ou e-Notariado a confirmar; papel com dado faltando; link que o ONE não pôde mandar; ordem dos fatos a aprovar (onde o escritório guarda a decisão); cronologia contestada; relato sem respostas que um advogado pode liberar; caso não qualificado a liberar; cidade da conta diferente do cadastro; declaração de residência a dispensar; cliente que terminou e o escritório confere; documento parado há horas (`documents_stale`); o ONE esperando há dias (`one_waits_stale`); CPF de cliente que o ONE abriu do DJEN; lote de importação pela metade; caso encerrado pelo ONE a reconhecer; parte contrária faltando num caso de área. Cada uma com para quem é (função, pessoa) e o módulo.
- `ops.one_work_ledger`, tipos deste domínio: caso aberto (pela conversa, pelo DJEN, pelo sim do passageiro), link mandado, link encerrado, documento conferido, aceito ou recusado pelo ONE, dados lidos para o cadastro, ordem dos fatos feita e aprovada pelo ONE, perguntas do relato e da entrevista feitas, papéis emitidos e mandados para assinar, endereço de assinatura dito no chat, documentos copiados de quem volta, parte contrária lida, ação de área proposta, caso encerrado pelo ONE.
- `ops.case_marks`: um tópico por parte da tela, que é também a partição natural da leitura: `top` (estado e linhas), `cliente`, `documentos`, `acao`, `processo`, `dinheiro`, `historico`; o link do cliente lê o subconjunto dos tópicos que mostra. `ops.firm_marks`: `cases` (lista, estoque, quadro), `people`, `imports`. Declarados em `ops.mark_sources` para cada tabela deste domínio, com as colunas que não contam (reivindicações do trabalhador, `last_opened_at`, `checked_at`).
- Entradas por tipo em `core.access_links` (link do cliente) e `ops.entity_events` (linha do tempo do caso).

## 4. Trabalho de fundo

Hoje: varreduras em `apps/web/src/lib/jobs/registry.ts` rodadas pelo relógio do VPS a cada 5 minutos, `soon()` e `soonAi()` depois da resposta, e `sweepWhileUsed` no host do app. Na versão nova: uma tabela `ops.jobs` com chave única `(kind, key)` enquanto na fila, raias com concorrência própria (`send`, `ai-interactive`, `ai-background`, `ai-batch`, `browser`, `render`, `capture`, `maintenance`) e trabalho periódico como linhas de `ops.schedules`.

| Hoje (nome, cadência, o que reivindica) | Vira (tipo, raia, quem enfileira) |
|---|---|
| `case-documents` (a cada 5 min, também enquanto usado, IA; `claim_case_documents` sobre `case_documents.processing*`); `soonAi("case-document")` depois de cada envio | `doc.process` por documento: normalizar, medir, ler o EXIF, conferir pela IA; raia `ai-interactive` quando o cliente ou a pessoa espera na tela, senão `ai-background`; enfileirado pelo comando que termina o envio (link, escritório, WhatsApp), na mesma transação |
| `case-statements` (a cada 5 min, IA; transcrição, cronologia e `askAccountQuestions`); `soonAi("case-statement")` | `account.transcribe` e `account.order` (raia `ai-background`, a segunda enfileirada pelo fim da primeira); `account.ask` (raia `send`) quando a ordem diz o que falta; enfileirados pelo envio do relato, pelo complemento e pela resposta do cliente |
| `case-interviews` (a cada 5 min; próxima pergunta, lembrete, modelo fora das 24 horas); `soon("case-interview")` | `interview.step` por entrevista com `run_at` no próximo lembrete (instante guardado na linha); raia `send`; enfileirado pela resposta e pela assinatura |
| `case-advance` (a cada 5 min, também enquanto usado; `advance_case_steps`, até 10 por rodada; casos estacionados relidos a cada 6 horas); `soon("case-advance")`; gatilho `case_row_wakes_advance` em 10 tabelas; `lookAtCaseNow` | `case.advance` com chave o caso (uma raia curta própria, `case`, sem IA e com concorrência alta, porque muitas vezes uma pessoa espera o passo seguinte); enfileirado pelo comando que muda um fato do caso (no lugar do gatilho) e pelo `next_change_at` do estado; recalcula e grava `case_state`, abre e fecha linhas de `ops.attention` e enfileira o passo seguinte (peça, pacote, papéis, link); o "olhar agora" do caso aberto deixa de existir, porque o trabalho começa em menos de um segundo |
| (novo) | `case.state` com chave o caso: recalcular o estado depois de uma mudança feita fora do caso (publicação, audiência, conta, conversa); enfileirado pelos comandos desses domínios via o `index.ts` deste |
| `appeal-papers` (a cada 15 min); `soon("appeal-papers")` | `papers.issue` (raia `render`), enfileirado pela resposta de justiça gratuita no recurso e pelo avanço |
| emissão de papéis dentro do avanço; `soon("signature-open")`, `soon("signatures.open")` | `papers.issue` (render) e `signature.open` (raia `send`, com `run_at` no `retry_after` do D4Sign) |
| `signatures` (a cada 10 min, também enquanto usado: abrir os reservados, consultar os pendentes, mandar os cancelamentos) | `signature.open`, `signature.cancel` (raia `send`, enfileirados pelo comando); `signature.poll` com hora (ZapSign a cada 6 horas, D4Sign uma vez por dia); `signature.sync` enfileirado pelo webhook |
| `signature-links` (atendimento, a cada 5 min); `soon("signature-links")` | `signature.tell` (raia `send`), enfileirado quando o envelope fica pronto para assinar no gov.br |
| `document-reuse` (a cada 5 min, também enquanto usado; `document_reuses_due`) | `doc.reuse` (raia `maintenance`), enfileirado quando o caso abre ou uma parte entra |
| `piece-facts` (a cada 5 min, IA) | `piece_facts.write` (IA) e `piece_facts.tell` com lembrete por hora; domínio de peças, com a resposta do cliente pelo link deste |
| `files-upkeep` (de hora em hora, minuto 20) | linha de `ops.schedules` `files.upkeep` (raia `maintenance`), ou `run_at` na própria reserva vencida |
| `files-copy` (a cada 30 min; segundo balde) | sai; no lugar, `files.sync` noturno fora do fornecedor (decisão do dono) |
| `import-sweep` (todo dia 05:10; `expire_import_batches`) | `run_at` por lote no vencimento (`keep_days`), ou uma linha diária de `ops.schedules` |
| `djen-cases` (a cada 15 min; `prepare_djen_case_reads`, `claim_djen_case_reads`); `soon("djen-cases")` | `djen.case_read` por número (raia `capture`), enfileirado pela captura de uma publicação com número novo e por `ask_djen_cases`; só para escritório com o módulo |
| `chat-data-checks`, `chat-questions` (atendimento, a cada 5 min) | do atendimento; o caso enfileira `chat.ask` quando um dado, o titular da conta ou o trecho passam a ser devidos |
| `client-notices` (a cada 10 min) e `reserve_client_notices` por escritório a cada batida (20.706 chamadas, 2.580 s para 1 aviso) | do atendimento; o caso enfileira `notice.consider` com a chave do caso quando um fato que pode avisar muda (documento recusado, relato recebido, ação protocolada) |
| a página do cliente que se relê inteira a cada 10 s por 5 min, gravando `last_opened_at` em cada leitura | sai; a página pergunta um número (a versão do link) por tempo limitado e relê só a seção que mudou; a abertura é registrada à parte e não mexe na marca do caso |
| `sweepWhileUsed` na página do cliente e em `/assinar` | sai: não há executor no host do app |
| conferente (novo) | `case.reconcile` de hora em hora por escritório: recalcula o estado dos casos com `computed_rev` atrás da marca e confere `ops.attention` contra um predicado por tipo; a conta do que corrigiu vai ao operador |

## 5. Telas

Regras comuns na versão nova: componentes de servidor por padrão; a moldura e um esqueleto por parte nos primeiros bytes; cada parte numa fronteira própria de carregamento e de erro, que diz "Não foi possível ler" com "Tentar de novo" no próprio lugar; uma leitura por parte da tela, na mesma transação da requisição; tabelas de referência (tribunais, sistemas, companhias, atos, zonas, a equipe do escritório) em cache no processo com etiqueta; escritas pelo `action(schema, handler)` que responde com as marcas que mexeu; a ilha viva lê as marcas e relê só a parte cujo tópico subiu, no máximo uma vez a cada 2 s.

**`/casos/[id]` (o caso)**

- Primeiros bytes: cabeçalho (etiqueta, cliente, estágio, "Mudar etapa"), a barra das seis abas com as suas marcas e o esqueleto de cada cartão.
- Parte "topo": `api.case_top(case)` lê a linha do caso, `cases.case_state` (com as linhas já calculadas) e as marcas das abas. Uma leitura, índice pela chave.
- Parte "aba aberta": uma leitura por aba, só quando a aba é aberta pela primeira vez: `api.case_tab_cliente(case)` (pessoas e partes, link e aceites, relatos, entrevista, avisos do caso, reunião; a área ou, pelo contrato do módulo, a viagem), `case_tab_documentos` (documentos com qualidade, sugestão da IA e o que falta de cada pessoa por `cases.needs`, residência, assinaturas, dossiê), `case_tab_acao`, `case_tab_processo`, `case_tab_dinheiro` (compostas pelas consultas que os domínios de ações, peças, protocolo, prazos, audiências e financeiro expõem no seu `index.ts`), `case_tab_historico` (resumo e a linha do tempo paginada por `ops.entity_events`).
- Partes com fronteira própria e sem bloquear: a previsão do módulo (pax), o curso de cada ação no tribunal, o que o ONE fez há pouco.
- Hoje: 107 a 127 viagens ao banco em 13 a 15 saltos, 30 resultados que apagam a tela se um falhar, as seis abas lidas e montadas sempre; a página com 758 kB no total. Orçamento novo: 2 leituras para a primeira pintura (topo e aba), a casca mais 120 kB.
- Ilhas de cliente: a barra das abas (escreve `?aba=` sem navegar), o executor de ação (o contrato de `useCaseAction` vira `useAction`), cada formulário e painel lateral carregado na primeira abertura (editar pessoa, enviar documento, decidir documento, pedir assinatura, confirmar assinatura gov.br, gravar áudio do relato, responder pela entrevista, complementar o relato, conferir com os documentos, mudar etapa, parte contrária), o aviso do ONE trabalhando, a ilha viva.
- Vivo: `ops.case_marks` por tópico (topo e uma por aba); o tempo que muda sozinho por `next_change_at` com um relógio no cliente; o texto em digitação vive fora da árvore de dados.

**`/casos` (a lista)**

- Parte "números": os quatro `NumberCard`s e as contagens das visões num `group by` sobre `cases.case_state` filtrado (área, tipo, módulo escolhido).
- Parte "lista": página por índice sobre `case_state` e `cases`, com filtros, visão e ordem no endereço e a busca no corpo; colunas gerais, e as do módulo só com `?modulo=`; renderizada no servidor (a grade do MUI X fica só no console do operador).
- Hoje: 14 a 15 viagens, `firm_cases` com 709 ms e `firm_case_stock` com 1.222 ms, as companhias lidas para todo escritório. Orçamento: 1 transação, a casca mais 30 a 60 kB.
- Ilhas: barra de filtros e busca (GET abortável, nunca ação de servidor), exportar (lê as linhas por GET e monta XLSX ou PDF no navegador), "Abrir um caso" (painel carregado sob demanda, com a leitura dos documentos e as áreas).
- Vivo: marca `cases` do escritório, só relê quando sobe.

**`/casos/importar`**

- Partes: histórico de lotes (uma leitura), o cartão "Processos que o DJEN já mostra" (uma leitura: ações das publicações sem caso, casos que o ONE abriu, clientes sem CPF, o que deixou e por quê), o cartão dos prazos do sistema anterior (domínio de prazos).
- Ilhas: o leitor da planilha (xlsx, csv, mapeamento, prévia) carregado só quando um arquivo é escolhido; o progresso da gravação em lotes de linhas; "Salvar CPF" por cliente.
- Vivo: marca `imports` enquanto um lote corre ou o ONE abre casos.

**`/pessoas` e `/pessoas/[id]`**

- `/pessoas`: parte "funil" (quatro cartões a partir de `people.funnel_stage` guardado), parte "lista" (página por índice, visões do funil e do estado do cliente), parte "Quem o escritório atende" (oito blocos por área, lidos à parte e com fronteira própria), parte "segmentos" (marketing).
- `/pessoas/[id]`: uma leitura `api.person_page(person)` (dados, casos e ações, documentos, conversas, avisos, estado do cliente com a conta vencida mais antiga).
- Ilhas: busca, menu das visões, "Nova pessoa" (painel com leitura de documento), "Abrir um caso", exportar e apagar com segundo fator, "Não quero receber marketing".
- Vivo: marca `people`, sem relógio.

**`/c/[token]` e `/c/[token]/assinar` (a página do cliente)**

- Uma leitura `api.link_view(token)`: o servidor resolve o token uma vez e devolve todas as seções da página, cada uma com o seu `ok` (assinar, documentos com o que falta, dados, viagem pelo contrato do módulo, relato, entrevista, respostas, processo, dinheiro e recibos pelo financeiro, avisos, marketing, "Já feito") e a marca do escritório com o endereço assinado do logo. `/assinar` lê só as assinaturas.
- Hoje: 19 viagens, o token resolvido 15 vezes, 3 s de limite do `anon`, 469 kB e o catálogo de mensagens inteiro em cada documento. Orçamento: 1 leitura, 150 kB, só as mensagens do espaço `client`, sem MUI (Tailwind e os tokens sobre primitivas sem estilo), a marca do escritório.
- Ilhas: envio por passo (URL assinada direto ao armazenamento e a medida da foto dita na hora), os passos de assinatura (provedor, gov.br, menor assistido), o gravador do relato, os formulários curtos das respostas, parar e voltar os avisos.
- Vivo: depois de um envio ou de uma assinatura, pergunta a versão do link a cada 10 s por até 5 minutos e relê só a seção que mudou; nenhuma escrita na leitura.

**`/verificar` e `/verificar/[code]`**

- Casca estática; uma leitura `api.verify_document(code)`; a ilha calcula a impressão digital do arquivo no navegador. Sem rastreador, sem referrer, fora dos buscadores.

**Painéis e pedaços em telas de outros domínios**

- "Abrir um caso" e "Nova pessoa" (ilhas carregadas sob demanda; leitura do documento pela raia `ai-interactive`).
- Busca global (GET abortável que lê pessoas, casos e conversas numa transação).
- O cartão de conferência de documento em `/aprovacoes` (leitura da IA) e o andamento dos casos no início e no quadro (leem `case_state`).

## 6. O que se reaproveita

**Vai como está (puro, testado, sem banco nem tela)**

- `packages/documents`: `detect.ts`, `measure.ts`, `codes.ts`, `code-generator.ts`, `issue.ts`, `stamp.ts`, `files.ts` (`takeBackFile`), `types.ts`, `fake.ts`, `normalize.ts` (com o banco de medidas), `quality.ts` com `quality.fixtures.ts` e o script da tabela, `taken.ts`, `pdf-signature.ts`, `cms.ts`, `text-pdf.ts`, `table-pdf.ts`, `pdf-text.ts` e os seus testes. (`letterhead.ts`, `office.ts`, `brand.ts`, `logo.ts`, `post-image.ts`, `resume.ts` são de outros domínios.)
- `packages/signatures` inteiro: a interface, o simulador, `zapsign.ts`, `d4sign.ts` e o teste de contrato.
- `packages/identity` inteiro: a consulta de CPF, o provedor Serpro, o simulador e o contrato.
- `packages/fields`: validadores, formatadores e `viaCep` (os componentes de campo são refeitos sobre as primitivas novas).
- `packages/rules` usados aqui: `qualification.ts`, `specificities.ts`, `person.ts`, `interview.ts`, `stock.ts`, `cnj.ts`, `courts.ts`, `areas.ts`, `area-triage.ts`, `referral.ts`.
- Os leitores da planilha em `lib/import` (`xlsx.ts`, `csv.ts`, `mapping.ts`, `portfolio.ts`, `names.ts`, `dates.ts`, `table.ts`, `words.ts`, `limits.ts`) e `djen-cases.ts` (`addressedTo`), `djen-lawsuits.ts`: puros e rodam no navegador.
- `lib/documents/verification.ts`.
- Os testes puros desses arquivos (vitest em node).

**Vai com mudanças**

- A regra do estado do caso: `lib/cases/now.ts` (`caseNow`), `journey.ts`, `standing.ts`, `advance.ts` (`WAIT_PLACE`, as palavras das esperas), `client-standing.ts`, `card-state.ts`, `case-tabs.ts` (`tabMarks`, `openingTab`), `sections.ts`, `document-rows.ts`, `client-documents.ts` passam a ser uma regra só em `packages/rules` (ou no `work/` do domínio), com entrada tipada `CaseFacts` lida por uma função de banco e saída gravada em `case_state`. O teste que comparava TypeScript e SQL vira o conferente.
- As palavras e regras puras do caso: `cases.ts`, `list.ts`, `export.ts`, `chronology.ts`, `statements.ts`, `account.ts`, `interview.ts`, `residence.ts`, `free-justice.ts`, `document-check.ts`, `document-quality.ts`, `document-prefill.ts`, `read-fields.ts`, `evidence-moments.ts`, `dossier.ts` (`buildDossier`), `link-subject.ts`, `proceeding-kind.ts`, `area-of.ts`, `area-choices.ts`, `qualification.ts`, `one-at-work.ts`, `lib/people/people.ts`: carregados para `src/domains/casos/` (e `pessoas/`), sem o import de módulo que hoje entra no núcleo (`isCaseKindOf`, os fatos de voo); o módulo entra pelo contrato tipado.
- O contrato de `case-action.tsx` (as palavras na resposta, "Feito" no botão, a nota no cartão, o toast só fora de vista, o foco devolvido, nada sob um campo em digitação) vira o `useAction` geral; o mecanismo de releitura (`settle`, `land`, `OWN_DRAWING_MS`, trava de até 20 s) sai.
- As decisões de autonomia e as tarefas de IA deste domínio (`caso.documento.conferencia`, `caso.documento.leitura`, `caso.relato.transcricao`, `caso.relato.cronologia`) vão como dados para o domínio da IA, com uma leitura por documento (classificação, conferência e campos numa chamada só, achado ai-layer-4).

**É refeito**

- `casos/[id]/load-case.ts` (1.130 linhas, 107 a 127 viagens) vira `case_top` e uma leitura por aba.
- `case-view.tsx` e os cartões deste domínio (pessoas, área, relato, entrevista, link, avisos, documentos, residência, assinaturas, dossiê, resumo, linha do tempo, topo, abas, aviso do ONE): de MUI cliente para servidor com ilhas, sobre os componentes do projeto.
- `cases-view.tsx` (grade do MUI X) vira tabela renderizada no servidor; `new-case-dialog.tsx`, `import-view.tsx` (a tela; os leitores ficam), `people-view.tsx`, `person-view.tsx`, `new-person-panel.tsx`, `global-search.tsx`.
- A página do cliente inteira (`app/c/[token]/*`, cerca de 5.100 linhas próprias e 16.464 com o que importa, pela auditoria de front-end; `client-folder.tsx` com 1.644): sem MUI, dentro de 150 kB, uma leitura.
- `lib/cases/client-link.ts` e `client-brand.ts` (15 leituras por token) viram `link_view`; `client-link-actions.ts` (1.102 linhas, 35 ações) vira cerca de 13 comandos.
- Os `*-actions.ts` viram `commands.ts` pelo `action()`; os `*-work.ts` e `lib/cases/jobs.ts` viram manipuladores em `work/` da tabela de trabalhos.
- No banco, as cerca de 400 funções que hoje servem este domínio (contagem aproximada pelos nomes, entre elas 121 `case_*`, 61 `client_link_*` e 44 `advance_*`) viram por volta de 25 leituras, 70 comandos e 25 funções do trabalhador, como arquivos que se reaplicam, mais as políticas geradas.
- O pgTAP (hoje arquivado por migração) vira arquivos por domínio com a fixture comum de dois escritórios; as jornadas de ida e volta deste domínio (`client-link`, `residence`, `free-justice`, `appeal-free-justice`, `document-quality`, `document-data`, `advance`, `standing`, `import`, `djen-cases`) são reescritas contra a API nova.

**Sai como resíduo**

- `case_pulse` (12 definições, hash de linhas inteiras de 58 relações) e a parte de casos de `firm_pulse`; `useLiveRead` como está (as cadências ficam como ideia); `lookAtCaseNow`; `sweepWhileUsed` nas páginas por token.
- `case_standing` como cópia em SQL da regra (o conferente reroda a regra em TypeScript).
- A releitura inteira da página do cliente a cada 10 s e a escrita de `last_opened_at` em cada leitura.
- Os gatilhos `case_row_wakes_advance` (o comando enfileira), o estacionamento de 6 horas de `case_advances`, a tabela `case_advances`.
- `cases.module` com valor padrão, as 17 colunas do módulo em `cases`, `firm_case_journey` (0082, já trocado pelo estoque), a leitura das companhias na lista geral.
- `notice_optins`; o segundo balde e `file_copies`, `file_copy_removals` (com o sim do dono); o espelho Drizzle; a camada branca sobre a área logada; os 231 gatilhos da cerca de suporte nas tabelas deste domínio.

## 7. Em aberto neste domínio

Nenhum canvas deste domínio espera um sim hoje (os de Pessoas, casos por área, casos de área, biblioteca por área e estado do cliente foram aprovados e construídos). O que está aberto, para reescrever na versão nova:

| Item | Onde está | O que falta |
|---|---|---|
| Contrato do Serpro para a consulta de CPF | `packages/identity`, `begin_cpf_check` (0022) | o contrato e as chaves (`SERPRO_CONSUMER_KEY`, `SERPRO_CONSUMER_SECRET`); a primeira chamada real |
| ZapSign e D4Sign contra o fornecedor real | `packages/signatures` (README, lista do sandbox), 0253, 0254 | uma conta de sandbox; conferir a forma de `createlist` e `/list` com vários signatários, a ordem dos signatários, a resposta no limite de chamadas, a codificação do webhook, o que o signatário recebe com `skip_email`, o menor assistido no D4Sign |
| Os textos que o cliente aceita no link | `consent_terms` com slug `cliente-*`, `client_link_terms` (0023) | os textos legais e o curador do conteúdo; nenhuma migração os semeia |
| Reconhecer sozinho as colunas do Astrea | `lib/import/mapping.ts`, 0032 | o cabeçalho de uma exportação real (só os nomes das colunas); sem piloto, a confirmação manual continua |
| Limites de qualidade da foto calibrados | `packages/documents/src/quality.ts`, setting `document_quality` | fotos reais de clientes (a medida fica guardada ao lado de cada documento para isso) |
| Foto HEIC no `sharp` do ambiente do trabalhador | `normalize.ts`, `measure` | conferir o `sharp` com libheif no servidor do trabalhador; sem decodificador o documento fica como não normalizado e espera uma pessoa |
| Aviso no WhatsApp de documento do vínculo recusado | 0294 ("Left out") | `notice_candidates` não lista `residence_link`; o link já mostra a recusa com o motivo; no chat o titular continua perguntado como antes |
| Reclamação prévia perguntada pelo perfil da unidade, não pelo módulo | 0180, `court_units.prior_complaint` | um caso de área de consumo numa unidade que pede reclamação seria perguntado também (decisão na seção 9) |
| Erros mostrados como vazios | `load-case.ts:531, 560, 680-682, 699`; `client-link.ts:330-361` (achados F5 e F6) | a versão nova diz a falha por parte e por seção |
| A abertura do link mexe na marca do caso | `client_link_open` (0283:823), `case_pulse` (0352:442) (achado F7) | registrar a abertura à parte, fora das marcas |
| A lista geral lê as companhias e `cases.module` com valor padrão | `casos/load-cases.ts`, 0068:213 | some com `pax.cases` e o contrato do módulo |
| Empurrar a mudança pelo banco em vez de perguntar a marca | 0298 ("Not done, the owner's to choose") | decisão do dono (seção 9) |
| Se o aviso "O ONE está fazendo" segura a tela | `case-at-work.tsx`, 0298 | decisão do dono (seção 9) |
| O aviso de 72 horas como bloqueio antes da produção | `CLAUDE.md` (decisão de 2026-11-05: "a ser decidido"); 0147 já segura as ações do caso não qualificado até um advogado liberar e não abre caso no sim ao alerta | confirmar 0147 como a regra de produção (seção 9) |
| Contagem de passageiros de agência em `/settings/dados` para escritório sem o módulo | desvio dito ao dono em 2026-12-05 (`one-module-only-when-chosen`) | é das configurações; a versão nova não conta nada do módulo sem ele |
| Uma exportação real de um sistema de gestão pela importação | HISTORICO, "Not run yet" | uma planilha real de um escritório (sem dados pessoais em fixture) |
| O que a defesa ataca primeiro | `docs/PRODUCT.md` seção 11: procuração com assinatura ICP-Brasil ou por escritura quando o juiz pedir, conferência mais funda do comprovante de endereço, prova de embarque por pessoa, uma medida de que o advogado leu (tempo entre a prévia e a aprovação) | não construído; é recurso novo, entra depois de o Onejuri estar no ar |
| O piloto e os dados do piloto | `one-pilot-plan-2026-11.md` | não há piloto (decisão de 2026-12-08); os testes do caso 19 e do escritório de teste não migram; o escritório de teste e o tribunal de teste continuam como recurso |

## 8. Estimativa

Dias de trabalho de um desenvolvedor com Claude para refazer este domínio com paridade na arquitetura nova, verificação incluída:

| Parte | Baixo | Alto |
|---|---:|---:|
| Esquema do domínio, políticas, comandos e leituras, pgTAP com dois escritórios | 4 | 6 |
| A regra única do estado do caso em TypeScript, o carregador de fatos, a gravação de `case_state`, `cases.needs`, as linhas de `ops.attention`, as marcas e o conferente | 5 | 8 |
| A tela do caso: moldura, topo, abas, padrão de ação, aviso do ONE trabalhando, ilha viva, resumo, linha do tempo, mudar etapa | 3 | 5 |
| Os cartões deste domínio: pessoas, área, relato e entrevista, link, avisos, documentos e residência, assinaturas, dossiê | 5 | 8 |
| A lista de casos, números, visões, exportação e "Abrir um caso" | 3 | 4 |
| Importação da carteira e abertura pelo DJEN | 2 | 4 |
| Pessoas, nova pessoa, página da pessoa, busca global, LGPD | 2 | 4 |
| A página do cliente e `/assinar`, sem MUI e dentro de 150 kB | 5 | 8 |
| Arquivos e documentos: reserva, medida, normalização, qualidade, EXIF, conferência e leitura pela IA, reaproveitamento, manutenção | 2 | 4 |
| Assinatura: envelopes, ZapSign, D4Sign, gov.br, e-Notariado, menor assistido, papéis no timbrado, webhooks | 2 | 3 |
| Documentos emitidos, `/verificar` e dossiê | 1 | 2 |
| Jornadas e caminhadas com sessão, no celular e no computador, e o que elas acharem | 3 | 4 |
| **Total** | **37** | **60** |

Pelo método da revisão (autoria em 60% da parte deste domínio no primeiro build, mais meio dia por página e um quarto de dia por jornada) o número seria perto de 18 a 22 dias; trato esse número como piso, como a própria revisão trata o seu número de reconstrução.

Premissas:

- Um desenvolvedor com Claude; sessões em paralelo contam como os dias dessa pessoa.
- A fundação existe antes: sessão verificada localmente e uma transação por requisição, o módulo `db` com tipos gerados, o gerador de políticas, `ops.mark_sources` e as marcas, `ops.jobs` com o trabalhador e as raias, `ops.attention` e o registro do que o ONE fez, `ops.entity_events`, `core.access_links`, o `action(schema, handler)` e o `useAction`, os cerca de 35 componentes do projeto, os três layouts raiz, o catálogo de mensagens por domínio, o envio assinado ao armazenamento e o evento de auditoria.
- As regras puras e os adaptadores vão como estão; as instruções de IA vão como dados pelo domínio da IA.
- Fora da conta: os cartões e recursos de outros domínios (ações, peças, protocolo, prazos, audiências, financeiro, módulo de passageiros) além do seu lugar na moldura do caso e das suas seções na página do cliente; a conferência com fornecedores reais (esperam contas); o tempo de o dono aprovar um canvas.
- Nenhum dado migra (decisão de 2026-12-08), então não há transformação nem ensaio de dados.
- O maior risco de prazo é a regra do estado do caso: hoje são 1.611 linhas em TypeScript mais 29,8 kB de SQL que precisam virar uma só regra gravada; ela deve ser a primeira coisa construída, porque a lista, o início, o quadro, o topo do caso e a página do cliente dependem dela.

Dependências de outros domínios: a fundação da plataforma (acima); escritório e equipe (organizações, vínculos, papéis e funções, segundo fator, áreas e roteiros, marca e timbrado, autonomia, quem assina, módulos contratados e versões); IA (`runAiTask`, versões das instruções, fila de aprovações); atendimento (conversas, saída de mensagens, envio dos avisos, perguntas no chat, caso aberto pela conversa); ações e publicações (processos, curso, DJEN e histórico); peças e biblioteca (modelos de procuração, contrato e declarações, peças); protocolo (pacote e o que o segura); prazos e audiências; financeiro (contas para o estado do cliente, dinheiro e recibos no link); módulo de passageiros (viagem, regras, reclamação, previsão, qualificação, perguntas da entrevista, agência); marketing (segmentos, metas de fechamento, cartões do funil); console do operador (versões de módulo, unidades dos tribunais, textos de aceite).

## 9. Decisões que só o dono pode tomar

1. **Como a tela fica em dia: perguntar a marca ou receber a mudança.** Recomendo perguntar a linha de versão (20 s parado, 2 s logo depois de um ato ou enquanto o ONE trabalha, nada com a aba escondida) na estreia, e só passar a empurrar pelo Realtime se uma medida pedir; o que viaja nunca é dado do cliente.
2. **Se o aviso "O ONE está fazendo" segura a tela.** Recomendo que não segure: o topo diz o que o ONE faz, com o andamento, e as ações que não mexem na mesma coisa continuam livres.
3. **A redação da regra 6** ("o trabalho que uma pessoa espera nunca passa pela fila"): na versão nova ele passa pela fila, que começa em menos de um segundo, numa raia de IA interativa por escritório. Recomendo aceitar a nova redação.
4. **A redação da regra 5** ("funções que recebem o escritório"): os comandos de uma sessão não recebem o escritório, que vem da sessão verificada (uma pessoa, um escritório, garantido pelo banco); trabalhador e operador continuam recebendo. Recomendo aceitar.
5. **O segundo balde de arquivos dentro do mesmo projeto.** Recomendo trocar por uma cópia noturna num balde compatível com S3 em outro fornecedor (nunca Cloudflare), onde um apagamento também chega; a escolha do fornecedor é do dono.
6. **O aviso de 72 horas antes da produção.** O `CLAUDE.md` ainda diz "a ser decidido" (bloquear a abertura ou esperar um advogado liberar); a 0147 já faz as duas coisas: no sim ao alerta, problema que não qualifica não abre caso, e num caso aberto as ações esperam um sócio ou advogado seguir com motivo. Recomendo confirmar a 0147 como a regra de produção.
7. **A reclamação prévia num caso de área.** Hoje é pedida pelo perfil da unidade, qualquer que seja o caso. Recomendo que fique regra do módulo de passageiros e que o roteiro de uma área diga, se quiser, o seu próprio passo anterior.
8. **O visual novo da página do cliente e da tela do caso.** A arquitetura nova troca MUI por Tailwind e os tokens; a paleta, o logo e a tipografia continuam os provisórios. Recomendo um canvas da página do cliente no celular, com a marca do escritório, e um da moldura do caso, aprovados antes de construir.
9. **A importação sem o cabeçalho do Astrea.** Sem piloto, recomendo manter a confirmação manual das colunas e guardar como dado os cabeçalhos reconhecidos quando o primeiro escritório mandar uma exportação.
