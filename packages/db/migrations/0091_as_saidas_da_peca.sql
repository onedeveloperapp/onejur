-- 0091 · as saidas da peca · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The ways out of every state of a piece (parity IA-046): a lawyer gives up a piece saying why, its versions kept to be
-- read (discarded), and asks it again later; and reopens an approval whose PDF did not go out yet. The piece waits for a
-- person when it was given up, never written again by OneJur on its own.
alter table lawsuits.pieces
  add column discarded_reason text,
  add column discarded_by uuid references core.profiles (id) on delete set null,
  drop constraint pieces_status,
  add constraint pieces_status check (status in ('writing', 'review', 'approved', 'issued', 'failed', 'discarded')),
  add constraint pieces_discarded check ((status = 'discarded') = (discarded_reason is not null)
    and (discarded_reason is null or char_length(discarded_reason) between 4 and 500));
create index pieces_discarded_by on lawsuits.pieces (discarded_by);
