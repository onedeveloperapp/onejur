# OneJur · Documento de produto

8 de dezembro de 2026.

> **Status.** Este é o documento de produto do OneJur: o que ele é, para quem, as decisões do dono que o código assume, onde a reconstrução está e o que falta. Ele foi reescrito em 2026-12-08, quando o produto, que se chamava ONE, passou a se chamar OneJur e começou a ser reconstruído do zero num repositório novo. Substitui o `docs/PRODUCT.md` do ONE (reescrito em 2026-10-22), que fica no repositório antigo, só para leitura. As seções 1 a 8 descrevem o produto como o dono o decidiu até 2026-12-05; as seções 9 a 12 dizem como a reconstrução anda, o que espera o dono e o que fica de fora agora, a partir do plano da reconstrução ("OneJur · Plano da reconstrução", 2026-12-08, em `docs/PLANO.md`). O andamento técnico, parte por parte, fica no `CLAUDE.md` da raiz do OneJur, mantido a cada entrega: quando este documento e o `CLAUDE.md` divergirem sobre o estado do código, vale o `CLAUDE.md`, e este documento deve ser corrigido.

## 1. O que é o OneJur

O OneJur é um software por assinatura para escritórios de advocacia de contencioso de massa no Brasil. Ele reúne num só lugar o que o escritório hoje espalha por várias ferramentas e planilhas: o atendimento pelo WhatsApp, a pasta do cliente, os documentos, a peça, o pacote de protocolo, as publicações, os prazos, as audiências, os avisos ao cliente, os livros do escritório, a organização da equipe e o marketing. A apresentação comercial o chama de "Office as a Service".

- **O nome:** OneJur, nesta grafia e no masculino ("o OneJur", "pelo OneJur"), em tudo o que chega a uma pessoa, desde 2026-12-08; antes, ONE. O nome nunca entra num identificador de código ou de banco, para que uma troca futura não passe por eles.
- **A frase do produto** (`BRAND` em `packages/content`): a do ONE era "O software do escritório de contencioso de massa."; a recomendada para o OneJur, "A automação com IA do escritório de contencioso de massa.", espera o dono (D12, seção 11).
- **Quem compra:** o escritório. Vários escritórios usam o mesmo banco desde o primeiro dia, cada um isolado dos outros.
- **Quem vende:** uma empresa de tecnologia, sem sócios advogados. O OneJur é software para escritórios e nunca age como escritório.
- **Gestão geral primeiro:** o núcleo serve qualquer escritório, em qualquer área em que ele atua. Um módulo é um pacote que o escritório contrata com a assinatura, e o que vem dele só aparece onde o escritório o tem e uma pessoa o escolhe (2026-12-05).
- **O primeiro módulo:** Direito do Passageiro, as ações de passageiro aéreo contra companhias aéreas (atraso, cancelamento, overbooking, bagagem), de passageiros do Brasil inteiro, portanto em muitos tribunais e sistemas. Direito Previdenciário e Direito Trabalhista aparecem como "Em breve".
- **O escritório de referência:** o desenho partiu de um escritório de contencioso de consumo em Goiânia (TJGO, Projudi), que foi o piloto do ONE. Ele trabalhava com o ChatGuru (WhatsApp), o Astrea (gestão de processos), a ZapSign (assinatura), a InfinitePay (links de pagamento) e o protocolo manual no PJe e no Projudi, e gastava com isso e com as horas da equipe cerca de R$ 2.000 por mês: é a referência de preço que o dono deu. Desde 2026-12-08 não há piloto; o primeiro escritório real entra quando o OneJur for ao ar (seção 9).

**O que o OneJur não é**

- Não é escritório: não presta serviço jurídico, não promete resultado, valor de indenização nem tempo até a sentença.
- Não movimenta dinheiro: registra, lê, calcula, prepara e avisa o dinheiro do escritório e o dos seus clientes (os livros, os honorários e os custos de cada caso, a parte de cada um num valor liberado), e nunca guarda, recebe, repassa, divide nem paga dinheiro, nem cria uma cobrança: não abre conta nem subconta e não tem comissão (a linha do dinheiro, 2026-11-07). Desde 2026-12-03, lembra o cliente, em nome do escritório e só pela API oficial do WhatsApp, de uma conta que o escritório registra no OneJur, com o Pix ou o link de pagamento que o escritório já usa, e para os lembretes quando o pagamento aparece no extrato.
- Não cobra o passageiro. A única cobrança do OneJur é a da própria assinatura.
- Não intermedeia causas: o cliente chega ao escritório pelo canal do escritório, nunca pelo OneJur.

## 2. Quem usa

| Quem | Como entra | O que faz no OneJur |
| --- | --- | --- |
| **Sociedade** (função `socio`) | Conta, com segundo fator | Responde pelo escritório e acompanha tudo. Muda o que o OneJur decide sozinho, escolhe quem assina o que o OneJur prepara, decide protocolar ou segurar, aprova peças, vê e configura os livros e dá a outras pessoas o acesso a eles. |
| **Advocacia** (`advogado`) | Conta, com segundo fator | Atua nos casos e aprova o que vai ao tribunal: a peça, o pacote, a assinatura em nuvem dos arquivos e cada lote de protocolo, pela forma de protocolar que escolheu (seção 6). Dá ciência das publicações dirigidas a ele. |
| **Controladoria** (`controladoria`) | Conta | Cuida de publicações, prazos, audiências e protocolos. |
| **Atendimento** (`atendimento`) | Conta | Atende, na tela de atendimento do OneJur, as conversas do WhatsApp do escritório que esperam a equipe, e reúne os documentos. |
| **Cliente** (o passageiro ou o cliente de outra área, e quem responde por um menor) | Sem conta: um link por token, que o OneJur manda na conversa ou o escritório manda | Envia primeiro os documentos e confere o que o OneJur leu neles, completa os seus dados e os da família, conta o que aconteceu, confirma a ordem dos fatos, aceita textos, assina, responde se aceita a vara cível, recebe os avisos do processo pelo WhatsApp sem precisar concordar antes, podendo parar quando quiser, e acompanha o processo. Vê só a marca do escritório. |
| **Agência parceira** (uma agência de viagens, no Direito do Passageiro) | Conta de uma agência, com segundo fator, por convite do escritório; nunca de um escritório | Na área da agência: cadastra os passageiros que a parceria cobre a partir dos documentos, que o OneJur lê e a agência confere (a identidade, o comprovante de endereço e o bilhete, que pode ser um print da reserva ou a foto do impresso), e as viagens pelo bilhete; digitar fica como contingência, e eles também entram por planilha ou pela API com uma chave. Registra a cláusula do contrato e manda a cada passageiro o link do acordo. Não vê nada do escritório nem dos casos. |
| **Passageiro de uma agência** | Sem conta: o link do acordo (`/acordo/[token]`), mandado pela agência | Concorda, ou não, que o OneJur acompanhe os voos e que o escritório o avise de um problema, no WhatsApp que o link mostra pelo final ou que ele informa; o acordo vale para ele e para as crianças por quem responde, e um adulto que viaja junto dá o próprio acordo, na viagem em nome dele; manda documentos; baixa o que a agência guarda dele e pede que seja apagado. Só depois de dizer sim ao aviso de um problema vira cliente do escritório, com o que a agência tinha, e continua passageiro da agência nas próximas viagens, cada uma com o seu acordo. |
| **Quem vai a uma audiência sem conta no OneJur** | Sem conta: escolhido ou acrescentado onde o escritório toma ciência da audiência | Relata a audiência, como quem tem conta, e fica na lista do escritório para as próximas. |
| **Operador da plataforma** | Conta de operador, com segundo fator | Os consoles: escritórios, com o dossiê de cada um (onde dá o módulo contratado e marca o escritório de teste); cobrança; auditoria; configurações; termos e comunicados; uso; a fila de trabalhos; a IA (as versões das instruções, o custo, a saúde dos provedores, as decisões que ele segura em todos os escritórios); as versões dos módulos; o calendário forense e os tribunais; o conteúdo da plataforma; o site e os seus artigos; as cópias; e os do módulo (a liberação da primeira palavra a um passageiro real, o mercado, as notas dos tribunais, as companhias). Entra num escritório só por uma visita de suporte que a pessoa autorizou, e a visita só lê; fora dela ele não lê o conteúdo de nenhum ([decisão de 2026-12-10](decisoes/2026-12-10-operador-so-le-em-visita.md)). |

Além da função, cada pessoa tem um papel na conta do escritório (titular, administração, equipe), que decide quem gerencia equipe, conexões e plano. O que um sócio decide pelo escritório (quem assina, o Valor da Causa Pedido, o que o OneJur decide sozinho, o texto da cláusula que as agências registram) é decidido, num escritório sem sócio, por quem gerencia a conta. Uma pessoa pertence a um escritório só, ou a uma agência só, nunca aos dois, e o banco garante isso. Cada pessoa que entra tem o seu próprio passo a passo, que começa pelo segundo fator, pede o WhatsApp dela, obrigatório, pelo qual ela é ligada a uma audiência (o guia e o relato), e, para sócio e advogado, a inscrição na OAB, pela qual o OneJur lê as publicações, e a forma como protocola, quando o escritório oferece mais que o protocolo à mão. O segundo fator é de todos: cada pessoa o cadastra antes de fundar o escritório ou de aceitar o convite ([decisão de 2026-12-10](decisoes/2026-12-10-segundo-fator-obrigatorio.md)), e ele é pedido de novo em cada ação que dá ou tira acesso, aprova pelo escritório, liga uma conta ou abre uma custódia.

## 3. Decisões do dono que o código assume

As decisões valem como o dono as tomou, e a reconstrução as leva com o nome trocado e nenhuma mudança de sentido. O texto de cada uma mora num arquivo só, em `docs/decisoes/`; aqui fica o resumo, que aponta para ele, e o índice gerado (`docs/decisoes/README.md`) diz o que substituiu cada uma. Quando uma decisão substituiu outra, as duas ficam, cada uma com a sua data.

