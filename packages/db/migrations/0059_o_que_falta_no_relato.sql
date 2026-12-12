-- 0059 · o que falta no relato · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- What the account still lacks (parity CA-032): the order of the facts asks the client, in rounds, what the accounts do
-- not say; past the rounds the firm allows, a sócio or an advogado goes on without the answers, and that is kept with
-- who and when. A round is the order's round it was asked in, which may pass nine when the client and the firm write
-- the account again many times.
alter table cases.account_order
  add column go_on_at timestamptz,
  add column go_on_by uuid references core.profiles (id) on delete set null,
  add constraint account_order_go_on check ((go_on_at is null) = (go_on_by is null));
create index account_order_go_on_by on cases.account_order (go_on_by);

alter table cases.answers
  drop constraint answers_round,
  add constraint answers_round check (round between 1 and 99);
