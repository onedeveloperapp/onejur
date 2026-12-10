# Roteiro de emergência do operador

Para quem opera a plataforma e tem o acesso de dono ao projeto do Supabase. É a recuperação decidida em D4 ([a decisão](../decisoes/2026-12-10-recuperacao-do-acesso.md)): o console do operador só abre com o segundo fator, então quem perdeu o aparelho do fator não entra nele para se ajudar. Este roteiro faz pelo banco, como `postgres`, o que o console não alcança, e cada passo fica na trilha. Paridade OP-054.

## Quando usar

- **O operador perdeu o aparelho do segundo fator** e nenhum outro operador consegue entrar no console. Com outro operador no console, é ele quem zera o fator, em "Contas sem escritório" (`/admin/contas`), com o motivo: este roteiro não é usado.
- **Não sobrou operador** (o primeiro, ou todos tiveram o papel tirado). Com um operador no console, é ele quem dá o papel, na mesma tela.

Nunca para uma pessoa de um escritório: o fator dela é zerado pelo operador no console (`admin.reset_factors`). As funções recusam.

## Antes de rodar

1. Confirme que é a pessoa, por um canal fora da plataforma (uma ligação ou uma chamada de vídeo com quem você conhece). Um e-mail sozinho não basta: quem pede pode ser quem tomou a conta.
2. Se a pessoa também esqueceu a senha, ela pede um link novo em "Esqueci a senha" (`/senha`) antes ou depois deste roteiro; a senha é dela, nunca é escrita aqui.

## Os fatores de um operador trancado fora

1. Abra o projeto no painel do Supabase, em **SQL Editor**. O editor roda como `postgres`, o único papel que executa estas funções: nenhum papel do app, do trabalhador ou do operador as alcança.
2. Rode, com o e-mail da conta e o motivo (de 8 a 500 caracteres):

   ```sql
   select private.emergency_operator_factors('e-mail@do.operador', 'Perdeu o celular do autenticador em 2026-12-10');
   ```

3. A resposta diz quantos fatores e quantas sessões saíram: `{"removed": 1, "sessions": 2}`. As recusas:
   - `reason_invalid`: o motivo tem menos de 8 ou mais de 500 caracteres;
   - `person_not_found`: nenhuma conta com esse e-mail;
   - `not_an_operator`: a conta não é de operador, e o fator dela é zerado no console.
4. A pessoa entra com a senha; antes de qualquer página, a plataforma pede um aparelho novo e mostra o código para o aplicativo autenticador. Depois do código, o console abre.
5. Confira a trilha: no console, **Trilhas**, busque `emergência`. A linha "Tirou os fatores de um operador trancado fora, pelo roteiro de emergência." vem do sistema, com o motivo, o que saiu e o papel do banco que rodou (`run_by`).

## O primeiro operador, ou a volta quando não sobrou nenhum

1. A conta precisa existir e não pertencer a escritório. Sem conta, crie-a no painel do Supabase, em **Authentication > Users > Add user**, com o e-mail confirmado e uma senha provisória que ninguém guarda; a pessoa escolhe a sua em "Esqueci a senha", na página de entrada.
2. No **SQL Editor**, com o e-mail e uma nota (de 8 a 500 caracteres):

   ```sql
   select private.emergency_first_operator('e-mail@do.operador', 'Primeira conta de operador da plataforma');
   ```

3. A resposta é `given`. As recusas:
   - `operators_exist`: há um operador no console, e é ele quem dá o papel;
   - `note_invalid`: a nota tem menos de 8 ou mais de 500 caracteres;
   - `person_not_found`: nenhuma conta com esse e-mail;
   - `operator_in_firm`: a conta é de um escritório, e o operador não pertence a escritório.
4. A pessoa entra, cadastra o segundo fator e o console abre. A trilha tem a linha "Deu o papel de operador sem outro operador, pelo roteiro de emergência.", do sistema, com a nota.

## Depois

- Uma conta de operador com o autenticador num aparelho só é a próxima emergência: D4 pede duas contas de operador, com os autenticadores em aparelhos diferentes. Hoje há uma; a segunda entra quando o dono a indicar.
- O ensaio deste roteiro está em `docs/HISTORICO.md` (2026-12-10) e o teste do banco em `packages/db/tests/ops/emergencia_do_operador.sql`.
