-- 0055 · as pessoas · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The people a firm serves, by where they stand with it (docs/PLANO.md 4.2; parity CA-092, CA-096): the stage of the
-- funnel kept on the person, never computed again on each read. F3 writes `client` when a case is opened for them;
-- the attendance (F4) writes `lead` and `unqualified`, and a person only registered stays a `contact`.
--
--   client       someone the firm has, or had, a case for;
--   lead         someone who came to the firm about a matter and has no case yet (F4);
--   unqualified  someone whose matter the firm does not take (F4);
--   contact      anyone else the firm keeps.
alter table core.people
  add column funnel_stage text not null default 'contact',
  add column funnel_since timestamptz not null default now(),
  add constraint people_funnel check (funnel_stage in ('client', 'lead', 'unqualified', 'contact'));

update core.people p set funnel_stage = 'client', funnel_since = coalesce(
    (select min(x.added_at) from cases.parties x where x.person_id = p.id), p.created_at)
  where exists (select 1 from cases.parties x where x.person_id = p.id);

create index people_funnel on core.people (org_id, funnel_stage, full_name);