| Data | Decisão |
| --- | --- |
| 2026-10-08 | [Vários escritórios desde o primeiro dia](decisoes/2026-10-08-varios-escritorios.md) |
| 2026-10-08 | [Só o módulo de passagens aéreas nesta fase](decisoes/2026-10-08-so-passagens-aereas.md) |
| 2026-10-08 | [A assinatura, e nada passa pelo OneJur](decisoes/2026-10-08-nada-passa-pelo-onejur.md) |
| 2026-10-08 | [Uma empresa de tecnologia, o curador e todo tipo de certificado](decisoes/2026-10-08-empresa-de-tecnologia.md) |
| 2026-10-08 | [O plano de marcos e a identidade provisória](decisoes/2026-10-08-plano-e-identidade-provisoria.md) |
| 2026-10-09 | [Uma pessoa, um escritório](decisoes/2026-10-09-uma-pessoa-um-escritorio.md) |
| 2026-10-13 | [O nome Direito do Passageiro](decisoes/2026-10-13-direito-do-passageiro.md) |
| 2026-10-14 | [Automação primeiro](decisoes/2026-10-14-automacao-primeiro.md) |
| 2026-10-14 | [A credencial do advogado guardada para uma automação](decisoes/2026-10-14-credencial-do-advogado.md) |
| 2026-10-14 | [A família com menor vai junta à vara cível](decisoes/2026-10-14-familia-com-menor.md) |
| 2026-10-15 | [O protocolo pelo OneJur](decisoes/2026-10-15-protocolo-pelo-onejur.md) |
| 2026-10-21 | [Nenhum componente com licença paga](decisoes/2026-10-21-sem-licenca-paga.md) |
| 2026-10-27 | [Valor da Causa Pedido](decisoes/2026-10-27-valor-da-causa-pedido.md) |
| 2026-10-27 | [Os documentos primeiro, e os que a agência anexa](decisoes/2026-10-27-documentos-primeiro-e-agencia.md) |
| 2026-10-27 | [O OneJur diz que pode errar, e o sistema do tribunal é dele](decisoes/2026-10-27-o-onejur-pode-errar.md) |
| 2026-10-27 | [O site vende o núcleo](decisoes/2026-10-27-o-site-vende-o-nucleo.md) |
| 2026-10-29 | [Direito do Passageiro como módulo, e a agência parceira](decisoes/2026-10-29-modulo-e-agencia-parceira.md) |
| 2026-10-30 | [As páginas por módulo, a configuração e o escritório sem sócio](decisoes/2026-10-30-paginas-por-modulo-e-escritorio-sem-socio.md) |
| 2026-10-30 | [Um módulo é um pacote contratado com a assinatura](decisoes/2026-10-30-modulo-e-um-pacote.md) |
| 2026-11-03 | [O que não precisa de uma pessoa, a IA do OneJur faz](decisoes/2026-11-03-o-que-nao-precisa-de-pessoa.md) |
| 2026-11-03 | [O trabalho do OneJur nunca aparece como tarefa do escritório](decisoes/2026-11-03-trabalho-do-onejur-nao-e-tarefa.md) |
| 2026-11-03 | [A configuração do escritório é o núcleo, e cada módulo tem a sua](decisoes/2026-11-03-configuracao-nucleo-e-modulos.md) |
| 2026-11-03 | [Os avisos ao cliente saem sem pedir aceite](decisoes/2026-11-03-avisos-sem-aceite.md) |
| 2026-11-03 | [Todo cadastro começa pelos documentos](decisoes/2026-11-03-cadastro-pelos-documentos.md) |
| 2026-11-04 | [O relato do cliente vem antes da peça](decisoes/2026-11-04-relato-antes-da-peca.md) |
| 2026-11-05 | [O passageiro continua com a agência nas próximas viagens](decisoes/2026-11-05-passageiro-continua-com-a-agencia.md) |
| 2026-11-05 | [O caso e o início seguem o OneJur sozinhos](decisoes/2026-11-05-caso-e-inicio-sozinhos.md) |
| 2026-11-07 | [A linha do dinheiro](decisoes/2026-11-07-linha-do-dinheiro.md) |
| 2026-11-11 | [Um módulo é versionado como dado](decisoes/2026-11-11-modulo-versionado.md) |
| 2026-11-11 | [O WhatsApp Web como escolha do escritório](decisoes/2026-11-11-whatsapp-web.md) |
| 2026-11-11 | [O chat de teste deixa de ser oferecido](decisoes/2026-11-11-sem-chat-de-teste.md) |
| 2026-11-14 | [Sem menu nem área de módulo](decisoes/2026-11-14-sem-menu-de-modulo.md) |
| 2026-11-14 | [Um WhatsApp do escritório, e quem vai a uma audiência](decisoes/2026-11-14-um-whatsapp-e-a-audiencia.md) |
| 2026-11-20 | [O escritório preparado antes do primeiro atendimento](decisoes/2026-11-20-escritorio-preparado.md) |
| 2026-11-20 | [Três formas de protocolar na tela do tribunal](decisoes/2026-11-20-tres-formas-de-protocolar.md) |
| 2026-11-25 | [Comprovante de endereço em nome de outra pessoa](decisoes/2026-11-25-comprovante-de-outra-pessoa.md) |
| 2026-11-25 | [A fonte que a biblioteca não cobre, assumida pelo advogado](decisoes/2026-11-25-fonte-assumida-pelo-advogado.md) |
| 2026-11-27 | [A previsão lê o caso como ele vai a juízo](decisoes/2026-11-27-previsao-como-vai-a-juizo.md) |
| 2026-12-03 | [Atendimento, marketing, operação e gestão](decisoes/2026-12-03-m7-atendimento-e-marketing.md) |
| 2026-12-03 | [A tela de atendimento é do OneJur](decisoes/2026-12-03-tela-de-atendimento.md) |
| 2026-12-03 | [O OneJur indica colegas de fora do escritório](decisoes/2026-12-03-indicacao-de-colegas.md) |
| 2026-12-03 | [O celular de teste do atendente volta](decisoes/2026-12-03-celular-de-teste.md) |
| 2026-12-03 | [O OneJur envia transmissões](decisoes/2026-12-03-transmissoes.md) |
| 2026-12-03 | [Os lembretes de cobrança saem em nome do escritório](decisoes/2026-12-03-lembretes-de-cobranca.md) |
| 2026-12-05 | [Gestão geral primeiro](decisoes/2026-12-05-gestao-geral-primeiro.md) |
| 2026-12-05 | [O escritório começa sem módulo](decisoes/2026-12-05-escritorio-sem-modulo.md) |
| 2026-12-10 | [As regras de engenharia da reconstrução](decisoes/2026-12-10-regras-de-engenharia-da-reconstrucao.md) |
| 2026-12-10 | [O canvas do kit aprovado, e o aviso do OneJur não segura a tela](decisoes/2026-12-10-o-aviso-nao-segura-a-tela.md) |
| 2026-12-10 | [O segundo fator é obrigatório para todas as pessoas de um escritório](decisoes/2026-12-10-segundo-fator-obrigatorio.md) |
| 2026-12-10 | [A recuperação do acesso](decisoes/2026-12-10-recuperacao-do-acesso.md) |
| 2026-12-10 | [O cadastro só por convite até haver preço](decisoes/2026-12-10-cadastro-por-convite.md) |
| 2026-12-10 | [O que fica da cobrança herdada](decisoes/2026-12-10-o-que-fica-da-cobranca.md) |
| 2026-12-10 | [O módulo é dado pelo operador até depois do lançamento](decisoes/2026-12-10-modulo-dado-pelo-operador.md) |
| 2026-12-10 | [Os direitos do titular e a guarda dos dados](decisoes/2026-12-10-direitos-do-titular-e-guarda.md) |
| 2026-12-10 | [A visita de suporte a uma agência pede a autorização dela](decisoes/2026-12-10-visita-a-agencia.md) |
| 2026-12-10 | [O operador só lê o conteúdo de um escritório numa visita autorizada](decisoes/2026-12-10-operador-so-le-em-visita.md) |
| 2026-12-10 | [Dados de teste só se apagam num escritório de teste](decisoes/2026-12-10-dados-de-teste.md) |
| 2026-12-12 | [Os avisos do processo fora da janela de 24 horas](decisoes/2026-12-12-avisos-fora-da-janela.md) |
| 2026-12-15 | [O WhatsApp Web no piloto, e o número do OneJur só para a equipe](decisoes/2026-12-15-whatsapp-web-no-piloto.md) |
| 2026-12-15 | [O histórico do DJEN de uma ação importada, pedido e lido inteiro pelo OneJur](decisoes/2026-12-15-historico-do-djen-automatico.md) |
| 2026-12-15 | [A credencial do MNI no cofre, do escritório como entidade, nunca de um advogado](decisoes/2026-12-15-credencial-do-mni.md) |
| 2026-12-15 | [O primeiro escritório, o de Goiânia, de passageiros e consumo, nos tribunais de todo o Brasil](decisoes/2026-12-15-primeiro-escritorio.md) |
| 2026-12-15 | [O módulo Direito do Passageiro depois de ir ao ar](decisoes/2026-12-15-modulo-de-passageiros-depois-do-ar.md) |
| 2026-12-15 | [O primeiro escritório em cortesia até ir ao ar](decisoes/2026-12-15-cortesia-no-piloto.md) |
| 2026-12-15 | [Os dados reais do piloto no projeto gratuito, com o risco aceito](decisoes/2026-12-15-dados-reais-no-projeto-gratuito.md) |
| 2026-12-16 | [Fora da produção, os simuladores só no escritório em que o operador os liga](decisoes/2026-12-16-simuladores-pelo-operador.md) |
| 2026-12-16 | [O Gemini onde a Anthropic não atende, como o áudio do WhatsApp (D26)](decisoes/2026-12-16-gemini-no-audio.md) |
| 2026-12-16 | [Remarketing, o nome do que o plano chamava de Retomadas](decisoes/2026-12-16-remarketing.md) |
| 2026-12-18 | [As Reuniões do mês e as indicadas a colegas no Funil, com o desenho do funil mantido (D37)](decisoes/2026-12-18-reunioes-e-indicadas-no-funil.md) |
| 2026-12-18 | [No Projudi do TJBA, a extensão e o navegador do OneJur, com o risco aceito](decisoes/2026-12-18-protocolo-na-tela-do-tjba.md) |
| 2026-12-18 | [O sistema de um tribunal sem cadastro, cadastrado pelo OneJur ao identificá-lo, no padrão do TJBA e com as formas ligadas](decisoes/2026-12-18-tribunal-cadastrado-ao-identificar.md) |

**Regras de produto que valem em tudo**

- Gestão geral primeiro: o núcleo nunca mostra como do OneJur o que vem de um módulo, e um módulo só aparece onde o escritório o tem e uma pessoa o escolhe.
- O que não precisa de uma pessoa, a IA do OneJur faz: uma tela não pede à pessoa uma tarefa que o OneJur pode fazer sozinho, e só pergunta o que só ela sabe ou decide. O trabalho do OneJur nunca aparece como tarefa do escritório, e o que ele gera ou decide diz que pode errar.
- Um WhatsApp por escritório, o número principal: pela API oficial (a Cloud API da Meta, em coexistência com o aplicativo do celular) ou, por escolha do escritório com o risco aceito, pelo WhatsApp Web no OpenWA da plataforma. O que pode ser enviado é decidido pelo banco: texto livre só nas 24 horas depois da última mensagem da pessoa, modelo aprovado fora delas, nunca a quem pediu para sair. O WhatsApp Web não tem modelos; quando o escritório o usa, como os avisos do processo chegam ao cliente fora dessas 24 horas é a decisão D55 (seção 11). Ao cliente, o OneJur se apresenta como o assistente virtual do escritório, nunca como a plataforma.
- A marca do escritório em tudo o que o cliente vê. Só português do Brasil.
- Texto para pessoas (site, app, e-mails, WhatsApp): simples, sem travessão, sem ponto de exclamação, sem emoji. Testes seguram a regra.
- Regras do domínio (foro, tipo de processo, prazo, Tema 1.417, contagem de causas por estado) são código puro, versionado e testado. A IA nunca decide uma regra.
- Toda execução de IA fica registrada: a tarefa, a versão das instruções, o modelo, o esforço, o hash da entrada, a saída e o custo; a entrada em si nunca é guardada, e por quanto tempo a saída fica é a decisão D10. Toda mudança grava um evento de auditoria.
- Privacidade: consentimento por finalidade, com o texto congelado; prazos de guarda; exportação e exclusão por pessoa; nenhum dado pessoal em registros ou mensagens de erro; nenhum rastreador na área logada nem nos links do cliente.
- Nenhuma senha de advogado é guardada fora das duas custódias da seção 6 (a autorização de assinatura em nuvem e o login de tribunal para o navegador do OneJur). Uma semente de segundo fator ou um arquivo de certificado de advogado nunca é guardado, nem dentro delas. Fora delas, o cofre guarda só o token de um fornecedor, salvo a credencial do MNI do escritório (a que o tribunal concede ao escritório como entidade, ou o e-CNPJ A1 do próprio escritório), por uma porta própria ([D53](decisoes/2026-12-15-credencial-do-mni.md), seção 6).
- No Direito do Passageiro: adultos vão ao juizado especial cível; um adulto acima do teto de 40 salários mínimos vai à vara cível sozinho; uma família com menor vai junta à vara cível. O foro padrão é o domicílio do passageiro; outro foro só numa cidade de aeroporto da viagem e com motivo registrado.

## 4. A jornada de um caso

O caminho de um caso, na ordem em que ele anda, para qualquer área. As linhas marcadas "módulo" são do Direito do Passageiro e só existem para o escritório que o tem. A coluna Fase diz em que fase da reconstrução (seção 9) cada etapa é construída.

