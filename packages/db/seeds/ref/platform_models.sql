-- The platform's models (parity IA-054; docs/PLANO.md F5), from the old platform's rows of 2026-12-08
-- (C:\AppsProjects\_sementes-one-2026-12-08), each "Versão provisória" until the curator reviews it (D23): general
-- first (the general power of attorney and the two declarations); the passenger module's petitions, its power of
-- attorney and the models of its nine pieces of the process carry its key. Inserted once, by id: never over what the
-- operator changed since. Named to come after modules.sql and piece_kinds.sql (seeds apply by path).
insert into ref.models (id, name, document, proceeding_kind, piece_kind, module_key, body, instructions, provisional,
                        is_default, position) values
  ($q$06dafabe-9367-4e47-9c68-6506dd2cd474$q$::uuid, $q$Declaração de hipossuficiência econômica$q$, $q$declaracao_hipossuficiencia$q$, null, null, null, $q$DECLARAÇÃO DE HIPOSSUFICIÊNCIA ECONÔMICA

Eu, [[NOME]], com CPF nº [[CPF]], residente no endereço [[ENDERECO]], CEP [[CEP]], declaro, para os fins dos arts. 98 e 99 da Lei nº 13.105, de 16 de março de 2015 (Código de Processo Civil), que não tenho condições de pagar as custas e as despesas do processo nem os honorários de advogado sem prejuízo do meu sustento e do sustento da minha família.

Por isso, peço a gratuidade da justiça para: [[GRATUIDADE_PARA]].

Faço esta declaração sob as penas da lei, nos termos da Lei nº 7.115, de 29 de agosto de 1983, ciente de que a declaração comprovadamente falsa me sujeita às sanções civis, administrativas e criminais previstas na legislação aplicável (art. 3º), e de que quem pede a gratuidade de má-fé pode ter de pagar, como multa, até dez vezes o valor das despesas processuais (art. 100, parágrafo único, da Lei nº 13.105).

[[LOCAL_DATA]]

[[NOME]]$q$, null, true, true, 10),
  ($q$28920bda-9d38-46cc-94c0-9fd2479ec68b$q$::uuid, $q$Declaração de residência$q$, $q$declaracao_residencia$q$, null, null, null, $q$DECLARAÇÃO DE RESIDÊNCIA

Eu, [[NOME]], com CPF nº [[CPF]], declaro, para fins de prova de residência, que moro no endereço [[ENDERECO]], CEP [[CEP]].

O comprovante de endereço que apresento está em nome de [[TITULAR]], que é [[RELACAO]].

Faço esta declaração sob as penas da lei, nos termos da Lei nº 7.115, de 29 de agosto de 1983, ciente de que a declaração comprovadamente falsa me sujeita às sanções civis, administrativas e criminais previstas na legislação aplicável (art. 3º).

[[LOCAL_DATA]]

[[NOME]]$q$, null, true, true, 20),
  ($q$a0000000-0000-4000-8000-000000000370$q$::uuid, $q$Procuração geral$q$, $q$procuracao$q$, null, null, null, $q$PROCURAÇÃO

OUTORGANTE: [[OUTORGANTE]].

OUTORGADOS: [[OUTORGADOS]], do escritório [[ESCRITORIO]].

PODERES: pelo presente instrumento particular, a parte outorgante nomeia e constitui seus procuradores os advogados acima, a quem confere os poderes da cláusula ad judicia et extra para o foro em geral, em qualquer juízo, instância ou tribunal, para propor as ações competentes e defender seus interesses nas que lhe forem propostas, seguindo umas e outras até decisão final, usando os recursos legais e acompanhando-os, em especial para propor e acompanhar a ação relativa a [[OBJETO]], em face de [[RE]].

Confere ainda os poderes especiais para receber citação, confessar, reconhecer a procedência do pedido, transigir, desistir, renunciar ao direito sobre o qual se funda a ação, receber valores e dar quitação, levantar alvarás, firmar compromisso e assinar declaração de hipossuficiência econômica (Código de Processo Civil, art. 105), podendo substabelecer, com ou sem reserva de iguais poderes, e agir em conjunto ou separadamente.

[[LOCAL_DATA]].

[[NOME]]$q$, null, true, true, 30),
  ($q$ab3c0656-f927-4515-a408-c16519ab3718$q$::uuid, $q$Inicial da vara cível: família com criança ou valor acima do juizado$q$, $q$peticao$q$, $q$comum$q$, null, $q$passageiro$q$, $q$EXCELENTÍSSIMO(A) SENHOR(A) JUIZ(A) DE DIREITO DA [[JUIZO]]

[[PARTES]], por seus advogados abaixo assinados, vêm, respeitosamente, à presença de Vossa Excelência propor

AÇÃO DE INDENIZAÇÃO POR DANOS MATERIAIS E MORAIS, PELO PROCEDIMENTO COMUM

em face de [[RE]], pelos fatos e fundamentos a seguir expostos.

[[PRIORIDADE]]

I. DA GRATUIDADE DA JUSTIÇA

[[GRATUIDADE]]

II. DOS FATOS

[COMPLETAR: narrar, na ordem em que aconteceram, a compra da passagem, o voo contratado com número, data, origem, destino e horários previstos, quem viajou, o problema ocorrido, o tempo total de espera e o horário em que a família chegou ao destino, as informações e a assistência que a companhia deu ou deixou de dar, os gastos que a família teve e os compromissos que perdeu.]

III. DO DIREITO

DO PROCEDIMENTO COMUM

A ação segue o procedimento comum perante este juízo porque [COMPLETAR: há parte autora menor de idade, e o incapaz não pode ser parte no juizado especial, nos termos do art. 8º da Lei nº 9.099; ou o valor pedido supera o limite do juizado especial]. A parte autora menor de idade está representada ou assistida por quem responde por ela, conforme a qualificação acima.

DA RELAÇÃO DE CONSUMO

A parte autora é consumidora, nos termos do art. 2º da Lei nº 8.078, e a ré é fornecedora de serviço de transporte aéreo, nos termos do art. 3º da Lei nº 8.078. A relação entre as partes é, portanto, de consumo.

DA RESPONSABILIDADE DA COMPANHIA AÉREA

A ré responde, independentemente da existência de culpa, pela reparação dos danos causados por defeito na prestação do serviço, como estabelece o art. 14 da Lei nº 8.078. O transportador está sujeito aos horários e itinerários previstos, sob pena de responder por perdas e danos, conforme o art. 737 da Lei nº 10.406, e responde pelos danos causados às pessoas transportadas e às suas bagagens, nos termos do art. 734 da Lei nº 10.406.

DO DEVER DE INFORMAR, DE REACOMODAR E DE PRESTAR ASSISTÊNCIA

O transportador deve informar imediatamente o passageiro sobre o atraso, o cancelamento ou a interrupção do serviço, conforme o art. 20 da Resolução nº 400 da ANAC. Nos casos de atraso superior a quatro horas, cancelamento, interrupção do serviço, preterição e perda de conexão por causa do transportador, deve oferecer reacomodação, reembolso ou execução do serviço por outra modalidade de transporte, à escolha do passageiro, nos termos do art. 21 da Resolução nº 400 da ANAC. Deve, ainda, prestar assistência material gratuita conforme o tempo de espera, como determinam o art. 26 da Resolução nº 400 da ANAC e o art. 27 da Resolução nº 400 da ANAC.

[COMPLETAR: apontar, com base nos fatos, quais desses deveres a ré deixou de cumprir, inclusive diante das necessidades das crianças da família.]

DO TRANSPORTE AÉREO INTERNACIONAL

No transporte aéreo internacional, o transportador é responsável pelo dano ocasionado por atraso, nos termos do art. 19 do Decreto nº 5.910/2006. As convenções internacionais prevalecem sobre a Lei nº 8.078 quanto aos danos materiais (Tema 210 do STF), mas não se aplicam aos danos extrapatrimoniais decorrentes do contrato de transporte aéreo internacional (Tema 1.240 do STF), cuja reparação segue a legislação de proteção ao consumidor.

DOS DANOS MATERIAIS

[COMPLETAR: listar os gastos de cada parte autora causados pelo problema no voo, com o documento que comprova cada um.] A efetiva reparação dos danos patrimoniais é direito básico do consumidor, nos termos do art. 6º, VI, da Lei nº 8.078, e quem causa dano a outrem fica obrigado a repará-lo, conforme o art. 186 da Lei nº 10.406 e o art. 927 da Lei nº 10.406.

DOS DANOS MORAIS

A indenização por dano moral é assegurada pelo art. 5º, V e X, da Constituição Federal, e a efetiva reparação dos danos morais do consumidor é direito básico previsto no art. 6º, VI, da Lei nº 8.078. [COMPLETAR: descrever, com os fatos do caso, o que cada parte autora passou, a criança inclusive: o tempo de espera, a falta de informação ou de assistência, os compromissos perdidos e as demais consequências concretas.]

DA INVERSÃO DO ÔNUS DA PROVA

A ré detém os registros do voo, das comunicações com os passageiros e da assistência prestada, o que torna a parte autora hipossuficiente na produção dessa prova. Requer-se, por isso, a inversão do ônus da prova, nos termos do art. 6º, VIII, da Lei nº 8.078.

DA COMPETÊNCIA

A ação é proposta no foro do domicílio da parte autora, como permite o art. 101, I, da Lei nº 8.078.

DA INTERVENÇÃO DO MINISTÉRIO PÚBLICO

Havendo parte autora menor de idade, requer-se a intimação do Ministério Público para intervir como fiscal da ordem jurídica, nos termos do art. 178, II, da Lei nº 13.105.

IV. DOS PEDIDOS

Diante do exposto, a parte autora requer:

a) a citação da ré para comparecer à audiência de conciliação ou de mediação e, querendo, apresentar contestação;

