-- 0056 · a pessoa nova e o marketing · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- A person's word that they do not want the firm's marketing (parity CA-099): when, how it was given and who of the
-- firm registered it (none when the person said it on their own link). It takes the person out of every segment (F12)
-- and never stops the notices about their own lawsuit.
--
--   marketing_off_how  phone      said to the firm on a call;
--                      message    written to the firm (WhatsApp, e-mail);
--                      in_person  said at the firm;
--                      link       said on their own link.
alter table core.people
  add column marketing_off_at timestamptz,
  add column marketing_off_how text,
  add column marketing_off_by uuid references core.profiles (id) on delete set null,
  add constraint people_marketing_how check (
    marketing_off_how is null or marketing_off_how in ('phone', 'message', 'in_person', 'link')),
  add constraint people_marketing_off check ((marketing_off_at is null) = (marketing_off_how is null));

create index people_marketing_off_by on core.people (marketing_off_by) where marketing_off_by is not null;
