---
data: 2026-12-18
titulo: O sistema de um tribunal sem cadastro, cadastrado pelo OneJur ao identificá-lo, no padrão do TJBA
---

# O sistema de um tribunal sem cadastro, cadastrado pelo OneJur ao identificá-lo, no padrão do TJBA

**Quando o OneJur identifica, num processo, o sistema de um tribunal que ainda não tem cadastro de tela, ele mesmo o
cadastra, no padrão do Projudi do TJBA.** O usuário, em 18/12/2026, depois de ver o TJBA oferecer só "À mão": "senão
houver o tribunal cadastrado, o Onejur deve inserir ao identificar mantendo o padrão adicionado inicialmente para a
publicação".

O cadastro leva o nome do sistema, o endereço das publicações do tribunal no DJEN (de onde a tabela dos sistemas dos
tribunais já foi montada para os 27 tribunais de justiça), como o advogado entra (o Projudi por senha e código no
e-mail, o eproc por senha e código do aplicativo, o PJe e o e-SAJ pelo certificado) e onde as telas começam. Um sistema
sem endereço conhecido, ou que a tabela chama de "outro", continua sem cadastro. Um sistema já cadastrado nunca muda por
isso: o eproc do TJRJ segue com as formas desligadas até o Aviso Normativo Conjunto TJ/CGJ 19/2026 ser lido.

As formas do padrão (o navegador do OneJur e a extensão onde o login é por senha, só a extensão onde é o certificado)
esperam a leitura das regras escritas do tribunal, como manda a decisão de
[2026-11-20](2026-11-20-tres-formas-de-protocolar.md): nenhuma forma é ligada antes de a regra ser lida. O console dos
tribunais mostra primeiro cada sistema cadastrado assim, com as formas do padrão já marcadas; o operador lê as regras,
desmarca a que alguma proibir e salva com a regra e o dia da leitura. Até lá, o processo diz que o OneJur cadastrou o
sistema e espera essa leitura, e o protocolo ali é à mão. Ligar as formas antes da leitura, como foi feito no TJBA depois
de ler o termo de adesão, seria outra decisão do dono, que não foi tomada.

O robô do OneJur e a extensão, a partir da versão 0.9.0, reconhecem o sistema pelo endereço que o lote traz, sem
precisar de uma versão nova a cada tribunal: a extensão age em qualquer endereço `jus.br`, e o OneJur só entrega um lote
num sistema novo a essa versão ou mais nova.
