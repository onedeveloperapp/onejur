-- 0124 · como cada tribunal paga · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- How each court pays the money it releases (docs/PLANO.md F10; parity FI-054, TB-012; configuration is data, rule 4):
-- whether it accepts paying a client's part straight to them, to an account or a Pix key, with the fees set apart to
-- the firm (Estatuto da Advocacia, art. 22, § 4º). It never chooses the path by itself: the firm says its path, a case
-- may say another, and a release takes the direct path only where it was chosen and the court accepts it (FI-053).
-- Reference data, moved by migration until the operator's console comes (FI-A04); every line unconfirmed until read in
-- the court's act in force (FI-A11). The TJGO's line, the only one, is written by the seed of the courts' reference
-- (seeds/ref/tribunais_pagamento.sql), after the courts exist; a database that has them gets it here too.
create table ref.court_payment_paths (
  court text primary key references ref.courts (acronym) on update cascade,
  direct boolean not null,
  form text not null default 'conta',
  highlights_fees boolean not null default true,
  confirmed boolean not null default false,
  source text,
  checked_on date,
  constraint court_payment_paths_form check (form in ('conta', 'pix')),
  constraint court_payment_paths_source check (source is null or char_length(btrim(source)) between 3 and 300),
  constraint court_payment_paths_confirmed check (not confirmed or (source is not null and checked_on is not null))
);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.court_payment_paths', 'reference', null, null, null, null, null, false);

insert into ref.court_payment_paths (court, direct, form, highlights_fees, confirmed)
select 'TJGO', false, 'conta', true, false
where exists (select 1 from ref.courts c where c.acronym = 'TJGO')
on conflict (court) do nothing;
