# Os textos legais do OneJur · rascunhos para o advogado

Rascunhos da versão 1 dos textos legais (D9) e das obrigações de operador de dados (D56), escritos em 2026-12-15 a
partir do que o OneJur faz de fato, para o advogado que o dono contratar revisar. **Nenhum é publicado antes dessa
revisão.** O que está entre colchetes é dado que o dono ainda dá ou ponto que o advogado decide.

| Arquivo | O que é | Onde vai |
|---|---|---|
| `termos.md` | Termos de uso do OneJur, aceitos por quem entra num escritório | `/admin/termos`, chave `termos`, pedido no cadastro |
| `privacidade.md` | Política de privacidade: o OneJur controlador dos dados da conta e operador dos dados dos escritórios | `/admin/termos`, chave `privacidade`, pedido no cadastro |
| `cookies.md` | Política de cookies: só os necessários, nenhum rastreador | `/admin/termos`, chave `cookies` |
| `protocolo-escritorio.md` | O que o escritório aceita ao escolher o navegador do OneJur ou a extensão para protocolar | `/admin/termos`, chave `protocolo-escritorio` |
| `protocolo-advogado.md` | O que cada advogado aceita ao escolher uma dessas formas | `/admin/termos`, chave `protocolo-advogado` |
| `operador-de-dados.md` | O contrato de operador entre o OneJur e cada escritório (D56), com a lista de suboperadores | anexo do contrato de assinatura |
| `aviso-ao-cliente.md` | O aviso de privacidade que o cliente do escritório lê no seu link | o link do cliente, na marca do escritório |
| `clausula-da-agencia.md` | As palavras antes da cláusula do passageiro no contrato da agência (módulo Direito do Passageiro) | o módulo, quando sair (F13) |
| `roteiro-de-incidente.md` | O que o OneJur faz diante de um incidente com dados pessoais (D56) | uso interno, do operador |

## O que o dono dá antes da revisão

- A empresa que opera o OneJur: razão social, CNPJ, endereço e cidade (também em `/admin/site`, que os mostra no
  rodapé).
- O encarregado pelo tratamento de dados (nome ou empresa, e o e-mail do canal do titular).
- O fornecedor do servidor próprio (o VPS) e o das cópias fora do fornecedor (D46).
- O foro do contrato.

## O que o advogado decide

1. Se o OneJur é operador dos dados dos clientes dos escritórios e controlador só dos dados das contas, como os
   rascunhos dizem, e se algum tratamento do OneJur o faz controlador em conjunto (a leitura pela IA, os números de
   uso, a referência dos tribunais).
2. A base da transferência internacional para a Anthropic, o Google, a Meta, a Vercel e o Resend (LGPD, art. 33;
   Resolução CD/ANPD nº 19/2024, as cláusulas-padrão) e se as cláusulas entram no contrato de operador.
3. Os prazos da guarda (D10): a trilha de entradas por 12 meses, a auditoria enquanto cliente e 5 anos depois, a
   saída da IA por 30 dias, o pedido de exclusão respondido em até 15 dias.
4. Se o aviso ao cliente pode ir sem aceite (o escritório é o controlador e decide a base), e se os avisos do processo
   pelo WhatsApp sem aceite (decisão do dono de 2026-11-03) pedem alguma palavra a mais.
5. O texto da cláusula da agência como consentimento específico e destacado (LGPD, art. 7º, § 5º, e art. 8º, §§ 1º e
   4º), com o dos pais para o dado da criança (art. 14, § 1º), e se o Estatuto da Advocacia (art. 34, IV) permite ao
   escritório receber clientes assim (o parecer sobre a captação, que o dono já espera).
6. Os riscos das formas de protocolar (Portaria CNJ nº 316/2024, art. 9º) e o que os termos de protocolo dizem da
   responsabilidade do advogado.
7. A limitação de responsabilidade do OneJur e o que o Código de Defesa do Consumidor alcança num contrato entre
   empresas.

## Como publicar

Revisado, cada texto entra pelo operador em `/admin/termos` (título e corpo em Markdown). O que é publicado fica
congelado com a sua versão; quem usa o OneJur aceita de novo na próxima página quando o tipo é pedido no cadastro
(`termos` e `privacidade`). Os de protocolo são aceitos por quem escolhe a forma. O rodapé do site mostra a empresa
quando `/admin/site` a tem.