| Etapa | O que o OneJur faz | Fase |
| --- | --- | --- |
| Atendimento | O cliente escreve no WhatsApp do escritório. O OneJur responde como o assistente virtual do escritório, segue o roteiro da área (ou o do módulo), pede os documentos e abre o caso; quando o assunto é de uma área que o escritório não atende, passa o contato de um colega cadastrado e registra a indicação. Na tela de atendimento, a equipe vê o que espera por ela, assume a conversa, anota, passa a outra pessoa, usa respostas prontas, deixa uma mensagem para depois e conversa nas salas da equipe. | F4 |
| Abertura do caso | O caso chega pela conversa e o OneJur o abre. Abrir à mão continua possível, como exceção, e a carteira que o escritório já tem entra pela importação. | F3, F4 |
| Pasta do cliente | Link do cliente por token, que começa pelos documentos: o que o OneJur lê neles já aparece nos dados da pessoa e dos filhos, marcado como lido do documento, e o cliente confere e completa o resto (estado civil, profissão); depois vêm o que aconteceu, o relato e os aceites. O escritório confere no Serpro o CPF de um adulto. A foto de um documento é medida na chegada (tamanho, nitidez, luz), e o cliente é avisado na hora se não dá para ler; o momento em que cada foto ou recibo chegou fica registrado como prova. | F3 |
| Conferência dos documentos | A IA confere cada documento que sabe ler (a identidade, o comprovante de endereço e os que a área pede; no módulo, o bilhete, o cartão de embarque e o recibo) e lê o que eles dizem da pessoa (nome completo, CPF, nascimento, nacionalidade, endereço) e, num bilhete, os trechos do voo. O OneJur aceita ou recusa; aceito, o que o documento diz entra no cadastro só onde nada estava escrito, e o caso diz que o OneJur pode ter lido errado. Um documento recusado é pedido de novo ao cliente pelo WhatsApp, com o motivo. | F3 |
| Assinatura do cliente | A procuração e o contrato saem dos modelos do escritório, com os dados do cliente, e vão para assinatura pela conta de assinatura do escritório (D4Sign ou ZapSign), pelo gov.br ou pelo e-Notariado. O PDF assinado vira documento aceito do caso. | F3 |
| Relato | O cliente manda áudio ou texto; a IA transcreve, propõe a ordem dos fatos e diz o que falta para a peça, e o link pergunta só isso; o cliente confirma ou diz o que está errado. O OneJur também pergunta na conversa, e a resposta ali vale. | F3 |
| O voo (módulo) | Cada trecho é conferido no registro oficial da ANAC (VRA); a FlightAware responde, a pedido, o que o VRA ainda não tem. Os METAR da REDEMET ficam guardados como prova. | F13 |
| A agência e a viagem (módulo) | A agência cadastra os passageiros e as viagens a partir dos documentos e manda o link do acordo. O OneJur acompanha os voos de quem concordou, manda a mensagem do dia da viagem e, num problema, o aviso do escritório; quando o passageiro diz sim, ele vira cliente do escritório com o que a agência tinha. O acompanhamento depende do monitor de voo contratado, e a primeira palavra a um passageiro real espera a liberação do operador e o parecer sobre captação. Os processos dos advogados do escritório contra companhias aéreas que o DJEN publica e que ainda não estão no OneJur viram casos. | F13 |
| Como o caso vai a juízo (módulo) | As regras planejam as ações: foro, juizado ou vara cível, família com menor junta, teto por autor, o Valor da Causa Pedido de cada autor (sem ele, o juiz define; rever é a D50), a triagem do Tema 1.417 (o risco de a suspensão nacional alcançar o caso, com o clima lido pelo OneJur). | F13 |
| Quem assina a ação | Em cada ação planejada, de qualquer área, o OneJur nomeia os assinantes inscritos na OAB do estado do tribunal. Sem nenhum, nomeia o primeiro assinante do escritório que ainda cabe nas 5 causas por ano naquele estado sem inscrição suplementar (Lei 8.906/1994, art. 10, § 2º), contando as ações protocoladas no ano, as planejadas de casos vivos e as do mesmo plano; a linha do tempo diz quando nomeou alguém de outro estado. O cartão Processos avisa quando mais uma causa torna a atuação habitual e pede inscrição suplementar. Sem ninguém que caiba, o caso espera "falta quem assina", com o motivo, e uma inscrição nova o acorda. | F6 |
| Reclamação administrativa (módulo) | O escritório registra o canal (Anac Passageiro, consumidor.gov.br, Procon, a companhia), o protocolo e o prazo de resposta. O OneJur não protocola nada lá. | F13 |
| A previsão (módulo) | Lê as decisões de casos como o dele, no recorte em que ele vai a juízo (2026-11-27). Nada com menos de cinco decisões vira taxa, e a previsão nunca serve para escolher juiz. | F13 |
| A peça | A IA escreve o primeiro texto a partir do modelo do escritório, sem receber os nomes das pessoas do caso, o CPF, o CEP, o telefone e o e-mail, que viram marcas e voltam depois. Só é aprovado o texto sem nada a completar e cujas citações estão todas na biblioteca conferida do escritório, ou cujas fontes fora dela um sócio ou um advogado assumiu para aquela versão; o que falta completar é respondido fora do texto, campo a campo, ou pedido ao OneJur. O advogado aprova na prévia o texto exato, ou direto no cartão da peça, ou devolve à IA com o que mudar; o OneJur aprova se o escritório deixou. O PDF sai no papel do escritório. As peças do processo (manifestação, juntada de documento, réplica, contrarrazões, embargos de declaração, recurso, cumprimento de sentença, pedido de levantamento, complementação do depósito) seguem o mesmo caminho, pedidas por uma pessoa ou pelo OneJur, com a recomendação de protocolar ou segurar e o motivo, e o advogado decide com o segundo fator. | F5, F6 |
| Modelo a partir de um documento | O escritório envia a petição, a procuração ou o contrato que já usa, em Word ou PDF. O OneJur mantém o texto do escritório, troca o que era do caso original pelas marcas que preenche em cada caso e mostra o que trocou e o que ainda parece ser do caso original; recusa com o motivo o que não serve e pergunta o que só o escritório sabe. A biblioteca é por área, e o que é do módulo só aparece com o módulo escolhido. | F5 |
| Dossiê | Documento do caso, com código público de verificação: quem é cada pessoa, o que fez no link, o que assinou, o que contou, o que foi tentado antes, as provas do momento e a versão do módulo; num caso de área, a área, o tipo, a parte contrária e o lugar dos fatos. Todo documento emitido leva no pé de cada página o código e a frase "Documento emitido por {escritório} pelo OneJur."; a peça em si é do escritório e não leva o nome da plataforma. | F3 |
| Pacote de protocolo | Os arquivos na ordem, com nomes simples, divididos pelo limite do sistema (Projudi, eproc, PJe), com o passo a passo do sistema. O sistema de cada ação é o que o OneJur define pelo tribunal e pelo tipo de processo, e o escritório o aprova ou recusa dizendo por quê. Onde o sistema recebe os arquivos já assinados (o Projudi do TJGO), o OneJur assina cada arquivo (`.p7s`) com a autorização em nuvem de um advogado da ação. O advogado protocola pela forma que escolheu (seção 6), e o recibo volta ao caso. | F6 |
| Carteira existente | Importação da planilha do sistema anterior (Excel ou texto), lida no navegador, com conferência linha a linha antes de gravar, e desfeita se preciso: nunca abre a mesma ação duas vezes, e desfazer remove só o que ninguém tocou. Os prazos em aberto do sistema anterior entram pela mesma página, e uma pessoa os confirma. | F3, F6 |
| Andamento e resultado | O processo é lido no tribunal pelo número: o Projudi do TJGO pelo webservice público; os outros tribunais por um agregador ainda a escolher (D32). O OneJur lê os andamentos e as palavras da sentença e registra cada fato da ação, e pergunta se uma decisão é a sentença só quando as palavras dela não dizem. O valor devido de uma condenação é atualizado pelas taxas do Banco Central e, contra o que foi depositado, o OneJur diz o próximo passo. Quando todas as ações foram arquivadas e o dinheiro liberado foi recebido, ele encerra o caso. | F6 |
| Publicações | O DJEN é lido por inscrição na OAB de cada advogado, com uma leitura de IA por publicação. Com certeza e o texto inteiro, o OneJur tria (prazo, audiência, decisão, pagamento, ciência, outro) e segue: conta o prazo, registra a audiência, avisa o cliente; sem certeza, uma pessoa tria. O advogado a quem a publicação foi dirigida dá ciência ou corrige a triagem, e a ciência é pedida até ser dada. | F6 |
| Prazos | Contados pela regra sobre o calendário do tribunal (dias úteis, recesso, suspensões), confirmados por uma pessoa ou pelo OneJur; o OneJur lê o prazo de uma publicação triada como prazo. As sessões de julgamento entram com o limite para pedir sustentação oral, contado pela regra do tribunal. | F6 |
| Audiências | Registradas com o fuso do tribunal, a modalidade, o local ou o link e quem vai; escritas na agenda Google do escritório; o OneJur lê a audiência de uma publicação triada como audiência. Dois dias úteis antes, quem vai recebe por e-mail e WhatsApp o guia da audiência (o resumo, os fatos que o cliente confirmou, os documentos, o piso de acordo do escritório e a leitura da IA: defesas prováveis, perguntas ao cliente, pontos de atenção, acordo); passado o horário, o OneJur pede o resultado. | F6, F7 |
| Avisos ao cliente | Pelo WhatsApp do escritório, sem pedir aceite antes: o lembrete de audiência (um mês, uma semana, um dia, no dia), a audiência que mudou, a ação protocolada, o andamento a cada quinze dias, o alerta contra o golpe do falso advogado no dia em que um pagamento é triado, o documento a reenviar com o motivo. Todo aviso diz no rodapé como parar; quem pede, no link, ao escritório ou respondendo SAIR, deixa de receber até pedir para voltar. No link, o cliente vê o processo e a próxima audiência. | F4 |
| O que precisa de alguém hoje | O Hoje e o cabeçalho mostram a cada pessoa só o que ela faz ou decide, lidos das mesmas linhas, e o que o OneJur fez. | F7 |

**O OneJur leva o caso adiante sozinho.** Quando um caso tem o que as ações pedem, o OneJur cria as ações, nomeia quem assina, pede a peça à IA, aprova o texto se ele passa pelo portão, pede o pacote e assina os arquivos, cada passo como o escritório deixou. O topo do caso diz com quem ele está (o cliente, o escritório, o OneJur, o tribunal), por quê e desde quando. O caso e o início acompanham o OneJur sozinhos: um cartão abre quando algo chega para o escritório decidir ali e fecha quando está feito. Quando o OneJur para, o caso diz o que ele espera e quem resolve. Nada que uma pessoa desfez é refeito.

**Em volta do caso**

| Parte | O que o OneJur faz | Fase |
| --- | --- | --- |
| O trabalho do dia | O Hoje mostra a cada pessoa só o que ela faz ou decide (Atrasado; Hoje e próximos dias; O OneJur precisa de você; Para conferir, que aparece mas não conta), o que o OneJur fez e a agenda, e resume a noite num botão; o número do cabeçalho e a lista leem as mesmas linhas e nunca discordam. A Agenda junta prazos, audiências, sessões, publicações e reuniões, por pessoa, com o link para outras agendas e o e-mail da manhã. As Aprovações reúnem o que o escritório pediu para conferir. O Trabalho do OneJur conta o que ele fez, só os atos que ficaram. | F7 |
| Atendente | A página de quem gerencia o atendimento: o perfil do atendente, as áreas e os colegas a quem ele indica, as mensagens do escritório, o que o OneJur faz sozinho na conversa e os horários de reunião de cada advogado. O celular de teste simula só a conversa. | F4 |
| Reunião com o advogado | O cliente marca pela conversa: o OneJur oferece três horários tirados do sistema (as horas do advogado menos reuniões e audiências), lembra na véspera, e o advogado decide depois no cartão (seguir, remarcar, faltou, encerrar). Um pedido de falar com o advogado antes de seguir pausa o caso, que não pede nada ao cliente enquanto isso; os avisos do processo continuam. | F4 |
| Pessoas | As pessoas com quem o escritório fala, com o ponto do funil e o estado do cliente, a busca e, por pessoa, a exportação e a exclusão (LGPD). | F3 |
| Financeiro | Os livros do escritório, abertos por escolha dele: lançamentos, conciliação pelo extrato, contas a pagar e a receber, honorários e custos de cada caso, a divisão de um valor liberado e a prestação de contas ao cliente, recibos com código, relatórios, o fechamento do mês e o pacote do contador; os lembretes de cobrança em nome do escritório. Os sócios veem e configuram e dão a outras pessoas "Vê", "Lança e concilia" ou "Configura", com o segundo fator; as demais leem os custos dos casos; uma visita de suporte não vê nada dos livros. | F10 |
| Gestão e equipe | Tarefas e POPs (o OneJur aplica o POP de abertura de caso), Números, Controladoria e Metas, o Time (vínculos, admissão pelo documento, saída e fim do acesso), a Folha, as Vagas com página pública e currículos lidos pelo OneJur (nada que a Lei 9.029/1995 e a LGPD proíbem chega à IA, e só uma pessoa move um candidato), o resumo semanal. | F11 |
| Marketing | O Funil, desenhado como funil, cujos cartões o OneJur move pelo que a conversa registra; o Remarketing, no horário; os Segmentos, que nunca levam menor, quem recusou marketing, quem foi apagado ou caso de teste; a origem do lead e o pedido de indicação quando o cliente confirma que o dinheiro chegou; os Resultados por canal, com os custos; o Conteúdo, com a semana planejada, escrita no tamanho que cabe e desenhada nas Artes, que o advogado aprova; o site de cada escritório, montado e publicado pelo OneJur, sem formulário, cookie ou rastreador; o Radar, com contagens públicas por estado. Anúncios, formulários, o envio de transmissões e a publicação pela Meta esperam o app da Meta e o parecer sobre captação e publicidade. | F12 |

**Cobertura do fluxo do escritório de referência.** Os mapas de fluxo do escritório que serviu de referência (`attachments/fluxo_geral.md`, `fuxo_passageiros.md`, fora do repositório), comparados ao que o OneJur faz:

| Etapa do fluxo | No OneJur |
| --- | --- |
| Lead e marketing (tráfego, conteúdo) | A origem do lead, o Funil, o Remarketing, o Conteúdo com as Artes e o site do escritório (F12, depois de ir ao ar); os anúncios esperam o app da Meta e o parecer. |
| Atendimento (script, follow-up, "não tem direito") | O atendente de IA, com o roteiro de cada área e a indicação a colega (F4); a qualificação do caso do passageiro (F13); o seguimento de quem parou, no Remarketing (F12). |
| Contratação (procuração, contrato, dados, documentos, questionário, resumo dos fatos) | F3. O pagamento continua do escritório, pelo Pix ou pelo link dele; o OneJur lembra o cliente em nome do escritório (F10). |
| Reclamação administrativa | O registro, no módulo (F13). |
| Petição inicial (fatos, direitos, pedidos, documentos na vertical, em PDF, no tamanho e na ordem) | F5, com o pacote em F6. |
| Distribuição (PJe, eproc, e-SAJ, Projudi) | O pacote para Projudi, eproc e PJe e as três formas de protocolar (F6). O e-SAJ tem só passos genéricos; os passos próprios dele ficam para depois de ir ao ar, se um escritório precisar. |
| Acolhimento (número do processo, audiência na agenda, lembretes, alerta de golpe) | F6, F4 e F7. |
| Analisar publicações e prazos | F6. |
| Acompanhamento (andamento ao cliente) | A cada quinze dias (o fluxo pedia uma vez por mês), em F4; o pedido de indicação, em F12. A pesquisa de satisfação não está no plano. |
| Audiência (resumo para o audiencista, valor para acordo) | O guia da audiência, com o piso de acordo do escritório e a leitura da IA, e o pedido do resultado (F6). |
| Sentença e recursos (embargos, recurso inominado, contrarrazões, réplica) | Os prazos, as publicações, as sessões de julgamento, o resultado e as peças do processo (F5 e F6). |
| Balcão virtual | Não está no plano. |
| Financeiro (receber, pagar cliente) | Os livros, a divisão de um valor liberado, o repasse lido no extrato e a prestação de contas ao cliente (F10); o OneJur calcula e avisa, e nunca recebe nem paga. |
| Resumo semanal de cada etapa | O resumo semanal (F11), o e-mail da manhã e o resumo da noite (F7). |
| Direito do Passageiro (mensagens no dia do voo, verificação de atraso) | A conferência do voo, o acompanhamento das viagens e a mensagem do dia da viagem (F13), atrás da liberação do operador; o passageiro que cadastra a viagem antes de voar fica para depois de ir ao ar. |

## 5. O que o OneJur decide sozinho

Cada decisão abaixo tem três modos, escolhidos em `/settings/autonomia` com o segundo fator por um sócio (num escritório sem sócio, por quem gerencia a conta): **o OneJur decide sozinho** (o padrão da plataforma), **o OneJur decide e uma parte espera a conferência de uma pessoa**, ou **uma pessoa decide**. O operador pode segurar uma decisão em todos os escritórios quando a medida dela cai. Toda decisão do OneJur fica na linha do tempo do caso e na auditoria como do OneJur, e o que ele gera ou decide diz na tela, ao lado, que ele pode errar e o que conferir: a ação que ele criou, o sistema do tribunal que ele definiu, os dados que ele leu dos documentos, o prazo, a audiência, a classificação de uma publicação, a decisão do Tema 1.417, a peça e a petição que ele aprovou. Ao lado das decisões que são atos do advogado, a tela cita a Recomendação n. 001/2024 do Conselho Federal da OAB, item 3.1, e lembra que quem assina responde pelo que for protocolado. A decisão de um sócio ou de um advogado sempre vale sobre a do OneJur.