b) a intimação do Ministério Público, havendo parte autora menor de idade;

c) a inversão do ônus da prova, nos termos do art. 6º, VIII, da Lei nº 8.078;

d) a condenação da ré ao pagamento, a cada parte autora, das indenizações por danos materiais e morais conforme o pedido de cada uma: [[PEDIDO_POR_PARTE]];

e) a produção de todas as provas admitidas em direito, em especial a documental que acompanha esta inicial.

[[PEDIDO_GRATUIDADE]]

Dá-se à causa o valor de [[VALOR_DA_CAUSA]].

Termos em que pede deferimento.

[[ADVOGADOS]]$q$, null, true, true, 40),
  ($q$786384e3-6b72-46f0-9247-c4ec983f7d00$q$::uuid, $q$Inicial do juizado especial: problema no voo$q$, $q$peticao$q$, $q$juizado$q$, null, $q$passageiro$q$, $q$EXCELENTÍSSIMO(A) SENHOR(A) JUIZ(A) DE DIREITO DO [[JUIZO]]

[[PARTES]], por seus advogados abaixo assinados, vêm, respeitosamente, à presença de Vossa Excelência propor

AÇÃO DE INDENIZAÇÃO POR DANOS MATERIAIS E MORAIS

em face de [[RE]], pelos fatos e fundamentos a seguir expostos.

[[PRIORIDADE]]

I. DOS FATOS

[COMPLETAR: narrar, na ordem em que aconteceram, a compra da passagem, o voo contratado com número, data, origem, destino e horários previstos, o problema ocorrido, o tempo total de espera e o horário em que a parte autora chegou ao destino, as informações e a assistência que a companhia deu ou deixou de dar, os gastos que a parte autora teve e os compromissos que perdeu.]

II. DO DIREITO

DA RELAÇÃO DE CONSUMO

A parte autora é consumidora, nos termos do art. 2º da Lei nº 8.078, e a ré é fornecedora de serviço de transporte aéreo, nos termos do art. 3º da Lei nº 8.078. A relação entre as partes é, portanto, de consumo.

DA RESPONSABILIDADE DA COMPANHIA AÉREA

A ré responde, independentemente da existência de culpa, pela reparação dos danos causados por defeito na prestação do serviço, como estabelece o art. 14 da Lei nº 8.078. O transportador está sujeito aos horários e itinerários previstos, sob pena de responder por perdas e danos, conforme o art. 737 da Lei nº 10.406, e responde pelos danos causados às pessoas transportadas e às suas bagagens, nos termos do art. 734 da Lei nº 10.406.

DO DEVER DE INFORMAR, DE REACOMODAR E DE PRESTAR ASSISTÊNCIA

O transportador deve informar imediatamente o passageiro sobre o atraso, o cancelamento ou a interrupção do serviço, conforme o art. 20 da Resolução nº 400 da ANAC. Nos casos de atraso superior a quatro horas, cancelamento, interrupção do serviço, preterição e perda de conexão por causa do transportador, deve oferecer reacomodação, reembolso ou execução do serviço por outra modalidade de transporte, à escolha do passageiro, nos termos do art. 21 da Resolução nº 400 da ANAC. Deve, ainda, prestar assistência material gratuita conforme o tempo de espera, como determinam o art. 26 da Resolução nº 400 da ANAC e o art. 27 da Resolução nº 400 da ANAC.

[COMPLETAR: apontar, com base nos fatos, quais desses deveres a ré deixou de cumprir.]

DO TRANSPORTE AÉREO INTERNACIONAL

No transporte aéreo internacional, o transportador é responsável pelo dano ocasionado por atraso, nos termos do art. 19 do Decreto nº 5.910/2006. As convenções internacionais prevalecem sobre a Lei nº 8.078 quanto aos danos materiais (Tema 210 do STF), mas não se aplicam aos danos extrapatrimoniais decorrentes do contrato de transporte aéreo internacional (Tema 1.240 do STF), cuja reparação segue a legislação de proteção ao consumidor.

DOS DANOS MATERIAIS

[COMPLETAR: listar os gastos de cada parte autora causados pelo problema no voo, com o documento que comprova cada um.] A efetiva reparação dos danos patrimoniais é direito básico do consumidor, nos termos do art. 6º, VI, da Lei nº 8.078, e quem causa dano a outrem fica obrigado a repará-lo, conforme o art. 186 da Lei nº 10.406 e o art. 927 da Lei nº 10.406.

DOS DANOS MORAIS

A indenização por dano moral é assegurada pelo art. 5º, V e X, da Constituição Federal, e a efetiva reparação dos danos morais do consumidor é direito básico previsto no art. 6º, VI, da Lei nº 8.078. [COMPLETAR: descrever, com os fatos do caso, o que cada parte autora passou: o tempo de espera, a falta de informação ou de assistência, os compromissos perdidos e as demais consequências concretas.]

DA INVERSÃO DO ÔNUS DA PROVA

A ré detém os registros do voo, das comunicações com os passageiros e da assistência prestada, o que torna a parte autora hipossuficiente na produção dessa prova. Requer-se, por isso, a inversão do ônus da prova, nos termos do art. 6º, VIII, da Lei nº 8.078.

DA COMPETÊNCIA

A ação é proposta no foro do domicílio da parte autora, como permitem o art. 4º, III, da Lei nº 9.099 e o art. 101, I, da Lei nº 8.078. O valor pedido por cada parte autora está dentro do limite do art. 3º, I, da Lei nº 9.099.

III. DOS PEDIDOS

Diante do exposto, a parte autora requer:

a) a citação da ré para comparecer à audiência de conciliação e, querendo, apresentar resposta, sob pena de revelia;

