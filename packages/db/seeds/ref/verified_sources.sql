-- The platform's verified sources (parity IA-054; docs/PLANO.md F5): the 23 the old platform held, read from its
-- platform rows of 2026-12-08 (C:\AppsProjects\_sementes-one-2026-12-08), each cited as the official page writes it,
-- with the key the citation reader of @onejur/knowledge gives it (checked: the 23 keys read back the same). The
-- module's own carry its key. A seed never writes over what the operator changed since: a row is inserted only once.
-- Named to come after modules.sql, whose keys it names (seeds apply by path).
insert into ref.legal_sources (key, kind, issuer, number, article, citation, title, quote, quote_before, source_url,
                               note, in_force_from, module_key, verified_at) values
  ($q$tema:STF:210$q$, $q$tema$q$, $q$STF$q$, $q$210$q$, null, $q$Tema 210 do STF$q$, $q$Tema 210 do STF: prevalência das Convenções de Varsóvia e Montreal sobre o Código de Defesa do Consumidor na responsabilidade do transportador aéreo internacional$q$,
   $q$Nos termos do art. 178 da Constituição da República, as normas e os tratados internacionais limitadores da responsabilidade das transportadoras aéreas de passageiros, especialmente as Convenções de Varsóvia e Montreal, têm prevalência em relação ao Código de Defesa do Consumidor.$q$,
   null,
   $q$https://www.stf.jus.br/arquivo/informativo/documento/informativo866.htm$q$, $q$Tese do RE 636.331 (Tema 210), no Informativo 866 do STF; a página do tema registra o trânsito em julgado em 13/12/2022. O Tema 1.240 restringiu a prevalência aos danos materiais.$q$, null, $q$passageiro$q$, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$resolucao:ANAC:400#21$q$, $q$resolucao$q$, $q$ANAC$q$, $q$400$q$, $q$21$q$, $q$art. 21 da Resolução nº 400 da ANAC$q$, $q$Resolução nº 400 da ANAC, art. 21: reacomodação, reembolso ou outra modalidade de transporte$q$,
   $q$Art. 21. O transportador deverá oferecer as alternativas de reacomodação, reembolso e execução do serviço por outra modalidade de transporte, devendo a escolha ser do passageiro, nos seguintes casos:
I - atraso de voo por mais de quatro horas em relação ao horário originalmente contratado;
II - cancelamento de voo ou interrupção do serviço;
III - preterição de passageiro; e
IV - perda de voo subsequente pelo passageiro, nos voos com conexão, inclusive nos casos de troca de aeroportos, quando a causa da perda for do transportador.
Parágrafo único. As alternativas previstas no caput deste artigo deverão ser imediatamente oferecidas aos passageiros quando o transportador dispuser antecipadamente da informação de que o voo atrasará mais de 4 (quatro) horas em relação ao horário originalmente contratado.$q$,
   null,
   $q$https://www.anac.gov.br/participacao-social/consultas-publicas/audiencias/2016/aud03/RA20160400Retificada.pdf$q$, $q$Texto conferido no arquivo da ANAC da Resolução como aprovada e retificada em dezembro de 2016. A página do texto compilado da ANAC recusa a leitura automática; alterações posteriores deste artigo não foram conferidas.$q$, null, $q$passageiro$q$, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$tema:STF:1240$q$, $q$tema$q$, $q$STF$q$, $q$1240$q$, null, $q$Tema 1.240 do STF$q$, $q$Tema 1.240 do STF: as Convenções de Varsóvia e Montreal não se aplicam aos danos extrapatrimoniais do transporte aéreo internacional$q$,
   $q$Não se aplicam as Convenções de Varsóvia e Montreal às hipóteses de danos extrapatrimoniais decorrentes de contrato de transporte aéreo internacional.$q$,
   null,
   $q$https://portal.stf.jus.br/jurisprudenciaRepercussao/verAndamentoProcesso.asp?incidente=6450365&numeroProcesso=1394401&classeProcesso=RE&numeroTema=1240$q$, $q$Tese do RE 1.394.401 (Tema 1.240), na página do tema no portal do STF.$q$, null, $q$passageiro$q$, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::10406#186$q$, $q$lei$q$, $q$$q$, $q$10406$q$, $q$186$q$, $q$art. 186 da Lei nº 10.406$q$, $q$Código Civil, art. 186: ato ilícito, ainda que o dano seja só moral$q$,
   $q$Art. 186. Aquele que, por ação ou omissão voluntária, negligência ou imprudência, violar direito e causar dano a outrem, ainda que exclusivamente moral, comete ato ilícito.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$constituicao::1988#5$q$, $q$constituicao$q$, $q$$q$, $q$1988$q$, $q$5$q$, $q$art. 5º da Constituição Federal$q$, $q$Constituição Federal, art. 5º, V e X: indenização por dano material e moral$q$,
   $q$Art. 5º Todos são iguais perante a lei, sem distinção de qualquer natureza, garantindo-se aos brasileiros e aos estrangeiros residentes no País a inviolabilidade do direito à vida, à liberdade, à igualdade, à segurança e à propriedade, nos termos seguintes:
(...)
V - é assegurado o direito de resposta, proporcional ao agravo, além da indenização por dano material, moral ou à imagem;
(...)
X - são invioláveis a intimidade, a vida privada, a honra e a imagem das pessoas, assegurado o direito a indenização pelo dano material ou moral decorrente de sua violação;
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::8078#14$q$, $q$lei$q$, $q$$q$, $q$8078$q$, $q$14$q$, $q$art. 14 da Lei nº 8.078$q$, $q$Código de Defesa do Consumidor, art. 14: o fornecedor de serviços responde independentemente de culpa$q$,
   $q$Art. 14. O fornecedor de serviços responde, independentemente da existência de culpa, pela reparação dos danos causados aos consumidores por defeitos relativos à prestação dos serviços, bem como por informações insuficientes ou inadequadas sobre sua fruição e riscos.
§ 1° O serviço é defeituoso quando não fornece a segurança que o consumidor dele pode esperar, levando-se em consideração as circunstâncias relevantes, entre as quais:
I - o modo de seu fornecimento;
II - o resultado e os riscos que razoavelmente dele se esperam;
III - a época em que foi fornecido.
§ 2º O serviço não é considerado defeituoso pela adoção de novas técnicas.
§ 3° O fornecedor de serviços só não será responsabilizado quando provar:
I - que, tendo prestado o serviço, o defeito inexiste;
II - a culpa exclusiva do consumidor ou de terceiro.
§ 4° A responsabilidade pessoal dos profissionais liberais será apurada mediante a verificação de culpa.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::9099#3$q$, $q$lei$q$, $q$$q$, $q$9099$q$, $q$3$q$, $q$art. 3º da Lei nº 9.099$q$, $q$Lei dos Juizados Especiais, art. 3º: causas de até quarenta salários mínimos$q$,
   $q$Art. 3º O Juizado Especial Cível tem competência para conciliação, processo e julgamento das causas cíveis de menor complexidade, assim consideradas:
I - as causas cujo valor não exceda a quarenta vezes o salário mínimo;
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l9099.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$resolucao:ANAC:400#27B$q$, $q$resolucao$q$, $q$ANAC$q$, $q$400$q$, $q$27B$q$, $q$art. 27-B da Resolução nº 400 da ANAC$q$, $q$Resolução nº 400 da ANAC, art. 27-B: reembolso das despesas quando a assistência material não pôde ser prestada$q$,
   $q$Art. 27-B. Excepcionalmente, quando limitações da infraestrutura aeroportuária, indisponibilidade comprovada de fornecedores locais ou outras situações emergenciais imprevisíveis inviabilizarem o fornecimento da assistência material na forma prevista nesta Resolução, o transportador poderá adotar, como forma alternativa de cumprimento da obrigação, o reembolso das despesas necessárias, razoáveis e comprovadamente realizadas pelo passageiro com alimentação, transporte e hospedagem.
Parágrafo único. O reembolso deverá ser realizado em até 7 (sete) dias, contado da apresentação da comprovação das despesas.$q$,
   null,
   $q$https://www.in.gov.br/web/dou/-/resolucao-n-813-de-23-de-setembro-de-2026-734428445$q$, $q$Artigo acrescentado pela Resolução nº 813/2026 da ANAC (DOU de 25/09/2026), em vigor desde 26/10/2026. Conferido no Diário Oficial em 10/11/2026. Não vale para voos anteriores.$q$, $q$2026-10-26$q$::date, $q$passageiro$q$, $q$2026-11-10T16:25:18.681655+00:00$q$::timestamptz),
  ($q$resolucao:ANAC:400#20$q$, $q$resolucao$q$, $q$ANAC$q$, $q$400$q$, $q$20$q$, $q$art. 20 da Resolução nº 400 da ANAC$q$, $q$Resolução nº 400 da ANAC, art. 20: dever de informar sobre atraso e cancelamento$q$,
   $q$Art. 20. O transportador deverá informar ao passageiro, de forma clara, acessível e tão logo tenha conhecimento da ocorrência, inclusive por meio de canais digitais, sobre atraso, cancelamento de voo, interrupção do serviço ou preterição de embarque, mantendo as informações atualizadas enquanto perdurar a ocorrência.
§ 1º As informações de que trata o caput deverão abranger, no mínimo:
I - a situação da ocorrência e a previsão atualizada de partida do voo, quando conhecida;
II - as alternativas disponíveis para reacomodação, bem como, quando cabíveis, as opções de reembolso ou de execução do serviço por outra modalidade de transporte; e
III - os procedimentos para obtenção da assistência material prevista nesta Resolução.
§ 2º A informação sobre o motivo do atraso, do cancelamento, da interrupção do serviço e da preterição deverá ser prestada por escrito pelo transportador, sempre que solicitada pelo passageiro.
§ 3º As informações disponibilizadas por meio de canais digitais deverão indicar a data e o horário da última atualização.$q$,
   $q$Art. 20. O transportador deverá informar imediatamente ao passageiro pelos meios de comunicação disponíveis:
I - que o voo irá atrasar em relação ao horário originalmente contratado, indicando a nova previsão do horário de partida; e
II - sobre o cancelamento do voo ou interrupção do serviço.
§ 1º O transportador deverá manter o passageiro informado, no máximo, a cada 30 (trinta) minutos quanto à previsão do novo horário de partida do voo nos casos de atraso.
§ 2º A informação sobre o motivo do atraso, do cancelamento, da interrupção do serviço e da preterição deverá ser prestada por escrito pelo transportador, sempre que solicitada pelo passageiro.$q$,
   $q$https://www.in.gov.br/web/dou/-/resolucao-n-813-de-23-de-setembro-de-2026-734428445$q$, $q$Redação da Resolução nº 813/2026 da ANAC (DOU de 25/09/2026), em vigor desde 25/11/2026 pela Resolução nº 819/2026; o § 2º segue o texto de 2016, que a Resolução nº 813 manteve. Conferido no Diário Oficial em 10/11/2026. Para voos anteriores a 25/11/2026, a peça recebe o texto de 2016.$q$, $q$2026-11-25$q$::date, $q$passageiro$q$, $q$2026-11-10T16:25:18.681655+00:00$q$::timestamptz),
  ($q$lei::9099#8$q$, $q$lei$q$, $q$$q$, $q$9099$q$, $q$8$q$, $q$art. 8º da Lei nº 9.099$q$, $q$Lei dos Juizados Especiais, art. 8º: o incapaz não pode ser parte no juizado especial$q$,
   $q$Art. 8º Não poderão ser partes, no processo instituído por esta Lei, o incapaz, o preso, as pessoas jurídicas de direito público, as empresas públicas da União, a massa falida e o insolvente civil.
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l9099.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$resolucao:ANAC:400#26$q$, $q$resolucao$q$, $q$ANAC$q$, $q$400$q$, $q$26$q$, $q$art. 26 da Resolução nº 400 da ANAC$q$, $q$Resolução nº 400 da ANAC, art. 26: casos de assistência material, que não se confunde com a reparação do dano$q$,
   $q$Art. 26. A assistência material ao passageiro deve ser oferecida nos seguintes casos:
I - atraso do voo;
II - cancelamento do voo;
III - interrupção de serviço; ou
IV - preterição de passageiro.
Parágrafo único. A obrigação prevista neste artigo não se confunde com o dever de reparação civil por eventual dano, e o seu cumprimento não implica reconhecimento de culpa ou responsabilidade pelo atraso ou pela interrupção do voo.$q$,
   $q$Art. 26. A assistência material ao passageiro deve ser oferecida nos seguintes casos:
I - atraso do voo;
II - cancelamento do voo;
III - interrupção de serviço; ou
IV - preterição de passageiro.$q$,
   $q$https://www.in.gov.br/web/dou/-/resolucao-n-813-de-23-de-setembro-de-2026-734428445$q$, $q$Redação da Resolução nº 813/2026 da ANAC (DOU de 25/09/2026), em vigor desde 26/10/2026, que acrescentou o parágrafo único; o caput e os incisos seguem o texto de 2016. Conferido no Diário Oficial em 10/11/2026. Para voos anteriores a 26/10/2026, a peça recebe o texto de 2016.$q$, $q$2026-10-26$q$::date, $q$passageiro$q$, $q$2026-11-10T16:25:18.681655+00:00$q$::timestamptz),
  ($q$lei::8078#6$q$, $q$lei$q$, $q$$q$, $q$8078$q$, $q$6$q$, $q$art. 6º da Lei nº 8.078$q$, $q$Código de Defesa do Consumidor, art. 6º: reparação dos danos e inversão do ônus da prova$q$,
   $q$Art. 6º São direitos básicos do consumidor:
(...)
VI - a efetiva prevenção e reparação de danos patrimoniais e morais, individuais, coletivos e difusos;
(...)
VIII - a facilitação da defesa de seus direitos, inclusive com a inversão do ônus da prova, a seu favor, no processo civil, quando, a critério do juiz, for verossímil a alegação ou quando for ele hipossuficiente, segundo as regras ordinárias de experiências;
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$resolucao:ANAC:400#27$q$, $q$resolucao$q$, $q$ANAC$q$, $q$400$q$, $q$27$q$, $q$art. 27 da Resolução nº 400 da ANAC$q$, $q$Resolução nº 400 da ANAC, art. 27: assistência material conforme o tempo de espera$q$,
   $q$Art. 27. O transportador deverá assegurar ao passageiro, no território nacional, a prestação das seguintes assistências materiais:
I - (revogado);
II - alimentação adequada, por meio de crédito para alimentação, refeição ou solução equivalente, nos casos de espera superior a 2 (duas) horas; e
III - hospedagem, quando houver necessidade de pernoite, além do transporte de ida e volta entre o aeroporto e o local de hospedagem, nos casos de espera superior a 4 (quatro) horas.
§ 1º O transportador poderá deixar de oferecer hospedagem ao passageiro residente na localidade do aeroporto de origem, devendo assegurar, gratuitamente, o transporte de ida e volta entre o aeroporto e a residência do passageiro.
§ 2º No caso de passageiro com deficiência ou com mobilidade reduzida e de seus acompanhantes, a assistência prevista no inciso III do caput deverá ser fornecida independentemente da exigência de pernoite, salvo quando puder ser substituída por acomodação adequada às suas necessidades e houver concordância expressa do passageiro ou acompanhante.
§ 3º O transportador poderá deixar de oferecer assistência material quando o passageiro optar pela reacomodação em voo próprio do transportador a ser realizado em data e horário de conveniência do passageiro ou pelo reembolso integral da passagem aérea.$q$,
   $q$Art. 27. A assistência material consiste em satisfazer as necessidades do passageiro e deverá ser oferecida gratuitamente pelo transportador, conforme o tempo de espera, ainda que os passageiros estejam a bordo da aeronave com portas abertas, nos seguintes termos:
I - superior a 1 (uma) hora: facilidades de comunicação;
II - superior a 2 (duas) horas: alimentação, de acordo com o horário, por meio do fornecimento de refeição ou de voucher individual; e
III - superior a 4 (quatro) horas: serviço de hospedagem, em caso de pernoite, e traslado de ida e volta.
§ 1º O transportador poderá deixar de oferecer serviço de hospedagem para o passageiro que residir na localidade do aeroporto de origem, garantido o traslado de ida e volta.
§ 2º No caso de Passageiro com Necessidade de Assistência Especial - PNAE e de seus acompanhantes, nos termos da Resolução nº 280, de 2013, a assistência prevista no inciso III do caput deste artigo deverá ser fornecida independentemente da exigência de pernoite, salvo se puder ser substituída por acomodação em local que atenda suas necessidades e com concordância do passageiro ou acompanhante.
§ 3º O transportador poderá deixar de oferecer assistência material quando o passageiro optar pela reacomodação em voo próprio do transportador a ser realizado em data e horário de conveniência do passageiro ou pelo reembolso integral da passagem aérea.$q$,
   $q$https://www.in.gov.br/web/dou/-/resolucao-n-813-de-23-de-setembro-de-2026-734428445$q$, $q$Redação da Resolução nº 813/2026 da ANAC (DOU de 25/09/2026), em vigor desde 26/10/2026: o inciso I (facilidades de comunicação) foi revogado; o § 3º segue o texto de 2016, que a Resolução nº 813 manteve. Conferido no Diário Oficial em 10/11/2026. Para voos anteriores a 26/10/2026, a peça recebe o texto de 2016.$q$, $q$2026-10-26$q$::date, $q$passageiro$q$, $q$2026-11-10T16:25:18.681655+00:00$q$::timestamptz),
  ($q$lei::9099#4$q$, $q$lei$q$, $q$$q$, $q$9099$q$, $q$4$q$, $q$art. 4º da Lei nº 9.099$q$, $q$Lei dos Juizados Especiais, art. 4º: foro do domicílio do autor nas ações de reparação de dano$q$,
   $q$Art. 4º É competente, para as causas previstas nesta Lei, o Juizado do foro:
(...)
III - do domicílio do autor ou do local do ato ou fato, nas ações para reparação de dano de qualquer natureza.
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l9099.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::8078#101$q$, $q$lei$q$, $q$$q$, $q$8078$q$, $q$101$q$, $q$art. 101 da Lei nº 8.078$q$, $q$Código de Defesa do Consumidor, art. 101: a ação pode ser proposta no domicílio do autor$q$,
   $q$Art. 101. Na ação de responsabilidade civil do fornecedor de produtos e serviços, sem prejuízo do disposto nos Capítulos I e II deste título, serão observadas as seguintes normas:
I - a ação pode ser proposta no domicílio do autor;
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::10406#927$q$, $q$lei$q$, $q$$q$, $q$10406$q$, $q$927$q$, $q$art. 927 da Lei nº 10.406$q$, $q$Código Civil, art. 927: quem causa dano por ato ilícito fica obrigado a repará-lo$q$,
   $q$Art. 927. Aquele que, por ato ilícito (arts. 186 e 187), causar dano a outrem, fica obrigado a repará-lo.
Parágrafo único. Haverá obrigação de reparar o dano, independentemente de culpa, nos casos especificados em lei, ou quando a atividade normalmente desenvolvida pelo autor do dano implicar, por sua natureza, risco para os direitos de outrem.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::13105#98$q$, $q$lei$q$, $q$$q$, $q$13105$q$, $q$98$q$, $q$art. 98 da Lei nº 13.105$q$, $q$Código de Processo Civil, art. 98: gratuidade da justiça$q$,
   $q$Art. 98. A pessoa natural ou jurídica, brasileira ou estrangeira, com insuficiência de recursos para pagar as custas, as despesas processuais e os honorários advocatícios tem direito à gratuidade da justiça, na forma da lei.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::10406#734$q$, $q$lei$q$, $q$$q$, $q$10406$q$, $q$734$q$, $q$art. 734 da Lei nº 10.406$q$, $q$Código Civil, art. 734: o transportador responde pelos danos às pessoas transportadas e às bagagens$q$,
   $q$Art. 734. O transportador responde pelos danos causados às pessoas transportadas e suas bagagens, salvo motivo de força maior, sendo nula qualquer cláusula excludente da responsabilidade.
Parágrafo único. É lícito ao transportador exigir a declaração do valor da bagagem a fim de fixar o limite da indenização.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm$q$, null, null, $q$passageiro$q$, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::8078#2$q$, $q$lei$q$, $q$$q$, $q$8078$q$, $q$2$q$, $q$art. 2º da Lei nº 8.078$q$, $q$Código de Defesa do Consumidor, art. 2º: quem é consumidor$q$,
   $q$Art. 2° Consumidor é toda pessoa física ou jurídica que adquire ou utiliza produto ou serviço como destinatário final.
Parágrafo único. Equipara-se a consumidor a coletividade de pessoas, ainda que indetermináveis, que haja intervindo nas relações de consumo.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::10406#737$q$, $q$lei$q$, $q$$q$, $q$10406$q$, $q$737$q$, $q$art. 737 da Lei nº 10.406$q$, $q$Código Civil, art. 737: o transportador está sujeito aos horários e itinerários previstos$q$,
   $q$Art. 737. O transportador está sujeito aos horários e itinerários previstos, sob pena de responder por perdas e danos, salvo motivo de força maior.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm$q$, null, null, $q$passageiro$q$, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$decreto::5910/2006#19$q$, $q$decreto$q$, $q$$q$, $q$5910/2006$q$, $q$19$q$, $q$art. 19 do Decreto nº 5.910/2006$q$, $q$Convenção de Montreal (Decreto nº 5.910/2006), art. 19: responsabilidade do transportador pelo atraso$q$,
   $q$O transportador é responsável pelo dano ocasionado por atrasos no transporte aéreo de passageiros, bagagem ou carga. Não obstante, o transportador não será responsável pelo dano ocasionado por atraso se prova que ele e seus prepostos adotaram todas as medidas que eram razoavelmente necessárias para evitar o dano ou que lhes foi impossível, a um e a outros, adotar tais medidas.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2006/decreto/d5910.htm$q$, null, null, $q$passageiro$q$, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::13105#178$q$, $q$lei$q$, $q$$q$, $q$13105$q$, $q$178$q$, $q$art. 178 da Lei nº 13.105$q$, $q$Código de Processo Civil, art. 178: o Ministério Público intervém nos processos que envolvam interesse de incapaz$q$,
   $q$Art. 178. O Ministério Público será intimado para, no prazo de 30 (trinta) dias, intervir como fiscal da ordem jurídica nas hipóteses previstas em lei ou na Constituição Federal e nos processos que envolvam:
(...)
II - interesse de incapaz;
(...)$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz),
  ($q$lei::8078#3$q$, $q$lei$q$, $q$$q$, $q$8078$q$, $q$3$q$, $q$art. 3º da Lei nº 8.078$q$, $q$Código de Defesa do Consumidor, art. 3º: quem é fornecedor e o que é serviço$q$,
   $q$Art. 3° Fornecedor é toda pessoa física ou jurídica, pública ou privada, nacional ou estrangeira, bem como os entes despersonalizados, que desenvolvem atividade de produção, montagem, criação, construção, transformação, importação, exportação, distribuição ou comercialização de produtos ou prestação de serviços.
(...)
§ 2° Serviço é qualquer atividade fornecida no mercado de consumo, mediante remuneração, inclusive as de natureza bancária, financeira, de crédito e securitária, salvo as decorrentes das relações de caráter trabalhista.$q$,
   null,
   $q$https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm$q$, null, null, null, $q$2026-10-22T15:00:00+00:00$q$::timestamptz)
on conflict (key) do nothing;