São 25 decisões, agrupadas pela etapa do caso em que agem. As duas do Direito do Passageiro só aparecem a quem tem o módulo, num grupo depois das etapas.

| Etapa | Decisão (como a tela diz) | O que o OneJur faz sozinho |
| --- | --- | --- |
| Atendimento | Responder o cliente na conversa | Responde pelo WhatsApp o que o cliente escreve (dúvidas sobre o caso, o link, os documentos); nunca promete resultado, valor ou prazo, nem dá parecer. Chama uma pessoa quando o cliente pede um advogado, reclama ou pergunta o que os dados do caso não respondem. Quem escreve numa conversa passa a responder por ela, e o OneJur só volta quando a pessoa devolve. |
| Atendimento | Mover o cartão no funil | Nas áreas com etapas do escritório, lê a conversa e move o cartão para a etapa que ela mostra, com o trecho que mostra. |
| Atendimento | Abrir o caso pela conversa | Quando o cliente termina o roteiro da área, abre o caso com o que ele contou e envia na mesma conversa o link com os próximos passos. |
| Atendimento | Enviar o link ao cliente | Envia o link pela conversa a cada adulto do caso que escreveu nas últimas 24 horas, uma vez por pessoa e nunca a quem pediu para não receber mensagens; quem não escreveu nesse tempo recebe assim que escrever. |
| Documentos | Enviar a procuração e o contrato para o cliente assinar | Quando o cliente avisa no link que terminou, emite a procuração e o contrato dos modelos do escritório e os envia para assinar, pela conta de assinatura do escritório ou pelo gov.br no próprio link. A procuração usa o modelo da plataforma quando o escritório não tem o seu; o contrato só vai se o escritório tiver o seu modelo, porque os honorários são do escritório. O protocolo espera a procuração assinada. |
| Documentos | Aceitar ou recusar os documentos do cliente | Aplica a conferência da IA (se é o documento pedido, se está legível e se é da pessoa); o cliente lê o motivo da recusa no link. Os documentos que a IA não sabe ler esperam uma pessoa. |
| Documentos | Mandar a ordem dos fatos ao cliente | Põe no link a ordem dos fatos que a IA organizou, e o cliente confirma ou diz o que está errado. |
| Processos | Criar as ações do caso | Quando o caso tem o que as ações pedem, cria as ações como as regras planejam, com o Valor da Causa Pedido do escritório (sem ele, a ação vai sem valor e o juiz define). Assinam os advogados escolhidos que têm inscrição na OAB do estado de cada ação; sem nenhum, o primeiro que ainda cabe nas 5 causas do ano naquele estado sem inscrição suplementar (seção 4, "Quem assina a ação"); as ações que uma pessoa apagou não são criadas de novo. |
| Processos | Definir o sistema do tribunal de cada ação | Define o sistema (Projudi, PJe, eproc, e-SAJ) pelo que o tribunal publica, e o pacote segue com ele; o escritório pode recusar o sistema de uma ação, dizendo por quê. |
| Processos | Pedir a peça à IA | Pede o primeiro texto do modelo padrão do escritório para cada ação planejada; uma peça que uma pessoa recusou ou de que desistiu não é pedida de novo. |
| Processos | Aprovar o primeiro texto da peça | Aprova o texto da IA quando todas as citações estão na biblioteca conferida e nada ficou a completar, e gera o PDF da petição. Um texto que um advogado editou ou mandou ajustar é aprovado por um advogado. |
| Protocolo | Montar o pacote de protocolo | Quando a peça vira a petição, pede o pacote com ela e os documentos aceitos, nunca o contrato do escritório. O pacote espera enquanto falta um documento aceito ou o sistema do tribunal, enquanto o escritório segura o caso e enquanto falta o aceite do cliente para a vara cível. |
| Protocolo | Assinar os arquivos do protocolo | Onde o sistema recebe arquivos já assinados, assina cada arquivo com a autorização em nuvem de um advogado que assina a ação; sem autorização em vigor, espera. |
| Protocolo | Protocolar a ação no tribunal | Com o pacote pronto, protocola pelo canal oficial do próprio tribunal, sem a senha de nenhum advogado, e anexa o recibo com o número do processo; num caso de teste, no tribunal de teste. Um envio sem resposta nunca é repetido sozinho: um advogado confere no sistema do tribunal antes. Enquanto o tribunal não libera o canal, o protocolo é do advogado, pela forma que ele escolheu. |
| Publicações | Triar as publicações | A IA lê cada publicação e diz o que ela é; com certeza e o texto inteiro, essa é a triagem, e o OneJur segue (registra a audiência, conta o prazo, avisa o cliente). O advogado a quem ela foi dirigida dá ciência ou corrige; sem certeza, uma pessoa tria. |
| Publicações | Propor o prazo de uma publicação | Lê quantos dias o texto dá e para fazer o quê, e propõe o prazo contado pela regra, só quando o texto não deixa dúvida. |
| Publicações | Registrar a audiência de uma publicação | Lê o dia, a hora, o tipo e o modo da audiência e a registra na agenda, com o calendário do escritório e os avisos ao cliente, só quando o texto não deixa dúvida; uma audiência remarcada ou cancelada fica com uma pessoa. |
| Publicações | Confirmar os prazos | Confirma cada prazo no dia que a regra contou, sempre pelo dia mais cedo quando a contagem supôs algo; o que pede nova conferência fica com uma pessoa. |
| Resultado | Registrar o resultado das ações | Lê os andamentos e as palavras da sentença e registra cada fato da ação, marcado como do OneJur. |
| Resultado | Encerrar o caso | Quando todas as ações foram arquivadas e o dinheiro liberado foi recebido, encerra o caso e pede a ciência dos advogados. |
| Financeiro | Lançar as linhas do extrato | Lança como suas, marcadas como do OneJur, as linhas do extrato que as regras não decidiram e que ele entende com certeza; as outras ficam como sugestão para uma pessoa. |
| Financeiro | Emitir o recibo e a prestação de contas ao cliente | Emite o recibo quando uma conta do cliente é recebida e a prestação de contas quando a parte dele é repassada: documentos do escritório, com código, no link do cliente. |
| Biblioteca | Montar o modelo a partir do documento do escritório | Confere o documento que o escritório já usa, recusa com o motivo o que não serve, pergunta o que só o escritório sabe e salva o modelo, que passa a ser usado. Espera uma pessoa quando o texto ainda parece ter algo do caso original ou quando a própria IA pede para conferir um ponto. |
| Direito do Passageiro | Decidir entre protocolar ou segurar (Tema 1.417) | Segura no risco alto e protocola no médio, no baixo ou fora do tema; não decide quando a triagem não sabe dizer o risco. |
| Direito do Passageiro | Abrir o caso dos processos do DJEN | Abre o caso de cada processo dos advogados do escritório contra companhias aéreas que o DJEN publica e que ainda não está no OneJur, com os clientes e o processo; o escritório pode desfazer na importação. |

**O que continua sempre com uma pessoa:** dar ciência de uma publicação; devolver uma resposta da IA com o que mudar; aprovar um texto que um advogado editou; assumir uma fonte que a biblioteca não cobre; decidir protocolar ou segurar uma peça do processo (o advogado, com o segundo fator); escolher a forma de protocolar, aprovar cada lote que vai à tela do tribunal, digitar o código que o tribunal pede e confirmar o primeiro protocolo de cada sistema antes de qualquer coisa que possa enviar; confirmar um prazo trazido do sistema anterior; escolher outro foro; dividir uma família; mover um candidato numa vaga; e, pelo operador, liberar a primeira palavra a um passageiro real.

**As tarefas de IA.** São 51, cada uma com as suas instruções como dado: versões que o operador publica e que ninguém edita depois, e as de um módulo só chegam aos casos por uma versão publicada do módulo. Elas leem e conferem um documento, transcrevem e ordenam o relato e perguntam o que falta, escrevem e conferem a peça e os fatos da inicial que o cliente confere, fazem do documento do escritório um modelo, leem uma publicação, respondem um turno da conversa, escrevem o perfil e os roteiros de área do escritório, preparam o guia de uma audiência, resumem a noite, lançam as linhas do extrato, leem um currículo, escrevem a pauta do conteúdo e as páginas do site do escritório, entre outras. O modelo de cada tarefa é escolhido por um conjunto pequeno de avaliação, com dados inventados, e uma só chamada por conteúdo (um documento, uma publicação, um turno da conversa) responde tudo o que o OneJur precisa dele.

## 6. Assinatura, certificados e protocolo

- **Três formas de protocolar na tela do tribunal, à escolha do advogado** (2026-11-20, com o risco aceito no TJGO, no TJRJ e no TJSP), perguntadas no passo a passo do escritório e no de cada advogado:
  1. **o navegador do OneJur**, com o login de tribunal do advogado (nunca uma semente de segundo fator nem um certificado): o advogado aprova cada lote, e o OneJur lhe pergunta o código quando o tribunal pede;
  2. **a extensão do OneJur** ("OneJur · Protocolo nos tribunais"), na sessão do próprio advogado: o OneJur preenche e envia o lote que ele confirma;
  3. **à mão**, com o pacote e o guia do OneJur.
- **O OneJur aprende as telas sozinho.** Ele aprende as telas de um sistema no primeiro protocolo feito nele, nunca por um mapa feito por uma pessoa, e o advogado confirma esse primeiro antes de qualquer coisa que possa enviar. Antes do primeiro protocolo pelo navegador ou pela extensão num tribunal real, uma sessão com um advogado naquele sistema confere o login, o assinador, os limites reais de arquivo e o tipo de cada arquivo.
- **Só o lote aprovado, e nunca duas vezes.** O OneJur só envia o lote que um advogado aprovou. Um envio cujo resultado não se sabe nunca é repetido sozinho, e um pacote que pode já estar no tribunal nunca é dito pronto.
- **As regras escritas de cada tribunal vêm antes.** Os atos do tribunal são lidos antes de a tela dele ser automatizada (TJGO, Res. 59/2016, art. 11; TJRJ, Ato 9/2010; TJSP, Res. 963/2025, art. 18, I). A Portaria CNJ 316/2024, art. 9, permite a um tribunal bloquear o advogado; nenhuma forma se disfarça nem contorna uma restrição do tribunal (§ 1º, V): o navegador abre por lote, sem disfarce, sem resolver captcha e sem proxy, e um captcha para o lote. Uma automação que uma regra escrita do tribunal ou do CNJ proíbe não é construída; onde a hostilidade é só uma previsão, ela pode ser (2026-10-15).
- **O PJe.** O navegador do OneJur não protocola no PJe, que só assina com o certificado, no PJeOffice do advogado (Res. CNJ 185/2013): num sistema em que se entra por certificado, a primeira forma não é oferecida.
- **O canal do próprio tribunal (MNI).** O cliente do MNI (`entregarManifestacaoProcessual`) entrega a petição, e depois as peças do processo, pelo canal oficial do tribunal, sem a senha de nenhum advogado, com um simulador onde o tribunal fica. A credencial do MNI (o identificador e a senha do manifestante, ou um certificado cliente) vai ao cofre só quando o tribunal a concede ao escritório como entidade (procuradoria): fica selada como conexão do escritório, por uma porta própria do cofre, a única que aceita o campo da senha do manifestante. Nunca é o login pessoal de um advogado: um tribunal cujo MNI pede o CPF e a senha do advogado fica fora até o dono decidir. O certificado cliente entra só se for o e-CNPJ A1 do próprio escritório ([D53](decisoes/2026-12-15-credencial-do-mni.md)). Uma credencial por tribunal serve todos os advogados do escritório: ela diz quem transmite, e cada petição vai assinada pelo seu advogado. Espera o acesso ao MNI do TJGO, com o ambiente de teste do Projudi.
- **A primeira custódia: a assinatura em nuvem.** O advogado autoriza o OneJur no PSC do próprio certificado ICP-Brasil em nuvem (o provedor credenciado pelo ITI), para um certificado do CPF que ele declarou, por no máximo sete dias. O OneJur guarda essa autorização selada, nunca o certificado, a chave nem os fatores que o desbloqueiam, e a usa só para o que foi declarado antes (os arquivos de um pacote de uma ação que o advogado assina). Os arquivos assinados só saem do OneJur pelas mãos do advogado que assinou. O advogado, um sócio ou quem gerencia o escritório encerra a autorização a qualquer momento; ela também acaba com a saída do advogado, pelo PSC ou se a plataforma mudar de endereço.
- **A segunda custódia: o login de tribunal.** Só para o navegador do OneJur, o advogado dá o seu login de tribunal, ele mesmo e com o segundo fator. O login fica selado no cofre como uma conexão desse advogado, nunca é lido pela leitura geral do cofre, é aberto só para um lote que ele aprovou, e cada abertura fica registrada. O login é selado com uma chave pública: o app só sela, e só o processo do navegador de tribunal tem as chaves privadas que o abrem. O código que o tribunal pede é perguntado ao advogado a cada lote, vale por dois minutos e nunca passa pelo WhatsApp. O login acaba quando o advogado, um sócio ou quem gerencia o escritório o encerra, quando o advogado sai e quando o tribunal o recusa.
- **Nada além disso.** Fora dessas duas custódias, nenhuma senha, semente de segundo fator ou arquivo de certificado de advogado é guardado. A semente e o arquivo do certificado nunca, nem pelo `pwd_authorize` opcional do PSC, que recolhe os fatores do titular.
- **Inventário de certificados.** Cada advogado declara o tipo de certificado com que assina em cada sistema, a validade e a última vez que conferiu que o computador assina lá. Nada do certificado em si.
- **Por que guardar o certificado não basta:** o PJe, a PDPJ e o eproc pedem segundo fator por aplicativo autenticador também a quem entra com certificado; o Projudi do TJGO manda um código por e-mail; a lei reserva a chave privada ao titular.
- **O tribunal de teste.** Num escritório marcado como de teste, o protocolo vai ao tribunal de teste, que responde as ações.

## 7. Modelo de negócio