b) a inversão do ônus da prova, nos termos do art. 6º, VIII, da Lei nº 8.078;

c) a condenação da ré ao pagamento, a cada parte autora, das indenizações por danos materiais e morais conforme o pedido de cada uma: [[PEDIDO_POR_PARTE]];

d) a produção de todas as provas admitidas em direito, em especial a documental que acompanha esta inicial.

Dá-se à causa o valor de [[VALOR_DA_CAUSA]].

Termos em que pede deferimento.

[[ADVOGADOS]]$q$, null, true, true, 50),
  ($q$3c2a2c18-c4a5-47c4-ac14-6dd98801411d$q$::uuid, $q$Procuração para ação de passageiro aéreo$q$, $q$procuracao$q$, null, null, $q$passageiro$q$, $q$PROCURAÇÃO

OUTORGANTE: [[OUTORGANTE]].

OUTORGADOS: [[OUTORGADOS]], do escritório [[ESCRITORIO]].

PODERES: pelo presente instrumento particular, a parte outorgante nomeia e constitui seus procuradores os advogados acima, a quem confere os poderes da cláusula ad judicia et extra para o foro em geral, em qualquer juízo, instância ou tribunal, para propor as ações competentes e defender seus interesses nas que lhe forem propostas, seguindo umas e outras até decisão final, usando os recursos legais e acompanhando-os, em especial para propor ação de indenização contra [[RE]] em razão de [[OBJETO]].

Confere ainda os poderes especiais para receber citação, confessar, reconhecer a procedência do pedido, transigir, desistir, renunciar ao direito sobre o qual se funda a ação, receber valores e dar quitação, levantar alvarás, firmar compromisso e assinar declaração de hipossuficiência econômica (Código de Processo Civil, art. 105), podendo substabelecer, com ou sem reserva de iguais poderes, e agir em conjunto ou separadamente.

[[LOCAL_DATA]].

[[NOME]]$q$, null, true, true, 60),
  ($q$b9af54ed-d02d-5185-a2a7-7f1c2dbf15e8$q$::uuid, $q$Manifestação$q$, 'peca_processo', null, $q$manifestacao$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, manifestar-se nos seguintes termos.

[COMPLETAR: a resposta ao que a publicação pede, ponto por ponto]

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$Uma manifestação nos autos, respondendo ao que a publicação pede, em poucos parágrafos.$q$, true, true, 70),
  ($q$cdd190fe-afcc-51c8-9afd-b0c0d174e452$q$::uuid, $q$Petição de juntada de documento$q$, 'peca_processo', null, $q$juntada_documento$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, requerer a juntada do documento anexo.

[COMPLETAR: qual é o documento e o que ele comprova, em atenção ao que a publicação pediu]

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$Uma petição curta que junta aos autos o documento que a publicação pede, dizendo qual é e para que serve.$q$, true, true, 80),
  ($q$d2c521ae-3b72-5e34-823a-e7752aaea987$q$::uuid, $q$Réplica$q$, 'peca_processo', null, $q$replica$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, apresentar

RÉPLICA À CONTESTAÇÃO

[COMPLETAR: a resposta a cada ponto da contestação, na ordem em que ela os traz]

Diante do exposto, reiteram os pedidos da petição inicial.

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$A réplica à contestação da companhia: responda a cada ponto da contestação anexa, na ordem em que ela os traz, com os fatos do caso e as fontes da biblioteca.$q$, true, true, 90),
  ($q$1a748b55-d5a1-5e70-aee7-a3a78f7117ea$q$::uuid, $q$Contrarrazões$q$, 'peca_processo', null, $q$contrarrazoes$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, apresentar

CONTRARRAZÕES AO RECURSO

[COMPLETAR: a defesa da sentença, respondendo a cada ponto do recurso]

Diante do exposto, pedem que o recurso não seja provido e que a sentença seja mantida.

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$As contrarrazões ao recurso da companhia: defenda a sentença ponto por ponto do recurso, com os fatos do caso e as fontes da biblioteca.$q$, true, true, 100),
  ($q$e0c0dd5f-b392-5ca8-ab9e-d03c7ccf5920$q$::uuid, $q$Embargos de declaração$q$, 'peca_processo', null, $q$embargos$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, opor

EMBARGOS DE DECLARAÇÃO

[COMPLETAR: a omissão, a contradição, a obscuridade ou o erro material da decisão, e como deve ser sanado]

Diante do exposto, pedem que os embargos sejam acolhidos.

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$Embargos de declaração: aponte só a omissão, a contradição, a obscuridade ou o erro material da decisão, dizendo onde está e como deve ser sanado.$q$, true, true, 110),
  ($q$16c5fdb2-d041-5642-8b77-c9e4f956b47e$q$::uuid, $q$Recurso$q$, 'peca_processo', null, $q$recurso$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, interpor

RECURSO

[COMPLETAR: os pontos em que a sentença deve ser reformada e por quê]

[[GRATUIDADE]]

Diante do exposto, pedem que o recurso seja recebido e provido.

[[PEDIDO_GRATUIDADE]]

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$O recurso contra a sentença (recurso inominado no juizado, apelação na vara cível): os pontos em que a sentença deve ser reformada, com os fatos do caso e as fontes da biblioteca.$q$, true, true, 120),
  ($q$2f8a1f78-cb4c-51b9-a1ef-d8a5f0824b9d$q$::uuid, $q$Cumprimento de sentença$q$, 'peca_processo', null, $q$cumprimento$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, requerer o

CUMPRIMENTO DE SENTENÇA

[COMPLETAR: o trânsito em julgado, o valor da condenação atualizado como no cálculo, e o pedido de intimação para pagar]

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$O pedido de cumprimento de sentença: a companhia não pagou no prazo; peça a intimação para pagar o valor do cálculo anexo, com a multa e os honorários da lei, e a penhora se não pagar.$q$, true, true, 130),
  ($q$0ff00fc0-6342-5ee8-931c-75f0582a389d$q$::uuid, $q$Pedido de levantamento$q$, 'peca_processo', null, $q$levantamento$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, requerer o levantamento do valor depositado.

[COMPLETAR: o depósito feito, o seu valor, e o pedido de expedição do alvará ou de transferência]

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$O pedido de levantamento do depósito feito pela companhia: peça a expedição do alvará ou a transferência do valor depositado.$q$, true, true, 140),
  ($q$256ec2fa-c4a6-58d3-a679-d47c8a1495a7$q$::uuid, $q$Pedido de complementação do depósito$q$, 'peca_processo', null, $q$complementacao$q$, 'passageiro', $q$[[JUIZO]]

Processo nº [COMPLETAR: número do processo]

[[NOMES_DAS_PARTES]], já qualificados nos autos da ação que movem contra [[RE]], vêm, por seus advogados, requerer o levantamento do valor depositado e a complementação do depósito.

[COMPLETAR: o valor depositado, o valor atualizado da condenação como no cálculo, a diferença, e os pedidos]

Nestes termos, pedem deferimento.

[[ADVOGADOS]]$q$, $q$O pedido de complementação: o depósito da companhia ficou abaixo do valor atualizado da condenação; peça o levantamento do que foi depositado e a intimação para depositar a diferença do cálculo anexo.$q$, true, true, 150)
on conflict (id) do nothing;
