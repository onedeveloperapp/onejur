---
data: 2026-12-16
titulo: Fora da produção, os simuladores só no escritório em que o operador os liga
---

# Fora da produção, os simuladores só no escritório em que o operador os liga

**Fora da produção, um escritório usa os fornecedores e os tribunais reais, como na produção. Os simuladores (o DJEN, os
tribunais, a IA, a assinatura, o WhatsApp, o PSC, a agenda e o conversor de documentos de mentira) só valem para um
escritório em que o operador os ligou no dossiê dele.** O pedido do usuário, em 16/12/2026: "preciso que em dev seja
feito testes sem simulador, direto no TJRJ no caso deste escritorio. Simulador só quando pelo superadmin for
habilitado, se não não consigo validar se realmente a implementação funcionou."

- O interruptor é de cada escritório (`core.firms.stand_ins_since`). Só o operador o liga e desliga, no dossiê do
  escritório, com o segundo fator e uma nota, e a auditoria guarda quem, quando e por quê. A produção nunca honra um
  simulador, qualquer que seja o interruptor, e o console nem oferece ligá-lo lá.
- Os escritórios que já existiam no projeto gratuito ficaram com os simuladores ligados (migração 0135), para nenhum
  escritório inventado das caminhadas chegar a um fornecedor real: o operador desliga os do escritório real que vai
  testar. Um escritório novo começa real. Os escritórios que os testes e as medidas inventam nascem com os simuladores
  ligados, e uma caminhada que funda um escritório pelas telas os liga no dossiê dele antes de tudo.
- Desligar os simuladores lê de novo, pelo DJEN real, as publicações das inscrições do escritório e traz para já a
  leitura do andamento dos seus processos, e o que um simulador fez por ele não vale mais: um número ou uma conta de
  assinatura do simulador deixa de entregar, e uma resposta da IA de mentira nunca é reaproveitada para ele.
- O trabalho da plataforma que não é de um escritório (a sonda do DJEN, os índices) segue como antes: real na produção;
  fora dela, o simulador onde há, ou nada.
- Um escritório real fora da produção lê o DJEN real e protocola no tribunal real, com os seus dados reais no projeto
  gratuito, como o piloto de Goiânia ([2026-12-15](2026-12-15-dados-reais-no-projeto-gratuito.md)). O escritório do Rio
  de Janeiro testa assim, direto no TJRJ, pelo pedido acima, e nunca é marcado como escritório de teste.
- Sem a chave de desenvolvimento da IA (U7), uma tarefa de IA de um escritório real falha registrada como sem provedor,
  em vez de responder com o texto de mentira.