- O OneJur cobra só a própria assinatura, pelo Asaas, em reais. As faixas são dados (a tabela de planos), com limites como processos ativos, áreas e números de WhatsApp, e a IA incluída como uma cota mensal por faixa; o monitor de voo do Direito do Passageiro é um recurso de faixa, se a D7 o mantiver (os adicionais, como o ONE o vendia, saíram em 2026-12-10). O que cada faixa inclui e os preços ainda não foram decididos (D7).
- Da cobrança, fica só a assinatura recorrente em reais no Asaas, com faixas como dado, cupons, Pix e cartão, carência, suspensão e cortesia do operador ([decisão de 2026-12-10](decisoes/2026-12-10-o-que-fica-da-cobranca.md)). Ela está construída e testada sobre o dublê do Asaas (F1); falta rodar no sandbox dele, que espera a conta do dono. Até haver preço, um escritório entra só [por convite do operador](decisoes/2026-12-10-cadastro-por-convite.md), e o módulo é [dado pelo operador](decisoes/2026-12-10-modulo-dado-pelo-operador.md) no dossiê do escritório, sem venda no checkout até depois do lançamento.
- **A IA é o custo que mais cresce.** Uma peça no Opus, com a biblioteca de 60 mil caracteres, custa cerca de US$ 0,15 a 0,42 em IA; um escritório que redige 500 peças por mês, com uma revisão cada, gastaria US$ 150 a 420 por mês só nas peças (estimativas do plano, sobre volumes supostos). Por isso o plano põe a cota por faixa no código desde a fase F2: aviso aos 80%; a parte usada aparece em porcentagem, nunca em dólares. O que acontece no limite é parte da D7, como configuração da faixa (a recomendação: o que ninguém espera aguarda, o que uma pessoa espera passa a uma pessoa, dito assim na tela). Os números, o que conta na cota e o comportamento no limite são do dono (D7).
- **O custo da plataforma**, antes da IA (estimativa do plano): com 5 escritórios, cerca de US$ 61 por mês, mais o servidor próprio; com 50, cerca de US$ 190 a 360; com 200, cerca de US$ 430 a 900, a conta menos confiável.
- **Âncora de preço:** o escritório de referência gastava cerca de R$ 2.000 por mês com o que o OneJur substitui.
- **Nunca:** pagamento atrelado ao resultado do processo, percentual de causa, cobrança do passageiro, uma cobrança criada pelo OneJur, nem em nome do escritório.

## 8. Fornecedores

Todo fornecedor fica atrás de um adaptador, com a versão real, um simulador e um teste de contrato, de modo que nenhuma tarefa de código espera uma chave, uma conta ou uma aprovação de fora. O que cada um ainda pede ao dono está na seção 10.

| Fornecedor | Para quê | Quem contrata |
| --- | --- | --- |
| Meta (WhatsApp Cloud API) | O número de cada escritório pela API oficial, e os modelos de aviso aprovados pela conta de cada escritório | O app é da plataforma; o número é do escritório |
| OpenWA (WhatsApp Web) | O número do escritório que escolheu esse caminho, com o risco aceito | A plataforma o roda no servidor próprio; o número é do escritório |
| Anthropic | Quase todas as tarefas de IA (Opus 5.5, Sonnet 5.5, Haiku 5.5) | Plataforma |
| Google Gemini | A transcrição de áudio (D26) | Plataforma |
| ZapSign, D4Sign | A assinatura do cliente; sem conta ligada, o gov.br no próprio link | Escritório |
| Serpro (Consulta CPF) | Conferir o CPF de um adulto | Plataforma |
| DJEN (CNJ) | As publicações, lidas por inscrição na OAB | Público, sem chave; lido do servidor próprio, com IP brasileiro |
| Projudi do TJGO (webservice público) | O andamento em Goiás | Público, sem chave |
| Judit, Escavador, Codilo | O andamento fora de Goiás, por um agregador a escolher (D32) | Plataforma |
| MNI dos tribunais | A entrega da petição pelo canal do próprio tribunal | O tribunal dá o acesso; a credencial que ele concede ao escritório como entidade fica no cofre, por uma porta própria, ou o e-CNPJ A1 do próprio escritório; nunca o login de um advogado (D53) |
| PSC (BirdID, SerproID e outros) | A assinatura em nuvem do advogado | O advogado (o certificado) e a plataforma (o cadastro como aplicação, com um certificado SSL ICP-Brasil do domínio) |
| Google Agenda | A agenda de audiências do escritório | Plataforma (o projeto) e escritório (a conta) |
| Banco Central | As taxas que atualizam o valor devido de uma condenação | Público |
| OAB e IBGE | Os números públicos do Radar (advogados por seccional, população) | Público |
| ANAC (VRA) | O registro oficial dos voos (módulo) | Público |
| FlightAware (AeroAPI) | O voo recente ou no exterior e o acompanhamento das viagens (módulo) | Plataforma |
| REDEMET | Os METAR dos aeroportos (módulo) | Plataforma |
| Google PageSpeed | O diagnóstico do site do escritório (opcional) | Plataforma |
| Asaas | A assinatura do OneJur | Plataforma |
| Resend | Os e-mails, inclusive os do login | Plataforma |
| Supabase (São Paulo) | Banco, login, arquivos e o aviso às telas de que algo mudou | Plataforma |
| Vercel (São Paulo) | O app e o site público | Plataforma |
| Servidor próprio (em Campinas) | O trabalhador de fundo, o navegador de tribunal e a parte que desenha PDFs, papéis timbrados, artes e sites; o OpenWA | Plataforma |
| Um armazenamento S3 de outro fornecedor, nunca a Cloudflare | A cópia noturna cifrada do banco e a cópia dos arquivos (D46) | Plataforma |
| Chrome Web Store | A extensão de protocolo, publicada sem aparecer na busca da loja (D33) | Plataforma |
| DataForSEO | A procura no Google, para o Radar e o Conteúdo, depois de ir ao ar (D38) | Plataforma |

## 9. Onde está o desenvolvimento

**A reconstrução começou em 2026-12-08.** Nesse dia o ONE saiu do ar e o OneJur começou a ser reconstruído do zero, num repositório privado novo (`onedeveloperapp/onejur`), pelo plano escrito no mesmo dia a partir da revisão de arquitetura de 2026-12-08, dos inventários de cada domínio do ONE e dos itens que as frentes antigas deixaram em aberto. O alvo é a paridade com o que o ONE fazia em 2026-12-08, mais esses itens, reescritos para a versão nova; trabalho novo além disso, só depois de o OneJur estar no ar.

**As decisões de 2026-12-08** são de quem conduz o desenvolvimento, e o plano não as reabre:

1. Reconstruir do zero num repositório privado novo; o produto passa a se chamar OneJur, nome definitivo, nesta grafia.
2. Tempo não é restrição. Importam a eficiência (menos viagens ao banco, menos JavaScript, menos trabalho ocioso, um banco pequeno), a qualidade e a experiência de cada pessoa.
3. Não há piloto. O sistema antigo saiu do ar e nenhum dado passa para o OneJur.
4. O que estava em aberto nas frentes antigas é reescrito para a versão nova; trabalho novo além da paridade e desses itens, só depois de ir ao ar.
5. Nenhuma conta paga para construir: um projeto gratuito do Supabase em São Paulo serve ao desenvolvimento. O Supabase Pro entra só antes do primeiro escritório real, e o Vercel Pro antes de o OneJur ser hospedado. Dois gastos da construção que a decisão não nomeia ficam para o usuário confirmar: a API de IA para os conjuntos de avaliação e as instruções em sombra (U7 do plano) e uma versão hospedada de prévia desde F3, para os fornecedores em sandbox (U8).
6. O servidor próprio em Campinas, dividido com outro produto, recebe o trabalhador de fundo e o navegador de tribunal.

**O que fica igual.** As decisões de produto das seções 3 a 6; o Supabase, a Vercel e o servidor próprio; o isolamento de cada escritório no banco, com dois escritórios em todo teste; as regras como código puro; todo fornecedor atrás de um adaptador com simulador e teste de contrato; reservar antes de enviar, para que nada saia duas vezes; a auditoria na mesma transação do ato; o cofre; a autonomia por escritório; o módulo versionado como dado.

**O que muda, e o que a pessoa sente.**

- As telas são montadas no servidor, sem MUI, com um teto de JavaScript por página: a página do cliente com até 150 kB, contra 469 kB no ONE; o caso e o atendimento com a moldura mais 120 kB, contra 758 e 689 kB.
- As telas se atualizam sozinhas quando um dado muda, relendo só a parte que mudou. Uma parte que falha diz que falhou e oferece tentar de novo, sem derrubar a tela; um número que não pôde ser lido nunca aparece menor; nada digitado se perde.
- O estado de cada caso (com quem está, por quê, desde quando) e o que espera cada pessoa são gravados quando mudam. O número do cabeçalho e a lista do Hoje leem as mesmas linhas e nunca discordam. O topo do caso é recalculado pela regra única quando o caso muda (enquanto isso, diz que está atualizando), e tudo é conferido de hora em hora.
- O trabalho que uma pessoa espera começa em cerca de um segundo (até 2 s se o banco não puder acordar o trabalhador), numa fila única servida por um trabalhador no servidor próprio, nunca dentro de uma tela; só uma resposta curta de IA que a pessoa acompanha na tela sai pela própria tela, com a cota reservada antes. Se o trabalhador para, a tela diz que o OneJur está atrasado, e a resposta ao cliente no WhatsApp, a conferência de documentos e os avisos esperam na fila até ele voltar, com alerta ao operador em até 15 minutos.
- A segurança fica no banco: o segundo fator é exigido pelo banco para ler os dados do escritório de quem já o tem, o operador age num papel só dele e com o segundo fator, e a visita de suporte só lê.
- A equipe atende na tela do próprio OneJur desde o primeiro escritório, sem painel de fora.
- A IA tem uma cota mensal por faixa, uma chamada por conteúdo e as instruções guardadas em cache, que custam menos.
- As cópias do banco ficam fora do fornecedor, com um ensaio de restauração por mês.

**As fases.** A unidade é o dia de frente, como nas fontes do plano: um dia de trabalho do desenvolvedor com o Claude numa frente, a sessão escrevendo e o desenvolvedor revisando, rodando as verificações e caminhando o que ela entrega. Cerca de 35% de cada dia de frente é a verificação do desenvolvedor, que não se divide entre sessões. Todos os números são estimativas.

| Fase | O que entrega | Dias | Vai ao ar primeiro |
| --- | --- | ---: | :---: |
| F0 | Fundação: o banco, o servidor, a fila e o trabalhador, as marcas que atualizam as telas, os mecanismos comuns (o que espera uma pessoa, o que o OneJur fez, o sino, o e-mail, os arquivos, a auditoria), o kit de telas, a CI, as medidas que decidem o desenho | 55 a 86,5 | sim |
| F1 | Identidade, escritório, operador e a assinatura do OneJur: a conta com segundo fator, o escritório e a equipe, os passos a passo, as configurações, o cofre e o mecanismo das custódias, o checkout no Asaas, o console do operador e a visita de suporte | 39,5 a 64,5 | sim |
| F2 | O núcleo da IA: o executor, as tarefas e as instruções como dado, o custo por escritório, a cota por faixa, as aprovações, o que o OneJur decide sozinho, o módulo versionado | 19 a 29,5 | sim |
| F3 | Casos, pessoas, documentos e a página do cliente: abrir e conduzir o caso, os documentos lidos e conferidos, o relato, as assinaturas, os documentos emitidos, a lista, a importação da carteira, Pessoas | 33 a 53,5 | sim |
| F4 | Atendimento e WhatsApp: a API oficial e o OpenWA, o atendente de IA, o encaminhamento por área e o caso aberto pela conversa, os documentos pedidos na conversa, os avisos ao cliente com SAIR, a tela de atendimento, as salas, a reunião com pausa, a página Atendente | 30 a 45 | sim |
| F5 | Peças e biblioteca: a peça escrita pelo OneJur, o portão, a aprovação, a peça no papel do escritório, as peças do processo, a biblioteca e os modelos feitos de um documento | 23 a 35 | sim |
| F6 | Tribunais, publicações, prazos, audiências e protocolo: a referência dos tribunais, quem assina em cada estado, o DJEN, os prazos pela regra, as audiências e as sessões, o andamento e o resultado, o pacote, a assinatura em nuvem e as três formas de protocolar | 29 a 53 | sim |
| F7 | O trabalho do dia: o Hoje, o cabeçalho, a Agenda, as Aprovações, o Trabalho do OneJur | 9 a 14,5 | sim |
| F8 | O site público e a marca: as páginas legais, o contato, a ajuda e o blog, o logo provisório, o nome em todos os textos | 19,5 a 31 | sim |
| F9 | Ir ao ar: produção e homologação em São Paulo, a entrega do app e do trabalhador juntos, as cópias e o ensaio de restauração, os alertas, a primeira integração com os fornecedores reais, a saída da carteira inteira, a caminhada cronometrada, a lista de ir ou não ir | 14 a 24 | sim |
| F10 | Financeiro: os livros, os honorários e custos do caso, o dinheiro do cliente, os relatórios e o fechamento, o contador, os lembretes de cobrança | 20,5 a 31 | depois |
| F11 | Gestão e equipe: Tarefas e POPs, Números, Controladoria e Metas, o Time, a Folha, as Vagas, o resumo semanal | 18,5 a 29 | depois |
| F12 | Marketing e CRM: Funil, Remarketing, Segmentos, a origem do lead e o pedido de indicação, os Resultados por canal, o Conteúdo com as Artes, o site de cada escritório, o Radar | 19,5 a 29 | depois |
| F13 | O módulo Direito do Passageiro: os fatos e as regras do caso do passageiro, os voos, a entrada do passageiro na conversa, a abertura pelo DJEN, o acompanhamento das viagens, a agência parceira, o mercado e a previsão | 36,25 a 56,75 | o dono decide (D42) |
| | **Paridade completa** (mais cerca de 9,5 a 14,5 por correr F10 a F13 com um escritório no ar) | **365,75 a 582,25** | |

