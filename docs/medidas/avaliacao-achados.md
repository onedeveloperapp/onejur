# Achados da avaliação de IA (F9, 2026-12-15)

Quem escreveu os conjuntos de avaliação (`packages/ai/evals/`) leu cada instrução ao lado do código que monta a sua entrada. Abaixo, o que não bate. Cada correção entra como uma versão nova da instrução (o módulo versionado como dado), que só fica em vigor depois de passar pelo seu conjunto (`npm run avaliar`). O item 1 já foi corrigido na própria fase.

1. **Corrigido: `protocolo.tela`, privacidade.** O réu pessoa física ia com nome e CPF à IA (`apps/web/src/domains/tribunais/robot/facts.ts`), contra a regra de que a IA da tela nunca vê dados de pessoa. Agora vão marcados como pessoais, digitados e nunca mostrados.
   Sobram nessa tarefa, sem efeito de privacidade:
   - `sistema` chega como a chave da tela ("eproc-tjsp");
   - nenhum chamador manda `codes` nem `extras.forum`, então os códigos de assunto e o foro que a instrução usa não chegam;
   - o caso de área perde `kind`, então `processo.rito` e `processo.classe_codigo` não chegam.
2. **`atendimento.conversa` v7.** A instrução cita entradas que `decideTurn` não manda (`turn.ts`, perto das linhas 354 a 367): `perfil`, `atendente`, `aviso`, `pausado` e a próxima audiência no que o link mostra.
   - O perfil que `escritorio.personalidade` escreve nunca chega à conversa: `TurnTarget` já tem `treatment` e `attendant`, mas não os passa.
   - `etapa` chega como o código em inglês.
   - A chave da pessoa no texto geral é `passageiro`.
3. **`atendimento.assunto` v3.**
   - O texto geral manda um problema de voo para a área "passageiro", mas as chaves das áreas são `a1`, `a2` e `turn.ts` só lê `/^a(\d+)$/`: essa resposta leva o contato à equipe.
   - É texto do módulo na versão geral.
   - `vagas` vai sempre vazio (`turn.ts`, linha 409).
4. **`publicacao.triagem` v3.** A urgência depende de "vence em cinco dias" e "audiência nos próximos dez dias", mas `publicationBriefing` não manda a data de hoje nem a da publicação.
5. **`caso.documento.leitura` v3.**
   - O texto geral traz o parágrafo dos trechos de voo do módulo.
   - `documentReadingOf` (`packages/rules/src/reading.ts`) aceita nome, CPF e nascimento de qualquer leitura, um comprovante de endereço inclusive.
   - `checkOutcomeOf` (`conferencia.ts`) faz o mesmo com CPF e nascimento.
6. **`caso.documento.conferencia` v9.**
   - A instrução espera o que o caso diz do que aconteceu e a medida da foto, e `checkBriefing` não manda nenhum dos dois.
   - As regras de bilhete, cartão de embarque e vínculo com o titular do endereço não têm tipo em `KIND_FOR_MODEL`.
7. **`caso.relato.cronologia` v6.**
   - A compra, os gastos e os trechos que a instrução cita nunca chegam.
   - `orderBriefing` junta os relatos como "Relato 1/2", enquanto a instrução trata "outros relatos" à parte.
8. **`caso.peca.minuta` v10.**
   - `worker.piece_target` não manda compras, gastos, essenciais, reclamações antes da ação, teses da unidade, peça intermediária, valores nem o estado "nao_sabe".
   - A pergunta sem resposta vai como "pulada", que a instrução lê como já sabida, contra a regra do [COMPLETAR].
   - `revisionBriefing` mascara nomes sem número.
   - O enum `pendencias` mistura códigos de viagem.
9. **`audiencia.preparo` v2.**
   - `hearing_brief_target` não manda o tipo de caso, os fatos confirmados, a contestação, a vara e o piso do escritório.
   - Os documentos chegam só como tipos.
   - A peça traz marcas não preenchidas.
   - Os valores chegam em centavos sem explicação.
10. **`inicio.resumo_noite` v1.**
    - A instrução pede nomes e motivos das conversas e os leads por canal, mas a entrada só tem contagens, o que convida a inventar.
    - O esquema não tem os limites de tamanho que a instrução diz.
11. **`escritorio.personalidade` e `escritorio.roteiro` v1.**
    - Os textos de honorários e perguntas frequentes do escritório nunca chegam.
    - Em roteiro, `processos` vai sempre vazio.
12. **`protocolo.classe` v1.**
    - `class_target` manda `coalesce(l.kind, 'juizado')`, e um processo de TRT ou TRF sem tipo chega como juizado.
    - Conferir se a classe de exemplo existe na tabela do CNJ.
13. **`plataforma.verificacao` v1.** A instrução pede o nome da tarefa, que a entrada não traz.