**O que vai ao ar primeiro: F0 a F9** (271 a 436,5 dias de frente). É o menor conjunto com que um primeiro escritório real trabalha os seus casos de ponta a ponta:

- o cliente escreve no WhatsApp do escritório, e o OneJur atende como o assistente virtual do escritório, encaminha pela área e abre o caso (F4, F3);
- os documentos são lidos e conferidos pelo OneJur, e a procuração sai no papel do escritório para o cliente assinar (F3, F2);
- o relato vem antes da peça; a peça é escrita pelo OneJur, revisada pelo advogado ou aprovada pelo OneJur, conforme a autonomia que o escritório escolheu, e emitida no papel do escritório (F5);
- o pacote é montado para o sistema do tribunal, e o advogado protocola pela forma que escolheu: à mão, com o guia, desde o primeiro dia; com o navegador do OneJur ou com a extensão, depois de a primeira tela de cada sistema ser aprendida com o advogado confirmando antes de qualquer coisa que possa enviar (F6);
- as publicações chegam pelo DJEN, os prazos são contados pela regra e confirmados, as audiências vão para a agenda e o cliente é avisado, também fora da janela de 24 horas, pelo caminho da D55 (F6, F4, F7);
- a equipe trabalha pelo Hoje, pela Agenda e pelas Aprovações; o escritório assina o OneJur; o site e os textos legais existem; a produção tem cópias e alertas (F7, F1, F8, F9).

Esse primeiro escritório ainda não tem os livros (as seções de dinheiro da página do cliente e o estado do cliente pelos livros ficam escondidos enquanto os livros não forem abertos, como no ONE, onde abri-los já era escolha do escritório) nem o cartão "Valores em atraso" do Hoje; as Tarefas e os POPs, os Números, a Controladoria e as Metas, o Time (vínculos, admissão pelo documento, saída marcada com o fim do acesso), a Folha, as Vagas e o resumo semanal de segunda; o marketing (o Funil, as Retomadas, os Segmentos, os Resultados por canal, o Conteúdo, o site do escritório, o Radar geral e o pedido de indicação no encerramento); nem o módulo de passageiros, salvo a decisão D42, e mesmo com ela a previsão no topo do caso chega semanas depois de ir ao ar. Sem as Retomadas, o OneJur não escreve de novo a quem parou de responder no meio do atendimento ou da entrevista até F12. A saída da carteira inteira (sair do OneJur é um direito) entra em F9, com clientes, casos, processos, prazos, audiências e o índice dos documentos; as folhas dos livros e do módulo chegam com F10 e F13. Enquanto cada fornecedor espera, o primeiro escritório também não tem a conferência do CPF no Serpro, a agenda Google sem pedir a permissão de novo a cada sete dias nem a assinatura em nuvem dos arquivos do pacote (onde o tribunal pede o arquivo assinado, o advogado assina cada arquivo no próprio assinador); e os avisos do processo fora da janela de 24 horas chegam pelo caminho que a D55 escolher (seção 10).

**Depois, nesta ordem:** F10, porque o estado do cliente, os lembretes de cobrança e as seções de dinheiro do link dependem dos livros; F11, porque a folha escreve contas pelos livros; F12, porque os Resultados por canal leem os livros e boa parte do marketing espera o app da Meta e o parecer de qualquer forma; F13. Se o primeiro escritório litiga passageiros, o núcleo de F13 (cerca de 18,5 a 29,5 dias: os fatos e as regras do caso, os voos pelo VRA e pela FlightAware a pedido, a entrada do passageiro na conversa, a abertura pelo DJEN e o conteúdo do módulo como versão 1) entra antes de F9, e a agência, o acompanhamento das viagens e o mercado vêm logo depois; a recaptura do mercado roda na produção a partir de F9, e por isso a previsão chega semanas depois de ir ao ar. Os livros podem vir antes de F9, se o primeiro escritório pedir (D20). A recomendação do plano é ir ao ar com F0 a F9: o primeiro escritório real valida meses antes o que o OneJur vende, e as medidas que só ele dá (o custo de IA por tarefa, os volumes por dia) fixam a cota de IA e o tamanho do banco antes do segundo.

**O calendário** (estimativa, refeita depois de F0 e de F1, com a velocidade medida). Uma sessão a mais só divide a escrita; a verificação, cerca de 35% de cada dia de frente, é do desenvolvedor, que é um só. Por isso o calendário de n sessões é o total de dias de frente vezes (0,35 + 0,65/n):

| Sessões em paralelo | O que vai ao ar primeiro | A paridade completa, indo ao ar primeiro |
| --- | --- | --- |
| 1 | 271 a 437 dias úteis, cerca de 13 a 21 meses | 375 a 597 dias úteis, cerca de 18 a 28,5 meses |
| 3 | 154 a 247 dias úteis, cerca de 7 a 12 meses | 213 a 338 dias úteis, cerca de 10 a 16 meses |
| 5 | 130 a 210 dias úteis, cerca de 6 a 10 meses | 180 a 286 dias úteis, cerca de 8,5 a 13,5 meses |

Se o primeiro escritório litiga passageiros e o núcleo do módulo entra antes de F9 (D42), o conjunto que vai ao ar passa a 289,5 a 466 dias de frente: cerca de 290 a 466 dias úteis com uma sessão (14 a 22 meses), 164 a 264 com três (8 a 12,5 meses) e 139 a 224 com cinco (6,5 a 10,5 meses).

São pisos: não contam as esperas do dono nem as rodadas com fornecedores reais. Mais de cinco sessões quase não encurtam o calendário, porque o desenvolvedor que revisa e caminha tudo é um só. A recomendação é de três sessões em F0 e F1 e até quatro ou cinco de F3 em diante, quando várias fases andam lado a lado, se a medida de memória desta máquina, feita em F0, mostrar que cabem.

**Como uma fase termina.** No fim de cada fase, uma versão de produção é caminhada com dados inventados, no computador e no celular, no claro e no escuro, por uma pessoa nova e por uma que volta; a fase só termina depois da caminhada e das correções. Antes de qualquer tela de F1, o dono aprova um canvas com o kit de componentes e duas telas de referência, o início e o caso (D2); sem o sim, F1 constrói os comandos, as leituras e os testes e espera nas telas. Uma mudança visual entre telas passa por canvas antes de ser construída.

**O ONE antigo.** Em 2026-12-08 o sistema saiu do ar, os endereços dele foram desligados, os serviços no servidor próprio foram parados e o repositório antigo ficou privado, como a especificação de paridade, só para leitura. O conteúdo da plataforma (as instruções, as versões de módulo, os modelos, as fontes, os tipos de peça, os preços; nunca uma linha de escritório) foi lido do banco antigo para as sementes em 2026-12-08 (33 tabelas, nenhuma linha de escritório, conferido por uma segunda leitura), numa pasta durável fora dos dois repositórios (`C:\AppsProjects\_sementes-one-2026-12-08`), com um manifesto (a contagem e o sha256 de cada tabela) conferido contra o banco antigo e contra a cópia local; antes de qualquer apagamento, basta conferir que a pasta continua inteira. Logo depois, com o sim do dono (D49), o banco antigo, a cópia local com dados pessoais e o que resta do ONE no servidor próprio são apagados. As chaves e os segredos antigos saem já e são revogados na origem, sem esperar a D49: a chave da Anthropic no console, o token da Vercel na conta, os tokens de sandbox da D4Sign e da ZapSign nos fornecedores e qualquer outra chave de fornecedor que o ONE usou; depois, o `.env.local` do repositório antigo é apagado. De cada chave se confere que foi revogada, e não só tirada do lugar.

## 10. O que depende do dono, fora do código

As decisões abertas, com a recomendação do plano, estão na seção 11. Fora do código, o que o dono providencia:

**Agora**

- O resto da D49: apagar o projeto Vercel antigo (`one-platform`) e o app no Inngest, e revogar na origem as chaves antigas de fornecedor. O projeto Supabase antigo, a cópia local com dados pessoais e o que havia no VPS saíram em 2026-12-10.
- O domínio e a busca do nome no INPI são da gestão do projeto, fora do plano de desenvolvimento (o usuário, 2026-12-10). Do domínio dependem os e-mails do login, o endereço de verificação impresso em cada página de documento emitido (um PDF protocolado carrega esse endereço por anos), o cadastro nos PSC, a verificação do Google, a loja do Chrome, o app da Meta e os sites dos escritórios; o remetente dos e-mails pode esperar F9.
- O app do OneJur na Meta começado já, se o dono aceitar a recomendação da D55: a verificação da empresa, a revisão do app e a aprovação dos modelos levam semanas.
- Os textos legais (D9) encomendados já, junto com as obrigações de operador de dados (D56), ao mesmo advogado.

**Antes de F1**

- A segunda pessoa operadora da plataforma (D4), com o autenticador num aparelho seu: por enquanto há uma.

**Antes de F2**

- Uma chave da Anthropic só de desenvolvimento, com teto de gasto mensal, para os conjuntos de avaliação e as instruções em sombra, se o usuário a aceitar (U7 do plano). Sem ela, a primeira chamada real de uma instrução nova seria com o primeiro escritório.

**Antes de F3 terminar**

- O primeiro escritório: a área, os estados, os tribunais e os sistemas em que litiga, e o caminho do WhatsApp (D54), com o que vai ao ar com ele (D42). Dele dependem as sementes dos tribunais (cerca de 1,5 a 3 dias por estado novo) e a lista de ir ou não ir.
- As contas de sandbox do Asaas e da ZapSign ou da D4Sign; e o Vercel Pro antes, se a prévia hospedada vier desde F3 (U8).
- Logo que a D54 responder, os cadastros de fornecedor que ela pede, porque levam semanas: se o primeiro escritório litiga num tribunal que pede o arquivo assinado (o Projudi do TJGO), o cadastro do OneJur nos PSC, com o certificado SSL ICP-Brasil do domínio; se litiga passageiros, a chave da REDEMET e a da FlightAware. Pedidos assim, eles passam a segurar a ida ao ar.

**Antes de F4**

- Como os avisos do processo chegam ao cliente fora da janela de 24 horas quando o escritório usa o WhatsApp Web (D55), com a D34 e a D54.

**Antes de ir ao ar.** A fase F9 não termina sem estes itens; o resto do trabalho não espera por eles.

- O Supabase Pro, numa organização própria, com a produção (Small) e a homologação (Micro) em São Paulo, cerca de US$ 40 por mês; e o Vercel Pro (US$ 20 por mês, uma cadeira), antes de qualquer versão hospedada.
- O DNS e o remetente dos e-mails verificado no Resend, no domínio que a gestão dá. Até o domínio existir, nada é emitido para alguém de fora.
- Os textos legais (termos de uso, privacidade, cookies) com o nome OneJur e a empresa que opera (nome, CNPJ, cidade, também no rodapé do site), e os textos que o cliente aceita no link (D9).
- As obrigações de operador de dados (D56): o contrato de operador com cada escritório; a lista de suboperadores (Supabase, Vercel, Anthropic, Google, Resend, Asaas, ZapSign ou D4Sign, Meta, o fornecedor do servidor próprio e o armazenamento das cópias); a base da transferência internacional (LGPD, art. 33, e as cláusulas-padrão da ANPD, Resolução CD/ANPD nº 19/2024); o roteiro de comunicação de incidente (LGPD, art. 48, e Resolução CD/ANPD nº 15/2024); o encarregado ou o canal do titular (LGPD, art. 41, e Resolução CD/ANPD nº 18/2024).
- O caminho do WhatsApp do primeiro escritório: o OpenWA com o risco aceito (D34) é o único caminho real enquanto o app da Meta não existe; e a resposta da D55, que diz como os avisos do processo chegam ao cliente fora da janela de 24 horas.
- As faixas, os preços e a cota de IA, com a conta do Asaas, ou a cortesia ao primeiro escritório (D7).
- O curador do conteúdo da plataforma e do módulo, recomendado antes do lançamento (D23): até ele, os modelos da plataforma ficam marcados "Versão provisória".
- O armazenamento das cópias fora do fornecedor e a chave de desastre, que fica com o dono, fora de qualquer máquina (D46).
- A decisão das 72 horas (D14).
- Os atos escritos dos tribunais do primeiro escritório lidos (a leitura feita cobre o TJGO, o TJRJ e o TJSP) e os calendários forenses do ano corrente e do seguinte desses tribunais (o do ano seguinte assim que o tribunal o publica; em novembro, o operador é avisado do que falta).
- O que a lista de ir ou não ir pede dos fornecedores: a assinatura do cliente conferida no fornecedor real; um número real no OpenWA caminhado na homologação; o webhook do Asaas de produção recebido; a extensão publicada (D33), se algum advogado escolher a forma 2; o PSC real, se o tribunal do primeiro escritório pede o arquivo assinado; a REDEMET e a FlightAware, se o módulo for com ele (D42); os cadastros desses três pedidos logo que a D54 respondeu.
- Antes do primeiro protocolo pelo navegador do OneJur ou pela extensão num tribunal real, uma sessão com um advogado naquele sistema (o teste do posto de protocolo, que já esperava no ONE).

**Esperas de fornecedores e de terceiros, que não seguram a ida ao ar, salvo onde a D54 ou a D55 as tornam condição**

- O app do OneJur na Meta (o portfólio, o Embedded Signup, a revisão de Tech Provider). Sem ele, nenhum número entra pela API oficial, e os modelos de aviso, os da equipe e o relato da audiência pelo WhatsApp oficial esperam; depois dele, uma rodada de 1 a 2 dias. Com a saída (a) da D55, ele segura a ida ao ar; a recomendação é começá-lo já de qualquer forma.
- O cadastro do OneJur como aplicação nos PSC (BirdID e SerproID), com um certificado SSL ICP-Brasil do domínio, e um advogado com certificado em nuvem para a primeira assinatura real. Se a D54 nomear um tribunal que pede o arquivo assinado (o Projudi do TJGO), ele é pedido logo e segura a ida ao ar; até sair, o advogado assina cada arquivo do pacote no próprio assinador.
- O acesso ao MNI do TJGO, pedido à engenharia de software do tribunal, com o ambiente de teste do Projudi.
- O projeto Google com a API de agenda, publicado fora do modo de teste (no modo de teste, a permissão dura sete dias, e até lá a agenda a pede de novo a cada sete dias).
- O contrato com o Serpro; até lá, o CPF de um adulto não é conferido no Serpro, e o caso segue com o CPF lido do documento.
- A chave da FlightAware e a resposta sobre o plano (Standard ou Premium) que o uso do OneJur pede; se a D54 trouxer passageiros, pedida logo, e então segura a ida ao ar.
- O cadastro da chave na REDEMET; se a D54 trouxer passageiros, pedido logo, e então segura a ida ao ar.
- As chaves de teste dos agregadores (Judit, Escavador), uma amostra de ações fora de Goiás e, depois do comparativo, o contrato (D32).
- As contas de teste da ZapSign e da D4Sign.
- O cabeçalho de uma exportação real de um sistema de gestão (só os nomes das colunas), para a importação reconhecer as colunas sozinha; até lá, a confirmação é manual.
- O parecer jurídico sobre captação de clientes e publicidade: a agência parceira e a primeira palavra a um passageiro, os anúncios, os formulários, as transmissões, os nomes de concorrentes, os eventos enviados à Meta, o DataJud.
- Os canais de suporte do OneJur (o WhatsApp ou o e-mail de suporte), que o site mostra.
- A identidade oficial (logo, paleta, tipos); até lá, o provisório (D12).
- Um contador que revise o plano de contas, antes de o primeiro escritório abrir os livros (D21).
- Para publicar os sites dos escritórios: um domínio só para eles, com DNS curinga, o MX conferido no Registro.br e, se quiser, a chave do PageSpeed.
- A página da extensão na Chrome Web Store, em nome do OneJur (D33).
- A conta do DataForSEO, depois de ir ao ar (D38).
- A recuperação a um ponto no tempo (cerca de US$ 100 por mês), quando o primeiro escritório contar os prazos no OneJur (D47).
- O plano pago do GitHub (cerca de US$ 4 por mês), se os minutos da CI passarem de 80% dois meses seguidos (U1).

## 11. Pontos em aberto e riscos de produto

**Riscos de produto**

- **A autonomia e a OAB.** A Recomendação n. 001/2024 do Conselho Federal da OAB, item 3.1, diz que o julgamento profissional não é feito por IA generativa sem supervisão humana e que nenhuma atividade privativa da advocacia é delegada a ela. O padrão de o OneJur aprovar sozinho o texto da peça fica em tensão com isso: a tela de autonomia cita o item ao lado das decisões do advogado, e o cartão do protocolo diz quando nenhum advogado leu a petição. Uma medida de que o advogado leu (o tempo entre a prévia e a aprovação) fica para depois de ir ao ar.
- **O que o site promete.** O site do ONE dizia "com o advogado no controle de cada decisão" e "faz o resto", o contrário do padrão desde 2026-10-14. O site do OneJur sai com as frases que o dono aprovar (D13). A recomendação é tirar essas duas, manter "o escritório escolhe o que uma pessoa revisa" e dizer do protocolo: "O OneJur monta o pacote de protocolo. O advogado protocola com o próprio login, ou aprova o lote que o OneJur envia na tela do tribunal; onde o tribunal abre o canal oficial, o OneJur protocola por ele, como o escritório escolheu." Dizer que o OneJur só protocola o lote que um advogado aprovou contrariaria a decisão de 2026-11-05: pelo canal oficial, ele protocola sozinho por padrão (seção 5).
- **A ação da OAB-SP contra a Enter** (2026-10-07, Justiça Federal de São Paulo) aponta quatro marcas que valem para qualquer fornecedor: pagamento atrelado ao resultado, estratégia sem decisão registrada de um advogado, peças "prontas para protocolar" validadas mais rápido do que se lê, e intermediação de causas. A Enter vende a defesa de massa às companhias que os escritórios do OneJur processam, e os tribunais têm ferramentas próprias que procuram padrões (Berna no TJGO, Atalaia no CNJ, InfoVoo).
- **Família dividida:** o TJMT e a 2ª Turma Cível do TJDFT rejeitaram a divisão adultos no juizado e menor na vara cível; a 7ª Turma Cível do TJDFT aceitou. Por isso a família vai junta por padrão, e os julgados ficam no console do operador.
- **Agência parceira e captação de clientela:** o passageiro de uma agência chega ao escritório pelo aviso de um problema no voo, depois de concordar no link do acordo. O parecer jurídico sobre captação (Estatuto da Advocacia, art. 34, IV, e Código de Ética, art. 7º) diz se o escritório pode receber clientes assim; até lá, a primeira palavra a um passageiro real espera a liberação do operador. A cláusula do contrato da agência é dela, e o texto do OneJur que vem antes dela no link é uma configuração da plataforma para o curador revisar.
- **O sistema de cada tribunal:** todo sistema começa "não confirmado" na tabela até o operador conferir os atos do tribunal, então um pacote espera por isso ou por um advogado que nomeie o sistema na ação. O juizado da Capital do TJRJ passa ao eproc em 2026-12-10, e o ato do TJRJ é lido por uma pessoa, porque o site do tribunal recusa robôs.
- **Os calendários forenses:** o ONE só tinha o calendário de 2026 do TJGO. Os do ano corrente e do seguinte de cada tribunal com escritório ativo são condição para ir ao ar (o do ano seguinte assim que o tribunal o publica), e uma atenção do operador abre em novembro quando falta o do ano seguinte de um tribunal com prazos em aberto; nos outros tribunais e anos, a contagem de prazo usa fins de semana, feriados nacionais e o recesso, e diz isso. As comarcas e as unidades só estavam registradas para Goiás, e os foros por bairro só para o TJRJ: F6 registra os estados do primeiro escritório, e os outros entram quando um escritório precisar.
- **Leitura por inscrição na OAB:** quando um advogado sai do escritório, as publicações dos processos dele deixam de ser lidas para esse escritório, e o escritório é avisado.
- **O conteúdo da plataforma:** as fontes e os modelos que a plataforma oferece ficam marcados "Versão provisória" até o curador revisar (D23); fontes sugeridas a partir do modelo que o escritório envia são a D25.
- **Tribunais do trabalho e federais:** estão na tabela (os 24 TRT e os 6 TRF, decisão do dono de 2026-11-20), com a contagem de prazo da CLT e da Justiça Federal (`prazo-v3`), e a importação acha o tribunal pelo segmento e pelo código do número do processo. Faltam o calendário forense de cada TRT e TRF (a contagem diz que não conferiu o calendário e dá o dia mais cedo) e a conferência dos sistemas nos atos de cada tribunal. O TST e o STJ não estão na tabela.
- **O que a defesa ataca primeiro:** a procuração com assinatura ICP-Brasil ou por escritura quando o juiz pedir (a Nota Técnica NEA 01/2026 do TJGO permite), uma conferência mais funda do comprovante de endereço e a prova de embarque por pessoa ficam para depois de ir ao ar.
- **Um limite que fica:** o segundo problema da mesma viagem vira um caso separado; um advogado pode juntar os dois.

**Riscos da reconstrução que a pessoa sentiria** (seção 13 do plano)

- **A regra única do estado do caso:** a lista, o início, o quadro, o topo do caso e a página do cliente dependem dela. É a primeira coisa de F3, começada como código puro logo depois de F0, numa frente própria, com testes de tabela, um conferente de hora em hora e uma amostra por noite.
- **As duas custódias e o "nunca protocolar duas vezes":** construídas uma de cada vez, com revisão dupla, do banco e do app, e de novo depois das correções; o login de tribunal é selado por chave pública, e só o processo do navegador de tribunal tem as chaves privadas que o abrem.
- **O portão e o mascaramento da peça:** testes adversários antes de dar por pronto; o alcance do mascaramento é a D27.
- **As esperas do dono seguram a ida ao ar** (o domínio, os textos legais e as obrigações de operador de dados, o WhatsApp, o Asaas, o curador): a fase F9 não termina sem elas, e o resto não espera por elas; o que leva semanas começa agora (o INPI e o domínio, o app da Meta, os cadastros que a D54 pede).
- **A Meta e o parecer seguram partes do produto:** o OpenWA é o caminho do primeiro escritório (D34), e os avisos do processo fora da janela de 24 horas, por ele, dependem da D55; as transmissões e os anúncios ficam desligados (D35); a primeira palavra a um passageiro espera a liberação do operador.
- **As telas refeitas sem a identidade oficial:** o canvas vem antes (D2), e a identidade oficial depois troca só as cores, os tipos e os quatro arquivos do logo, sem mexer nos componentes.
- **O custo da IA cresce com os casos:** a cota por faixa desde F2, o custo por dia, o modelo de cada tarefa escolhido por avaliação e o cache.
- **Datas que vencem:** a captura das decisões do mercado leva dias e roda na produção a partir de F9, e a previsão chega semanas depois de ir ao ar (D30); os calendários forenses valem por ano, e os prazos de um lançamento no segundo semestre já atravessam o ano; o juizado da Capital do TJRJ muda de sistema em 2026-12-10.
- **Um trabalhador só, num servidor dividido com outro produto:** a batida, os alertas de dois lugares, a espera crescente quando o banco não responde e um servidor próprio antes de 50 escritórios, ou antes de ir ao ar se a memória da produção, da homologação e do desenvolvimento não couber no servidor dividido (D48).
- **A estimativa:** nenhuma reconstrução deste tamanho foi medida antes; ela é refeita depois de F0 e de F1.

**Decisões abertas do dono.** A recomendação é a do plano (seção 14), não uma decisão: cada uma só vale depois do sim do dono. D1 a D6, D8, D10, D41, D43 e D44 foram aceitas em 2026-12-10 e estão na seção 3.

| # | O que decidir | Recomendação do plano | Antes de |
| --- | --- | --- | --- |
| D7 | Os termos comerciais: faixas, preços, limites, a conta do Asaas, a cota de IA, o que conta nela e o que acontece no limite, o financeiro nas faixas, o monitor de voo como recurso de faixa ou adicional e o plano da FlightAware, o WhatsApp Web no preço | o primeiro escritório em cortesia até ir ao ar ([decisão de 2026-12-15](decisoes/2026-12-15-cortesia-no-piloto.md)); os termos definidos antes de ir ao ar; tudo conta na cota; aviso aos 80%; no limite, o que ninguém espera aguarda e o que uma pessoa espera passa a uma pessoa (configuração da faixa, com isso como padrão até a resposta) | F9 |
| D9 | Os textos legais com o nome OneJur e a empresa que opera; os textos que o cliente aceita no link; as palavras antes da cláusula da agência; um novo aceite a cada versão | encomendar já, junto com a D56, ao mesmo advogado; publicar como versão 1 antes de qualquer escritório; os rascunhos para o advogado revisar estão em `docs/textos-legais/` | F9 (segura a ida ao ar) |
| D12 | O logo provisório e a frase da marca | a marca de hoje mais a palavra "OneJur" em Urbanist ExtraBold; "A automação com IA do escritório de contencioso de massa." | F8 |
| D13 | O que o site diz, e o funil herdado do site | nenhum rastreador no lançamento; ajuda e blog como artigos do operador; sem comentários, newsletter nem atribuição; as frases do item "O que o site promete", acima; o início sem o piloto e com as três formas de protocolar | F8 |
| D14 | O aviso de 72 horas antes da produção | no sim ao alerta, não abrir o caso; num caso aberto à mão, as ações esperam um sócio ou um advogado liberar, com motivo | F3 |
| D15 | A reclamação prévia num caso de área | uma regra do módulo de passageiros; o roteiro de cada área diz o seu próprio passo anterior | F3 |
| D16 | O tempo de resposta da equipe | contado no horário do escritório (dias úteis, 8h às 20h por padrão), com o tempo corrido na nota; o do OneJur, corrido | F4 |
| D17 | Ponto e férias na Equipe | não, numa segunda versão | F11 |
| D18 | Os lembretes de cobrança e o alerta contra golpe | lembrar por padrão só honorários contratuais e reembolsos, o êxito só se o escritório ligar; o lembrete nomeia o contrato e a parcela, nunca um valor liberado; o alerta: "O escritório nunca pede pagamento para liberar um valor da sua ação. O lembrete de pagamento só fala de honorários combinados com você, com o Pix em nome do escritório."; o dono relê os dois textos antes de irem à Meta | F10 |
| D19 | Um meio de pagamento para o escritório cobrar pelo OneJur | não: seria o OneJur cobrar em nome do escritório, contra a linha do dinheiro | F10 |
| D20 | Os livros antes de ir ao ar ou logo depois | logo depois, primeiros na fila; antes, se o primeiro escritório pedir | F9 |
| D21 | O plano de contas revisto por um contador, e os textos do recibo e da prestação pelo curador | antes de o primeiro escritório real abrir os livros; até lá, a tela diz que o plano é provisório | F10 |
| D22 | Quanto do trabalho do OneJur nos livros aparece no Trabalho do OneJur | registrar todos os atos e contar os que poupam uma pessoa, só a quem lê os livros | F10 |
| D23 | O curador do conteúdo da plataforma e do módulo | contratar antes do lançamento; revisar primeiro as iniciais, a procuração, as declarações, os modelos de peça do processo e as fontes; os textos do passageiro antes da primeira mensagem a um passageiro real | F9 |
| D24 | A peça em Word no papel do escritório | fora da paridade por agora; o PDF continua | F5 |
| D25 | Fontes sugeridas a partir do modelo enviado | sim, como "Sugerida pelo OneJur", que um advogado confere com um clique | F5 |
| D26 | O provedor da transcrição de áudio | manter o Gemini, com a chave no projeto novo | F2 |
| D27 | O alcance do mascaramento antes da IA | mascarar também os nomes de terceiros e os endereços que o caso registra | F5 |
| D28 | A triagem da IA por amostra em cada categoria | retirar: a resposta sem certeza vai a uma pessoa, e a meta para uma categoria sair da sombra deixa de ser necessária | F6 |
| D29 | Reaproveitar entre escritórios a leitura de um texto idêntico do DJEN | não, por agora; só dentro do mesmo escritório | F6 |
| D30 | O escopo da nova captura das decisões do mercado | só os tribunais onde litigam escritórios com o módulo (TJGO, TJSP e TJRJ primeiro), 12 meses, só os resumos no banco; a captura roda na produção a partir de F9, e a previsão chega semanas depois de ir ao ar | F9 |
| D31 | O histórico do DJEN de uma carteira importada e o custo da IA nele | **Decidida em 2026-12-15** ([a decisão](decisoes/2026-12-15-historico-do-djen-automatico.md)): pedido pelo OneJur para toda ação em curso importada, a IA lendo os 12 meses (cerca de R$ 0,44 por ação); o teto mensal só para o que as pessoas pedem | F6 |
| D32 | O agregador de andamento fora de Goiás | pedir já as chaves de teste (a amostra o OneJur monta pelo DJEN); escolher pelo comparativo, com a ciência automática desligada | antes de acompanhar ações fora de Goiás |
| D33 | A extensão publicada na Chrome Web Store, sem aparecer na busca, em nome do OneJur | sim, no lançamento | F9 |
| D34 | O WhatsApp Web (OpenWA) desde o primeiro dia | sim, com o risco aceito registrado e um teto de números por servidor; a API oficial vira o padrão quando o app da Meta existir; os avisos do processo fora da janela de 24 horas são a D55 | F4 |
| D35 | As transmissões antes do parecer | construir já o registro de autorização e manter o envio desligado até o parecer e o app da Meta | F4 |
| D36 | O vídeo das artes | a opção 2 do canvas do vídeo (a letra do vídeo proporcional à do carrossel), construída depois de ir ao ar | F12 |
| D37 | Como "Indicada a colega" e "Reuniões" aparecem no Funil | uma linha, sem quadro próprio; as reuniões no mesmo canvas, antes de construir | F12 |
| D38 | A conta do DataForSEO | esperar a ida ao ar e o primeiro escritório usando o Conteúdo | depois de ir ao ar |
| D39 | Fontes pagas de jurimetria e o DataJud | chaves de teste só depois do lançamento; a autorização do CNJ junto com o parecer | depois de ir ao ar |
| D40 | A área da agência e a API no primeiro lançamento do módulo | o esquema desde o primeiro dia e a área no fim da ordem do módulo; com o primeiro escritório, a agência logo depois | F13 |
| D42 | O conjunto que vai ao ar e o primeiro escritório | **Decidida em 2026-12-15** ([a decisão](decisoes/2026-12-15-modulo-de-passageiros-depois-do-ar.md)): F0 a F9; o módulo de passageiros depois, e os casos de passageiro do primeiro escritório como casos de uma área dele no núcleo | antes de F3 terminar, com a D54 |
| D45 | Quem vê a agenda de cada pessoa | manter: todos do escritório veem todos | F7 |
| D46 | A cópia fora do fornecedor: o fornecedor, a chave de desastre, as noites, o cofre | um armazenamento em São Paulo que não seja da Cloudflare; a chave com o dono, fora de qualquer máquina; 30 noites; o cofre fora da cópia noturna, com a cópia gerenciada do Supabase, que o leva selado, como o caminho dele num desastre; dos logins, a cópia noturna leva só as contas, nunca as sementes de segundo fator, as sessões e os tokens de renovação, e depois de uma restauração por ela cada pessoa cadastra o fator de novo | F9 |
| D47 | A recuperação a um ponto no tempo | ligar quando o primeiro escritório contar os prazos no OneJur | F9 |
| D48 | Um servidor próprio para o trabalhador | o servidor dividido na construção e nos primeiros escritórios; um próprio antes de 50 escritórios ou de muitos números no WhatsApp Web; e um próprio para a produção antes de ir ao ar, se a memória da produção, da homologação e do desenvolvimento não couber no servidor dividido | depois de ir ao ar; antes, se a memória não couber |
| D49 | O que sobra do ONE com dados pessoais | **Em parte feita em 2026-12-10:** o projeto Supabase antigo e a cópia local apagados, e o VPS refeito do zero depois de desligadas as duas sessões do WhatsApp; faltam o projeto Vercel antigo, o app do Inngest e as chaves antigas revogadas na origem. Apagar logo depois de lidas as linhas da plataforma, antes de F1; as chaves e os segredos antigos saem já | agora |
| D50 | O valor da causa quando o escritório não dá o Valor da Causa Pedido: manter "o valor que este Juízo arbitrar" (decisão de 2026-10-27) ou escrever um valor, diante do CPC, arts. 291, 292, V, e 319, V, e da Lei 9.099, art. 14, § 1º, III | reabrir com o documento "ONE · Três decisões sobre as petições e o aviso de audiência" (2026-11-12), que traz a lei, o risco, a recomendação e a alternativa, e ficou sem resposta | F5 e F13 |
| D51 | O foro na sede da companhia (Lei 9.099, art. 4º, I), que a regra do dono recusa salvo numa cidade da viagem | o mesmo documento | F13 |
| D52 | O lembrete de audiência diz o que custa faltar (Lei 9.099, art. 51, I; CPC, art. 334, § 8º) | o mesmo documento | F4, antes de submeter os modelos de aviso |
| D53 | A credencial do MNI no cofre: o que entra e por qual porta | **Decidida em 2026-12-15** ([a decisão](decisoes/2026-12-15-credencial-do-mni.md)): a que o tribunal concede ao escritório como entidade, ou o e-CNPJ A1 do próprio escritório, selada por uma porta própria do cofre; uma por tribunal serve todos os advogados; nunca o login pessoal de um advogado | F6 |
| D54 | O primeiro escritório: a área, os estados, os tribunais e os sistemas em que litiga, e o caminho do WhatsApp | **Decidida em 2026-12-15** ([a decisão](decisoes/2026-12-15-primeiro-escritorio.md)): o de Goiânia, passageiros e consumidor em geral, nos 27 tribunais de justiça (o TJGO incluído), começando já no ambiente de teste, com o WhatsApp pelo OpenWA; o cadastro nos PSC já, a REDEMET e a FlightAware com o módulo | antes de F3 terminar |
| D55 | Os avisos do processo ao cliente fora da janela de 24 horas quando o escritório usa o WhatsApp Web, que não tem modelos: sem uma saída, o cliente só recebe o lembrete de audiência, o andamento, a ação protocolada ou o documento pedido de novo se tiver escrito nas últimas 24 horas. As saídas: (a) o app da Meta como condição de ir ao ar, com a verificação, a revisão e os modelos começados já; (b) no WhatsApp Web, os avisos do processo (nunca transmissões, marketing ou lembretes de cobrança) também fora da janela, no horário dos avisos e dentro da cota do dia, com o risco aceito e registrado por escritório; (c) o e-mail com o link do cliente para o que não cabe na janela | começar (a) já, porque o app da Meta é preciso de qualquer forma; até ele existir, (b) para os avisos do processo, porque o lembrete de audiência é o que evita o arquivamento no juizado (Lei 9.099, art. 51, I); (c) só se o dono recusar (b) | antes de F4, com a D34 e a D54 |
| D56 | As obrigações de operador de dados: o contrato de operador com cada escritório; a lista de suboperadores; a base da transferência internacional dos documentos e textos enviados à Anthropic e ao Google (LGPD, art. 33, e Resolução CD/ANPD nº 19/2024); o roteiro de comunicação de incidente (LGPD, art. 48, e Resolução CD/ANPD nº 15/2024); o encarregado ou o canal do titular (LGPD, art. 41, e Resolução CD/ANPD nº 18/2024) | encomendar junto com a D9, ao mesmo advogado; pronto antes do primeiro escritório | F9 (segura a ida ao ar) |

Duas escolhas da construção ficam com o usuário, com a recomendação do plano: a chave da Anthropic só de desenvolvimento, com teto, para os conjuntos de avaliação e as instruções em sombra (U7, antes de F2: sim); e uma versão hospedada de prévia desde F3, com o Vercel Pro antecipado, para os fornecedores em sandbox (U8, antes de F3: sim; sem ela, os sandboxes ficam todos para F9). Se a U7 for não, as instruções antigas, adaptadas aos tipos novos, valem até a avaliação com a chave de produção, antes do primeiro escritório.

Quatro escolhas de tela ficaram com o desenvolvimento (U2 a U5 do plano): o cartão Viagens na página da pessoa, só para quem tem caso ou viagem do módulo; os 52 aeroportos com o sinal dos voos e o radar dos voos da ANAC, guardados para depois de ir ao ar, só para planejar e para conteúdo, nunca para anúncio a passageiros de um voo; os nomes dos grupos no menu de listas de Pessoas; uma descrição própria em cada página legal.

## 12. Fora do escopo agora

**Fora do produto**

- Outros módulos: Direito Previdenciário (com o salário-maternidade) e Direito Trabalhista aparecem como "Em breve" desde 2026-10-30; plano de saúde, depois.
- Aplicativo móvel; outro idioma além do português.
- Mover dinheiro de qualquer forma, criar uma cobrança, cobrar o passageiro (a linha do dinheiro).
- Pesquisa de satisfação e balcão virtual, que não estão no plano.

**O que não volta na reconstrução** (seção 10 do plano)

- O painel de atendimento externo (o Chatwoot) e o seu kit: a tela de atendimento do OneJur o substitui.
- O chat de teste antigo: o celular de teste do atendente e o escritório de teste o substituem.
- O Inngest, que já não guardava nenhum trabalho.
- A escada de cobrança herdada de outro produto, fora do que a D6 mantém (acesso avulso, concessões, adicionais, moeda, garantia, atribuição, eventos de conversão).
- A newsletter, a lista de espera, os comentários do blog, a atribuição e as conversões do site, se o dono aceitar a D13 e a D5 (é a recomendação, ainda sem resposta; se ele mantiver a lista e a newsletter, elas voltam em F8).
- Os provedores de IA que nenhuma instrução usa (OpenAI, OpenRouter).
- O tribunal de reprise do piloto, que acabou com o piloto.
- O executor de IA com ferramentas, que nunca foi construído.

**Fora da paridade, se o dono concordar:** ponto e férias (D17); a peça em Word no papel do escritório (D24).

**Depois de ir ao ar** (fora da paridade ou à espera de alguém)

- A busca nos textos da biblioteca; conferir um trecho transcrito contra a fonte.
- A medida de que o advogado leu; os pontos que a defesa ataca primeiro.
- Os passos próprios do e-SAJ, se um escritório precisar do TJAL ou do TJMS.
- Os limites conhecidos dos livros (extratos e contas antigas com colunas desconhecidas, um console do plano de contas, alguns relatórios).
- O passageiro que cadastra a viagem antes de voar.
- O radar dos voos da ANAC e os 52 aeroportos com o sinal dos voos.
- A demanda por área (DataJud), a procura no Google (DataForSEO) e a concorrência no Radar.
- O vídeo das artes, se o sim do dono não vier antes de F12.
- Tudo o que depende do app da Meta: publicar o Conteúdo, os comentários e o Direct, os anúncios, a Mesa, o gasto por campanha, o Instagram.
- O envio de transmissões, que espera o parecer.
- As fontes pagas de jurimetria.
- A IA em lote, pela metade do preço, para o que ninguém espera.
- O servidor próprio do trabalhador.
- A calibragem da qualidade das fotos e a importação de uma exportação real, com o primeiro escritório.

## Fontes

- O `CLAUDE.md` da raiz do OneJur: o estado do código e as decisões de produto, mantido a cada entrega. O `CLAUDE.md` do ONE ("Product decisions the code assumes", até 2026-12-05), no repositório antigo, foi a referência das decisões deste documento.
- O plano da reconstrução ("OneJur · Plano da reconstrução", 2026-12-08), em `docs/PLANO.md`, e as listas de paridade por domínio escritas a partir dele, em `docs/paridade/<domínio>.md`, com o índice em `docs/PARIDADE.md`; a verificação e a crítica final do plano, em `docs/plano/verificacao.md` e `docs/plano/critica-final.md`. O plano partiu da revisão de arquitetura de 2026-12-08, em `docs/fontes/revisao-2026-12-08.md` (no repositório antigo, em `reports/`, fora do git); do desenho do zero, do desenho final e dos fatos de plataforma, em `docs/fontes/desenho/`; e dos doze inventários, em `docs/fontes/inventario/<domínio>.md`. As medidas de F0 ficam em `docs/medidas-f0.md`.
- O repositório antigo (`onedeveloperapp/one-platform`, privado, só para leitura): o `docs/PRODUCT.md` do ONE, que este substitui; o `docs/HISTORICO.md` e o `apps/web/ARCHITECTURE.md`, a especificação de paridade; o `docs/ONE-PLANO-DESENVOLVIMENTO.md`, o plano de marcos do ONE (M0 a M7), histórico.
- `attachments/` (fora do repositório): a apresentação "ONE, Tudo em um só lugar", os mapas de fluxo geral e do passageiro e a transcrição da reunião com o advogado do escritório de referência.
- `reports/Análise da Enter para o ONE.md` e `research_notes/` (fora do repositório): a análise da Enter, os julgados sobre a família dividida, a nota técnica do TJGO e a pesquisa sobre protocolo automatizado.
- "ONE · O que providenciar fora da plataforma" (https://claude.ai/code/artifact/2b7654a2-a43b-407e-b042-c27c43ea3664): a lista das esperas do dono, escrita para o ONE. O destino de cada espera na reconstrução está nas seções 3, 8.1, 9 e 14 do plano e na seção 10 deste documento.
